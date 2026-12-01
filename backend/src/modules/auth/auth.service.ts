import { Injectable, UnauthorizedException, BadRequestException, ConflictException, NotFoundException, Optional, Inject } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { LoginDto, RefreshTokenDto, SendLoginOtpDto } from './dto/auth.dto';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { ConfigService } from '@nestjs/config';

import { SmsService } from '../otp/sms.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { CmmsClientService } from '../integration/cmms-client.service';

@Injectable()
export class AuthService {
    constructor(
        private prisma: PrismaService,
        private jwtService: JwtService,
        private configService: ConfigService,
        private smsService: SmsService,
        private redisService: RedisService,
        @Optional() @Inject(CmmsClientService) private readonly cmmsClient?: CmmsClientService,
    ) { }

    async sendLoginOtp(dto: SendLoginOtpDto) {
        // 1. Check if user exists in any table
        const user = await this.findUserByPhone(dto.phone);
        if (!user) throw new NotFoundException('This phone number is not registered. Please sign up or try a different number.');

        // 2. Send OTP via SMS (Generates, Sends, and Stores)
        await this.smsService.sendOtp(dto.phone);

        return { message: 'OTP sent successfully' };
    }

    async login(dto: LoginDto) {
        // 1. Verify OTP using SmsService
        const isValid = await this.smsService.verifyOtp(dto.phone, dto.otp);
        if (!isValid) {
            throw new BadRequestException('Invalid or expired OTP');
        }

        // 2. Find User and Role
        const { user, roleType } = await this.findUserAndRoleByPhone(dto.phone);
        if (!user) {
            await this.smsService.deleteOtp(dto.phone);
            throw new UnauthorizedException('User not found');
        }

        // 3. Strict Seller / Admin Verification (As per DB requirements)
        if (roleType === 'SELLER' || roleType === 'ADMIN') {
            if (!user.verified) {
                throw new UnauthorizedException('Phone number not verified.');
            }
            if (user.isBlocked) {
                throw new UnauthorizedException('Account is blocked. Please contact support.');
            }
        }

        // Cleanup OTP after success
        await this.smsService.deleteOtp(dto.phone);

        // Ensure default UOMs are seeded for the user if they don't have any
        await this.ensureDefaultUnits(user.id);

        // 5. Generate tokens and manage session in DB
        return this.generateTokens(user, roleType);
    }

    async loginWithPassword(dto: { identifier: string; password: string }) {
        const identifier = dto.identifier.trim();
        const cleanPhone = identifier.replace(/\D/g, '').slice(-10);

        let user = await this.prisma.user.findFirst({
            where: {
                OR: [
                    { email: identifier },
                    { email: { equals: identifier, mode: 'insensitive' } },
                    { phone: identifier },
                    ...(cleanPhone.length >= 10 ? [{ phone: cleanPhone }] : []),
                    { username: identifier },
                    { username: { equals: identifier, mode: 'insensitive' } },
                ]
            }
        });

        if (user && user.passwordHash) {
            const isPasswordMatch = await bcrypt.compare(dto.password, user.passwordHash);
            if (!isPasswordMatch) {
                throw new UnauthorizedException('Invalid credentials');
            }
        } else if (this.cmmsClient) {
            const cmmsVerified = await this.verifyWithCmmsFallback(identifier, dto.password);
            if (!cmmsVerified) {
                if (user && !user.passwordHash) {
                    throw new BadRequestException('Password not set for this account. Please contact administrator.');
                }
                throw new UnauthorizedException('Invalid credentials');
            }
            user = await this.syncErpUserFromCmms(cmmsVerified, dto.password, user);
        } else {
            if (!user) {
                throw new UnauthorizedException('Invalid credentials');
            }
            throw new BadRequestException('Password not set for this account. Please contact administrator.');
        }

        const roleType = user.role.toUpperCase();
        this.verifyUserLoginStatus(user, roleType);

        const effectiveAdminId = (roleType === 'USER' || roleType === 'OPERATOR') ? (user.adminId || user.id) : user.id;
        if (roleType !== 'SUPERADMIN') {
            await this.ensureDefaultUnits(effectiveAdminId);
        }

        return this.generateTokens(user, roleType);
    }

    private async verifyWithCmmsFallback(identifier: string, password: string) {
        if (!this.cmmsClient) return null;
        try {
            const res = await this.cmmsClient.request<any>({
                method: 'POST',
                path: '/integration/internal/auth/verify-credentials',
                body: { identifier, password },
            });
            const data = res?.data ?? res;
            return data?.valid ? data : null;
        } catch {
            return null;
        }
    }

    private async syncErpUserFromCmms(cmmsUser: any, rawPassword: string, existingErpUser?: any) {
        const passwordHash = await bcrypt.hash(rawPassword, 10);
        const cmmsRole = String(cmmsUser.role || '').toUpperCase();
        const mappedRole = cmmsUser.isPlatformSuperAdmin
            ? 'superadmin'
            : cmmsRole === 'SUPER_ADMIN' || cmmsRole === 'SOCIETY_ADMIN'
              ? 'seller'
              : 'operator';

        let target = existingErpUser || null;
        if (!target && cmmsUser.erpUserId) {
            target = await this.prisma.user.findUnique({ where: { id: Number(cmmsUser.erpUserId) } });
        }
        if (!target && cmmsUser.canonicalIdentityId) {
            target = await this.prisma.user.findUnique({ where: { canonicalIdentityId: cmmsUser.canonicalIdentityId } });
        }
        if (!target && cmmsUser.isPlatformSuperAdmin) {
            target = await this.prisma.user.findFirst({ where: { role: { in: ['superadmin', 'SUPERADMIN'] } } });
        }

        if (target) {
            return this.prisma.user.update({
                where: { id: target.id },
                data: {
                    passwordHash,
                    ...(target.username ? {} : { username: cmmsUser.username }),
                    ...(target.email || !cmmsUser.email ? {} : { email: cmmsUser.email }),
                    ...(target.canonicalIdentityId ? {} : { canonicalIdentityId: cmmsUser.canonicalIdentityId }),
                },
            });
        }

        const adminId =
            mappedRole === 'operator' && cmmsUser.erpTenantId
                ? Number(cmmsUser.erpTenantId)
                : null;

        return this.prisma.user.create({
            data: {
                first_name: cmmsUser.firstName || cmmsUser.username || 'User',
                last_name: cmmsUser.lastName || '',
                username: cmmsUser.username || null,
                email: cmmsUser.email || null,
                phone: null,
                role: mappedRole as any,
                adminId,
                passwordHash,
                canonicalIdentityId: cmmsUser.canonicalIdentityId || crypto.randomUUID(),
                verified: true,
                isApproved: true,
                approvalStatus: 'APPROVED',
                status: 'ACTIVE',
                onboarded_at: new Date(),
                isFirstApprovalLogin: false,
            },
        });
    }

    private verifyUserLoginStatus(user: any, roleType: string) {
        if (user.isBlocked || user.status === 'INACTIVE') {
            throw new UnauthorizedException('Account is blocked or deactivated. Please contact administrator.');
        }

        if (roleType === 'ADMIN' || roleType === 'SELLER') {
            // If the user has not onboarded yet (first time login), allow login to complete onboarding form
            if (user.approvalStatus === 'PENDING' && user.onboarded_at) {
                throw new UnauthorizedException('Admin account is pending Super Admin approval.');
            }
            if (user.approvalStatus === 'REJECTED') {
                throw new UnauthorizedException(`Admin account application was rejected: ${user.rejectionReason || 'Contact Super Admin'}`);
            }
            if (user.approvalStatus === 'SUSPENDED') {
                throw new UnauthorizedException('Admin account has been suspended by Super Admin.');
            }
        }
    }

    private async ensureDefaultUnits(userId: number) {
        const count = await this.prisma.unitMaster.count({
            where: { user_id: userId }
        });

        if (count === 0) {
            const systemUnits = await this.prisma.systemUomLibrary.findMany();
            if (systemUnits.length > 0) {
                await this.prisma.unitMaster.createMany({
                    data: systemUnits.map(uom => ({
                        user_id: userId,
                        unit_name: uom.unit_name,
                        gst_uom: uom.uom_code,
                        full_name_of_measurement: uom.full_name_of_measurement,
                        source: 'SYSTEM',
                        status: 'ACTIVE'
                    }))
                });
            }
        }
    }

    private async findUserByPhone(phone: string): Promise<any> {
        return this.prisma.user.findUnique({ where: { phone } });
    }

    private async findUserAndRoleByPhone(phone: string): Promise<{ user: any, roleType: string }> {
        const user = await this.prisma.user.findUnique({ where: { phone } });
        if (user) return { user, roleType: user.role.toUpperCase() };
        return { user: null, roleType: 'UNKNOWN' };
    }

    async refresh(dto: RefreshTokenDto) {
        try {
            // 1. Verify the refresh token
            const payload = this.jwtService.verify(dto.refreshToken, {
                secret: this.configService.get('jwt.refreshSecret'),
            });

            // 2. Find User and check if refresh token matches in DB
            const user = await this.prisma.user.findUnique({ 
                where: { id: payload.sub } 
            });

            if (!user) throw new UnauthorizedException('User not found');

            // Requirement 3: Database Check
            // Verify that the refresh token sent from the frontend matches the refresh token stored in the database
            if (user.refresh_token !== dto.refreshToken) {
                throw new UnauthorizedException('Invalid or expired refresh token');
            }

            // Optional: Also check Session table for added security (revocation check)
            const session = await this.prisma.session.findUnique({
                where: { jti: payload.jti }
            });

            if (!session || session.isRevoked || session.expiresAt < new Date()) {
                throw new UnauthorizedException('Session expired or revoked');
            }

            // 3. Generate new tokens
            const roleType = user.role.toUpperCase();
            return this.generateTokens(user, roleType);
        } catch (e) {
            if (e instanceof UnauthorizedException) throw e;
            throw new UnauthorizedException('Invalid refresh token');
        }
    }

    async logout(userId: number, jti?: string) {
        if (jti) {
            await this.redisService.revokeSession(jti);
        }
        await this.prisma.session.updateMany({
            where: { userId, isRevoked: false },
            data: { isRevoked: true },
        });
        await this.prisma.user.update({
            where: { id: userId },
            data: { refresh_token: null }
        });
        return { message: 'Logged out successfully' };
    }

    private async generateTokens(user: any, roleType: string) {
        const jti = crypto.randomUUID();
        const username = user.email || user.phone || user.mobile || user.username;
        const payload = { sub: user.id, username, role: roleType, jti };

        const secret = this.configService.get('jwt.secret') || 'secret';
        const refreshSecret = this.configService.get('jwt.refreshSecret') || 'refreshSecret';

        const accessToken = this.jwtService.sign(payload, { secret });
        const refreshToken = this.jwtService.sign(payload, {
            secret: refreshSecret,
            expiresIn: '7d',
        });

        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 7);

        // 1. Invalidate old sessions in Redis and DB (Rotate)
        const activeSessions = await this.prisma.session.findMany({
            where: { userId: user.id, isRevoked: false },
            select: { jti: true }
        });
        for (const session of activeSessions) {
            await this.redisService.revokeSession(session.jti);
        }

        await this.prisma.session.updateMany({
            where: { userId: user.id, isRevoked: false },
            data: { isRevoked: true },
        });

        // 2. Store New Session (Database Table)
        await this.prisma.session.create({
            data: {
                userId: user.id,
                userType: roleType,
                jti: jti,
                refreshTokenHash: await bcrypt.hash(refreshToken, 10),
                expiresAt: expiresAt,
            }
        });

        const canonicalIdentityId = user.canonicalIdentityId || crypto.randomUUID();
        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                refresh_token: refreshToken,
                ...(user.canonicalIdentityId ? {} : { canonicalIdentityId }),
            }
        });

        // 3. Fetch Profile from user_profiles table (if phone exists)
        const userProfile = user.phone
            ? await this.prisma.userProfile.findUnique({ where: { phone_number: user.phone } })
            : null;

        const effectiveAdminId =
            roleType === 'USER' || roleType === 'OPERATOR'
                ? user.adminId || user.id
                : roleType === 'SUPERADMIN'
                  ? null
                  : user.id;

        return {
            accessToken,
            refreshToken,
            user: {
                id: user.id,
                effectiveAdminId,
                canonicalIdentityId,
                phone: user.phone,
                name: userProfile?.name || `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.phone || user.username,
                email: userProfile?.email || user.email,
                username: user.username || username,
                profileImage: userProfile?.profile_image,
                role: roleType,
                approvalStatus: user.approvalStatus,
                rejectionReason: user.rejectionReason,
                isFirstApprovalLogin: user.isFirstApprovalLogin,
                isOnboarded: !!((user as any).isFirstTimeOnboardingComplete || user.onboarded_at),
                isFirstTimeOnboardingComplete: !!(user as any).isFirstTimeOnboardingComplete,
                onboarded_at: user.onboarded_at,
                selectedLanguage: user.selected_language || 'Hindi',
            },
        };
    }
    async markApprovalLoginSeen(userId: number) {
        await this.prisma.user.update({
            where: { id: userId },
            data: { isFirstApprovalLogin: false }
        });
        return { message: 'Approval login screen marked as seen' };
    }

    async updateLanguage(userId: number, language: string) {
        await this.prisma.user.update({
            where: { id: userId },
            data: { selected_language: language }
        });
        return { message: 'Language updated successfully', language };
    }

    async resendOtp(phone: string) {
        return this.smsService.resendOtp(phone);
    }

    async updateProfile(userId: number, data: { name?: string; email?: string; profileImage?: string }) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new NotFoundException('User not found');

        const [firstName, ...lastNameParts] = (data.name || '').split(' ');
        const lastName = lastNameParts.join(' ');

        try {
            // Update User table basics
            await this.prisma.user.update({
                where: { id: userId },
                data: {
                    first_name: firstName || undefined,
                    last_name: lastName || undefined,
                    email: data.email,
                }
            });

            // Upsert UserProfile record based on phone_number
            const userProfile = await this.prisma.userProfile.upsert({
                where: { phone_number: user.phone },
                update: {
                    name: data.name,
                    email: data.email,
                    profile_image: data.profileImage,
                },
                create: {
                    phone_number: user.phone,
                    name: data.name,
                    email: data.email,
                    profile_image: data.profileImage,
                }
            });

            return {
                id: user.id,
                phone: user.phone,
                name: userProfile.name,
                email: userProfile.email,
                username: user.username || user.phone,
                profileImage: userProfile.profile_image,
            };
        } catch (error) {
            if (error.code === 'P2002') {
                throw new BadRequestException('Email is already registered by another user');
            }
            throw error;
        }
    }
}

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'node:crypto';
import type { SaasMembershipRole, SaasProductCode } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { SaasAuditService } from './saas-audit.service';
import {
  evaluateSubscriptionAccess,
  normalizeEmail,
  sha256Hex,
  slugifyOrgName,
} from './saas-constants';
import {
  SaasForgotPasswordDto,
  SaasLoginDto,
  SaasRefreshTokenDto,
  SaasRegisterDto,
  SaasResendVerificationDto,
  SaasResetPasswordDto,
  SaasSwitchOrgDto,
  SaasVerifyEmailDto,
} from './dto/saas-phase3.dto';

export const SAAS_MAIL_DISPATCHER = 'SAAS_MAIL_DISPATCHER';

export interface SaasMailDispatcher {
  sendVerificationEmail?: (params: {
    to: string;
    fullName: string;
    token: string;
  }) => Promise<void> | void;
  sendPasswordResetEmail?: (params: {
    to: string;
    fullName: string;
    token: string;
  }) => Promise<void> | void;
  sendOrganizationInviteEmail?: (params: {
    email: string;
    organizationName: string;
    role: string;
    token: string;
    expiresAt: Date;
  }) => Promise<void> | void;
}

export interface SaasLaunchTokenPayload {
  tokenType: 'SAAS_PRODUCT_LAUNCH';
  iss: 'gmark-saas-control-plane';
  aud: 'gmark-erp' | 'gmark-iot';
  jti: string;
  accountId: string;
  email: string;
  fullName: string;
  saasOrganizationId: string;
  organizationName: string;
  targetProduct: SaasProductCode;
  orgRole: SaasMembershipRole;
  entitledProducts: SaasProductCode[];
  externalTenantId: number;
  externalUserId: number | null;
  registrationId: number | null;
  iat: number;
  exp: number;
}

@Injectable()
export class SaasAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: SaasAuditService,
    @Optional() private readonly redisService?: RedisService,
    @Optional()
    @Inject(SAAS_MAIL_DISPATCHER)
    private readonly mailDispatcher?: SaasMailDispatcher,
  ) {}

  private getAccessSecret(): string {
    const secret =
      this.configService.get<string>('SAAS_JWT_SECRET') ||
      this.configService.get<string>('jwt.secret') ||
      process.env.JWT_SECRET;
    if (!secret) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('SAAS_JWT_SECRET / JWT_SECRET is required in production.');
      }
      return 'secret';
    }
    return secret;
  }

  private getRefreshSecret(): string {
    const secret =
      this.configService.get<string>('SAAS_JWT_REFRESH_SECRET') ||
      this.configService.get<string>('jwt.refreshSecret') ||
      process.env.JWT_REFRESH_SECRET;
    if (!secret) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('SAAS_JWT_REFRESH_SECRET / JWT_REFRESH_SECRET is required in production.');
      }
      return 'refreshSecret';
    }
    return secret;
  }

  private getLaunchSecret(): string {
    return (
      this.configService.get<string>('SAAS_LAUNCH_SECRET') ||
      this.configService.get<string>('INTEGRATION_SERVICE_SECRET') ||
      process.env.INTEGRATION_SERVICE_SECRET ||
      this.getAccessSecret()
    );
  }

  private async issueTokenPair(
    account: {
      id: string;
      email: string;
      fullName: string;
      isPlatformSuperAdmin: boolean;
      tokenVersion: number;
      emailVerified: boolean;
      canonicalIdentityId: string | null;
      erpUserId: number | null;
    },
    activeOrganizationId: string | null,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const jti = crypto.randomUUID();
    const refreshExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const placeholderHash = sha256Hex(jti);
    const session = await this.prisma.saasSession.create({
      data: {
        accountId: account.id,
        activeOrganizationId,
        jti,
        refreshTokenHash: placeholderHash,
        ipAddress: meta.ipAddress || null,
        userAgent: meta.userAgent || null,
        expiresAt: refreshExpiresAt,
      },
    });

    const accessToken = this.jwtService.sign(
      {
        tokenType: 'SAAS_ACCESS',
        sub: account.id,
        email: account.email,
        jti,
        sessionId: session.id,
        activeOrganizationId,
        isPlatformSuperAdmin: account.isPlatformSuperAdmin,
        tokenVersion: account.tokenVersion,
      },
      {
        secret: this.getAccessSecret(),
        expiresIn: (this.configService.get<string>('SAAS_JWT_EXPIRATION') || '15m') as any,
      },
    );

    const refreshToken = this.jwtService.sign(
      {
        tokenType: 'SAAS_REFRESH',
        sub: account.id,
        jti,
        sessionId: session.id,
        tokenVersion: account.tokenVersion,
      },
      {
        secret: this.getRefreshSecret(),
        expiresIn: '7d',
      },
    );

    await this.prisma.saasSession.update({
      where: { id: session.id },
      data: { refreshTokenHash: await bcrypt.hash(refreshToken, 10) },
    });

    return { accessToken, refreshToken, sessionId: session.id, jti };
  }

  async register(
    dto: SaasRegisterDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const email = normalizeEmail(dto.email);
    const existing = await this.prisma.saasAccount.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists.');
    }

    if (dto.gstin) {
      const gstExists = await this.prisma.saasOrganization.findUnique({
        where: { gstin: dto.gstin.trim().toUpperCase() },
      });
      if (gstExists) {
        throw new ConflictException('An organization with this GSTIN already exists.');
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const rawVerifyToken = crypto.randomBytes(24).toString('hex');
    const verifyExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const canonicalIdentityId = crypto.randomUUID();

    const created = await this.prisma.$transaction(async (tx) => {
      const account = await tx.saasAccount.create({
        data: {
          email,
          fullName: dto.fullName.trim(),
          phone: dto.phone?.trim() || null,
          passwordHash,
          emailVerified: false,
          emailVerifyTokenHash: sha256Hex(rawVerifyToken),
          emailVerifyExpiresAt: verifyExpires,
          canonicalIdentityId,
          status: 'ACTIVE',
        },
      });

      let organization: any = null;
      let membership: any = null;

      if (dto.organizationName?.trim()) {
        const orgName = dto.organizationName.trim();
        organization = await tx.saasOrganization.create({
          data: {
            name: orgName,
            legalName: dto.legalName?.trim() || orgName,
            slug: slugifyOrgName(orgName),
            gstin: dto.gstin ? dto.gstin.trim().toUpperCase() : null,
            countryCode: 'IN',
            timezone: 'Asia/Kolkata',
            status: 'ACTIVE',
            createdByAccountId: account.id,
          },
        });

        membership = await tx.saasOrganizationMembership.create({
          data: {
            organizationId: organization.id,
            accountId: account.id,
            role: 'OWNER',
            status: 'ACTIVE',
            isDefault: true,
          },
        });

        await tx.saasBillingCustomer.create({
          data: {
            organizationId: organization.id,
            legalBillingName: organization.legalName || organization.name,
            billingEmail: account.email,
            gstin: organization.gstin,
            providerCode: 'none',
          },
        });
      }

      await this.auditService.log(
        {
          actorAccountId: account.id,
          organizationId: organization?.id || null,
          action: 'SAAS_ACCOUNT_REGISTERED',
          resourceType: 'SAAS_ACCOUNT',
          resourceId: account.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { email, createdOrg: Boolean(organization) },
        },
        tx,
      );

      return { account, organization, membership };
    });

    await this.mailDispatcher?.sendVerificationEmail?.({
      to: created.account.email,
      fullName: created.account.fullName,
      token: rawVerifyToken,
    });

    const tokens = await this.issueTokenPair(
      created.account,
      created.organization?.id || null,
      meta,
    );

    const profile = await this.getMe(created.account.id, created.organization?.id || null);

    return {
      ...tokens,
      ...profile,
      verificationRequired: !created.account.emailVerified,
      verificationTokenPreview:
        process.env.NODE_ENV === 'test' || process.env.SAAS_EXPOSE_DEV_TOKENS === 'true'
          ? rawVerifyToken
          : undefined,
    };
  }

  async verifyEmail(
    dto: SaasVerifyEmailDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const tokenHash = sha256Hex(dto.token.trim());
    const account = await this.prisma.saasAccount.findFirst({
      where: {
        emailVerifyTokenHash: tokenHash,
        emailVerifyExpiresAt: { gt: new Date() },
      },
    });
    if (!account) {
      throw new BadRequestException('Invalid or expired email verification token.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.saasAccount.update({
        where: { id: account.id },
        data: {
          emailVerified: true,
          emailVerifyTokenHash: null,
          emailVerifyExpiresAt: null,
        },
      });
      await this.auditService.log(
        {
          actorAccountId: account.id,
          action: 'SAAS_EMAIL_VERIFIED',
          resourceType: 'SAAS_ACCOUNT',
          resourceId: account.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });

    return { emailVerified: true, email: account.email };
  }

  async resendVerification(dto: SaasResendVerificationDto) {
    const email = normalizeEmail(dto.email);
    const account = await this.prisma.saasAccount.findUnique({ where: { email } });
    if (account && !account.emailVerified && account.status === 'ACTIVE') {
      const rawToken = crypto.randomBytes(24).toString('hex');
      await this.prisma.saasAccount.update({
        where: { id: account.id },
        data: {
          emailVerifyTokenHash: sha256Hex(rawToken),
          emailVerifyExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
      await this.mailDispatcher?.sendVerificationEmail?.({
        to: account.email,
        fullName: account.fullName,
        token: rawToken,
      });
    }
    return {
      sent: true,
      message: 'If an unverified account exists for this email, a verification link has been sent.',
    };
  }

  async login(
    dto: SaasLoginDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const email = normalizeEmail(dto.email);
    const account = await this.prisma.saasAccount.findUnique({
      where: { email },
      include: {
        memberships: {
          where: { status: 'ACTIVE' },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
        },
      },
    });

    if (!account || !(await bcrypt.compare(dto.password, account.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (account.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account is disabled or suspended.');
    }

    let activeOrganizationId: string | null = null;
    if (dto.organizationId) {
      const target = account.memberships.find((m) => m.organizationId === dto.organizationId);
      if (!target) {
        throw new ForbiddenException('You are not an active member of the requested organization.');
      }
      activeOrganizationId = target.organizationId;
    } else if (account.memberships.length > 0) {
      activeOrganizationId = account.memberships[0].organizationId;
    }

    await this.prisma.saasAccount.update({
      where: { id: account.id },
      data: { lastLoginAt: new Date() },
    });

    await this.auditService.log({
      actorAccountId: account.id,
      organizationId: activeOrganizationId,
      action: 'SAAS_LOGIN',
      resourceType: 'SAAS_ACCOUNT',
      resourceId: account.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const tokens = await this.issueTokenPair(account, activeOrganizationId, meta);
    const profile = await this.getMe(account.id, activeOrganizationId);

    return {
      ...tokens,
      ...profile,
    };
  }

  async refresh(dto: SaasRefreshTokenDto) {
    let payload: any;
    try {
      payload = this.jwtService.verify(dto.refreshToken, {
        secret: this.getRefreshSecret(),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired SaaS refresh token.');
    }

    if (payload?.tokenType !== 'SAAS_REFRESH' || !payload.jti) {
      throw new UnauthorizedException('Invalid refresh token type.');
    }

    const session = await this.prisma.saasSession.findUnique({
      where: { jti: payload.jti },
      include: { account: true },
    });

    if (
      !session ||
      session.isRevoked ||
      session.expiresAt.getTime() <= Date.now() ||
      !(await bcrypt.compare(dto.refreshToken, session.refreshTokenHash))
    ) {
      throw new UnauthorizedException('Refresh session revoked or expired.');
    }

    if (
      !session.account ||
      session.account.status !== 'ACTIVE' ||
      session.account.tokenVersion !== payload.tokenVersion
    ) {
      throw new UnauthorizedException('SaaS account is inactive or credentials were reset.');
    }

    await this.prisma.saasSession.update({
      where: { id: session.id },
      data: { isRevoked: true },
    });

    const tokens = await this.issueTokenPair(
      session.account,
      session.activeOrganizationId || null,
      {
        ipAddress: session.ipAddress || undefined,
        userAgent: session.userAgent || undefined,
      },
    );
    const profile = await this.getMe(
      session.account.id,
      session.activeOrganizationId || null,
    );

    return { ...tokens, ...profile };
  }

  async logout(
    sessionId: string,
    accountId: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    await this.prisma.saasSession.updateMany({
      where: { id: sessionId, accountId, isRevoked: false },
      data: { isRevoked: true },
    });

    await this.auditService.log({
      actorAccountId: accountId,
      action: 'SAAS_LOGOUT',
      resourceType: 'SAAS_SESSION',
      resourceId: sessionId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return { loggedOut: true };
  }

  async forgotPassword(
    dto: SaasForgotPasswordDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const email = normalizeEmail(dto.email);
    const account = await this.prisma.saasAccount.findUnique({ where: { email } });
    let previewToken: string | undefined;

    if (account && account.status === 'ACTIVE') {
      const rawToken = crypto.randomBytes(24).toString('hex');
      previewToken =
        process.env.NODE_ENV === 'test' || process.env.SAAS_EXPOSE_DEV_TOKENS === 'true'
          ? rawToken
          : undefined;
      await this.prisma.saasAccount.update({
        where: { id: account.id },
        data: {
          passwordResetTokenHash: sha256Hex(rawToken),
          passwordResetExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
        },
      });

      await this.mailDispatcher?.sendPasswordResetEmail?.({
        to: account.email,
        fullName: account.fullName,
        token: rawToken,
      });

      await this.auditService.log({
        actorAccountId: account.id,
        action: 'SAAS_PASSWORD_RESET_REQUESTED',
        resourceType: 'SAAS_ACCOUNT',
        resourceId: account.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    }

    return {
      requested: true,
      message: 'If an active account matches this email, password reset instructions have been issued.',
      resetTokenPreview: previewToken,
    };
  }

  async resetPassword(
    dto: SaasResetPasswordDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const account = await this.prisma.saasAccount.findFirst({
      where: {
        passwordResetTokenHash: sha256Hex(dto.token.trim()),
        passwordResetExpiresAt: { gt: new Date() },
      },
    });
    if (!account) {
      throw new BadRequestException('Invalid or expired password reset token.');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.$transaction(async (tx) => {
      await tx.saasAccount.update({
        where: { id: account.id },
        data: {
          passwordHash,
          passwordResetTokenHash: null,
          passwordResetExpiresAt: null,
          tokenVersion: { increment: 1 },
        },
      });
      await tx.saasSession.updateMany({
        where: { accountId: account.id, isRevoked: false },
        data: { isRevoked: true },
      });
      await this.auditService.log(
        {
          actorAccountId: account.id,
          action: 'SAAS_PASSWORD_RESET_COMPLETED',
          resourceType: 'SAAS_ACCOUNT',
          resourceId: account.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });

    return { reset: true };
  }

  async switchOrganization(
    user: { accountId: string; sessionId: string },
    dto: SaasSwitchOrgDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const membership = await this.prisma.saasOrganizationMembership.findUnique({
      where: {
        organizationId_accountId: {
          organizationId: dto.targetOrganizationId,
          accountId: user.accountId,
        },
      },
      include: { organization: true, account: true },
    });

    if (!membership || membership.status !== 'ACTIVE') {
      throw new ForbiddenException(
        'Cannot switch organization: active membership does not exist.',
      );
    }
    if (membership.organization.status === 'ARCHIVED') {
      throw new ForbiddenException('Target organization is archived.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.saasSession.update({
        where: { id: user.sessionId },
        data: { activeOrganizationId: dto.targetOrganizationId },
      });
      await tx.saasOrganizationMembership.update({
        where: { id: membership.id },
        data: { lastSwitchedAt: new Date() },
      });
      await this.auditService.log(
        {
          actorAccountId: user.accountId,
          organizationId: dto.targetOrganizationId,
          action: 'SAAS_ORGANIZATION_SWITCHED',
          resourceType: 'SAAS_ORGANIZATION',
          resourceId: dto.targetOrganizationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });

    const session = await this.prisma.saasSession.findUnique({
      where: { id: user.sessionId },
    });

    const accessToken = this.jwtService.sign(
      {
        tokenType: 'SAAS_ACCESS',
        sub: membership.account.id,
        email: membership.account.email,
        jti: session!.jti,
        sessionId: session!.id,
        activeOrganizationId: dto.targetOrganizationId,
        isPlatformSuperAdmin: membership.account.isPlatformSuperAdmin,
        tokenVersion: membership.account.tokenVersion,
      },
      {
        secret: this.getAccessSecret(),
        expiresIn: (this.configService.get<string>('SAAS_JWT_EXPIRATION') || '15m') as any,
      },
    );

    const profile = await this.getMe(user.accountId, dto.targetOrganizationId);
    return {
      accessToken,
      activeOrganizationId: dto.targetOrganizationId,
      ...profile,
    };
  }

  async getMe(accountId: string, activeOrganizationId: string | null) {
    const account = await this.prisma.saasAccount.findUnique({
      where: { id: accountId },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        emailVerified: true,
        isPlatformSuperAdmin: true,
        canonicalIdentityId: true,
        erpUserId: true,
        status: true,
        memberships: {
          where: { status: 'ACTIVE' },
          include: {
            organization: {
              include: {
                entitlements: {
                  orderBy: { productCode: 'asc' },
                },
                serviceBindings: true,
                subscriptions: {
                  orderBy: { createdAt: 'desc' },
                  take: 1,
                },
              },
            },
          },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
        },
      },
    });
    if (!account) {
      throw new NotFoundException('SaaS account not found.');
    }

    const organizations = account.memberships.map((m) => {
      const latestSub = m.organization.subscriptions[0] || null;
      const accessEval = latestSub ? evaluateSubscriptionAccess(latestSub) : null;
      return {
        organizationId: m.organization.id,
        name: m.organization.name,
        legalName: m.organization.legalName,
        slug: m.organization.slug,
        gstin: m.organization.gstin,
        status: m.organization.status,
        role: m.role,
        isDefault: m.isDefault,
        subscriptionStatus: latestSub?.status || null,
        effectiveAccessStatus: accessEval?.effectiveAccessStatus || 'EXPIRED',
        entitlements: m.organization.entitlements,
        serviceBindings: m.organization.serviceBindings,
      };
    });

    return {
      account: {
        id: account.id,
        email: account.email,
        fullName: account.fullName,
        phone: account.phone,
        emailVerified: account.emailVerified,
        isPlatformSuperAdmin: account.isPlatformSuperAdmin,
        canonicalIdentityId: account.canonicalIdentityId,
        erpUserId: account.erpUserId,
        status: account.status,
      },
      activeOrganizationId:
        activeOrganizationId || organizations[0]?.organizationId || null,
      organizations,
    };
  }

  /**
   * Mints a short-lived (120s), single-audience HMAC-SHA256 launch assertion scoped strictly
   * to one organization and one entitled product (`ERP`, `CMMS`, or `IOT_SCADA`).
   * Never issues a token when entitlement or subscription access is inactive.
   */
  signProductLaunchAssertion(params: {
    accountId: string;
    email: string;
    fullName: string;
    saasOrganizationId: string;
    organizationName: string;
    targetProduct: SaasProductCode;
    orgRole: SaasMembershipRole;
    entitledProducts: SaasProductCode[];
    externalTenantId: number;
    externalUserId: number | null;
    registrationId: number | null;
  }): { launchToken: string; expiresInSeconds: number; audience: 'gmark-erp' | 'gmark-iot' } {
    const audience = params.targetProduct === 'ERP' ? 'gmark-erp' : 'gmark-iot';
    const expiresInSeconds = 120;
    const payload: Omit<SaasLaunchTokenPayload, 'iat' | 'exp'> = {
      tokenType: 'SAAS_PRODUCT_LAUNCH',
      iss: 'gmark-saas-control-plane',
      aud: audience,
      jti: crypto.randomUUID(),
      ...params,
    };

    const launchToken = this.jwtService.sign(payload, {
      secret: this.getLaunchSecret(),
      expiresIn: expiresInSeconds,
    });

    return { launchToken, expiresInSeconds, audience };
  }

  async verifyLaunchAssertion(
    launchToken: string,
    expectedAudience: 'gmark-erp' | 'gmark-iot',
  ) {
    let payload: SaasLaunchTokenPayload;
    try {
      payload = this.jwtService.verify<SaasLaunchTokenPayload>(launchToken, {
        secret: this.getLaunchSecret(),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired SaaS product launch token.');
    }

    if (
      payload.tokenType !== 'SAAS_PRODUCT_LAUNCH' ||
      payload.iss !== 'gmark-saas-control-plane' ||
      payload.aud !== expectedAudience ||
      !payload.saasOrganizationId ||
      !payload.accountId
    ) {
      throw new UnauthorizedException('Invalid SaaS launch assertion audience or structure.');
    }

    // Re-check live membership, subscription status, and per-product entitlement server-side
    const [membership, org] = await Promise.all([
      this.prisma.saasOrganizationMembership.findUnique({
        where: {
          organizationId_accountId: {
            organizationId: payload.saasOrganizationId,
            accountId: payload.accountId,
          },
        },
        include: { account: true },
      }),
      this.prisma.saasOrganization.findUnique({
        where: { id: payload.saasOrganizationId },
        include: {
          entitlements: true,
          serviceBindings: true,
          subscriptions: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      }),
    ]);

    if (!membership || membership.status !== 'ACTIVE' || membership.account.status !== 'ACTIVE') {
      throw new ForbiddenException('SaaS organization membership is no longer active.');
    }
    if (!org || org.status === 'ARCHIVED') {
      throw new ForbiddenException('SaaS organization is inactive.');
    }

    const latestSub = org.subscriptions[0] || null;
    const accessEval = latestSub
      ? evaluateSubscriptionAccess(latestSub)
      : {
          accessAllowed: false,
          effectiveAccessStatus: 'EXPIRED' as const,
          reason: 'No active subscription found.',
        };

    const targetEnt = org.entitlements.find((e) => e.productCode === payload.targetProduct);
    if (!accessEval.accessAllowed || !targetEnt?.isEnabled) {
      throw new ForbiddenException(
        `Access denied: product ${payload.targetProduct} is not currently entitled for ${org.name}.`,
      );
    }

    return this.buildVerifiedPayload({
      claims: payload,
      organization: org,
      account: membership.account,
      membershipRole: membership.role,
      accessEval,
    });
  }

  /**
   * Verifies SaaS account email/password directly for CMMS/IoT product login and returns
   * verified organization, entitlement, and service-binding claims when CMMS or IOT_SCADA is active.
   */
  async verifyDirectCredentials(email: string, password: string) {
    const normalizedEmail = normalizeEmail(email);
    const account = await this.prisma.saasAccount.findUnique({
      where: { email: normalizedEmail },
      include: {
        memberships: {
          where: { status: 'ACTIVE' },
          orderBy: { createdAt: 'asc' },
          include: {
            organization: {
              include: {
                entitlements: true,
                serviceBindings: true,
                subscriptions: { orderBy: { createdAt: 'desc' }, take: 1 },
              },
            },
          },
        },
      },
    });

    if (!account || !(await bcrypt.compare(password, account.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (account.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account is disabled or suspended.');
    }

    const activeMemberships = account.memberships.filter(
      (m) => m.organization && m.organization.status !== 'ARCHIVED',
    );

    let eligibleMembership: (typeof activeMemberships)[number] | null = null;
    let eligibleAccessEval: ReturnType<typeof evaluateSubscriptionAccess> | null = null;

    for (const membership of activeMemberships) {
      const latestSub = membership.organization.subscriptions[0] || null;
      if (!latestSub) continue;
      const accessEval = evaluateSubscriptionAccess(latestSub);
      if (!accessEval.accessAllowed) continue;
      const cmmsEnt = membership.organization.entitlements.find((e) => e.productCode === 'CMMS');
      const iotEnt = membership.organization.entitlements.find((e) => e.productCode === 'IOT_SCADA');
      if (cmmsEnt?.isEnabled || iotEnt?.isEnabled) {
        eligibleMembership = membership;
        eligibleAccessEval = accessEval;
        break;
      }
    }

    if (!eligibleMembership || !eligibleAccessEval) {
      throw new ForbiddenException(
        'Your Gmark SaaS account does not currently have an active CMMS or Industrial IoT subscription.',
      );
    }

    const cmmsEnabled = Boolean(
      eligibleMembership.organization.entitlements.find((e) => e.productCode === 'CMMS')?.isEnabled,
    );
    const targetProduct: SaasProductCode = cmmsEnabled ? 'CMMS' : 'IOT_SCADA';

    await this.auditService.log({
      actorAccountId: account.id,
      organizationId: eligibleMembership.organization.id,
      action: 'SAAS_CMMS_DIRECT_LOGIN_VERIFIED',
      resourceType: 'SAAS_ACCOUNT',
      resourceId: account.id,
      metadata: { targetProduct },
    });

    return this.buildVerifiedPayload({
      claims: {
        tokenType: 'SAAS_DIRECT_CREDENTIALS',
        iss: 'gmark-saas-control-plane',
        aud: 'gmark-iot',
        targetProduct,
      },
      organization: eligibleMembership.organization,
      account,
      membershipRole: eligibleMembership.role,
      accessEval: eligibleAccessEval,
    });
  }

  private buildVerifiedPayload(params: {
    claims: Record<string, any>;
    organization: any;
    account: any;
    membershipRole: SaasMembershipRole;
    accessEval: {
      accessAllowed: boolean;
      effectiveAccessStatus: string;
    };
  }) {
    const { claims, organization: org, account, membershipRole, accessEval } = params;
    const erpEnt = org.entitlements.find((e: any) => e.productCode === 'ERP');
    const cmmsEnt = org.entitlements.find((e: any) => e.productCode === 'CMMS');
    const iotEnt = org.entitlements.find((e: any) => e.productCode === 'IOT_SCADA');

    const erpEnabled = Boolean(accessEval.accessAllowed && erpEnt?.isEnabled);
    const cmmsEnabled = Boolean(accessEval.accessAllowed && cmmsEnt?.isEnabled);
    const iotEnabled = Boolean(accessEval.accessAllowed && iotEnt?.isEnabled);

    return {
      claims,
      organization: {
        id: org.id,
        name: org.name,
        gstin: org.gstin,
      },
      account: {
        id: account.id,
        email: account.email,
        fullName: account.fullName,
        canonicalIdentityId: account.canonicalIdentityId,
      },
      membershipRole,
      subscriptionStatus: accessEval.effectiveAccessStatus,
      entitlements: {
        erpEnabled,
        cmmsEnabled,
        iotEnabled,
        effectiveModules: Array.from(
          new Set([
            ...(erpEnabled ? erpEnt?.effectiveModules || [] : []),
            ...(cmmsEnabled ? cmmsEnt?.effectiveModules || [] : []),
            ...(iotEnabled ? iotEnt?.effectiveModules || [] : []),
          ]),
        ),
        maxSeats: Math.max(erpEnt?.maxSeats || 0, cmmsEnt?.maxSeats || 0, iotEnt?.maxSeats || 0, 5),
        maxDevices: iotEnabled ? iotEnt?.maxDevices || 0 : 0,
        maxFacilities: Math.max(cmmsEnt?.maxFacilities || 0, iotEnt?.maxFacilities || 0, 1),
        version: Math.max(erpEnt?.version || 1, cmmsEnt?.version || 1, iotEnt?.version || 1),
      },
      serviceBindings: org.serviceBindings,
    };
  }

  /**
   * Exchanges a single-audience `gmark-erp` launch assertion into a scoped ERP session & JWT,
   * reusing/updating standard `Session` + Redis session revocation semantics.
   */
  async exchangeLaunchTokenForErpSession(
    launchToken: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const verified = await this.verifyLaunchAssertion(launchToken, 'gmark-erp');
    const erpBinding = verified.serviceBindings.find((b) => b.service === 'ERP_SERVICE');
    const targetErpUserId =
      verified.claims.externalUserId || erpBinding?.externalTenantId || null;

    if (!targetErpUserId) {
      throw new BadRequestException(
        'Organization ERP workspace binding has not finished provisioning yet.',
      );
    }

    const erpUser = await this.prisma.user.findUnique({
      where: { id: targetErpUserId },
      include: { shopDetail: true },
    });
    if (!erpUser || erpUser.isBlocked || erpUser.status === 'INACTIVE') {
      throw new ForbiddenException('Linked ERP user is blocked or inactive.');
    }

    const jti = crypto.randomUUID();
    const roleType = String(erpUser.role).toUpperCase();
    const username = erpUser.email || erpUser.username || erpUser.phone || verified.account.email;
    const payload = { sub: erpUser.id, username, role: roleType, jti };

    const secret = this.configService.get<string>('jwt.secret') || 'secret';
    const refreshSecret = this.configService.get<string>('jwt.refreshSecret') || 'refreshSecret';

    const accessToken = this.jwtService.sign(payload, {
      secret,
      expiresIn: (this.configService.get('jwt.expiration') || '1d') as any,
    });
    const refreshToken = this.jwtService.sign(payload, {
      secret: refreshSecret,
      expiresIn: '7d',
    });

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await this.prisma.session.create({
      data: {
        userId: erpUser.id,
        userType: roleType,
        jti,
        refreshTokenHash: await bcrypt.hash(refreshToken, 10),
        expiresAt,
      },
    });

    await this.prisma.user.update({
      where: { id: erpUser.id },
      data: { refresh_token: refreshToken },
    });

    const effectiveAdminId =
      roleType === 'USER' || roleType === 'OPERATOR'
        ? erpUser.adminId || erpUser.id
        : roleType === 'SUPERADMIN'
          ? null
          : erpUser.id;

    await this.auditService.log({
      actorAccountId: verified.account.id,
      organizationId: verified.organization.id,
      action: 'SAAS_ERP_SESSION_EXCHANGED',
      resourceType: 'SAAS_ORGANIZATION_SERVICE_BINDING',
      resourceId: erpBinding?.id || String(erpUser.id),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { erpUserId: erpUser.id, effectiveAdminId },
    });

    return {
      accessToken,
      refreshToken,
      organizationId: verified.organization.id,
      entitlements: verified.entitlements,
      user: {
        id: erpUser.id,
        effectiveAdminId,
        canonicalIdentityId: erpUser.canonicalIdentityId || verified.account.canonicalIdentityId,
        phone: erpUser.phone,
        name:
          `${erpUser.first_name || ''} ${erpUser.last_name || ''}`.trim() ||
          verified.account.fullName,
        email: erpUser.email || verified.account.email,
        username,
        role: roleType,
        approvalStatus: erpUser.approvalStatus,
        isOnboarded: Boolean((erpUser as any).isFirstTimeOnboardingComplete || erpUser.onboarded_at),
        isFirstTimeOnboardingComplete: Boolean(
          (erpUser as any).isFirstTimeOnboardingComplete || erpUser.onboarded_at,
        ),
        shopDetail: erpUser.shopDetail,
        saasOrganizationId: verified.organization.id,
      },
    };
  }
}

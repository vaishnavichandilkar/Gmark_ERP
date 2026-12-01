import { Injectable, NotFoundException, BadRequestException, Optional, Inject, forwardRef, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../../infrastructure/redis/redis.service';
import { PermissionsGuard } from '../../../common/guards/permission.guard';
import { CmmsClientService } from '../../integration/cmms-client.service';
import { SaasEntitlementEnforcementService } from '../../saas/saas-entitlement.enforcement';
import { CreateEmployeeDto, UpdateEmployeeDto } from './dto/employee-master.dto';
import { MasterStatus, Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';

export const ERP_PENDING_TEXT = '__PENDING__';
export const ERP_PENDING_MOBILE = '0000000000';
export const ERP_PENDING_AADHAAR = '000000000000';
export const ERP_PENDING_PAN = 'PENDINGPAN';
export const ERP_PENDING_EMAIL_SUFFIX = '@pending-erp.local';

const INDIAN_MOBILE_RE = /^[6-9]\d{9}$/;
const BASIC_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isErpPlaceholder(value?: string | null): boolean {
    if (value === undefined || value === null) return true;
    const trimmed = String(value).trim();
    if (!trimmed) return true;
    return (
        trimmed === ERP_PENDING_TEXT ||
        trimmed === ERP_PENDING_PAN ||
        trimmed === 'N/A' ||
        trimmed === ERP_PENDING_MOBILE ||
        trimmed === ERP_PENDING_AADHAAR ||
        trimmed.endsWith(ERP_PENDING_EMAIL_SUFFIX)
    );
}

export function cleanEmployeeField(value?: string | null): string {
    if (value === undefined || value === null) return '';
    const trimmed = String(value).trim();
    if (
        trimmed === ERP_PENDING_TEXT ||
        trimmed === ERP_PENDING_PAN ||
        trimmed.endsWith(ERP_PENDING_EMAIL_SUFFIX)
    ) {
        return '';
    }
    return trimmed;
}

export function isAtLeast18YearsApart(dobVal?: string | Date | null, dojVal?: string | Date | null): boolean {
    if (!dobVal || !dojVal) return false;
    const dob = new Date(dobVal);
    const doj = new Date(dojVal);
    if (isNaN(dob.getTime()) || isNaN(doj.getTime())) return false;
    let age = doj.getUTCFullYear() - dob.getUTCFullYear();
    const mDiff = doj.getUTCMonth() - dob.getUTCMonth();
    if (mDiff < 0 || (mDiff === 0 && doj.getUTCDate() < dob.getUTCDate())) {
        age -= 1;
    }
    return age >= 18;
}

export function computeEmployeeCompleteness(emp: any) {
    const missingErpFields: string[] = [];
    const missingCmmsFields: string[] = [];

    const hasLegacyShellPlaceholder =
        isErpPlaceholder(emp.address) ||
        isErpPlaceholder(emp.emergencyName) ||
        isErpPlaceholder(emp.aadhaarNo) ||
        isErpPlaceholder(emp.bankName) ||
        String(emp.personalEmail || '').trim().endsWith('@company.com') && isErpPlaceholder(emp.address);

    if (!emp.name || !String(emp.name).trim()) missingErpFields.push('Full Name');
    if (isErpPlaceholder(emp.address)) missingErpFields.push('Physical Address');
    if (isErpPlaceholder(emp.mobileNo)) missingErpFields.push('Mobile No');
    if (isErpPlaceholder(emp.department)) missingErpFields.push('Vertical / Department');
    if (
        isErpPlaceholder(emp.personalEmail) ||
        !BASIC_EMAIL_RE.test(String(emp.personalEmail || '').trim()) ||
        (hasLegacyShellPlaceholder && String(emp.personalEmail || '').trim().endsWith('@company.com'))
    ) {
        missingErpFields.push('Personal Email');
    }
    if (!emp.dateOfJoining) missingErpFields.push('Date of Joining');
    if (!emp.dob) missingErpFields.push('Date of Birth');
    if (isErpPlaceholder(emp.bloodGroup)) missingErpFields.push('Blood Group');
    if (isErpPlaceholder(emp.designation)) missingErpFields.push('Designation');
    if (isErpPlaceholder(emp.gender)) missingErpFields.push('Gender');
    if (isErpPlaceholder(emp.employmentType)) missingErpFields.push('Employment Type');
    if (!emp.salaryAmount || Number(emp.salaryAmount) <= 0) missingErpFields.push('Salary Amount');
    if (isErpPlaceholder(emp.paymentMode)) missingErpFields.push('Payment Mode');
    if (isErpPlaceholder(emp.emergencyName)) missingErpFields.push('Emergency Contact Name');
    if (isErpPlaceholder(emp.emergencyMobile)) missingErpFields.push('Emergency Contact Mobile');
    if (isErpPlaceholder(emp.aadhaarNo)) missingErpFields.push('Aadhaar No');
    if (isErpPlaceholder(emp.panNo) || (hasLegacyShellPlaceholder && emp.panNo === 'ABCDE1234F')) {
        missingErpFields.push('PAN No');
    }
    if (isErpPlaceholder(emp.bankName)) missingErpFields.push('Bank Name');
    if (isErpPlaceholder(emp.accountNumber)) missingErpFields.push('A/C Number');
    if (isErpPlaceholder(emp.ifscCode)) missingErpFields.push('IFSC Code');
    if (isErpPlaceholder(emp.branch)) missingErpFields.push('Branch');

    const officialEmail = cleanEmployeeField(emp.companyEmail);
    const mobileClean = cleanEmployeeField(emp.mobileNo);
    const personalClean = cleanEmployeeField(emp.personalEmail);

    if (!emp.employeeCode || !String(emp.employeeCode).trim()) missingCmmsFields.push('Employee Code');
    if (!emp.name || !String(emp.name).trim()) missingCmmsFields.push('Full Name');
    if (!mobileClean || !INDIAN_MOBILE_RE.test(mobileClean)) {
        missingCmmsFields.push('Mobile Number (10-digit Indian)');
    }
    if (!officialEmail || !BASIC_EMAIL_RE.test(officialEmail)) {
        missingCmmsFields.push('Official / Company Email');
    } else if (personalClean && personalClean.toLowerCase() === officialEmail.toLowerCase()) {
        missingCmmsFields.push('Official Email must differ from Personal Email');
    }
    if (!emp.dateOfJoining) missingCmmsFields.push('Date of Joining');
    if (!emp.dob) missingCmmsFields.push('Date of Birth');
    if (emp.dob && emp.dateOfJoining && !isAtLeast18YearsApart(emp.dob, emp.dateOfJoining)) {
        missingCmmsFields.push('Minimum 18 Years Age at Date of Joining');
    }
    if (isErpPlaceholder(emp.department)) missingCmmsFields.push('Department / Vertical');
    if (isErpPlaceholder(emp.designation)) missingCmmsFields.push('Designation');

    return {
        erpProfileComplete: missingErpFields.length === 0,
        missingErpFields,
        cmmsProfileComplete: missingCmmsFields.length === 0,
        missingCmmsFields,
    };
}

@Injectable()
export class EmployeeMasterService {
    private readonly logger = new Logger(EmployeeMasterService.name);

    constructor(
        private prisma: PrismaService,
        @Optional() private redisService?: RedisService,
        @Optional() @Inject(forwardRef(() => CmmsClientService)) private cmmsClient?: CmmsClientService,
        @Optional() private saasEntitlement?: SaasEntitlementEnforcementService,
    ) { }

    private serializeEmployee(emp: any, adminName: string, hasUserAccount = false) {
        const completeness = computeEmployeeCompleteness(emp);
        const isPendingErp = !completeness.erpProfileComplete;
        const cleanOrBlank = (val?: string | null) => {
            const c = cleanEmployeeField(val);
            if (!c) return '';
            if (
                isPendingErp &&
                (c === 'N/A' || c === '0000000000' || c === '000000000000')
            ) {
                return '';
            }
            return c;
        };

        return {
            ...emp,
            address: cleanOrBlank(emp.address),
            mobileNo: cleanOrBlank(emp.mobileNo),
            personalEmail: cleanOrBlank(emp.personalEmail),
            companyEmail: cleanEmployeeField(emp.companyEmail) || null,
            bloodGroup: cleanEmployeeField(emp.bloodGroup),
            gender: cleanEmployeeField(emp.gender),
            employmentType: cleanEmployeeField(emp.employmentType),
            paymentMode: cleanEmployeeField(emp.paymentMode),
            emergencyName: cleanOrBlank(emp.emergencyName),
            emergencyMobile: cleanOrBlank(emp.emergencyMobile),
            aadhaarNo: cleanOrBlank(emp.aadhaarNo),
            panNo: cleanOrBlank(emp.panNo),
            bankName: cleanOrBlank(emp.bankName),
            accountNumber: cleanOrBlank(emp.accountNumber),
            ifscCode: cleanOrBlank(emp.ifscCode),
            branch: cleanOrBlank(emp.branch),
            reportingToName: emp.reportingTo ? emp.reportingTo.name : adminName,
            salaryAmount: Number(emp.salaryAmount),
            hasUserAccount,
            ...completeness,
        };
    }

    private async hasCmmsOrIotEnabled(userId: number): Promise<boolean> {
        if (!this.cmmsClient) return false;
        if (this.saasEntitlement) {
            try {
                const resolved = await this.saasEntitlement.resolveEntitlementsForErpUser({
                    userId,
                    effectiveAdminId: userId,
                });
                if (resolved?.saasManaged) {
                    return Boolean(resolved.cmmsEnabled || resolved.iotEnabled);
                }
            } catch {
                // fallback below
            }
        }
        return true;
    }

    private async pushEmployeeToCmmsNonFatal(emp: any, adminName: string, tenantId: number) {
        if (!this.cmmsClient) return;
        const enabled = await this.hasCmmsOrIotEnabled(tenantId);
        if (!enabled) return;

        try {
            const cleanMobile = cleanEmployeeField(emp.mobileNo);
            const cleanOfficial = cleanEmployeeField(emp.companyEmail);
            const cleanPersonal = cleanEmployeeField(emp.personalEmail);
            await this.cmmsClient.request({
                method: 'POST',
                path: '/integration/internal/employees/sync',
                timeoutMs: 3500,
                body: {
                    erpTenantId: tenantId,
                    erpEmployeeId: emp.id,
                    employeeCode: emp.employeeCode,
                    fullName: emp.name,
                    mobileNumber: cleanMobile === '0000000000' ? '' : cleanMobile,
                    officialEmail: cleanOfficial || null,
                    personalEmail: cleanPersonal && cleanPersonal !== cleanOfficial ? cleanPersonal : null,
                    dateOfJoining: emp.dateOfJoining ? new Date(emp.dateOfJoining).toISOString() : null,
                    dateOfBirth: emp.dob ? new Date(emp.dob).toISOString() : null,
                    department: cleanEmployeeField(emp.department) || null,
                    designation: cleanEmployeeField(emp.designation) || 'Staff',
                    salaryPayout: Number(emp.salaryAmount) > 0 ? Number(emp.salaryAmount) : null,
                    reportingTo: emp.reportingTo?.name || (emp.reportingToId ? null : adminName) || null,
                },
            });
        } catch (err: any) {
            this.logger.warn(`Non-fatal ERP -> CMMS employee sync skipped for #${emp.id}: ${err?.message}`);
        }
    }

    async generateNextCode(userId: number): Promise<string> {
        const count = await this.prisma.employeeMaster.count({
            where: { userId }
        });
        const nextNum = count + 1;
        const codeStr = nextNum.toString().padStart(4, '0');
        return `EMP-${codeStr}`;
    }

    private async getAdminLabel(userId: number): Promise<string> {
        try {
            const adminUser = await this.prisma.user.findUnique({
                where: { id: userId },
                select: {
                    id: true,
                    first_name: true,
                    last_name: true,
                    username: true,
                    email: true,
                    phone: true,
                    shopDetail: {
                        select: { shopName: true }
                    }
                }
            });
            if (adminUser) {
                let name = [adminUser.first_name, adminUser.last_name].filter(Boolean).join(' ');

                if (!name && adminUser.phone) {
                    const up = await this.prisma.userProfile.findUnique({
                        where: { phone_number: adminUser.phone }
                    });
                    if (up?.name) name = up.name;
                }

                if (!name) {
                    name = adminUser.shopDetail?.shopName || adminUser.username || adminUser.email?.split('@')[0] || 'Admin';
                }

                return name;
            }
        } catch (err) {
            console.error('Failed to get admin label:', err);
        }
        return 'Admin';
    }

    async getReportingList(userId: number) {
        const adminName = await this.getAdminLabel(userId);

        const employees = await this.prisma.employeeMaster.findMany({
            where: { userId, status: 'ACTIVE' },
            select: {
                id: true,
                employeeCode: true,
                name: true,
                designation: true,
                department: true,
            },
            orderBy: { name: 'asc' }
        });

        return [
            {
                id: null,
                employeeCode: 'ADMIN',
                name: adminName,
                designation: null,
                department: 'Management'
            },
            ...employees
        ];
    }

    async create(dto: CreateEmployeeDto, userId: number) {
        let employeeCode = dto.employeeCode?.trim() || '';
        if (!employeeCode) {
            employeeCode = await this.generateNextCode(userId);
        } else {
            const codeConflict = await this.prisma.employeeMaster.findFirst({
                where: { userId, employeeCode: { equals: employeeCode, mode: 'insensitive' } },
                select: { id: true },
            });
            if (codeConflict) {
                throw new BadRequestException(`Employee Code "${employeeCode}" already exists.`);
            }
        }

        let reportingToId: number | null = null;
        const rawRepId = (dto as any).reportingToId;
        if (rawRepId !== undefined && rawRepId !== null && rawRepId !== '' && String(rawRepId) !== 'null' && String(rawRepId) !== 'ADMIN') {
            const parsed = Number(rawRepId);
            if (!isNaN(parsed) && parsed > 0) {
                reportingToId = parsed;
            }
        }

        let salaryAmount = new Prisma.Decimal(0);
        const rawSalary = (dto as any).salaryAmount;
        if (rawSalary !== undefined && rawSalary !== null && rawSalary !== '') {
            const parsed = Number(rawSalary);
            if (!isNaN(parsed) && parsed > 0) {
                salaryAmount = new Prisma.Decimal(Math.min(parsed, 9999999999.99));
            }
        }

        const doj = (dto.dateOfJoining && !isNaN(new Date(dto.dateOfJoining).getTime())) ? new Date(dto.dateOfJoining) : new Date();
        const dob = (dto.dob && !isNaN(new Date(dto.dob).getTime())) ? new Date(dto.dob) : new Date();

        const cleanName = (dto.name || '').trim();
        const address = (dto.address || '').trim() || ERP_PENDING_TEXT;
        const mobileNo = (dto.mobileNo || '').trim() || ERP_PENDING_MOBILE;
        const department = (dto.department || '').trim() || 'General';
        const personalEmail = (dto.personalEmail || '').trim() || `${(cleanName.toLowerCase().replace(/[^a-z0-9]/g, '.') || 'employee')}.${Date.now().toString(36)}${ERP_PENDING_EMAIL_SUFFIX}`;
        const bloodGroup = (dto.bloodGroup || '').trim() || ERP_PENDING_TEXT;
        const designation = (dto.designation || '').trim() || 'Staff';
        const gender = (dto.gender || '').trim() || ERP_PENDING_TEXT;
        const employmentType = (dto.employmentType || '').trim() || ERP_PENDING_TEXT;
        const paymentMode = (dto.paymentMode || '').trim() || ERP_PENDING_TEXT;
        const emergencyName = (dto.emergencyName || '').trim() || ERP_PENDING_TEXT;
        const emergencyMobile = (dto.emergencyMobile || '').trim() || ERP_PENDING_MOBILE;
        const aadhaarNo = (dto.aadhaarNo || '').trim() || ERP_PENDING_AADHAAR;
        const panNo = (dto.panNo || '').trim() || ERP_PENDING_PAN;

        try {
            const employee = await this.prisma.employeeMaster.create({
                data: {
                    employeeCode,
                    name: cleanName,
                    address,
                    mobileNo,
                    department,
                    personalEmail,
                    companyEmail: dto.companyEmail?.trim() || null,
                    shiftTiming: dto.shiftTiming?.trim() || null,
                    dateOfJoining: doj,
                    dob: dob,
                    bloodGroup,
                    designation,
                    gender,
                    employmentType,
                    reportingToId,
                    salaryAmount,
                    paymentMode,

                    // Emergency Contact
                    emergencyName,
                    emergencyMobile,

                    // Documents
                    aadhaarNo,
                    aadhaarDocUrl: dto.aadhaarDocUrl || null,
                    panNo,
                    panDocUrl: dto.panDocUrl || null,
                    esicNo: dto.esicNo || null,
                    esicDocUrl: dto.esicDocUrl || null,
                    uanNo: dto.uanNo || null,
                    uanDocUrl: dto.uanDocUrl || null,

                    // Bank Details
                    bankName: (dto.bankName || '').trim() || ERP_PENDING_TEXT,
                    accountNumber: (dto.accountNumber || '').trim() || ERP_PENDING_TEXT,
                    ifscCode: (dto.ifscCode || '').trim() || ERP_PENDING_TEXT,
                    branch: (dto.branch || '').trim() || ERP_PENDING_TEXT,

                    userId,
                    status: 'ACTIVE',
                },
                include: {
                    reportingTo: {
                        select: { id: true, name: true, designation: true }
                    }
                }
            });

            const adminName = await this.getAdminLabel(userId);
            await this.pushEmployeeToCmmsNonFatal(employee, adminName, userId);

            return this.serializeEmployee(employee, adminName);
        } catch (err: any) {
            console.error('Failed to create employee:', err);
            throw new BadRequestException(err?.message || 'Failed to create employee');
        }
    }

    private async reconcileEmployeesWithCmms(userId: number, adminName: string) {
        if (!this.cmmsClient) return;
        const enabled = await this.hasCmmsOrIotEnabled(userId);
        if (!enabled) return;

        try {
            const res = await this.cmmsClient.request<any[]>({
                method: 'GET',
                path: `/integration/internal/employees?erpTenantId=${userId}`,
                timeoutMs: 3000,
            });
            if (!Array.isArray(res) || res.length === 0) return;

            const existing = await this.prisma.employeeMaster.findMany({
                where: { userId },
                include: { reportingTo: { select: { id: true, name: true } } },
            });

            const byId = new Map(existing.map((e) => [e.id, e]));
            const byCode = new Map(
                existing.filter((e) => e.employeeCode).map((e) => [e.employeeCode.trim().toLowerCase(), e]),
            );
            const byOfficialEmail = new Map(
                existing.filter((e) => e.companyEmail).map((e) => [e.companyEmail!.trim().toLowerCase(), e]),
            );

            // Pull missing CMMS employees into ERP EmployeeMaster
            for (const cmmsEmp of res) {
                const matched =
                    (cmmsEmp.erpEmployeeId ? byId.get(Number(cmmsEmp.erpEmployeeId)) : undefined) ||
                    (cmmsEmp.employeeCode ? byCode.get(String(cmmsEmp.employeeCode).trim().toLowerCase()) : undefined) ||
                    (cmmsEmp.officialEmail ? byOfficialEmail.get(String(cmmsEmp.officialEmail).trim().toLowerCase()) : undefined);

                if (!matched) {
                    const synced = await this.syncExternalEmployeeFromCmms({
                        tenantId: userId,
                        cmmsEmployeeId: cmmsEmp.id,
                        employeeCode: cmmsEmp.employeeCode || undefined,
                        fullName: cmmsEmp.fullName,
                        mobileNumber: cmmsEmp.mobileNumber,
                        officialEmail: cmmsEmp.officialEmail || undefined,
                        personalEmail: cmmsEmp.personalEmail || undefined,
                        dateOfJoining: cmmsEmp.dateOfJoining || undefined,
                        dateOfBirth: cmmsEmp.dateOfBirth || undefined,
                        department: cmmsEmp.department || undefined,
                        designation: cmmsEmp.designation || undefined,
                        salaryPayout: cmmsEmp.salaryPayout ?? undefined,
                        reportingTo: cmmsEmp.reportingTo || undefined,
                    });
                    // Backfill erpEmployeeId in CMMS if it wasn't linked yet
                    if (synced?.id && !cmmsEmp.erpEmployeeId) {
                        await this.cmmsClient.request({
                            method: 'POST',
                            path: '/integration/internal/employees/sync',
                            timeoutMs: 2500,
                            body: {
                                erpTenantId: userId,
                                erpEmployeeId: synced.id,
                                cmmsEmployeeId: cmmsEmp.id,
                                employeeCode: synced.employeeCode,
                                fullName: synced.name,
                                mobileNumber: cmmsEmp.mobileNumber,
                                officialEmail: cmmsEmp.officialEmail || null,
                            },
                        }).catch(() => {});
                    }
                }
            }

            // Push ERP-only employees up to CMMS if missing in CMMS response
            const cmmsErpIds = new Set(res.map((e) => Number(e.erpEmployeeId)).filter((n) => n > 0));
            const cmmsCodes = new Set(res.filter((e) => e.employeeCode).map((e) => String(e.employeeCode).trim().toLowerCase()));
            for (const erpEmp of existing) {
                const inCmms =
                    cmmsErpIds.has(erpEmp.id) ||
                    (erpEmp.employeeCode && cmmsCodes.has(erpEmp.employeeCode.trim().toLowerCase()));
                if (!inCmms) {
                    await this.pushEmployeeToCmmsNonFatal(erpEmp, adminName, userId);
                }
            }
        } catch (err: any) {
            this.logger.warn(`Non-fatal CMMS employee reconciliation skipped: ${err?.message}`);
        }
    }

    async findAll(userId: number, query: { search?: string; department?: string; status?: string }) {
        if (!userId) return [];
        const adminName = await this.getAdminLabel(userId);
        await this.reconcileEmployeesWithCmms(userId, adminName);

        const normalizedStatus = (query.status || 'ACTIVE').toUpperCase();
        const where: Prisma.EmployeeMasterWhereInput = {
            userId,
        };

        if (normalizedStatus !== 'ALL') {
            where.status = normalizedStatus === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
        }

        if (query.department && query.department !== 'ALL') {
            where.department = query.department;
        }

        if (query.search) {
            const s = query.search.trim();
            where.OR = [
                { name: { contains: s, mode: 'insensitive' } },
                { employeeCode: { contains: s, mode: 'insensitive' } },
                { department: { contains: s, mode: 'insensitive' } },
                { designation: { contains: s, mode: 'insensitive' } },
                { mobileNo: { contains: s, mode: 'insensitive' } },
                { panNo: { contains: s, mode: 'insensitive' } },
                { bankName: { contains: s, mode: 'insensitive' } },
                { accountNumber: { contains: s, mode: 'insensitive' } },
                { ifscCode: { contains: s, mode: 'insensitive' } },
                { branch: { contains: s, mode: 'insensitive' } },
            ];
        }

        const employees = await this.prisma.employeeMaster.findMany({
            where,
            include: {
                reportingTo: {
                    select: { id: true, name: true, designation: true }
                }
            },
            orderBy: { createdAt: 'desc' }
        });

        const usernames = employees.map(e => e.employeeCode).filter(Boolean);
        let userSet = new Set<string>();
        if (usernames.length > 0) {
            const existingUsers = await this.prisma.user.findMany({
                where: {
                    username: { in: usernames },
                },
                select: { username: true }
            });
            userSet = new Set(existingUsers.map(u => u.username).filter(Boolean) as string[]);
        }

        return employees.map(emp => this.serializeEmployee(emp, adminName, userSet.has(emp.employeeCode)));
    }

    async findOne(id: number, userId: number) {
        const adminName = await this.getAdminLabel(userId);

        const emp = await this.prisma.employeeMaster.findFirst({
            where: { id, userId },
            include: {
                reportingTo: {
                    select: { id: true, name: true, designation: true }
                }
            }
        });

        if (!emp) {
            throw new NotFoundException('Employee record not found');
        }

        return this.serializeEmployee(emp, adminName);
    }

    async update(id: number, dto: UpdateEmployeeDto, userId: number) {
        await this.findOne(id, userId);

        let reportingToId: number | null | undefined = undefined;
        const rawRepId = (dto as any).reportingToId;
        if (rawRepId !== undefined) {
            if (rawRepId === null || rawRepId === '' || String(rawRepId) === 'null' || String(rawRepId) === 'ADMIN') {
                reportingToId = null;
            } else {
                const parsed = Number(rawRepId);
                if (!isNaN(parsed) && parsed > 0) {
                    reportingToId = parsed;
                }
            }
        }

        let salaryAmount: Prisma.Decimal | undefined = undefined;
        const rawSalary = (dto as any).salaryAmount;
        if (rawSalary !== undefined) {
            if (rawSalary === null || rawSalary === '') {
                salaryAmount = new Prisma.Decimal(0);
            } else {
                const parsed = Number(rawSalary);
                if (!isNaN(parsed) && parsed >= 0) {
                    salaryAmount = new Prisma.Decimal(Math.min(parsed, 9999999999.99));
                }
            }
        }

        const updateData: any = {};
        if (dto.employeeCode !== undefined && dto.employeeCode.trim()) updateData.employeeCode = dto.employeeCode.trim();
        if (dto.name !== undefined) updateData.name = dto.name.trim();
        if (dto.address !== undefined) updateData.address = dto.address.trim() || ERP_PENDING_TEXT;
        if (dto.mobileNo !== undefined) updateData.mobileNo = dto.mobileNo.trim() || ERP_PENDING_MOBILE;
        if (dto.department !== undefined) updateData.department = dto.department.trim() || 'General';
        if (dto.personalEmail !== undefined) updateData.personalEmail = dto.personalEmail.trim();
        if (dto.companyEmail !== undefined) updateData.companyEmail = dto.companyEmail?.trim() || null;
        if (dto.shiftTiming !== undefined) updateData.shiftTiming = dto.shiftTiming?.trim() || null;
        if (dto.dateOfJoining !== undefined && dto.dateOfJoining) updateData.dateOfJoining = new Date(dto.dateOfJoining);
        if (dto.dob !== undefined && dto.dob) updateData.dob = new Date(dto.dob);
        if (dto.bloodGroup !== undefined) updateData.bloodGroup = dto.bloodGroup.trim() || ERP_PENDING_TEXT;
        if (dto.designation !== undefined) updateData.designation = dto.designation.trim() || 'Staff';
        if (dto.gender !== undefined) updateData.gender = dto.gender.trim() || ERP_PENDING_TEXT;
        if (dto.employmentType !== undefined) updateData.employmentType = dto.employmentType.trim() || ERP_PENDING_TEXT;
        if (reportingToId !== undefined) updateData.reportingToId = reportingToId;
        if (salaryAmount !== undefined) updateData.salaryAmount = salaryAmount;
        if (dto.paymentMode !== undefined) updateData.paymentMode = dto.paymentMode.trim() || ERP_PENDING_TEXT;
        if (dto.emergencyName !== undefined) updateData.emergencyName = dto.emergencyName.trim() || ERP_PENDING_TEXT;
        if (dto.emergencyMobile !== undefined) updateData.emergencyMobile = dto.emergencyMobile.trim() || ERP_PENDING_MOBILE;
        if (dto.aadhaarNo !== undefined) updateData.aadhaarNo = dto.aadhaarNo.trim() || ERP_PENDING_AADHAAR;
        if (dto.aadhaarDocUrl !== undefined) updateData.aadhaarDocUrl = dto.aadhaarDocUrl || null;
        if (dto.panNo !== undefined) updateData.panNo = dto.panNo.trim() || ERP_PENDING_PAN;
        if (dto.panDocUrl !== undefined) updateData.panDocUrl = dto.panDocUrl || null;
        if (dto.esicNo !== undefined) updateData.esicNo = dto.esicNo || null;
        if (dto.esicDocUrl !== undefined) updateData.esicDocUrl = dto.esicDocUrl || null;
        if (dto.uanNo !== undefined) updateData.uanNo = dto.uanNo || null;
        if (dto.uanDocUrl !== undefined) updateData.uanDocUrl = dto.uanDocUrl || null;
        if (dto.bankName !== undefined) updateData.bankName = dto.bankName.trim() || ERP_PENDING_TEXT;
        if (dto.accountNumber !== undefined) updateData.accountNumber = dto.accountNumber.trim() || ERP_PENDING_TEXT;
        if (dto.ifscCode !== undefined) updateData.ifscCode = dto.ifscCode.trim() || ERP_PENDING_TEXT;
        if (dto.branch !== undefined) updateData.branch = dto.branch.trim() || ERP_PENDING_TEXT;

        try {
            const updated = await this.prisma.employeeMaster.update({
                where: { id },
                data: updateData,
                include: {
                    reportingTo: {
                        select: { id: true, name: true, designation: true }
                    }
                }
            });

            const adminName = await this.getAdminLabel(userId);
            await this.pushEmployeeToCmmsNonFatal(updated, adminName, userId);

            return this.serializeEmployee(updated, adminName);
        } catch (err: any) {
            console.error('Failed to update employee:', err);
            throw new BadRequestException(err?.message || 'Failed to update employee');
        }
    }

    async listForInternalSync(userId: number) {
        if (!userId) return [];
        const adminName = await this.getAdminLabel(userId);
        const employees = await this.prisma.employeeMaster.findMany({
            where: { userId },
            include: {
                reportingTo: { select: { id: true, name: true, designation: true } },
            },
            orderBy: { createdAt: 'desc' },
        });
        return employees.map((emp) => this.serializeEmployee(emp, adminName));
    }

    async syncExternalEmployeeFromCmms(payload: {
        tenantId: number;
        erpEmployeeId?: number;
        cmmsEmployeeId?: number;
        employeeCode?: string;
        fullName: string;
        mobileNumber?: string;
        officialEmail?: string;
        personalEmail?: string;
        dateOfJoining?: string;
        dateOfBirth?: string;
        department?: string;
        designation?: string;
        salaryPayout?: number;
        reportingTo?: string;
        status?: string;
        address?: string;
        shiftTiming?: string;
        bloodGroup?: string;
        gender?: string;
        employmentType?: string;
        paymentMode?: string;
        emergencyName?: string;
        emergencyMobile?: string;
        aadhaarNo?: string;
        aadhaarDocUrl?: string;
        panNo?: string;
        panDocUrl?: string;
        esicNo?: string;
        esicDocUrl?: string;
        uanNo?: string;
        uanDocUrl?: string;
        bankName?: string;
        accountNumber?: string;
        ifscCode?: string;
        branch?: string;
    }) {
        const tenantId = Number(payload.tenantId);
        if (!tenantId) {
            throw new BadRequestException('tenantId is required.');
        }

        const adminName = await this.getAdminLabel(tenantId);
        const tenantEmployees = await this.prisma.employeeMaster.findMany({
            where: { userId: tenantId },
            include: { reportingTo: { select: { id: true, name: true, designation: true } } },
        });

        const codeLower = payload.employeeCode?.trim().toLowerCase();
        const officialLower = payload.officialEmail?.trim().toLowerCase();
        const personalLower = payload.personalEmail?.trim().toLowerCase();

        let matched =
            (payload.erpEmployeeId
                ? tenantEmployees.find((e) => e.id === Number(payload.erpEmployeeId))
                : undefined) ||
            (codeLower
                ? tenantEmployees.find((e) => e.employeeCode?.trim().toLowerCase() === codeLower)
                : undefined) ||
            (officialLower
                ? tenantEmployees.find((e) => e.companyEmail?.trim().toLowerCase() === officialLower)
                : undefined) ||
            (personalLower
                ? tenantEmployees.find((e) => e.personalEmail?.trim().toLowerCase() === personalLower)
                : undefined);

        let reportingToId: number | null | undefined = undefined;
        if (payload.reportingTo !== undefined) {
            const repTrimmed = (payload.reportingTo || '').trim();
            if (!repTrimmed || repTrimmed.toLowerCase() === adminName.toLowerCase() || repTrimmed.toLowerCase() === 'admin') {
                reportingToId = null;
            } else {
                const manager = tenantEmployees.find(
                    (e) =>
                        e.name.trim().toLowerCase() === repTrimmed.toLowerCase() ||
                        e.employeeCode.trim().toLowerCase() === repTrimmed.toLowerCase(),
                );
                if (manager) reportingToId = manager.id;
            }
        }

        const nonEmpty = (val?: string | null) =>
            val !== undefined && val !== null && String(val).trim() !== '' ? String(val).trim() : undefined;

        const cleanName = (payload.fullName || matched?.name || 'Employee').trim();

        if (!matched) {
            let finalCode = nonEmpty(payload.employeeCode);
            if (!finalCode || tenantEmployees.some((e) => e.employeeCode.toLowerCase() === finalCode!.toLowerCase())) {
                finalCode = await this.generateNextCode(tenantId);
            }
            const fallbackEmailSlug = `${(cleanName.toLowerCase().replace(/[^a-z0-9]/g, '.') || 'emp')}.${finalCode.toLowerCase()}`;
            const created = await this.prisma.employeeMaster.create({
                data: {
                    employeeCode: finalCode,
                    name: cleanName,
                    address: nonEmpty(payload.address) || ERP_PENDING_TEXT,
                    mobileNo: nonEmpty(payload.mobileNumber) || ERP_PENDING_MOBILE,
                    department: nonEmpty(payload.department) || 'General',
                    personalEmail: nonEmpty(payload.personalEmail) || `${fallbackEmailSlug}${ERP_PENDING_EMAIL_SUFFIX}`,
                    companyEmail: nonEmpty(payload.officialEmail) || null,
                    shiftTiming: nonEmpty(payload.shiftTiming) || null,
                    dateOfJoining: payload.dateOfJoining && !isNaN(new Date(payload.dateOfJoining).getTime()) ? new Date(payload.dateOfJoining) : new Date(),
                    dob: payload.dateOfBirth && !isNaN(new Date(payload.dateOfBirth).getTime()) ? new Date(payload.dateOfBirth) : new Date(),
                    bloodGroup: nonEmpty(payload.bloodGroup) || ERP_PENDING_TEXT,
                    designation: nonEmpty(payload.designation) || 'Staff',
                    gender: nonEmpty(payload.gender) || ERP_PENDING_TEXT,
                    employmentType: nonEmpty(payload.employmentType) || ERP_PENDING_TEXT,
                    reportingToId: reportingToId ?? null,
                    salaryAmount:
                        payload.salaryPayout !== undefined && payload.salaryPayout !== null && Number(payload.salaryPayout) > 0
                            ? new Prisma.Decimal(Math.min(Number(payload.salaryPayout), 9999999999.99))
                            : new Prisma.Decimal(0),
                    paymentMode: nonEmpty(payload.paymentMode) || ERP_PENDING_TEXT,
                    emergencyName: nonEmpty(payload.emergencyName) || ERP_PENDING_TEXT,
                    emergencyMobile: nonEmpty(payload.emergencyMobile) || ERP_PENDING_MOBILE,
                    aadhaarNo: nonEmpty(payload.aadhaarNo) || ERP_PENDING_AADHAAR,
                    aadhaarDocUrl: nonEmpty(payload.aadhaarDocUrl) || null,
                    panNo: nonEmpty(payload.panNo) || ERP_PENDING_PAN,
                    panDocUrl: nonEmpty(payload.panDocUrl) || null,
                    esicNo: nonEmpty(payload.esicNo) || null,
                    esicDocUrl: nonEmpty(payload.esicDocUrl) || null,
                    uanNo: nonEmpty(payload.uanNo) || null,
                    uanDocUrl: nonEmpty(payload.uanDocUrl) || null,
                    bankName: nonEmpty(payload.bankName) || ERP_PENDING_TEXT,
                    accountNumber: nonEmpty(payload.accountNumber) || ERP_PENDING_TEXT,
                    ifscCode: nonEmpty(payload.ifscCode) || ERP_PENDING_TEXT,
                    branch: nonEmpty(payload.branch) || ERP_PENDING_TEXT,
                    userId: tenantId,
                    status: payload.status === 'INACTIVE' ? MasterStatus.INACTIVE : MasterStatus.ACTIVE,
                },
                include: { reportingTo: { select: { id: true, name: true, designation: true } } },
            });
            return this.serializeEmployee(created, adminName);
        }

        const updateData: any = {};
        if (nonEmpty(payload.fullName)) updateData.name = cleanName;
        if (nonEmpty(payload.employeeCode)) {
            const clash = tenantEmployees.some(
                (e) => e.id !== matched!.id && e.employeeCode.toLowerCase() === payload.employeeCode!.trim().toLowerCase(),
            );
            if (!clash) updateData.employeeCode = payload.employeeCode!.trim();
        }
        if (nonEmpty(payload.mobileNumber)) updateData.mobileNo = payload.mobileNumber!.trim();
        if (payload.officialEmail !== undefined) updateData.companyEmail = nonEmpty(payload.officialEmail) || null;
        if (nonEmpty(payload.personalEmail)) updateData.personalEmail = payload.personalEmail!.trim();
        if (payload.dateOfJoining && !isNaN(new Date(payload.dateOfJoining).getTime())) updateData.dateOfJoining = new Date(payload.dateOfJoining);
        if (payload.dateOfBirth && !isNaN(new Date(payload.dateOfBirth).getTime())) updateData.dob = new Date(payload.dateOfBirth);
        if (nonEmpty(payload.department)) updateData.department = payload.department!.trim();
        if (nonEmpty(payload.designation)) updateData.designation = payload.designation!.trim();
        if (payload.salaryPayout !== undefined && payload.salaryPayout !== null && Number(payload.salaryPayout) >= 0) {
            if (Number(payload.salaryPayout) > 0 || Number(matched.salaryAmount) <= 0) {
                updateData.salaryAmount = new Prisma.Decimal(Math.min(Number(payload.salaryPayout), 9999999999.99));
            }
        }
        if (reportingToId !== undefined) updateData.reportingToId = reportingToId;
        if (payload.status === 'ACTIVE' || payload.status === 'INACTIVE') updateData.status = payload.status;

        // Apply ERP-specific extra fields ONLY when explicitly provided (preserving existing ERP fields)
        if (nonEmpty(payload.address)) updateData.address = payload.address!.trim();
        if (payload.shiftTiming !== undefined) updateData.shiftTiming = nonEmpty(payload.shiftTiming) || null;
        if (nonEmpty(payload.bloodGroup)) updateData.bloodGroup = payload.bloodGroup!.trim();
        if (nonEmpty(payload.gender)) updateData.gender = payload.gender!.trim();
        if (nonEmpty(payload.employmentType)) updateData.employmentType = payload.employmentType!.trim();
        if (nonEmpty(payload.paymentMode)) updateData.paymentMode = payload.paymentMode!.trim();
        if (nonEmpty(payload.emergencyName)) updateData.emergencyName = payload.emergencyName!.trim();
        if (nonEmpty(payload.emergencyMobile)) updateData.emergencyMobile = payload.emergencyMobile!.trim();
        if (nonEmpty(payload.aadhaarNo)) updateData.aadhaarNo = payload.aadhaarNo!.trim();
        if (payload.aadhaarDocUrl !== undefined) updateData.aadhaarDocUrl = nonEmpty(payload.aadhaarDocUrl) || null;
        if (nonEmpty(payload.panNo)) updateData.panNo = payload.panNo!.trim().toUpperCase();
        if (payload.panDocUrl !== undefined) updateData.panDocUrl = nonEmpty(payload.panDocUrl) || null;
        if (payload.esicNo !== undefined) updateData.esicNo = nonEmpty(payload.esicNo) || null;
        if (payload.esicDocUrl !== undefined) updateData.esicDocUrl = nonEmpty(payload.esicDocUrl) || null;
        if (payload.uanNo !== undefined) updateData.uanNo = nonEmpty(payload.uanNo) || null;
        if (payload.uanDocUrl !== undefined) updateData.uanDocUrl = nonEmpty(payload.uanDocUrl) || null;
        if (nonEmpty(payload.bankName)) updateData.bankName = payload.bankName!.trim();
        if (nonEmpty(payload.accountNumber)) updateData.accountNumber = payload.accountNumber!.trim();
        if (nonEmpty(payload.ifscCode)) updateData.ifscCode = payload.ifscCode!.trim().toUpperCase();
        if (nonEmpty(payload.branch)) updateData.branch = payload.branch!.trim();

        const saved = await this.prisma.employeeMaster.update({
            where: { id: matched.id },
            data: updateData,
            include: { reportingTo: { select: { id: true, name: true, designation: true } } },
        });
        return this.serializeEmployee(saved, adminName);
    }

    async remove(id: number, userId: number) {
        return this.toggleStatus(id, userId, 'INACTIVE');
    }

    async toggleStatus(id: number, userId: number, requestedStatus?: 'ACTIVE' | 'INACTIVE') {
        const emp = await this.findOne(id, userId);
        const nextStatus: MasterStatus = requestedStatus
            ? (requestedStatus === 'INACTIVE' ? MasterStatus.INACTIVE : MasterStatus.ACTIVE)
            : (emp.status === 'ACTIVE' ? MasterStatus.INACTIVE : MasterStatus.ACTIVE);
        const isActive = nextStatus === MasterStatus.ACTIVE;

        let revokedJtis: string[] = [];

        await this.prisma.$transaction(async (tx) => {
            await tx.employeeMaster.update({
                where: { id },
                data: { status: nextStatus }
            });

            let linkedUserId: number | null = null;
            if (emp.employeeCode) {
                const linkedUser = await tx.user.findFirst({
                    where: {
                        username: emp.employeeCode,
                        deleted_at: null,
                        OR: [{ adminId: userId }, { id: userId }],
                    }
                });

                if (linkedUser) {
                    linkedUserId = linkedUser.id;
                    await tx.user.update({
                        where: { id: linkedUser.id },
                        data: {
                            status: nextStatus,
                            ...(isActive ? {} : { refresh_token: null }),
                        }
                    });

                    if (!isActive) {
                        const activeSessions = await tx.session.findMany({
                            where: { userId: linkedUser.id, isRevoked: false },
                            select: { jti: true }
                        });
                        revokedJtis = activeSessions.map(s => s.jti);

                        await tx.session.updateMany({
                            where: { userId: linkedUser.id, isRevoked: false },
                            data: { isRevoked: true }
                        });
                    }
                }
            }

            await tx.userAccessProfile.upsert({
                where: { employeeId: id },
                update: {
                    isAccessActive: isActive,
                    ...(linkedUserId ? { linkedUserId } : {}),
                    lastModifiedBy: userId,
                    updatedBy: userId,
                },
                create: {
                    employeeId: id,
                    linkedUserId,
                    isAccessActive: isActive,
                    lastModifiedBy: userId,
                    createdBy: userId,
                    updatedBy: userId,
                }
            });
        });

        PermissionsGuard.invalidateEmployeeCache(id);
        if (this.redisService) {
            await this.redisService.del(`ac:emp_perms:${id}`);
            for (const jti of revokedJtis) {
                await this.redisService.revokeSession(jti);
            }
        }

        return {
            id,
            status: nextStatus,
            message: `Employee marked as ${isActive ? 'Active' : 'Inactive'} successfully`
        };
    }

    async createUserForEmployee(id: number, adminId: number) {
        const employee = await this.findOne(id, adminId);
        if (!employee) {
            throw new NotFoundException('Employee record not found');
        }

        const username = employee.employeeCode;
        const defaultPassword = 'password';
        const passwordHash = await bcrypt.hash(defaultPassword, 10);

        const [firstName, ...lastNameParts] = (employee.name || '').trim().split(' ');
        const lastName = lastNameParts.join(' ');

        // Full access permissions for all modules
        const fullPermissions = {
            Dashboard: { canView: true, canCreate: true, canUpdate: true, canDelete: true },
            Reports: { canView: true, canCreate: true, canUpdate: true, canDelete: true },
            Masters: { canView: true, canCreate: true, canUpdate: true, canDelete: true },
            Purchase: { canView: true, canCreate: true, canUpdate: true, canDelete: true },
            Sales: { canView: true, canCreate: true, canUpdate: true, canDelete: true },
            Finance: { canView: true, canCreate: true, canUpdate: true, canDelete: true },
            Settings: { canView: true, canCreate: true, canUpdate: true, canDelete: true },
        };

        const existingUser = await this.prisma.user.findFirst({
            where: { username }
        });

        if (existingUser) {
            await this.prisma.user.update({
                where: { id: existingUser.id },
                data: {
                    first_name: firstName,
                    last_name: lastName || null,
                    email: employee.companyEmail || employee.personalEmail || existingUser.email,
                    phone: employee.mobileNo || existingUser.phone,
                    passwordHash,
                    role: 'operator',
                    status: 'ACTIVE',
                    permissions: fullPermissions,
                }
            });

            return {
                message: `User account updated successfully for ${employee.name}`,
                username,
                password: defaultPassword,
                updated: true,
            };
        }

        const newUser = await this.prisma.user.create({
            data: {
                first_name: firstName,
                last_name: lastName || null,
                email: employee.companyEmail || employee.personalEmail || null,
                phone: employee.mobileNo || null,
                username,
                role: 'operator',
                adminId,
                status: 'ACTIVE',
                approvalStatus: 'APPROVED',
                isApproved: true,
                passwordHash,
                permissions: fullPermissions,
            }
        });

        return {
            message: `User account created successfully for ${employee.name}`,
            username,
            password: defaultPassword,
            created: true,
            user: { id: newUser.id, username: newUser.username }
        };
    }
}

import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { Prisma, MasterStatus } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { PermissionsGuard } from '../../common/guards/permission.guard';
import { SaasEntitlementEnforcementService } from '../saas/saas-entitlement.enforcement';
import { seedModulesMaster } from './access-control.seed';
import {
  AccessUserStatusFilter,
  GetAccessUsersQueryDto,
  ModulePermissionItemDto,
  RoleModulePermissionItemDto,
  SaveEmployeePermissionsDto,
  SaveRoleDto,
} from './dto/access-control.dto';

export interface PermissionFlags {
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canView: boolean;
  canPrint: boolean;
  canImport: boolean;
  canExport: boolean;
}

export interface ProductEntitlementFlags {
  erpEnabled: boolean;
  cmmsEnabled: boolean;
  iotEnabled: boolean;
}

const DEFAULT_PERMISSION_FLAGS: PermissionFlags = {
  canAdd: false,
  canEdit: false,
  canDelete: false,
  canView: false,
  canPrint: false,
  canImport: false,
  canExport: false,
};

const HIDDEN_ACCESS_CONTROL_MODULE_KEYS = new Set([
  'INVENTORY',
  'REPORT_INVENTORY',
]);

const ROLE_TEMPLATE_AUDIT_ACTION = 'ERP_ACCESS_ROLE_TEMPLATE';
const GENERIC_DESIGNATIONS = new Set(['staff', 'employee', '']);

const CMMS_TO_ERP_MODULE_MAP: Record<string, string[]> = {
  erp_dashboard: ['DASHBOARD'],
  erp_reports: ['REPORT'],
  erp_report_all: ['REPORT_ALL'],
  erp_report_purchase: ['REPORT_PURCHASE'],
  erp_report_purchase_summary: ['REPORT_PURCHASE_SUMMARY'],
  erp_report_purchase_outstanding: ['REPORT_PURCHASE_OUTSTANDING'],
  erp_report_sales: ['REPORT_SALES'],
  erp_report_sales_overall: ['REPORT_SALES_OVERALL'],
  erp_report_customer_sales: ['REPORT_CUSTOMER_SALES'],
  erp_report_sales_outstanding: ['REPORT_SALES_OUTSTANDING'],
  erp_report_financial: ['REPORT_FINANCIAL'],
  erp_report_profit_loss: ['REPORT_PROFIT_LOSS'],
  erp_report_balance_sheet: ['REPORT_BALANCE_SHEET'],
  erp_masters: ['MASTERS'],
  erp_master_group: ['MASTER_GROUP'],
  erp_master_vertical: ['MASTER_VERTICAL'],
  erp_master_cost_centre: ['MASTER_COST_CENTRE'],
  erp_master_shift: ['MASTER_SHIFT'],
  erp_master_employee: ['MASTER_EMPLOYEE'],
  erp_master_account: ['MASTER_ACCOUNT'],
  erp_master_unit: ['MASTER_UNIT'],
  erp_master_category: ['MASTER_CATEGORY'],
  erp_master_hsn: ['MASTER_HSN'],
  erp_master_tds: ['MASTER_TDS'],
  erp_master_product: ['MASTER_PRODUCT'],
  erp_master_project: ['MASTER_PROJECT'],
  erp_master_asset: ['MASTER_ASSET'],
  erp_purchase: ['PURCHASE'],
  erp_purchase_order: ['PURCHASE_ORDER'],
  erp_purchase_grn: ['PURCHASE_GRN'],
  erp_purchase_invoice: ['PURCHASE_INVOICE'],
  erp_sales: ['SALES'],
  erp_sales_order: ['SALES_ORDER'],
  erp_sales_challan: ['SALES_CHALLAN'],
  erp_sales_invoice: ['SALES_INVOICE'],
  erp_finance: ['FINANCE'],
  erp_finance_ledger: ['FINANCE_LEDGER'],
  erp_finance_receipt_voucher: ['FINANCE_RECEIPT_VOUCHER'],
  erp_finance_payment_voucher: ['FINANCE_PAYMENT_VOUCHER'],
  erp_finance_contra_voucher: ['FINANCE_CONTRA_VOUCHER'],
  erp_finance_journal_voucher: ['FINANCE_JOURNAL_VOUCHER'],
  erp_finance_settlement: ['FINANCE_SETTLEMENT'],
  erp_settings: ['SETTINGS'],
  erp_settings_system: ['SETTINGS_SYSTEM'],
  erp_settings_user_access: ['SETTINGS_USER_ACCESS'],
  master_employee: ['MASTER_EMPLOYEE'],
  work_orders: ['WORK_ORDERS', 'WORK_ORDERS_MANAGE'],
  wo_edit: ['WORK_ORDERS_MANAGE'],
  wo_approve: ['WORK_ORDERS_APPROVE'],
  wo_report: ['WORK_ORDERS_REPORT'],
  dashboard_iot: ['SCADA_IOT'],
  devices: ['SCADA_IOT', 'SCADA_DEVICES', 'SCADA_ALERTS'],
  manage_access: ['SETTINGS_USER_ACCESS'],
};

@Injectable()
export class AccessControlService implements OnModuleInit {
  constructor(
    private prisma: PrismaService,
    private redisService: RedisService,
    @Optional() private readonly saasEntitlement?: SaasEntitlementEnforcementService,
  ) {}

  async onModuleInit() {
    try {
      await seedModulesMaster(this.prisma);
    } catch (err) {
      console.error('[AccessControl] Failed to auto-seed modules_master:', err);
    }
  }

  private async invalidateEmployeeCache(employeeId: number) {
    PermissionsGuard.invalidateEmployeeCache(employeeId);
    await this.redisService.del(`ac:emp_perms:${employeeId}`);
  }

  private async resolveEmployeeForAdmin(adminId: number, employeeId: number) {
    const employee = await this.prisma.employeeMaster.findFirst({
      where: {
        id: employeeId,
        userId: adminId,
      },
      include: {
        accessProfile: true,
      },
    });

    if (!employee) {
      throw new NotFoundException(
        `Employee #${employeeId} not found in your organization.`,
      );
    }

    return employee;
  }

  private buildModulesTree(
    allModules: Array<{
      id: string;
      parentId: string | null;
      moduleKey: string;
      moduleName: string;
      displayOrder: number;
      isActive: boolean;
    }>,
    permissionByModuleId?: Map<string, PermissionFlags>,
  ) {
    const nodeMap = new Map<string, any>();

    for (const mod of allModules) {
      const perm = permissionByModuleId?.get(mod.id) || { ...DEFAULT_PERMISSION_FLAGS };
      nodeMap.set(mod.id, {
        id: mod.id,
        parentId: mod.parentId,
        moduleKey: mod.moduleKey,
        moduleName: mod.moduleName,
        displayOrder: mod.displayOrder,
        isActive: mod.isActive,
        ...(permissionByModuleId ? { permissions: perm } : {}),
        children: [],
      });
    }

    const roots: any[] = [];
    for (const mod of allModules) {
      const node = nodeMap.get(mod.id);
      if (mod.parentId && nodeMap.has(mod.parentId)) {
        nodeMap.get(mod.parentId).children.push(node);
      } else {
        roots.push(node);
      }
    }

    return roots;
  }

  private toRoleKey(name: string): string {
    const cleaned = (name || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return cleaned || 'role';
  }

  private async resolveProductEntitlements(user?: any): Promise<ProductEntitlementFlags> {
    if (!user || !this.saasEntitlement) {
      return { erpEnabled: true, cmmsEnabled: true, iotEnabled: true };
    }
    try {
      const resolved = await this.saasEntitlement.resolveEntitlementsForErpUser(user);
      if (!resolved?.saasManaged) {
        return { erpEnabled: true, cmmsEnabled: true, iotEnabled: true };
      }
      return {
        erpEnabled: Boolean(resolved.erpEnabled),
        cmmsEnabled: Boolean(resolved.cmmsEnabled),
        iotEnabled: Boolean(resolved.iotEnabled),
      };
    } catch {
      return { erpEnabled: true, cmmsEnabled: true, iotEnabled: true };
    }
  }

  private isModuleAllowedForAccessControl(
    moduleKey: string,
    entitlements: ProductEntitlementFlags,
  ): boolean {
    const upper = (moduleKey || '').toUpperCase();
    if (HIDDEN_ACCESS_CONTROL_MODULE_KEYS.has(upper)) {
      return false;
    }
    if (upper === 'WORK_ORDERS' || upper.startsWith('WORK_ORDERS_')) {
      return entitlements.cmmsEnabled;
    }
    if (upper === 'SCADA_IOT' || upper.startsWith('SCADA_')) {
      return entitlements.iotEnabled;
    }
    if (upper === 'SETTINGS' || upper.startsWith('SETTINGS_')) {
      return entitlements.erpEnabled || entitlements.cmmsEnabled || entitlements.iotEnabled;
    }
    return entitlements.erpEnabled;
  }

  private async getFilteredModulesForUser(user?: any) {
    const [modules, entitlements] = await Promise.all([
      this.prisma.modulesMaster.findMany({
        where: {
          isActive: true,
          moduleKey: { notIn: Array.from(HIDDEN_ACCESS_CONTROL_MODULE_KEYS) },
        },
        orderBy: [{ displayOrder: 'asc' }, { moduleName: 'asc' }],
      }),
      this.resolveProductEntitlements(user),
    ]);

    return {
      entitlements,
      modules: modules.filter((m) =>
        this.isModuleAllowedForAccessControl(m.moduleKey, entitlements),
      ),
    };
  }

  async getModulesTree(user?: any) {
    const { modules } = await this.getFilteredModulesForUser(user);
    return this.buildModulesTree(modules);
  }

  async getEmployeesDropdown(
    adminId: number,
    status: string = 'ACTIVE',
    search?: string,
  ) {
    const normalizedStatus = (status || 'ACTIVE').toUpperCase();
    const where: Prisma.EmployeeMasterWhereInput = {
      userId: adminId,
    };

    if (normalizedStatus === 'ACTIVE') {
      where.status = MasterStatus.ACTIVE;
    } else if (normalizedStatus === 'INACTIVE') {
      where.status = MasterStatus.INACTIVE;
    }

    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { employeeCode: { contains: q, mode: 'insensitive' } },
        { department: { contains: q, mode: 'insensitive' } },
        { designation: { contains: q, mode: 'insensitive' } },
      ];
    }

    const employees = await this.prisma.employeeMaster.findMany({
      where,
      include: {
        accessProfile: true,
        _count: {
          select: { modulePermissions: true },
        },
      },
      orderBy: [{ name: 'asc' }],
    });

    return employees.map((emp) => ({
      id: emp.id,
      employeeCode: emp.employeeCode,
      name: emp.name,
      department: emp.department,
      designation: emp.designation,
      mobileNo: emp.mobileNo,
      companyEmail: emp.companyEmail,
      personalEmail: emp.personalEmail,
      status: emp.status,
      hasAccessProfile: Boolean(emp.accessProfile),
      isAccessActive: emp.accessProfile ? emp.accessProfile.isAccessActive : null,
      configuredModulesCount: emp._count.modulePermissions,
    }));
  }

  async getEmployeePermissions(adminId: number, employeeId: number, user?: any) {
    const employee = await this.resolveEmployeeForAdmin(adminId, employeeId);

    const [{ modules: allModules }, existingRows] = await Promise.all([
      this.getFilteredModulesForUser(user),
      this.prisma.userModulePermission.findMany({
        where: { employeeId: employee.id },
      }),
    ]);

    const rowMap = new Map<string, PermissionFlags>();
    for (const row of existingRows) {
      rowMap.set(row.moduleId, {
        canAdd: row.canAdd,
        canEdit: row.canEdit,
        canDelete: row.canDelete,
        canView: row.canView,
        canPrint: row.canPrint,
        canImport: row.canImport,
        canExport: row.canExport,
      });
    }

    const permissionByModuleId = new Map<string, PermissionFlags>();
    const flatPermissions: Array<{
      moduleId: string;
      moduleKey: string;
      moduleName: string;
      parentId: string | null;
      canAdd: boolean;
      canEdit: boolean;
      canDelete: boolean;
      canView: boolean;
      canPrint: boolean;
      canImport: boolean;
      canExport: boolean;
    }> = [];

    for (const mod of allModules) {
      const flags = rowMap.get(mod.id) || { ...DEFAULT_PERMISSION_FLAGS };
      permissionByModuleId.set(mod.id, flags);
      flatPermissions.push({
        moduleId: mod.id,
        moduleKey: mod.moduleKey,
        moduleName: mod.moduleName,
        parentId: mod.parentId,
        ...flags,
      });
    }

    const modulesTree = this.buildModulesTree(allModules, permissionByModuleId);

    const parentIds = new Set(
      allModules.map((m) => m.parentId).filter(Boolean) as string[],
    );
    const leafAssignedCount = flatPermissions.filter(
      (p) => !parentIds.has(p.moduleId) && p.canView,
    ).length;

    return {
      employee: {
        id: employee.id,
        employeeCode: employee.employeeCode,
        name: employee.name,
        department: employee.department,
        designation: employee.designation,
        status: employee.status,
      },
      accessProfile: employee.accessProfile
        ? {
            employeeId: employee.accessProfile.employeeId,
            linkedUserId: employee.accessProfile.linkedUserId,
            isAccessActive: employee.accessProfile.isAccessActive,
            lastModifiedBy: employee.accessProfile.lastModifiedBy,
            updatedAt: employee.accessProfile.updatedAt,
          }
        : {
            employeeId: employee.id,
            linkedUserId: null,
            isAccessActive: false,
            lastModifiedBy: null,
            updatedAt: null,
          },
      assignedModulesCount: leafAssignedCount,
      modulesTree,
      permissions: flatPermissions,
    };
  }

  private normalizePermissionItem(
    item: Partial<PermissionFlags> | ModulePermissionItemDto | RoleModulePermissionItemDto,
  ): PermissionFlags {
    const canAdd = Boolean(item.canAdd);
    const canEdit = Boolean(item.canEdit);
    const canDelete = Boolean(item.canDelete);
    const canPrint = Boolean(item.canPrint);
    const canImport = Boolean(item.canImport);
    const canExport = Boolean(item.canExport);
    // Security invariant: write, delete, print, import, or export always grants/requires View
    const canView =
      Boolean(item.canView) ||
      canAdd ||
      canEdit ||
      canDelete ||
      canPrint ||
      canImport ||
      canExport;

    return {
      canAdd,
      canEdit,
      canDelete,
      canView,
      canPrint,
      canImport,
      canExport,
    };
  }

  private mergePermissionFlags(
    base: PermissionFlags,
    incoming: PermissionFlags,
  ): PermissionFlags {
    return {
      canAdd: base.canAdd || incoming.canAdd,
      canEdit: base.canEdit || incoming.canEdit,
      canDelete: base.canDelete || incoming.canDelete,
      canView: base.canView || incoming.canView,
      canPrint: base.canPrint || incoming.canPrint,
      canImport: base.canImport || incoming.canImport,
      canExport: base.canExport || incoming.canExport,
    };
  }

  private async findLinkedUser(
    tx: Prisma.TransactionClient | PrismaService,
    adminId: number,
    employee: {
      id: number;
      employeeCode: string;
      companyEmail?: string | null;
      personalEmail?: string | null;
      accessProfile?: { linkedUserId: number | null } | null;
    },
  ) {
    if (employee.accessProfile?.linkedUserId) {
      const byLink = await tx.user.findUnique({
        where: { id: employee.accessProfile.linkedUserId },
      });
      if (byLink && !byLink.deleted_at) return byLink;
    }

    if (employee.employeeCode) {
      const byCode = await tx.user.findFirst({
        where: {
          username: employee.employeeCode,
          deleted_at: null,
          OR: [{ adminId }, { id: adminId }],
        },
      });
      if (byCode) return byCode;
    }

    const emailCandidates = [employee.companyEmail, employee.personalEmail]
      .filter((e): e is string => Boolean(e && e.trim()))
      .map((e) => e.trim());
    for (const email of emailCandidates) {
      const byEmail = await tx.user.findFirst({
        where: {
          email: { equals: email, mode: 'insensitive' },
          deleted_at: null,
          OR: [{ adminId }, { id: adminId }],
        },
      });
      if (byEmail) return byEmail;
    }

    return null;
  }

  private async applyPermissionsToEmployeeTx(
    tx: Prisma.TransactionClient,
    adminId: number,
    actorUserId: number,
    employee: {
      id: number;
      employeeCode: string;
      companyEmail?: string | null;
      personalEmail?: string | null;
      accessProfile?: { linkedUserId: number | null } | null;
    },
    items: Array<{ moduleId: string; moduleKey: string } & PermissionFlags>,
    options: { isAccessActive?: boolean; designation?: string } = {},
  ) {
    const isAccessActive = options.isAccessActive !== false;

    for (const item of items) {
      const flags: PermissionFlags = {
        canAdd: item.canAdd,
        canEdit: item.canEdit,
        canDelete: item.canDelete,
        canView: item.canView,
        canPrint: item.canPrint,
        canImport: item.canImport,
        canExport: item.canExport,
      };
      await tx.userModulePermission.upsert({
        where: {
          employeeId_moduleId: {
            employeeId: employee.id,
            moduleId: item.moduleId,
          },
        },
        update: {
          ...flags,
          updatedBy: actorUserId,
        },
        create: {
          employeeId: employee.id,
          moduleId: item.moduleId,
          ...flags,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        },
      });
    }

    const linkedUser = await this.findLinkedUser(tx, adminId, employee);

    await tx.employeeMaster.update({
      where: { id: employee.id },
      data: {
        status: isAccessActive ? MasterStatus.ACTIVE : MasterStatus.INACTIVE,
        ...(options.designation ? { designation: options.designation } : {}),
      },
    });

    await tx.userAccessProfile.upsert({
      where: { employeeId: employee.id },
      update: {
        isAccessActive,
        linkedUserId: linkedUser ? linkedUser.id : employee.accessProfile?.linkedUserId || null,
        lastModifiedBy: actorUserId,
        updatedBy: actorUserId,
      },
      create: {
        employeeId: employee.id,
        linkedUserId: linkedUser ? linkedUser.id : null,
        isAccessActive,
        lastModifiedBy: actorUserId,
        createdBy: actorUserId,
        updatedBy: actorUserId,
      },
    });

    if (linkedUser) {
      await tx.user.update({
        where: { id: linkedUser.id },
        data: {
          status: isAccessActive ? MasterStatus.ACTIVE : MasterStatus.INACTIVE,
          permissions: this.buildLegacyPermissionsJson(items),
        },
      });
    }

    return linkedUser?.id ?? null;
  }

  private async invalidateEmployeesAndSessions(employeeIds: number[], linkedUserIds: number[]) {
    for (const empId of new Set(employeeIds)) {
      await this.invalidateEmployeeCache(empId);
    }
    const validUserIds = Array.from(new Set(linkedUserIds.filter((id) => id > 0)));
    if (validUserIds.length > 0) {
      const sessions = await this.prisma.session.findMany({
        where: { userId: { in: validUserIds }, isRevoked: false },
        select: { jti: true },
      });
      for (const s of sessions) {
        await this.redisService.revokeSession(s.jti);
      }
    }
  }

  private buildLegacyPermissionsJson(
    modulesWithFlags: Array<{ moduleKey: string } & PermissionFlags>,
  ) {
    const bucketKeys: Array<{ name: string; prefix: string }> = [
      { name: 'Dashboard', prefix: 'DASHBOARD' },
      { name: 'Reports', prefix: 'REPORT' },
      { name: 'Masters', prefix: 'MASTER' },
      { name: 'Purchase', prefix: 'PURCHASE' },
      { name: 'Sales', prefix: 'SALES' },
      { name: 'Finance', prefix: 'FINANCE' },
      { name: 'Settings', prefix: 'SETTINGS' },
    ];

    const summary: Record<string, any> = {};
    for (const bucket of bucketKeys) {
      const matched = modulesWithFlags.filter((m) =>
        m.moduleKey.startsWith(bucket.prefix),
      );
      summary[bucket.name] = {
        canView: matched.some((m) => m.canView),
        canCreate: matched.some((m) => m.canAdd),
        canUpdate: matched.some((m) => m.canEdit),
        canDelete: matched.some((m) => m.canDelete),
        canPrint: matched.some((m) => m.canPrint),
        canImport: matched.some((m) => m.canImport),
        canExport: matched.some((m) => m.canExport),
      };
    }
    return summary;
  }

  async saveEmployeePermissions(
    adminId: number,
    actorUserId: number,
    employeeId: number,
    dto: SaveEmployeePermissionsDto,
  ) {
    const employee = await this.resolveEmployeeForAdmin(adminId, employeeId);

    if (!dto.permissions || dto.permissions.length === 0) {
      throw new BadRequestException('Permissions payload cannot be empty.');
    }

    const activeModules = await this.prisma.modulesMaster.findMany({
      where: { isActive: true },
      select: { id: true, moduleKey: true },
    });
    const moduleMap = new Map(activeModules.map((m) => [m.id, m.moduleKey]));

    const resolvedItems: Array<{ moduleId: string; moduleKey: string } & PermissionFlags> = [];
    for (const item of dto.permissions) {
      const modKey = moduleMap.get(item.moduleId);
      if (!modKey) {
        throw new BadRequestException(`Invalid or inactive module ID: ${item.moduleId}`);
      }
      resolvedItems.push({
        moduleId: item.moduleId,
        moduleKey: modKey,
        ...this.normalizePermissionItem(item),
      });
    }

    let linkedUserId: number | null = null;
    await this.prisma.$transaction(async (tx) => {
      linkedUserId = await this.applyPermissionsToEmployeeTx(
        tx,
        adminId,
        actorUserId,
        employee,
        resolvedItems,
        { isAccessActive: true },
      );

      await tx.auditLog.create({
        data: {
          userId: actorUserId,
          action: 'ACCESS_PERMISSIONS_UPDATED',
          resource: 'UserModulePermission',
          details: {
            employeeId: employee.id,
            employeeCode: employee.employeeCode,
            employeeName: employee.name,
            totalModulesSubmitted: dto.permissions.length,
          },
        },
      });
    });

    await this.invalidateEmployeesAndSessions(
      [employee.id],
      linkedUserId ? [linkedUserId] : [],
    );

    return this.getEmployeePermissions(adminId, employee.id);
  }

  private extractRoleTemplateFromLogs(
    logs: Array<{ id: number; resource: string; details: any; createdAt: Date }>,
  ) {
    const map = new Map<
      string,
      {
        roleKey: string;
        name: string;
        isActive: boolean;
        permissionsByKey: Record<string, PermissionFlags>;
        updatedAt: Date;
      }
    >();

    for (const log of logs) {
      const details: any = log.details || {};
      if (details.deleted === true) {
        map.delete(log.resource);
        continue;
      }
      const name = String(details.name || log.resource || '').trim();
      if (!name) continue;
      const roleKey = String(details.roleKey || this.toRoleKey(name));
      if (!map.has(roleKey)) {
        map.set(roleKey, {
          roleKey,
          name,
          isActive: details.isActive !== false,
          permissionsByKey:
            details.permissionsByKey && typeof details.permissionsByKey === 'object'
              ? details.permissionsByKey
              : {},
          updatedAt: log.createdAt,
        });
      }
    }

    return map;
  }

  async listRoles(adminId: number, user?: any) {
    const [{ modules: visibleModules }, allModules, logs, employees] = await Promise.all([
      this.getFilteredModulesForUser(user),
      this.prisma.modulesMaster.findMany({
        where: {
          isActive: true,
          moduleKey: { notIn: Array.from(HIDDEN_ACCESS_CONTROL_MODULE_KEYS) },
        },
        orderBy: [{ displayOrder: 'asc' }, { moduleName: 'asc' }],
      }),
      this.prisma.auditLog.findMany({
        where: { userId: adminId, action: ROLE_TEMPLATE_AUDIT_ACTION },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.employeeMaster.findMany({
        where: { userId: adminId },
        include: {
          accessProfile: true,
          modulePermissions: {
            include: { module: { select: { moduleKey: true } } },
          },
        },
        orderBy: [{ name: 'asc' }],
      }),
    ]);

    const templates = this.extractRoleTemplateFromLogs(logs);
    const roleMap = new Map<
      string,
      {
        id: string;
        roleKey: string;
        name: string;
        isActive: boolean;
        permissionsByKey: Record<string, PermissionFlags>;
        employees: any[];
      }
    >();

    for (const [roleKey, tpl] of templates.entries()) {
      roleMap.set(roleKey, {
        id: roleKey,
        roleKey,
        name: tpl.name,
        isActive: tpl.isActive,
        permissionsByKey: { ...tpl.permissionsByKey },
        employees: [],
      });
    }

    for (const emp of employees) {
      const rawDesignation = (emp.designation || '').trim();
      const lowerDesignation = rawDesignation.toLowerCase();
      if (GENERIC_DESIGNATIONS.has(lowerDesignation)) {
        continue;
      }

      const matchedEntry = Array.from(roleMap.values()).find(
        (r) =>
          r.name.trim().toLowerCase() === lowerDesignation ||
          r.roleKey === this.toRoleKey(rawDesignation),
      );

      const empSummary = {
        id: emp.id,
        employeeCode: emp.employeeCode,
        name: emp.name,
        department: emp.department,
        designation: emp.designation,
        companyEmail: emp.companyEmail,
        personalEmail: emp.personalEmail,
        status: emp.status,
      };

      if (matchedEntry) {
        matchedEntry.employees.push(empSummary);
        if (Object.keys(matchedEntry.permissionsByKey).length === 0 && emp.modulePermissions.length > 0) {
          for (const row of emp.modulePermissions) {
            matchedEntry.permissionsByKey[row.module.moduleKey] = {
              canAdd: row.canAdd,
              canEdit: row.canEdit,
              canDelete: row.canDelete,
              canView: row.canView,
              canPrint: row.canPrint,
              canImport: row.canImport,
              canExport: row.canExport,
            };
          }
        }
      } else {
        const key = this.toRoleKey(rawDesignation);
        const permissionsByKey: Record<string, PermissionFlags> = {};
        for (const row of emp.modulePermissions) {
          permissionsByKey[row.module.moduleKey] = {
            canAdd: row.canAdd,
            canEdit: row.canEdit,
            canDelete: row.canDelete,
            canView: row.canView,
            canPrint: row.canPrint,
            canImport: row.canImport,
            canExport: row.canExport,
          };
        }
        roleMap.set(key, {
          id: key,
          roleKey: key,
          name: rawDesignation,
          isActive: emp.status === MasterStatus.ACTIVE,
          permissionsByKey,
          employees: [empSummary],
        });
      }
    }

    const moduleIdByKey = new Map(allModules.map((m) => [m.moduleKey, m.id]));
    const roles = Array.from(roleMap.values())
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((r) => ({
        id: r.roleKey,
        roleKey: r.roleKey,
        name: r.name,
        isActive: r.isActive,
        totalUsers: r.employees.length,
        employees: r.employees,
        permissions: visibleModules.map((mod) => {
          const flags = r.permissionsByKey[mod.moduleKey] || { ...DEFAULT_PERMISSION_FLAGS };
          return {
            moduleId: moduleIdByKey.get(mod.moduleKey) || mod.id,
            moduleKey: mod.moduleKey,
            moduleName: mod.moduleName,
            ...flags,
          };
        }),
      }));

    return {
      roles,
      modulesTree: this.buildModulesTree(visibleModules),
    };
  }

  async getRole(adminId: number, roleKeyParam: string, user?: any) {
    const [{ roles }, { modules: visibleModules }] = await Promise.all([
      this.listRoles(adminId, user),
      this.getFilteredModulesForUser(user),
    ]);

    const normalizedParam = this.toRoleKey(decodeURIComponent(roleKeyParam || ''));
    const decodedLower = decodeURIComponent(roleKeyParam || '').trim().toLowerCase();
    const role = roles.find(
      (r) =>
        r.roleKey === roleKeyParam ||
        r.roleKey === normalizedParam ||
        r.name.trim().toLowerCase() === decodedLower,
    );

    if (!role) {
      throw new NotFoundException(`Software role "${roleKeyParam}" not found.`);
    }

    const permByModuleId = new Map<string, PermissionFlags>();
    for (const p of role.permissions) {
      permByModuleId.set(p.moduleId, {
        canAdd: p.canAdd,
        canEdit: p.canEdit,
        canDelete: p.canDelete,
        canView: p.canView,
        canPrint: p.canPrint,
        canImport: p.canImport,
        canExport: p.canExport,
      });
    }

    return {
      ...role,
      modulesTree: this.buildModulesTree(visibleModules, permByModuleId),
    };
  }

  async saveRole(
    adminId: number,
    actorUserId: number,
    existingRoleKey: string | null,
    dto: SaveRoleDto,
    user?: any,
  ) {
    const trimmedName = (dto.name || '').trim();
    if (!trimmedName) {
      throw new BadRequestException('Software Role Name is required.');
    }

    const newRoleKey = this.toRoleKey(trimmedName);
    const oldRoleKey = existingRoleKey
      ? this.toRoleKey(decodeURIComponent(existingRoleKey))
      : dto.previousName
        ? this.toRoleKey(dto.previousName)
        : newRoleKey;

    const allModules = await this.prisma.modulesMaster.findMany({
      where: {
        isActive: true,
        moduleKey: { notIn: Array.from(HIDDEN_ACCESS_CONTROL_MODULE_KEYS) },
      },
      select: { id: true, moduleKey: true },
    });
    const byId = new Map(allModules.map((m) => [m.id, m]));
    const byKey = new Map(allModules.map((m) => [m.moduleKey, m]));

    // Preserve any hidden-product permissions from existing template so toggling SaaS products never wipes saved permissions
    const existingLogs = await this.prisma.auditLog.findMany({
      where: { userId: adminId, action: ROLE_TEMPLATE_AUDIT_ACTION },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    const existingTemplates = this.extractRoleTemplateFromLogs(existingLogs);
    const previousTpl =
      existingTemplates.get(oldRoleKey) || existingTemplates.get(newRoleKey);

    const nextPermissionsByKey: Record<string, PermissionFlags> = previousTpl
      ? { ...previousTpl.permissionsByKey }
      : {};

    for (const item of dto.permissions || []) {
      const mod =
        (item.moduleId ? byId.get(item.moduleId) : undefined) ||
        (item.moduleKey ? byKey.get(item.moduleKey) : undefined);
      if (!mod) continue;
      nextPermissionsByKey[mod.moduleKey] = this.normalizePermissionItem(item);
    }

    const resolvedItems: Array<{ moduleId: string; moduleKey: string } & PermissionFlags> = [];
    for (const mod of allModules) {
      const flags = nextPermissionsByKey[mod.moduleKey] || { ...DEFAULT_PERMISSION_FLAGS };
      resolvedItems.push({
        moduleId: mod.id,
        moduleKey: mod.moduleKey,
        ...flags,
      });
    }

    const isActive = dto.isActive !== false;
    const requestedEmployeeIds = new Set(
      (dto.employeeIds || []).map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0),
    );

    const affectedEmpIds: number[] = [];
    const affectedUserIds: number[] = [];

    await this.prisma.$transaction(async (tx) => {
      const tenantEmployees = await tx.employeeMaster.findMany({
        where: { userId: adminId },
        include: { accessProfile: true },
      });

      const oldNamesLower = new Set(
        [trimmedName, dto.previousName, previousTpl?.name]
          .filter((n): n is string => Boolean(n && n.trim()))
          .map((n) => n.trim().toLowerCase()),
      );

      for (const emp of tenantEmployees) {
        const isAssigned = requestedEmployeeIds.has(emp.id);
        const empDesigLower = (emp.designation || '').trim().toLowerCase();
        const heldRole =
          oldNamesLower.has(empDesigLower) ||
          this.toRoleKey(emp.designation || '') === oldRoleKey ||
          this.toRoleKey(emp.designation || '') === newRoleKey;

        if (isAssigned) {
          affectedEmpIds.push(emp.id);
          const linkedId = await this.applyPermissionsToEmployeeTx(
            tx,
            adminId,
            actorUserId,
            emp,
            resolvedItems,
            { isAccessActive: isActive, designation: trimmedName },
          );
          if (linkedId) affectedUserIds.push(linkedId);
        } else if (heldRole) {
          affectedEmpIds.push(emp.id);
          await tx.employeeMaster.update({
            where: { id: emp.id },
            data: { designation: 'Staff' },
          });
        }
      }

      const resourcesToClear = Array.from(new Set([oldRoleKey, newRoleKey]));
      await tx.auditLog.deleteMany({
        where: {
          userId: adminId,
          action: ROLE_TEMPLATE_AUDIT_ACTION,
          resource: { in: resourcesToClear },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: adminId,
          action: ROLE_TEMPLATE_AUDIT_ACTION,
          resource: newRoleKey,
          details: {
            roleKey: newRoleKey,
            name: trimmedName,
            isActive,
            permissionsByKey: nextPermissionsByKey,
          } as unknown as Prisma.InputJsonValue,
        },
      });
    });

    await this.invalidateEmployeesAndSessions(affectedEmpIds, affectedUserIds);
    return this.getRole(adminId, newRoleKey, user);
  }

  async deleteRole(adminId: number, roleKeyParam: string) {
    const roleKey = this.toRoleKey(decodeURIComponent(roleKeyParam || ''));
    const decodedLower = decodeURIComponent(roleKeyParam || '').trim().toLowerCase();

    const affectedEmpIds: number[] = [];
    await this.prisma.$transaction(async (tx) => {
      const tenantEmployees = await tx.employeeMaster.findMany({
        where: { userId: adminId },
        select: { id: true, designation: true },
      });

      for (const emp of tenantEmployees) {
        const desigLower = (emp.designation || '').trim().toLowerCase();
        if (desigLower === decodedLower || this.toRoleKey(emp.designation || '') === roleKey) {
          affectedEmpIds.push(emp.id);
          await tx.employeeMaster.update({
            where: { id: emp.id },
            data: { designation: 'Staff' },
          });
        }
      }

      await tx.auditLog.deleteMany({
        where: {
          userId: adminId,
          action: ROLE_TEMPLATE_AUDIT_ACTION,
          resource: roleKey,
        },
      });
    });

    await this.invalidateEmployeesAndSessions(affectedEmpIds, []);
    return { deleted: true, roleKey };
  }

  async syncExternalRolePermissions(payload: {
    tenantId: number;
    roleName: string;
    previousRoleName?: string;
    isActive?: boolean;
    action?: 'UPSERT' | 'DELETE';
    modules?: Array<{
      moduleId: string;
      canView?: boolean;
      canCreate?: boolean;
      canEdit?: boolean;
      canDelete?: boolean;
      canImport?: boolean;
      canExport?: boolean;
      canPrint?: boolean;
    }>;
    assignedEmployees?: Array<{
      email?: string;
      employeeCode?: string;
      fullName?: string;
    }>;
    removedEmployees?: Array<{
      email?: string;
      employeeCode?: string;
      fullName?: string;
    }>;
  }) {
    const tenantId = Number(payload.tenantId);
    const trimmedName = (payload.roleName || '').trim();
    if (!tenantId || !trimmedName) {
      throw new BadRequestException('tenantId and roleName are required.');
    }

    if (payload.action === 'DELETE') {
      return this.deleteRole(tenantId, trimmedName);
    }

    const newRoleKey = this.toRoleKey(trimmedName);
    const oldRoleKey = payload.previousRoleName
      ? this.toRoleKey(payload.previousRoleName)
      : newRoleKey;

    const allModules = await this.prisma.modulesMaster.findMany({
      where: {
        isActive: true,
        moduleKey: { notIn: Array.from(HIDDEN_ACCESS_CONTROL_MODULE_KEYS) },
      },
      select: { id: true, moduleKey: true },
    });
    const byKey = new Map(allModules.map((m) => [m.moduleKey, m]));

    // Start from existing role template permissions so unspecified ERP/hidden flags aren't wiped unexpectedly
    const existingLogs = await this.prisma.auditLog.findMany({
      where: { userId: tenantId, action: ROLE_TEMPLATE_AUDIT_ACTION },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    const existingTemplates = this.extractRoleTemplateFromLogs(existingLogs);
    const previousTpl =
      existingTemplates.get(oldRoleKey) || existingTemplates.get(newRoleKey);
    const nextPermissionsByKey: Record<string, PermissionFlags> = previousTpl
      ? { ...previousTpl.permissionsByKey }
      : {};

    // Build merged flags from incoming CMMS/4M module rows (only overwrite keys that appear in incoming map)
    const incomingAggregated: Record<string, PermissionFlags> = {};
    for (const row of payload.modules || []) {
      const targetErpKeys = CMMS_TO_ERP_MODULE_MAP[row.moduleId];
      if (!targetErpKeys || targetErpKeys.length === 0) continue;
      const normalized = this.normalizePermissionItem({
        canAdd: Boolean(row.canCreate),
        canEdit: Boolean(row.canEdit),
        canDelete: Boolean(row.canDelete),
        canView: Boolean(row.canView),
        canImport: Boolean(row.canImport),
        canExport: Boolean(row.canExport),
        canPrint: Boolean(row.canPrint),
      });
      for (const erpKey of targetErpKeys) {
        if (!byKey.has(erpKey)) continue;
        incomingAggregated[erpKey] = incomingAggregated[erpKey]
          ? this.mergePermissionFlags(incomingAggregated[erpKey], normalized)
          : normalized;
      }
    }

    for (const [erpKey, flags] of Object.entries(incomingAggregated)) {
      nextPermissionsByKey[erpKey] = flags;
    }

    // Derive parent view flags when any child view flag is enabled
    const parentGroups: Array<{ parent: string; children: string[] }> = [
      {
        parent: 'REPORT',
        children: [
          'REPORT_ALL', 'REPORT_PURCHASE', 'REPORT_PURCHASE_SUMMARY', 'REPORT_PURCHASE_OUTSTANDING',
          'REPORT_SALES', 'REPORT_SALES_OVERALL', 'REPORT_CUSTOMER_SALES', 'REPORT_SALES_OUTSTANDING',
          'REPORT_FINANCIAL', 'REPORT_PROFIT_LOSS', 'REPORT_BALANCE_SHEET',
        ],
      },
      {
        parent: 'MASTERS',
        children: [
          'MASTER_GROUP', 'MASTER_VERTICAL', 'MASTER_COST_CENTRE', 'MASTER_SHIFT',
          'MASTER_EMPLOYEE', 'MASTER_ACCOUNT', 'MASTER_UNIT', 'MASTER_CATEGORY',
          'MASTER_HSN', 'MASTER_TDS', 'MASTER_PRODUCT', 'MASTER_PROJECT', 'MASTER_ASSET',
        ],
      },
      { parent: 'PURCHASE', children: ['PURCHASE_ORDER', 'PURCHASE_GRN', 'PURCHASE_INVOICE'] },
      { parent: 'SALES', children: ['SALES_ORDER', 'SALES_CHALLAN', 'SALES_INVOICE'] },
      {
        parent: 'FINANCE',
        children: [
          'FINANCE_LEDGER', 'FINANCE_RECEIPT_VOUCHER', 'FINANCE_PAYMENT_VOUCHER',
          'FINANCE_CONTRA_VOUCHER', 'FINANCE_JOURNAL_VOUCHER', 'FINANCE_SETTLEMENT',
        ],
      },
      { parent: 'SETTINGS', children: ['SETTINGS_SYSTEM', 'SETTINGS_USER_ACCESS'] },
      { parent: 'WORK_ORDERS', children: ['WORK_ORDERS_MANAGE', 'WORK_ORDERS_APPROVE', 'WORK_ORDERS_REPORT'] },
      { parent: 'SCADA_IOT', children: ['SCADA_DEVICES', 'SCADA_ALERTS'] },
    ];
    for (const group of parentGroups) {
      if (!byKey.has(group.parent)) continue;
      if (group.children.some((ck) => nextPermissionsByKey[ck]?.canView)) {
        nextPermissionsByKey[group.parent] = {
          ...(nextPermissionsByKey[group.parent] || { ...DEFAULT_PERMISSION_FLAGS }),
          canView: true,
        };
      }
    }

    const resolvedItems: Array<{ moduleId: string; moduleKey: string } & PermissionFlags> = [];
    for (const mod of allModules) {
      const flags = nextPermissionsByKey[mod.moduleKey] || { ...DEFAULT_PERMISSION_FLAGS };
      resolvedItems.push({
        moduleId: mod.id,
        moduleKey: mod.moduleKey,
        ...flags,
      });
    }

    const isActive = payload.isActive !== false;
    const matchEmployee = (
      emp: { employeeCode: string; companyEmail: string | null; personalEmail: string; name: string },
      ref: { email?: string; employeeCode?: string; fullName?: string },
    ) => {
      const email = (ref.email || '').trim().toLowerCase();
      const code = (ref.employeeCode || '').trim().toLowerCase();
      const name = (ref.fullName || '').trim().toLowerCase();
      if (
        email &&
        (emp.companyEmail?.trim().toLowerCase() === email ||
          emp.personalEmail?.trim().toLowerCase() === email)
      ) {
        return true;
      }
      if (code && emp.employeeCode?.trim().toLowerCase() === code) {
        return true;
      }
      if (name && emp.name?.trim().toLowerCase() === name) {
        return true;
      }
      return false;
    };

    const affectedEmpIds: number[] = [];
    const affectedUserIds: number[] = [];
    const matchedEmployeeCount = { assigned: 0, removed: 0 };

    await this.prisma.$transaction(async (tx) => {
      const tenantEmployees = await tx.employeeMaster.findMany({
        where: { userId: tenantId },
        include: { accessProfile: true },
      });

      const assignedRefs = payload.assignedEmployees || [];
      const removedRefs = payload.removedEmployees || [];

      for (const ref of assignedRefs) {
        const matchedEmp = tenantEmployees.find((emp) => matchEmployee(emp, ref));
        if (matchedEmp) {
          matchedEmployeeCount.assigned += 1;
          affectedEmpIds.push(matchedEmp.id);
          const linkedId = await this.applyPermissionsToEmployeeTx(
            tx,
            tenantId,
            tenantId,
            matchedEmp,
            resolvedItems,
            { isAccessActive: isActive, designation: trimmedName },
          );
          if (linkedId) affectedUserIds.push(linkedId);
        } else if (ref.email) {
          const directUser = await tx.user.findFirst({
            where: {
              email: { equals: ref.email.trim(), mode: 'insensitive' },
              deleted_at: null,
              OR: [{ adminId: tenantId }, { id: tenantId }],
            },
          });
          if (directUser && directUser.id !== tenantId) {
            affectedUserIds.push(directUser.id);
            await tx.user.update({
              where: { id: directUser.id },
              data: {
                status: isActive ? MasterStatus.ACTIVE : MasterStatus.INACTIVE,
                permissions: this.buildLegacyPermissionsJson(resolvedItems),
              },
            });
          }
        }
      }

      for (const ref of removedRefs) {
        const matchedEmp = tenantEmployees.find((emp) => matchEmployee(emp, ref));
        if (matchedEmp && !affectedEmpIds.includes(matchedEmp.id)) {
          const desigLower = (matchedEmp.designation || '').trim().toLowerCase();
          if (
            desigLower === trimmedName.toLowerCase() ||
            (payload.previousRoleName &&
              desigLower === payload.previousRoleName.trim().toLowerCase())
          ) {
            matchedEmployeeCount.removed += 1;
            affectedEmpIds.push(matchedEmp.id);
            await tx.employeeMaster.update({
              where: { id: matchedEmp.id },
              data: { designation: 'Staff' },
            });
          }
        }
      }

      const resourcesToClear = Array.from(new Set([oldRoleKey, newRoleKey]));
      await tx.auditLog.deleteMany({
        where: {
          userId: tenantId,
          action: ROLE_TEMPLATE_AUDIT_ACTION,
          resource: { in: resourcesToClear },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: tenantId,
          action: ROLE_TEMPLATE_AUDIT_ACTION,
          resource: newRoleKey,
          details: {
            roleKey: newRoleKey,
            name: trimmedName,
            isActive,
            permissionsByKey: nextPermissionsByKey,
          } as unknown as Prisma.InputJsonValue,
        },
      });
    });

    await this.invalidateEmployeesAndSessions(affectedEmpIds, affectedUserIds);
    return {
      synced: true,
      roleKey: newRoleKey,
      roleName: trimmedName,
      matchedEmployees: matchedEmployeeCount.assigned,
      removedEmployees: matchedEmployeeCount.removed,
    };
  }

  async toggleUserAccessStatus(
    adminId: number,
    actorUserId: number,
    employeeId: number,
    isActive: boolean,
  ) {
    const employee = await this.resolveEmployeeForAdmin(adminId, employeeId);
    let revokedJtis: string[] = [];

    const updatedProfile = await this.prisma.$transaction(async (tx) => {
      const linkedUser = await this.findLinkedUser(tx, adminId, employee);

      await tx.employeeMaster.update({
        where: { id: employee.id },
        data: {
          status: isActive ? MasterStatus.ACTIVE : MasterStatus.INACTIVE,
        },
      });

      const profile = await tx.userAccessProfile.upsert({
        where: { employeeId: employee.id },
        update: {
          isAccessActive: isActive,
          linkedUserId: linkedUser ? linkedUser.id : employee.accessProfile?.linkedUserId || null,
          lastModifiedBy: actorUserId,
          updatedBy: actorUserId,
        },
        create: {
          employeeId: employee.id,
          linkedUserId: linkedUser ? linkedUser.id : null,
          isAccessActive: isActive,
          lastModifiedBy: actorUserId,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        },
      });

      if (linkedUser) {
        await tx.user.update({
          where: { id: linkedUser.id },
          data: {
            status: isActive ? MasterStatus.ACTIVE : MasterStatus.INACTIVE,
            ...(isActive ? {} : { refresh_token: null }),
          },
        });

        if (!isActive) {
          const activeSessions = await tx.session.findMany({
            where: { userId: linkedUser.id, isRevoked: false },
            select: { jti: true },
          });
          revokedJtis = activeSessions.map((s) => s.jti);

          await tx.session.updateMany({
            where: { userId: linkedUser.id, isRevoked: false },
            data: { isRevoked: true },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          userId: actorUserId,
          action: isActive ? 'USER_ACCESS_ACTIVATED' : 'USER_ACCESS_DEACTIVATED',
          resource: 'UserAccessProfile',
          details: {
            employeeId: employee.id,
            employeeCode: employee.employeeCode,
            employeeName: employee.name,
            isAccessActive: isActive,
          },
        },
      });

      return profile;
    });

    // Clear Redis sessions & cached permissions immediately outside transaction
    for (const jti of revokedJtis) {
      await this.redisService.revokeSession(jti);
    }
    await this.invalidateEmployeeCache(employee.id);

    return {
      employeeId: employee.id,
      employeeName: employee.name,
      employeeCode: employee.employeeCode,
      isAccessActive: updatedProfile.isAccessActive,
      revokedSessionsCount: revokedJtis.length,
      updatedAt: updatedProfile.updatedAt,
    };
  }

  async getUsersByStatus(adminId: number, query: GetAccessUsersQueryDto) {
    const requestedStatus = query.status || AccessUserStatusFilter.ACTIVE;
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));
    const searchLower = (query.search || '').trim().toLowerCase();

    const [allModules, allEmployees, tenantUsers] = await Promise.all([
      this.prisma.modulesMaster.findMany({
        where: { isActive: true },
        select: { id: true, parentId: true },
      }),
      this.prisma.employeeMaster.findMany({
        where: { userId: adminId },
        include: {
          accessProfile: true,
          modulePermissions: {
            where: { module: { isActive: true } },
            select: {
              moduleId: true,
              canAdd: true,
              canEdit: true,
              canDelete: true,
              canView: true,
              canPrint: true,
              canImport: true,
              canExport: true,
              updatedAt: true,
            },
          },
        },
        orderBy: [{ updatedAt: 'desc' }],
      }),
      this.prisma.user.findMany({
        where: { adminId, deleted_at: null },
        select: {
          id: true,
          username: true,
          status: true,
          permissions: true,
          updated_at: true,
        },
      }),
    ]);

    const parentModuleIds = new Set(
      allModules.map((m) => m.parentId).filter(Boolean) as string[],
    );
    const userByUsername = new Map(
      tenantUsers.filter((u) => u.username).map((u) => [u.username!, u]),
    );

    const configuredUsers = allEmployees
      .map((emp) => {
        const linkedUser = userByUsername.get(emp.employeeCode);

        const isProfileActive = emp.accessProfile
          ? emp.accessProfile.isAccessActive
          : linkedUser
            ? linkedUser.status === MasterStatus.ACTIVE
            : true;

        const isEffectiveActive =
          isProfileActive && emp.status === MasterStatus.ACTIVE;

        let assignedModulesCount = emp.modulePermissions.filter(
          (p) => !parentModuleIds.has(p.moduleId) && p.canView,
        ).length;

        if (
          assignedModulesCount === 0 &&
          emp.modulePermissions.length === 0 &&
          linkedUser?.permissions &&
          typeof linkedUser.permissions === 'object'
        ) {
          assignedModulesCount = Object.values(
            linkedUser.permissions as Record<string, any>,
          ).filter((v) => v && v.canView === true).length;
        }

        const latestPermUpdate = emp.modulePermissions.reduce<Date | null>(
          (acc, cur) => (!acc || cur.updatedAt > acc ? cur.updatedAt : acc),
          null,
        );

        const lastUpdated =
          emp.accessProfile?.updatedAt ||
          latestPermUpdate ||
          linkedUser?.updated_at ||
          emp.updatedAt;

        return {
          employeeId: emp.id,
          employeeCode: emp.employeeCode,
          employeeName: emp.name,
          department: emp.department,
          designation: emp.designation,
          mobileNo: emp.mobileNo,
          email: emp.companyEmail || emp.personalEmail,
          employeeStatus: emp.status,
          isAccessActive: isEffectiveActive,
          assignedModulesCount,
          lastUpdated,
          hasLinkedLogin: Boolean(linkedUser),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const activeAll = configuredUsers.filter((u) => u.isAccessActive);
    const inactiveAll = configuredUsers.filter((u) => !u.isAccessActive);

    const targetList =
      requestedStatus === AccessUserStatusFilter.INACTIVE
        ? inactiveAll
        : activeAll;

    const filtered = searchLower
      ? targetList.filter(
          (u) =>
            (u.employeeName || '').toLowerCase().includes(searchLower) ||
            (u.employeeCode || '').toLowerCase().includes(searchLower) ||
            (u.department || '').toLowerCase().includes(searchLower) ||
            (u.designation || '').toLowerCase().includes(searchLower),
        )
      : targetList;

    const total = filtered.length;
    const startIndex = (page - 1) * limit;
    const items = filtered.slice(startIndex, startIndex + limit);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      activeCount: activeAll.length,
      inactiveCount: inactiveAll.length,
    };
  }

  async getMyPermissions(user: any) {
    const roleUpper = (user?.rawRole || user?.role || '').toUpperCase();
    const isAdminOrOwner =
      roleUpper === 'SUPERADMIN' ||
      roleUpper === 'ADMIN' ||
      roleUpper === 'SELLER';

    const modules = await this.prisma.modulesMaster.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' }, { moduleName: 'asc' }],
    });

    if (isAdminOrOwner) {
      const permissionsMap: Record<string, PermissionFlags> = {};
      for (const m of modules) {
        permissionsMap[m.moduleKey] = {
          canAdd: true,
          canEdit: true,
          canDelete: true,
          canView: true,
          canPrint: true,
          canImport: true,
          canExport: true,
        };
      }
      return {
        isAdmin: true,
        isAccessActive: true,
        employeeId: user?.employeeId || null,
        permissions: permissionsMap,
      };
    }

    const tenantId = Number(user?.effectiveAdminId ?? user?.userId ?? user?.id);
    let employeeId: number | null = user?.employeeId ? Number(user.employeeId) : null;

    if (!employeeId && tenantId) {
      let emp = user?.username
        ? await this.prisma.employeeMaster.findFirst({
            where: { employeeCode: user.username, userId: tenantId },
            select: { id: true },
          })
        : null;
      if (!emp && (user?.actualUserId || user?.email)) {
        const orClauses: any[] = [];
        if (user?.actualUserId) {
          orClauses.push({ accessProfile: { linkedUserId: Number(user.actualUserId) } });
        }
        if (user?.email) {
          orClauses.push({ companyEmail: { equals: String(user.email), mode: 'insensitive' } });
          orClauses.push({ personalEmail: { equals: String(user.email), mode: 'insensitive' } });
        }
        if (orClauses.length > 0) {
          emp = await this.prisma.employeeMaster.findFirst({
            where: { userId: tenantId, OR: orClauses },
            select: { id: true },
          });
        }
      }
      if (emp) employeeId = emp.id;
    }

    if (!employeeId) {
      return {
        isAdmin: false,
        isAccessActive: user?.status !== 'INACTIVE',
        employeeId: null,
        permissions: {},
        legacyPermissions: user?.permissions || {},
      };
    }

    const [profile, rows] = await Promise.all([
      this.prisma.userAccessProfile.findUnique({ where: { employeeId } }),
      this.prisma.userModulePermission.findMany({
        where: { employeeId, module: { isActive: true } },
        include: { module: { select: { moduleKey: true } } },
      }),
    ]);

    const permissionsMap: Record<string, PermissionFlags> = {};
    for (const r of rows) {
      permissionsMap[r.module.moduleKey] = {
        canAdd: r.canAdd,
        canEdit: r.canEdit,
        canDelete: r.canDelete,
        canView: r.canView,
        canPrint: r.canPrint,
        canImport: r.canImport,
        canExport: r.canExport,
      };
    }

    return {
      isAdmin: false,
      isAccessActive: profile ? profile.isAccessActive : true,
      employeeId,
      permissions: permissionsMap,
      legacyPermissions: user?.permissions || {},
    };
  }
}

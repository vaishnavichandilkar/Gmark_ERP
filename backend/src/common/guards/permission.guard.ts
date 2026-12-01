import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  PermissionActionFlag,
  REQUIRE_PERMISSION_KEY,
  RequiredPermissionMetadata,
} from '../decorators/require-permission.decorator';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { SaasEntitlementEnforcementService } from '../../modules/saas/saas-entitlement.enforcement';

export interface GranularActionSet {
  can_add: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_view: boolean;
  can_print: boolean;
  can_import: boolean;
  can_export: boolean;
}

export interface CachedEmployeeAccess {
  hasGranularProfile: boolean;
  isAccessActive: boolean;
  permissions: Record<string, GranularActionSet>;
}

const MEMORY_CACHE_TTL_MS = 300 * 1000;
const REDIS_CACHE_TTL_SEC = 300;
const permissionMemoryCache = new Map<
  number,
  { expiresAt: number; data: CachedEmployeeAccess }
>();

const LEGACY_ACTION_MAP: Record<string, PermissionActionFlag> = {
  add: 'can_add',
  create: 'can_add',
  edit: 'can_edit',
  update: 'can_edit',
  delete: 'can_delete',
  remove: 'can_delete',
  view: 'can_view',
  list: 'can_view',
  read: 'can_view',
  print: 'can_print',
  import: 'can_import',
  export: 'can_export',
  approve: 'can_approve',
  report: 'can_report',
};

const LEGACY_JSON_ACTION_MAP: Record<PermissionActionFlag, string[]> = {
  can_add: ['canCreate', 'canAdd'],
  can_edit: ['canUpdate', 'canEdit'],
  can_delete: ['canDelete'],
  can_view: ['canView'],
  can_print: ['canPrint', 'canView'],
  can_import: ['canImport', 'canCreate'],
  can_export: ['canExport', 'canView'],
  can_approve: ['canApprove', 'canEdit', 'canUpdate'],
  can_report: ['canExport', 'canPrint', 'canView'],
};

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    @Optional() private prisma?: PrismaService,
    @Optional() private redisService?: RedisService,
    @Optional() private saasEntitlement?: SaasEntitlementEnforcementService,
  ) { }

  static invalidateEmployeeCache(employeeId: number): void {
    permissionMemoryCache.delete(employeeId);
  }

  static clearAllMemoryCache(): void {
    permissionMemoryCache.clear();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const metadata = this.reflector.getAllAndOverride<
      RequiredPermissionMetadata | string
    >(REQUIRE_PERMISSION_KEY, [context.getHandler(), context.getClass()]);

    if (!metadata) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const { user } = request;

    if (!user) {
      return false;
    }

    const normalizedMeta: RequiredPermissionMetadata =
      typeof metadata === 'string'
        ? { moduleKey: metadata, legacyKey: metadata }
        : metadata;

    // Enforce tenant product subscription entitlements BEFORE admin/seller bypass
    if (this.saasEntitlement) {
      await this.saasEntitlement.assertUserEntitledForModuleOrPath({
        user,
        moduleKey: normalizedMeta.moduleKey,
        urlPath: request?.originalUrl || request?.url,
      });
    }

    const rawRole = (user.rawRole || user.role || '').toUpperCase();
    const role = (user.role || '').toUpperCase();

    // Organization owners / SuperAdmins retain full system access
    if (
      role === 'SUPERADMIN' ||
      role === 'ADMIN' ||
      role === 'SELLER' ||
      rawRole === 'SELLER' ||
      rawRole === 'SUPERADMIN' ||
      rawRole === 'ADMIN'
    ) {
      return true;
    }

    // Resolve Employee ID linked to logged-in user
    let employeeId: number | null = user.employeeId ? Number(user.employeeId) : null;
    if (!employeeId && this.prisma) {
      const tenantId = Number(user.effectiveAdminId ?? user.userId ?? user.id);
      if (tenantId) {
        let emp = user.username
          ? await this.prisma.employeeMaster.findFirst({
              where: {
                employeeCode: user.username,
                userId: tenantId,
              },
              select: { id: true, status: true },
            })
          : null;
        if (!emp && (user.actualUserId || user.email)) {
          const orClauses: any[] = [];
          if (user.actualUserId) {
            orClauses.push({ accessProfile: { linkedUserId: Number(user.actualUserId) } });
          }
          if (user.email) {
            orClauses.push({ companyEmail: { equals: String(user.email), mode: 'insensitive' } });
            orClauses.push({ personalEmail: { equals: String(user.email), mode: 'insensitive' } });
          }
          if (orClauses.length > 0) {
            emp = await this.prisma.employeeMaster.findFirst({
              where: {
                userId: tenantId,
                OR: orClauses,
              },
              select: { id: true, status: true },
            });
          }
        }
        if (emp) {
          if (emp.status === 'INACTIVE') {
            throw new ForbiddenException('Employee record is inactive.');
          }
          employeeId = emp.id;
        }
      }
    }

    let cachedAccess: CachedEmployeeAccess | null = null;
    if (employeeId) {
      cachedAccess = await this.getEmployeeAccess(employeeId);
      if (cachedAccess.hasGranularProfile && !cachedAccess.isAccessActive) {
        throw new ForbiddenException(
          'Your access profile is deactivated. Please contact your administrator.',
        );
      }
    }

    // 1. Check granular permission matrix first if configured
    if (cachedAccess && cachedAccess.hasGranularProfile) {
      const checkTargets = this.resolveTargetChecks(normalizedMeta);
      for (const target of checkTargets) {
        const modPerms = cachedAccess.permissions[target.moduleKey];
        if (target.action === 'can_approve') {
          const approveMod = cachedAccess.permissions['WORK_ORDERS_APPROVE'];
          if (
            approveMod?.can_edit ||
            approveMod?.can_add ||
            approveMod?.can_view ||
            modPerms?.can_edit
          ) {
            return true;
          }
          continue;
        }
        if (target.action === 'can_report') {
          const reportMod = cachedAccess.permissions['WORK_ORDERS_REPORT'];
          if (
            reportMod?.can_view ||
            reportMod?.can_export ||
            reportMod?.can_print ||
            modPerms?.can_export ||
            modPerms?.can_print ||
            modPerms?.can_view
          ) {
            return true;
          }
          continue;
        }
        if (!modPerms) continue;
        if (modPerms[target.action] === true) {
          return true;
        }
      }

      throw new ForbiddenException(
        `Insufficient permission for ${normalizedMeta.moduleKey}${normalizedMeta.action ? `.${normalizedMeta.action}` : ''}`,
      );
    }

    // 2. Legacy fallback against User.permissions JSON column (unmigrated accounts)
    if (user.permissions && typeof user.permissions === 'object') {
      const { legacyModuleName, actionFlag } =
        this.resolveLegacyJsonCheck(normalizedMeta);
      if (legacyModuleName && actionFlag) {
        const key = Object.keys(user.permissions).find(
          (k) => k.toLowerCase() === legacyModuleName.toLowerCase(),
        );
        const modObj = key ? user.permissions[key] : null;
        if (modObj) {
          const candidateProps = LEGACY_JSON_ACTION_MAP[actionFlag] || [actionFlag];
          if (candidateProps.some((prop) => modObj[prop] === true)) {
            return true;
          }
        }
      }
    }

    throw new ForbiddenException(
      `You do not have permission: ${normalizedMeta.moduleKey}`,
    );
  }

  private async getEmployeeAccess(
    employeeId: number,
  ): Promise<CachedEmployeeAccess> {
    const cacheKey = `ac:emp_perms:${employeeId}`;

    // Layer 1: Redis
    if (this.redisService) {
      try {
        const raw = await this.redisService.get(cacheKey);
        if (raw) {
          return JSON.parse(raw) as CachedEmployeeAccess;
        }
      } catch {
        // Fallback smoothly to memory/DB
      }
    }

    // Layer 2: In-Memory TTL Map
    const memHit = permissionMemoryCache.get(employeeId);
    if (memHit && memHit.expiresAt > Date.now()) {
      return memHit.data;
    }

    // Layer 3: Database
    if (!this.prisma) {
      return { hasGranularProfile: false, isAccessActive: true, permissions: {} };
    }

    const [profile, rows] = await Promise.all([
      this.prisma.userAccessProfile.findUnique({
        where: { employeeId },
      }),
      this.prisma.userModulePermission.findMany({
        where: {
          employeeId,
          module: { isActive: true },
        },
        include: {
          module: { select: { moduleKey: true } },
        },
      }),
    ]);

    const permissions: Record<string, GranularActionSet> = {};
    for (const r of rows) {
      permissions[r.module.moduleKey] = {
        can_add: r.canAdd,
        can_edit: r.canEdit,
        can_delete: r.canDelete,
        can_view: r.canView,
        can_print: r.canPrint,
        can_import: r.canImport,
        can_export: r.canExport,
      };
    }

    const data: CachedEmployeeAccess = {
      hasGranularProfile: Boolean(profile) || rows.length > 0,
      isAccessActive: profile ? profile.isAccessActive : true,
      permissions,
    };

    permissionMemoryCache.set(employeeId, {
      expiresAt: Date.now() + MEMORY_CACHE_TTL_MS,
      data,
    });

    if (this.redisService) {
      await this.redisService.set(
        cacheKey,
        JSON.stringify(data),
        REDIS_CACHE_TTL_SEC,
      );
    }

    return data;
  }

  private resolveTargetChecks(
    meta: RequiredPermissionMetadata,
  ): Array<{ moduleKey: string; action: PermissionActionFlag }> {
    if (meta.action) {
      if (meta.moduleKey.startsWith('WORK_ORDERS_')) {
        return [
          { moduleKey: meta.moduleKey, action: meta.action },
          { moduleKey: 'WORK_ORDERS', action: meta.action },
        ];
      }
      if (meta.moduleKey.startsWith('SCADA_')) {
        return [
          { moduleKey: meta.moduleKey, action: meta.action },
          { moduleKey: 'SCADA_IOT', action: meta.action },
        ];
      }
      return [{ moduleKey: meta.moduleKey, action: meta.action }];
    }

    const raw = (meta.legacyKey || meta.moduleKey || '').toUpperCase();
    const parts = raw.split('_');
    const actionPart = parts[parts.length - 1]?.toLowerCase() || 'view';
    const action = LEGACY_ACTION_MAP[actionPart] || 'can_view';
    const prefix = parts.slice(0, -1).join('_');

    if (prefix === 'HSN_MASTER') {
      return [
        { moduleKey: 'MASTER_HSN', action },
        { moduleKey: 'MASTERS', action },
      ];
    }

    if (raw.startsWith('MASTERS_')) {
      return [{ moduleKey: 'MASTERS', action }];
    }
    if (raw.startsWith('REPORTS_')) {
      return [{ moduleKey: 'REPORT', action }];
    }
    if (raw.startsWith('PURCHASE_')) {
      return [{ moduleKey: 'PURCHASE', action }];
    }
    if (raw.startsWith('SALES_')) {
      return [{ moduleKey: 'SALES', action }];
    }
    if (raw.startsWith('SETTINGS_')) {
      return [{ moduleKey: 'SETTINGS', action }];
    }
    if (raw.startsWith('WORK_ORDERS_')) {
      return [{ moduleKey: raw, action }, { moduleKey: 'WORK_ORDERS', action }];
    }
    if (raw.startsWith('SCADA_')) {
      return [{ moduleKey: raw, action }, { moduleKey: 'SCADA_IOT', action }];
    }

    return [{ moduleKey: raw, action }];
  }

  private resolveLegacyJsonCheck(meta: RequiredPermissionMetadata): {
    legacyModuleName: string;
    actionFlag: PermissionActionFlag;
  } {
    const key = (meta.legacyKey || meta.moduleKey || '').toUpperCase();
    let actionFlag: PermissionActionFlag = meta.action || 'can_view';

    if (!meta.action) {
      const parts = key.split('_');
      const last = parts[parts.length - 1]?.toLowerCase() || 'view';
      actionFlag = LEGACY_ACTION_MAP[last] || 'can_view';
    }

    let legacyModuleName = '';
    if (key.startsWith('DASHBOARD')) legacyModuleName = 'Dashboard';
    else if (key.startsWith('REPORT')) legacyModuleName = 'Reports';
    else if (key.startsWith('MASTER') || key.startsWith('HSN_MASTER'))
      legacyModuleName = 'Masters';
    else if (key.startsWith('PURCHASE')) legacyModuleName = 'Purchase';
    else if (key.startsWith('SALES')) legacyModuleName = 'Sales';
    else if (key.startsWith('FINANCE')) legacyModuleName = 'Finance';
    else if (key.startsWith('SETTINGS')) legacyModuleName = 'Settings';

    return { legacyModuleName, actionFlag };
  }
}

// Maintain backward-compatible export alias for existing controllers
export const PermissionGuard = PermissionsGuard;

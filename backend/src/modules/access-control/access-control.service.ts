import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma, MasterStatus } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { PermissionsGuard } from '../../common/guards/permission.guard';
import { seedModulesMaster } from './access-control.seed';
import {
  AccessUserStatusFilter,
  GetAccessUsersQueryDto,
  ModulePermissionItemDto,
  SaveEmployeePermissionsDto,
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

const DEFAULT_PERMISSION_FLAGS: PermissionFlags = {
  canAdd: false,
  canEdit: false,
  canDelete: false,
  canView: false,
  canPrint: false,
  canImport: false,
  canExport: false,
};

@Injectable()
export class AccessControlService implements OnModuleInit {
  constructor(
    private prisma: PrismaService,
    private redisService: RedisService,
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

  private async findLinkedUser(
    tx: Prisma.TransactionClient | PrismaService,
    adminId: number,
    employee: { id: number; employeeCode: string; accessProfile?: { linkedUserId: number | null } | null },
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

    return null;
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

  async getModulesTree() {
    const modules = await this.prisma.modulesMaster.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' }, { moduleName: 'asc' }],
    });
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

  async getEmployeePermissions(adminId: number, employeeId: number) {
    const employee = await this.resolveEmployeeForAdmin(adminId, employeeId);

    const [allModules, existingRows] = await Promise.all([
      this.prisma.modulesMaster.findMany({
        where: { isActive: true },
        orderBy: [{ displayOrder: 'asc' }, { moduleName: 'asc' }],
      }),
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

  private normalizePermissionItem(item: ModulePermissionItemDto): PermissionFlags {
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

    for (const item of dto.permissions) {
      if (!moduleMap.has(item.moduleId)) {
        throw new BadRequestException(`Invalid or inactive module ID: ${item.moduleId}`);
      }
    }

    const normalizedForLegacy: Array<{ moduleKey: string } & PermissionFlags> = [];

    await this.prisma.$transaction(async (tx) => {
      for (const item of dto.permissions) {
        const flags = this.normalizePermissionItem(item);
        const modKey = moduleMap.get(item.moduleId)!;
        normalizedForLegacy.push({ moduleKey: modKey, ...flags });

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
        data: { status: MasterStatus.ACTIVE },
      });

      await tx.userAccessProfile.upsert({
        where: { employeeId: employee.id },
        update: {
          isAccessActive: true,
          linkedUserId: linkedUser ? linkedUser.id : employee.accessProfile?.linkedUserId || null,
          lastModifiedBy: actorUserId,
          updatedBy: actorUserId,
        },
        create: {
          employeeId: employee.id,
          linkedUserId: linkedUser ? linkedUser.id : null,
          isAccessActive: true,
          lastModifiedBy: actorUserId,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        },
      });

      if (linkedUser) {
        await tx.user.update({
          where: { id: linkedUser.id },
          data: {
            status: MasterStatus.ACTIVE,
            permissions: this.buildLegacyPermissionsJson(normalizedForLegacy),
          },
        });
      }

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

    await this.invalidateEmployeeCache(employee.id);

    // Refresh existing active Redis sessions for linked user if applicable
    const linked = await this.findLinkedUser(this.prisma, adminId, employee);
    if (linked) {
      const sessions = await this.prisma.session.findMany({
        where: { userId: linked.id, isRevoked: false },
        select: { jti: true },
      });
      for (const s of sessions) {
        await this.redisService.revokeSession(s.jti);
      }
    }

    return this.getEmployeePermissions(adminId, employee.id);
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

    if (!employeeId && user?.username && tenantId) {
      const emp = await this.prisma.employeeMaster.findFirst({
        where: { employeeCode: user.username, userId: tenantId },
        select: { id: true },
      });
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

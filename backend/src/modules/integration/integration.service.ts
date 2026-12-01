import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
  forwardRef,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { IntegrationEntityType, MasterStatus, Prisma } from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { AccessControlService } from '../access-control/access-control.service';
import { PurchaseOrderService } from '../Purchase/purchase-order/purchase-order.service';
import { EmployeeMasterService } from '../Master/employee-master/employee-master.service';
import { CmmsClientService } from './cmms-client.service';
import { SaasEntitlementEnforcementService } from '../saas/saas-entitlement.enforcement';
import {
  CreateCmmsWorkOrderProxyDto,
  CreateIntegrationLinkDto,
  CreateInternalPurchaseOrderDto,
  PaginationQueryDto,
  RecordInventoryIssueDto,
  SyncExternalEmployeeDto,
  SyncRolePermissionsDto,
} from './dto/integration.dto';
import { mapErpModulesToCmms, mapErpRoleToCmms } from './permission-mapper';

@Injectable()
export class IntegrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    private readonly accessControlService: AccessControlService,
    private readonly purchaseOrderService: PurchaseOrderService,
    private readonly cmmsClient: CmmsClientService,
    @Optional() private readonly saasEntitlement?: SaasEntitlementEnforcementService,
    @Optional() @Inject(forwardRef(() => EmployeeMasterService)) private readonly employeeMasterService?: EmployeeMasterService,
  ) {}

  /** Verifies an ERP JWT server-side (signature, session table, user status, and permissions). */
  async verifyErpToken(rawToken: string) {
    const token = rawToken.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      throw new UnauthorizedException('Missing ERP access token.');
    }

    let payload: any;
    try {
      payload = this.jwtService.verify(token, {
        secret: this.configService.get<string>('jwt.secret') || 'secret',
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired ERP token.');
    }

    if (!payload?.sub || !payload?.jti) {
      throw new UnauthorizedException('Malformed ERP token payload.');
    }

    const session = await this.prisma.session.findUnique({
      where: { jti: payload.jti },
    });
    if (!session || session.isRevoked || session.expiresAt < new Date()) {
      throw new UnauthorizedException('ERP session expired or revoked.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: Number(payload.sub) },
    });
    if (!user || user.isBlocked || user.status === MasterStatus.INACTIVE) {
      throw new UnauthorizedException('User account is inactive or blocked.');
    }

    const roleUpper = (user.role || '').toUpperCase();
    let effectiveAdminId: number | null = user.id;
    if (roleUpper === 'SUPERADMIN') {
      effectiveAdminId = null;
    } else if (roleUpper === 'USER' || roleUpper === 'OPERATOR') {
      effectiveAdminId = user.adminId || user.id;
      if (user.adminId) {
        const parentAdmin = await this.prisma.user.findUnique({
          where: { id: user.adminId },
        });
        if (
          !parentAdmin ||
          parentAdmin.isBlocked ||
          parentAdmin.status === MasterStatus.INACTIVE ||
          parentAdmin.approvalStatus !== 'APPROVED'
        ) {
          throw new UnauthorizedException(
            'Parent organization admin is inactive or unapproved.',
          );
        }
      }
    }

    const tenantId = effectiveAdminId ?? user.id;
    let canonicalIdentityId = user.canonicalIdentityId;
    if (!canonicalIdentityId) {
      canonicalIdentityId = crypto.randomUUID();
      await this.prisma.user.update({
        where: { id: user.id },
        data: { canonicalIdentityId },
      });
    }

    const [shopDetail, gstDoc, linkedEmployee] = await Promise.all([
      this.prisma.shopDetail.findUnique({ where: { userId: tenantId } }),
      this.prisma.sellerDocument.findFirst({
        where: { uploadedByUserId: tenantId, type: 'GST', url: 'N/A' },
        select: { name: true },
      }),
      user.username
        ? this.prisma.employeeMaster.findFirst({
            where: { employeeCode: user.username, userId: tenantId },
            include: { accessProfile: true },
          })
        : null,
    ]);

    if (
      linkedEmployee?.accessProfile &&
      !linkedEmployee.accessProfile.isAccessActive &&
      roleUpper !== 'ADMIN' &&
      roleUpper !== 'SELLER' &&
      roleUpper !== 'SUPERADMIN'
    ) {
      throw new UnauthorizedException('Employee access profile is deactivated.');
    }

    const erpUserContext = {
      id: tenantId,
      userId: tenantId,
      actualUserId: user.id,
      employeeId: linkedEmployee?.id ?? null,
      username: user.username || user.phone,
      role: roleUpper,
      rawRole: roleUpper,
      status: user.status,
      permissions: user.permissions || {},
    };

    const resolved = await this.accessControlService.getMyPermissions(
      erpUserContext,
    );
    const roleMapping = mapErpRoleToCmms(roleUpper);
    const cmmsPermissions = mapErpModulesToCmms(
      resolved.permissions || {},
      resolved.isAdmin,
    );

    const saasEntitlements = this.saasEntitlement
      ? await this.saasEntitlement.resolveEntitlementsForErpUser({
          userId: tenantId,
          effectiveAdminId: tenantId,
          actualUserId: user.id,
        })
      : null;

    if (
      saasEntitlements?.saasManaged &&
      !saasEntitlements.cmmsEnabled &&
      !saasEntitlements.iotEnabled
    ) {
      throw new ForbiddenException(
        'Access denied: CMMS / Industrial IoT is not active on this organization subscription.',
      );
    }

    return {
      valid: true,
      canonicalIdentityId,
      erpUserId: user.id,
      erpTenantId: tenantId,
      saasOrganizationId: saasEntitlements?.organizationId || null,
      saasEntitlements,
      employeeId: linkedEmployee?.id ?? null,
      employeeCode: linkedEmployee?.employeeCode ?? null,
      username: user.username || user.phone || user.email,
      email: user.email,
      phone: user.phone,
      name:
        linkedEmployee?.name ||
        `${user.first_name || ''} ${user.last_name || ''}`.trim() ||
        user.username ||
        user.phone,
      role: roleUpper,
      cmmsRole: roleMapping.cmmsRole,
      isCompanyAdmin: roleMapping.isCompanyAdmin,
      isPlatformOwner: roleMapping.isPlatformOwner,
      company: {
        tenantId,
        shopName: shopDetail?.shopName || null,
        address: shopDetail?.address || null,
        state: shopDetail?.state || null,
        district: shopDetail?.district || null,
        pinCode: shopDetail?.pinCode || null,
        country: shopDetail?.country || 'India',
        gstNumber: gstDoc?.name || null,
      },
      erpPermissions: resolved.permissions,
      cmmsPermissions,
    };
  }

  async getIntegrationContext(reqUser: any) {
    const tenantId = Number(reqUser.effectiveAdminId ?? reqUser.userId ?? reqUser.id);
    const actualUserId = Number(reqUser.actualUserId ?? reqUser.userId ?? reqUser.id);
    const roleUpper = (reqUser.rawRole || reqUser.role || '').toUpperCase();
    const roleMapping = mapErpRoleToCmms(roleUpper);
    const perms = await this.accessControlService.getMyPermissions(reqUser);
    const cmmsPermissions = mapErpModulesToCmms(
      perms.permissions || {},
      perms.isAdmin,
    );

    const linksCount = await this.prisma.integrationLink.count({
      where: { tenantId },
    });

    const saasEntitlements = this.saasEntitlement
      ? await this.saasEntitlement.resolveEntitlementsForErpUser(reqUser)
      : null;

    return {
      canonicalIdentityId: reqUser.canonicalIdentityId || null,
      erpUserId: actualUserId,
      erpTenantId: tenantId,
      saasOrganizationId: saasEntitlements?.organizationId || null,
      saasEntitlements,
      employeeId: reqUser.employeeId ?? null,
      role: roleUpper,
      cmmsRole: roleMapping.cmmsRole,
      shopDetail: reqUser.shopDetail || null,
      gstNumber: reqUser.gstNumber || null,
      linksCount,
      erpPermissions: perms.permissions,
      cmmsPermissions,
    };
  }

  async getPaginatedAssets(tenantId: number, query: PaginationQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 25;
    const where: Prisma.AssetMasterWhereInput = {
      userId: tenantId,
      isDeleted: false,
      ...(query.search
        ? {
            OR: [
              { assetName: { contains: query.search, mode: 'insensitive' } },
              { make: { contains: query.search, mode: 'insensitive' } },
              { model: { contains: query.search, mode: 'insensitive' } },
              { hsnCode: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total, links] = await Promise.all([
      this.prisma.assetMaster.findMany({
        where,
        include: {
          costCentre: { select: { id: true, prefix: true, costCentreName: true } },
          department: { select: { id: true, prefix: true, departmentName: true } },
          owner: { select: { id: true, employeeCode: true, name: true } },
          uom: { select: { id: true, unit_name: true, gst_uom: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { id: 'desc' },
      }),
      this.prisma.assetMaster.count({ where }),
      this.prisma.integrationLink.findMany({
        where: { tenantId, entityType: IntegrationEntityType.ASSET_MACHINE },
      }),
    ]);

    const linkMap = new Map(links.map((l) => [l.erpEntityId, l]));
    return {
      items: items.map((asset) => ({
        ...asset,
        cmmsMachineId: linkMap.get(asset.id)?.cmmsEntityId ?? null,
        syncStatus: linkMap.get(asset.id)?.syncStatus ?? 'UNLINKED',
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getPaginatedSuppliers(tenantId: number, query: PaginationQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 25;
    const where: Prisma.AccountMasterWhereInput = {
      userId: tenantId,
      groupName: { has: 'SUNDRY_CREDITORS' },
      status: MasterStatus.ACTIVE,
      supplierStatus: MasterStatus.ACTIVE,
      ...(query.search
        ? {
            OR: [
              { accountName: { contains: query.search, mode: 'insensitive' } },
              { supplierCode: { contains: query.search, mode: 'insensitive' } },
              { gstNo: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total, links] = await Promise.all([
      this.prisma.accountMaster.findMany({
        where,
        select: {
          id: true,
          accountName: true,
          supplierCode: true,
          gstNo: true,
          panNo: true,
          addressLine1: true,
          addressLine2: true,
          pincode: true,
          district: true,
          state: true,
          country: true,
          contactPersonName: true,
          emailId: true,
          mobileNo: true,
          supplierCreditDays: true,
          status: true,
          supplierStatus: true,
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { accountName: 'asc' },
      }),
      this.prisma.accountMaster.count({ where }),
      this.prisma.integrationLink.findMany({
        where: { tenantId, entityType: IntegrationEntityType.ACCOUNT_SUPPLIER },
      }),
    ]);

    const linkMap = new Map(links.map((l) => [l.erpEntityId, l]));
    return {
      items: items.map((acc) => ({
        ...acc,
        cmmsSupplierId: linkMap.get(acc.id)?.cmmsEntityId ?? null,
        syncStatus: linkMap.get(acc.id)?.syncStatus ?? 'UNLINKED',
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getPaginatedProducts(tenantId: number, query: PaginationQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 25;
    const where: Prisma.ProductWhereInput = {
      created_by: tenantId,
      is_deleted: false,
      ...(query.search
        ? {
            OR: [
              { product_name: { contains: query.search, mode: 'insensitive' } },
              { product_code: { contains: query.search, mode: 'insensitive' } },
              { hsn_code: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total, links] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          uom: { select: { id: true, unit_name: true, gst_uom: true } },
          category: { select: { id: true, name: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { id: 'desc' },
      }),
      this.prisma.product.count({ where }),
      this.prisma.integrationLink.findMany({
        where: { tenantId, entityType: IntegrationEntityType.PRODUCT_SPARE },
      }),
    ]);

    const linkMap = new Map(links.map((l) => [l.erpEntityId, l]));
    return {
      items: items.map((p) => ({
        ...p,
        cmmsSparePartId: linkMap.get(p.id)?.cmmsEntityId ?? null,
        syncStatus: linkMap.get(p.id)?.syncStatus ?? 'UNLINKED',
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  /** Computes per-product ERP stock availability (PurchaseInvoices - SalesInvoices). */
  async getInventoryAvailability(tenantId: number, query: PaginationQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 25;
    const productsWhere: Prisma.ProductWhereInput = {
      created_by: tenantId,
      is_deleted: false,
      ...(query.search
        ? {
            OR: [
              { product_name: { contains: query.search, mode: 'insensitive' } },
              { product_code: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [products, total, purchaseItems, salesItems, links, issueLogs] = await Promise.all([
      this.prisma.product.findMany({
        where: productsWhere,
        include: { uom: { select: { unit_name: true, gst_uom: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { product_name: 'asc' },
      }),
      this.prisma.product.count({ where: productsWhere }),
      this.prisma.purchaseInvoiceItem.findMany({
        where: {
          purchaseInvoice: {
            userId: tenantId,
            status: { in: ['GENERATED', 'COMPLETED'] as any },
          },
        },
        select: { productId: true, productCode: true, quantity: true, rate: true },
      }),
      this.prisma.salesInvoiceItem.findMany({
        where: {
          salesInvoice: {
            userId: tenantId,
            status: { in: ['GENERATED', 'COMPLETED'] as any },
          },
        },
        select: { productId: true, productCode: true, quantity: true },
      }),
      this.prisma.integrationLink.findMany({
        where: { tenantId, entityType: IntegrationEntityType.PRODUCT_SPARE },
      }),
      this.prisma.integrationOutbox.findMany({
        where: { tenantId, eventType: 'MAINTENANCE_SPARE_ISSUED' },
        select: { entityId: true, payload: true },
      }),
    ]);

    const purchasedMap = new Map<string, { qty: number; lastRate: number }>();
    for (const pi of purchaseItems) {
      const key = pi.productId ? `id:${pi.productId}` : `code:${(pi.productCode || '').toLowerCase()}`;
      const cur = purchasedMap.get(key) || { qty: 0, lastRate: 0 };
      cur.qty += Number(pi.quantity || 0);
      cur.lastRate = Number(pi.rate || cur.lastRate);
      purchasedMap.set(key, cur);
    }

    const soldMap = new Map<string, number>();
    for (const si of salesItems) {
      const key = si.productId ? `id:${si.productId}` : `code:${(si.productCode || '').toLowerCase()}`;
      soldMap.set(key, (soldMap.get(key) || 0) + Number(si.quantity || 0));
    }

    const issuedMap = new Map<string, number>();
    for (const log of issueLogs) {
      const payload: any = log.payload || {};
      const qty = Number(payload.quantity || 0);
      if (log.entityId) {
        const key = `id:${log.entityId}`;
        issuedMap.set(key, (issuedMap.get(key) || 0) + qty);
      }
      if (payload.partCode) {
        const codeKey = `code:${String(payload.partCode).toLowerCase()}`;
        issuedMap.set(codeKey, (issuedMap.get(codeKey) || 0) + qty);
      }
    }

    const linkMap = new Map(links.map((l) => [l.erpEntityId, l]));

    const items = products.map((p) => {
      const idKey = `id:${p.id}`;
      const codeKey = `code:${(p.product_code || '').toLowerCase()}`;
      const purchased = purchasedMap.get(idKey) || purchasedMap.get(codeKey) || { qty: 0, lastRate: 0 };
      const sold = (soldMap.get(idKey) ?? soldMap.get(codeKey)) || 0;
      const issued = (issuedMap.get(idKey) ?? issuedMap.get(codeKey)) || 0;
      const availableQuantity = Math.max(0, Number((purchased.qty - sold - issued).toFixed(4)));
      return {
        productId: p.id,
        productCode: p.product_code,
        productName: p.product_name,
        hsnCode: p.hsn_code,
        taxRate: p.tax_rate,
        uom: p.uom?.gst_uom || p.uom?.unit_name || 'PCS',
        purchasedQuantity: Number(purchased.qty.toFixed(4)),
        soldQuantity: Number(sold.toFixed(4)),
        issuedQuantity: Number(issued.toFixed(4)),
        availableQuantity,
        lastPurchaseRate: purchased.lastRate,
        cmmsSparePartId: linkMap.get(p.id)?.cmmsEntityId ?? null,
      };
    });

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async listLinks(tenantId: number, entityType?: IntegrationEntityType) {
    return this.prisma.integrationLink.findMany({
      where: {
        tenantId,
        ...(entityType ? { entityType } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async upsertLink(tenantId: number, dto: CreateIntegrationLinkDto) {
    await this.assertErpEntityInTenant(tenantId, dto.entityType, dto.erpEntityId);

    const link = await this.prisma.integrationLink.upsert({
      where: {
        tenantId_entityType_erpEntityId: {
          tenantId,
          entityType: dto.entityType,
          erpEntityId: dto.erpEntityId,
        },
      },
      update: {
        cmmsEntityId: dto.cmmsEntityId,
        cmmsTenantId: dto.cmmsTenantId ?? null,
        externalCode: dto.externalCode ?? null,
        syncStatus: 'LINKED',
        lastSyncedAt: new Date(),
      },
      create: {
        tenantId,
        entityType: dto.entityType,
        erpEntityId: dto.erpEntityId,
        cmmsEntityId: dto.cmmsEntityId,
        cmmsTenantId: dto.cmmsTenantId ?? null,
        externalCode: dto.externalCode ?? null,
        syncStatus: 'LINKED',
        lastSyncedAt: new Date(),
      },
    });

    await this.recordOutboxEvent(
      tenantId,
      'ENTITY_LINKED',
      dto.entityType,
      dto.erpEntityId,
      link,
    );

    return link;
  }

  async createInternalPurchaseOrder(dto: CreateInternalPurchaseOrderDto) {
    const supplier = await this.prisma.accountMaster.findFirst({
      where: { id: dto.supplierId, userId: dto.tenantId },
    });
    if (!supplier) {
      throw new NotFoundException(
        `Supplier #${dto.supplierId} not found for tenant #${dto.tenantId}.`,
      );
    }

    const po = await this.purchaseOrderService.create(
      {
        supplierId: dto.supplierId,
        creditDays: dto.creditDays ?? supplier.supplierCreditDays ?? 30,
        address: [supplier.addressLine1, supplier.addressLine2]
          .filter(Boolean)
          .join(', '),
        gstNo: supplier.gstNo || undefined,
        costCentreId: dto.costCentreId,
        departmentId: dto.departmentId,
        expiryDate: dto.expiryDate,
        items: dto.items.map((i) => ({
          productCode: i.productCode,
          productId: i.productId,
          productName: i.productName,
          hsnCode: i.hsnCode,
          quantity: i.quantity,
          rate: i.rate,
          uom: i.uom,
          discountPercent: 0,
          discountAmount: 0,
          taxPercent: i.taxPercent,
        })),
      },
      dto.tenantId,
    );

    await this.upsertLink(dto.tenantId, {
      entityType: IntegrationEntityType.WORK_ORDER_PO,
      erpEntityId: po.id,
      cmmsEntityId: dto.workOrderId,
      externalCode: po.poNumber,
    });

    return po;
  }

  async proxyGetWorkOrders(reqUser: any, query: PaginationQueryDto) {
    const tenantId = Number(reqUser.effectiveAdminId ?? reqUser.userId ?? reqUser.id);
    const params = new URLSearchParams({
      erpTenantId: String(tenantId),
      page: String(query.page || 1),
      limit: String(query.limit || 25),
      ...(query.search ? { search: query.search } : {}),
    });
    return this.cmmsClient.request({
      method: 'GET',
      path: `/integration/internal/work-orders?${params.toString()}`,
    });
  }

  async proxyCreateWorkOrder(reqUser: any, dto: CreateCmmsWorkOrderProxyDto) {
    const tenantId = Number(reqUser.effectiveAdminId ?? reqUser.userId ?? reqUser.id);
    const actorUserId = Number(reqUser.actualUserId ?? reqUser.userId ?? reqUser.id);
    return this.cmmsClient.request({
      method: 'POST',
      path: '/integration/internal/work-orders',
      body: {
        erpTenantId: tenantId,
        erpUserId: actorUserId,
        machineId: dto.machineId,
        problemDescription: dto.problemDescription,
        priority: dto.priority,
        maintenanceType: dto.maintenanceType,
        workInstructions: dto.workInstructions,
      },
    });
  }

  async proxyGetDevices(reqUser: any) {
    const tenantId = Number(reqUser.effectiveAdminId ?? reqUser.userId ?? reqUser.id);
    return this.cmmsClient.request({
      method: 'GET',
      path: `/integration/internal/devices?erpTenantId=${tenantId}`,
    });
  }

  async proxyGetAlerts(reqUser: any) {
    const tenantId = Number(reqUser.effectiveAdminId ?? reqUser.userId ?? reqUser.id);
    return this.cmmsClient.request({
      method: 'GET',
      path: `/integration/internal/alerts?erpTenantId=${tenantId}`,
    });
  }

  private async assertErpEntityInTenant(
    tenantId: number,
    entityType: IntegrationEntityType,
    erpEntityId: number,
  ) {
    let exists = false;
    switch (entityType) {
      case IntegrationEntityType.ASSET_MACHINE:
        exists = Boolean(
          await this.prisma.assetMaster.findFirst({
            where: { id: erpEntityId, userId: tenantId, isDeleted: false },
            select: { id: true },
          }),
        );
        break;
      case IntegrationEntityType.PRODUCT_SPARE:
        exists = Boolean(
          await this.prisma.product.findFirst({
            where: { id: erpEntityId, created_by: tenantId, is_deleted: false },
            select: { id: true },
          }),
        );
        break;
      case IntegrationEntityType.ACCOUNT_SUPPLIER:
        exists = Boolean(
          await this.prisma.accountMaster.findFirst({
            where: { id: erpEntityId, userId: tenantId },
            select: { id: true },
          }),
        );
        break;
      case IntegrationEntityType.EMPLOYEE:
        exists = Boolean(
          await this.prisma.employeeMaster.findFirst({
            where: { id: erpEntityId, userId: tenantId },
            select: { id: true },
          }),
        );
        break;
      case IntegrationEntityType.WORK_ORDER_PO:
        exists = Boolean(
          await this.prisma.purchaseOrder.findFirst({
            where: { id: erpEntityId, userId: tenantId },
            select: { id: true },
          }),
        );
        break;
      default:
        throw new BadRequestException(`Unsupported entity type ${entityType}`);
    }

    if (!exists) {
      throw new NotFoundException(
        `ERP entity ${entityType}#${erpEntityId} not found for tenant #${tenantId}.`,
      );
    }
  }

  private async recordOutboxEvent(
    tenantId: number,
    eventType: string,
    entityType: IntegrationEntityType,
    entityId: number,
    payload: unknown,
  ) {
    await this.prisma.integrationOutbox.create({
      data: {
        tenantId,
        eventType,
        entityType,
        entityId,
        payload: payload as Prisma.InputJsonValue,
        status: 'DELIVERED',
      },
    });
  }

  /** Records an idempotent maintenance spare consumption issue from CMMS without posting GL vouchers. */
  async recordMaintenanceInventoryIssue(dto: RecordInventoryIssueDto) {
    let resolvedProductId = dto.erpProductId ?? null;
    if (!resolvedProductId && dto.partCode) {
      const matched = await this.prisma.product.findFirst({
        where: {
          created_by: dto.tenantId,
          product_code: dto.partCode,
          is_deleted: false,
        },
        select: { id: true },
      });
      resolvedProductId = matched?.id ?? null;
    }

    const entityId = resolvedProductId ?? dto.sparePartId ?? dto.workOrderId;
    const existing = await this.prisma.integrationOutbox.findMany({
      where: {
        tenantId: dto.tenantId,
        eventType: 'MAINTENANCE_SPARE_ISSUED',
        entityType: IntegrationEntityType.PRODUCT_SPARE,
        entityId,
      },
    });

    const alreadyRecorded = existing.find((row) => {
      const p: any = row.payload || {};
      return (
        Number(p.workOrderId) === Number(dto.workOrderId) &&
        String(p.partCode || '') === String(dto.partCode || '') &&
        Number(p.sparePartId || 0) === Number(dto.sparePartId || 0)
      );
    });
    if (alreadyRecorded) {
      return { duplicate: true, issue: alreadyRecorded };
    }

    const created = await this.prisma.integrationOutbox.create({
      data: {
        tenantId: dto.tenantId,
        eventType: 'MAINTENANCE_SPARE_ISSUED',
        entityType: IntegrationEntityType.PRODUCT_SPARE,
        entityId,
        status: 'RECORDED',
        payload: {
          workOrderId: dto.workOrderId,
          woNumber: dto.woNumber,
          erpProductId: resolvedProductId,
          sparePartId: dto.sparePartId ?? null,
          partCode: dto.partCode ?? null,
          partName: dto.partName,
          quantity: dto.quantity,
          unitCost: dto.unitCost ?? 0,
          totalCost: Number((Number(dto.quantity || 0) * Number(dto.unitCost || 0)).toFixed(2)),
          machineName: dto.machineName ?? null,
          issuedAt: new Date().toISOString(),
        } as Prisma.InputJsonValue,
      },
    });

    return { duplicate: false, issue: created };
  }

  async getInventoryIssues(tenantId: number, query: PaginationQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 25;
    const rows = await this.prisma.integrationOutbox.findMany({
      where: { tenantId, eventType: 'MAINTENANCE_SPARE_ISSUED' },
      orderBy: { createdAt: 'desc' },
    });
    const search = (query.search || '').trim().toLowerCase();
    const filtered = search
      ? rows.filter((r) => {
          const p: any = r.payload || {};
          return (
            String(p.woNumber || '').toLowerCase().includes(search) ||
            String(p.partName || '').toLowerCase().includes(search) ||
            String(p.partCode || '').toLowerCase().includes(search) ||
            String(p.machineName || '').toLowerCase().includes(search)
          );
        })
      : rows;
    const start = (page - 1) * limit;
    return {
      items: filtered.slice(start, start + limit).map((r) => ({
        id: r.id,
        erpProductId: r.entityId,
        createdAt: r.createdAt,
        ...(typeof r.payload === 'object' && r.payload ? (r.payload as object) : {}),
      })),
      total: filtered.length,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
    };
  }

  async syncRolePermissions(dto: SyncRolePermissionsDto) {
    return this.accessControlService.syncExternalRolePermissions(dto);
  }

  async listInternalEmployees(tenantId: number) {
    if (!this.employeeMasterService) return [];
    return this.employeeMasterService.listForInternalSync(Number(tenantId));
  }

  async syncExternalEmployee(dto: SyncExternalEmployeeDto) {
    if (!this.employeeMasterService) {
      throw new BadRequestException('EmployeeMasterService unavailable.');
    }
    return this.employeeMasterService.syncExternalEmployeeFromCmms(dto);
  }
}


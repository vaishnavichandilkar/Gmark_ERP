import 'reflect-metadata';
import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as http from 'node:http';
import {
  Module,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { NestFactory, Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AppController } from '../src/app.controller';
import { GlobalExceptionFilter } from '../src/common/exceptions/global-exception.filter';
import { PermissionsGuard } from '../src/common/guards/permission.guard';
import { ResponseInterceptor } from '../src/common/interceptors/response.interceptor';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { RedisService } from '../src/infrastructure/redis/redis.service';
import { JwtStrategy } from '../src/modules/auth/strategies/jwt.strategy';
import { IntegrationConfigService } from '../src/modules/integration/integration.config';
import { IntegrationController } from '../src/modules/integration/integration.controller';
import {
  INTEGRATION_HEADERS,
  signIntegrationRequest,
} from '../src/modules/integration/integration-security.util';
import { IntegrationService } from '../src/modules/integration/integration.service';
import { ServiceAuthGuard } from '../src/modules/integration/service-auth.guard';
import { CmmsClientService } from '../src/modules/integration/cmms-client.service';
import { PurchaseOrderService } from '../src/modules/Purchase/purchase-order/purchase-order.service';
import { AccessControlService } from '../src/modules/access-control/access-control.service';

test('Phase 4 ERP HTTP E2E: Health, Real JwtAuthGuard, PO creation, GRN stock, idempotent maintenance spare issue, and RBAC', async () => {
  process.env.INTEGRATION_SERVICE_SECRET = 'phase4-shared-hmac-secret-32chars!!';
  process.env.INTEGRATION_ENABLED = 'true';
  process.env.CMMS_BASE_URL = 'http://127.0.0.1:3999';
  process.env.JWT_SECRET = 'phase4-erp-jwt-secret';

  const secret = process.env.INTEGRATION_SERVICE_SECRET;
  const jwt = new JwtService({ secret: 'phase4-erp-jwt-secret' });

  let dbAlive = true;
  const redisStatus = 'ready';

  const store = {
    users: new Map<number, any>([
      [10, { id: 10, role: 'SELLER', adminId: null, email: 'owner@erp10.local', username: 'owner10', first_name: 'Owner', last_name: 'Ten', isBlocked: false, status: 'ACTIVE', approvalStatus: 'APPROVED', canonicalIdentityId: 'cid-10' }],
      [20, { id: 20, role: 'SELLER', adminId: null, email: 'owner@erp20.local', username: 'owner20', first_name: 'Owner', last_name: 'Twenty', isBlocked: false, status: 'ACTIVE', approvalStatus: 'APPROVED', canonicalIdentityId: 'cid-20' }],
      [11, { id: 11, role: 'USER', adminId: 10, email: 'clerk@erp10.local', username: 'EMP-11', first_name: 'Clerk', last_name: 'Restricted', isBlocked: false, status: 'ACTIVE', approvalStatus: 'APPROVED', canonicalIdentityId: 'cid-11' }],
    ]),
    sessions: new Map<string, any>([
      ['jti-admin-10', { jti: 'jti-admin-10', userId: 10, isRevoked: false, expiresAt: new Date(Date.now() + 3600000) }],
      ['jti-admin-20', { jti: 'jti-admin-20', userId: 20, isRevoked: false, expiresAt: new Date(Date.now() + 3600000) }],
      ['jti-clerk-11', { jti: 'jti-clerk-11', userId: 11, isRevoked: false, expiresAt: new Date(Date.now() + 3600000) }],
    ]),
    assets: [{ id: 101, userId: 10, assetName: 'Chiller-A', assetType: 'Tangible', make: 'Trane', model: 'X9', status: 'ACTIVE' }],
    accounts: [
      { id: 301, userId: 10, created_by: 10, accountName: 'Apex Industrial Spares', supplierCode: 'SUP-301', groupName: ['SUNDRY_CREDITORS'], status: 'ACTIVE', supplierStatus: 'ACTIVE', supplierCreditDays: 30, addressLine1: 'MIDC Plot 14', gstNo: '27AAACB1234F1Z5', isVendor: true, isDeleted: false },
    ],
    products: [
      { id: 501, created_by: 10, product_code: 'BRG-6205', product_name: 'SKF Bearing 6205', hsn_code: '8482', tax_rate: 18, is_deleted: false, status: 'ACTIVE', uom: { gst_uom: 'PCS', unit_name: 'Pieces' } },
    ],
    grnPurchases: [{ productId: 501, productCode: 'BRG-6205', quantity: 30, rate: 450, isDeleted: false, userId: 10 }],
    salesInvoices: [{ productId: 501, productCode: 'BRG-6205', quantity: 5, isDeleted: false, userId: 10 }],
    purchaseOrders: [] as any[],
    links: [] as any[],
    outbox: [] as any[],
  };

  const prismaMock: any = {
    $queryRaw: async () => {
      if (!dbAlive) throw new Error('PostgreSQL unreachable');
      return [{ '?column?': 1 }];
    },
    session: {
      findUnique: async ({ where }: any) => store.sessions.get(where.jti) || null,
    },
    user: {
      findUnique: async ({ where }: any) => store.users.get(Number(where.id)) || null,
    },
    userAccessProfile: {
      findUnique: async ({ where }: any) =>
        where.employeeId === 511 ? { employeeId: 511, isAccessActive: true } : null,
    },
    userProfile: {
      findUnique: async () => null,
    },
    shopDetail: {
      findUnique: async ({ where }: any) => ({ userId: where.userId, shopName: `Plant-${where.userId}` }),
    },
    sellerDocument: {
      findFirst: async () => null,
    },
    employeeMaster: {
      findFirst: async ({ where }: any) =>
        where.employeeCode === 'EMP-11'
          ? {
              id: 511,
              employeeCode: 'EMP-11',
              userId: 10,
              accessProfile: { isAccessActive: true },
            }
          : null,
    },
    userModulePermission: {
      findMany: async ({ where }: any) => {
        if (where.employeeId === 511) {
          return [{ module: { moduleKey: 'DASHBOARD' }, canView: true, canAdd: false, canEdit: false, canDelete: false }];
        }
        return [];
      },
    },
    assetMaster: {
      findFirst: async ({ where }: any) => store.assets.find((a) => a.id === where.id && a.userId === where.userId) || null,
      findMany: async ({ where }: any) => store.assets.filter((a) => a.userId === where.userId),
      count: async ({ where }: any) => store.assets.filter((a) => a.userId === where.userId).length,
    },
    accountMaster: {
      findFirst: async ({ where }: any) => store.accounts.find((a) => a.id === where.id && a.userId === where.userId) || null,
      findMany: async ({ where }: any) => store.accounts.filter((a) => a.userId === where.userId),
      count: async ({ where }: any) => store.accounts.filter((a) => a.userId === where.userId).length,
    },
    product: {
      findFirst: async ({ where }: any) =>
        store.products.find((p) => p.created_by === where.created_by && (!where.product_code || p.product_code === where.product_code) && (!where.id || p.id === where.id)) || null,
      findMany: async ({ where }: any) => store.products.filter((p) => p.created_by === where.created_by),
      count: async ({ where }: any) => store.products.filter((p) => p.created_by === where.created_by).length,
    },
    purchaseInvoiceItem: {
      findMany: async ({ where }: any) => store.grnPurchases.filter((g) => g.userId === where?.purchaseInvoice?.userId),
    },
    salesInvoiceItem: {
      findMany: async ({ where }: any) => store.salesInvoices.filter((s) => s.userId === where?.salesInvoice?.userId),
    },
    purchaseOrder: {
      findFirst: async ({ where }: any) =>
        store.purchaseOrders.find((p) => p.id === where.id && p.userId === where.userId) || null,
    },
    integrationLink: {
      findMany: async ({ where }: any) =>
        store.links.filter(
          (l) =>
            (!where.tenantId || l.tenantId === where.tenantId) &&
            (!where.entityType || l.entityType === where.entityType),
        ),
      upsert: async ({ where, create, update }: any) => {
        const k = where.tenantId_entityType_erpEntityId;
        const existing = store.links.find(
          (l) => l.tenantId === k.tenantId && l.entityType === k.entityType && l.erpEntityId === k.erpEntityId,
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const row = { id: store.links.length + 1, ...create };
        store.links.push(row);
        return row;
      },
    },
    integrationOutbox: {
      findMany: async ({ where }: any) =>
        store.outbox.filter(
          (r) =>
            r.tenantId === where.tenantId &&
            (!where.eventType || r.eventType === where.eventType) &&
            (!where.entityId || r.entityId === where.entityId),
        ),
      create: async ({ data }: any) => {
        const row = { id: store.outbox.length + 1, createdAt: new Date(), ...data };
        store.outbox.push(row);
        return row;
      },
    },
  };

  const poServiceMock: any = {
    getNextNumber: async () => 'PO-2026-0042',
    create: async (payload: any, userId: number) => {
      const po = { id: 8801 + store.purchaseOrders.length, userId, poNumber: payload.poNumber || 'PO-2026-0042', ...payload };
      store.purchaseOrders.push(po);
      return po;
    },
  };

  const configService = new ConfigService({
    INTEGRATION_SERVICE_SECRET: secret,
    INTEGRATION_ENABLED: 'true',
    CMMS_BASE_URL: 'http://127.0.0.1:3999',
    INTEGRATION_TIMEOUT_MS: '1500',
    INTEGRATION_MAX_RETRIES: '1',
    jwt: { secret: 'phase4-erp-jwt-secret', refreshSecret: 'phase4-erp-refresh' },
  });

  const redisCache = new Map<string, any>();
  const redisMock = {
    getClient: () => ({ status: redisStatus }),
    get: async (k: string) => {
      const val = redisCache.get(k);
      return typeof val === 'string' ? val : val ? JSON.stringify(val) : null;
    },
    set: async (k: string, val: any) => {
      redisCache.set(k, typeof val === 'string' ? val : JSON.stringify(val));
    },
    del: async (k: string) => {
      redisCache.delete(k);
    },
    getSession: async (jti: string) => redisCache.get(jti) || null,
    setSession: async (jti: string, val: any) => {
      redisCache.set(jti, val);
    },
  };

  @Module({
    imports: [ConfigModule.forRoot({ isGlobal: true }), PassportModule.register({ defaultStrategy: 'jwt' })],
    controllers: [AppController, IntegrationController],
    providers: [
      { provide: PrismaService, useValue: prismaMock },
      { provide: RedisService, useValue: redisMock },
      { provide: ConfigService, useValue: configService },
      { provide: JwtService, useValue: jwt },
      JwtStrategy,
      Reflector,
      IntegrationConfigService,
      CmmsClientService,
      ServiceAuthGuard,
      PermissionsGuard,
      IntegrationService,
      { provide: AccessControlService, useValue: { getUserEffectivePermissions: async () => ({ isAdmin: true, permissions: {} }) } },
      { provide: PurchaseOrderService, useValue: poServiceMock },
    ],
  })
  class Phase4ErpTestModule {}

  const app = await NestFactory.create(Phase4ErpTestModule, { abortOnError: false });
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.useGlobalFilters(new GlobalExceptionFilter());

  const server: http.Server = await app.listen(0, '127.0.0.1');
  const address: any = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}/api/v1`;

  const adminToken = jwt.sign({ sub: 10, jti: 'jti-admin-10', role: 'SELLER' });
  const tenant20Token = jwt.sign({ sub: 20, jti: 'jti-admin-20', role: 'SELLER' });
  const clerkToken = jwt.sign({ sub: 11, jti: 'jti-clerk-11', role: 'USER' });

  const signHmacHeaders = (method: string, fullPath: string, body?: any) => {
    const ts = String(Date.now());
    const sig = signIntegrationRequest({ secret, timestamp: ts, method, path: fullPath, body });
    return {
      'Content-Type': 'application/json',
      [INTEGRATION_HEADERS.SERVICE]: 'gmark-cmms',
      [INTEGRATION_HEADERS.TIMESTAMP]: ts,
      [INTEGRATION_HEADERS.SIGNATURE]: sig,
    };
  };

  try {
    // 1. Health & Readiness probes
    const healthRes = await fetch(`${baseUrl}/system/health`);
    assert.equal(healthRes.status, 200);
    const healthJson: any = await healthRes.json();
    assert.equal(healthJson.data.status, 'UP');

    const readyRes = await fetch(`${baseUrl}/system/ready`);
    assert.equal(readyRes.status, 200);

    dbAlive = false;
    const readyDownRes = await fetch(`${baseUrl}/system/ready`);
    assert.equal(readyDownRes.status, 503);
    dbAlive = true;

    // 2. Scenario C: Authentication & Permission Enforcement over HTTP
    const unauthInv = await fetch(`${baseUrl}/integration/inventory/availability`);
    assert.equal(unauthInv.status, 401);

    const clerkInv = await fetch(`${baseUrl}/integration/inventory/availability`, {
      headers: { Authorization: `Bearer ${clerkToken}` },
    });
    assert.equal(clerkInv.status, 403);

    // Cross-tenant link rejected with 404
    const crossTenantLink = await fetch(`${baseUrl}/integration/links`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tenant20Token}`,
      },
      body: JSON.stringify({ entityType: 'ASSET_MACHINE', erpEntityId: 101, cmmsEntityId: 50 }),
    });
    assert.equal(crossTenantLink.status, 404);

    // 3. Scenario B: Internal PO creation from Work Order via HMAC
    const poBody = {
      tenantId: 10,
      supplierId: 301,
      workOrderId: 77,
      expiryDate: '2026-12-31',
      items: [
        {
          productId: 501,
          productCode: 'BRG-6205',
          productName: 'SKF Bearing 6205',
          hsnCode: '8482',
          quantity: 4,
          rate: 450,
          uom: 'PCS',
          taxPercent: 18,
        },
      ],
    };
    const poPath = '/api/v1/integration/internal/purchase-orders';
    const poRes = await fetch(`http://127.0.0.1:${address.port}${poPath}`, {
      method: 'POST',
      headers: signHmacHeaders('POST', poPath, poBody),
      body: JSON.stringify(poBody),
    });
    assert.equal(poRes.status, 201);
    const poJson: any = await poRes.json();
    assert.equal(poJson.data.poNumber, 'PO-2026-0042');
    assert.equal(store.links.some((l) => l.entityType === 'WORK_ORDER_PO' && l.cmmsEntityId === 77), true);

    // 4. Scenario B + D: Maintenance Spare Issue over HTTP + Idempotent Replay
    const issueBody = {
      tenantId: 10,
      workOrderId: 77,
      woNumber: 'WO-2026-0077',
      erpProductId: 501,
      sparePartId: 12,
      partCode: 'BRG-6205',
      partName: 'SKF Bearing 6205',
      quantity: 4,
      unitCost: 450,
      machineName: 'Chiller-A',
    };
    const issuePath = '/api/v1/integration/internal/inventory/issue';
    const issueRes1 = await fetch(`http://127.0.0.1:${address.port}${issuePath}`, {
      method: 'POST',
      headers: signHmacHeaders('POST', issuePath, issueBody),
      body: JSON.stringify(issueBody),
    });
    assert.equal(issueRes1.status, 201);
    const issueJson1: any = await issueRes1.json();
    assert.equal(issueJson1.data.duplicate, false);

    // Replay same issue after transient recovery -> must NOT deduct again
    const issueRes2 = await fetch(`http://127.0.0.1:${address.port}${issuePath}`, {
      method: 'POST',
      headers: signHmacHeaders('POST', issuePath, issueBody),
      body: JSON.stringify(issueBody),
    });
    assert.equal(issueRes2.status, 201);
    const issueJson2: any = await issueRes2.json();
    assert.equal(issueJson2.data.duplicate, true);

    // 5. Verify Net Inventory Availability = 30 purchased - 5 sold - 4 issued = 21
    const availRes = await fetch(`${baseUrl}/integration/inventory/availability`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(availRes.status, 200);
    const availJson: any = await availRes.json();
    assert.equal(availJson.data.items[0].purchasedQuantity, 30);
    assert.equal(availJson.data.items[0].soldQuantity, 5);
    assert.equal(availJson.data.items[0].issuedQuantity, 4);
    assert.equal(availJson.data.items[0].availableQuantity, 21);

    const issuesListRes = await fetch(`${baseUrl}/integration/inventory/issues`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(issuesListRes.status, 200);
    const issuesListJson: any = await issuesListRes.json();
    assert.equal(issuesListJson.data.items.length, 1);
    assert.equal(issuesListJson.data.items[0].woNumber, 'WO-2026-0077');
  } finally {
    await app.close();
  }
});

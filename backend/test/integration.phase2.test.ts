import 'reflect-metadata';
import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as http from 'node:http';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import {
  BadGatewayException,
  ExecutionContext,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthService } from '../src/modules/auth/auth.service';
import { AuthController } from '../src/modules/auth/auth.controller';
import { AccessControlController } from '../src/modules/access-control/access-control.controller';
import { PermissionsGuard } from '../src/common/guards/permission.guard';
import { REQUIRE_PERMISSION_KEY } from '../src/common/decorators/require-permission.decorator';
import { IntegrationConfigService } from '../src/modules/integration/integration.config';
import { ServiceAuthGuard } from '../src/modules/integration/service-auth.guard';
import { CmmsClientService } from '../src/modules/integration/cmms-client.service';
import { IntegrationService } from '../src/modules/integration/integration.service';
import { IntegrationController } from '../src/modules/integration/integration.controller';
import {
  INTEGRATION_HEADERS,
  signIntegrationRequest,
  verifyIntegrationSignature,
} from '../src/modules/integration/integration-security.util';
import {
  mapErpModulesToCmms,
  mapErpRoleToCmms,
} from '../src/modules/integration/permission-mapper';

function createConfig(overrides: Record<string, any> = {}) {
  return new ConfigService({
    jwt: {
      secret: 'erp-test-jwt-secret',
      refreshSecret: 'erp-test-refresh-secret',
    },
    CMMS_BASE_URL: 'http://127.0.0.1:3999',
    INTEGRATION_SERVICE_SECRET: 'shared-phase2-hmac-secret',
    INTEGRATION_TIMEOUT_MS: '1500',
    INTEGRATION_MAX_RETRIES: '2',
    INTEGRATION_ENABLED: 'true',
    ...overrides,
  });
}

function makeHttpContext(req: any, handler: (...args: any[]) => any, cls: any): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => ({}),
      getNext: () => ({}),
    }),
    getHandler: () => handler,
    getClass: () => cls,
    getArgs: () => [],
    getArgByIndex: () => undefined,
    switchToRpc: () => ({} as any),
    switchToWs: () => ({} as any),
    getType: () => 'http',
  } as unknown as ExecutionContext;
}

test('AuthService preserves OTP login and adds email/username password login + canonical identity', async () => {
  const passwordHash = await bcrypt.hash('StrongPass#2026', 10);
  const sessions: any[] = [];
  let updatedCanonicalId: string | null = null;

  const prismaMock: any = {
    user: {
      findUnique: async ({ where }: any) => {
        if (where.phone === '9876543210' || where.id === 101) {
          return {
            id: 101,
            phone: '9876543210',
            email: 'owner@acme.local',
            username: 'acme_owner',
            first_name: 'Asha',
            last_name: 'Patel',
            role: 'SELLER',
            verified: true,
            isBlocked: false,
            status: 'ACTIVE',
            approvalStatus: 'APPROVED',
            canonicalIdentityId: updatedCanonicalId,
            passwordHash,
            selected_language: 'English',
          };
        }
        return null;
      },
      findFirst: async ({ where }: any) => {
        const ors = where?.OR || [];
        const matched = ors.some(
          (c: any) =>
            c.email === 'no-phone@acme.local' || c.username === 'emp_no_phone',
        );
        if (matched) {
          return {
            id: 202,
            adminId: 101,
            phone: null,
            email: 'no-phone@acme.local',
            username: 'emp_no_phone',
            first_name: 'Vikram',
            last_name: 'Rao',
            role: 'USER',
            verified: true,
            isBlocked: false,
            status: 'ACTIVE',
            approvalStatus: 'APPROVED',
            canonicalIdentityId: 'canon-202',
            passwordHash,
          };
        }
        return null;
      },
      update: async ({ where, data }: any) => {
        if (where.id === 101 && data.canonicalIdentityId) {
          updatedCanonicalId = data.canonicalIdentityId;
        }
        return { id: where.id, ...data };
      },
    },
    unitMaster: { count: async () => 5 },
    session: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
      create: async ({ data }: any) => {
        sessions.push(data);
        return data;
      },
    },
    userProfile: {
      findUnique: async ({ where }: any) => ({
        phone_number: where.phone_number,
        name: 'Asha Patel',
        email: 'owner@acme.local',
      }),
    },
  };

  const smsMock: any = {
    sendOtp: async () => true,
    verifyOtp: async (_phone: string, otp: string) => otp === '123456',
    deleteOtp: async () => true,
  };
  const redisMock: any = { revokeSession: async () => undefined };
  const jwtService = new JwtService();
  const authService = new AuthService(
    prismaMock,
    jwtService,
    createConfig(),
    smsMock,
    redisMock,
  );

  // 1. Existing OTP login works and issues canonicalIdentityId + effectiveAdminId
  const otpRes = await authService.login({ phone: '9876543210', otp: '123456' });
  assert.ok(otpRes.accessToken);
  assert.ok(otpRes.refreshToken);
  assert.ok(otpRes.user.canonicalIdentityId);
  assert.equal(otpRes.user.effectiveAdminId, 101);
  assert.equal(sessions.length, 1);

  // 2. Password login works for null-phone employee without throwing on userProfile lookup
  const pwRes = await authService.loginWithPassword({
    identifier: 'emp_no_phone',
    password: 'StrongPass#2026',
  });
  assert.equal(pwRes.user.id, 202);
  assert.equal(pwRes.user.effectiveAdminId, 101);
  assert.equal(pwRes.user.canonicalIdentityId, 'canon-202');

  // 3. Invalid password rejected
  await assert.rejects(
    () =>
      authService.loginWithPassword({
        identifier: 'emp_no_phone',
        password: 'WrongPassword',
      }),
    UnauthorizedException,
  );

  // 4. CMMS credential fallback logs in CMMS superadmin without requiring mobile phone
  let createdFallbackUser: any = null;
  const fallbackPrisma: any = {
    user: {
      findFirst: async () => null,
      findUnique: async () => createdFallbackUser,
      create: async ({ data }: any) => {
        createdFallbackUser = { id: 999, ...data };
        return createdFallbackUser;
      },
      update: async ({ where, data }: any) => ({ ...createdFallbackUser, id: where.id, ...data }),
    },
    unitMaster: { count: async () => 1 },
    session: { findMany: async () => [], updateMany: async () => ({ count: 0 }), create: async ({ data }: any) => data },
    userProfile: { findUnique: async () => null },
  };
  const cmmsClientMock: any = {
    request: async ({ path, body }: any) => {
      assert.equal(path, '/integration/internal/auth/verify-credentials');
      if (body.identifier === 'superadmin' && body.password === 'Admin@123') {
        return {
          valid: true,
          cmmsUserId: 1,
          username: 'superadmin',
          email: 'superadmin@hypn.com',
          firstName: 'Super',
          lastName: 'Admin',
          role: 'SUPER_ADMIN',
          isPlatformSuperAdmin: true,
          canonicalIdentityId: 'cmms-superadmin-cid',
        };
      }
      throw new UnauthorizedException('Invalid credentials');
    },
  };
  const bridgedAuth = new AuthService(
    fallbackPrisma,
    jwtService,
    createConfig(),
    smsMock,
    redisMock,
    cmmsClientMock,
  );
  const superadminRes = await bridgedAuth.loginWithPassword({
    identifier: 'superadmin',
    password: 'Admin@123',
  });
  assert.ok(superadminRes.accessToken);
  assert.equal(superadminRes.user.username, 'superadmin');
  assert.equal(superadminRes.user.phone, null);
  assert.equal(superadminRes.user.role, 'SUPERADMIN');
});

test('IntegrationService.verifyErpToken enforces JWT, Session revocation, UserAccessProfile & maps WORK_ORDERS permissions', async () => {
  const jwtService = new JwtService();
  const config = createConfig();
  const validToken = jwtService.sign(
    { sub: 301, username: 'maint_lead', role: 'USER', jti: 'jti-active' },
    { secret: 'erp-test-jwt-secret' },
  );
  const revokedToken = jwtService.sign(
    { sub: 301, username: 'maint_lead', role: 'USER', jti: 'jti-revoked' },
    { secret: 'erp-test-jwt-secret' },
  );

  let isAccessActive = true;
  const prismaMock: any = {
    session: {
      findUnique: async ({ where }: any) => {
        if (where.jti === 'jti-active') {
          return {
            jti: 'jti-active',
            isRevoked: false,
            expiresAt: new Date(Date.now() + 60_000),
          };
        }
        return {
          jti: 'jti-revoked',
          isRevoked: true,
          expiresAt: new Date(Date.now() + 60_000),
        };
      },
    },
    user: {
      findUnique: async ({ where }: any) => {
        if (where.id === 301) {
          return {
            id: 301,
            adminId: 10,
            role: 'USER',
            username: 'maint_lead',
            email: 'lead@tenant10.local',
            phone: '9988776655',
            status: 'ACTIVE',
            isBlocked: false,
            canonicalIdentityId: 'canon-301',
          };
        }
        if (where.id === 10) {
          return {
            id: 10,
            role: 'SELLER',
            status: 'ACTIVE',
            isBlocked: false,
            approvalStatus: 'APPROVED',
          };
        }
        return null;
      },
    },
    shopDetail: {
      findUnique: async () => ({ shopName: 'Tenant 10 Plant', country: 'India' }),
    },
    sellerDocument: {
      findFirst: async () => ({ name: '27ABCDE1234F1Z5' }),
    },
    employeeMaster: {
      findFirst: async () => ({
        id: 88,
        employeeCode: 'maint_lead',
        name: 'Meera Nair',
        accessProfile: { isAccessActive },
      }),
    },
  };

  const accessControlMock: any = {
    getMyPermissions: async () => ({
      isAdmin: false,
      permissions: {
        WORK_ORDERS: {
          canView: true,
          canAdd: true,
          canEdit: true,
          canDelete: false,
          canPrint: true,
          canImport: false,
          canExport: false,
        },
        WORK_ORDERS_APPROVE: {
          canView: true,
          canAdd: false,
          canEdit: true,
          canDelete: false,
          canPrint: false,
          canImport: false,
          canExport: false,
        },
        SCADA_DEVICES: {
          canView: true,
          canAdd: false,
          canEdit: false,
          canDelete: false,
          canPrint: false,
          canImport: false,
          canExport: false,
        },
      },
    }),
  };

  const integrationService = new IntegrationService(
    prismaMock,
    jwtService,
    config,
    {} as any,
    accessControlMock,
    {} as any,
    {} as any,
  );

  const verified = await integrationService.verifyErpToken(`Bearer ${validToken}`);
  assert.equal(verified.valid, true);
  assert.equal(verified.erpUserId, 301);
  assert.equal(verified.erpTenantId, 10);
  assert.equal(verified.cmmsRole, 'OPERATOR');
  assert.equal(mapErpRoleToCmms('GUEST').cmmsRole, 'VIEWER');
  const woPerm = verified.cmmsPermissions.find((p) => p.moduleId === 'work_orders');
  const woApprovePerm = verified.cmmsPermissions.find((p) => p.moduleId === 'wo_approve');
  const iotPerm = verified.cmmsPermissions.find((p) => p.moduleId === 'dashboard_iot');
  assert.equal(woPerm?.canView, true);
  assert.equal(woPerm?.canCreate, true);
  assert.equal(woApprovePerm?.canEdit, true);
  assert.equal(iotPerm?.canView, true);

  // Revoked session rejected
  await assert.rejects(
    () => integrationService.verifyErpToken(revokedToken),
    UnauthorizedException,
  );

  // Deactivated employee access profile rejected
  isAccessActive = false;
  await assert.rejects(
    () => integrationService.verifyErpToken(validToken),
    UnauthorizedException,
  );
});

test('PermissionsGuard enforces granular can_view, can_add, can_edit, can_delete, can_approve, can_report & SCADA fallback', async () => {
  const reflector = new Reflector();
  const rowsByEmployee: Record<number, any[]> = {
    50: [
      {
        module: { moduleKey: 'WORK_ORDERS' },
        canAdd: true,
        canEdit: false,
        canDelete: false,
        canView: true,
        canPrint: false,
        canImport: false,
        canExport: false,
      },
      {
        module: { moduleKey: 'WORK_ORDERS_APPROVE' },
        canAdd: false,
        canEdit: true,
        canDelete: false,
        canView: true,
        canPrint: false,
        canImport: false,
        canExport: false,
      },
      {
        module: { moduleKey: 'WORK_ORDERS_REPORT' },
        canAdd: false,
        canEdit: false,
        canDelete: false,
        canView: true,
        canPrint: false,
        canImport: false,
        canExport: true,
      },
      {
        module: { moduleKey: 'SCADA_IOT' },
        canAdd: false,
        canEdit: false,
        canDelete: false,
        canView: true,
        canPrint: false,
        canImport: false,
        canExport: false,
      },
    ],
  };

  const prismaMock: any = {
    userAccessProfile: {
      findUnique: async ({ where }: any) => ({
        employeeId: where.employeeId,
        isAccessActive: true,
      }),
    },
    userModulePermission: {
      findMany: async ({ where }: any) => rowsByEmployee[where.employeeId] || [],
    },
  };

  PermissionsGuard.clearAllMemoryCache();
  const guard = new PermissionsGuard(reflector, prismaMock);

  const makeHandlerWithMeta = (moduleKey: string, action: string) => {
    const fn = () => undefined;
    Reflect.defineMetadata(REQUIRE_PERMISSION_KEY, { moduleKey, action }, fn);
    return fn;
  };

  const user = { userId: 301, employeeId: 50, role: 'USER', rawRole: 'USER' };
  class DummyCtrl {}

  // Allowed actions
  assert.equal(
    await guard.canActivate(makeHttpContext({ user }, makeHandlerWithMeta('WORK_ORDERS', 'can_view'), DummyCtrl)),
    true,
  );
  assert.equal(
    await guard.canActivate(makeHttpContext({ user }, makeHandlerWithMeta('WORK_ORDERS', 'can_add'), DummyCtrl)),
    true,
  );
  assert.equal(
    await guard.canActivate(makeHttpContext({ user }, makeHandlerWithMeta('WORK_ORDERS', 'can_approve'), DummyCtrl)),
    true,
  );
  assert.equal(
    await guard.canActivate(makeHttpContext({ user }, makeHandlerWithMeta('WORK_ORDERS', 'can_report'), DummyCtrl)),
    true,
  );
  // SCADA_DEVICES inherits SCADA_IOT fallback
  assert.equal(
    await guard.canActivate(makeHttpContext({ user }, makeHandlerWithMeta('SCADA_DEVICES', 'can_view'), DummyCtrl)),
    true,
  );

  // Denied delete
  await assert.rejects(
    () => guard.canActivate(makeHttpContext({ user }, makeHandlerWithMeta('WORK_ORDERS', 'can_delete'), DummyCtrl)),
    ForbiddenException,
  );

  // Role mapping sanity checks
  const sellerMap = mapErpRoleToCmms('SELLER');
  assert.equal(sellerMap.cmmsRole, 'SUPER_ADMIN');
  assert.equal(sellerMap.isCompanyAdmin, true);
  assert.equal(sellerMap.isPlatformOwner, false);
  const fullAdminModules = mapErpModulesToCmms({}, true);
  assert.ok(fullAdminModules.some((m) => m.moduleId === 'work_orders' && m.canDelete));
});

test('IntegrationService enforces cross-company isolation on entity links and computes tenant inventory', async () => {
  const outboxRows: any[] = [
    {
      id: 1,
      tenantId: 10,
      eventType: 'MAINTENANCE_SPARE_ISSUED',
      entityType: 'PRODUCT_SPARE',
      entityId: 501,
      status: 'RECORDED',
      createdAt: new Date(),
      payload: {
        workOrderId: 77,
        woNumber: 'WO-2026-0077',
        erpProductId: 501,
        partCode: 'BRG-6205',
        partName: 'SKF Bearing 6205',
        quantity: 3,
        unitCost: 450,
        totalCost: 1350,
      },
    },
  ];

  const prismaMock: any = {
    assetMaster: {
      findFirst: async ({ where }: any) =>
        where.id === 1 && where.userId === 10 ? { id: 1 } : null,
    },
    product: {
      findFirst: async () => ({ id: 501 }),
      findMany: async ({ where }: any) =>
        where.created_by === 10
          ? [
              {
                id: 501,
                product_code: 'BRG-6205',
                product_name: 'SKF Bearing 6205',
                hsn_code: '8482',
                tax_rate: 18,
                uom: { gst_uom: 'PCS', unit_name: 'Pieces' },
              },
            ]
          : [],
      count: async ({ where }: any) => (where.created_by === 10 ? 1 : 0),
    },
    purchaseInvoiceItem: {
      findMany: async () => [{ productId: 501, productCode: 'BRG-6205', quantity: 25, rate: 450 }],
    },
    salesInvoiceItem: {
      findMany: async () => [{ productId: 501, productCode: 'BRG-6205', quantity: 7 }],
    },
    integrationLink: {
      findMany: async () => [{ erpEntityId: 501, cmmsEntityId: 901 }],
    },
    integrationOutbox: {
      findMany: async ({ where }: any) =>
        outboxRows.filter(
          (r) =>
            r.tenantId === where.tenantId &&
            r.eventType === where.eventType &&
            (!where.entityId || r.entityId === where.entityId),
        ),
      create: async ({ data }: any) => {
        const row = { id: outboxRows.length + 1, createdAt: new Date(), ...data };
        outboxRows.push(row);
        return row;
      },
    },
  };

  const service = new IntegrationService(
    prismaMock,
    new JwtService(),
    createConfig(),
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );

  // Tenant 20 trying to link Tenant 10's AssetMaster #1 is rejected
  await assert.rejects(
    () =>
      service.upsertLink(20, {
        entityType: 'ASSET_MACHINE' as any,
        erpEntityId: 1,
        cmmsEntityId: 77,
      }),
    NotFoundException,
  );

  // Inventory availability computes 25 - 7 - 3 = 15 scoped to tenant 10
  const inv = await service.getInventoryAvailability(10, { page: 1, limit: 10 });
  assert.equal(inv.items.length, 1);
  assert.equal(inv.items[0].issuedQuantity, 3);
  assert.equal(inv.items[0].availableQuantity, 15);
  assert.equal(inv.items[0].cmmsSparePartId, 901);

  // Maintenance spare issue is idempotent on replay and deducts stock cleanly once
  const replay = await service.recordMaintenanceInventoryIssue({
    tenantId: 10,
    workOrderId: 77,
    woNumber: 'WO-2026-0077',
    erpProductId: 501,
    partCode: 'BRG-6205',
    partName: 'SKF Bearing 6205',
    quantity: 3,
    unitCost: 450,
  });
  assert.equal(replay.duplicate, true);

  const freshIssue = await service.recordMaintenanceInventoryIssue({
    tenantId: 10,
    workOrderId: 88,
    woNumber: 'WO-2026-0088',
    erpProductId: 501,
    partCode: 'BRG-6205',
    partName: 'SKF Bearing 6205',
    quantity: 2,
    unitCost: 450,
  });
  assert.equal(freshIssue.duplicate, false);

  const afterIssueInv = await service.getInventoryAvailability(10, { page: 1, limit: 10 });
  assert.equal(afterIssueInv.items[0].issuedQuantity, 5);
  assert.equal(afterIssueInv.items[0].availableQuantity, 13);
});

test('ServiceAuthGuard & CmmsClientService enforce HMAC signing, replay checks, retries, and timeouts over HTTP', async () => {
  const secret = 'shared-phase2-hmac-secret';
  let attempts = 0;
  let capturedHeaders: Record<string, any> = {};

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const bodyStr = Buffer.concat(chunks).toString('utf8');
      const parsedBody = bodyStr ? JSON.parse(bodyStr) : undefined;
      capturedHeaders = req.headers;

      const valid = verifyIntegrationSignature({
        secret,
        timestamp: String(req.headers[INTEGRATION_HEADERS.TIMESTAMP] || ''),
        signature: String(req.headers[INTEGRATION_HEADERS.SIGNATURE] || ''),
        method: req.method || 'GET',
        path: req.url || '',
        body: parsedBody,
      });

      if (!valid) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'Invalid signature' }));
        return;
      }

      if (req.url?.startsWith('/api/iot/integration/internal/slow')) {
        setTimeout(() => {
          if (!res.writableEnded) {
            res.writeHead(200);
            res.end('{}');
          }
        }, 400);
        return;
      }

      if (req.url?.startsWith('/api/iot/integration/internal/fail-post')) {
        attempts++;
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'Internal failure on CMMS' }));
        return;
      }

      attempts++;
      if (req.method === 'GET' && attempts === 1) {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'Temporary outage' }));
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, attempt: attempts }));
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as any).port;

  try {
    const config = new IntegrationConfigService(
      createConfig({
        CMMS_BASE_URL: `http://127.0.0.1:${port}/api/iot`,
        INTEGRATION_TIMEOUT_MS: '2000',
        INTEGRATION_MAX_RETRIES: '2',
      }),
    );
    const client = new CmmsClientService(config);

    // 1. GET retries on 503 and signs full prefix path (/api/iot/...)
    const getRes = await client.request({
      method: 'GET',
      path: '/integration/internal/work-orders?erpTenantId=10',
    });
    assert.equal(getRes.ok, true);
    assert.equal(attempts, 2);
    assert.equal(capturedHeaders[INTEGRATION_HEADERS.SERVICE], 'gmark-erp');

    // 2. ServiceAuthGuard validates live request and blocks expired timestamp (> 5m)
    const guard = new ServiceAuthGuard(config);
    const nowTs = String(Date.now());
    const validSig = signIntegrationRequest({
      secret,
      timestamp: nowTs,
      method: 'POST',
      path: '/api/v1/integration/auth/verify-token',
      body: { token: 'abc' },
    });
    assert.equal(
      guard.canActivate(
        makeHttpContext(
          {
            method: 'POST',
            originalUrl: '/api/v1/integration/auth/verify-token',
            body: { token: 'abc' },
            headers: {
              [INTEGRATION_HEADERS.SERVICE]: 'gmark-iot',
              [INTEGRATION_HEADERS.TIMESTAMP]: nowTs,
              [INTEGRATION_HEADERS.SIGNATURE]: validSig,
            },
          },
          () => undefined,
          class {},
        ),
      ),
      true,
    );

    const staleTs = String(Date.now() - 10 * 60 * 1000);
    assert.throws(
      () =>
        guard.canActivate(
          makeHttpContext(
            {
              method: 'POST',
              originalUrl: '/api/v1/integration/auth/verify-token',
              body: { token: 'abc' },
              headers: {
                [INTEGRATION_HEADERS.SERVICE]: 'gmark-iot',
                [INTEGRATION_HEADERS.TIMESTAMP]: staleTs,
                [INTEGRATION_HEADERS.SIGNATURE]: signIntegrationRequest({
                  secret,
                  timestamp: staleTs,
                  method: 'POST',
                  path: '/api/v1/integration/auth/verify-token',
                  body: { token: 'abc' },
                }),
              },
            },
            () => undefined,
            class {},
          ),
        ),
      UnauthorizedException,
    );

    // 3. Timeout throws ServiceUnavailableException after retries on GET
    await assert.rejects(
      () =>
        client.request({
          method: 'GET',
          path: '/integration/internal/slow',
          timeoutMs: 100,
        }),
      ServiceUnavailableException,
    );

    // 4. Non-idempotent POST does not retry on 5xx and propagates BadGatewayException
    const attemptsBeforePost = attempts;
    await assert.rejects(
      () =>
        client.request({
          method: 'POST',
          path: '/integration/internal/fail-post',
          body: { test: true },
        }),
      BadGatewayException,
    );
    assert.equal(attempts, attemptsBeforePost + 1);
  } finally {
    server.close();
  }
});

test('Existing ERP controller routes stay compatible and reviewed Prisma migrations are non-destructive', () => {
  assert.equal(Reflect.getMetadata('path', AuthController), 'auth');
  assert.equal(Reflect.getMetadata('path', AccessControlController), 'access-control');
  assert.equal(Reflect.getMetadata('path', IntegrationController), 'integration');

  const phase2Sql = fs.readFileSync(
    path.join(
      __dirname,
      '../src/prisma/migrations/20261126140000_add_cmms_integration/migration.sql',
    ),
    'utf8',
  );
  assert.match(phase2Sql, /CREATE TABLE "integration_links"/);
  assert.match(phase2Sql, /CREATE TABLE "integration_outbox"/);
  assert.match(phase2Sql, /ALTER TABLE "User" ADD COLUMN\s+"canonical_identity_id"/);
  assert.equal(/\bDROP\b/i.test(phase2Sql), false);
});

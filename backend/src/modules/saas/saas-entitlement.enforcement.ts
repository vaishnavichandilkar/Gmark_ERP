import {
  CallHandler,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { SaasProductCode } from '@prisma/client';
import type { Observable } from 'rxjs';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { REQUIRE_PERMISSION_KEY } from '../../common/decorators/require-permission.decorator';
import { evaluateSubscriptionAccess } from './saas-constants';

export interface ResolvedTenantEntitlements {
  saasManaged: boolean;
  organizationId: string | null;
  subscriptionStatus: string | null;
  erpEnabled: boolean;
  cmmsEnabled: boolean;
  iotEnabled: boolean;
  effectiveModules: string[];
  reason: string;
}

@Injectable()
export class SaasEntitlementEnforcementService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveEntitlementsForErpUser(user: {
    userId?: number;
    effectiveAdminId?: number | null;
    actualUserId?: number;
  }): Promise<ResolvedTenantEntitlements> {
    const candidateTenantId = user?.effectiveAdminId ?? user?.userId ?? null;
    const actualUserId = user?.actualUserId ?? candidateTenantId;

    let binding = candidateTenantId
      ? await this.prisma.saasOrganizationServiceBinding.findFirst({
          where: {
            service: 'ERP_SERVICE',
            externalTenantId: Number(candidateTenantId),
          },
          select: { organizationId: true },
        })
      : null;

    if (!binding && actualUserId) {
      const account = await this.prisma.saasAccount.findFirst({
        where: { erpUserId: Number(actualUserId) },
        include: {
          memberships: {
            where: { status: 'ACTIVE' },
            orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
            take: 1,
          },
        },
      });
      if (account?.memberships[0]?.organizationId) {
        binding = { organizationId: account.memberships[0].organizationId };
      }
    }

    if (!binding) {
      return {
        saasManaged: false,
        organizationId: null,
        subscriptionStatus: null,
        erpEnabled: true,
        cmmsEnabled: true,
        iotEnabled: true,
        effectiveModules: [],
        reason: 'Legacy standalone ERP tenant.',
      };
    }

    const [subscription, entitlements] = await Promise.all([
      this.prisma.saasOrganizationSubscription.findFirst({
        where: { organizationId: binding.organizationId },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.saasOrganizationEntitlement.findMany({
        where: { organizationId: binding.organizationId },
      }),
    ]);

    const access = subscription
      ? evaluateSubscriptionAccess(subscription)
      : {
          accessAllowed: false,
          effectiveAccessStatus: 'EXPIRED',
          reason: 'No active SaaS subscription found.',
        };

    const entMap = new Map(entitlements.map((e) => [e.productCode, e]));
    const erpEnabled = Boolean(access.accessAllowed && entMap.get('ERP')?.isEnabled);
    const cmmsEnabled = Boolean(access.accessAllowed && entMap.get('CMMS')?.isEnabled);
    const iotEnabled = Boolean(access.accessAllowed && entMap.get('IOT_SCADA')?.isEnabled);

    const effectiveModules = Array.from(
      new Set([
        ...(erpEnabled ? entMap.get('ERP')?.effectiveModules || [] : []),
        ...(cmmsEnabled ? entMap.get('CMMS')?.effectiveModules || [] : []),
        ...(iotEnabled ? entMap.get('IOT_SCADA')?.effectiveModules || [] : []),
      ]),
    );

    return {
      saasManaged: true,
      organizationId: binding.organizationId,
      subscriptionStatus: access.effectiveAccessStatus,
      erpEnabled,
      cmmsEnabled,
      iotEnabled,
      effectiveModules,
      reason: access.reason,
    };
  }

  resolveRequiredProductFromModule(moduleKey?: string): SaasProductCode | null {
    if (!moduleKey) return null;
    const upper = moduleKey.toUpperCase();
    if (upper.startsWith('SCADA_')) return 'IOT_SCADA';
    if (upper === 'WORK_ORDERS' || upper.startsWith('WORK_ORDERS_')) return 'CMMS';
    if (
      upper.startsWith('PURCHASE') ||
      upper.startsWith('SALES') ||
      upper.startsWith('FINANCE') ||
      upper.startsWith('REPORT') ||
      upper.startsWith('MASTER') ||
      upper === 'MASTERS' ||
      upper === 'INVENTORY' ||
      upper.startsWith('SETTINGS') ||
      upper === 'DASHBOARD'
    ) {
      return 'ERP';
    }
    return null;
  }

  resolveRequiredProductFromPath(urlPath: string): SaasProductCode | 'ERP_OR_CMMS' | null {
    const clean = (urlPath || '').split('?')[0].toLowerCase();

    // Control plane, auth, profile & discovery endpoints stay outside product gating
    if (
      clean.startsWith('/api/v1/saas') ||
      clean.startsWith('/api/v1/auth') ||
      clean.startsWith('/api/v1/profile') ||
      clean.startsWith('/api/v1/languages') ||
      clean.startsWith('/api/v1/pincode') ||
      clean.startsWith('/api/v1/onboarding') ||
      clean.startsWith('/api/v1/seller-onboarding') ||
      clean.startsWith('/api/v1/superadmin') ||
      clean.startsWith('/api/v1/integration/context') ||
      clean.startsWith('/api/v1/integration/permissions') ||
      clean.startsWith('/api/v1/integration/auth') ||
      clean.startsWith('/api/v1/integration/internal') ||
      clean.startsWith('/api/v1/access-control/me') ||
      clean === '/api/v1' ||
      clean === '/api/v1/health'
    ) {
      return null;
    }

    if (clean.includes('/integration/cmms/devices') || clean.includes('/integration/cmms/alerts')) {
      return 'IOT_SCADA';
    }
    if (clean.includes('/integration/cmms/')) {
      return 'CMMS';
    }
    if (clean.startsWith('/api/v1/integration/')) {
      return 'ERP_OR_CMMS';
    }

    if (
      clean.startsWith('/api/v1/purchase') ||
      clean.startsWith('/api/v1/sales') ||
      clean.startsWith('/api/v1/finance') ||
      clean.startsWith('/api/v1/ledger') ||
      clean.startsWith('/api/v1/master') ||
      clean.startsWith('/api/v1/reports') ||
      clean.startsWith('/api/v1/cost-centres') ||
      clean.startsWith('/api/v1/departments') ||
      clean.startsWith('/api/v1/shifts') ||
      clean.startsWith('/api/v1/employees') ||
      clean.startsWith('/api/v1/user-management') ||
      clean.startsWith('/api/v1/access-control') ||
      clean.startsWith('/api/v1/business')
    ) {
      return 'ERP';
    }

    return null;
  }

  async assertUserEntitledForModuleOrPath(params: {
    user: any;
    moduleKey?: string;
    urlPath?: string;
  }) {
    if (!params.user) return;
    const roleUpper = String(params.user.role || '').toUpperCase();
    // Global platform SUPERADMIN without tenant ID retains platform visibility
    if (roleUpper === 'SUPERADMIN' && !params.user.effectiveAdminId) {
      return;
    }

    const resolved = await this.resolveEntitlementsForErpUser(params.user);
    if (!resolved.saasManaged) {
      return;
    }

    const requiredFromModule = this.resolveRequiredProductFromModule(params.moduleKey);
    const required =
      requiredFromModule ||
      (params.urlPath ? this.resolveRequiredProductFromPath(params.urlPath) : null);

    if (!required) {
      return;
    }

    if (required === 'ERP_OR_CMMS') {
      if (resolved.erpEnabled || resolved.cmmsEnabled) return;
      throw new ForbiddenException({
        code: 'SAAS_PRODUCT_NOT_ENTITLED',
        requiredProduct: 'ERP or CMMS',
        organizationId: resolved.organizationId,
        subscriptionStatus: resolved.subscriptionStatus,
        message: 'Access denied: neither ERP nor CMMS is currently active for your organization.',
      });
    }

    const allowed =
      (required === 'ERP' && resolved.erpEnabled) ||
      (required === 'CMMS' && resolved.cmmsEnabled) ||
      (required === 'IOT_SCADA' && resolved.iotEnabled);

    if (!allowed) {
      throw new ForbiddenException({
        code: 'SAAS_PRODUCT_NOT_ENTITLED',
        requiredProduct: required,
        organizationId: resolved.organizationId,
        subscriptionStatus: resolved.subscriptionStatus,
        message: `Access denied: product ${required} is not active on your organization subscription (${resolved.subscriptionStatus || 'NOT_SUBSCRIBED'}).`,
      });
    }
  }
}

@Injectable()
export class SaasErpEntitlementInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly enforcement: SaasEntitlementEnforcementService,
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<any>> {
    const req = context.switchToHttp().getRequest();
    if (!req?.user) {
      return next.handle();
    }

    const meta = this.reflector.getAllAndOverride<any>(REQUIRE_PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const moduleKey = typeof meta === 'string' ? meta : meta?.moduleKey;

    await this.enforcement.assertUserEntitledForModuleOrPath({
      user: req.user,
      moduleKey,
      urlPath: req.originalUrl || req.url,
    });

    return next.handle();
  }
}

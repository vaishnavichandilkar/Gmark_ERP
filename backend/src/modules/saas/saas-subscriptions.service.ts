import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  forwardRef,
} from '@nestjs/common';
import * as crypto from 'node:crypto';
import type {
  Prisma,
  SaasProductCode,
  SaasServiceTarget,
  SaasSubscriptionStatus,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { SaasAuditService } from './saas-audit.service';
import { SaasCatalogDbService } from './saas-catalog-db.service';
import { computeAuthoritativeQuote, SAAS_CATALOG_CONFIG } from './saas-catalog.config';
import {
  assertValidSubscriptionTransition,
  evaluateSubscriptionAccess,
  resolveEffectiveModulesForProduct,
} from './saas-constants';
import {
  CancelSubscriptionDto,
  RequestPlanChangeDto,
  SaasUpgradeProductsDto,
  StartTrialDto,
} from './dto/saas-phase3.dto';
import { DowngradeProductsDto } from './dto/saas-phase5-admin.dto';
import { SaasProvisioningService } from './saas-provisioning.service';

const SERVICE_TARGET_BY_PRODUCT: Record<SaasProductCode, SaasServiceTarget> = {
  ERP: 'ERP_SERVICE',
  CMMS: 'CMMS_SERVICE',
  IOT_SCADA: 'IOT_SERVICE',
};

@Injectable()
export class SaasSubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: SaasAuditService,
    private readonly catalogDbService: SaasCatalogDbService,
    @Optional()
    @Inject(forwardRef(() => SaasProvisioningService))
    private readonly provisioningService?: SaasProvisioningService,
  ) {}

  /**
   * Synchronizes per-product entitlements (`ERP`, `CMMS`, `IOT_SCADA`) cleanly so
   * unsubscribed products remain `isEnabled: false` while subscribed products reflect
   * exact active subscription state, modules, and quotas.
   */
  async syncEntitlementsForSubscription(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      subscriptionId: string;
      status: SaasSubscriptionStatus;
      activeProducts: SaasProductCode[];
      addonCodes: string[];
      maxSeats: number;
      maxDevices: number;
      maxFacilities: number;
      isEntitled: boolean;
    },
  ) {
    const allProducts: SaasProductCode[] = ['ERP', 'CMMS', 'IOT_SCADA'];
    for (const productCode of allProducts) {
      const subscribed = params.activeProducts.includes(productCode);
      const isEnabled = subscribed && params.isEntitled;
      const effectiveModules = isEnabled
        ? resolveEffectiveModulesForProduct(productCode, params.addonCodes)
        : [];
      const productDevices = productCode === 'IOT_SCADA' && isEnabled ? params.maxDevices : 0;

      await tx.saasOrganizationEntitlement.upsert({
        where: {
          organizationId_productCode: {
            organizationId: params.organizationId,
            productCode,
          },
        },
        update: {
          subscriptionId: subscribed ? params.subscriptionId : null,
          status: subscribed ? params.status : 'EXPIRED',
          isEnabled,
          effectiveModules,
          maxSeats: isEnabled ? params.maxSeats : 0,
          maxDevices: productDevices,
          maxFacilities: isEnabled ? params.maxFacilities : 0,
          limitsJson: {
            seats: isEnabled ? params.maxSeats : 0,
            devices: productDevices,
            facilities: isEnabled ? params.maxFacilities : 0,
          } as Prisma.InputJsonValue,
          version: { increment: 1 },
        },
        create: {
          organizationId: params.organizationId,
          productCode,
          subscriptionId: subscribed ? params.subscriptionId : null,
          status: subscribed ? params.status : 'EXPIRED',
          isEnabled,
          effectiveModules,
          maxSeats: isEnabled ? params.maxSeats : 0,
          maxDevices: productDevices,
          maxFacilities: isEnabled ? params.maxFacilities : 0,
          limitsJson: {
            seats: isEnabled ? params.maxSeats : 0,
            devices: productDevices,
            facilities: isEnabled ? params.maxFacilities : 0,
          } as Prisma.InputJsonValue,
        },
      });
    }
  }

  async enqueueProvisioningJobs(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      subscriptionId: string;
      products: SaasProductCode[];
      jobType: string;
      versionTag: string;
    },
  ) {
    for (const productCode of params.products) {
      const targetService = SERVICE_TARGET_BY_PRODUCT[productCode];
      const idempotencyKey = `prov:${params.organizationId}:${params.subscriptionId}:${targetService}:${params.jobType}:${params.versionTag}`;

      await tx.saasProvisioningJob.upsert({
        where: { idempotencyKey },
        update: {},
        create: {
          organizationId: params.organizationId,
          subscriptionId: params.subscriptionId,
          targetService,
          jobType: params.jobType,
          idempotencyKey,
          status: 'QUEUED',
          payload: {
            organizationId: params.organizationId,
            productCode,
            subscriptionId: params.subscriptionId,
          } as Prisma.InputJsonValue,
        },
      });
    }
  }

  async startTrial(
    orgId: string,
    actorAccountId: string,
    dto: StartTrialDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const trialConfig = await this.catalogDbService.getTrialConfig();
    if (!trialConfig.enabled) {
      throw new BadRequestException('Trial subscriptions are currently disabled.');
    }

    for (const p of dto.products) {
      if (!trialConfig.allowedProducts.includes(p)) {
        throw new BadRequestException(`Product ${p} is not eligible for self-serve trials.`);
      }
    }

    const existingSub = await this.prisma.saasOrganizationSubscription.findFirst({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'desc' },
    });
    if (existingSub) {
      throw new ConflictException(
        'Organization already has a subscription or prior trial record. Use plan-change/checkout instead.',
      );
    }

    const quote = computeAuthoritativeQuote({
      products: dto.products,
      planTier: 'FREE_TRIAL',
      billingCycle: 'MONTHLY',
      currency: dto.currency || 'INR',
    });

    const now = new Date();
    const trialEndsAt = new Date(
      now.getTime() + trialConfig.durationDays * 24 * 60 * 60 * 1000,
    );

    const created = await this.prisma.$transaction(async (tx) => {
      const sub = await tx.saasOrganizationSubscription.create({
        data: {
          organizationId: orgId,
          planTier: 'FREE_TRIAL',
          status: 'TRIAL',
          billingCycle: 'MONTHLY',
          currency: quote.currency.code,
          combinationCode: quote.combination.code,
          bundleDiscountPct: 0,
          subtotalPaise: 0,
          discountPaise: 0,
          taxPaise: 0,
          totalPaise: 0,
          trialStartsAt: now,
          trialEndsAt,
          currentPeriodStart: now,
          currentPeriodEnd: trialEndsAt,
        },
      });

      for (const productCode of quote.combination.products) {
        await tx.saasSubscriptionItem.create({
          data: {
            subscriptionId: sub.id,
            organizationId: orgId,
            itemType: 'PRODUCT',
            productCode,
            addonCode: '',
            quantity: 1,
            unitPricePaise: 0,
            amountPaise: 0,
            status: 'TRIAL',
            activatedAt: now,
            expiresAt: trialEndsAt,
          },
        });
      }

      const maxDevices = quote.combination.products.includes('IOT_SCADA')
        ? trialConfig.maxDevices
        : 0;

      await this.syncEntitlementsForSubscription(tx, {
        organizationId: orgId,
        subscriptionId: sub.id,
        status: 'TRIAL',
        activeProducts: quote.combination.products,
        addonCodes: [],
        maxSeats: trialConfig.maxSeats,
        maxDevices,
        maxFacilities: trialConfig.maxFacilities,
        isEntitled: true,
      });

      await tx.saasSubscriptionHistory.create({
        data: {
          organizationId: orgId,
          subscriptionId: sub.id,
          fromStatus: null,
          toStatus: 'TRIAL',
          eventType: 'TRIAL_STARTED',
          actorAccountId,
          nextSnapshot: {
            products: quote.combination.products,
            trialEndsAt: trialEndsAt.toISOString(),
          } as Prisma.InputJsonValue,
          reason: `Started ${trialConfig.durationDays}-day guided trial.`,
        },
      });

      await this.enqueueProvisioningJobs(tx, {
        organizationId: orgId,
        subscriptionId: sub.id,
        products: quote.combination.products,
        jobType: 'PROVISION_TRIAL_WORKSPACE',
        versionTag: String(now.getTime()),
      });

      await this.auditService.log(
        {
          actorAccountId,
          organizationId: orgId,
          action: 'SAAS_TRIAL_STARTED',
          resourceType: 'SAAS_SUBSCRIPTION',
          resourceId: sub.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { products: quote.combination.products },
        },
        tx,
      );

      return sub;
    });

    const provisioningResult = this.provisioningService
      ? await this.provisioningService
          .runOrganizationProvisioning(orgId, { actorAccountId })
          .catch(() => null)
      : null;

    return {
      subscription: created,
      products: quote.combination.products,
      accessEvaluation: evaluateSubscriptionAccess(created),
      provisioningResult,
    };
  }

  async getCurrentSubscription(orgId: string) {
    const subscription = await this.prisma.saasOrganizationSubscription.findFirst({
      where: { organizationId: orgId },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });

    const entitlements = await this.prisma.saasOrganizationEntitlement.findMany({
      where: { organizationId: orgId },
      orderBy: { productCode: 'asc' },
    });

    const accessEvaluation = subscription
      ? evaluateSubscriptionAccess(subscription)
      : {
          accessAllowed: false,
          readOnlyWarning: false,
          billingActionRequired: true,
          effectiveAccessStatus: 'EXPIRED',
          reason: 'Organization has no active or trial subscription.',
        };

    return {
      organizationId: orgId,
      subscription,
      entitlements,
      accessEvaluation,
    };
  }

  async getEntitlements(orgId: string) {
    const { subscription, entitlements, accessEvaluation } =
      await this.getCurrentSubscription(orgId);

    const byProduct: Record<SaasProductCode, any> = {
      ERP: { subscribed: false, isEnabled: false, status: 'NOT_SUBSCRIBED', modules: [] },
      CMMS: { subscribed: false, isEnabled: false, status: 'NOT_SUBSCRIBED', modules: [] },
      IOT_SCADA: { subscribed: false, isEnabled: false, status: 'NOT_SUBSCRIBED', modules: [] },
    };

    for (const ent of entitlements) {
      const enabled = ent.isEnabled && accessEvaluation.accessAllowed;
      byProduct[ent.productCode] = {
        subscribed: Boolean(ent.subscriptionId),
        isEnabled: enabled,
        status: enabled ? ent.status : ent.subscriptionId ? accessEvaluation.effectiveAccessStatus : 'NOT_SUBSCRIBED',
        modules: enabled ? ent.effectiveModules : [],
        limits: {
          seats: ent.maxSeats,
          devices: ent.maxDevices,
          facilities: ent.maxFacilities,
        },
        version: ent.version,
      };
    }

    return {
      organizationId: orgId,
      subscriptionId: subscription?.id || null,
      subscriptionStatus: subscription?.status || null,
      combinationCode: subscription?.combinationCode || null,
      accessEvaluation,
      products: byProduct,
    };
  }

  /**
   * Computes a validated plan/product combination upgrade or downgrade preview & records
   * the change request cleanly. Paid upgrades never activate until verified billing settles!
   */
  async requestPlanChange(
    orgId: string,
    actorAccountId: string,
    dto: RequestPlanChangeDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const current = await this.prisma.saasOrganizationSubscription.findFirst({
      where: { organizationId: orgId },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });

    const quote = computeAuthoritativeQuote({
      products: dto.products,
      planTier: dto.planTier || 'STANDARD',
      billingCycle:
        dto.billingCycle === 'CUSTOM' ? 'ANNUAL' : dto.billingCycle || 'MONTHLY',
      addonCodes: dto.addonCodes || [],
      extraSeats: dto.extraSeats || 0,
      extraDevices: dto.extraDevices || 0,
      currency: dto.currency || 'INR',
    });

    if (quote.isCustomQuote) {
      await this.auditService.log({
        actorAccountId,
        organizationId: orgId,
        action: 'SAAS_ENTERPRISE_PLAN_REQUESTED',
        resourceType: 'SAAS_ORGANIZATION',
        resourceId: orgId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { products: quote.combination.products, reason: dto.reason },
      });

      return {
        status: 'CUSTOM_ENTERPRISE_REVIEW_REQUIRED',
        quote,
        entitlementsModified: false,
        message:
          'Enterprise plan changes require custom sales scoping and contract issuance.',
      };
    }

    // Paid upgrade or change ALWAYS awaits checkout & verified payment webhook!
    const currentProducts = current
      ? current.items
          .filter((i) => i.itemType === 'PRODUCT')
          .map((i) => i.productCode)
      : [];

    if (current && current.status === 'TRIAL' && quote.planTier === 'FREE_TRIAL') {
      // Allow switching products strictly within an active trial without granting paid status
      const trialConfig = await this.catalogDbService.getTrialConfig();
      const updated = await this.prisma.$transaction(async (tx) => {
        const sub = await tx.saasOrganizationSubscription.update({
          where: { id: current.id },
          data: { combinationCode: quote.combination.code },
        });
        await tx.saasSubscriptionItem.deleteMany({
          where: { subscriptionId: sub.id },
        });
        for (const p of quote.combination.products) {
          await tx.saasSubscriptionItem.create({
            data: {
              subscriptionId: sub.id,
              organizationId: orgId,
              itemType: 'PRODUCT',
              productCode: p,
              addonCode: '',
              quantity: 1,
              unitPricePaise: 0,
              amountPaise: 0,
              status: 'TRIAL',
              activatedAt: sub.trialStartsAt,
              expiresAt: sub.trialEndsAt,
            },
          });
        }
        await this.syncEntitlementsForSubscription(tx, {
          organizationId: orgId,
          subscriptionId: sub.id,
          status: 'TRIAL',
          activeProducts: quote.combination.products,
          addonCodes: [],
          maxSeats: trialConfig.maxSeats,
          maxDevices: quote.combination.products.includes('IOT_SCADA')
            ? trialConfig.maxDevices
            : 0,
          maxFacilities: trialConfig.maxFacilities,
          isEntitled: true,
        });
        await tx.saasSubscriptionHistory.create({
          data: {
            organizationId: orgId,
            subscriptionId: sub.id,
            fromStatus: 'TRIAL',
            toStatus: 'TRIAL',
            eventType: 'TRIAL_PRODUCTS_CHANGED',
            actorAccountId,
            previousSnapshot: { products: currentProducts } as Prisma.InputJsonValue,
            nextSnapshot: { products: quote.combination.products } as Prisma.InputJsonValue,
            reason: dto.reason || 'Updated products during active trial.',
          },
        });
        return sub;
      });

      return {
        status: 'TRIAL_COMBINATION_UPDATED',
        subscription: updated,
        quote,
        entitlementsModified: true,
      };
    }

    // Paid plan change: record change quote without elevating paid entitlements preemptively!
    await this.auditService.log({
      actorAccountId,
      organizationId: orgId,
      action: 'SAAS_PLAN_CHANGE_QUOTED',
      resourceType: 'SAAS_ORGANIZATION',
      resourceId: orgId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: {
        fromProducts: currentProducts,
        toProducts: quote.combination.products,
        targetTier: quote.planTier,
        totalDisplayAmount: quote.total,
      },
    });

    return {
      status: 'CHECKOUT_REQUIRED_BEFORE_ENTITLEMENT_UPDATE',
      currentSubscriptionId: current?.id || null,
      currentProducts,
      targetQuote: quote,
      entitlementsModified: false,
      nextAction:
        'Submit POST /api/v1/saas/orgs/:orgId/checkout with your target selection to initiate billing; entitlements activate only after verified payment webhook settlement.',
    };
  }

  async cancelSubscription(
    orgId: string,
    actorAccountId: string,
    dto: CancelSubscriptionDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const subscription = await this.prisma.saasOrganizationSubscription.findFirst({
      where: {
        organizationId: orgId,
        status: { in: ['PENDING', 'TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED'] },
      },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!subscription) {
      throw new NotFoundException('No cancellable subscription found for this organization.');
    }

    assertValidSubscriptionTransition(subscription.status, 'CANCELLED');
    const cancelAtPeriodEnd =
      dto.cancelAtPeriodEnd !== undefined
        ? dto.cancelAtPeriodEnd
        : subscription.status === 'ACTIVE';

    const now = new Date();
    const stillHasPeriod =
      cancelAtPeriodEnd &&
      Boolean(subscription.currentPeriodEnd && subscription.currentPeriodEnd.getTime() > now.getTime());

    const activeProducts = subscription.items
      .filter((i) => i.itemType === 'PRODUCT')
      .map((i) => i.productCode);

    const updated = await this.prisma.$transaction(async (tx) => {
      const sub = await tx.saasOrganizationSubscription.update({
        where: { id: subscription.id },
        data: {
          status: 'CANCELLED',
          cancelAtPeriodEnd,
          cancelledAt: now,
        },
      });

      await tx.saasSubscriptionItem.updateMany({
        where: { subscriptionId: sub.id },
        data: { status: 'CANCELLED' },
      });

      if (!stillHasPeriod) {
        await this.syncEntitlementsForSubscription(tx, {
          organizationId: orgId,
          subscriptionId: sub.id,
          status: 'CANCELLED',
          activeProducts,
          addonCodes: [],
          maxSeats: 0,
          maxDevices: 0,
          maxFacilities: 0,
          isEntitled: false,
        });
      }

      await tx.saasSubscriptionHistory.create({
        data: {
          organizationId: orgId,
          subscriptionId: sub.id,
          fromStatus: subscription.status,
          toStatus: 'CANCELLED',
          eventType: cancelAtPeriodEnd
            ? 'CANCELLED_AT_PERIOD_END'
            : 'CANCELLED_IMMEDIATELY',
          actorAccountId,
          previousSnapshot: {
            status: subscription.status,
            cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
          } as Prisma.InputJsonValue,
          nextSnapshot: {
            status: 'CANCELLED',
            cancelAtPeriodEnd,
          } as Prisma.InputJsonValue,
          reason: dto.reason || 'Cancelled by authorized organization administrator.',
        },
      });

      await this.auditService.log(
        {
          actorAccountId,
          organizationId: orgId,
          action: 'SAAS_SUBSCRIPTION_CANCELLED',
          resourceType: 'SAAS_SUBSCRIPTION',
          resourceId: sub.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { cancelAtPeriodEnd, stillHasPeriod },
        },
        tx,
      );

      return sub;
    });

    if (!stillHasPeriod && this.provisioningService) {
      await this.provisioningService
        .pushEntitlementsToCmms(orgId, actorAccountId)
        .catch(() => undefined);
    }

    return {
      subscription: updated,
      accessEvaluation: evaluateSubscriptionAccess(updated),
      dataRetained: true,
    };
  }

  /**
   * Removes selected products from an organization subscription (for TRIAL, ACTIVE, or PAST_DUE
   * workspaces) while explicitly preserving all existing ERP/CMMS/IoT business data.
   */
  async downgradeProducts(
    orgId: string,
    actorAccountId: string,
    dto: DowngradeProductsDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const subscription = await this.prisma.saasOrganizationSubscription.findFirst({
      where: {
        organizationId: orgId,
        status: { in: ['TRIAL', 'ACTIVE', 'PAST_DUE'] },
      },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!subscription) {
      throw new NotFoundException('No active or trial subscription found to downgrade.');
    }

    const entitlements = await this.prisma.saasOrganizationEntitlement.findMany({
      where: { organizationId: orgId },
    });

    const currentProducts = Array.from(
      new Set([
        ...subscription.items
          .filter((i) => i.itemType === 'PRODUCT')
          .map((i) => i.productCode),
        ...entitlements.filter((e) => e.isEnabled).map((e) => e.productCode),
      ]),
    ) as SaasProductCode[];

    const removable = dto.removeProducts.filter((p) => currentProducts.includes(p));
    if (removable.length === 0) {
      throw new BadRequestException('Selected products are not currently active on this organization.');
    }

    const remainingProducts = currentProducts.filter((p) => !removable.includes(p));
    if (remainingProducts.length === 0) {
      throw new BadRequestException(
        'Cannot remove all products via downgrade; cancel the subscription instead (business data remains preserved).',
      );
    }

    const addonCodes = subscription.items
      .filter((i) => i.itemType === 'ADDON' && i.addonCode)
      .map((i) => i.addonCode);
    const maxSeats = Math.max(...entitlements.map((e) => e.maxSeats || 0), 5);
    const maxDevices = remainingProducts.includes('IOT_SCADA')
      ? Math.max(entitlements.find((e) => e.productCode === 'IOT_SCADA')?.maxDevices || 5, 1)
      : 0;
    const maxFacilities = Math.max(...entitlements.map((e) => e.maxFacilities || 0), 1);

    const quote = computeAuthoritativeQuote({
      products: remainingProducts,
      planTier: subscription.planTier === 'FREE_TRIAL' ? 'FREE_TRIAL' : 'STANDARD',
      billingCycle:
        subscription.billingCycle === 'CUSTOM' ? 'ANNUAL' : subscription.billingCycle,
      addonCodes,
      currency: subscription.currency === 'USD' ? 'USD' : 'INR',
    });

    const updated = await this.prisma.$transaction(async (tx) => {
      const sub = await tx.saasOrganizationSubscription.update({
        where: { id: subscription.id },
        data: {
          combinationCode: quote.combination.code,
          bundleDiscountPct: quote.bundleDiscountPct,
        },
      });

      await tx.saasSubscriptionItem.deleteMany({
        where: { subscriptionId: sub.id, itemType: 'PRODUCT' },
      });

      for (const productCode of remainingProducts) {
        await tx.saasSubscriptionItem.create({
          data: {
            subscriptionId: sub.id,
            organizationId: orgId,
            itemType: 'PRODUCT',
            productCode,
            addonCode: '',
            quantity: 1,
            unitPricePaise: 0,
            amountPaise: 0,
            status: sub.status,
            activatedAt: sub.currentPeriodStart || sub.trialStartsAt || new Date(),
            expiresAt: sub.currentPeriodEnd || sub.trialEndsAt || null,
          },
        });
      }

      await this.syncEntitlementsForSubscription(tx, {
        organizationId: orgId,
        subscriptionId: sub.id,
        status: sub.status,
        activeProducts: remainingProducts,
        addonCodes,
        maxSeats,
        maxDevices,
        maxFacilities,
        isEntitled: true,
      });

      await tx.saasSubscriptionHistory.create({
        data: {
          organizationId: orgId,
          subscriptionId: sub.id,
          fromStatus: subscription.status,
          toStatus: sub.status,
          eventType: 'PRODUCTS_DOWNGRADED',
          actorAccountId,
          previousSnapshot: { products: currentProducts } as Prisma.InputJsonValue,
          nextSnapshot: { products: remainingProducts } as Prisma.InputJsonValue,
          reason:
            dto.reason || `Removed products: ${removable.join(', ')} (customer data retained).`,
        },
      });

      await this.auditService.log(
        {
          actorAccountId,
          organizationId: orgId,
          action: 'SAAS_PRODUCTS_DOWNGRADED',
          resourceType: 'SAAS_SUBSCRIPTION',
          resourceId: sub.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: {
            removedProducts: removable,
            remainingProducts,
            dataRetained: true,
          },
        },
        tx,
      );

      return sub;
    });

    if (this.provisioningService) {
      await this.provisioningService
        .pushEntitlementsToCmms(orgId, actorAccountId)
        .catch(() => undefined);
    }

    return {
      status: 'PRODUCTS_DOWNGRADED',
      previousProducts: currentProducts,
      removedProducts: removable,
      remainingProducts,
      dataRetained: true,
      subscription: updated,
      accessEvaluation: evaluateSubscriptionAccess(updated),
    };
  }

  async getSubscriptionHistory(orgId: string) {
    const history = await this.prisma.saasSubscriptionHistory.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'desc' },
    });
    return { history };
  }

  /**
   * Guided Add-Product Upgrade Flow (e.g., CMMS-only -> Add ERP).
   * - Calculates combined suite quote & incremental price delta over current plan.
   * - If the org is on an eligible Trial and `confirmTrialUpgrade` is set, merges the new
   *   product cleanly onto the trial subscription, triggers provisioning & cross-service
   *   linking, and preserves all existing tenant users/data!
   * - Otherwise requires verified billing checkout settlement before activating paid access.
   */
  async upgradeProducts(
    orgId: string,
    actorAccountId: string,
    dto: SaasUpgradeProductsDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const current = await this.prisma.saasOrganizationSubscription.findFirst({
      where: { organizationId: orgId },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });

    const currentProducts = current
      ? current.items
          .filter((i) => i.itemType === 'PRODUCT')
          .map((i) => i.productCode as SaasProductCode)
      : [];

    const combinedSet = new Set<SaasProductCode>([
      ...currentProducts,
      ...dto.addProducts,
    ]);
    const targetProducts = Array.from(combinedSet);

    const effectiveTier =
      dto.planTier ||
      (current?.status === 'TRIAL' && dto.confirmTrialUpgrade ? 'FREE_TRIAL' : 'STANDARD');
    const currency = (dto.currency || (current?.currency as 'INR' | 'USD') || 'INR');
    const billingCycle =
      dto.billingCycle === 'CUSTOM'
        ? 'ANNUAL'
        : dto.billingCycle || (current?.billingCycle === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY');

    const quote = computeAuthoritativeQuote({
      products: targetProducts,
      planTier: effectiveTier,
      billingCycle,
      currency,
    });

    const currentAmountDisplay = current ? Number(current.totalPaise || 0) / 100 : 0;
    const incrementalDelta = Math.max(0, Number((quote.total - currentAmountDisplay).toFixed(2)));

    if (
      current &&
      current.status === 'TRIAL' &&
      effectiveTier === 'FREE_TRIAL' &&
      dto.confirmTrialUpgrade
    ) {
      const trialConfig = await this.catalogDbService.getTrialConfig();
      for (const p of targetProducts) {
        if (!trialConfig.allowedProducts.includes(p)) {
          throw new BadRequestException(`Product ${p} is not enabled for trial upgrades.`);
        }
      }

      const now = new Date();
      const updated = await this.prisma.$transaction(async (tx) => {
        const sub = await tx.saasOrganizationSubscription.update({
          where: { id: current.id },
          data: {
            combinationCode: quote.combination.code,
          },
        });

        await tx.saasSubscriptionItem.deleteMany({
          where: { subscriptionId: sub.id },
        });

        for (const p of quote.combination.products) {
          await tx.saasSubscriptionItem.create({
            data: {
              subscriptionId: sub.id,
              organizationId: orgId,
              itemType: 'PRODUCT',
              productCode: p,
              addonCode: '',
              quantity: 1,
              unitPricePaise: 0,
              amountPaise: 0,
              status: 'TRIAL',
              activatedAt: sub.trialStartsAt || now,
              expiresAt: sub.trialEndsAt,
            },
          });
        }

        await this.syncEntitlementsForSubscription(tx, {
          organizationId: orgId,
          subscriptionId: sub.id,
          status: 'TRIAL',
          activeProducts: quote.combination.products,
          addonCodes: [],
          maxSeats: trialConfig.maxSeats,
          maxDevices: quote.combination.products.includes('IOT_SCADA')
            ? trialConfig.maxDevices
            : 0,
          maxFacilities: trialConfig.maxFacilities,
          isEntitled: true,
        });

        await this.enqueueProvisioningJobs(tx, {
          organizationId: orgId,
          subscriptionId: sub.id,
          products: quote.combination.products,
          jobType: 'UPGRADE_TRIAL_WORKSPACE',
          versionTag: String(now.getTime()),
        });

        await tx.saasSubscriptionHistory.create({
          data: {
            organizationId: orgId,
            subscriptionId: sub.id,
            fromStatus: 'TRIAL',
            toStatus: 'TRIAL',
            eventType: 'TRIAL_PRODUCTS_UPGRADED',
            actorAccountId,
            previousSnapshot: { products: currentProducts } as Prisma.InputJsonValue,
            nextSnapshot: { products: quote.combination.products } as Prisma.InputJsonValue,
            reason: `Upgraded workspace with added products: ${dto.addProducts.join(', ')}.`,
          },
        });

        await this.auditService.log(
          {
            actorAccountId,
            organizationId: orgId,
            action: 'SAAS_PRODUCT_UPGRADE_ACTIVATED',
            resourceType: 'SAAS_SUBSCRIPTION',
            resourceId: sub.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: {
              previousProducts: currentProducts,
              addedProducts: dto.addProducts,
              resultingProducts: quote.combination.products,
            },
          },
          tx,
        );

        return sub;
      });

      const provisioningResult = this.provisioningService
        ? await this.provisioningService
            .runOrganizationProvisioning(orgId, { actorAccountId })
            .catch(() => null)
        : null;

      return {
        status: 'UPGRADE_PROVISIONED',
        previousProducts: currentProducts,
        addedProducts: dto.addProducts,
        resultingProducts: quote.combination.products,
        incrementalDelta,
        quote,
        subscription: updated,
        provisioningResult,
      };
    }

    await this.auditService.log({
      actorAccountId,
      organizationId: orgId,
      action: 'SAAS_PRODUCT_UPGRADE_QUOTED',
      resourceType: 'SAAS_ORGANIZATION',
      resourceId: orgId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: {
        previousProducts: currentProducts,
        addedProducts: dto.addProducts,
        resultingProducts: quote.combination.products,
        incrementalDelta,
      },
    });

    return {
      status: 'CHECKOUT_REQUIRED_FOR_UPGRADE',
      previousProducts: currentProducts,
      addedProducts: dto.addProducts,
      resultingProducts: quote.combination.products,
      incrementalDelta,
      quote,
      entitlementsModified: false,
      nextAction:
        'Complete checkout via POST /api/v1/saas/orgs/:orgId/checkout with resultingProducts; paid entitlements and provisioning run upon verified payment settlement.',
    };
  }
}


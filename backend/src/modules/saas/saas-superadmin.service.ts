import { Inject, Injectable, NotFoundException, Optional, forwardRef } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { SaasAuditService } from './saas-audit.service';
import { assertValidSubscriptionTransition } from './saas-constants';
import { SaasProvisioningService } from './saas-provisioning.service';
import { SaasSubscriptionsService } from './saas-subscriptions.service';
import {
  AdminSubscriptionStatusDto,
  UpdateTrialConfigDto,
} from './dto/saas-phase3.dto';

@Injectable()
export class SaasSuperAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: SaasAuditService,
    private readonly subscriptionsService: SaasSubscriptionsService,
    @Optional()
    @Inject(forwardRef(() => SaasProvisioningService))
    private readonly provisioningService?: SaasProvisioningService,
  ) {}

  async listOrganizations() {
    const organizations = await this.prisma.saasOrganization.findMany({
      include: {
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { items: true },
        },
        entitlements: {
          select: { productCode: true, isEnabled: true, status: true },
        },
        _count: {
          select: { memberships: true, invoices: true, provisioningJobs: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return { organizations };
  }

  async updateSubscriptionStatus(
    orgId: string,
    actorAccountId: string,
    dto: AdminSubscriptionStatusDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const subscription = await this.prisma.saasOrganizationSubscription.findFirst({
      where: { organizationId: orgId },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!subscription) {
      throw new NotFoundException('No subscription found for target organization.');
    }

    assertValidSubscriptionTransition(subscription.status, dto.status);

    const now = new Date();
    const graceEndsAt =
      dto.status === 'PAST_DUE'
        ? new Date(now.getTime() + (dto.graceDays ?? 7) * 24 * 60 * 60 * 1000)
        : null;

    const activeProducts = subscription.items
      .filter((i) => i.itemType === 'PRODUCT')
      .map((i) => i.productCode);

    const shouldAllowAccess = ['TRIAL', 'ACTIVE', 'PAST_DUE'].includes(dto.status);

    const updated = await this.prisma.$transaction(async (tx) => {
      const sub = await tx.saasOrganizationSubscription.update({
        where: { id: subscription.id },
        data: {
          status: dto.status,
          suspendedAt: dto.status === 'SUSPENDED' ? now : subscription.suspendedAt,
          graceEndsAt,
        },
      });

      await tx.saasSubscriptionItem.updateMany({
        where: { subscriptionId: sub.id },
        data: { status: dto.status },
      });

      await this.subscriptionsService.syncEntitlementsForSubscription(tx, {
        organizationId: orgId,
        subscriptionId: sub.id,
        status: dto.status,
        activeProducts,
        addonCodes: [],
        maxSeats: shouldAllowAccess ? 10 : 0,
        maxDevices: shouldAllowAccess && activeProducts.includes('IOT_SCADA') ? 25 : 0,
        maxFacilities: shouldAllowAccess ? 2 : 0,
        isEntitled: shouldAllowAccess,
      });

      await tx.saasSubscriptionHistory.create({
        data: {
          organizationId: orgId,
          subscriptionId: sub.id,
          fromStatus: subscription.status,
          toStatus: dto.status,
          eventType: 'PLATFORM_ADMIN_STATUS_OVERRIDE',
          actorAccountId,
          previousSnapshot: { status: subscription.status } as Prisma.InputJsonValue,
          nextSnapshot: {
            status: dto.status,
            graceEndsAt: graceEndsAt?.toISOString() || null,
          } as Prisma.InputJsonValue,
          reason: dto.reason || 'Updated by SaaS Platform Administrator.',
        },
      });

      await this.auditService.log(
        {
          actorAccountId,
          organizationId: orgId,
          action: 'SAAS_SUPERADMIN_SUB_STATUS_UPDATED',
          resourceType: 'SAAS_SUBSCRIPTION',
          resourceId: sub.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { from: subscription.status, to: dto.status, reason: dto.reason },
        },
        tx,
      );

      return sub;
    });

    await this.provisioningService?.pushEntitlementsToCmms(orgId, actorAccountId);

    return { subscription: updated };
  }

  async updateTrialConfig(
    actorAccountId: string,
    dto: UpdateTrialConfigDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const config = await this.prisma.saasTrialConfig.upsert({
      where: { code: 'DEFAULT' },
      update: {
        enabled: dto.enabled,
        durationDays: dto.durationDays,
        requiresPaymentMethod: dto.requiresPaymentMethod,
        maxSeats: dto.maxSeats,
        maxDevices: dto.maxDevices,
        maxFacilities: dto.maxFacilities,
        allowedProducts: dto.allowedProducts,
      },
      create: {
        code: 'DEFAULT',
        enabled: dto.enabled,
        durationDays: dto.durationDays,
        requiresPaymentMethod: dto.requiresPaymentMethod,
        maxSeats: dto.maxSeats,
        maxDevices: dto.maxDevices,
        maxFacilities: dto.maxFacilities,
        allowedProducts: dto.allowedProducts,
      },
    });

    await this.auditService.log({
      actorAccountId,
      action: 'SAAS_TRIAL_CONFIG_UPDATED',
      resourceType: 'SAAS_TRIAL_CONFIG',
      resourceId: config.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { ...dto },
    });

    return { trialConfig: config };
  }

  async listProvisioningJobs(orgId?: string) {
    const jobs = await this.prisma.saasProvisioningJob.findMany({
      where: orgId ? { organizationId: orgId } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { provisioningJobs: jobs };
  }

  async retryProvisioningJob(
    jobId: string,
    actorAccountId: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const existing = await this.prisma.saasProvisioningJob.findUnique({
      where: { id: jobId },
    });
    if (!existing) throw new NotFoundException('Provisioning job not found.');

    const updated = await this.prisma.$transaction(async (tx) => {
      const job = await tx.saasProvisioningJob.update({
        where: { id: jobId },
        data: {
          status: 'QUEUED',
          lastError: null,
          nextRetryAt: new Date(),
        },
      });
      await this.auditService.log(
        {
          actorAccountId,
          organizationId: job.organizationId,
          action: 'SAAS_PROVISIONING_JOB_RETRIED',
          resourceType: 'SAAS_PROVISIONING_JOB',
          resourceId: job.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
      return job;
    });

    const execution = this.provisioningService
      ? await this.provisioningService
          .runOrganizationProvisioning(updated.organizationId, {
            actorAccountId,
            jobIdFilter: updated.id,
          })
          .catch(() => null)
      : null;

    return { provisioningJob: updated, execution };
  }

  async searchOrganizations(query: {
    search?: string;
    status?: string;
    productCode?: string;
  }) {
    const allOrgs = await this.prisma.saasOrganization.findMany({
      include: {
        createdBy: true,
        billingCustomer: true,
        entitlements: { orderBy: { productCode: 'asc' } },
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { items: true },
        },
        _count: {
          select: {
            memberships: { where: { status: 'ACTIVE' } },
            invoices: true,
            provisioningJobs: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const term = query.search?.trim().toLowerCase() || '';
    const filtered = allOrgs.filter((org: any) => {
      if (term) {
        const hay = [
          org.name,
          org.slug,
          org.contactEmail,
          org.createdBy?.email,
          org.createdBy?.fullName,
          org.billingCustomer?.billingEmail,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(term)) return false;
      }

      if (query.status) {
        const subStatus = org.subscriptions?.[0]?.status || '';
        if (subStatus !== query.status) return false;
      }

      if (query.productCode) {
        const hasProduct = (org.entitlements || []).some(
          (e: any) => e.productCode === query.productCode && e.isEnabled,
        );
        if (!hasProduct) return false;
      }

      return true;
    });

    return { organizations: filtered, total: filtered.length };
  }

  async getSystemHealthOverview() {
    let databaseUp = false;
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      databaseUp = true;
    } catch {
      databaseUp = false;
    }

    const [orgsCount, subs, provisioningJobs, invoices, webhookEvents, trialConfig] =
      await Promise.all([
        this.prisma.saasOrganization.count(),
        this.prisma.saasOrganizationSubscription.findMany(),
        this.prisma.saasProvisioningJob.findMany(),
        this.prisma.saasInvoice.findMany(),
        this.prisma.saasPaymentWebhookEvent.findMany(),
        this.prisma.saasTrialConfig.findUnique({ where: { code: 'DEFAULT' } }),
      ]);

    const subscriptionCounts: Record<string, number> = {};
    for (const s of subs) {
      subscriptionCounts[s.status] = (subscriptionCounts[s.status] || 0) + 1;
    }

    const failedOrRetryingJobs = provisioningJobs.filter((j: any) =>
      ['FAILED', 'RETRY_SCHEDULED', 'DEAD_LETTER'].includes(j.status),
    ).length;

    const unreconciledWebhooks = webhookEvents.filter((w: any) =>
      ['UNMATCHED', 'AMOUNT_MISMATCH', 'REQUIRES_RECONCILIATION', 'FAILED'].includes(
        w.processingStatus,
      ),
    ).length;

    const cmmsBase = (process.env.CMMS_BASE_URL || '').replace(/\/+$/, '');
    let cmmsHealth: { status: string; url: string | null } = {
      status: cmmsBase ? 'UNKNOWN' : 'UNCONFIGURED',
      url: cmmsBase || null,
    };

    if (cmmsBase && process.env.NODE_ENV !== 'test') {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1500);
        const resp = await fetch(`${cmmsBase}/health`, { signal: controller.signal });
        clearTimeout(timer);
        cmmsHealth.status = resp.ok ? 'UP' : `HTTP_${resp.status}`;
      } catch {
        cmmsHealth.status = 'UNREACHABLE';
      }
    }

    return {
      status: databaseUp ? 'HEALTHY' : 'DEGRADED',
      timestamp: new Date().toISOString(),
      dependencies: {
        postgres: { status: databaseUp ? 'UP' : 'DOWN' },
        cmmsService: cmmsHealth,
      },
      securityFlags: {
        nodeEnv: process.env.NODE_ENV || 'development',
        saasJwtConfigured: Boolean(process.env.SAAS_JWT_SECRET || process.env.JWT_SECRET),
        hmacSecretConfigured: Boolean(process.env.INTEGRATION_SERVICE_SECRET),
        paymentWebhookSecretConfigured: Boolean(process.env.SAAS_PAYMENT_WEBHOOK_SECRET),
        uploadSigningConfigured: Boolean(
          process.env.UPLOAD_SIGNING_SECRET || process.env.JWT_SECRET,
        ),
        swaggerEnabled:
          process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true',
      },
      metrics: {
        organizations: orgsCount,
        subscriptions: subscriptionCounts,
        openInvoices: invoices.filter((i: any) => i.status === 'OPEN').length,
        failedOrRetryingJobs,
        unreconciledWebhooks,
      },
      trialConfig,
    };
  }

  async getCatalogAndPlans() {
    const [products, plans, trialConfig] = await Promise.all([
      this.prisma.saasProduct.findMany({
        include: { addons: true },
        orderBy: { code: 'asc' },
      }),
      this.prisma.saasSubscriptionPlan.findMany({
        include: { featureLimits: true },
        orderBy: { code: 'asc' },
      }),
      this.prisma.saasTrialConfig.findUnique({ where: { code: 'DEFAULT' } }),
    ]);
    return { products, plans, trialConfig };
  }

  async updateProductConfig(
    productCode: string,
    dto: {
      name?: string;
      tagline?: string;
      monthlyPricePaise?: number;
      annualPricePaise?: number;
      isActive?: boolean;
    },
    actorAccountId: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const existing = await this.prisma.saasProduct.findUnique({
      where: { code: productCode as any },
    });
    if (!existing) {
      throw new NotFoundException(`Product ${productCode} not found.`);
    }

    const updated = await this.prisma.saasProduct.update({
      where: { id: existing.id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.tagline !== undefined ? { tagline: dto.tagline } : {}),
        ...(dto.monthlyPricePaise !== undefined
          ? { monthlyPricePaise: dto.monthlyPricePaise }
          : {}),
        ...(dto.annualPricePaise !== undefined
          ? { annualPricePaise: dto.annualPricePaise }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.auditService.log({
      actorAccountId,
      action: 'SAAS_ADMIN_PRODUCT_UPDATED',
      resourceType: 'SAAS_PRODUCT',
      resourceId: productCode,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: {
        previous: {
          monthlyPricePaise: existing.monthlyPricePaise,
          annualPricePaise: existing.annualPricePaise,
          isActive: existing.isActive,
        },
        next: {
          monthlyPricePaise: updated.monthlyPricePaise,
          annualPricePaise: updated.annualPricePaise,
          isActive: updated.isActive,
        },
      },
    });

    return { product: updated };
  }

  async updatePlanConfig(
    planCode: string,
    dto: {
      name?: string;
      description?: string;
      bundleDiscountPct?: number;
      monthlyBasePricePaise?: number;
      annualBasePricePaise?: number;
      isActive?: boolean;
      isPublic?: boolean;
      isCustomContactSales?: boolean;
    },
    actorAccountId: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const existing = await this.prisma.saasSubscriptionPlan.findUnique({
      where: { code: planCode },
    });
    if (!existing) {
      throw new NotFoundException(`Plan ${planCode} not found.`);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const plan = await tx.saasSubscriptionPlan.update({
        where: { id: existing.id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          ...(dto.bundleDiscountPct !== undefined
            ? { bundleDiscountPct: dto.bundleDiscountPct }
            : {}),
          ...(dto.monthlyBasePricePaise !== undefined
            ? { monthlyBasePricePaise: dto.monthlyBasePricePaise }
            : {}),
          ...(dto.annualBasePricePaise !== undefined
            ? { annualBasePricePaise: dto.annualBasePricePaise }
            : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          ...(dto.isPublic !== undefined ? { isPublic: dto.isPublic } : {}),
          ...(dto.isCustomContactSales !== undefined
            ? { isCustomContactSales: dto.isCustomContactSales }
            : {}),
        },
      });

      if (dto.bundleDiscountPct !== undefined) {
        await tx.saasPlanFeatureLimit.upsert({
          where: {
            planId_featureKey: {
              planId: plan.id,
              featureKey: 'bundle_discount_pct',
            },
          },
          update: { limitValue: dto.bundleDiscountPct },
          create: {
            planId: plan.id,
            featureKey: 'bundle_discount_pct',
            featureName: 'Bundle Discount Percentage',
            limitValue: dto.bundleDiscountPct,
            limitUnit: '%',
            isEnabled: true,
          },
        });
      }

      await this.auditService.log(
        {
          actorAccountId,
          action: 'SAAS_ADMIN_PLAN_UPDATED',
          resourceType: 'SAAS_SUBSCRIPTION_PLAN',
          resourceId: planCode,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: dto,
        },
        tx,
      );

      return plan;
    });

    return { plan: updated };
  }

  async listPaymentsAndWebhooks(filters?: { status?: string; organizationId?: string }) {
    const [invoices, transactions, webhookEvents] = await Promise.all([
      this.prisma.saasInvoice.findMany({
        where: filters?.organizationId
          ? { organizationId: filters.organizationId }
          : undefined,
        include: { lineItems: true, payments: true },
        orderBy: { createdAt: 'desc' },
        take: 150,
      }),
      this.prisma.saasPaymentTransaction.findMany({
        where: filters?.organizationId
          ? { organizationId: filters.organizationId }
          : undefined,
        orderBy: { createdAt: 'desc' },
        take: 150,
      }),
      this.prisma.saasPaymentWebhookEvent.findMany({
        where: filters?.status ? { processingStatus: filters.status } : undefined,
        orderBy: { createdAt: 'desc' },
        take: 150,
      }),
    ]);

    const reconciliationAlerts = [
      ...webhookEvents
        .filter((w: any) =>
          ['UNMATCHED', 'AMOUNT_MISMATCH', 'REQUIRES_RECONCILIATION', 'FAILED'].includes(
            w.processingStatus,
          ),
        )
        .map((w: any) => ({
          type: 'WEBHOOK_ATTENTION',
          id: w.id,
          externalEventId: w.externalEventId,
          processingStatus: w.processingStatus,
          errorMessage: w.errorMessage,
          createdAt: w.createdAt,
        })),
      ...transactions
        .filter((t: any) => (t.metadata as any)?.reconciliationRequired)
        .map((t: any) => ({
          type: 'TRANSACTION_RECONCILIATION',
          id: t.id,
          organizationId: t.organizationId,
          invoiceId: t.invoiceId,
          amountPaise: t.amountPaise,
          reason: (t.metadata as any)?.reason || 'Operator check required',
          createdAt: t.createdAt,
        })),
    ];

    return { invoices, transactions, webhookEvents, reconciliationAlerts };
  }

  async reconcileWebhookEvent(
    eventId: string,
    dto: {
      resolution: 'IGNORE' | 'MARK_RECONCILED' | 'ACTIVATE_IF_PAID' | 'REFUND_REQUIRED';
      note?: string;
    },
    actorAccountId: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const evt = await this.prisma.saasPaymentWebhookEvent.findUnique({
      where: { id: eventId },
    });
    if (!evt) {
      throw new NotFoundException(`Webhook event ${eventId} not found.`);
    }

    const payload = (evt.payload || {}) as Record<string, any>;
    const invoiceId = payload.invoiceId || payload.notes?.invoiceId || null;
    const checkoutSessionId =
      payload.checkoutSessionId || payload.notes?.checkoutSessionId || null;

    let reconciledOrgId: string | undefined;
    let activatedSubscriptionId: string | null = null;
    let finalProcessingStatus: string = dto.resolution;

    await this.prisma.$transaction(async (tx) => {
      if (dto.resolution === 'ACTIVATE_IF_PAID' && invoiceId && checkoutSessionId) {
        const invoice = await tx.saasInvoice.findUnique({ where: { id: invoiceId } });
        const session = await tx.saasCheckoutSession.findUnique({
          where: { id: checkoutSessionId },
        });
        if (invoice && session) {
          reconciledOrgId = invoice.organizationId;
          const now = new Date();
          const currentSub = await tx.saasOrganizationSubscription.findFirst({
            where: { organizationId: invoice.organizationId },
            orderBy: { createdAt: 'desc' },
          });

          await tx.saasInvoice.update({
            where: { id: invoice.id },
            data: { status: 'PAID', paidAt: now },
          });
          await tx.saasPaymentTransaction.updateMany({
            where: { invoiceId: invoice.id },
            data: {
              status: 'SUCCEEDED',
              metadata: {
                reconciliationRequired: false,
                reconciledBy: actorAccountId,
                note: dto.note || 'Activated via Super Admin reconciliation.',
              } as any,
            },
          });

          if (currentSub?.status === 'SUSPENDED') {
            finalProcessingStatus = 'RECONCILED_SUSPENDED_HELD';
          } else {
            const periodDays = session.billingCycle === 'ANNUAL' ? 365 : 30;
            const periodEnd = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);
            const quoteSnapshot = (session.quoteSnapshot || {}) as any;

            const sub = currentSub
              ? await tx.saasOrganizationSubscription.update({
                  where: { id: currentSub.id },
                  data: {
                    status: 'ACTIVE',
                    planTier: session.planTier,
                    billingCycle: session.billingCycle,
                    currency: session.currency,
                    combinationCode: quoteSnapshot?.combination?.code || currentSub.combinationCode,
                    currentPeriodStart: now,
                    currentPeriodEnd: periodEnd,
                    graceEndsAt: null,
                    cancelAtPeriodEnd: false,
                  },
                })
              : await tx.saasOrganizationSubscription.create({
                  data: {
                    organizationId: invoice.organizationId,
                    planTier: session.planTier,
                    status: 'ACTIVE',
                    billingCycle: session.billingCycle,
                    currency: session.currency,
                    combinationCode:
                      quoteSnapshot?.combination?.code || (session.products.join('_') as any),
                    subtotalPaise: session.subtotalPaise,
                    discountPaise: session.discountPaise,
                    taxPaise: session.taxPaise,
                    totalPaise: session.totalPaise,
                    currentPeriodStart: now,
                    currentPeriodEnd: periodEnd,
                  },
                });

            activatedSubscriptionId = sub.id;
            await tx.saasSubscriptionItem.deleteMany({
              where: { subscriptionId: sub.id },
            });
            for (const productCode of session.products) {
              await tx.saasSubscriptionItem.create({
                data: {
                  subscriptionId: sub.id,
                  organizationId: invoice.organizationId,
                  itemType: 'PRODUCT',
                  productCode,
                  addonCode: '',
                  quantity: 1,
                  unitPricePaise: 0,
                  amountPaise: 0,
                  status: 'ACTIVE',
                  activatedAt: now,
                  expiresAt: periodEnd,
                },
              });
            }

            await this.subscriptionsService.syncEntitlementsForSubscription(tx, {
              organizationId: invoice.organizationId,
              subscriptionId: sub.id,
              status: 'ACTIVE',
              activeProducts: session.products,
              addonCodes: session.addonCodes || [],
              maxSeats: Number(quoteSnapshot?.effectiveLimits?.seats || 10),
              maxDevices: session.products.includes('IOT_SCADA')
                ? Number(quoteSnapshot?.effectiveLimits?.devices || 25)
                : 0,
              maxFacilities: Number(quoteSnapshot?.effectiveLimits?.facilities || 2),
              isEntitled: true,
            });

            await tx.saasCheckoutSession.update({
              where: { id: session.id },
              data: { status: 'COMPLETED', completedAt: now },
            });
            finalProcessingStatus = 'RECONCILED_ACTIVATED';
          }
        }
      }

      await tx.saasPaymentWebhookEvent.update({
        where: { id: evt.id },
        data: {
          processingStatus: finalProcessingStatus,
          processedAt: new Date(),
          errorMessage: dto.note
            ? `${evt.errorMessage ? `${evt.errorMessage} | ` : ''}Admin note: ${dto.note}`
            : evt.errorMessage,
        },
      });

      await this.auditService.log(
        {
          actorAccountId,
          organizationId: reconciledOrgId,
          action: 'SAAS_ADMIN_WEBHOOK_RECONCILED',
          resourceType: 'SAAS_PAYMENT_WEBHOOK_EVENT',
          resourceId: evt.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: {
            externalEventId: evt.externalEventId,
            resolution: dto.resolution,
            finalProcessingStatus,
            activatedSubscriptionId,
            note: dto.note || null,
          },
        },
        tx,
      );
    });

    if (activatedSubscriptionId && reconciledOrgId && this.provisioningService) {
      await this.provisioningService
        .runOrganizationProvisioning(reconciledOrgId, { actorAccountId })
        .catch(() => undefined);
    }

    return {
      webhookEventId: evt.id,
      processingStatus: finalProcessingStatus,
      activatedSubscriptionId,
      organizationId: reconciledOrgId || null,
    };
  }

  async listAuditLogs(orgId?: string) {
    const logs = await this.prisma.saasAuditLog.findMany({
      where: orgId ? { organizationId: orgId } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return { auditLogs: logs };
  }
}


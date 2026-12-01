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
import type { Prisma, SaasProductCode } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { SaasAuditService } from './saas-audit.service';
import { computeAuthoritativeQuote } from './saas-catalog.config';
import { CreateOrgCheckoutDto } from './dto/saas-phase3.dto';
import { PaymentProviderRegistry } from './payment/payment-provider.registry';
import { SaasSubscriptionsService } from './saas-subscriptions.service';
import { SaasProvisioningService } from './saas-provisioning.service';

@Injectable()
export class SaasBillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: SaasAuditService,
    private readonly paymentRegistry: PaymentProviderRegistry,
    private readonly subscriptionsService: SaasSubscriptionsService,
    @Optional()
    @Inject(forwardRef(() => SaasProvisioningService))
    private readonly provisioningService?: SaasProvisioningService,
  ) {}

  async createOrganizationCheckout(
    orgId: string,
    actorAccountId: string,
    dto: CreateOrgCheckoutDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const org = await this.prisma.saasOrganization.findUnique({
      where: { id: orgId },
      include: { billingCustomer: true },
    });
    if (!org) throw new NotFoundException('Organization not found.');

    if (dto.idempotencyKey) {
      const existingInvoice = await this.prisma.saasInvoice.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
        include: { lineItems: true, payments: true },
      });
      if (existingInvoice && existingInvoice.organizationId === orgId) {
        return {
          idempotentReuse: true,
          invoice: existingInvoice,
          paymentStatus: existingInvoice.payments[0]?.status || 'PENDING',
        };
      }
    }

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
      throw new BadRequestException(
        'Enterprise custom selections must go through Contact Sales rather than automated checkout.',
      );
    }

    const rateMultiplier = 100;
    const subtotalPaise = Math.round(Number(quote.subtotal || 0) * rateMultiplier);
    const discountPaise = Math.round(Number(quote.discountAmount || 0) * rateMultiplier);
    const taxPaise = Math.round(Number(quote.taxAmount || 0) * rateMultiplier);
    const totalPaise = Math.round(Number(quote.total || 0) * rateMultiplier);

    const adapter = this.paymentRegistry.getActiveAdapter();
    const sessionKey = `chk_${crypto.randomBytes(12).toString('hex')}`;
    const invoiceNumber = `GM-INV-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;
    const idempotencyKey =
      dto.idempotencyKey || `chk_idem_${orgId}_${sessionKey}`;

    const billingCustomer =
      org.billingCustomer ||
      (await this.prisma.saasBillingCustomer.create({
        data: {
          organizationId: orgId,
          legalBillingName: org.legalName || org.name,
          billingEmail: org.createdByAccountId,
          gstin: org.gstin,
          providerCode: adapter.providerCode,
        },
      }));

    const existingSub = await this.prisma.saasOrganizationSubscription.findFirst({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'desc' },
    });

    const created = await this.prisma.$transaction(async (tx) => {
      const checkoutSession = await tx.saasCheckoutSession.create({
        data: {
          sessionKey,
          organizationId: orgId,
          accountId: actorAccountId,
          intent: existingSub ? 'upgrade' : 'buy',
          products: quote.combination.products,
          planTier: quote.planTier,
          billingCycle: dto.billingCycle || 'MONTHLY',
          currency: quote.currency.code,
          addonCodes: quote.addonCodes,
          extraSeats: dto.extraSeats || 0,
          extraDevices: dto.extraDevices || 0,
          subtotalPaise,
          discountPaise,
          taxPaise,
          totalPaise,
          status: 'OPEN',
          providerCode: adapter.providerCode,
          quoteSnapshot: quote as unknown as Prisma.InputJsonValue,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });

      const invoice = await tx.saasInvoice.create({
        data: {
          invoiceNumber,
          organizationId: orgId,
          subscriptionId: existingSub?.id || null,
          billingCustomerId: billingCustomer.id,
          currency: quote.currency.code,
          subtotalPaise,
          discountPaise,
          taxPaise,
          totalPaise,
          status: 'OPEN',
          dueAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          idempotencyKey,
          lineItems: {
            create: quote.lines.map((li) => ({
              description: li.label,
              productCode: (['ERP', 'CMMS', 'IOT_SCADA'].includes(li.code)
                ? (li.code as SaasProductCode)
                : null),
              addonCode: !['ERP', 'CMMS', 'IOT_SCADA'].includes(li.code) ? li.code : null,
              quantity: li.quantity || 1,
              unitPricePaise: Math.round(li.unitAmount * rateMultiplier),
              amountPaise: Math.round(li.amount * rateMultiplier),
            })),
          },
        },
        include: { lineItems: true },
      });

      const providerOrder = await adapter.createCheckoutOrder({
        checkoutSessionId: checkoutSession.id,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        organizationId: orgId,
        amountPaise: totalPaise,
        currency: quote.currency.code,
        customerEmail: billingCustomer.billingEmail,
        description: `Gmark SaaS ${quote.combination.label} (${quote.billingCycle})`,
      });

      if (providerOrder.providerOrderId) {
        await tx.saasCheckoutSession.update({
          where: { id: checkoutSession.id },
          data: {
            providerCode: providerOrder.providerCode,
            providerSessionId: providerOrder.providerSessionId,
          },
        });
      }

      const paymentTx = await tx.saasPaymentTransaction.create({
        data: {
          organizationId: orgId,
          subscriptionId: existingSub?.id || null,
          checkoutSessionId: checkoutSession.id,
          invoiceId: invoice.id,
          providerCode: providerOrder.providerCode,
          providerOrderId: providerOrder.providerOrderId,
          idempotencyKey: `pay_${invoice.id}`,
          amountPaise: totalPaise,
          currency: quote.currency.code,
          status: 'PENDING',
          metadata: {
            configured: providerOrder.configured,
            status: providerOrder.status,
          } as Prisma.InputJsonValue,
        },
      });

      await this.auditService.log(
        {
          actorAccountId,
          organizationId: orgId,
          action: 'SAAS_CHECKOUT_CREATED',
          resourceType: 'SAAS_CHECKOUT_SESSION',
          resourceId: checkoutSession.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: {
            invoiceId: invoice.id,
            totalPaise,
            currency: quote.currency.code,
            providerConfigured: providerOrder.configured,
          },
        },
        tx,
      );

      return { checkoutSession, invoice, paymentTx, providerOrder };
    });

    return {
      checkoutSession: created.checkoutSession,
      invoice: created.invoice,
      paymentTransaction: created.paymentTx,
      providerOrder: created.providerOrder,
      entitlementsActivated: false,
      quote,
    };
  }

  async listInvoices(orgId: string) {
    const invoices = await this.prisma.saasInvoice.findMany({
      where: { organizationId: orgId },
      include: { lineItems: true, payments: true },
      orderBy: { createdAt: 'desc' },
    });
    return { invoices };
  }

  async listTransactions(orgId: string) {
    const transactions = await this.prisma.saasPaymentTransaction.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'desc' },
    });
    return { transactions };
  }

  async handlePaymentWebhook(params: {
    provider: string;
    rawBody: string;
    headers: Record<string, string | string[] | undefined>;
    parsedBody: Record<string, any>;
  }) {
    const adapter = this.paymentRegistry.getActiveAdapter(params.provider);
    const verified = adapter.verifyAndParseWebhook({
      rawBody: params.rawBody,
      headers: params.headers,
      parsedBody: params.parsedBody,
    });

    const existingEvent = await this.prisma.saasPaymentWebhookEvent.findUnique({
      where: { externalEventId: verified.externalEventId },
    });
    if (existingEvent) {
      return {
        received: true,
        duplicate: true,
        externalEventId: verified.externalEventId,
      };
    }

    const invoice = verified.invoiceId
      ? await this.prisma.saasInvoice.findUnique({
          where: { id: verified.invoiceId },
        })
      : null;

    const checkoutSession = verified.checkoutSessionId
      ? await this.prisma.saasCheckoutSession.findUnique({
          where: { id: verified.checkoutSessionId },
        })
      : null;

    if (!invoice || !checkoutSession) {
      await this.prisma.saasPaymentWebhookEvent.create({
        data: {
          providerCode: adapter.providerCode,
          externalEventId: verified.externalEventId,
          eventType: verified.eventType,
          signatureValid: true,
          payload: params.parsedBody as Prisma.InputJsonValue,
          processingStatus: 'UNMATCHED',
          errorMessage: 'Matching invoice or checkout session not found.',
        },
      });
      throw new NotFoundException('Matching invoice or checkout session not found.');
    }

    if (
      verified.amountPaise !== invoice.totalPaise ||
      verified.currency !== invoice.currency
    ) {
      await this.prisma.saasPaymentWebhookEvent.create({
        data: {
          providerCode: adapter.providerCode,
          externalEventId: verified.externalEventId,
          eventType: verified.eventType,
          signatureValid: true,
          payload: params.parsedBody as Prisma.InputJsonValue,
          processingStatus: 'AMOUNT_MISMATCH',
          errorMessage: `Amount/currency mismatch: expected ${invoice.totalPaise} ${invoice.currency}`,
        },
      });
      throw new ConflictException('Payment amount or currency does not match invoice total.');
    }

    if (verified.eventType === 'payment.failed') {
      await this.prisma.$transaction(async (tx) => {
        await tx.saasPaymentWebhookEvent.create({
          data: {
            providerCode: adapter.providerCode,
            externalEventId: verified.externalEventId,
            eventType: verified.eventType,
            signatureValid: true,
            payload: params.parsedBody as Prisma.InputJsonValue,
            processingStatus: 'PROCESSED',
            processedAt: new Date(),
          },
        });
        await tx.saasPaymentTransaction.updateMany({
          where: { invoiceId: invoice.id },
          data: {
            status: 'FAILED',
            providerPaymentId: verified.providerPaymentId,
            failureReason: verified.failureReason || 'Payment failed at gateway.',
          },
        });
        await this.auditService.log(
          {
            actorAccountId: checkoutSession.accountId,
            organizationId: invoice.organizationId,
            action: 'SAAS_PAYMENT_FAILED',
            resourceType: 'SAAS_INVOICE',
            resourceId: invoice.id,
            metadata: {
              externalEventId: verified.externalEventId,
              providerPaymentId: verified.providerPaymentId,
              reason: verified.failureReason || 'Payment failed at gateway.',
            },
          },
          tx,
        );
      });
      return { received: true, status: 'FAILED' };
    }

    const now = new Date();
    const existingLatestSub = await this.prisma.saasOrganizationSubscription.findFirst({
      where: { organizationId: invoice.organizationId },
      orderBy: { createdAt: 'desc' },
    });

    const isExpiredCheckout = Boolean(
      checkoutSession.expiresAt &&
        checkoutSession.expiresAt.getTime() < now.getTime() &&
        checkoutSession.status !== 'COMPLETED',
    );
    const isVoidInvoice = invoice.status === 'VOID' || invoice.status === 'UNCOLLECTIBLE';
    const isConflictingSubState = Boolean(
      existingLatestSub &&
        (existingLatestSub.status === 'SUSPENDED' ||
          (existingLatestSub.status === 'CANCELLED' && !existingLatestSub.cancelAtPeriodEnd)),
    );

    if (isExpiredCheckout || isVoidInvoice || isConflictingSubState) {
      const reason = isExpiredCheckout
        ? 'Delayed webhook arrived after checkout session expiry; operator reconciliation required.'
        : isVoidInvoice
          ? `Webhook settled against ${invoice.status} invoice; operator reconciliation required.`
          : `Organization subscription is ${existingLatestSub?.status}; holding automatic activation for operator reconciliation.`;

      await this.prisma.$transaction(async (tx) => {
        await tx.saasPaymentWebhookEvent.create({
          data: {
            providerCode: adapter.providerCode,
            externalEventId: verified.externalEventId,
            eventType: verified.eventType,
            signatureValid: true,
            payload: params.parsedBody as Prisma.InputJsonValue,
            processingStatus: 'REQUIRES_RECONCILIATION',
            errorMessage: reason,
          },
        });
        await tx.saasPaymentTransaction.updateMany({
          where: { invoiceId: invoice.id },
          data: {
            providerPaymentId: verified.providerPaymentId,
            metadata: {
              reconciliationRequired: true,
              delayedWebhook: isExpiredCheckout,
              reason,
              externalEventId: verified.externalEventId,
            } as Prisma.InputJsonValue,
          },
        });
        await this.auditService.log(
          {
            actorAccountId: checkoutSession.accountId,
            organizationId: invoice.organizationId,
            action: 'SAAS_WEBHOOK_REQUIRES_RECONCILIATION',
            resourceType: 'SAAS_PAYMENT_WEBHOOK_EVENT',
            resourceId: verified.externalEventId,
            metadata: {
              invoiceId: invoice.id,
              checkoutSessionId: checkoutSession.id,
              reason,
            },
          },
          tx,
        );
      });

      return {
        received: true,
        status: 'REQUIRES_RECONCILIATION',
        reason,
        externalEventId: verified.externalEventId,
      };
    }

    // Payment succeeded -> activate or upgrade subscription + sync entitlements + trigger provisioning
    const quoteSnapshot = (checkoutSession.quoteSnapshot || {}) as any;
    const products = checkoutSession.products;
    const periodDays = checkoutSession.billingCycle === 'ANNUAL' ? 365 : 30;
    const periodEnd = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);
    const maxSeats = Number(quoteSnapshot?.effectiveLimits?.seats || 10);
    const maxDevices = Number(
      products.includes('IOT_SCADA') ? quoteSnapshot?.effectiveLimits?.devices || 25 : 0,
    );
    const maxFacilities = Number(quoteSnapshot?.effectiveLimits?.facilities || 2);

    const activation = await this.prisma.$transaction(async (tx) => {
      await tx.saasPaymentWebhookEvent.create({
        data: {
          providerCode: adapter.providerCode,
          externalEventId: verified.externalEventId,
          eventType: verified.eventType,
          signatureValid: true,
          payload: params.parsedBody as Prisma.InputJsonValue,
          processingStatus: 'PROCESSED',
          processedAt: new Date(),
        },
      });

      const currentSub = await tx.saasOrganizationSubscription.findFirst({
        where: { organizationId: invoice.organizationId },
        orderBy: { createdAt: 'desc' },
      });

      let subscription;
      if (currentSub) {
        subscription = await tx.saasOrganizationSubscription.update({
          where: { id: currentSub.id },
          data: {
            status: 'ACTIVE',
            planTier: checkoutSession.planTier,
            billingCycle: checkoutSession.billingCycle,
            currency: checkoutSession.currency,
            combinationCode: quoteSnapshot?.combination?.code || currentSub.combinationCode,
            bundleDiscountPct: Number(quoteSnapshot?.bundleDiscountPct || 0),
            subtotalPaise: checkoutSession.subtotalPaise,
            discountPaise: checkoutSession.discountPaise,
            taxPaise: checkoutSession.taxPaise,
            totalPaise: checkoutSession.totalPaise,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
            graceEndsAt: null,
            cancelAtPeriodEnd: false,
          },
        });
        await tx.saasSubscriptionItem.deleteMany({
          where: { subscriptionId: subscription.id },
        });
      } else {
        subscription = await tx.saasOrganizationSubscription.create({
          data: {
            organizationId: invoice.organizationId,
            planTier: checkoutSession.planTier,
            status: 'ACTIVE',
            billingCycle: checkoutSession.billingCycle,
            currency: checkoutSession.currency,
            combinationCode:
              quoteSnapshot?.combination?.code ||
              (products.join('_') as any),
            bundleDiscountPct: Number(quoteSnapshot?.bundleDiscountPct || 0),
            subtotalPaise: checkoutSession.subtotalPaise,
            discountPaise: checkoutSession.discountPaise,
            taxPaise: checkoutSession.taxPaise,
            totalPaise: checkoutSession.totalPaise,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
          },
        });
      }

      for (const productCode of products) {
        await tx.saasSubscriptionItem.create({
          data: {
            subscriptionId: subscription.id,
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
        subscriptionId: subscription.id,
        status: 'ACTIVE',
        activeProducts: products,
        addonCodes: checkoutSession.addonCodes,
        maxSeats,
        maxDevices,
        maxFacilities,
        isEntitled: true,
      });

      await tx.saasCheckoutSession.update({
        where: { id: checkoutSession.id },
        data: { status: 'COMPLETED', completedAt: now },
      });

      await tx.saasInvoice.update({
        where: { id: invoice.id },
        data: {
          subscriptionId: subscription.id,
          status: 'PAID',
          paidAt: now,
          periodStart: now,
          periodEnd,
        },
      });

      await tx.saasPaymentTransaction.updateMany({
        where: { invoiceId: invoice.id },
        data: {
          subscriptionId: subscription.id,
          providerPaymentId: verified.providerPaymentId,
          status: 'SUCCEEDED',
        },
      });

      await tx.saasSubscriptionHistory.create({
        data: {
          organizationId: invoice.organizationId,
          subscriptionId: subscription.id,
          fromStatus: currentSub?.status || null,
          toStatus: 'ACTIVE',
          eventType: currentSub ? 'SUBSCRIPTION_UPGRADED_OR_RENEWED' : 'SUBSCRIPTION_ACTIVATED',
          actorAccountId: checkoutSession.accountId,
          nextSnapshot: {
            products,
            planTier: checkoutSession.planTier,
            invoiceId: invoice.id,
          } as Prisma.InputJsonValue,
          reason: `Verified ${adapter.providerCode} payment ${verified.providerPaymentId}.`,
        },
      });

      await this.subscriptionsService.enqueueProvisioningJobs(tx, {
        organizationId: invoice.organizationId,
        subscriptionId: subscription.id,
        products,
        jobType: 'PROVISION_PAID_WORKSPACE',
        versionTag: String(now.getTime()),
      });

      await this.auditService.log(
        {
          actorAccountId: checkoutSession.accountId,
          organizationId: invoice.organizationId,
          action: 'SAAS_PAYMENT_SETTLED_AND_ENTITLED',
          resourceType: 'SAAS_SUBSCRIPTION',
          resourceId: subscription.id,
          metadata: {
            products,
            invoiceId: invoice.id,
            providerPaymentId: verified.providerPaymentId,
          },
        },
        tx,
      );

      return subscription;
    });

    let provisioning: any = null;
    if (this.provisioningService) {
      provisioning = await this.provisioningService
        .runOrganizationProvisioning(invoice.organizationId, {
          actorAccountId: checkoutSession.accountId || undefined,
        })
        .catch((err) => ({ deferred: true, error: err?.message || 'Provisioning deferred' }));
    }

    return {
      received: true,
      status: 'ACTIVE',
      subscriptionId: activation.id,
      products,
      provisioning,
    };
  }
}

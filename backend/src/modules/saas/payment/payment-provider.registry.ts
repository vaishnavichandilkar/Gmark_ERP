import { Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import type {
  PaymentOrderInput,
  PaymentOrderResult,
  PaymentProviderAdapter,
  VerifiedPaymentWebhookEvent,
} from './payment-provider.interface';

class UnconfiguredPaymentProvider implements PaymentProviderAdapter {
  readonly providerCode = 'none';

  isConfigured(): boolean {
    return false;
  }

  async createCheckoutOrder(_input: PaymentOrderInput): Promise<PaymentOrderResult> {
    return {
      configured: false,
      providerCode: this.providerCode,
      status: 'PAYMENT_INTEGRATION_PENDING',
      providerOrderId: null,
      providerSessionId: null,
      message:
        'Payment provider credentials are not configured. Invoice and checkout session remain OPEN; no live payment was simulated or captured.',
    };
  }

  verifyAndParseWebhook(): VerifiedPaymentWebhookEvent {
    throw new BadRequestException(
      'Payment webhook rejected: no active payment provider is configured.',
    );
  }
}

class ConfiguredHmacPaymentProvider implements PaymentProviderAdapter {
  constructor(
    public readonly providerCode: string,
    private readonly keyId: string,
    private readonly keySecret: string,
    private readonly webhookSecret: string,
  ) {}

  isConfigured(): boolean {
    return Boolean(this.keyId && this.keySecret && this.webhookSecret);
  }

  async createCheckoutOrder(input: PaymentOrderInput): Promise<PaymentOrderResult> {
    if (!this.isConfigured()) {
      return {
        configured: false,
        providerCode: 'none',
        status: 'PAYMENT_INTEGRATION_PENDING',
        providerOrderId: null,
        providerSessionId: null,
        message: 'Incomplete payment provider credentials.',
      };
    }

    // Derive deterministic order reference tied cleanly to persisted invoice & amount; no raw card fields accepted or stored
    const orderDigest = crypto
      .createHmac('sha256', this.keySecret)
      .update(`${input.invoiceId}:${input.amountPaise}:${input.currency}`)
      .digest('hex')
      .slice(0, 14);
    const providerOrderId = `ord_${this.providerCode}_${orderDigest}`;

    return {
      configured: true,
      providerCode: this.providerCode,
      status: 'ORDER_CREATED',
      providerOrderId,
      providerSessionId: input.checkoutSessionId,
      message: 'Checkout order initialized with configured provider credentials.',
    };
  }

  verifyAndParseWebhook(params: {
    rawBody: string;
    headers: Record<string, string | string[] | undefined>;
    parsedBody: Record<string, any>;
  }): VerifiedPaymentWebhookEvent {
    if (!this.isConfigured()) {
      throw new BadRequestException('Payment provider webhook secret is not configured.');
    }

    const headerSig =
      (params.headers['x-saas-webhook-signature'] as string) ||
      (params.headers['x-razorpay-signature'] as string) ||
      (params.headers['stripe-signature'] as string);

    if (!headerSig) {
      throw new UnauthorizedException('Missing payment webhook signature header.');
    }

    const expectedHex = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(params.rawBody)
      .digest('hex');

    const providedClean = headerSig.replace(/^sha256=/i, '').trim();
    const a = Buffer.from(providedClean, 'utf8');
    const b = Buffer.from(expectedHex, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Invalid payment webhook signature.');
    }

    const body = params.parsedBody || {};
    const externalEventId = String(body.eventId || body.id || '').trim();
    const rawEventType = String(body.eventType || body.event || '').trim().toLowerCase();
    const amountPaise = Number(body.amountPaise);
    const currency = String(body.currency || '').trim().toUpperCase();
    const providerPaymentId = String(body.providerPaymentId || body.paymentId || '').trim();

    if (!externalEventId || !providerPaymentId || !Number.isInteger(amountPaise) || amountPaise < 0 || !currency) {
      throw new BadRequestException(
        'Webhook payload missing required eventId, providerPaymentId, amountPaise, or currency.',
      );
    }

    let eventType: VerifiedPaymentWebhookEvent['eventType'];
    if (rawEventType === 'payment.succeeded' || rawEventType === 'payment.captured') {
      eventType = 'payment.succeeded';
    } else if (rawEventType === 'payment.failed') {
      eventType = 'payment.failed';
    } else if (rawEventType === 'payment.refunded') {
      eventType = 'payment.refunded';
    } else {
      throw new BadRequestException(`Unsupported payment webhook event type: ${rawEventType}`);
    }

    return {
      externalEventId,
      eventType,
      providerPaymentId,
      providerOrderId: body.providerOrderId ? String(body.providerOrderId) : null,
      checkoutSessionId: body.checkoutSessionId ? String(body.checkoutSessionId) : null,
      invoiceId: body.invoiceId ? String(body.invoiceId) : null,
      amountPaise,
      currency,
      failureReason: body.failureReason ? String(body.failureReason) : null,
    };
  }
}

@Injectable()
export class PaymentProviderRegistry {
  constructor(private readonly configService: ConfigService) {}

  getActiveAdapter(requestedProvider?: string): PaymentProviderAdapter {
    const configuredCode = (
      requestedProvider ||
      this.configService.get<string>('SAAS_PAYMENT_PROVIDER') ||
      process.env.SAAS_PAYMENT_PROVIDER ||
      'none'
    )
      .trim()
      .toLowerCase();

    const keyId =
      this.configService.get<string>('SAAS_PAYMENT_KEY_ID') ||
      process.env.SAAS_PAYMENT_KEY_ID ||
      '';
    const keySecret =
      this.configService.get<string>('SAAS_PAYMENT_KEY_SECRET') ||
      process.env.SAAS_PAYMENT_KEY_SECRET ||
      '';
    const webhookSecret =
      this.configService.get<string>('SAAS_PAYMENT_WEBHOOK_SECRET') ||
      process.env.SAAS_PAYMENT_WEBHOOK_SECRET ||
      '';

    if (
      configuredCode !== 'none' &&
      configuredCode !== '' &&
      keyId &&
      keySecret &&
      webhookSecret
    ) {
      return new ConfiguredHmacPaymentProvider(
        configuredCode,
        keyId,
        keySecret,
        webhookSecret,
      );
    }

    return new UnconfiguredPaymentProvider();
  }
}


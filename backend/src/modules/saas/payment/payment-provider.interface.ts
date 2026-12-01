export interface PaymentOrderInput {
  checkoutSessionId: string;
  invoiceId: string;
  invoiceNumber: string;
  organizationId: string;
  amountPaise: number;
  currency: string;
  customerEmail: string;
  description: string;
}

export interface PaymentOrderResult {
  configured: boolean;
  providerCode: string;
  status: 'PAYMENT_INTEGRATION_PENDING' | 'ORDER_CREATED';
  providerOrderId: string | null;
  providerSessionId: string | null;
  message: string;
}

export interface VerifiedPaymentWebhookEvent {
  externalEventId: string;
  eventType: 'payment.succeeded' | 'payment.failed' | 'payment.refunded';
  providerPaymentId: string;
  providerOrderId: string | null;
  checkoutSessionId: string | null;
  invoiceId: string | null;
  amountPaise: number;
  currency: string;
  failureReason?: string | null;
}

export interface PaymentProviderAdapter {
  readonly providerCode: string;
  isConfigured(): boolean;
  createCheckoutOrder(input: PaymentOrderInput): Promise<PaymentOrderResult>;
  verifyAndParseWebhook(params: {
    rawBody: string;
    headers: Record<string, string | string[] | undefined>;
    parsedBody: Record<string, any>;
  }): VerifiedPaymentWebhookEvent;
}


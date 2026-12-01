import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import {
  SAAS_CATALOG_CONFIG,
  SaasQuoteInput,
  computeAuthoritativeQuote,
} from './saas-catalog.config';
import {
  CalculateQuoteDto,
  ContactSalesDto,
  CreateCheckoutSessionDto,
  CreateRegistrationIntentDto,
} from './dto/saas.dto';

interface CheckoutTokenPayload {
  sessionId: string;
  intent: 'trial' | 'buy' | 'contact';
  input: SaasQuoteInput;
  quoteDigest: string;
  iat: number;
  exp: number;
}

@Injectable()
export class SaasService {
  private readonly sessionCache = new Map<
    string,
    { payload: CheckoutTokenPayload; token: string }
  >();
  private readonly sessionTtlMs = 30 * 60 * 1000;

  constructor(private readonly configService: ConfigService) {}

  private getSigningSecret(): string {
    return (
      this.configService.get<string>('SAAS_CHECKOUT_SECRET') ||
      this.configService.get<string>('JWT_SECRET') ||
      'gmark-phase2-local-checkout-signing-key'
    );
  }

  private signPayload(payload: CheckoutTokenPayload): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.getSigningSecret())
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  private verifyToken(token: string): CheckoutTokenPayload {
    const parts = token.split('.');
    if (parts.length !== 2) {
      throw new UnauthorizedException('Invalid checkout session token format.');
    }
    const [encoded, providedSig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.getSigningSecret())
      .update(encoded)
      .digest('base64url');

    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Invalid checkout session signature.');
    }

    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as CheckoutTokenPayload;
    if (!decoded.exp || decoded.exp < Date.now()) {
      throw new UnauthorizedException('Checkout session has expired. Please re-select products.');
    }
    return decoded;
  }

  getPublicCatalog() {
    return {
      source: 'backend',
      catalog: SAAS_CATALOG_CONFIG,
    };
  }

  calculateQuote(dto: CalculateQuoteDto) {
    return {
      source: 'backend',
      quote: computeAuthoritativeQuote(dto),
    };
  }

  createCheckoutSession(dto: CreateCheckoutSessionDto) {
    const authoritativeQuote = computeAuthoritativeQuote(dto);
    const intent = dto.intent || (authoritativeQuote.isCustomQuote ? 'contact' : 'trial');

    const canonicalInput: SaasQuoteInput = {
      products: authoritativeQuote.combination.products,
      planTier: authoritativeQuote.planTier,
      billingCycle: authoritativeQuote.billingCycle,
      addonCodes: authoritativeQuote.addonCodes,
      extraSeats: authoritativeQuote.extraSeats,
      extraDevices: authoritativeQuote.extraDevices,
      currency: authoritativeQuote.currency.code,
    };

    const quoteDigest = crypto
      .createHash('sha256')
      .update(JSON.stringify(authoritativeQuote))
      .digest('hex')
      .slice(0, 16);

    const now = Date.now();
    const sessionId = `chk_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const payload: CheckoutTokenPayload = {
      sessionId,
      intent,
      input: canonicalInput,
      quoteDigest,
      iat: now,
      exp: now + this.sessionTtlMs,
    };
    const token = this.signPayload(payload);

    if (this.sessionCache.size > 500) {
      const oldestKey = this.sessionCache.keys().next().value;
      if (oldestKey) this.sessionCache.delete(oldestKey);
    }
    this.sessionCache.set(sessionId, { payload, token });

    return {
      source: 'backend',
      sessionId,
      token,
      intent,
      expiresAt: new Date(payload.exp).toISOString(),
      quote: authoritativeQuote,
    };
  }

  getCheckoutSession(idOrToken: string, tokenQuery?: string) {
    let payload: CheckoutTokenPayload | null = null;
    if (tokenQuery) {
      payload = this.verifyToken(tokenQuery);
    } else if (idOrToken.includes('.')) {
      payload = this.verifyToken(idOrToken);
    } else {
      const cached = this.sessionCache.get(idOrToken);
      if (cached && cached.payload.exp >= Date.now()) {
        payload = cached.payload;
      }
    }

    if (!payload) {
      throw new NotFoundException('Checkout session not found or expired.');
    }

    // Recompute authoritative server quote from verified product selection (never cached blindly)
    const recomputedQuote = computeAuthoritativeQuote(payload.input);
    return {
      source: 'backend',
      sessionId: payload.sessionId,
      intent: payload.intent,
      expiresAt: new Date(payload.exp).toISOString(),
      quote: recomputedQuote,
    };
  }

  submitRegistrationIntent(dto: CreateRegistrationIntentDto) {
    let selectionInput: SaasQuoteInput = {
      products: dto.products,
      planTier: dto.planTier,
      billingCycle: dto.billingCycle,
      addonCodes: dto.addonCodes,
      extraSeats: dto.extraSeats,
      extraDevices: dto.extraDevices,
      currency: dto.currency,
    };

    if (dto.checkoutToken) {
      const verified = this.verifyToken(dto.checkoutToken);
      selectionInput = verified.input;
    }

    const authoritativeQuote = computeAuthoritativeQuote(selectionInput);
    const referenceCode = `REQ-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    // Explicit honest readiness status: no fake payment capture or fake tenant provisioning
    return {
      status: 'INTENT_VALIDATED_AWAITING_SAAS_PROVISIONING',
      referenceCode,
      validatedAt: new Date().toISOString(),
      paymentCaptured: false,
      provisioned: false,
      applicant: {
        companyName: dto.companyName.trim(),
        fullName: dto.fullName.trim(),
        workEmail: dto.workEmail.trim().toLowerCase(),
        phone: dto.phone.trim(),
        gstin: dto.gstin ? dto.gstin.trim().toUpperCase() : null,
      },
      intent: dto.intent || 'trial',
      validatedQuote: authoritativeQuote,
      nextActionNote:
        'Configuration and pricing have been validated by the server. Live SaaS payment checkout and multi-product auto-provisioning will activate in the SaaS billing phase. If you need ERP seller onboarding now, proceed via /signup.',
    };
  }

  submitContactSales(dto: ContactSalesDto) {
    let validatedQuote: ReturnType<typeof computeAuthoritativeQuote> | null = null;
    if (dto.checkoutToken) {
      const verified = this.verifyToken(dto.checkoutToken);
      validatedQuote = computeAuthoritativeQuote(verified.input);
    } else if (dto.products && dto.products.length > 0) {
      validatedQuote = computeAuthoritativeQuote({
        products: dto.products,
        planTier: dto.planTier || 'ENTERPRISE',
        billingCycle: dto.billingCycle || 'ANNUAL',
      });
    }

    const inquiryId = `INQ-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    return {
      status: 'INQUIRY_VALIDATED_PENDING_SALES_REVIEW',
      inquiryId,
      submittedAt: new Date().toISOString(),
      companyName: dto.companyName.trim(),
      workEmail: dto.workEmail.trim().toLowerCase(),
      validatedSelection: validatedQuote
        ? {
            combinationCode: validatedQuote.combination.code,
            combinationLabel: validatedQuote.combination.label,
            planTier: validatedQuote.planTier,
            billingCycle: validatedQuote.billingCycle,
          }
        : null,
      nextActionNote:
        'Enterprise inquiry payload has been validated cleanly. Connect CRM/mail dispatch transport in production deployment.',
    };
  }
}


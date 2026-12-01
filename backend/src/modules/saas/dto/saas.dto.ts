import {
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import type {
  SaasBillingCycle,
  SaasCurrencyCode,
  SaasPlanTier,
  SaasProductCode,
} from '../saas-catalog.config';

const VALID_PRODUCTS: SaasProductCode[] = ['ERP', 'CMMS', 'IOT_SCADA'];
const VALID_CYCLES: SaasBillingCycle[] = ['MONTHLY', 'ANNUAL'];
const VALID_TIERS: SaasPlanTier[] = ['FREE_TRIAL', 'STANDARD', 'GROWTH', 'ENTERPRISE'];
const VALID_CURRENCIES: SaasCurrencyCode[] = ['INR', 'USD'];
const VALID_INTENTS = ['trial', 'buy', 'contact'] as const;

export class CalculateQuoteDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsIn(VALID_PRODUCTS, { each: true })
  products: SaasProductCode[];

  @IsOptional()
  @IsIn(VALID_TIERS)
  planTier?: SaasPlanTier;

  @IsOptional()
  @IsIn(VALID_CYCLES)
  billingCycle?: SaasBillingCycle;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  addonCodes?: string[];

  @IsOptional()
  @IsInt()
  @Min(0)
  extraSeats?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  extraDevices?: number;

  @IsOptional()
  @IsIn(VALID_CURRENCIES)
  currency?: SaasCurrencyCode;
}

export class CreateCheckoutSessionDto extends CalculateQuoteDto {
  @IsOptional()
  @IsIn(VALID_INTENTS)
  intent?: (typeof VALID_INTENTS)[number];
}

export class CreateRegistrationIntentDto extends CalculateQuoteDto {
  @IsOptional()
  @IsIn(VALID_INTENTS)
  intent?: (typeof VALID_INTENTS)[number];

  @IsOptional()
  @IsString()
  checkoutToken?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  companyName: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fullName: string;

  @IsEmail()
  workEmail: string;

  @IsString()
  @Matches(/^[0-9+\-\s()]{7,20}$/, {
    message: 'Enter a valid contact phone number (7-20 digits).',
  })
  phone: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  gstin?: string;
}

export class ContactSalesDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fullName: string;

  @IsEmail()
  workEmail: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  companyName: string;

  @IsOptional()
  @IsString()
  @MaxLength(25)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  teamSize?: string;

  @IsOptional()
  @IsArray()
  @IsIn(VALID_PRODUCTS, { each: true })
  products?: SaasProductCode[];

  @IsOptional()
  @IsIn(VALID_TIERS)
  planTier?: SaasPlanTier;

  @IsOptional()
  @IsIn(VALID_CYCLES)
  billingCycle?: SaasBillingCycle;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  inquiryNotes: string;

  @IsOptional()
  @IsString()
  checkoutToken?: string;
}


import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type {
  SaasBillingCycle,
  SaasMembershipRole,
  SaasProductCode,
  SaasSubscriptionStatus,
} from '@prisma/client';

const PRODUCTS: SaasProductCode[] = ['ERP', 'CMMS', 'IOT_SCADA'];
const CYCLES: SaasBillingCycle[] = ['MONTHLY', 'ANNUAL', 'CUSTOM'];
const TIERS = ['FREE_TRIAL', 'STANDARD', 'GROWTH', 'ENTERPRISE'] as const;
const CURRENCIES = ['INR', 'USD'] as const;
const INVITABLE_ROLES: SaasMembershipRole[] = ['OWNER', 'ADMIN', 'BILLING_MANAGER', 'MEMBER', 'VIEWER'];
const SUB_STATUSES: SaasSubscriptionStatus[] = [
  'PENDING',
  'TRIAL',
  'ACTIVE',
  'PAST_DUE',
  'SUSPENDED',
  'CANCELLED',
  'EXPIRED',
];

export class SaasRegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fullName: string;

  // Phone is strictly optional on SaaS registration
  @IsOptional()
  @IsString()
  @Matches(/^[0-9+\-\s()]{7,20}$/, { message: 'Phone must be 7-20 valid characters.' })
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  organizationName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  legalName?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, {
    message: 'Invalid 15-character GSTIN format.',
  })
  gstin?: string;
}

export class SaasLoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  password: string;

  @IsOptional()
  @IsUUID()
  organizationId?: string;
}

export class SaasVerifyEmailDto {
  @IsString()
  @IsNotEmpty()
  token: string;
}

export class SaasResendVerificationDto {
  @IsEmail()
  email: string;
}

export class SaasForgotPasswordDto {
  @IsEmail()
  email: string;
}

export class SaasResetPasswordDto {
  @IsString()
  @IsNotEmpty()
  token: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword: string;
}

export class SaasRefreshTokenDto {
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}

export class SaasSwitchOrgDto {
  @IsUUID()
  targetOrganizationId: string;
}

export class CreateOrganizationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  legalName?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, {
    message: 'Invalid 15-character GSTIN format.',
  })
  gstin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4)
  countryCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;
}

export class InviteMemberDto {
  @IsEmail()
  email: string;

  @IsIn(INVITABLE_ROLES)
  role: SaasMembershipRole;
}

export class AcceptInvitationDto {
  @IsString()
  @IsNotEmpty()
  token: string;
}

export class UpdateMemberRoleDto {
  @IsIn(INVITABLE_ROLES)
  role: SaasMembershipRole;
}

export class StartTrialDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsIn(PRODUCTS, { each: true })
  products: SaasProductCode[];

  @IsOptional()
  @IsIn(['INR', 'USD'])
  currency?: 'INR' | 'USD';
}

export class CreateOrgCheckoutDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsIn(PRODUCTS, { each: true })
  products: SaasProductCode[];

  @IsOptional()
  @IsIn(TIERS)
  planTier?: 'FREE_TRIAL' | 'STANDARD' | 'GROWTH' | 'ENTERPRISE';

  @IsOptional()
  @IsIn(CYCLES)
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
  @IsIn(CURRENCIES)
  currency?: 'INR' | 'USD';

  @IsOptional()
  @IsString()
  @MaxLength(120)
  idempotencyKey?: string;
}

export class RequestPlanChangeDto extends CreateOrgCheckoutDto {
  @IsOptional()
  @IsString()
  @MaxLength(250)
  reason?: string;
}

export class CancelSubscriptionDto {
  @IsOptional()
  @IsBoolean()
  cancelAtPeriodEnd?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  reason?: string;
}

export class UpdateTrialConfigDto {
  @IsBoolean()
  enabled: boolean;

  @IsInt()
  @Min(1)
  durationDays: number;

  @IsBoolean()
  requiresPaymentMethod: boolean;

  @IsInt()
  @Min(1)
  maxSeats: number;

  @IsInt()
  @Min(0)
  maxDevices: number;

  @IsInt()
  @Min(1)
  maxFacilities: number;

  @IsArray()
  @ArrayMinSize(1)
  @IsIn(PRODUCTS, { each: true })
  allowedProducts: SaasProductCode[];
}

export class AdminSubscriptionStatusDto {
  @IsIn(SUB_STATUSES)
  status: SaasSubscriptionStatus;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  reason?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  graceDays?: number;
}

export class SaasLaunchTokenDto {
  @IsUUID()
  organizationId: string;

  @IsIn(PRODUCTS)
  targetProduct: SaasProductCode;
}

export class SaasExchangeErpDto {
  @IsString()
  @IsNotEmpty()
  launchToken: string;
}

export class SaasInternalVerifyLaunchDto {
  @IsString()
  @IsNotEmpty()
  launchToken: string;

  @IsIn(['gmark-erp', 'gmark-iot'])
  expectedAudience: 'gmark-erp' | 'gmark-iot';
}

export class SaasInternalVerifyCredentialsDto {
  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  password: string;
}

export class SaasInternalUpdateProductsDto {
  @IsUUID()
  saasOrganizationId: string;

  @IsEmail()
  actorEmail: string;

  @IsOptional()
  @IsInt()
  erpUserId?: number;

  @IsOptional()
  @IsArray()
  @IsIn(PRODUCTS, { each: true })
  addProducts?: SaasProductCode[];

  @IsOptional()
  @IsArray()
  @IsIn(PRODUCTS, { each: true })
  removeProducts?: SaasProductCode[];
}

export class SaasInternalMintErpLaunchDto {
  @IsUUID()
  saasOrganizationId: string;

  @IsEmail()
  actorEmail: string;

  @IsOptional()
  @IsInt()
  erpUserId?: number;
}

export class SaasUpgradeProductsDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsIn(PRODUCTS, { each: true })
  addProducts: SaasProductCode[];

  @IsOptional()
  @IsIn(TIERS)
  planTier?: 'FREE_TRIAL' | 'STANDARD' | 'GROWTH' | 'ENTERPRISE';

  @IsOptional()
  @IsIn(CYCLES)
  billingCycle?: SaasBillingCycle;

  @IsOptional()
  @IsIn(CURRENCIES)
  currency?: 'INR' | 'USD';

  @IsOptional()
  @IsBoolean()
  confirmTrialUpgrade?: boolean;

  @IsOptional()
  @IsBoolean()
  createCheckout?: boolean;
}

export class SaasUpdateProductAccessDto {
  @IsIn(PRODUCTS)
  productCode: SaasProductCode;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  effectiveModules?: string[];
}


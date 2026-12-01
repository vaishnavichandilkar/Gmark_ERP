import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import type { SaasProductCode, SaasSubscriptionStatus } from '@prisma/client';

const PRODUCTS: SaasProductCode[] = ['ERP', 'CMMS', 'IOT_SCADA'];
const SUB_STATUSES: SaasSubscriptionStatus[] = [
  'PENDING',
  'TRIAL',
  'ACTIVE',
  'PAST_DUE',
  'SUSPENDED',
  'CANCELLED',
  'EXPIRED',
];
const RECONCILE_RESOLUTIONS = [
  'IGNORE',
  'MARK_RECONCILED',
  'ACTIVATE_IF_PAID',
  'REFUND_REQUIRED',
] as const;

export type WebhookReconciliationResolution = (typeof RECONCILE_RESOLUTIONS)[number];

export class AdminQueryOrgsDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @IsIn(SUB_STATUSES)
  status?: SaasSubscriptionStatus;

  @IsOptional()
  @IsIn(PRODUCTS)
  productCode?: SaasProductCode;
}

export class AdminUpdateProductDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(280)
  tagline?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  monthlyPricePaise?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  annualPricePaise?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class AdminUpdatePlanDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  bundleDiscountPct?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  monthlyBasePricePaise?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  annualBasePricePaise?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsBoolean()
  isCustomContactSales?: boolean;
}

export class AdminReconcileWebhookDto {
  @IsIn(RECONCILE_RESOLUTIONS)
  resolution: WebhookReconciliationResolution;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class DowngradeProductsDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsIn(PRODUCTS, { each: true })
  removeProducts: SaasProductCode[];

  @IsOptional()
  @IsString()
  @MaxLength(250)
  reason?: string;
}

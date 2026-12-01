import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { IntegrationEntityType } from '@prisma/client';

export class VerifyTokenDto {
  @ApiProperty({ description: 'ERP JWT access token to verify server-side' })
  @IsString()
  @IsNotEmpty()
  token: string;
}

export class PaginationQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 25, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 25;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;
}

export class InternalTenantPaginationDto extends PaginationQueryDto {
  @ApiProperty({ description: 'Verified ERP root tenant ID' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  tenantId: number;
}

export class CreateIntegrationLinkDto {
  @ApiProperty({ enum: IntegrationEntityType })
  @IsEnum(IntegrationEntityType)
  entityType: IntegrationEntityType;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  erpEntityId: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  cmmsEntityId: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  cmmsTenantId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  externalCode?: string;
}

export class InternalLinkDto extends CreateIntegrationLinkDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  tenantId: number;
}

export class CreateCmmsWorkOrderProxyDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  machineId: number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  problemDescription: string;

  @ApiPropertyOptional({ default: 'MEDIUM' })
  @IsOptional()
  @IsString()
  priority?: string;

  @ApiPropertyOptional({ default: 'Preventive' })
  @IsOptional()
  @IsString()
  maintenanceType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  workInstructions?: string;
}

export class InternalPurchaseOrderItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  productCode: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  productId?: number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  productName: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  hsnCode: string;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  quantity: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  rate: number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uom: string;

  @ApiProperty({ default: 18 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  taxPercent: number;
}

export class CreateInternalPurchaseOrderDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  tenantId: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  supplierId: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  workOrderId: number;

  @ApiPropertyOptional({ default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  creditDays?: number = 30;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  expiryDate: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  costCentreId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  departmentId?: number;

  @ApiProperty({ type: [InternalPurchaseOrderItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InternalPurchaseOrderItemDto)
  items: InternalPurchaseOrderItemDto[];
}

export class RecordInventoryIssueDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  tenantId: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  workOrderId: number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  woNumber: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  erpProductId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sparePartId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  partCode?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  partName: string;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  quantity: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitCost?: number = 0;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  machineName?: string;
}

export class SyncRoleModuleItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  moduleId: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  canView?: boolean = false;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  canCreate?: boolean = false;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  canEdit?: boolean = false;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  canDelete?: boolean = false;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  canImport?: boolean = false;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  canExport?: boolean = false;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  canPrint?: boolean = false;
}

export class SyncRoleEmployeeRefDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  employeeCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fullName?: string;
}

export class SyncRolePermissionsDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  tenantId: number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  roleName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  previousRoleName?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean = true;

  @ApiPropertyOptional({ enum: ['UPSERT', 'DELETE'], default: 'UPSERT' })
  @IsOptional()
  @IsIn(['UPSERT', 'DELETE'])
  action?: 'UPSERT' | 'DELETE' = 'UPSERT';

  @ApiPropertyOptional({ type: [SyncRoleModuleItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SyncRoleModuleItemDto)
  modules?: SyncRoleModuleItemDto[];

  @ApiPropertyOptional({ type: [SyncRoleEmployeeRefDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SyncRoleEmployeeRefDto)
  assignedEmployees?: SyncRoleEmployeeRefDto[];

  @ApiPropertyOptional({ type: [SyncRoleEmployeeRefDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SyncRoleEmployeeRefDto)
  removedEmployees?: SyncRoleEmployeeRefDto[];
}

export class SyncExternalEmployeeDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  tenantId: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  erpEmployeeId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  cmmsEmployeeId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  employeeCode?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mobileNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  officialEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  personalEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dateOfJoining?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dateOfBirth?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  designation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  salaryPayout?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reportingTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  shiftTiming?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bloodGroup?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gender?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  employmentType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  paymentMode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  emergencyName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  emergencyMobile?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  aadhaarNo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  aadhaarDocUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  panNo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  panDocUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  esicNo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  esicDocUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  uanNo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  uanDocUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bankName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accountNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ifscCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  branch?: string;
}


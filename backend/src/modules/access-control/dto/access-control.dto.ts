import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ModulePermissionItemDto {
  @ApiProperty({
    description: 'UUID of the module from modules_master',
    example: 'b2b4a5e4-2c13-4b9b-8f8a-1c3e2b7d9a10',
  })
  @IsUUID()
  moduleId: string;

  @ApiProperty({ description: 'Permission to create records', default: false })
  @IsBoolean()
  canAdd: boolean;

  @ApiProperty({ description: 'Permission to update records', default: false })
  @IsBoolean()
  canEdit: boolean;

  @ApiProperty({ description: 'Permission to delete records', default: false })
  @IsBoolean()
  canDelete: boolean;

  @ApiProperty({ description: 'Permission to view/read records', default: false })
  @IsBoolean()
  canView: boolean;

  @ApiProperty({ description: 'Permission to print PDF/hardcopy', default: false })
  @IsBoolean()
  canPrint: boolean;

  @ApiProperty({ description: 'Permission to bulk import CSV/Excel', default: false })
  @IsBoolean()
  canImport: boolean;

  @ApiProperty({ description: 'Permission to export CSV/Excel/PDF', default: false })
  @IsBoolean()
  canExport: boolean;
}

export class SaveEmployeePermissionsDto {
  @ApiProperty({
    type: [ModulePermissionItemDto],
    description: 'Array of per-module permissions to upsert transactionally',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ModulePermissionItemDto)
  permissions: ModulePermissionItemDto[];
}

export class ToggleUserAccessStatusDto {
  @ApiProperty({
    description: 'Target active status for employee access',
    example: false,
  })
  @IsBoolean()
  isActive: boolean;
}

export enum AccessUserStatusFilter {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

export class GetAccessUsersQueryDto {
  @ApiPropertyOptional({
    enum: AccessUserStatusFilter,
    default: AccessUserStatusFilter.ACTIVE,
  })
  @IsOptional()
  @IsEnum(AccessUserStatusFilter)
  status?: AccessUserStatusFilter;

  @ApiPropertyOptional({ description: 'Search by employee name, code, or vertical' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 20;
}

export class GetEmployeesDropdownQueryDto {
  @ApiPropertyOptional({ default: 'ACTIVE' })
  @IsOptional()
  @IsString()
  status?: string = 'ACTIVE';

  @ApiPropertyOptional({ description: 'Filter employees by name/code/department' })
  @IsOptional()
  @IsString()
  search?: string;
}

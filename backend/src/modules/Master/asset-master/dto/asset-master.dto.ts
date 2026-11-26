import { IsNotEmpty, IsString, IsOptional, IsNumber, IsEnum, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { MasterStatus } from '@prisma/client';
import { Type } from 'class-transformer';

export class CreateAssetDto {
    @ApiPropertyOptional({ example: 'Tangible', enum: ['Tangible', 'Intangible'], description: 'Asset Type (Tangible / Intangible)' })
    @IsString()
    @IsIn(['Tangible', 'Intangible'], { message: 'Asset Type must be Tangible or Intangible' })
    @IsOptional()
    assetType?: string;

    @ApiProperty({ example: 'Dell Laptop 5420', description: 'Asset Name' })
    @IsString()
    @IsNotEmpty()
    assetName: string;

    @ApiPropertyOptional({ example: 1, description: 'Cost Centre ID (CostCentreMaster)' })
    @IsNumber()
    @Type(() => Number)
    @IsOptional()
    costCentreId?: number;

    @ApiProperty({ example: 1, description: 'Owner ID (EmployeeMaster)' })
    @IsNumber()
    @Type(() => Number)
    @IsNotEmpty()
    ownerId: number;

    @ApiProperty({ example: 1, description: 'Department ID (DepartmentMaster)' })
    @IsNumber()
    @Type(() => Number)
    @IsNotEmpty()
    departmentId: number;

    @ApiProperty({ example: 'Dell', description: 'Make / Brand' })
    @IsString()
    @IsNotEmpty()
    make: string;

    @ApiProperty({ example: 'Latitude 5420', description: 'Model' })
    @IsString()
    @IsNotEmpty()
    model: string;

    @ApiProperty({ example: 1, description: 'UOM ID (UnitMaster)' })
    @IsNumber()
    @Type(() => Number)
    @IsNotEmpty()
    uomId: number;

    @ApiProperty({ example: '84713010', description: 'HSN Code' })
    @IsString()
    @IsNotEmpty()
    hsnCode: string;

    @ApiPropertyOptional({ example: 'uuid', description: 'HSN Master UUID' })
    @IsString()
    @IsOptional()
    hsnMasterId?: string;

    @ApiPropertyOptional({ example: 18, description: 'Tax Rate %' })
    @IsNumber()
    @Type(() => Number)
    @IsOptional()
    taxRate?: number;

    @ApiPropertyOptional({ example: 'Primary office workstation', description: 'Asset Description' })
    @IsString()
    @IsOptional()
    description?: string;
}

export class UpdateAssetDto extends PartialType(CreateAssetDto) {
    @ApiPropertyOptional({ enum: MasterStatus, example: 'ACTIVE' })
    @IsEnum(MasterStatus)
    @IsOptional()
    status?: MasterStatus;
}

export class AssetQueryDto {
    @ApiPropertyOptional({ example: 1 })
    @IsOptional()
    @Type(() => Number)
    page?: number = 1;

    @ApiPropertyOptional({ example: 15 })
    @IsOptional()
    @Type(() => Number)
    limit?: number = 15;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    search?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @Type(() => Number)
    ownerId?: number;

    @ApiPropertyOptional()
    @IsOptional()
    @Type(() => Number)
    departmentId?: number;

    @ApiPropertyOptional()
    @IsOptional()
    @Type(() => Number)
    uomId?: number;

    @ApiPropertyOptional({ enum: MasterStatus })
    @IsOptional()
    @IsString()
    status?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    assetName?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    make?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    model?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    hsnCode?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    assetType?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @Type(() => Number)
    costCentreId?: number;
}

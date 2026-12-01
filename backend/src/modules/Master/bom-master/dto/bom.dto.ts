import { IsString, IsNotEmpty, IsNumber, IsOptional, IsArray, ValidateNested, Min, IsEnum } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { MasterStatus } from '@prisma/client';

export class CreateBomItemDto {
    @ApiProperty({ description: 'Component Product ID' })
    @IsNumber()
    @IsNotEmpty()
    productId: number;

    @ApiProperty({ description: 'Component Product Name' })
    @IsString()
    @IsNotEmpty()
    productName: string;

    @ApiProperty({ description: 'Component Quantity' })
    @IsNumber()
    @Min(0.0001, { message: 'Quantity must be greater than 0' })
    quantity: number;

    @ApiProperty({ description: 'Component Rate' })
    @IsNumber()
    @Min(0, { message: 'Rate cannot be negative' })
    rate: number;

    @ApiProperty({ description: 'Component Amount (Qty x Rate)' })
    @IsNumber()
    @Min(0, { message: 'Amount cannot be negative' })
    amount: number;

    @ApiProperty({ description: 'Component Description' })
    @IsString()
    @IsNotEmpty({ message: 'Description is required' })
    description: string;

    @ApiProperty({ required: false, description: 'Unit of Measurement' })
    @IsString()
    @IsOptional()
    uom?: string;
}

export class CreateBomDto {
    @ApiProperty({ description: 'BOM Date' })
    @IsNotEmpty()
    bomDate: string;

    @ApiProperty({ required: false, description: 'BOM Number (system generated if omitted)' })
    @IsString()
    @IsOptional()
    bomNumber?: string;

    @ApiProperty({ description: 'Main Finished Product ID' })
    @IsNumber()
    @IsNotEmpty()
    productId: number;

    @ApiProperty({ description: 'Output Quantity of Finished Product' })
    @IsNumber()
    @Min(0.0001, { message: 'Main product quantity must be greater than 0' })
    quantity: number;

    @ApiProperty({ required: false, description: 'Optional overall BOM remarks or description' })
    @IsString()
    @IsOptional()
    description?: string;

    @ApiProperty({ type: [CreateBomItemDto], description: 'List of component items' })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => CreateBomItemDto)
    items: CreateBomItemDto[];
}

export class UpdateBomDto {
    @ApiProperty({ required: false, description: 'BOM Date' })
    @IsOptional()
    bomDate?: string;

    @ApiProperty({ required: false, description: 'Main Finished Product ID' })
    @IsOptional()
    productId?: number;

    @ApiProperty({ required: false, description: 'Output Quantity of Finished Product' })
    @IsNumber()
    @Min(0.0001, { message: 'Main product quantity must be greater than 0' })
    @IsOptional()
    quantity?: number;

    @ApiProperty({ required: false, description: 'Optional overall BOM remarks or description' })
    @IsString()
    @IsOptional()
    description?: string;

    @ApiProperty({ required: false, enum: MasterStatus })
    @IsEnum(MasterStatus)
    @IsOptional()
    status?: MasterStatus;

    @ApiProperty({ type: [CreateBomItemDto], required: false, description: 'List of component items' })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => CreateBomItemDto)
    @IsOptional()
    items?: CreateBomItemDto[];
}

export class QueryBomDto {
    @ApiProperty({ required: false })
    @IsOptional()
    search?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    page?: number;

    @ApiProperty({ required: false })
    @IsOptional()
    limit?: number;

    @ApiProperty({ required: false, enum: MasterStatus })
    @IsOptional()
    status?: MasterStatus;
}

import { IsString, IsNotEmpty, IsNumber, IsOptional, IsArray, ValidateNested, Min, IsEnum } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { MasterStatus } from '@prisma/client';

export class CreateBomTransactionFinishedItemDto {
    @ApiProperty({ required: false, description: 'Finished Good Product ID' })
    @IsNumber()
    @IsOptional()
    productId?: number;

    @ApiProperty({ required: false, description: 'BOM Master ID if selected' })
    @IsNumber()
    @IsOptional()
    bomId?: number;

    @ApiProperty({ required: false, description: 'BOM Number' })
    @IsString()
    @IsOptional()
    bomNumber?: string;

    @ApiProperty({ description: 'Finished Good Output Quantity' })
    @IsNumber()
    @Min(0.0001, { message: 'Quantity must be greater than 0' })
    bomQuantity: number;

    @ApiProperty({ required: false, description: 'Units' })
    @IsString()
    @IsOptional()
    units?: string;

    @ApiProperty({ required: false, description: 'Current stock of finished good' })
    @IsNumber()
    @IsOptional()
    currentStock?: number;

    @ApiProperty({ description: 'Rate of finished good' })
    @IsNumber()
    @Min(0, { message: 'Rate cannot be negative' })
    rate: number;

    @ApiProperty({ description: 'Net Amount for finished good' })
    @IsNumber()
    @Min(0, { message: 'Net amount cannot be negative' })
    netAmount: number;

    @ApiProperty({ required: false, description: 'Print description / remarks' })
    @IsString()
    @IsOptional()
    printDescription?: string;
}

export class CreateBomTransactionRawItemDto {
    @ApiProperty({ required: false, description: 'Raw Material Product ID' })
    @IsNumber()
    @IsOptional()
    productId?: number;

    @ApiProperty({ required: false, description: 'Alias for Raw Material Product ID' })
    @IsNumber()
    @IsOptional()
    rawProductId?: number;

    @ApiProperty({ required: false, description: 'Raw Material Product Name' })
    @IsString()
    @IsOptional()
    productName?: string;

    @ApiProperty({ description: 'BOM Required Quantity based on Finished Good quantity' })
    @IsNumber()
    @Min(0, { message: 'BOM Quantity cannot be negative' })
    bomQuantity: number;

    @ApiProperty({ description: 'Actual consumed raw material quantity' })
    @IsNumber()
    @Min(0.0001, { message: 'Actual Quantity must be greater than 0' })
    actualQuantity: number;

    @ApiProperty({ required: false, description: 'Unit of Measurement' })
    @IsString()
    @IsOptional()
    units?: string;

    @ApiProperty({ required: false, description: 'Current stock of raw material' })
    @IsNumber()
    @IsOptional()
    currentStock?: number;

    @ApiProperty({ description: 'Raw material rate' })
    @IsNumber()
    @Min(0, { message: 'Rate cannot be negative' })
    rate: number;

    @ApiProperty({ description: 'Net amount (Actual Quantity x Rate)' })
    @IsNumber()
    @Min(0, { message: 'Net amount cannot be negative' })
    netAmount: number;

    @ApiProperty({ required: false, description: 'Print description / remarks' })
    @IsString()
    @IsOptional()
    printDescription?: string;
}

export class CreateBomTransactionDto {
    @ApiProperty({ required: false, description: 'Transaction Number (auto-generated if omitted)' })
    @IsString()
    @IsOptional()
    transactionNumber?: string;

    @ApiProperty({ description: 'Booking Date' })
    @IsNotEmpty()
    bookingDate: string;

    @ApiProperty({ description: 'Transaction Date' })
    @IsNotEmpty()
    transactionDate: string;

    @ApiProperty({ required: false, description: 'Finished Good Product ID' })
    @IsNumber()
    @IsOptional()
    productId?: number;

    @ApiProperty({ required: false, description: 'Alias for Finished Good Product ID' })
    @IsNumber()
    @IsOptional()
    finishedProductId?: number;

    @ApiProperty({ required: false, description: 'BOM Master ID if selected' })
    @IsNumber()
    @IsOptional()
    bomId?: number;

    @ApiProperty({ required: false, description: 'Alias for BOM Master ID' })
    @IsNumber()
    @IsOptional()
    billOfMaterialId?: number;

    @ApiProperty({ description: 'Finished Good Output Quantity' })
    @IsNumber()
    @Min(0.0001, { message: 'BOM Quantity must be greater than 0' })
    bomQuantity: number;

    @ApiProperty({ required: false, description: 'Units' })
    @IsString()
    @IsOptional()
    units?: string;

    @ApiProperty({ required: false, description: 'Current stock of finished good' })
    @IsNumber()
    @IsOptional()
    currentStock?: number;

    @ApiProperty({ description: 'Rate of finished good' })
    @IsNumber()
    @Min(0, { message: 'Rate cannot be negative' })
    rate: number;

    @ApiProperty({ description: 'Net Amount for finished goods' })
    @IsNumber()
    @Min(0, { message: 'Net amount cannot be negative' })
    netAmount: number;

    @ApiProperty({ required: false, description: 'Print description / remarks' })
    @IsString()
    @IsOptional()
    printDescription?: string;

    @ApiProperty({ required: false, enum: MasterStatus })
    @IsEnum(MasterStatus)
    @IsOptional()
    status?: MasterStatus;

    @ApiProperty({ required: false, description: 'Remarks' })
    @IsString()
    @IsOptional()
    remarks?: string;

    @ApiProperty({ type: [CreateBomTransactionFinishedItemDto], required: false, description: 'Finished Goods Items' })
    @IsArray()
    @IsOptional()
    @ValidateNested({ each: true })
    @Type(() => CreateBomTransactionFinishedItemDto)
    finishedItems?: CreateBomTransactionFinishedItemDto[];

    @ApiProperty({ required: false, description: 'Alias for Finished Goods Items' })
    @IsArray()
    @IsOptional()
    finishedGoods?: any[];

    @ApiProperty({ type: [CreateBomTransactionRawItemDto], required: false, description: 'Raw Material Component Items' })
    @IsArray()
    @IsOptional()
    @ValidateNested({ each: true })
    @Type(() => CreateBomTransactionRawItemDto)
    rawItems?: CreateBomTransactionRawItemDto[];

    @ApiProperty({ required: false, description: 'Alias for Raw Material Component Items' })
    @IsArray()
    @IsOptional()
    rawMaterials?: any[];
}

export class UpdateBomTransactionDto {
    @ApiProperty({ required: false, description: 'Booking Date' })
    @IsOptional()
    bookingDate?: string;

    @ApiProperty({ required: false, description: 'Transaction Date' })
    @IsOptional()
    transactionDate?: string;

    @ApiProperty({ required: false, description: 'Finished Good Product ID' })
    @IsOptional()
    productId?: number;

    @ApiProperty({ required: false, description: 'BOM Master ID' })
    @IsOptional()
    bomId?: number;

    @ApiProperty({ required: false, description: 'Finished Good Output Quantity' })
    @IsNumber()
    @Min(0.0001, { message: 'BOM Quantity must be greater than 0' })
    @IsOptional()
    bomQuantity?: number;

    @ApiProperty({ required: false, description: 'Units' })
    @IsString()
    @IsOptional()
    units?: string;

    @ApiProperty({ required: false, description: 'Current stock' })
    @IsNumber()
    @IsOptional()
    currentStock?: number;

    @ApiProperty({ required: false, description: 'Rate' })
    @IsNumber()
    @Min(0, { message: 'Rate cannot be negative' })
    @IsOptional()
    rate?: number;

    @ApiProperty({ required: false, description: 'Net Amount' })
    @IsNumber()
    @Min(0, { message: 'Net amount cannot be negative' })
    @IsOptional()
    netAmount?: number;

    @ApiProperty({ required: false, description: 'Print description' })
    @IsString()
    @IsOptional()
    printDescription?: string;

    @ApiProperty({ required: false, enum: MasterStatus })
    @IsEnum(MasterStatus)
    @IsOptional()
    status?: MasterStatus;

    @ApiProperty({ type: [CreateBomTransactionFinishedItemDto], required: false, description: 'Finished Goods items' })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => CreateBomTransactionFinishedItemDto)
    @IsOptional()
    finishedItems?: CreateBomTransactionFinishedItemDto[];

    @ApiProperty({ type: [CreateBomTransactionRawItemDto], required: false, description: 'Raw Material items' })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => CreateBomTransactionRawItemDto)
    @IsOptional()
    rawItems?: CreateBomTransactionRawItemDto[];
}

export class QueryBomTransactionDto {
    @ApiProperty({ required: false, default: 1 })
    @IsOptional()
    page?: number;

    @ApiProperty({ required: false, default: 10 })
    @IsOptional()
    limit?: number;

    @ApiProperty({ required: false })
    @IsOptional()
    search?: string;

    @ApiProperty({ required: false, enum: MasterStatus })
    @IsOptional()
    status?: MasterStatus;
}


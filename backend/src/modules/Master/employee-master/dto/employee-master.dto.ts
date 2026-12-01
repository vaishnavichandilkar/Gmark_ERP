import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, IsNumber, Min, ValidateIf } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';

export class CreateEmployeeDto {
    @ApiPropertyOptional({ example: 'EMP-0001' })
    @IsOptional()
    @IsString()
    employeeCode?: string;

    @ApiProperty({ example: 'John Doe' })
    @IsString()
    @IsNotEmpty()
    name: string;

    @ApiPropertyOptional({ example: '123 Main Street, Pune' })
    @IsOptional()
    @IsString()
    address?: string;

    @ApiPropertyOptional({ example: '9876543210' })
    @IsOptional()
    @IsString()
    mobileNo?: string;

    @ApiPropertyOptional({ example: 'IT' })
    @IsOptional()
    @IsString()
    department?: string;

    @ApiPropertyOptional({ example: 'john.doe@personal.com' })
    @IsOptional()
    @ValidateIf((o) => o.personalEmail && o.personalEmail.trim() !== '')
    @IsEmail()
    personalEmail?: string;

    @ApiPropertyOptional({ example: 'john.doe@company.com' })
    @IsOptional()
    @ValidateIf((o) => o.companyEmail && o.companyEmail.trim() !== '')
    @IsEmail()
    companyEmail?: string;

    @ApiPropertyOptional({ example: 'Day Shift (9 AM - 6 PM)' })
    @IsOptional()
    @IsString()
    shiftTiming?: string;

    @ApiPropertyOptional({ example: '2024-01-15' })
    @IsOptional()
    @IsString()
    dateOfJoining?: string;

    @ApiPropertyOptional({ example: '1995-05-20' })
    @IsOptional()
    @IsString()
    dob?: string;

    @ApiPropertyOptional({ example: 'O+' })
    @IsOptional()
    @IsString()
    bloodGroup?: string;

    @ApiPropertyOptional({ example: 'Software Engineer' })
    @IsOptional()
    @IsString()
    designation?: string;

    @ApiPropertyOptional({ example: 'Male' })
    @IsOptional()
    @IsString()
    gender?: string;

    @ApiPropertyOptional({ example: 'On-roll' })
    @IsOptional()
    @IsString()
    employmentType?: string;

    @ApiPropertyOptional({ example: 1 })
    @IsOptional()
    @Type(() => Number)
    reportingToId?: number;

    @ApiPropertyOptional({ example: 75000 })
    @IsOptional()
    @Type(() => Number)
    salaryAmount?: number;

    @ApiPropertyOptional({ example: 'Net Banking' })
    @IsOptional()
    @IsString()
    paymentMode?: string;

    // Emergency Contact
    @ApiPropertyOptional({ example: 'Jane Doe' })
    @IsOptional()
    @IsString()
    emergencyName?: string;

    @ApiPropertyOptional({ example: '9123456789' })
    @IsOptional()
    @IsString()
    emergencyMobile?: string;

    // Documents info
    @ApiPropertyOptional({ example: '1234 5678 9012' })
    @IsOptional()
    @IsString()
    aadhaarNo?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    aadhaarDocUrl?: string;

    @ApiPropertyOptional({ example: 'ABCDE1234F' })
    @IsOptional()
    @IsString()
    panNo?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    panDocUrl?: string;

    @ApiPropertyOptional({ example: '1234567890' })
    @IsOptional()
    @IsString()
    esicNo?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    esicDocUrl?: string;

    @ApiPropertyOptional({ example: '100900800700' })
    @IsOptional()
    @IsString()
    uanNo?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    uanDocUrl?: string;

    // Bank Details
    @ApiPropertyOptional({ example: 'HDFC Bank' })
    @IsOptional()
    @IsString()
    bankName?: string;

    @ApiPropertyOptional({ example: '1234567890' })
    @IsOptional()
    @IsString()
    accountNumber?: string;

    @ApiPropertyOptional({ example: 'HDFC0001234' })
    @IsOptional()
    @IsString()
    ifscCode?: string;

    @ApiPropertyOptional({ example: 'Main Branch' })
    @IsOptional()
    @IsString()
    branch?: string;
}

export class UpdateEmployeeDto extends PartialType(CreateEmployeeDto) { }

export class UpdateEmployeeStatusDto {
    @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'], example: 'INACTIVE' })
    @IsOptional()
    @IsIn(['ACTIVE', 'INACTIVE'])
    status?: 'ACTIVE' | 'INACTIVE';
}

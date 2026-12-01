import {
    Body,
    Controller,
    Get,
    Param,
    Post,
    Put,
    Delete,
    ParseIntPipe,
    UseGuards,
    Request,
    Query
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { BomTransactionService } from '../services/bom-transaction.service';
import { CreateBomTransactionDto, UpdateBomTransactionDto, QueryBomTransactionDto } from '../dto/bom-transaction.dto';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard';

@ApiTags('BOM Transaction')
@Controller('bom-transactions')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class BomTransactionController {
    constructor(private readonly service: BomTransactionService) {}

    @Post()
    @ApiOperation({ summary: 'Create a new BOM Transaction' })
    @ApiResponse({ status: 201, description: 'BOM Transaction created successfully' })
    async createTransaction(@Request() req, @Body() dto: CreateBomTransactionDto) {
        return this.service.createTransaction(req.user.userId, dto);
    }

    @Get('generate-number')
    @ApiOperation({ summary: 'Generate next sequential BOM Transaction number' })
    @ApiResponse({ status: 200, description: 'Transaction number generated' })
    async generateNumber(@Request() req) {
        const transactionNumber = await this.service.generateNextTransactionNumber(req.user.userId);
        return { transactionNumber };
    }

    @Get('stock-details')
    @ApiOperation({ summary: 'Get available current stock for product IDs' })
    @ApiQuery({ name: 'productIds', required: true, type: String, description: 'Comma separated product IDs' })
    async getProductStockDetails(@Request() req, @Query('productIds') productIdsStr: string) {
        const ids = (productIdsStr || '').split(',').map(s => Number(s.trim())).filter(n => !isNaN(n) && n > 0);
        return this.service.getProductStockDetails(req.user.userId, ids);
    }

    @Get()
    @ApiOperation({ summary: 'List all BOM transactions' })
    @ApiResponse({ status: 200, description: 'List of transactions' })
    async getTransactions(@Request() req, @Query() query: QueryBomTransactionDto) {
        return this.service.getTransactions(req.user.userId, query);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get single BOM transaction by ID' })
    @ApiResponse({ status: 200, description: 'Transaction details' })
    async getTransactionById(@Request() req, @Param('id', ParseIntPipe) id: number) {
        return this.service.getTransactionById(req.user.userId, id);
    }

    @Put(':id')
    @ApiOperation({ summary: 'Update an existing BOM transaction' })
    @ApiResponse({ status: 200, description: 'Transaction updated successfully' })
    async updateTransaction(
        @Request() req,
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: UpdateBomTransactionDto
    ) {
        return this.service.updateTransaction(req.user.userId, id, dto);
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Delete a BOM transaction' })
    @ApiResponse({ status: 200, description: 'Transaction deleted successfully' })
    async deleteTransaction(@Request() req, @Param('id', ParseIntPipe) id: number) {
        return this.service.deleteTransaction(req.user.userId, id);
    }
}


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
import { BomMasterService } from '../services/bom-master.service';
import { CreateBomDto, UpdateBomDto, QueryBomDto } from '../dto/bom.dto';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard';

@ApiTags('BOM Master')
@Controller('bom')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class BomMasterController {
    constructor(private readonly service: BomMasterService) {}

    @Post()
    @ApiOperation({ summary: 'Create a new Bill of Materials (BOM)' })
    @ApiResponse({ status: 201, description: 'BOM created successfully' })
    async createBom(@Request() req, @Body() dto: CreateBomDto) {
        return this.service.createBom(req.user.userId, dto);
    }

    @Get('generate-number')
    @ApiOperation({ summary: 'Generate the next sequential BOM number (BOM0001, BOM0002...)' })
    @ApiResponse({ status: 200, description: 'BOM number generated' })
    async generateNumber(@Request() req) {
        const bomNumber = await this.service.generateNextBomNumber(req.user.userId);
        return { bomNumber };
    }

    @Get()
    @ApiOperation({ summary: 'Get BOM list with pagination, search, and filters' })
    @ApiResponse({ status: 200, description: 'BOM list' })
    @ApiQuery({ name: 'page', required: false, type: Number })
    @ApiQuery({ name: 'limit', required: false, type: Number })
    @ApiQuery({ name: 'search', required: false, type: String })
    @ApiQuery({ name: 'status', required: false, type: String })
    async getBoms(@Request() req, @Query() query: QueryBomDto) {
        return this.service.getBoms(req.user.userId, query);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get single BOM by ID with component items' })
    @ApiResponse({ status: 200, description: 'BOM details' })
    async getBomById(@Request() req, @Param('id', ParseIntPipe) id: number) {
        return this.service.getBomById(req.user.userId, id);
    }

    @Put(':id')
    @ApiOperation({ summary: 'Update an existing BOM' })
    @ApiResponse({ status: 200, description: 'BOM updated successfully' })
    async updateBom(
        @Request() req,
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: UpdateBomDto
    ) {
        return this.service.updateBom(req.user.userId, id, dto);
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Delete a BOM' })
    @ApiResponse({ status: 200, description: 'BOM deleted successfully' })
    async deleteBom(@Request() req, @Param('id', ParseIntPipe) id: number) {
        return this.service.deleteBom(req.user.userId, id);
    }
}

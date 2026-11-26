import {
    Controller,
    Get,
    Post,
    Put,
    Patch,
    Delete,
    Body,
    Param,
    Query,
    ParseIntPipe,
    UseGuards,
    Request,
    Res,
    UploadedFile,
    UseInterceptors
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { Response } from 'express';
import { AssetMasterService } from './asset-master.service';
import { CreateAssetDto, UpdateAssetDto, AssetQueryDto } from './dto/asset-master.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { MasterStatus } from '@prisma/client';

@ApiTags('Asset Master')
@Controller('masters/asset-master')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class AssetMasterController {
    constructor(private readonly assetService: AssetMasterService) { }

    private getUserId(req: any): number {
        const id = req.user?.effectiveAdminId ?? req.user?.userId ?? req.user?.id ?? req.user?.actualUserId;
        return Number(id) || 1;
    }

    @Post()
    @ApiOperation({ summary: 'Create a new Asset' })
    async create(@Request() req, @Body() dto: CreateAssetDto) {
        const userId = this.getUserId(req);
        return this.assetService.create(dto, userId);
    }

    @Get('sample')
    @ApiOperation({ summary: 'Download Sample Excel file for Assets' })
    async downloadSample(@Res() res: Response) {
        const file = await this.assetService.downloadSample();
        res.set({
            'Content-Type': file.mimetype,
            'Content-Disposition': `attachment; filename="${file.filename}"`,
            'Content-Length': file.buffer.length,
        });
        res.send(file.buffer);
    }

    @Get('export')
    @ApiOperation({ summary: 'Export assets list to XLSX or PDF format' })
    @ApiQuery({ name: 'format', required: true, enum: ['xlsx', 'pdf'] })
    @ApiQuery({ name: 'search', required: false, type: String })
    @ApiQuery({ name: 'status', required: false, type: String })
    @ApiQuery({ name: 'assetType', required: false, type: String })
    @ApiQuery({ name: 'costCentreId', required: false, type: Number })
    @ApiQuery({ name: 'departmentId', required: false, type: Number })
    async exportAssets(
        @Request() req,
        @Res() res: Response,
        @Query('format') format: string,
        @Query('search') search?: string,
        @Query('status') status?: string,
        @Query('assetType') assetType?: string,
        @Query('costCentreId') costCentreId?: string,
        @Query('departmentId') departmentId?: string,
    ) {
        const userId = this.getUserId(req);
        const file = await this.assetService.exportAssets(
            format.toLowerCase(),
            { search, status, assetType, costCentreId, departmentId },
            userId
        );
        res.set({
            'Content-Type': file.mimetype,
            'Content-Disposition': `attachment; filename="${file.filename}"`,
            'Content-Length': file.buffer.length,
        });
        res.send(file.buffer);
    }

    @Post('import')
    @ApiOperation({ summary: 'Import Assets from Excel' })
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(FileInterceptor('file'))
    async importAssets(@Request() req, @UploadedFile() file: Express.Multer.File) {
        const userId = this.getUserId(req);
        return this.assetService.importAssets(file, userId);
    }

    @Get('dropdown/employees')
    @ApiOperation({ summary: 'Get active employees for dropdown' })
    async getEmployeesDropdown(@Request() req) {
        const userId = this.getUserId(req);
        return this.assetService.getEmployeesDropdown(userId);
    }

    @Get('dropdown/departments')
    @ApiOperation({ summary: 'Get active departments for dropdown' })
    async getDepartmentsDropdown(@Request() req) {
        const userId = this.getUserId(req);
        return this.assetService.getDepartmentsDropdown(userId);
    }

    @Get('dropdown/cost-centres')
    @ApiOperation({ summary: 'Get active cost centres for dropdown' })
    async getCostCentresDropdown(@Request() req) {
        const userId = this.getUserId(req);
        return this.assetService.getCostCentresDropdown(userId);
    }

    @Get('dropdown/uoms')
    @ApiOperation({ summary: 'Get active UOMs for dropdown' })
    async getUomsDropdown(@Request() req) {
        const userId = this.getUserId(req);
        return this.assetService.getUomsDropdown(userId);
    }

    @Get('dropdown/hsn')
    @ApiOperation({ summary: 'Get active HSN codes for dropdown' })
    async getHsnDropdown(@Request() req) {
        const userId = this.getUserId(req);
        return this.assetService.getHsnDropdown(userId);
    }

    @Get('tax-by-hsn')
    @ApiOperation({ summary: 'Get Tax rate by HSN Code' })
    @ApiQuery({ name: 'hsnCode', required: true, type: String })
    async getTaxByHsn(@Request() req, @Query('hsnCode') hsnCode: string) {
        const userId = this.getUserId(req);
        return this.assetService.getTaxByHsn(hsnCode, userId);
    }

    @Get()
    @ApiOperation({ summary: 'Get Assets list with pagination and filters' })
    async findAll(@Request() req, @Query() query: AssetQueryDto) {
        const userId = this.getUserId(req);
        return this.assetService.findAll(userId, query);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get Asset by ID' })
    async findOne(@Request() req, @Param('id', ParseIntPipe) id: number) {
        const userId = this.getUserId(req);
        return this.assetService.findOne(id, userId);
    }

    @Put(':id')
    @ApiOperation({ summary: 'Update Asset' })
    async update(
        @Request() req,
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: UpdateAssetDto,
    ) {
        const userId = this.getUserId(req);
        return this.assetService.update(id, dto, userId);
    }

    @Patch(':id/status')
    @ApiOperation({ summary: 'Toggle Asset status' })
    async toggleStatus(
        @Request() req,
        @Param('id', ParseIntPipe) id: number,
        @Body('status') status: MasterStatus,
    ) {
        const userId = this.getUserId(req);
        return this.assetService.toggleStatus(id, status, userId);
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Delete Asset' })
    async remove(@Request() req, @Param('id', ParseIntPipe) id: number) {
        const userId = this.getUserId(req);
        return this.assetService.remove(id, userId);
    }
}

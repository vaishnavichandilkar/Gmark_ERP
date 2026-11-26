import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { CreateAssetDto, UpdateAssetDto, AssetQueryDto } from './dto/asset-master.dto';
import { MasterStatus, Prisma } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import * as PDFDocument from 'pdfkit';

@Injectable()
export class AssetMasterService {
    constructor(private readonly prisma: PrismaService) { }

    private readonly defaultInclude = {
        costCentre: { select: { id: true, prefix: true, costCentreName: true } },
        owner: { select: { id: true, employeeCode: true, name: true, department: true } },
        department: { select: { id: true, prefix: true, departmentName: true } },
        uom: { select: { id: true, unit_name: true, gst_uom: true } },
        hsnMaster: { select: { id: true, code: true, taxRate: true, description: true, type: true } },
    };

    private normalizeAssetType(assetType?: string): 'Tangible' | 'Intangible' {
        if (assetType && assetType.trim().toLowerCase() === 'intangible') {
            return 'Intangible';
        }
        return 'Tangible';
    }

    async create(dto: CreateAssetDto, userId: number) {
        const assetType = this.normalizeAssetType(dto.assetType);
        const expectedCodeType = assetType === 'Intangible' ? 'SAC' : 'HSN';
        let taxRate = dto.taxRate;
        let hsnMasterId = dto.hsnMasterId;

        if (hsnMasterId) {
            const byId = await this.prisma.hsnMaster.findFirst({
                where: { id: hsnMasterId }
            });
            if (byId) {
                if (byId.type !== expectedCodeType) {
                    throw new BadRequestException(
                        `Selected ${byId.type} code (${byId.code}) does not match Asset Type "${assetType}". Please select a valid ${expectedCodeType} code.`
                    );
                }
                if (taxRate === undefined || taxRate === null) {
                    taxRate = Number(byId.taxRate);
                }
            }
        }

        if (dto.hsnCode) {
            const hsn = await this.prisma.hsnMaster.findFirst({
                where: {
                    code: dto.hsnCode.trim(),
                    ...(hsnMasterId ? { id: hsnMasterId } : { type: expectedCodeType as any })
                }
            });
            if (hsn) {
                if (taxRate === undefined || taxRate === null) {
                    taxRate = Number(hsn.taxRate);
                }
                if (!hsnMasterId) {
                    hsnMasterId = hsn.id;
                }
            } else if (!hsnMasterId && (taxRate === undefined || taxRate === null)) {
                // Fallback to Hsn system table if present
                const fallbackHsn = await this.prisma.hsn.findFirst({
                    where: { hsnCode: dto.hsnCode.trim() }
                });
                if (fallbackHsn && fallbackHsn.rate !== null && fallbackHsn.rate !== undefined) {
                    taxRate = Number(fallbackHsn.rate);
                } else {
                    taxRate = 0;
                }
            }
        }

        return this.prisma.assetMaster.create({
            data: {
                assetType,
                assetName: dto.assetName.trim(),
                costCentreId: dto.costCentreId ? Number(dto.costCentreId) : null,
                ownerId: dto.ownerId ? Number(dto.ownerId) : null,
                departmentId: dto.departmentId ? Number(dto.departmentId) : null,
                make: dto.make.trim(),
                model: dto.model.trim(),
                uomId: dto.uomId ? Number(dto.uomId) : null,
                hsnCode: dto.hsnCode.trim(),
                hsnMasterId: hsnMasterId || null,
                taxRate: taxRate !== undefined && taxRate !== null ? Number(taxRate) : 0,
                description: dto.description ? dto.description.trim() : null,
                userId,
                status: MasterStatus.ACTIVE,
                isDeleted: false,
            },
            include: this.defaultInclude
        });
    }

    async findAll(userId: number, query: AssetQueryDto) {
        const page = Math.max(1, Number(query.page) || 1);
        const limit = Math.max(1, Number(query.limit) || 15);
        const skip = (page - 1) * limit;

        const where: Prisma.AssetMasterWhereInput = {
            userId,
            isDeleted: false,
        };

        if (query.status) {
            const statusUpper = query.status.toUpperCase();
            if (statusUpper === 'ACTIVE' || statusUpper === 'INACTIVE') {
                where.status = statusUpper as MasterStatus;
            }
        }

        if (query.ownerId) {
            where.ownerId = Number(query.ownerId);
        }

        if (query.departmentId) {
            where.departmentId = Number(query.departmentId);
        }

        if (query.costCentreId) {
            where.costCentreId = Number(query.costCentreId);
        }

        if (query.assetType) {
            where.assetType = { equals: query.assetType.trim(), mode: 'insensitive' };
        }

        if (query.uomId) {
            where.uomId = Number(query.uomId);
        }

        if (query.assetName) {
            where.assetName = { contains: query.assetName.trim(), mode: 'insensitive' };
        }

        if (query.make) {
            where.make = { contains: query.make.trim(), mode: 'insensitive' };
        }

        if (query.model) {
            where.model = { contains: query.model.trim(), mode: 'insensitive' };
        }

        if (query.hsnCode) {
            where.hsnCode = { contains: query.hsnCode.trim(), mode: 'insensitive' };
        }

        if (query.search && query.search.trim()) {
            const s = query.search.trim();
            where.OR = [
                { assetName: { contains: s, mode: 'insensitive' } },
                { assetType: { contains: s, mode: 'insensitive' } },
                { make: { contains: s, mode: 'insensitive' } },
                { model: { contains: s, mode: 'insensitive' } },
                { hsnCode: { contains: s, mode: 'insensitive' } },
                { owner: { name: { contains: s, mode: 'insensitive' } } },
                { department: { departmentName: { contains: s, mode: 'insensitive' } } },
                { costCentre: { costCentreName: { contains: s, mode: 'insensitive' } } },
                { costCentre: { prefix: { contains: s, mode: 'insensitive' } } },
            ];
        }

        const [total, assets] = await Promise.all([
            this.prisma.assetMaster.count({ where }),
            this.prisma.assetMaster.findMany({
                where,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
                include: this.defaultInclude
            })
        ]);

        return {
            assets,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit) || 1,
        };
    }

    async findOne(id: number, userId: number) {
        const asset = await this.prisma.assetMaster.findFirst({
            where: { id, userId, isDeleted: false },
            include: this.defaultInclude
        });

        if (!asset) {
            throw new NotFoundException(`Asset record with ID ${id} not found.`);
        }

        return asset;
    }

    async update(id: number, dto: UpdateAssetDto, userId: number) {
        const existing = await this.findOne(id, userId);

        const resolvedAssetType = dto.assetType !== undefined
            ? this.normalizeAssetType(dto.assetType)
            : this.normalizeAssetType(existing.assetType);
        const expectedCodeType = resolvedAssetType === 'Intangible' ? 'SAC' : 'HSN';

        let taxRate = dto.taxRate;
        let hsnMasterId = dto.hsnMasterId;

        if (hsnMasterId) {
            const byId = await this.prisma.hsnMaster.findFirst({
                where: { id: hsnMasterId }
            });
            if (byId) {
                if (byId.type !== expectedCodeType) {
                    throw new BadRequestException(
                        `Selected ${byId.type} code (${byId.code}) does not match Asset Type "${resolvedAssetType}". Please select a valid ${expectedCodeType} code.`
                    );
                }
                if (taxRate === undefined || taxRate === null) {
                    taxRate = Number(byId.taxRate);
                }
            }
        }

        if (dto.hsnCode && (taxRate === undefined || taxRate === null)) {
            const hsn = await this.prisma.hsnMaster.findFirst({
                where: {
                    code: dto.hsnCode.trim(),
                    ...(hsnMasterId ? { id: hsnMasterId } : { type: expectedCodeType as any })
                }
            });
            if (hsn) {
                taxRate = Number(hsn.taxRate);
                if (!hsnMasterId) hsnMasterId = hsn.id;
            }
        }

        const data: Prisma.AssetMasterUpdateInput = {};

        if (dto.assetType !== undefined) data.assetType = resolvedAssetType;
        if (dto.assetName !== undefined) data.assetName = dto.assetName.trim();
        if (dto.costCentreId !== undefined) {
            data.costCentre = dto.costCentreId ? { connect: { id: Number(dto.costCentreId) } } : { disconnect: true };
        }
        if (dto.ownerId !== undefined) {
            data.owner = dto.ownerId ? { connect: { id: Number(dto.ownerId) } } : { disconnect: true };
        }
        if (dto.departmentId !== undefined) {
            data.department = dto.departmentId ? { connect: { id: Number(dto.departmentId) } } : { disconnect: true };
        }
        if (dto.make !== undefined) data.make = dto.make ? dto.make.trim() : null;
        if (dto.model !== undefined) data.model = dto.model ? dto.model.trim() : null;
        if (dto.uomId !== undefined) {
            data.uom = dto.uomId ? { connect: { id: Number(dto.uomId) } } : { disconnect: true };
        }
        if (dto.hsnCode !== undefined) data.hsnCode = dto.hsnCode.trim();
        if (hsnMasterId !== undefined) {
            data.hsnMaster = hsnMasterId ? { connect: { id: hsnMasterId } } : { disconnect: true };
        }
        if (taxRate !== undefined && taxRate !== null) data.taxRate = Number(taxRate);
        if (dto.description !== undefined) data.description = dto.description ? dto.description.trim() : null;
        if (dto.status !== undefined) data.status = dto.status;

        return this.prisma.assetMaster.update({
            where: { id },
            data,
            include: this.defaultInclude
        });
    }

    async remove(id: number, userId: number) {
        await this.findOne(id, userId);

        return this.prisma.assetMaster.update({
            where: { id },
            data: { isDeleted: true },
        });
    }

    async toggleStatus(id: number, status: MasterStatus, userId: number) {
        await this.findOne(id, userId);

        return this.prisma.assetMaster.update({
            where: { id },
            data: { status },
            include: this.defaultInclude
        });
    }

    // Dropdown helpers
    async getEmployeesDropdown(userId: number) {
        return this.prisma.employeeMaster.findMany({
            where: { userId, status: MasterStatus.ACTIVE },
            select: { id: true, employeeCode: true, name: true, department: true },
            orderBy: { name: 'asc' }
        });
    }

    async getDepartmentsDropdown(userId: number) {
        return this.prisma.departmentMaster.findMany({
            where: { userId, status: MasterStatus.ACTIVE },
            select: { id: true, prefix: true, departmentName: true },
            orderBy: { departmentName: 'asc' }
        });
    }

    async getCostCentresDropdown(userId: number) {
        return this.prisma.costCentreMaster.findMany({
            where: { userId, status: MasterStatus.ACTIVE },
            select: { id: true, prefix: true, costCentreName: true },
            orderBy: { costCentreName: 'asc' }
        });
    }

    async getUomsDropdown(userId: number) {
        return this.prisma.unitMaster.findMany({
            where: {
                OR: [
                    { user_id: userId },
                    { source: 'SYSTEM' }
                ],
                status: 'ACTIVE'
            },
            select: { id: true, unit_name: true, gst_uom: true, full_name_of_measurement: true },
            orderBy: { unit_name: 'asc' }
        });
    }

    async getHsnDropdown(userId: number) {
        return this.prisma.hsnMaster.findMany({
            where: {
                isActive: true,
                OR: [
                    { createdBy: userId },
                    { createdBy: null }
                ]
            },
            select: { id: true, code: true, taxRate: true, description: true, type: true },
            orderBy: { code: 'asc' }
        });
    }

    async getTaxByHsn(hsnCode: string, userId: number) {
        const hsn = await this.prisma.hsnMaster.findFirst({
            where: {
                code: hsnCode,
                isActive: true,
            }
        });

        if (hsn) {
            return {
                hsnCode: hsn.code,
                taxRate: Number(hsn.taxRate),
                description: hsn.description,
                hsnMasterId: hsn.id
            };
        }

        // Fallback check
        const fallback = await this.prisma.hsn.findFirst({
            where: { hsnCode }
        });

        return {
            hsnCode,
            taxRate: fallback?.rate ? Number(fallback.rate) : 0,
            description: fallback?.description || '',
            hsnMasterId: null
        };
    }

    // Export Assets
    async exportAssets(format: string, query: any, userId: number) {
        const where: Prisma.AssetMasterWhereInput = {
            userId,
            isDeleted: false,
        };

        if (query.status) {
            const statusUpper = query.status.toUpperCase();
            if (statusUpper === 'ACTIVE' || statusUpper === 'INACTIVE') {
                where.status = statusUpper as MasterStatus;
            }
        }
        if (query.assetType) {
            where.assetType = { equals: String(query.assetType).trim(), mode: 'insensitive' };
        }
        if (query.costCentreId) {
            where.costCentreId = Number(query.costCentreId);
        }
        if (query.departmentId) {
            where.departmentId = Number(query.departmentId);
        }
        if (query.search && query.search.trim()) {
            const s = query.search.trim();
            where.OR = [
                { assetName: { contains: s, mode: 'insensitive' } },
                { assetType: { contains: s, mode: 'insensitive' } },
                { make: { contains: s, mode: 'insensitive' } },
                { model: { contains: s, mode: 'insensitive' } },
                { hsnCode: { contains: s, mode: 'insensitive' } },
                { owner: { name: { contains: s, mode: 'insensitive' } } },
                { department: { departmentName: { contains: s, mode: 'insensitive' } } },
                { costCentre: { costCentreName: { contains: s, mode: 'insensitive' } } },
                { costCentre: { prefix: { contains: s, mode: 'insensitive' } } },
            ];
        }

        const assets = await this.prisma.assetMaster.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            include: {
                costCentre: true,
                owner: true,
                department: true,
                uom: true,
            }
        });

        if (format === 'xlsx') {
            const workbook = new ExcelJS.Workbook();
            const worksheet = workbook.addWorksheet('Asset Master');

            worksheet.columns = [
                { header: 'ASSET TYPE', key: 'assetType', width: 16 },
                { header: 'ASSET NAME', key: 'assetName', width: 25 },
                { header: 'COST CENTRE', key: 'costCentre', width: 22 },
                { header: 'OWNER', key: 'owner', width: 26 },
                { header: 'VERTICAL', key: 'department', width: 22 },
                { header: 'MAKE', key: 'make', width: 18 },
                { header: 'MODEL', key: 'model', width: 18 },
                { header: 'UOM', key: 'uom', width: 15 },
                { header: 'HSN/SAC CODE', key: 'hsnCode', width: 16 },
                { header: 'TAX %', key: 'taxRate', width: 12 },
                { header: 'STATUS', key: 'status', width: 14 },
                { header: 'DESCRIPTION', key: 'description', width: 30 },
            ];

            // Style Header Row
            const headerRow = worksheet.getRow(1);
            headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            headerRow.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FF073318' }
            };

            assets.forEach(asset => {
                worksheet.addRow({
                    assetType: asset.assetType || 'Tangible',
                    assetName: asset.assetName,
                    costCentre: asset.costCentre ? (asset.costCentre.prefix ? `${asset.costCentre.prefix} - ${asset.costCentre.costCentreName}` : asset.costCentre.costCentreName) : '-',
                    owner: asset.owner ? (asset.owner.employeeCode ? `${asset.owner.name} (${asset.owner.employeeCode})` : asset.owner.name) : '-',
                    department: asset.department?.departmentName || '-',
                    make: asset.make || '-',
                    model: asset.model || '-',
                    uom: asset.uom?.gst_uom || asset.uom?.unit_name || '-',
                    hsnCode: asset.hsnCode,
                    taxRate: `${asset.taxRate}%`,
                    status: asset.status,
                    description: asset.description || '-',
                });
            });

            const buffer = await workbook.xlsx.writeBuffer();
            return {
                buffer: Buffer.from(buffer),
                filename: `asset_master_${Date.now()}.xlsx`,
                mimetype: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            };
        } else {
            // PDF Export
            return new Promise<{ buffer: Buffer; filename: string; mimetype: string }>((resolve, reject) => {
                try {
                    const doc = new PDFDocument({ margin: 30, size: 'A4', layout: 'landscape' });
                    const chunks: Buffer[] = [];

                    doc.on('data', chunk => chunks.push(chunk));
                    doc.on('end', () => {
                        const buffer = Buffer.concat(chunks);
                        resolve({
                            buffer,
                            filename: `asset_master_${Date.now()}.pdf`,
                            mimetype: 'application/pdf'
                        });
                    });

                    // Title
                    doc.fontSize(18).fillColor('#073318').text('Asset Master Report', { align: 'center' });
                    doc.moveDown(1);

                    // Table headers
                    doc.fontSize(9).fillColor('#000000');
                    const headers = ['Asset Type', 'Asset Name', 'Cost Centre', 'Owner', 'Vertical', 'Make', 'Model', 'UOM', 'HSN/SAC', 'Tax %', 'Status'];
                    doc.text(headers.join('  |  '));
                    doc.moveDown(0.5);
                    doc.strokeColor('#CCCCCC').moveTo(30, doc.y).lineTo(800, doc.y).stroke();
                    doc.moveDown(0.5);

                    assets.forEach(asset => {
                        const ccText = asset.costCentre
                            ? (asset.costCentre.prefix ? `${asset.costCentre.prefix} - ${asset.costCentre.costCentreName}` : asset.costCentre.costCentreName)
                            : '-';
                        const row = [
                            (asset.assetType || 'Tangible').substring(0, 10),
                            asset.assetName.substring(0, 16),
                            ccText.substring(0, 14),
                            (asset.owner?.name || '-').substring(0, 14),
                            (asset.department?.departmentName || '-').substring(0, 14),
                            (asset.make || '-').substring(0, 10),
                            (asset.model || '-').substring(0, 10),
                            asset.uom?.gst_uom || '-',
                            asset.hsnCode,
                            `${asset.taxRate}%`,
                            asset.status
                        ];
                        doc.text(row.join('  |  '));
                        doc.moveDown(0.3);
                    });

                    doc.end();
                } catch (err) {
                    reject(err);
                }
            });
        }
    }

    // Download Sample Excel
    async downloadSample() {
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Sample');

        worksheet.columns = [
            { header: 'Asset Type*', key: 'assetType', width: 16 },
            { header: 'Asset Name*', key: 'assetName', width: 25 },
            { header: 'Cost Centre Prefix*', key: 'costCentrePrefix', width: 20 },
            { header: 'Owner Employee Code*', key: 'ownerCode', width: 22 },
            { header: 'Vertical Prefix*', key: 'departmentPrefix', width: 18 },
            { header: 'Make*', key: 'make', width: 18 },
            { header: 'Model*', key: 'model', width: 18 },
            { header: 'GST UOM*', key: 'gstUom', width: 16 },
            { header: 'HSN/SAC Code*', key: 'hsnCode', width: 16 },
            { header: 'Tax %', key: 'taxRate', width: 12 },
            { header: 'Description', key: 'description', width: 30 },
        ];

        const headerRow = worksheet.getRow(1);
        headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        headerRow.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF073318' }
        };

        worksheet.addRow({
            assetType: 'Tangible',
            assetName: 'MacBook Pro 16',
            costCentrePrefix: 'OFF',
            ownerCode: 'EMP-0001',
            departmentPrefix: 'TRA',
            make: 'Apple',
            model: 'M3 Max',
            gstUom: 'NOS',
            hsnCode: '84713010',
            taxRate: 18,
            description: 'Engineering laptop',
        });

        const buffer = await workbook.xlsx.writeBuffer();
        return {
            buffer: Buffer.from(buffer),
            filename: 'Asset_Master_Sample.xlsx',
            mimetype: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        };
    }

    // Import Assets
    async importAssets(file: Express.Multer.File, userId: number) {
        if (!file || !file.buffer) {
            throw new BadRequestException('No file provided.');
        }

        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(file.buffer as any);
        const worksheet = workbook.getWorksheet(1);

        if (!worksheet) {
            throw new BadRequestException('No worksheet found in Excel file.');
        }

        const [employees, departments, costCentres, uoms] = await Promise.all([
            this.prisma.employeeMaster.findMany({ where: { userId, status: MasterStatus.ACTIVE } }),
            this.prisma.departmentMaster.findMany({ where: { userId, status: MasterStatus.ACTIVE } }),
            this.prisma.costCentreMaster.findMany({ where: { userId, status: MasterStatus.ACTIVE } }),
            this.prisma.unitMaster.findMany({
                where: {
                    OR: [{ user_id: userId }, { source: 'SYSTEM' }],
                    status: 'ACTIVE'
                }
            }),
        ]);

        const empMap = new Map<string, number>();
        employees.forEach(e => {
            empMap.set(e.employeeCode.toUpperCase().trim(), e.id);
            empMap.set(e.name.toLowerCase().trim(), e.id);
        });

        const deptMap = new Map<string, number>();
        departments.forEach(d => {
            deptMap.set(d.prefix.toUpperCase().trim(), d.id);
            deptMap.set(d.departmentName.toLowerCase().trim(), d.id);
        });

        const ccMap = new Map<string, number>();
        costCentres.forEach(c => {
            ccMap.set(c.prefix.toUpperCase().trim(), c.id);
            ccMap.set(c.costCentreName.toLowerCase().trim(), c.id);
        });

        const uomMap = new Map<string, number>();
        uoms.forEach(u => {
            uomMap.set(u.gst_uom.toUpperCase().trim(), u.id);
            uomMap.set(u.unit_name.toLowerCase().trim(), u.id);
        });

        // Detect column mapping from header row for both 11-col and legacy 9-col formats
        const headerRow = worksheet.getRow(1);
        const headerIdx: Record<string, number> = {};
        headerRow.eachCell((cell, colNum) => {
            const norm = String(cell.text || cell.value || '').trim().toLowerCase().replace(/[*]/g, '');
            if (norm.includes('asset type')) headerIdx.assetType = colNum;
            else if (norm.includes('asset name')) headerIdx.assetName = colNum;
            else if (norm.includes('cost centre')) headerIdx.costCentre = colNum;
            else if (norm.includes('owner')) headerIdx.owner = colNum;
            else if (norm.includes('vertical') || norm.includes('department')) headerIdx.department = colNum;
            else if (norm.includes('make')) headerIdx.make = colNum;
            else if (norm.includes('model')) headerIdx.model = colNum;
            else if (norm.includes('uom')) headerIdx.uom = colNum;
            else if (norm.includes('hsn') || norm.includes('sac')) headerIdx.hsnCode = colNum;
            else if (norm.includes('tax')) headerIdx.taxRate = colNum;
            else if (norm.includes('description')) headerIdx.description = colNum;
        });

        const hasNewFormat = !!headerIdx.assetType || !!headerIdx.costCentre;
        const getCellText = (row: ExcelJS.Row, col?: number) => col ? (row.getCell(col).text?.trim() || '') : '';

        let successCount = 0;
        const failedRows: any[] = [];

        for (let i = 2; i <= worksheet.rowCount; i++) {
            const row = worksheet.getRow(i);
            const assetTypeRaw = headerIdx.assetType ? getCellText(row, headerIdx.assetType) : (hasNewFormat ? getCellText(row, 1) : 'Tangible');
            const assetName = getCellText(row, headerIdx.assetName || (hasNewFormat ? 2 : 1));
            const ccKey = headerIdx.costCentre ? getCellText(row, headerIdx.costCentre) : (hasNewFormat ? getCellText(row, 3) : '');
            const ownerKey = getCellText(row, headerIdx.owner || (hasNewFormat ? 4 : 2));
            const deptKey = getCellText(row, headerIdx.department || (hasNewFormat ? 5 : 3));
            const make = getCellText(row, headerIdx.make || (hasNewFormat ? 6 : 4));
            const model = getCellText(row, headerIdx.model || (hasNewFormat ? 7 : 5));
            const uomKey = getCellText(row, headerIdx.uom || (hasNewFormat ? 8 : 6));
            const hsnCode = getCellText(row, headerIdx.hsnCode || (hasNewFormat ? 9 : 7));
            const taxRaw = getCellText(row, headerIdx.taxRate || (hasNewFormat ? 10 : 8));
            const description = getCellText(row, headerIdx.description || (hasNewFormat ? 11 : 9));

            if (!assetName && !hsnCode) continue; // empty row

            if (!assetName) {
                failedRows.push({ row: i, reason: 'Asset Name is required' });
                continue;
            }
            if (!make) {
                failedRows.push({ row: i, reason: 'Make is required' });
                continue;
            }
            if (!model) {
                failedRows.push({ row: i, reason: 'Model is required' });
                continue;
            }

            const costCentreId = ccKey ? (ccMap.get(ccKey.toUpperCase()) || ccMap.get(ccKey.toLowerCase()) || null) : null;
            const ownerId = ownerKey ? (empMap.get(ownerKey.toUpperCase()) || empMap.get(ownerKey.toLowerCase()) || null) : null;
            const departmentId = deptKey ? (deptMap.get(deptKey.toUpperCase()) || deptMap.get(deptKey.toLowerCase()) || null) : null;
            const uomId = uomKey ? (uomMap.get(uomKey.toUpperCase()) || uomMap.get(uomKey.toLowerCase()) || null) : null;

            try {
                await this.create({
                    assetType: this.normalizeAssetType(assetTypeRaw),
                    assetName,
                    costCentreId: costCentreId || undefined,
                    ownerId: ownerId || 0,
                    departmentId: departmentId || 0,
                    make: make,
                    model: model,
                    uomId: uomId || 0,
                    hsnCode: hsnCode || '00000000',
                    taxRate: taxRaw ? parseFloat(taxRaw) : 0,
                    description: description || undefined,
                }, userId);
                successCount++;
            } catch (err: any) {
                failedRows.push({ row: i, reason: err.message || 'Validation error' });
            }
        }

        return {
            success: true,
            totalRows: worksheet.rowCount - 1,
            successCount,
            failedCount: failedRows.length,
            failedRows,
        };
    }
}

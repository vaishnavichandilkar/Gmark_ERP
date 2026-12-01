import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import { CreateBomDto, UpdateBomDto, QueryBomDto } from '../dto/bom.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class BomMasterService {
    constructor(private readonly prisma: PrismaService) {}

    /**
     * Generates a safe, sequential BOM number in BOM0001 format
     */
    async generateNextBomNumber(userId: number, tx?: Prisma.TransactionClient): Promise<string> {
        const client = tx || this.prisma;
        try {
            const res = await client.$queryRaw<Array<{ max_num: number | null }>>`
                SELECT COALESCE(MAX(NULLIF(regexp_replace("bom_number", '^BOM', ''), '')::INTEGER), 0) AS max_num
                FROM "bill_of_materials"
                WHERE "user_id" = ${userId} AND "bom_number" ~ '^BOM[0-9]+$'
            `;
            const max = res && res[0] && res[0].max_num !== null ? Number(res[0].max_num) : 0;
            return `BOM${(max + 1).toString().padStart(4, '0')}`;
        } catch {
            const records = await client.billOfMaterial.findMany({
                where: { userId, bomNumber: { startsWith: 'BOM' } },
                select: { bomNumber: true },
            });
            let max = 0;
            for (const r of records) {
                const num = parseInt(r.bomNumber.replace(/^BOM/, ''), 10);
                if (!isNaN(num) && num > max) max = num;
            }
            return `BOM${(max + 1).toString().padStart(4, '0')}`;
        }
    }

    /**
     * Creates a new BOM with items inside a single database transaction
     */
    async createBom(userId: number, dto: CreateBomDto) {
        return this.prisma.$transaction(async (tx) => {
            // 1. Verify main product
            const mainProduct = await tx.product.findFirst({
                where: { id: dto.productId, created_by: userId },
                include: { uom: true }
            });
            if (!mainProduct) {
                throw new NotFoundException('Selected main product does not exist in Product Master');
            }

            // 1b. Enforce unique Finished Product in BOM Master
            const existingBomForProduct = await tx.billOfMaterial.findFirst({
                where: { productId: dto.productId, userId }
            });
            if (existingBomForProduct) {
                throw new BadRequestException('A BOM already exists for the selected Finished Product.');
            }

            // 2. Validate items
            if (!dto.items || dto.items.length === 0) {
                throw new BadRequestException('At least one component item is required in the BOM');
            }

            // 3. Verify all component products
            const componentProductIds = dto.items.map(i => i.productId);
            const componentProducts = await tx.product.findMany({
                where: { id: { in: componentProductIds }, created_by: userId },
                include: { uom: true }
            });
            const compMap = new Map(componentProducts.map(p => [p.id, p]));

            // 4. Generate unique sequential BOM number
            const bomNumber = await this.generateNextBomNumber(userId, tx);

            // 5. Calculate line amounts and total
            let totalAmount = 0;
            const processedItems = dto.items.map((item) => {
                const qty = Number(item.quantity) || 0;
                const rate = Number(item.rate) || 0;
                if (qty <= 0) {
                    throw new BadRequestException(`Quantity for product ${item.productName || 'item'} must be greater than 0`);
                }
                if (rate < 0) {
                    throw new BadRequestException(`Rate for product ${item.productName || 'item'} cannot be negative`);
                }
                const amount = Number((qty * rate).toFixed(2));
                totalAmount += amount;
                const comp = compMap.get(item.productId);

                return {
                    productId: item.productId,
                    productName: item.productName || comp?.product_name || 'Component',
                    quantity: qty,
                    rate: rate,
                    amount: amount,
                    description: item.description || '',
                    uom: item.uom || comp?.uom?.gst_uom || ''
                };
            });

            const parsedDate = dto.bomDate ? new Date(dto.bomDate) : new Date();
            const validDate = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

            // 6. Create BOM and all items
            const newBom = await tx.billOfMaterial.create({
                data: {
                    bomNumber,
                    bomDate: validDate,
                    productId: dto.productId,
                    quantity: Number(dto.quantity) || 1,
                    totalAmount: Number(totalAmount.toFixed(2)),
                    description: dto.description || null,
                    userId,
                    items: {
                        create: processedItems
                    }
                },
                include: {
                    product: {
                        include: {
                            uom: true,
                            category: true
                        }
                    },
                    items: {
                        include: {
                            product: {
                                include: {
                                    uom: true
                                }
                            }
                        }
                    }
                }
            });

            return newBom;
        });
    }

    /**
     * Lists BOMs with search, pagination, and sorting
     */
    async getBoms(userId: number, query: QueryBomDto) {
        const page = Math.max(1, Number(query.page) || 1);
        const limit = Math.max(1, Number(query.limit) || 10);
        const skip = (page - 1) * limit;

        const where: Prisma.BillOfMaterialWhereInput = {
            userId,
            ...(query.status ? { status: query.status } : {}),
            ...(query.search ? {
                OR: [
                    { bomNumber: { contains: query.search, mode: 'insensitive' } },
                    { product: { product_name: { contains: query.search, mode: 'insensitive' } } },
                    { description: { contains: query.search, mode: 'insensitive' } },
                    { items: { some: { productName: { contains: query.search, mode: 'insensitive' } } } }
                ]
            } : {})
        };

        const [total, data] = await Promise.all([
            this.prisma.billOfMaterial.count({ where }),
            this.prisma.billOfMaterial.findMany({
                where,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
                include: {
                    product: {
                        include: {
                            uom: true,
                            category: true
                        }
                    },
                    items: {
                        include: {
                            product: true
                        }
                    }
                }
            })
        ]);

        return {
            data,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        };
    }

    /**
     * Gets a single BOM by ID
     */
    async getBomById(userId: number, id: number) {
        const bom = await this.prisma.billOfMaterial.findFirst({
            where: { id, userId },
            include: {
                product: {
                    include: {
                        uom: true,
                        category: true
                    }
                },
                items: {
                    include: {
                        product: {
                            include: {
                                uom: true
                            }
                        }
                    }
                }
            }
        });

        if (!bom) {
            throw new NotFoundException(`BOM with ID ${id} not found`);
        }

        return bom;
    }

    /**
     * Updates an existing BOM
     */
    async updateBom(userId: number, id: number, dto: UpdateBomDto) {
        return this.prisma.$transaction(async (tx) => {
            const existing = await tx.billOfMaterial.findFirst({
                where: { id, userId }
            });

            if (!existing) {
                throw new NotFoundException(`BOM with ID ${id} not found`);
            }

            // Enforce unique Finished Product on update if productId is changed
            if (dto.productId && dto.productId !== existing.productId) {
                const duplicateBom = await tx.billOfMaterial.findFirst({
                    where: {
                        productId: dto.productId,
                        userId,
                        id: { not: id }
                    }
                });
                if (duplicateBom) {
                    throw new BadRequestException('A BOM already exists for the selected Finished Product.');
                }
            }

            let totalAmount = existing.totalAmount;
            if (dto.items && dto.items.length > 0) {
                // Delete previous items and insert new
                await tx.billOfMaterialItem.deleteMany({
                    where: { bomId: id }
                });

                const componentProductIds = dto.items.map(i => i.productId);
                const componentProducts = await tx.product.findMany({
                    where: { id: { in: componentProductIds }, created_by: userId },
                    include: { uom: true }
                });
                const compMap = new Map(componentProducts.map(p => [p.id, p]));

                let calcTotal = 0;
                const processedItems = dto.items.map((item) => {
                    const qty = Number(item.quantity) || 0;
                    const rate = Number(item.rate) || 0;
                    if (qty <= 0) throw new BadRequestException(`Quantity for product ${item.productName} must be > 0`);
                    if (rate < 0) throw new BadRequestException(`Rate cannot be negative`);
                    const amount = Number((qty * rate).toFixed(2));
                    calcTotal += amount;
                    const comp = compMap.get(item.productId);

                    return {
                        bomId: id,
                        productId: item.productId,
                        productName: item.productName || comp?.product_name || 'Component',
                        quantity: qty,
                        rate: rate,
                        amount: amount,
                        description: item.description || '',
                        uom: item.uom || comp?.uom?.gst_uom || ''
                    };
                });

                await tx.billOfMaterialItem.createMany({
                    data: processedItems
                });
                totalAmount = Number(calcTotal.toFixed(2));
            }

            const updateData: Prisma.BillOfMaterialUpdateInput = {
                ...(dto.bomDate ? { bomDate: new Date(dto.bomDate) } : {}),
                ...(dto.productId ? { product: { connect: { id: dto.productId } } } : {}),
                ...(dto.quantity !== undefined ? { quantity: Number(dto.quantity) } : {}),
                ...(dto.description !== undefined ? { description: dto.description } : {}),
                ...(dto.status ? { status: dto.status } : {}),
                totalAmount
            };

            const updated = await tx.billOfMaterial.update({
                where: { id },
                data: updateData,
                include: {
                    product: { include: { uom: true, category: true } },
                    items: { include: { product: { include: { uom: true } } } }
                }
            });

            return updated;
        });
    }

    /**
     * Deletes a BOM
     */
    async deleteBom(userId: number, id: number) {
        const existing = await this.prisma.billOfMaterial.findFirst({
            where: { id, userId }
        });
        if (!existing) {
            throw new NotFoundException(`BOM with ID ${id} not found`);
        }

        await this.prisma.billOfMaterial.delete({
            where: { id }
        });

        return { message: 'BOM deleted successfully', id };
    }
}

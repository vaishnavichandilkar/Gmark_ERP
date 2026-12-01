import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import { CreateBomTransactionDto, UpdateBomTransactionDto, QueryBomTransactionDto } from '../dto/bom-transaction.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class BomTransactionService {
    constructor(private readonly prisma: PrismaService) {}

    /**
     * Calculates the Indian Financial Year (FY) bounds from a given reference date
     * using the business timezone (Asia/Kolkata).
     * FY runs from 01 April (year Y) to 31 March (year Y + 1).
     */
    getFinancialYearBounds(referenceDate: Date = new Date()) {
        // Convert to Asia/Kolkata local date parts
        const formatter = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        });
        const parts = formatter.formatToParts(referenceDate);
        const yearPart = Number(parts.find(p => p.type === 'year')?.value);
        const monthPart = Number(parts.find(p => p.type === 'month')?.value); // 1-12

        const startYear = monthPart >= 4 ? yearPart : yearPart - 1;
        const endYear = startYear + 1;

        const minDate = `${startYear}-04-01`;
        const maxDate = `${endYear}-03-31`;
        const label = `FY ${startYear}-${String(endYear).slice(-2)}`;

        return {
            startYear,
            endYear,
            minDate,
            maxDate,
            label,
            displayMinDate: `01/04/${startYear}`,
            displayMaxDate: `31/03/${endYear}`
        };
    }

    /**
     * Validates that the provided transaction date falls strictly within the current Financial Year
     */
    validateTransactionDate(txDateInput: any) {
        if (!txDateInput) {
            throw new BadRequestException('Transaction Date is required');
        }

        let dateIso = '';
        if (typeof txDateInput === 'string') {
            const trimmed = txDateInput.trim();
            if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
                dateIso = trimmed.slice(0, 10);
            } else if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) {
                const [d, m, y] = trimmed.split('/');
                dateIso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
            } else {
                const parsed = new Date(trimmed);
                if (isNaN(parsed.getTime())) {
                    throw new BadRequestException('Invalid Transaction Date format');
                }
                dateIso = parsed.toISOString().slice(0, 10);
            }
        } else if (txDateInput instanceof Date) {
            if (isNaN(txDateInput.getTime())) {
                throw new BadRequestException('Invalid Transaction Date');
            }
            // Format to YYYY-MM-DD in Asia/Kolkata
            const formatter = new Intl.DateTimeFormat('en-CA', {
                timeZone: 'Asia/Kolkata',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit'
            });
            dateIso = formatter.format(txDateInput);
        }

        const currentFY = this.getFinancialYearBounds(new Date());
        if (dateIso < currentFY.minDate || dateIso > currentFY.maxDate) {
            throw new BadRequestException(
                `Transaction Date (${dateIso}) must fall strictly within the current financial year ${currentFY.label} (${currentFY.displayMinDate} – ${currentFY.displayMaxDate})`
            );
        }

        return dateIso;
    }

    /**
     * Generates a safe, sequential BOM Transaction number in BT0001, BT0002... format
     */
    async generateNextTransactionNumber(userId: number, tx?: Prisma.TransactionClient): Promise<string> {
        const client = tx || this.prisma;
        try {
            const res = await client.$queryRaw<Array<{ max_num: number | null }>>`
                SELECT COALESCE(MAX(NULLIF(regexp_replace("transaction_number", '^BT', ''), '')::INTEGER), 0) AS max_num
                FROM "bom_transactions"
                WHERE "user_id" = ${userId} AND "transaction_number" ~ '^BT[0-9]+$'
            `;
            const max = res && res[0] && res[0].max_num !== null ? Number(res[0].max_num) : 0;
            return `BT${(max + 1).toString().padStart(4, '0')}`;
        } catch {
            const records = await client.bomTransaction.findMany({
                where: { userId, transactionNumber: { startsWith: 'BT' } },
                select: { transactionNumber: true },
            });
            let max = 0;
            for (const r of records) {
                const num = parseInt(r.transactionNumber.replace(/^BT/, ''), 10);
                if (!isNaN(num) && num > max) max = num;
            }
            return `BT${(max + 1).toString().padStart(4, '0')}`;
        }
    }

    /**
     * Get stock and latest pricing details for a list of products
     */
async getProductStockDetails(userId: number, productIds: number[]) {
        if (!productIds || productIds.length === 0) return {};

        // 1. Fetch products with basic details
        const products = await this.prisma.product.findMany({
            where: { id: { in: productIds }, created_by: userId },
            include: { uom: true }
        });

        // 2. Fetch total purchase quantities from Purchase Invoices
        const purchases = await this.prisma.purchaseInvoiceItem.groupBy({
            by: ['productId'],
            where: {
                productId: { in: productIds },
                purchaseInvoice: { userId }
            },
            _sum: { quantity: true }
        });
        const purchaseMap: Record<number, number> = {};
        purchases.forEach(p => {
            if (p.productId) purchaseMap[p.productId] = (purchaseMap[p.productId] || 0) + (p._sum.quantity || 0);
        });

        // 3. Fetch total sales quantities
        const sales = await this.prisma.salesInvoiceItem.groupBy({
            by: ['productId'],
            where: {
                productId: { in: productIds },
                salesInvoice: { userId }
            },
            _sum: { quantity: true }
        });
        const salesMap: Record<number, number> = {};
        sales.forEach(s => {
            if (s.productId) salesMap[s.productId] = s._sum.quantity || 0;
        });

        // 4. Fetch manufactured packages count/weight
        const packages = await this.prisma.manufacturedPackage.findMany({
            where: {
                productId: { in: productIds },
                createdBy: userId,
                inventoryStatus: 'IN_STOCK'
            },
            select: {
                productId: true,
                netWeight: true
            }
        });
        const packageMap: Record<number, number> = {};
        packages.forEach(pkg => {
            if (pkg.productId) {
                packageMap[pkg.productId] = (packageMap[pkg.productId] || 0) + Number(pkg.netWeight || 1);
            }
        });

        // 5. Fetch Finished Goods produced from BOM transactions (Stock IN)
        const bomProduced = await this.prisma.bomTransaction.groupBy({
            by: ['productId'],
            where: {
                productId: { in: productIds },
                userId
            },
            _sum: { bomQuantity: true }
        });
        const bomProducedMap: Record<number, number> = {};
        bomProduced.forEach(b => {
            if (b.productId) bomProducedMap[b.productId] = b._sum.bomQuantity || 0;
        });

        // 6. Fetch Raw Materials consumed from BOM transactions (Stock OUT)
        const bomConsumed = await this.prisma.bomTransactionRawItem.groupBy({
            by: ['productId'],
            where: {
                productId: { in: productIds },
                transaction: { userId }
            },
            _sum: { actualQuantity: true }
        });
        const bomConsumedMap: Record<number, number> = {};
        bomConsumed.forEach(b => {
            if (b.productId) bomConsumedMap[b.productId] = b._sum.actualQuantity || 0;
        });

        // 7. Fetch latest configured BOM rates for fallback
        const bomItems = await this.prisma.billOfMaterialItem.findMany({
            where: {
                productId: { in: productIds }
            },
            orderBy: { id: 'desc' },
            select: {
                productId: true,
                rate: true
            }
        });
        const bomRateMap: Record<number, number> = {};
        bomItems.forEach(item => {
            if (item.productId && bomRateMap[item.productId] === undefined) {
                bomRateMap[item.productId] = Number(item.rate) || 0;
            }
        });

        const purchaseItems = await this.prisma.purchaseInvoiceItem.findMany({
            where: {
                productId: { in: productIds }
            },
            orderBy: { id: 'desc' },
            select: {
                productId: true,
                rate: true
            }
        });
        const purchaseRateMap: Record<number, number> = {};
        purchaseItems.forEach(item => {
            if (item.productId && purchaseRateMap[item.productId] === undefined) {
                purchaseRateMap[item.productId] = Number(item.rate) || 0;
            }
        });

        const stockDetails: Record<number, {
            currentStock: number;
            units: string;
            rate: number;
            productName: string;
            productCode: string;
            description: string;
        }> = {};

        for (const prod of products) {
            const purchased = purchaseMap[prod.id] || 0;
            const sold = salesMap[prod.id] || 0;
            const manufactured = (packageMap[prod.id] || 0) + (bomProducedMap[prod.id] || 0);
            const consumed = bomConsumedMap[prod.id] || 0;
            // Available current stock = Purchased + Manufactured - Sold - Consumed
            const currentStock = Number((purchased + manufactured - sold - consumed).toFixed(2));

            stockDetails[prod.id] = {
                currentStock,
                units: prod.uom?.gst_uom || prod.uom?.unit_name || 'Nos',
                rate: bomRateMap[prod.id] || purchaseRateMap[prod.id] || 0,
                productName: prod.product_name,
                productCode: prod.product_code,
                description: prod.description || prod.product_name || ''
            };
        }

        return stockDetails;
    }

    /**
     * Creates a new BOM Transaction
     */
    async createTransaction(userId: number, dto: any) {
        // Enforce Financial Year restriction on transaction date
        this.validateTransactionDate(dto.transactionDate);

        return this.prisma.$transaction(async (tx) => {
            const finishedItemsList = dto.finishedItems || dto.finishedGoods || [];
            let primaryFinishedProductId = Number(dto.productId || dto.finishedProductId);

            if (!primaryFinishedProductId && Array.isArray(finishedItemsList) && finishedItemsList.length > 0) {
                primaryFinishedProductId = Number(finishedItemsList[0].productId);
            }

            if (!primaryFinishedProductId) {
                throw new BadRequestException('Finished Good Product ID is required');
            }

            // 1. Verify Finished Good product exists
            const finishedProduct = await tx.product.findFirst({
                where: { id: primaryFinishedProductId, created_by: userId },
                include: { uom: true }
            });
            if (!finishedProduct) {
                throw new NotFoundException('Selected Finished Goods product does not exist');
            }

            const rawItemsList = dto.rawItems || dto.rawMaterials || [];
            // 2. Validate Raw Material items
            if (!Array.isArray(rawItemsList) || rawItemsList.length === 0) {
                throw new BadRequestException('At least one Raw Material component is required');
            }

            // 3. Verify all Raw Material products
            const rawProductIds = rawItemsList
                .map((i: any) => Number(i.productId || i.rawProductId))
                .filter(Boolean);

            if (rawProductIds.length === 0) {
                throw new BadRequestException('At least one valid Raw Material product must be selected');
            }

            const rawProducts = await tx.product.findMany({
                where: { id: { in: rawProductIds }, created_by: userId },
                include: { uom: true }
            });
            const rawMap = new Map(rawProducts.map(p => [p.id, p]));

            // 4. Validate stock availability for all raw materials
            const stockMap = await this.getProductStockDetails(userId, rawProductIds);

            for (const item of rawItemsList) {
                const pId = Number(item.productId || item.rawProductId);
                const actualQty = Number(item.actualQuantity) || 0;
                const rawProd = rawMap.get(pId);
                const prodName = item.productName || rawProd?.product_name || `Product #${pId}`;
                const available = stockMap[pId]?.currentStock ?? 0;

                if (actualQty <= 0) {
                    throw new BadRequestException(`Actual quantity for raw material "${prodName}" must be greater than 0`);
                }
                if (actualQty > available) {
                    throw new BadRequestException(
                        `Insufficient stock for raw material "${prodName}". Available: ${available}, Consumed: ${actualQty}`
                    );
                }
            }

            // 5. Generate transaction number
            const transactionNumber = dto.transactionNumber || await this.generateNextTransactionNumber(userId, tx);

            // 6. Process Raw Material items
            const processedRawItems = rawItemsList.map((item: any) => {
                const pId = Number(item.productId || item.rawProductId);
                const actualQty = Number(item.actualQuantity) || 0;
                const rate = Number(item.rate) || 0;
                if (rate < 0) {
                    throw new BadRequestException('Rate for raw material cannot be negative');
                }
                const netAmount = Number((actualQty * rate).toFixed(2));
                const rawProd = rawMap.get(pId);

                return {
                    productId: pId,
                    productName: item.productName || rawProd?.product_name || 'Component',
                    bomQuantity: Number(item.bomQuantity) || 0,
                    actualQuantity: actualQty,
                    units: item.units || rawProd?.uom?.gst_uom || 'Nos',
                    currentStock: Number(stockMap[pId]?.currentStock ?? item.currentStock ?? 0),
                    rate: rate,
                    netAmount: netAmount,
                    printDescription: item.printDescription || ''
                };
            });

            // Process Finished Goods Items (if multiple or single)
            let processedFinishedItems: any[] = [];
            let totalFgQty = 0;
            let totalFgNetAmount = 0;

            if (Array.isArray(finishedItemsList) && finishedItemsList.length > 0) {
                processedFinishedItems = finishedItemsList.map((item: any) => {
                    const fId = Number(item.productId);
                    const qty = Number(item.bomQuantity) || 1;
                    const rate = Number(item.rate) || 0;
                    const netAmount = Number(item.netAmount || (qty * rate).toFixed(2));
                    totalFgQty += qty;
                    totalFgNetAmount += netAmount;

                    return {
                        productId: fId,
                        bomId: item.bomId ? Number(item.bomId) : null,
                        bomNumber: item.bomNumber || null,
                        bomQuantity: qty,
                        units: item.units || 'Nos',
                        currentStock: Number(item.currentStock) || 0,
                        rate: rate,
                        netAmount: netAmount,
                        printDescription: item.printDescription || ''
                    };
                });
            } else {
                const fgQty = Number(dto.bomQuantity) || 1;
                const fgRate = Number(dto.rate) || 0;
                const fgNetAmount = Number((fgQty * fgRate).toFixed(2));
                totalFgQty = fgQty;
                totalFgNetAmount = fgNetAmount;

                processedFinishedItems = [{
                    productId: primaryFinishedProductId,
                    bomId: dto.bomId || dto.billOfMaterialId ? Number(dto.bomId || dto.billOfMaterialId) : null,
                    bomNumber: dto.bomNumber || null,
                    bomQuantity: fgQty,
                    units: dto.units || finishedProduct.uom?.gst_uom || 'Nos',
                    currentStock: Number(dto.currentStock) || 0,
                    rate: fgRate,
                    netAmount: fgNetAmount,
                    printDescription: dto.printDescription || ''
                }];
            }

            const bookingDate = dto.bookingDate ? new Date(dto.bookingDate) : new Date();
            const transactionDate = dto.transactionDate ? new Date(dto.transactionDate) : new Date();

            const primaryItem = processedFinishedItems[0] || {};
            const primaryBomId = primaryItem.bomId || (dto.bomId || dto.billOfMaterialId ? Number(dto.bomId || dto.billOfMaterialId) : null);
            const primaryUnits = primaryItem.units || dto.units || finishedProduct.uom?.gst_uom || 'Nos';

            // Fetch current stock for primary finished good snapshot
            const fgStockMap = await this.getProductStockDetails(userId, [primaryFinishedProductId]);
            const fgCurrentStock = fgStockMap[primaryFinishedProductId]?.currentStock ?? Number(dto.currentStock ?? 0);

            // 7. Save BOM Transaction, finishedItems & rawItems
            const newTransaction = await tx.bomTransaction.create({
                data: {
                    transactionNumber,
                    bookingDate: isNaN(bookingDate.getTime()) ? new Date() : bookingDate,
                    transactionDate: isNaN(transactionDate.getTime()) ? new Date() : transactionDate,
                    productId: primaryFinishedProductId,
                    bomId: primaryBomId,
                    bomQuantity: totalFgQty,
                    units: primaryUnits,
                    currentStock: fgCurrentStock,
                    rate: Number(primaryItem.rate || dto.rate || 0),
                    netAmount: Number(totalFgNetAmount.toFixed(2)),
                    printDescription: dto.printDescription || null,
                    status: dto.status || 'ACTIVE',
                    userId,
                    finishedItems: {
                        create: processedFinishedItems
                    },
                    rawItems: {
                        create: processedRawItems
                    }
                },
                include: {
                    product: { include: { uom: true } },
                    bom: true,
                    finishedItems: { include: { product: { include: { uom: true } } } },
                    rawItems: { include: { product: { include: { uom: true } } } }
                }
            });

            return newTransaction;
        });
    }

    /**
     * List all BOM Transactions with pagination & search
     */
    async getTransactions(userId: number, query: QueryBomTransactionDto) {
        const page = Math.max(1, Number(query.page) || 1);
        const limit = Math.max(1, Number(query.limit) || 10);
        const skip = (page - 1) * limit;

        const where: Prisma.BomTransactionWhereInput = {
            userId,
            ...(query.status ? { status: query.status } : {}),
            ...(query.search ? {
                OR: [
                    { transactionNumber: { contains: query.search, mode: 'insensitive' } },
                    { product: { product_name: { contains: query.search, mode: 'insensitive' } } },
                    { printDescription: { contains: query.search, mode: 'insensitive' } }
                ]
            } : {})
        };

        const [total, data] = await Promise.all([
            this.prisma.bomTransaction.count({ where }),
            this.prisma.bomTransaction.findMany({
                where,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
                include: {
                    product: { include: { uom: true } },
                    bom: true,
                    finishedItems: { include: { product: { include: { uom: true } } } },
                    rawItems: { include: { product: { include: { uom: true } } } }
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
     * Get a single BOM Transaction by ID
     */
    async getTransactionById(userId: number, id: number) {
        const transaction = await this.prisma.bomTransaction.findFirst({
            where: { id, userId },
            include: {
                product: { include: { uom: true } },
                bom: { include: { items: true } },
                finishedItems: { include: { product: { include: { uom: true } } } },
                rawItems: { include: { product: { include: { uom: true } } } }
            }
        });

        if (!transaction) {
            throw new NotFoundException(`BOM Transaction #${id} not found`);
        }

        return transaction;
    }

    /**
     * Update an existing BOM Transaction
     */
    async updateTransaction(userId: number, id: number, dto: UpdateBomTransactionDto) {
        if (dto.transactionDate) {
            this.validateTransactionDate(dto.transactionDate);
        }

        return this.prisma.$transaction(async (tx) => {
            const existing = await tx.bomTransaction.findFirst({
                where: { id, userId }
            });
            if (!existing) {
                throw new NotFoundException(`BOM Transaction #${id} not found`);
            }

            if (dto.rawItems && dto.rawItems.length > 0) {
                await tx.bomTransactionRawItem.deleteMany({
                    where: { transactionId: id }
                });

                const rawProductIds = dto.rawItems.map(i => i.productId);
                const rawProducts = await tx.product.findMany({
                    where: { id: { in: rawProductIds }, created_by: userId },
                    include: { uom: true }
                });
                const rawMap = new Map(rawProducts.map(p => [p.id, p]));

                const processedRawItems = dto.rawItems.map(item => {
                    const actualQty = Number(item.actualQuantity) || 0;
                    const rate = Number(item.rate) || 0;
                    if (actualQty <= 0) {
                        throw new BadRequestException(`Actual quantity for ${item.productName} must be greater than 0`);
                    }
                    const netAmount = Number((actualQty * rate).toFixed(2));
                    const rawProd = rawMap.get(item.productId);

                    return {
                        transactionId: id,
                        productId: item.productId,
                        productName: item.productName || rawProd?.product_name || 'Component',
                        bomQuantity: Number(item.bomQuantity) || 0,
                        actualQuantity: actualQty,
                        units: item.units || rawProd?.uom?.gst_uom || '',
                        currentStock: Number(item.currentStock) || 0,
                        rate: rate,
                        netAmount: netAmount,
                        printDescription: item.printDescription || ''
                    };
                });

                await tx.bomTransactionRawItem.createMany({
                    data: processedRawItems
                });
            }

            // Update finishedItems if provided
            if (dto.finishedItems && Array.isArray(dto.finishedItems) && dto.finishedItems.length > 0) {
                await tx.bomTransactionFinishedItem.deleteMany({
                    where: { transactionId: id }
                });

                const processedFinishedItems = dto.finishedItems.map((item: any) => {
                    const fId = Number(item.productId);
                    const qty = Number(item.bomQuantity) || 1;
                    const rate = Number(item.rate) || 0;
                    const netAmount = Number(item.netAmount || (qty * rate).toFixed(2));

                    return {
                        transactionId: id,
                        productId: fId,
                        bomId: item.bomId ? Number(item.bomId) : null,
                        bomNumber: item.bomNumber || null,
                        bomQuantity: qty,
                        units: item.units || 'Nos',
                        currentStock: Number(item.currentStock) || 0,
                        rate: rate,
                        netAmount: netAmount,
                        printDescription: item.printDescription || ''
                    };
                });

                await tx.bomTransactionFinishedItem.createMany({
                    data: processedFinishedItems
                });
            }

            const fgQty = dto.bomQuantity !== undefined ? Number(dto.bomQuantity) : existing.bomQuantity;
            const fgRate = dto.rate !== undefined ? Number(dto.rate) : existing.rate;
            const fgNetAmount = Number((fgQty * fgRate).toFixed(2));

            const updated = await tx.bomTransaction.update({
                where: { id },
                data: {
                    ...(dto.bookingDate ? { bookingDate: new Date(dto.bookingDate) } : {}),
                    ...(dto.transactionDate ? { transactionDate: new Date(dto.transactionDate) } : {}),
                    ...(dto.productId ? { productId: dto.productId } : {}),
                    ...(dto.bomId !== undefined ? { bomId: dto.bomId ? Number(dto.bomId) : null } : {}),
                    ...(dto.bomQuantity !== undefined ? { bomQuantity: fgQty } : {}),
                    ...(dto.units !== undefined ? { units: dto.units } : {}),
                    ...(dto.currentStock !== undefined ? { currentStock: Number(dto.currentStock) } : {}),
                    ...(dto.rate !== undefined ? { rate: fgRate } : {}),
                    netAmount: fgNetAmount,
                    ...(dto.printDescription !== undefined ? { printDescription: dto.printDescription } : {}),
                    ...(dto.status ? { status: dto.status } : {})
                },
                include: {
                    product: { include: { uom: true } },
                    bom: true,
                    finishedItems: { include: { product: { include: { uom: true } } } },
                    rawItems: { include: { product: { include: { uom: true } } } }
                }
            });

            return updated;
        });
    }

    /**
     * Delete a BOM Transaction
     */
    async deleteTransaction(userId: number, id: number) {
        const existing = await this.prisma.bomTransaction.findFirst({
            where: { id, userId }
        });
        if (!existing) {
            throw new NotFoundException(`BOM Transaction #${id} not found`);
        }

        await this.prisma.bomTransaction.delete({
            where: { id }
        });

        return { message: 'BOM Transaction deleted successfully', id };
    }
}

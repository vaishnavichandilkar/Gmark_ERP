import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(PrismaService.name);

    async onModuleInit() {
        const maxRetries = 5;
        let attempt = 0;

        while (attempt < maxRetries) {
            try {
                await this.$connect();
                this.logger.log('Database connected successfully.');
                await this.reconcileVoucherUniqueIndexes();
                return;
            } catch (error: any) {
                attempt++;
                if (error.code === 'P1001' && attempt < maxRetries) {
                    this.logger.warn(`Database unreachable (P1001). Retrying connection attempt ${attempt}/${maxRetries} in 2s...`);
                    await new Promise((resolve) => setTimeout(resolve, 2000));
                } else {
                    this.logger.error(`Prisma failed to connect to database: ${error.message}`);
                    throw error;
                }
            }
        }
    }

    async onModuleDestroy() {
        await this.$disconnect();
    }

    /**
     * Ensures voucher tables enforce per-tenant uniqueness (voucherNumber, createdBy)
     * and removes legacy single-column global unique indexes on voucherNumber if present.
     */
    private async reconcileVoucherUniqueIndexes(): Promise<void> {
        const voucherTables = [
            'receipt_vouchers',
            'payment_vouchers',
            'journal_vouchers',
            'contra_vouchers',
        ] as const;

        for (const table of voucherTables) {
            try {
                const compositeIndex = `${table}_voucherNumber_createdBy_key`;
                await this.$executeRawUnsafe(
                    `CREATE UNIQUE INDEX IF NOT EXISTS "${compositeIndex}" ON "public"."${table}" ("voucherNumber", "createdBy")`,
                );

                const staleIndexes = await this.$queryRawUnsafe<
                    Array<{ indexname: string; constraintname: string | null }>
                >(
                    `
                    SELECT i.relname AS indexname, c.conname AS constraintname
                    FROM pg_index ix
                    JOIN pg_class t ON t.oid = ix.indrelid
                    JOIN pg_class i ON i.oid = ix.indexrelid
                    JOIN pg_namespace n ON n.oid = t.relnamespace
                    LEFT JOIN pg_constraint c ON c.conindid = ix.indexrelid
                    CROSS JOIN LATERAL unnest(ix.indkey) WITH ORDINALITY AS k(attnum, ord)
                    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum
                    WHERE n.nspname = 'public'
                      AND t.relname = $1
                      AND ix.indisunique
                      AND NOT ix.indisprimary
                    GROUP BY i.relname, c.conname
                    HAVING array_agg(a.attname::text ORDER BY k.ord) = ARRAY['voucherNumber']
                    `,
                    table,
                );

                for (const row of staleIndexes) {
                    if (row.constraintname) {
                        const safeCon = row.constraintname.replace(/"/g, '""');
                        await this.$executeRawUnsafe(
                            `ALTER TABLE "public"."${table}" DROP CONSTRAINT IF EXISTS "${safeCon}"`,
                        );
                    } else {
                        const safeIdx = row.indexname.replace(/"/g, '""');
                        await this.$executeRawUnsafe(
                            `DROP INDEX IF EXISTS "public"."${safeIdx}"`,
                        );
                    }
                    this.logger.log(
                        `Dropped legacy global unique index/constraint "${row.constraintname || row.indexname}" on ${table}`,
                    );
                }
            } catch (err: any) {
                this.logger.warn(
                    `Could not reconcile unique indexes for ${table}: ${err?.message || err}`,
                );
            }
        }
    }
}

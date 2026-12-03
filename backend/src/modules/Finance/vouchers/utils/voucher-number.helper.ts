import { Prisma } from '@prisma/client';

export type VoucherKind = 'PAYMENT' | 'RECEIPT' | 'JOURNAL' | 'CONTRA';

interface VoucherSequenceConfig {
  table: 'payment_vouchers' | 'receipt_vouchers' | 'journal_vouchers' | 'contra_vouchers';
  prefix: 'PV-' | 'RV-' | 'JV-' | 'CV-';
  delegate: 'paymentVoucher' | 'receiptVoucher' | 'journalVoucher' | 'contraVoucher';
}

const VOUCHER_CONFIGS: Record<VoucherKind, VoucherSequenceConfig> = {
  PAYMENT: { table: 'payment_vouchers', prefix: 'PV-', delegate: 'paymentVoucher' },
  RECEIPT: { table: 'receipt_vouchers', prefix: 'RV-', delegate: 'receiptVoucher' },
  JOURNAL: { table: 'journal_vouchers', prefix: 'JV-', delegate: 'journalVoucher' },
  CONTRA: { table: 'contra_vouchers', prefix: 'CV-', delegate: 'contraVoucher' },
};

function formatVoucherNumber(prefix: string, seq: number): string {
  return `${prefix}${seq.toString().padStart(4, '0')}`;
}

function parseVoucherSequence(records: Array<{ voucherNumber: string }>, prefix: string): number {
  const regex = new RegExp(`^${prefix}([0-9]+)$`);
  let max = 0;
  for (const r of records) {
    const match = typeof r?.voucherNumber === 'string' ? regex.exec(r.voucherNumber) : null;
    if (match) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > max) max = num;
    }
  }
  return max;
}

async function getMaxVoucherSequence(
  client: any,
  cfg: VoucherSequenceConfig,
  userId?: number,
): Promise<number> {
  const regexAnchor = `^${cfg.prefix}`;
  const regexPattern = `^${cfg.prefix}[0-9]+$`;

  if (typeof client?.$queryRaw === 'function') {
    try {
      const tableSql = Prisma.raw(`"${cfg.table}"`);
      const res: any =
        userId !== undefined
          ? await client.$queryRaw`
              SELECT COALESCE(MAX(NULLIF(regexp_replace("voucherNumber", ${regexAnchor}, ''), '')::INTEGER), 0) AS max_num
              FROM ${tableSql}
              WHERE "createdBy" = ${userId} AND "voucherNumber" ~ ${regexPattern}
            `
          : await client.$queryRaw`
              SELECT COALESCE(MAX(NULLIF(regexp_replace("voucherNumber", ${regexAnchor}, ''), '')::INTEGER), 0) AS max_num
              FROM ${tableSql}
              WHERE "voucherNumber" ~ ${regexPattern}
            `;
      return res && res[0] && res[0].max_num !== null ? Number(res[0].max_num) : 0;
    } catch {
      // Fall back to Prisma delegate query (used by mocked/non-Postgres tests)
    }
  }

  const where: any = { voucherNumber: { startsWith: cfg.prefix } };
  if (userId !== undefined) {
    where.createdBy = userId;
  }
  const records = await client[cfg.delegate].findMany({
    where,
    select: { voucherNumber: true },
  });
  return parseVoucherSequence(records || [], cfg.prefix);
}

export async function generateNextVoucherNumber(
  client: any,
  kind: VoucherKind,
  userId: number,
): Promise<string> {
  const cfg = VOUCHER_CONFIGS[kind];
  const max = await getMaxVoucherSequence(client, cfg, userId);
  return formatVoucherNumber(cfg.prefix, max + 1);
}

function isVoucherNumberUniqueViolation(err: any): { matched: boolean; isGlobalOnly: boolean } {
  if (!err || err.code !== 'P2002') {
    return { matched: false, isGlobalOnly: false };
  }
  const target = err.meta?.target;
  const targets = Array.isArray(target)
    ? target.map(String)
    : typeof target === 'string'
      ? [target]
      : [];
  const hasVoucherNumber = targets.some((t) => t.includes('voucherNumber'));
  const hasCreatedBy = targets.some((t) => t.includes('createdBy'));
  // If target explicitly names only voucherNumber (e.g. a legacy global unique index), treat as global-only
  const isGlobalOnly = hasVoucherNumber && !hasCreatedBy;
  return { matched: hasVoucherNumber || targets.length === 0, isGlobalOnly };
}

export async function createVoucherWithSequence<T>(
  tx: any,
  kind: VoucherKind,
  userId: number,
  createFn: (voucherNumber: string) => Promise<T>,
  maxAttempts = 5,
): Promise<T> {
  const cfg = VOUCHER_CONFIGS[kind];

  if (typeof tx?.$executeRaw === 'function') {
    try {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('voucher_' || ${cfg.prefix} || ${userId}::text))`;
    } catch {
      // Ignore in mocked/non-Postgres environments
    }
  }

  let candidateSeq = (await getMaxVoucherSequence(tx, cfg, userId)) + 1;
  const canUseSavepoint = typeof tx?.$executeRawUnsafe === 'function';

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const candidate = formatVoucherNumber(cfg.prefix, candidateSeq);
    if (canUseSavepoint) {
      await tx.$executeRawUnsafe('SAVEPOINT sp_voucher_create');
    }

    try {
      const created = await createFn(candidate);
      if (canUseSavepoint) {
        await tx.$executeRawUnsafe('RELEASE SAVEPOINT sp_voucher_create');
      }
      return created;
    } catch (err: any) {
      if (canUseSavepoint) {
        try {
          await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT sp_voucher_create');
        } catch {
          // Transaction already invalid or mock environment
        }
      }

      const { matched, isGlobalOnly } = isVoucherNumberUniqueViolation(err);
      if (!matched || attempt === maxAttempts - 1) {
        throw err;
      }

      // If a legacy global unique index without createdBy blocked insertion, jump past global max
      const scopeUserId = isGlobalOnly ? undefined : userId;
      const latestMax = await getMaxVoucherSequence(tx, cfg, scopeUserId);
      candidateSeq = Math.max(candidateSeq + 1, latestMax + 1);
    }
  }

  throw new Error(`Unable to allocate unique ${cfg.prefix} voucher number`);
}

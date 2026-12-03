import { AccountType, BalanceType, MasterStatus, TransactionType } from '@prisma/client';
import { LedgerService } from '../src/modules/Ledger/ledger.service';
import { TransactionService } from '../src/modules/Finance/transaction.service';
import { PaymentVoucherService } from '../src/modules/Finance/vouchers/payment-voucher/payment-voucher.service';
import { ReceiptVoucherService } from '../src/modules/Finance/vouchers/receipt-voucher/receipt-voucher.service';
import { JournalVoucherService } from '../src/modules/Finance/vouchers/journal-voucher/journal-voucher.service';

/**
 * Automated Regression Test Suite:
 * Bidirectional Payment, Receipt & Journal Voucher Impact Across All Ledger Views
 *
 * Covers:
 * 1. Exact user scenario: PV-0001 from Bank/Cash to General/LEDGER account (after JV-0001 Cr)
 *    appears on BOTH Bank Ledger and Supriya Nandvadekar Ledger, with isCreditorOrDebtor=false.
 * 2. Receipt Voucher (RV-0001) to/from General/LEDGER account appears on BOTH sides and
 *    tolerates inactive sub-statuses when master status is ACTIVE.
 * 3. Mixed PV+ON_ACCOUNT child JV ([Parent PV ID:]) visibility in General vs isolation in Debtor/Creditor.
 * 4. Debtor refund via Payment Voucher (PV-) & Creditor refund via Receipt Voucher (RV-) on both sides.
 * 5. Dual-role account consistency across Sundry Creditors, Sundry Debtors, and Group Ledger.
 * 6. Prior-period carryover opening balance & DD/MM/YYYY + 23:59:59.999Z endDate parity across summaries and detail.
 * 7. findOne accountType role resolution ('LEDGER' | 'BANK' | 'SUPPLIER' | 'CUSTOMER') for edit modals.
 */

function createInMemoryPrisma() {
  let seq = 1;
  const nextId = () => seq++;

  const db = {
    accountMaster: [] as any[],
    transaction: [] as any[],
    paymentVoucher: [] as any[],
    paymentVoucherItem: [] as any[],
    receiptVoucher: [] as any[],
    receiptVoucherItem: [] as any[],
    journalVoucher: [] as any[],
    journalVoucherItem: [] as any[],
    contraVoucher: [] as any[],
    voucherSettlement: [] as any[],
    purchaseInvoice: [] as any[],
    salesInvoice: [] as any[],
    group: [] as any[],
    subGroup: [] as any[],
    subSubGroup: [] as any[],
    subSubSubGroup: [] as any[],
    subSubSubSubGroup: [] as any[],
  };

  function matchCondition(val: any, cond: any): boolean {
    if (cond === undefined) return true;
    if (cond === null || typeof cond !== 'object' || cond instanceof Date) {
      if (val instanceof Date && cond instanceof Date) {
        return val.getTime() === cond.getTime();
      }
      return val === cond;
    }

    if (Array.isArray(cond)) {
      return JSON.stringify(val) === JSON.stringify(cond);
    }

    // Operator object
    const ops = Object.keys(cond);
    const isOperator = ops.some((k) =>
      ['in', 'notIn', 'not', 'contains', 'startsWith', 'endsWith', 'equals', 'hasSome', 'has', 'lt', 'lte', 'gt', 'gte', 'mode'].includes(k),
    );
    if (!isOperator) {
      return JSON.stringify(val) === JSON.stringify(cond);
    }

    const modeInsensitive = cond.mode === 'insensitive';

    if ('equals' in cond) {
      if (modeInsensitive && typeof val === 'string' && typeof cond.equals === 'string') {
        if (val.toLowerCase() !== cond.equals.toLowerCase()) return false;
      } else if (val !== cond.equals) {
        return false;
      }
    }
    if ('contains' in cond) {
      const sVal = String(val ?? '');
      const sNeedle = String(cond.contains ?? '');
      if (modeInsensitive) {
        if (!sVal.toLowerCase().includes(sNeedle.toLowerCase())) return false;
      } else if (!sVal.includes(sNeedle)) {
        return false;
      }
    }
    if ('startsWith' in cond) {
      const sVal = String(val ?? '');
      const sPrefix = String(cond.startsWith ?? '');
      if (modeInsensitive) {
        if (!sVal.toLowerCase().startsWith(sPrefix.toLowerCase())) return false;
      } else if (!sVal.startsWith(sPrefix)) {
        return false;
      }
    }
    if ('endsWith' in cond) {
      const sVal = String(val ?? '');
      const sSuffix = String(cond.endsWith ?? '');
      if (modeInsensitive) {
        if (!sVal.toLowerCase().endsWith(sSuffix.toLowerCase())) return false;
      } else if (!sVal.endsWith(sSuffix)) {
        return false;
      }
    }
    if ('in' in cond) {
      if (!Array.isArray(cond.in) || !cond.in.includes(val)) return false;
    }
    if ('notIn' in cond) {
      if (Array.isArray(cond.notIn) && cond.notIn.includes(val)) return false;
    }
    if ('not' in cond) {
      if (val === cond.not) return false;
    }
    if ('has' in cond) {
      if (!Array.isArray(val) || !val.includes(cond.has)) return false;
    }
    if ('hasSome' in cond) {
      if (!Array.isArray(val) || !cond.hasSome.some((x: any) => val.includes(x))) return false;
    }
    if ('lt' in cond && cond.lt !== undefined) {
      const a = val instanceof Date ? val.getTime() : Number(val);
      const b = cond.lt instanceof Date ? cond.lt.getTime() : Number(cond.lt);
      if (!(a < b)) return false;
    }
    if ('lte' in cond && cond.lte !== undefined) {
      const a = val instanceof Date ? val.getTime() : Number(val);
      const b = cond.lte instanceof Date ? cond.lte.getTime() : Number(cond.lte);
      if (!(a <= b)) return false;
    }
    if ('gt' in cond && cond.gt !== undefined) {
      const a = val instanceof Date ? val.getTime() : Number(val);
      const b = cond.gt instanceof Date ? cond.gt.getTime() : Number(cond.gt);
      if (!(a > b)) return false;
    }
    if ('gte' in cond && cond.gte !== undefined) {
      const a = val instanceof Date ? val.getTime() : Number(val);
      const b = cond.gte instanceof Date ? cond.gte.getTime() : Number(cond.gte);
      if (!(a >= b)) return false;
    }

    return true;
  }

  function matchWhere(row: any, where?: any): boolean {
    if (!where) return true;
    for (const [key, cond] of Object.entries(where)) {
      if (cond === undefined) continue;
      if (key === 'OR') {
        if (!Array.isArray(cond) || !cond.some((sub) => matchWhere(row, sub))) return false;
        continue;
      }
      if (key === 'AND') {
        if (!Array.isArray(cond) || !cond.every((sub) => matchWhere(row, sub))) return false;
        continue;
      }
      if (!matchCondition(row[key], cond)) return false;
    }
    return true;
  }

  function applyOrderBy(rows: any[], orderBy?: any): any[] {
    if (!orderBy) return rows;
    const [[field, dir]] = Object.entries(orderBy);
    return [...rows].sort((a, b) => {
      const av = a[field] instanceof Date ? a[field].getTime() : a[field];
      const bv = b[field] instanceof Date ? b[field].getTime() : b[field];
      if (av < bv) return dir === 'desc' ? 1 : -1;
      if (av > bv) return dir === 'desc' ? -1 : 1;
      return 0;
    });
  }

  function buildTableDelegate(tableName: keyof typeof db, itemRelationName?: keyof typeof db, itemFk?: string) {
    const hydrate = (row: any, include?: any) => {
      const copy = { ...row };
      if (!include) return copy;

      if (include.transactions && tableName === 'accountMaster') {
        const txWhere = typeof include.transactions === 'object' ? include.transactions.where : undefined;
        copy.transactions = db.transaction.filter(
          (t) => t.accountId === row.id && matchWhere(t, txWhere),
        );
      }

      if (include.items && itemRelationName && itemFk) {
        const rawItems = (db[itemRelationName] as any[]).filter((it) => it[itemFk] === row.id);
        copy.items = rawItems.map((it) => {
          const itemCopy = { ...it };
          if (include.items?.include?.account) {
            const acc = db.accountMaster.find((a) => a.id === it.accountId);
            itemCopy.account = acc ? { ...acc } : null;
          }
          return itemCopy;
        });
      }

      if (include.bankCashLedger) {
        const bank = db.accountMaster.find((a) => a.id === row.bankCashLedgerId);
        copy.bankCashLedger = bank ? { ...bank } : null;
      }

      return copy;
    };

    return {
      findMany: async (args: any = {}) => {
        let rows = (db[tableName] as any[]).filter((r) => matchWhere(r, args.where));
        rows = applyOrderBy(rows, args.orderBy);
        return rows.map((r) => hydrate(r, args.include));
      },
      findFirst: async (args: any = {}) => {
        const rows = (db[tableName] as any[]).filter((r) => matchWhere(r, args.where));
        const ordered = applyOrderBy(rows, args.orderBy);
        return ordered[0] ? hydrate(ordered[0], args.include) : null;
      },
      findUnique: async (args: any = {}) => {
        const row = (db[tableName] as any[]).find((r) => matchWhere(r, args.where));
        return row ? hydrate(row, args.include) : null;
      },
      create: async (args: any) => {
        const { items: nestedItems, ...restData } = args.data;
        const created: any = {
          id: restData.id ?? nextId(),
          createdAt: restData.createdAt ?? new Date(),
          updatedAt: restData.updatedAt ?? new Date(),
          ...restData,
        };
        (db[tableName] as any[]).push(created);

        if (nestedItems?.create && itemRelationName && itemFk) {
          for (const sub of nestedItems.create) {
            (db[itemRelationName] as any[]).push({
              id: nextId(),
              [itemFk]: created.id,
              ...sub,
            });
          }
        }
        return hydrate(created, args.include);
      },
      createMany: async (args: any) => {
        for (const item of args.data) {
          (db[tableName] as any[]).push({
            id: item.id ?? nextId(),
            createdAt: item.createdAt ?? new Date(),
            updatedAt: item.updatedAt ?? new Date(),
            ...item,
          });
        }
        return { count: args.data.length };
      },
      update: async (args: any) => {
        const row = (db[tableName] as any[]).find((r) => matchWhere(r, args.where));
        if (!row) throw new Error(`Record not found for update on ${String(tableName)}`);
        Object.assign(row, args.data, { updatedAt: new Date() });
        return hydrate(row, args.include);
      },
      updateMany: async (args: any) => {
        let count = 0;
        for (const row of db[tableName] as any[]) {
          if (matchWhere(row, args.where)) {
            Object.assign(row, args.data, { updatedAt: new Date() });
            count++;
          }
        }
        return { count };
      },
      delete: async (args: any) => {
        const idx = (db[tableName] as any[]).findIndex((r) => matchWhere(r, args.where));
        if (idx === -1) throw new Error(`Record not found for delete on ${String(tableName)}`);
        const [removed] = (db[tableName] as any[]).splice(idx, 1);
        return removed;
      },
      deleteMany: async (args: any = {}) => {
        const list = db[tableName] as any[];
        let count = 0;
        for (let i = list.length - 1; i >= 0; i--) {
          if (matchWhere(list[i], args.where)) {
            list.splice(i, 1);
            count++;
          }
        }
        return { count };
      },
    };
  }

  const prisma: any = {
    db,
    $transaction: async (arg: any) => {
      if (typeof arg === 'function') return arg(prisma);
      if (Array.isArray(arg)) return Promise.all(arg);
      return arg;
    },
    $queryRaw: async () => {
      throw new Error('Test fallback sequence generation');
    },
    $executeRaw: async () => 1,
    accountMaster: buildTableDelegate('accountMaster'),
    transaction: buildTableDelegate('transaction'),
    paymentVoucher: buildTableDelegate('paymentVoucher', 'paymentVoucherItem', 'paymentVoucherId'),
    receiptVoucher: buildTableDelegate('receiptVoucher', 'receiptVoucherItem', 'receiptVoucherId'),
    journalVoucher: buildTableDelegate('journalVoucher', 'journalVoucherItem', 'journalVoucherId'),
    contraVoucher: buildTableDelegate('contraVoucher'),
    voucherSettlement: buildTableDelegate('voucherSettlement'),
    purchaseInvoice: buildTableDelegate('purchaseInvoice'),
    salesInvoice: buildTableDelegate('salesInvoice'),
    group: buildTableDelegate('group'),
    subGroup: buildTableDelegate('subGroup'),
    subSubGroup: buildTableDelegate('subSubGroup'),
    subSubSubGroup: buildTableDelegate('subSubSubGroup'),
    subSubSubSubGroup: buildTableDelegate('subSubSubSubGroup'),
  };

  return prisma;
}

async function runTests() {
  console.log('--- Starting Bidirectional Payment & Receipt Ledger Regression Tests ---');
  let passed = 0;
  let total = 0;

  function assert(condition: boolean, name: string, detail?: string) {
    total++;
    if (condition) {
      console.log(`[PASS] ${name}`);
      passed++;
    } else {
      console.error(`[FAIL] ${name}${detail ? ` -> ${detail}` : ''}`);
      process.exitCode = 1;
    }
  }

  // =========================================================================
  // TEST 1: User Exact Scenario — PV-0001 from Bank/Cash to General/LEDGER
  // =========================================================================
  {
    const prisma = createInMemoryPrisma();
    const txService = new TransactionService(prisma);
    const pvService = new PaymentVoucherService(prisma, txService);
    const jvService = new JournalVoucherService(prisma, txService);
    const ledgerService = new LedgerService(prisma);
    const userId = 1;

    const shishanBank = await prisma.accountMaster.create({
      data: {
        userId,
        accountName: 'Shishan Samiti Patsanstha Nesari',
        accountType: AccountType.Bank,
        groupName: ['Bank & Cash'],
        status: MasterStatus.ACTIVE,
        supplierOpeningBalance: 10000,
        supplierBalanceType: BalanceType.Dr,
      },
    });
    const supriyaLedger = await prisma.accountMaster.create({
      data: {
        userId,
        accountName: 'Supriya Nandvadekar',
        accountType: null,
        groupName: ['Indirect Expense'],
        status: MasterStatus.ACTIVE,
      },
    });
    const supriyaSalary = await prisma.accountMaster.create({
      data: {
        userId,
        accountName: 'Supriya nandvadekar Salary',
        accountType: null,
        groupName: ['Indirect Expense'],
        status: MasterStatus.ACTIVE,
      },
    });

    // Step 1: 30/04/2026 JV credits Supriya Nandvadekar ₹4,500 and debits Salary ₹4,500
    await jvService.create(
      {
        voucherDate: '2026-04-30',
        bankCashLedgerId: supriyaLedger.id,
        narration: 'Supriya Nandvadekar March Payout',
        items: [{ accountId: supriyaSalary.id, amount: 4500 }],
      } as any,
      userId,
    );

    // Step 2: 02/05/2026 PV-0001 pays ₹4,500 from Shishan Samiti to Supriya Nandvadekar (LEDGER)
    const createdPV = await pvService.create(
      {
        voucherDate: '2026-05-02',
        bankCashLedgerId: shishanBank.id,
        paymentMode: 'BANK_TRANSFER',
        narration: 'March Payout',
        items: [{ accountId: supriyaLedger.id, amount: 4500, accountType: 'LEDGER' }],
      } as any,
      userId,
    );
    assert(createdPV.voucherNumber === 'PV-0001', `Test 1a: Created Payment Voucher PV-0001 (got ${createdPV.voucherNumber})`);

    // Bank side: Summary & Detailed Ledger
    const bankSummary = await ledgerService.getBankCashSummary(
      { startDate: '2026-04-01', endDate: '2027-03-31', group: 'Bank' },
      userId,
    );
    const bankSummaryRow = bankSummary.find((r) => r.id === shishanBank.id);
    assert(
      Boolean(bankSummaryRow && bankSummaryRow.openingBalance === 10000 && bankSummaryRow.credit === 4500 && bankSummaryRow.closingBalance === 5500),
      'Test 1b: Bank summary reflects PV-0001 Cr ₹4,500 (closing 5,500)',
      JSON.stringify(bankSummaryRow),
    );

    const bankDetail = await ledgerService.getDetailedLedger(shishanBank.id, userId, '01/04/2026', '31/03/2027', 'Bank');
    const bankPvRow = bankDetail.items.find((i: any) => i.voucherNo === 'PV-0001');
    assert(
      Boolean(bankPvRow && bankPvRow.credit === 4500 && bankPvRow.balance === 5500 && !bankDetail.isCreditorOrDebtor),
      'Test 1c: Bank detailed ledger shows PV-0001 Cr ₹4,500',
      JSON.stringify(bankDetail),
    );

    // Counterparty side: Group Summary & Detailed Ledger (both Group Ledger type and untyped)
    const groupSummary = await ledgerService.getGroupLedgersSummary(
      { startDate: '01/04/2026', endDate: '31/03/2027' },
      userId,
    );
    const supriyaSummaryRow = groupSummary.find((r) => r.id === supriyaLedger.id);
    assert(
      Boolean(supriyaSummaryRow && supriyaSummaryRow.debit === 4500 && supriyaSummaryRow.credit === 4500 && supriyaSummaryRow.closingBalance === 0),
      'Test 1d: Group summary shows BOTH JV Cr ₹4,500 and PV Dr ₹4,500 on Supriya Nandvadekar',
      JSON.stringify(supriyaSummaryRow),
    );

    const supriyaDetail = await ledgerService.getDetailedLedger(supriyaLedger.id, userId, '01/04/2026', '31/03/2027', 'Group Ledger');
    const supriyaDetailUntyped = await ledgerService.getDetailedLedger(supriyaLedger.id, userId, '01/04/2026', '31/03/2027');
    const supriyaJvRow = supriyaDetail.items.find((i: any) => i.voucherNo === 'JV-0001');
    const supriyaPvRow = supriyaDetail.items.find((i: any) => i.voucherNo === 'PV-0001');
    const opRow = supriyaDetail.items[0];
    assert(
      supriyaDetail.isCreditorOrDebtor === false &&
        supriyaDetail.isCreditorLedger === false &&
        supriyaDetail.periodDebit === 4500 &&
        supriyaDetail.periodCredit === 4500 &&
        Boolean(supriyaJvRow && supriyaJvRow.credit === 4500 && supriyaJvRow.balance === -4500) &&
        Boolean(supriyaPvRow && supriyaPvRow.debit === 4500 && supriyaPvRow.balance === 0 && supriyaPvRow.particulars === 'Payment' && supriyaPvRow.narration === 'March Payout' && supriyaPvRow.unallocated === null) &&
        new Date(opRow.date).toISOString().startsWith('2026-04-01') &&
        supriyaDetailUntyped.items.some((i: any) => i.voucherNo === 'PV-0001'),
      'Test 1e: Supriya Nandvadekar detailed ledger shows BOTH JV-0001 and PV-0001 with isCreditorOrDebtor=false and valid startDate opening date',
      JSON.stringify(supriyaDetail),
    );
  }

  // =========================================================================
  // TEST 2: Receipt Voucher (RV-0001) to/from General/LEDGER + sub-status tolerance
  // =========================================================================
  {
    const prisma = createInMemoryPrisma();
    const txService = new TransactionService(prisma);
    const rvService = new ReceiptVoucherService(prisma, txService);
    const ledgerService = new LedgerService(prisma);
    const userId = 2;

    const cashAcc = await prisma.accountMaster.create({
      data: {
        userId,
        accountName: 'Petty Cash',
        accountType: AccountType.Cash,
        groupName: ['Bank & Cash'],
        status: MasterStatus.ACTIVE,
      },
    });
    const miscIncome = await prisma.accountMaster.create({
      data: {
        userId,
        accountName: 'Miscellaneous Rebate',
        accountType: null,
        groupName: ['Indirect Income'],
        status: MasterStatus.ACTIVE,
        customerStatus: MasterStatus.INACTIVE,
        supplierStatus: MasterStatus.INACTIVE,
      },
    });

    const createdRV = await rvService.create(
      {
        voucherDate: '2026-05-05',
        bankCashLedgerId: cashAcc.id,
        paymentMode: 'CASH',
        narration: 'Commission received',
        items: [{ accountId: miscIncome.id, amount: 1200, accountType: 'LEDGER' }],
      } as any,
      userId,
    );
    assert(createdRV.voucherNumber === 'RV-0001', `Test 2a: Receipt created for General/LEDGER account even with INACTIVE sub-statuses`);

    const cashDetail = await ledgerService.getDetailedLedger(cashAcc.id, userId, '2026-04-01', '2027-03-31', 'Cash');
    const incomeDetail = await ledgerService.getDetailedLedger(miscIncome.id, userId, '2026-04-01', '2027-03-31', 'Group Ledger');
    const groupSum = await ledgerService.getGroupLedgersSummary({ startDate: '2026-04-01', endDate: '2027-03-31' }, userId);
    const incomeSum = groupSum.find((r) => r.id === miscIncome.id);

    assert(
      cashDetail.items.some((i: any) => i.voucherNo === 'RV-0001' && i.debit === 1200) &&
        incomeDetail.items.some((i: any) => i.voucherNo === 'RV-0001' && i.credit === 1200 && i.particulars === 'Receipt') &&
        incomeDetail.isCreditorOrDebtor === false &&
        Boolean(incomeSum && incomeSum.credit === 1200),
      'Test 2b: Receipt RV-0001 shows on BOTH Cash (Dr 1200) and Miscellaneous Rebate General Ledger (Cr 1200)',
    );
  }

  // =========================================================================
  // TEST 3: Mixed PV + ON_ACCOUNT Linked Child JV [Parent PV ID:] Visibility
  // =========================================================================
  {
    const prisma = createInMemoryPrisma();
    const txService = new TransactionService(prisma);
    const pvService = new PaymentVoucherService(prisma, txService);
    const ledgerService = new LedgerService(prisma);
    const userId = 3;

    const bank = await prisma.accountMaster.create({
      data: { userId, accountName: 'HDFC Bank', accountType: AccountType.Bank, groupName: ['Bank & Cash'], status: MasterStatus.ACTIVE },
    });
    const genAcc = await prisma.accountMaster.create({
      data: { userId, accountName: 'Staff Welfare', accountType: null, groupName: ['Indirect Expense'], status: MasterStatus.ACTIVE },
    });

    await pvService.create(
      {
        voucherDate: '2026-06-01',
        bankCashLedgerId: bank.id,
        paymentMode: 'BANK_TRANSFER',
        narration: 'Mixed Expense',
        items: [
          {
            accountId: genAcc.id,
            amount: 1000,
            accountType: 'LEDGER',
            settlements: [
              { settlementType: 'ADVANCE', settledAmount: 700 },
              { settlementType: 'ON_ACCOUNT', settledAmount: 300 },
            ],
          },
        ],
      } as any,
      userId,
    );

    const genDetail = await ledgerService.getDetailedLedger(genAcc.id, userId, '2026-04-01', '2027-03-31', 'Group Ledger');
    const hasPV = genDetail.items.some((i: any) => i.voucherNo === 'PV-0001' && i.debit === 700);
    const hasLinkedJV = genDetail.items.some((i: any) => i.voucherNo === 'JV-0001' && i.debit === 300);
    assert(
      hasPV && hasLinkedJV && genDetail.periodDebit === 1000,
      'Test 3: General Ledger displays BOTH PV-0001 (700) and child linked JV-0001 ([Parent PV ID:]) (300)',
      JSON.stringify(genDetail.items),
    );
  }

  // =========================================================================
  // TEST 4: Debtor Refund (PV-) & Creditor Refund (RV-) on BOTH sides
  // =========================================================================
  {
    const prisma = createInMemoryPrisma();
    const txService = new TransactionService(prisma);
    const pvService = new PaymentVoucherService(prisma, txService);
    const rvService = new ReceiptVoucherService(prisma, txService);
    const ledgerService = new LedgerService(prisma);
    const userId = 4;

    const bank = await prisma.accountMaster.create({
      data: { userId, accountName: 'SBI Bank', accountType: AccountType.Bank, groupName: ['Bank & Cash'], status: MasterStatus.ACTIVE },
    });
    const customer = await prisma.accountMaster.create({
      data: {
        userId,
        accountName: 'Alpha Customer',
        accountType: AccountType.CUSTOMER,
        customerCode: 'CUST-01',
        groupName: ['SUNDRY_DEBTORS'],
        status: MasterStatus.ACTIVE,
        customerStatus: MasterStatus.ACTIVE,
      },
    });
    const supplier = await prisma.accountMaster.create({
      data: {
        userId,
        accountName: 'Beta Supplier',
        accountType: AccountType.SUPPLIER,
        supplierCode: 'SUPP-01',
        groupName: ['SUNDRY_CREDITORS'],
        status: MasterStatus.ACTIVE,
        supplierStatus: MasterStatus.ACTIVE,
      },
    });

    // Customer: Sales 2000, Receipt 2500, Refund Payment 500
    await txService.recordTransaction({
      accountId: customer.id,
      userId,
      bookingDate: new Date('2026-05-01'),
      invoiceNumber: 'SINV-001',
      transactionType: TransactionType.Sales,
      amount: 2000,
      entryType: BalanceType.Dr,
    });
    await rvService.create(
      {
        voucherDate: '2026-05-02',
        bankCashLedgerId: bank.id,
        narration: 'Overpayment received',
        items: [{ accountId: customer.id, amount: 2500, accountType: 'CUSTOMER' }],
      } as any,
      userId,
    );
    await pvService.create(
      {
        voucherDate: '2026-05-03',
        bankCashLedgerId: bank.id,
        narration: 'Customer excess refund',
        items: [{ accountId: customer.id, amount: 500, accountType: 'CUSTOMER' }],
      } as any,
      userId,
    );

    const debtorsSum = await ledgerService.getDebtorsSummary({ startDate: '2026-04-01', endDate: '2027-03-31' }, userId);
    const custSum = debtorsSum.find((d) => d.id === customer.id);
    const custDetail = await ledgerService.getDetailedLedger(customer.id, userId, '2026-04-01', '2027-03-31', 'Sundry Debtors');
    const custRefundRow = custDetail.items.find((i: any) => i.voucherNo === 'PV-0001');

    assert(
      Boolean(custSum && custSum.debit === 2500 && custSum.credit === 2500 && custSum.closingBalance === 0) &&
        Boolean(custRefundRow && custRefundRow.debit === 500 && custRefundRow.particulars === 'Payment') &&
        custDetail.periodDebit === 2500 &&
        custDetail.periodCredit === 2500,
      'Test 4a: Debtor refund PV-0001 (Dr 500) appears on BOTH Debtors Summary and Customer Detailed Ledger',
      JSON.stringify({ custSum, custRefundRow }),
    );

    // Supplier: Purchase 3000, Payment 3200, Refund Receipt 200
    await txService.recordTransaction({
      accountId: supplier.id,
      userId,
      bookingDate: new Date('2026-05-10'),
      invoiceNumber: 'PINV-001',
      transactionType: TransactionType.Purchase,
      amount: 3000,
      entryType: BalanceType.Cr,
    });
    await pvService.create(
      {
        voucherDate: '2026-05-11',
        bankCashLedgerId: bank.id,
        narration: 'Advance overpaid',
        items: [{ accountId: supplier.id, amount: 3200, accountType: 'SUPPLIER' }],
      } as any,
      userId,
    );
    await rvService.create(
      {
        voucherDate: '2026-05-12',
        bankCashLedgerId: bank.id,
        narration: 'Supplier refund received',
        items: [{ accountId: supplier.id, amount: 200, accountType: 'SUPPLIER' }],
      } as any,
      userId,
    );

    const creditorsSum = await ledgerService.getCreditorsSummary({ startDate: '2026-04-01', endDate: '2027-03-31' }, userId);
    const suppSum = creditorsSum.find((c) => c.id === supplier.id);
    const suppDetail = await ledgerService.getDetailedLedger(supplier.id, userId, '2026-04-01', '2027-03-31', 'Sundry Creditors');
    const suppRefundRow = suppDetail.items.find((i: any) => i.voucherNo === 'RV-0002');

    assert(
      Boolean(suppSum && suppSum.credit === 3200 && suppSum.debit === 3200 && suppSum.closingBalance === 0) &&
        Boolean(suppRefundRow && suppRefundRow.credit === 200 && suppRefundRow.particulars === 'Receipt') &&
        suppDetail.periodDebit === 3200 &&
        suppDetail.periodCredit === 3200,
      'Test 4b: Creditor refund RV-0002 (Cr 200) appears on BOTH Creditors Summary and Supplier Detailed Ledger',
      JSON.stringify({ suppSum, suppRefundRow }),
    );
  }

  // =========================================================================
  // TEST 5: Dual-Role Account Isolation (Creditor/Debtor) vs Combined (Group Ledger)
  // =========================================================================
  {
    const prisma = createInMemoryPrisma();
    const txService = new TransactionService(prisma);
    const pvService = new PaymentVoucherService(prisma, txService);
    const rvService = new ReceiptVoucherService(prisma, txService);
    const ledgerService = new LedgerService(prisma);
    const userId = 5;

    const bank = await prisma.accountMaster.create({
      data: { userId, accountName: 'ICICI Bank', accountType: AccountType.Bank, groupName: ['Bank & Cash'], status: MasterStatus.ACTIVE },
    });
    const dualAcc = await prisma.accountMaster.create({
      data: {
        userId,
        accountName: 'Apex Dual Entity',
        accountType: null,
        supplierCode: 'SUP-DUAL',
        customerCode: 'CUST-DUAL',
        groupName: ['SUNDRY_CREDITORS', 'SUNDRY_DEBTORS'],
        supplierOpeningBalance: 1000,
        supplierBalanceType: BalanceType.Cr,
        customerOpeningBalance: 400,
        customerBalanceType: BalanceType.Dr,
        status: MasterStatus.ACTIVE,
        supplierStatus: MasterStatus.ACTIVE,
        customerStatus: MasterStatus.ACTIVE,
      },
    });

    await txService.recordTransaction({
      accountId: dualAcc.id,
      userId,
      bookingDate: new Date('2026-05-01'),
      invoiceNumber: 'PINV-D1',
      transactionType: TransactionType.Purchase,
      amount: 500,
      entryType: BalanceType.Cr,
    });
    await pvService.create(
      {
        voucherDate: '2026-05-02',
        bankCashLedgerId: bank.id,
        narration: 'Supplier payment',
        items: [{ accountId: dualAcc.id, amount: 200, accountType: 'SUPPLIER' }],
      } as any,
      userId,
    );
    await txService.recordTransaction({
      accountId: dualAcc.id,
      userId,
      bookingDate: new Date('2026-05-03'),
      invoiceNumber: 'SINV-D1',
      transactionType: TransactionType.Sales,
      amount: 800,
      entryType: BalanceType.Dr,
    });
    await rvService.create(
      {
        voucherDate: '2026-05-04',
        bankCashLedgerId: bank.id,
        narration: 'Customer receipt',
        items: [{ accountId: dualAcc.id, amount: 300, accountType: 'CUSTOMER' }],
      } as any,
      userId,
    );

    const credDetail = await ledgerService.getDetailedLedger(dualAcc.id, userId, '2026-04-01', '2027-03-31', 'Sundry Creditors');
    const debtDetail = await ledgerService.getDetailedLedger(dualAcc.id, userId, '2026-04-01', '2027-03-31', 'Sundry Debtors');
    const groupDetail = await ledgerService.getDetailedLedger(dualAcc.id, userId, '2026-04-01', '2027-03-31', 'Group Ledger');

    assert(
      credDetail.isCreditorLedger === true &&
        credDetail.isCreditorOrDebtor === true &&
        credDetail.openingBalance === 1000 &&
        credDetail.periodDebit === 200 &&
        credDetail.periodCredit === 500 &&
        !credDetail.items.some((i: any) => i.voucherNo === 'RV-0001' || i.voucherNo === 'SINV-D1'),
      'Test 5a: Dual-role Creditor view isolates supplier transactions and opening balance',
    );
    assert(
      debtDetail.isCreditorLedger === false &&
        debtDetail.isCreditorOrDebtor === true &&
        debtDetail.openingBalance === 400 &&
        debtDetail.periodDebit === 800 &&
        debtDetail.periodCredit === 300 &&
        !debtDetail.items.some((i: any) => i.voucherNo === 'PV-0001' || i.voucherNo === 'PINV-D1'),
      'Test 5b: Dual-role Debtor view isolates customer transactions and opening balance',
    );
    assert(
      groupDetail.isCreditorLedger === false &&
        groupDetail.isCreditorOrDebtor === true &&
        groupDetail.items.some((i: any) => i.voucherNo === 'PINV-D1') &&
        groupDetail.items.some((i: any) => i.voucherNo === 'PV-0001') &&
        groupDetail.items.some((i: any) => i.voucherNo === 'SINV-D1') &&
        groupDetail.items.some((i: any) => i.voucherNo === 'RV-0001'),
      'Test 5c: Dual-role Group Ledger view combines ALL Supplier & Customer postings',
    );
  }

  // =========================================================================
  // TEST 6: Prior Carryover Opening Balance & DD/MM/YYYY + End-of-Day Parity
  // =========================================================================
  {
    const prisma = createInMemoryPrisma();
    const txService = new TransactionService(prisma);
    const ledgerService = new LedgerService(prisma);
    const userId = 6;

    const bank = await prisma.accountMaster.create({
      data: {
        userId,
        accountName: 'Axis Bank',
        accountType: AccountType.Bank,
        groupName: ['Bank & Cash'],
        supplierOpeningBalance: 5000,
        supplierBalanceType: BalanceType.Dr,
        status: MasterStatus.ACTIVE,
      },
    });
    const expAcc = await prisma.accountMaster.create({
      data: {
        userId,
        accountName: 'Office Rent',
        accountType: null,
        groupName: ['Indirect Expense'],
        supplierOpeningBalance: 1000,
        supplierBalanceType: BalanceType.Dr,
        status: MasterStatus.ACTIVE,
      },
    });

    // Prior-period transaction on 2026-03-15 (before startDate 01/04/2026)
    await txService.recordTransaction({
      accountId: bank.id,
      userId,
      bookingDate: new Date('2026-03-15T10:00:00Z'),
      invoiceNumber: 'PV-PRIOR',
      transactionType: TransactionType.Payment,
      amount: 1200,
      entryType: BalanceType.Cr,
    });
    await txService.recordTransaction({
      accountId: expAcc.id,
      userId,
      bookingDate: new Date('2026-03-15T10:00:00Z'),
      invoiceNumber: 'PV-PRIOR',
      transactionType: TransactionType.Payment,
      amount: 1200,
      entryType: BalanceType.Dr,
    });

    // End-of-day transaction on 2027-03-31T18:30:00Z
    await txService.recordTransaction({
      accountId: bank.id,
      userId,
      bookingDate: new Date('2027-03-31T18:30:00Z'),
      invoiceNumber: 'PV-EOD',
      transactionType: TransactionType.Payment,
      amount: 300,
      entryType: BalanceType.Cr,
    });
    await txService.recordTransaction({
      accountId: expAcc.id,
      userId,
      bookingDate: new Date('2027-03-31T18:30:00Z'),
      invoiceNumber: 'PV-EOD',
      transactionType: TransactionType.Payment,
      amount: 300,
      entryType: BalanceType.Dr,
    });

    const bankSum = await ledgerService.getBankCashSummary({ startDate: '01/04/2026', endDate: '31/03/2027', group: 'Bank' }, userId);
    const bankDetail = await ledgerService.getDetailedLedger(bank.id, userId, '01/04/2026', '31/03/2027', 'Bank');
    const groupSum = await ledgerService.getGroupLedgersSummary({ startDate: '01/04/2026', endDate: '31/03/2027' }, userId);
    const expSumRow = groupSum.find((r) => r.id === expAcc.id);
    const expDetail = await ledgerService.getDetailedLedger(expAcc.id, userId, '01/04/2026', '31/03/2027', 'Group Ledger');

    assert(
      bankSum[0]?.openingBalance === 3800 &&
        bankDetail.openingBalance === 3800 &&
        bankSum[0]?.credit === 300 &&
        bankDetail.periodCredit === 300 &&
        bankDetail.items.some((i: any) => i.voucherNo === 'PV-EOD'),
      'Test 6a: Bank Summary & Detailed Ledger match on prior carryover (3800) and EOD 31/03/2027 entry',
      JSON.stringify({ bankSum, bankDetail }),
    );
    assert(
      expSumRow?.openingBalance === 2200 &&
        expDetail.openingBalance === 2200 &&
        expSumRow?.debit === 300 &&
        expDetail.periodDebit === 300 &&
        expDetail.items.some((i: any) => i.voucherNo === 'PV-EOD'),
      'Test 6b: Group Summary & General Detailed Ledger match on prior carryover (2200) and EOD 31/03/2027 entry',
      JSON.stringify({ expSumRow, expDetail }),
    );
  }

  // =========================================================================
  // TEST 7: findOne Role Resolution ('LEDGER' | 'BANK' | 'SUPPLIER' | 'CUSTOMER')
  // =========================================================================
  {
    const prisma = createInMemoryPrisma();
    const txService = new TransactionService(prisma);
    const pvService = new PaymentVoucherService(prisma, txService);
    const rvService = new ReceiptVoucherService(prisma, txService);
    const jvService = new JournalVoucherService(prisma, txService);
    const userId = 7;

    const bank = await prisma.accountMaster.create({
      data: { userId, accountName: 'Kotak Bank', accountType: AccountType.Bank, groupName: ['Bank & Cash'], status: MasterStatus.ACTIVE },
    });
    const generalAcc = await prisma.accountMaster.create({
      data: { userId, accountName: 'Supriya Nandvadekar', accountType: null, groupName: ['Indirect Expense'], status: MasterStatus.ACTIVE },
    });
    const suppAcc = await prisma.accountMaster.create({
      data: { userId, accountName: 'Raw Supplier', accountType: AccountType.SUPPLIER, supplierCode: 'S1', groupName: ['SUNDRY_CREDITORS'], status: MasterStatus.ACTIVE },
    });
    const custAcc = await prisma.accountMaster.create({
      data: { userId, accountName: 'Retail Customer', accountType: AccountType.CUSTOMER, customerCode: 'C1', groupName: ['SUNDRY_DEBTORS'], status: MasterStatus.ACTIVE, customerStatus: MasterStatus.ACTIVE },
    });

    const pv = await pvService.create(
      {
        voucherDate: '2026-05-02',
        bankCashLedgerId: bank.id,
        items: [
          { accountId: generalAcc.id, amount: 100, accountType: 'LEDGER' },
          { accountId: custAcc.id, amount: 50, accountType: 'CUSTOMER' },
          { accountId: suppAcc.id, amount: 75, accountType: 'SUPPLIER' },
        ],
      } as any,
      userId,
    );
    const rv = await rvService.create(
      {
        voucherDate: '2026-05-03',
        bankCashLedgerId: bank.id,
        items: [
          { accountId: generalAcc.id, amount: 200, accountType: 'LEDGER' },
          { accountId: suppAcc.id, amount: 60, accountType: 'SUPPLIER' },
        ],
      } as any,
      userId,
    );
    const jv = await jvService.create(
      {
        voucherDate: '2026-05-04',
        bankCashLedgerId: bank.id,
        items: [{ accountId: generalAcc.id, amount: 300 }],
      } as any,
      userId,
    );

    const pvFetched = await pvService.findOne(pv.id, userId);
    const rvFetched = await rvService.findOne(rv.id, userId);
    const jvFetched = await jvService.findOne(jv.id, userId);

    const pvGen = pvFetched.items.find((i: any) => i.accountId === generalAcc.id);
    const pvCust = pvFetched.items.find((i: any) => i.accountId === custAcc.id);
    const pvSupp = pvFetched.items.find((i: any) => i.accountId === suppAcc.id);
    const rvGen = rvFetched.items.find((i: any) => i.accountId === generalAcc.id);
    const rvSupp = rvFetched.items.find((i: any) => i.accountId === suppAcc.id);
    const jvGen = jvFetched.items.find((i: any) => i.accountId === generalAcc.id);

    assert(
      pvGen?.accountType === 'LEDGER' &&
        pvCust?.accountType === 'CUSTOMER' &&
        pvSupp?.accountType === 'SUPPLIER' &&
        rvGen?.accountType === 'LEDGER' &&
        rvSupp?.accountType === 'SUPPLIER' &&
        jvGen?.accountType === 'LEDGER',
      'Test 7: findOne resolves accurate accountType (LEDGER/CUSTOMER/SUPPLIER/BANK) across PV, RV, JV',
      JSON.stringify({ pvGen, pvCust, pvSupp, rvGen, rvSupp, jvGen }),
    );
  }

  console.log(`\nBidirectional Voucher & Ledger Test Summary: ${passed}/${total} passed.`);
  if (passed !== total) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});

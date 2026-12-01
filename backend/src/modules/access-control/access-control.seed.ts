import { PrismaClient } from '@prisma/client';

export interface ModuleSeedNode {
  moduleKey: string;
  moduleName: string;
  displayOrder: number;
  children?: ModuleSeedNode[];
}

export const MODULES_HIERARCHY_SEED: ModuleSeedNode[] = [
  {
    moduleKey: 'DASHBOARD',
    moduleName: 'Dashboard',
    displayOrder: 10,
  },
  {
    moduleKey: 'REPORT',
    moduleName: 'Report',
    displayOrder: 20,
    children: [
      { moduleKey: 'REPORT_ALL', moduleName: 'All Reports Summary', displayOrder: 21 },
      {
        moduleKey: 'REPORT_PURCHASE',
        moduleName: 'Purchase Reports',
        displayOrder: 22,
        children: [
          {
            moduleKey: 'REPORT_PURCHASE_SUMMARY',
            moduleName: 'Purchase Summary Report',
            displayOrder: 221,
          },
          {
            moduleKey: 'REPORT_PURCHASE_OUTSTANDING',
            moduleName: 'Purchase Outstanding Report',
            displayOrder: 222,
          },
        ],
      },
      {
        moduleKey: 'REPORT_SALES',
        moduleName: 'Sales Reports',
        displayOrder: 23,
        children: [
          {
            moduleKey: 'REPORT_SALES_OVERALL',
            moduleName: 'Overall Sales Report',
            displayOrder: 231,
          },
          {
            moduleKey: 'REPORT_CUSTOMER_SALES',
            moduleName: 'Customer Sales Report',
            displayOrder: 232,
          },
          {
            moduleKey: 'REPORT_SALES_OUTSTANDING',
            moduleName: 'Sales Outstanding Report',
            displayOrder: 233,
          },
        ],
      },
      { moduleKey: 'REPORT_INVENTORY', moduleName: 'Inventory Report', displayOrder: 24 },
      {
        moduleKey: 'REPORT_FINANCIAL',
        moduleName: 'Financial Statements',
        displayOrder: 25,
        children: [
          {
            moduleKey: 'REPORT_PROFIT_LOSS',
            moduleName: 'Profit & Loss Report',
            displayOrder: 251,
          },
          {
            moduleKey: 'REPORT_BALANCE_SHEET',
            moduleName: 'Balance Sheet Report',
            displayOrder: 252,
          },
        ],
      },
    ],
  },
  {
    moduleKey: 'MASTERS',
    moduleName: 'Masters',
    displayOrder: 30,
    children: [
      { moduleKey: 'MASTER_GROUP', moduleName: 'Group Master', displayOrder: 31 },
      { moduleKey: 'MASTER_VERTICAL', moduleName: 'Vertical Master', displayOrder: 32 },
      { moduleKey: 'MASTER_COST_CENTRE', moduleName: 'Cost Centre Master', displayOrder: 33 },
      { moduleKey: 'MASTER_SHIFT', moduleName: 'Shift Master', displayOrder: 34 },
      { moduleKey: 'MASTER_EMPLOYEE', moduleName: 'Employee Master', displayOrder: 35 },
      { moduleKey: 'MASTER_ACCOUNT', moduleName: 'Account Master', displayOrder: 36 },
      { moduleKey: 'MASTER_UNIT', moduleName: 'Unit Master', displayOrder: 37 },
      { moduleKey: 'MASTER_CATEGORY', moduleName: 'Category Master', displayOrder: 38 },
      { moduleKey: 'MASTER_HSN', moduleName: 'HSN Master', displayOrder: 39 },
      { moduleKey: 'MASTER_TDS', moduleName: 'TDS Master', displayOrder: 40 },
      { moduleKey: 'MASTER_PRODUCT', moduleName: 'Product Master', displayOrder: 41 },
      { moduleKey: 'MASTER_PROJECT', moduleName: 'Project Master', displayOrder: 42 },
      { moduleKey: 'MASTER_ASSET', moduleName: 'Asset Master', displayOrder: 43 },
    ],
  },
  {
    moduleKey: 'PURCHASE',
    moduleName: 'Purchase',
    displayOrder: 50,
    children: [
      { moduleKey: 'PURCHASE_ORDER', moduleName: 'Purchase Order', displayOrder: 51 },
      { moduleKey: 'PURCHASE_GRN', moduleName: 'GRN (Goods Receipt Note)', displayOrder: 52 },
      { moduleKey: 'PURCHASE_INVOICE', moduleName: 'Purchase Invoice', displayOrder: 53 },
    ],
  },
  {
    moduleKey: 'SALES',
    moduleName: 'Sales',
    displayOrder: 60,
    children: [
      { moduleKey: 'SALES_ORDER', moduleName: 'Sales Order', displayOrder: 61 },
      { moduleKey: 'SALES_CHALLAN', moduleName: 'Sales Challan', displayOrder: 62 },
      { moduleKey: 'SALES_INVOICE', moduleName: 'Sales Invoice', displayOrder: 63 },
    ],
  },
  {
    moduleKey: 'INVENTORY',
    moduleName: 'Inventory',
    displayOrder: 70,
  },
  {
    moduleKey: 'WORK_ORDERS',
    moduleName: 'Work Orders',
    displayOrder: 80,
    children: [
      { moduleKey: 'WORK_ORDERS_MANAGE', moduleName: 'Work Orders Management', displayOrder: 81 },
      { moduleKey: 'WORK_ORDERS_APPROVE', moduleName: 'Work Order Approval', displayOrder: 82 },
      { moduleKey: 'WORK_ORDERS_REPORT', moduleName: 'Work Order Reports', displayOrder: 83 },
    ],
  },
  {
    moduleKey: 'SCADA_IOT',
    moduleName: 'IoT & SCADA Monitoring',
    displayOrder: 85,
    children: [
      { moduleKey: 'SCADA_DEVICES', moduleName: 'IoT Devices & Telemetry', displayOrder: 86 },
      { moduleKey: 'SCADA_ALERTS', moduleName: 'IoT Alerts & Escalation', displayOrder: 87 },
    ],
  },
  {
    moduleKey: 'FINANCE',
    moduleName: 'Finance',
    displayOrder: 90,
    children: [
      { moduleKey: 'FINANCE_LEDGER', moduleName: 'Ledger', displayOrder: 91 },
      { moduleKey: 'FINANCE_RECEIPT_VOUCHER', moduleName: 'Receipt Voucher', displayOrder: 92 },
      { moduleKey: 'FINANCE_PAYMENT_VOUCHER', moduleName: 'Payment Voucher', displayOrder: 93 },
      { moduleKey: 'FINANCE_CONTRA_VOUCHER', moduleName: 'Contra Voucher', displayOrder: 94 },
      { moduleKey: 'FINANCE_JOURNAL_VOUCHER', moduleName: 'Journal Voucher', displayOrder: 95 },
      { moduleKey: 'FINANCE_SETTLEMENT', moduleName: 'One-Tab Settlement', displayOrder: 96 },
    ],
  },
  {
    moduleKey: 'SETTINGS',
    moduleName: 'Settings',
    displayOrder: 100,
    children: [
      { moduleKey: 'SETTINGS_SYSTEM', moduleName: 'System Settings', displayOrder: 101 },
      { moduleKey: 'SETTINGS_USER_ACCESS', moduleName: 'User / Manage Access', displayOrder: 102 },
    ],
  },
];

async function upsertNode(
  prisma: PrismaClient,
  node: ModuleSeedNode,
  parentId: string | null = null,
) {
  const saved = await prisma.modulesMaster.upsert({
    where: { moduleKey: node.moduleKey },
    update: {
      moduleName: node.moduleName,
      displayOrder: node.displayOrder,
      parentId,
      isActive: true,
    },
    create: {
      moduleKey: node.moduleKey,
      moduleName: node.moduleName,
      displayOrder: node.displayOrder,
      parentId,
      isActive: true,
    },
  });

  if (node.children && node.children.length > 0) {
    for (const child of node.children) {
      await upsertNode(prisma, child, saved.id);
    }
  }
}

export async function seedModulesMaster(prisma: PrismaClient): Promise<void> {
  for (const node of MODULES_HIERARCHY_SEED) {
    await upsertNode(prisma, node, null);
  }
}

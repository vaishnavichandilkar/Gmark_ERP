import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  evaluateAnyPermission,
  evaluatePermission,
  isRoleAllowed,
  normalizePermissionActionKey,
} from '../src/utils/permissionUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendRoot = path.resolve(__dirname, '..');

test('Permission utility normalizes view/create/edit/delete/approve/report aliases', () => {
  assert.equal(normalizePermissionActionKey('view'), 'canView');
  assert.equal(normalizePermissionActionKey('create'), 'canAdd');
  assert.equal(normalizePermissionActionKey('edit'), 'canEdit');
  assert.equal(normalizePermissionActionKey('delete'), 'canDelete');
  assert.equal(normalizePermissionActionKey('approve'), 'canApprove');
  assert.equal(normalizePermissionActionKey('can_approve'), 'canApprove');
  assert.equal(normalizePermissionActionKey('report'), 'canReport');
  assert.equal(normalizePermissionActionKey('can_report'), 'canReport');
});

test('WORK_ORDERS approval and reporting permissions respect sub-module overrides and inactive flags', () => {
  const stateWithOverride = {
    isAdmin: false,
    isAccessActive: true,
    permissions: {
      WORK_ORDERS: { canView: true, canEdit: true },
      WORK_ORDERS_APPROVE: { canView: false, canEdit: false, canAdd: false },
      WORK_ORDERS_REPORT: { canView: true, canExport: false },
    },
  };

  assert.equal(evaluatePermission(stateWithOverride, 'WORK_ORDERS', 'view'), true);
  assert.equal(evaluatePermission(stateWithOverride, 'WORK_ORDERS', 'approve'), false);
  assert.equal(evaluatePermission(stateWithOverride, 'WORK_ORDERS', 'report'), true);

  const stateWithParentFallback = {
    isAdmin: false,
    isAccessActive: true,
    permissions: {
      WORK_ORDERS: { canView: true, canEdit: true },
      MASTER_ASSET: { canView: true, canEdit: false },
    },
  };
  assert.equal(evaluatePermission(stateWithParentFallback, 'WORK_ORDERS', 'approve'), true);
  assert.equal(evaluatePermission(stateWithParentFallback, 'MASTERS', 'view'), true);
  assert.equal(
    evaluateAnyPermission(stateWithParentFallback, ['PURCHASE_ORDER', 'WORK_ORDERS'], 'view'),
    true,
  );

  const inactiveState = { ...stateWithParentFallback, isAccessActive: false };
  assert.equal(evaluatePermission(inactiveState, 'WORK_ORDERS', 'view'), false);
});

test('ProtectedRoute role matching handles SELLER/ADMIN and USER/OPERATOR uniformly', () => {
  assert.equal(isRoleAllowed('SELLER', ['SELLER', 'ADMIN']), true);
  assert.equal(isRoleAllowed('ADMIN', ['SELLER']), true);
  assert.equal(isRoleAllowed('USER', ['SELLER', 'USER', 'OPERATOR']), true);
  assert.equal(isRoleAllowed('OPERATOR', ['USER']), true);
  assert.equal(isRoleAllowed('USER', ['SUPERADMIN']), false);
});

test('All EN/HI/MR locale packs are valid JSON and keep complete parity on Phase 3 integration keys', () => {
  const requiredPhase3Keys = {
    auth: [
      'mobile_otp_tab', 'password_tab', 'signin_password_desc', 'email_or_username',
      'enter_email_or_username', 'password_label', 'enter_password', 'signing_in',
      'sign_in_password_btn', 'password_login_required', 'invalid_credentials', 'cmms_sso_active',
    ],
    common: [
      'inventory', 'maintenance', 'iot_scada', 'notifications', 'erp_core', 'spares',
      'schedules', 'work_orders', 'cmms_portal', 'offline', 'online', 'retry',
      'open_portal', 'raise_wo', 'link_record', 'linked', 'not_linked',
    ],
    dashboard: [
      'unified_title', 'unified_subtitle', 'sales_purchase_summary', 'stock_alerts',
      'asset_machine_status', 'work_orders_overview', 'preventive_schedules',
      'iot_alerts_devices', 'maintenance_expenses', 'pending_approvals', 'sales_orders',
      'purchase_orders', 'open_work_orders', 'overdue_work_orders', 'low_stock_items',
      'online_devices', 'active_alerts', 'total_assets', 'cmms_machines',
      'open_cmms_portal', 'no_pending_approvals', 'service_status', 'view_all',
    ],
    modules: [
      'inventory_hub', 'inventory_hub_desc', 'maintenance_hub', 'maintenance_hub_desc',
      'work_orders', 'work_orders_desc', 'preventive_schedules', 'preventive_schedules_desc',
      'iot_scada', 'iot_scada_desc', 'asset_master', 'employee_master',
      'cost_centre_master', 'department_master', 'shift_master', 'erp_suite',
      'cmms_scada_suite', 'switch_to_cmms', 'approve_wo', 'reject_wo', 'complete_wo',
      'close_wo', 'create_wo', 'create_po_for_wo', 'raise_work_order', 'trigger_pm',
      'sync_suppliers', 'maintenance_issues',
    ],
  };

  for (const [ns, keys] of Object.entries(requiredPhase3Keys)) {
    for (const lang of ['en', 'hi', 'mr']) {
      const file = path.join(frontendRoot, 'src', 'i18n', 'locales', lang, `${ns}.json`);
      const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
      const parsed = JSON.parse(raw);
      for (const key of keys) {
        assert.ok(parsed[key] && String(parsed[key]).trim().length > 0, `Missing [${lang}/${ns}:${key}]`);
      }
    }
  }
});

test('Vite dev proxy routes /api to ERP 3001 and /cmms-api to CMMS 3002', () => {
  const viteConfig = fs.readFileSync(path.join(frontendRoot, 'vite.config.js'), 'utf8');
  assert.match(viteConfig, /localhost:3001/);
  assert.match(viteConfig, /\/cmms-api/);
  assert.match(viteConfig, /localhost:3002/);
});

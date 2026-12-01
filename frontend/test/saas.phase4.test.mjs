import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendRoot = path.resolve(__dirname, '..');

test('Phase 4 Unified Dashboard routes, workspace service, and cross-app navigation guards are wired', () => {
  const routesJs = fs.readFileSync(path.join(frontendRoot, 'src/constants/routes.js'), 'utf8');
  const routesJsx = fs.readFileSync(path.join(frontendRoot, 'src/common/routes.jsx'), 'utf8');
  const workspaceSvc = fs.readFileSync(path.join(frontendRoot, 'src/services/saasWorkspaceService.js'), 'utf8');
  const dashboardPage = fs.readFileSync(path.join(frontendRoot, 'src/pages/saas/SaasWorkspaceDashboardPage.jsx'), 'utf8');
  const headerJsx = fs.readFileSync(path.join(frontendRoot, 'src/layout/dashboard/Header.jsx'), 'utf8');
  const sidebarJsx = fs.readFileSync(path.join(frontendRoot, 'src/layout/dashboard/Sidebar.jsx'), 'utf8');

  assert.match(routesJs, /SAAS_DASHBOARD:\s*'\/saas\/dashboard'/);
  assert.match(routesJsx, /SaasWorkspaceDashboardPage/);
  assert.match(routesJsx, /path:\s*ROUTES\.SAAS_DASHBOARD/);

  assert.match(workspaceSvc, /\/saas\/auth\/launch-token/);
  assert.match(workspaceSvc, /\/saas\/auth\/exchange-erp/);
  assert.match(workspaceSvc, /performUnifiedLogout/);

  // Ensure service secrets are never embedded in client workspace bundle
  assert.equal(/INTEGRATION_SERVICE_SECRET|SAAS_PAYMENT_WEBHOOK_SECRET|SAAS_LAUNCH_SECRET/.test(workspaceSvc), false);

  // Dashboard renders launch actions for enabled products and Upgrade/Contact Sales for unsubscribed ones
  assert.match(dashboardPage, /Open ERP/);
  assert.match(dashboardPage, /Open Maintenance/);
  assert.match(dashboardPage, /Open Monitoring/);
  assert.match(dashboardPage, /Add \/ Upgrade/);
  assert.match(dashboardPage, /Contact Sales/);

  // Header & Sidebar honor unified logout & SaaS product entitlements
  assert.match(headerJsx, /performUnifiedLogout/);
  assert.match(headerJsx, /SaaS Hub/);
  assert.match(sidebarJsx, /saasErpEntitlements/);
});

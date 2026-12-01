import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendRoot = path.resolve(__dirname, '..');
const workspaceRoot = path.resolve(frontendRoot, '../..');

test('Phase 5 Platform Super Admin UI, customer lifecycle controls, and cross-repo security hygiene', () => {
  const routesJs = fs.readFileSync(path.join(frontendRoot, 'src/constants/routes.js'), 'utf8');
  const routesJsx = fs.readFileSync(path.join(frontendRoot, 'src/common/routes.jsx'), 'utf8');
  const navbarJsx = fs.readFileSync(path.join(frontendRoot, 'src/components/saas/SaasNavbar.jsx'), 'utf8');
  const dashboardJsx = fs.readFileSync(
    path.join(frontendRoot, 'src/pages/saas/SaasWorkspaceDashboardPage.jsx'),
    'utf8',
  );
  const superAdminPage = fs.readFileSync(
    path.join(frontendRoot, 'src/pages/saas/SaasPlatformAdminPage.jsx'),
    'utf8',
  );
  const superAdminSvc = fs.readFileSync(
    path.join(frontendRoot, 'src/services/saasSuperAdminService.js'),
    'utf8',
  );

  // Super Admin route separation & gating
  assert.match(routesJs, /SAAS_SUPERADMIN:\s*'\/saas\/superadmin'/);
  assert.match(routesJsx, /SaasPlatformAdminPage/);
  assert.match(routesJsx, /path:\s*ROUTES\.SAAS_SUPERADMIN/);
  assert.match(navbarJsx, /isPlatformSuperAdmin === true/);
  assert.match(navbarJsx, /ROUTES\.SAAS_SUPERADMIN/);

  assert.match(superAdminPage, /Platform Super Admin Privileges Required \(403\)/);
  assert.match(superAdminPage, /isPlatformSuperAdmin !== true/);
  assert.match(superAdminPage, /Organizations & Subscriptions/);
  assert.match(superAdminPage, /Catalog, Pricing & Trials/);
  assert.match(superAdminPage, /Provisioning & Webhooks/);
  assert.match(superAdminPage, /System Health & Audit Logs/);

  // Ensure Super Admin service matches exact backend endpoints
  assert.match(superAdminSvc, /\/saas\/superadmin\/overview/);
  assert.match(superAdminSvc, /\/saas\/superadmin\/organizations\/search/);
  assert.match(superAdminSvc, /\/saas\/superadmin\/organizations\/\$\{encodeURIComponent\(orgId\)\}\/subscription-status/);
  assert.match(superAdminSvc, /\/saas\/superadmin\/trial-config/);
  assert.match(superAdminSvc, /\/saas\/superadmin\/provisioning-jobs/);
  assert.match(superAdminSvc, /\/saas\/superadmin\/payments/);

  // Customer Admin workspace includes downgrade, cancellation & data preservation guarantee
  assert.match(dashboardJsx, /saasDowngradeProductsApi/);
  assert.match(dashboardJsx, /saasCancelSubscriptionApi/);
  assert.match(dashboardJsx, /Cancel at Period End/);
  assert.match(dashboardJsx, /Cancel Immediately/);
  assert.match(dashboardJsx, /never deleted automatically/);

  // No secrets leaked in frontend bundles & security remediations verified across repos
  assert.equal(/INTEGRATION_SERVICE_SECRET|SAAS_PAYMENT_WEBHOOK_SECRET|SAAS_LAUNCH_SECRET/.test(superAdminSvc), false);
  const mobileScreen = fs.readFileSync(
    path.join(workspaceRoot, 'gmark-iot/mobile/src/screens/DeviceControlScreen.tsx'),
    'utf8',
  );
  assert.equal(mobileScreen.includes('8250'), false);

  const mobilePinModal = fs.readFileSync(
    path.join(workspaceRoot, 'gmark-iot/mobile/src/screens/fire-panel/components/MobilePasswordModal.tsx'),
    'utf8',
  );
  assert.equal(mobilePinModal.includes('8250'), false);

  const cmmsProdEnv = fs.readFileSync(
    path.join(workspaceRoot, 'gmark-iot/frontend/.env.production'),
    'utf8',
  );
  assert.equal(cmmsProdEnv.includes('onrender.com'), false);
  assert.match(cmmsProdEnv, /VITE_APP_BASE_PATH=\/cmms\//);

  const cmmsApiTs = fs.readFileSync(
    path.join(workspaceRoot, 'gmark-iot/frontend/src/lib/api.ts'),
    'utf8',
  );
  assert.match(cmmsApiTs, /export const SOCKET_URL/);

  const nginxConf = fs.readFileSync(
    path.join(workspaceRoot, 'deploy/nginx.gmark.conf.example'),
    'utf8',
  );
  assert.match(nginxConf, /location \/uploads\//);
  assert.match(nginxConf, /Strict-Transport-Security/);
});

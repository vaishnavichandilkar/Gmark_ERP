import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { CMMS_APP_URL } from '../../../config/api.config';
import {
  getStoredSaasActiveOrgId,
  getStoredSaasToken,
  launchEntitledProductApi,
  saasGetMeApi,
} from '../../../services/saasWorkspaceService';
import { integrationService } from '../../../services/integrationService';
import { useProductEntitlements } from '../../../hooks/useProductEntitlements';
import { getPortalBasePath } from '../../../utils/user';

function resolveCmmsOrigin() {
  try {
    return new URL(CMMS_APP_URL, window.location.origin).origin;
  } catch {
    return 'http://localhost:5173';
  }
}

export default function CmmsWorkspaceHost({ initialPath = '' } = {}) {
  const params = useParams();
  const location = useLocation();
  const iframeRef = useRef(null);
  const embedReadyRef = useRef(false);
  const entitlements = useProductEntitlements();

  const targetPath = useMemo(() => {
    const raw = initialPath || params['*'] || 'dashboard';
    const clean = String(raw).replace(/^\/+/, '');
    const search = initialPath ? '' : location.search || '';
    return `/${clean || 'dashboard'}${search}`;
  }, [initialPath, params, location.search]);

  const targetProduct = useMemo(() => {
    const cleanPath = targetPath.split('?')[0];
    const requestedTab = new URLSearchParams(location.search).get('tab');

    if (
      cleanPath.startsWith('/live-telemetry') ||
      cleanPath.startsWith('/devices') ||
      cleanPath.startsWith('/alert-escalation') ||
      cleanPath.startsWith('/scada') ||
      requestedTab === 'iot'
    ) {
      return 'IOT_SCADA';
    }

    if (
      cleanPath.startsWith('/machine-management') ||
      cleanPath.startsWith('/spares') ||
      cleanPath.startsWith('/suppliers') ||
      cleanPath.startsWith('/work-orders') ||
      cleanPath.startsWith('/schedules')
    ) {
      return 'CMMS';
    }

    try {
      const raw = localStorage.getItem('saasErpEntitlements');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!parsed.cmmsEnabled && parsed.iotEnabled) {
          return 'IOT_SCADA';
        }
      }
    } catch {
      // ignore storage errors
    }

    return 'CMMS';
  }, [targetPath, location.search]);

  const cmmsOrigin = useMemo(resolveCmmsOrigin, []);
  const [iframeSrc, setIframeSrc] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const iframeLoadedPathRef = useRef('');
  const lastNavigatedTargetRef = useRef('');
  const initialHandshakeDoneRef = useRef(false);

  useEffect(() => {
    const onMessage = (event) => {
      if (event.origin !== cmmsOrigin) return;
      if (event.data?.type === 'GMARK_EMBED_READY') {
        embedReadyRef.current = true;
        setLoading(false);
        if (!initialHandshakeDoneRef.current) {
          initialHandshakeDoneRef.current = true;
          if (
            lastNavigatedTargetRef.current &&
            lastNavigatedTargetRef.current !== iframeLoadedPathRef.current &&
            iframeRef.current?.contentWindow
          ) {
            iframeRef.current.contentWindow.postMessage(
              { type: 'GMARK_NAVIGATE', path: lastNavigatedTargetRef.current },
              cmmsOrigin,
            );
          }
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [cmmsOrigin]);

  useEffect(() => {
    // Fast SPA transition inside the already-mounted CMMS/IoT frame
    if (embedReadyRef.current && iframeRef.current?.contentWindow) {
      if (lastNavigatedTargetRef.current !== targetPath) {
        lastNavigatedTargetRef.current = targetPath;
        iframeRef.current.contentWindow.postMessage(
          { type: 'GMARK_NAVIGATE', path: targetPath },
          cmmsOrigin,
        );
      }
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError('');
    iframeLoadedPathRef.current = targetPath;
    lastNavigatedTargetRef.current = targetPath;
    initialHandshakeDoneRef.current = false;

    (async () => {
      try {
        const base = CMMS_APP_URL.replace(/\/+$/, '');
        const url = new URL(`${base}${targetPath}`, window.location.origin);
        url.searchParams.set('embed', '1');

        const saasToken = getStoredSaasToken();
        if (saasToken) {
          let orgId = getStoredSaasActiveOrgId();
          if (!orgId) {
            const me = await saasGetMeApi();
            orgId = me?.activeOrganizationId || me?.organizations?.[0]?.organizationId || '';
          }
          if (orgId) {
            const launch = await launchEntitledProductApi({
              organizationId: orgId,
              targetProduct,
            });
            const parsedLaunch = launch?.url ? new URL(launch.url) : null;
            const launchToken = parsedLaunch?.searchParams.get('launchToken');
            if (launchToken) {
              url.searchParams.set('launchToken', launchToken);
            }
          }
        } else {
          const erpSso = new URL(integrationService.buildCmmsSsoUrl(targetPath));
          const erpToken = erpSso.searchParams.get('erpToken');
          if (erpToken) {
            url.searchParams.set('erpToken', erpToken);
          }
        }

        if (!cancelled) {
          setIframeSrc(url.toString());
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err?.response?.data?.message ||
              'Unable to load CMMS / IoT module. Ensure CMMS service is enabled and running.',
          );
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [targetPath, targetProduct, cmmsOrigin]);

  if (!initialPath && entitlements.erpEnabled && targetPath.split('?')[0].startsWith('/master/employee')) {
    const portalBase = getPortalBasePath(location.pathname);
    return <Navigate to={`${portalBase}/masters/employee-master`} replace />;
  }

  if (error) {
    return (
      <div className="p-3 md:p-6 lg:p-8">
        <div className="mx-auto flex max-w-2xl flex-col items-center justify-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-8 text-center">
          <AlertTriangle className="h-8 w-8 text-amber-600" />
          <p className="text-sm font-semibold text-amber-900">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#F9FAFB]">
      {loading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-[#F9FAFB]/90 text-sm font-medium text-gray-600">
          <RefreshCw className="h-4 w-4 animate-spin text-[#073318]" />
          <span>Loading module...</span>
        </div>
      )}
      {iframeSrc && (
        <iframe
          ref={iframeRef}
          src={iframeSrc}
          title="Gmark CMMS & IoT Workspace"
          className="h-full w-full border-0"
          onLoad={() => setLoading(false)}
        />
      )}
    </div>
  );
}

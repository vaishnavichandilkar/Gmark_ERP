import React, { useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Header from './Header';
import Sidebar from './Sidebar';
import { PermissionProvider } from '../../components/common/PermissionGate';
import { CMMS_APP_URL } from '../../config/api.config';

function resolveCmmsOrigin() {
    try {
        return new URL(CMMS_APP_URL, window.location.origin).origin;
    } catch {
        return 'http://localhost:5173';
    }
}

function normalizeErpRoute(nextPath, basePath) {
    const cleanBase = (basePath || '/seller').replace(/\/+$/, '');
    if (nextPath === '/seller' || nextPath === '/admin') {
        return cleanBase;
    }
    if (nextPath.startsWith('/seller/')) {
        return `${cleanBase}${nextPath.slice('/seller'.length)}`;
    }
    if (nextPath.startsWith('/admin/')) {
        return `${cleanBase}${nextPath.slice('/admin'.length)}`;
    }
    return `${cleanBase}${nextPath}`;
}

/**
 * Shared authenticated workspace shell used by both Admin and Seller portals so
 * standard ERP views and full-bleed embedded CMMS/IoT workspaces share identical styling.
 */
const WorkspaceShell = ({ basePath }) => {
    const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 1024);
    const location = useLocation();
    const navigate = useNavigate();
    const isEmbeddedCmms = /(?:^|\/)cmms(?:\/|$)/.test(location.pathname);

    const embedParam = new URLSearchParams(location.search).get('embed');
    if (typeof window !== 'undefined') {
        if (embedParam === '1') sessionStorage.setItem('gmarkErpEmbed', '1');
        else if (embedParam === '0') sessionStorage.removeItem('gmarkErpEmbed');
    }
    const isEmbeddedHost =
        typeof window !== 'undefined' &&
        (window.self !== window.top ||
            embedParam === '1' ||
            sessionStorage.getItem('gmarkErpEmbed') === '1');

    const cmmsOrigin = useMemo(resolveCmmsOrigin, []);

    useEffect(() => {
        if (!isEmbeddedHost) return;

        try {
            window.parent.postMessage({ type: 'GMARK_ERP_EMBED_READY' }, cmmsOrigin);
        } catch {
            // ignore cross-window errors
        }
    }, [isEmbeddedHost, cmmsOrigin]);

    useEffect(() => {
        if (!isEmbeddedHost) return;

        const handleMessage = (event) => {
            if (event.origin !== cmmsOrigin) return;
            const nextPath = event.data?.path;
            if (
                event.data?.type === 'GMARK_ERP_NAVIGATE' &&
                typeof nextPath === 'string' &&
                nextPath.startsWith('/') &&
                !nextPath.startsWith('//')
            ) {
                navigate(normalizeErpRoute(nextPath, basePath));
            }
        };

        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, [isEmbeddedHost, cmmsOrigin, navigate, basePath]);

    if (isEmbeddedHost) {
        return (
            <PermissionProvider>
                <div className="flex h-screen bg-[#F9FAFB] font-['Plus_Jakarta_Sans',sans-serif] overflow-hidden">
                    <main className="flex-1 overflow-x-hidden overflow-y-auto bg-[#F9FAFB] p-3 md:p-6 lg:p-8">
                        <div className="mx-auto w-full max-w-[1600px] min-h-full">
                            <Outlet />
                        </div>
                    </main>
                </div>
            </PermissionProvider>
        );
    }

    return (
        <PermissionProvider>
            <div className="flex h-screen bg-[#F9FAFB] font-['Plus_Jakarta_Sans',sans-serif] overflow-hidden">
                <Sidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} basePath={basePath} />

                <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
                    <Header sidebarOpen={sidebarOpen} setIsOpen={setSidebarOpen} />
                    <main
                        className={
                            isEmbeddedCmms
                                ? 'flex-1 overflow-hidden bg-[#F9FAFB] p-0'
                                : 'flex-1 overflow-x-hidden overflow-y-auto bg-[#F9FAFB] p-3 md:p-6 lg:p-8'
                        }
                    >
                        <div className={isEmbeddedCmms ? 'h-full w-full' : 'mx-auto w-full max-w-[1600px] min-h-full'}>
                            <Outlet />
                        </div>
                    </main>
                </div>
            </div>
        </PermissionProvider>
    );
};

export default WorkspaceShell;

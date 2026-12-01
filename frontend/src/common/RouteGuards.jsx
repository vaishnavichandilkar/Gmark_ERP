import { useEffect, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { getSafeUser, getPortalBasePath, getRoleHomePath } from "../utils/user";
import { usePermission } from "../hooks/usePermission";
import axiosInstance, { clearApiCache } from "../services/axiosInstance";
import { unwrapData } from "../services/saasWorkspaceService";

const isUserOnboarded = (user) =>
  user.isOnboarded === true ||
  user.onboarded === true ||
  user.isFirstTimeOnboardingComplete === true ||
  Boolean(user.onboarded_at);

// Placeholder for new modules
export const Placeholder = ({ title, subtitle }) => (
  <div className="flex flex-col w-full relative h-full">
    {/* Title & Subtitle */}
    <div className="flex flex-col gap-1 mb-6 md:mb-8 justify-start items-start font-outfit">
      <h1 className="text-[24px] md:text-[28px] font-bold text-[#111827] tracking-tight">{title}</h1>
      {subtitle && <p className="text-[14px] md:text-[16px] text-[#6B7280] font-medium">{subtitle}</p>}
    </div>

    <div className="flex items-center justify-center flex-1 min-h-[50vh]">
      <div className="text-center">
        <h2 className="text-2xl font-bold text-gray-800 mb-2">{title}</h2>
        <p className="text-gray-500">This module is under development.</p>
      </div>
    </div>
  </div>
);

const resolveAuthenticatedRedirect = (user, locationPathname = "") => {
  const role = (user.role || "").toString().toUpperCase();
  if (role === "SUPERADMIN") {
    return "/superadmin/dashboard";
  }

  if (role === "SELLER" || role === "ADMIN") {
    if (!isUserOnboarded(user)) {
      if (locationPathname === "/signup") {
        return null;
      }
      return "/signup?step=1";
    }
    if (user.approvalStatus !== "APPROVED" || user.isFirstApprovalLogin) {
      if (locationPathname === "/signup" && user.approvalStatus === "REJECTED") {
        return null;
      }
      return "/application-status";
    }
    return getRoleHomePath(role);
  }

  if (role === "USER" || role === "OPERATOR") {
    return "/seller/reports";
  }

  return null;
};

export const DashboardRedirect = () => {
  const token = localStorage.getItem("token");
  const refreshToken = localStorage.getItem("refreshToken");
  if (!token && !refreshToken) return <Navigate to="/landing" replace />;
  const user = getSafeUser();
  return <Navigate to={resolveAuthenticatedRedirect(user) || "/landing"} replace />;
};

// Redirect logic
export const InitialRedirect = () => {
  const isLanguageSelected =
    localStorage.getItem("languageConfirmed") === "true";
  const token = localStorage.getItem("token");
  const refreshToken = localStorage.getItem("refreshToken");
  const user = getSafeUser();

  // If already logged in, go to correct dashboard or status page
  if ((token || refreshToken) && user.role) {
    const target = resolveAuthenticatedRedirect(user);
    if (target) return <Navigate to={target} replace />;
  }

  if (isLanguageSelected) {
    return <Navigate to="/landing" replace />;
  }
  return <Navigate to="/language-selection" replace />;
};

// Guard for pages that should ONLY be accessed if NOT logged in (Landing, Login, Signup)
export const AuthGuard = () => {
  const token = localStorage.getItem("token");
  const refreshToken = localStorage.getItem("refreshToken");
  const user = getSafeUser();
  const location = useLocation();

  // If already have a session, go to their dashboard or status page
  if ((token || refreshToken) && user.role) {
    const target = resolveAuthenticatedRedirect(user, location.pathname);
    if (target) return <Navigate to={target} replace />;
  }
  return <Outlet />;
};

// Guard for pages that require a valid session
export const ProtectedRoute = ({ allowedRoles }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [exchangingLaunch, setExchangingLaunch] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const launchToken = params.get("launchToken");
    if (!launchToken) return;

    let cancelled = false;
    setExchangingLaunch(true);

    (async () => {
      try {
        const res = await axiosInstance.post("/saas/auth/exchange-erp", { launchToken });
        const erpData = unwrapData(res);
        if (cancelled) return;
        if (erpData?.accessToken) {
          localStorage.setItem("token", erpData.accessToken);
        }
        if (erpData?.refreshToken) {
          localStorage.setItem("refreshToken", erpData.refreshToken);
        }
        if (erpData?.user) {
          localStorage.setItem("user", JSON.stringify(erpData.user));
        }
        if (erpData?.entitlements) {
          localStorage.setItem("saasErpEntitlements", JSON.stringify(erpData.entitlements));
          window.dispatchEvent(new CustomEvent("gmark:entitlements-updated", { detail: erpData.entitlements }));
        }
        localStorage.setItem("languageConfirmed", "true");
        clearApiCache();

        params.delete("launchToken");
        const nextSearch = params.toString();
        const roleUpper = String(erpData?.user?.role || "").toUpperCase();
        const normalizedPath =
          roleUpper === "ADMIN" && location.pathname.startsWith("/seller")
            ? location.pathname.replace(/^\/seller/, "/admin")
            : location.pathname;
        navigate(`${normalizedPath}${nextSearch ? `?${nextSearch}` : ""}${location.hash || ""}`, {
          replace: true,
        });
      } catch {
        if (!cancelled) {
          navigate("/landing", { replace: true });
        }
      } finally {
        if (!cancelled) {
          setExchangingLaunch(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [location.search, location.pathname, location.hash, navigate]);

  const token = localStorage.getItem("token");
  const refreshToken = localStorage.getItem("refreshToken");
  const user = getSafeUser();
  const hasPendingLaunch = new URLSearchParams(location.search).has("launchToken");

  if (exchangingLaunch || hasPendingLaunch) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#F9FAFB]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#073318]" />
      </div>
    );
  }

  // Redirect to landing if no session at all
  if (!token && !refreshToken) return <Navigate to="/landing" replace />;

  const role = (user.role || "").toString().toUpperCase();
  const normalizedAllowed = (allowedRoles || []).map((r) => r.toUpperCase());
  if (allowedRoles && !normalizedAllowed.includes(role)) {
    if (role === "ADMIN" && location.pathname.startsWith("/seller")) {
      const adminTarget = `${location.pathname.replace(/^\/seller/, "/admin")}${location.search || ""}${location.hash || ""}`;
      return <Navigate to={adminTarget} state={location.state} replace />;
    }
    return <Navigate to={resolveAuthenticatedRedirect(user) || "/"} replace />;
  }

  return <Outlet />;
};

// Module-level route guard powered by PermissionProvider
export const PermissionRoute = ({ module, modules, action = "view", children }) => {
  const location = useLocation();
  const basePath = getPortalBasePath(location.pathname);
  const targetModules = modules && modules.length > 0 ? modules : module;
  const { allowed, loading, isAdmin } = usePermission(targetModules, action);

  if (loading) {
    return (
      <div className="flex min-h-[45vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#0F3D2E] border-t-transparent" />
      </div>
    );
  }

  if (!allowed && !isAdmin) {
    return (
      <div className="mx-auto my-8 max-w-lg rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-gray-900">Access Restricted</h2>
        <p className="mt-1 text-sm text-gray-500">
          You do not have permission to open this module. Contact your company administrator if access is required.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <Link
            to={`${basePath}/dashboard`}
            className="rounded-lg bg-[#0F3D2E] px-4 py-2 text-sm font-medium text-white hover:bg-[#0a291f] transition-colors"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return children || <Outlet />;
};

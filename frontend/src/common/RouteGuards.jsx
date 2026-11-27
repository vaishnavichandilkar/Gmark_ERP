import { Navigate, Outlet, useLocation } from "react-router-dom";
import { getSafeUser, getRoleHomePath } from "../utils/user";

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
  const token = localStorage.getItem("token");
  const refreshToken = localStorage.getItem("refreshToken");
  const user = getSafeUser();
  const location = useLocation();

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

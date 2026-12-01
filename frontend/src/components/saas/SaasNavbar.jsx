import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  Cpu,
  Layers,
  LayoutDashboard,
  Menu,
  Package,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import logo from '../../assets/images/4MLogo.png';
import { ROUTES } from '../../constants/routes';
import { useSaasSelection } from '../../context/saasSelectionContext';
import { buildSelectionSearchParams } from '../../context/saasSelectionContext';

const PRODUCT_MENU_ITEMS = [
  {
    code: 'ERP',
    title: 'Gmark ERP',
    desc: 'Inventory, Purchase, Sales, Finance & 54-node RBAC',
    to: ROUTES.PRODUCT_ERP,
    Icon: Package,
    color: 'text-[#0B3D2E] bg-[#ECFDF5]',
  },
  {
    code: 'CMMS',
    title: 'Gmark CMMS',
    desc: 'Machines, PM Schedules, Work Orders & Spares',
    to: ROUTES.PRODUCT_CMMS,
    Icon: Wrench,
    color: 'text-[#1E3A8A] bg-[#EFF6FF]',
  },
  {
    code: 'IOT_SCADA',
    title: 'Gmark Industrial IoT / SCADA',
    desc: 'MQTT Telemetry, PLC Registers & Alert Escalations',
    to: ROUTES.PRODUCT_IOT,
    Icon: Cpu,
    color: 'text-[#0F766E] bg-[#F0FDFA]',
  },
];

export default function SaasNavbar() {
  const menuRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const routeKey = `${location.pathname}${location.search}`;
  const [productsMenuRoute, setProductsMenuRoute] = useState(null);
  const [mobileDrawerRoute, setMobileDrawerRoute] = useState(null);
  const productsOpen = productsMenuRoute === routeKey;
  const mobileOpen = mobileDrawerRoute === routeKey;
  const { selection, startConversionFlow } = useSaasSelection();

  const hasSaasToken =
    typeof window !== 'undefined' &&
    Boolean(window.localStorage.getItem('saasToken'));

  let isSaasSuperAdmin = false;
  if (hasSaasToken && typeof window !== 'undefined') {
    try {
      const parsedUser = JSON.parse(window.localStorage.getItem('saasUser') || 'null');
      isSaasSuperAdmin = parsedUser?.isPlatformSuperAdmin === true;
    } catch {
      isSaasSuperAdmin = false;
    }
  }

  const hasToken =
    typeof window !== 'undefined' &&
    Boolean(window.localStorage.getItem('token') || window.localStorage.getItem('refreshToken'));

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setProductsMenuRoute(null);
        setMobileDrawerRoute(null);
      }
    };
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setProductsMenuRoute(null);
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const selectionQuery = buildSelectionSearchParams(selection);

  const navLinkClass = ({ isActive }) =>
    `px-3 py-2 rounded-lg text-[14px] font-semibold transition-colors font-['Plus_Jakarta_Sans'] ${
      isActive
        ? 'text-[#0B3D2E] bg-[#ECFDF5]'
        : 'text-[#374151] hover:text-[#0B3D2E] hover:bg-gray-100/80'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-md">
      <a
        href="#saas-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-[#0B3D2E] focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>

      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-8">
          <Link
            to={ROUTES.HOME}
            className="flex items-center gap-2.5 focus:outline-none focus:ring-2 focus:ring-[#0B3D2E] rounded-lg"
          >
            <img
              src={logo}
              alt="4M Logo"
              className="h-9 w-auto object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <div className="flex flex-col leading-none">
              <span className="font-['Geist_Sans'] text-[18px] font-bold tracking-tight text-[#073318]">
                Gmark
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                aria-expanded={productsOpen}
                aria-haspopup="menu"
                onClick={() => setProductsMenuRoute((prev) => (prev === routeKey ? null : routeKey))}
                className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg text-[14px] font-semibold transition-colors font-['Plus_Jakarta_Sans'] cursor-pointer ${
                  location.pathname.startsWith('/products')
                    ? 'text-[#0B3D2E] bg-[#ECFDF5]'
                    : 'text-[#374151] hover:text-[#0B3D2E] hover:bg-gray-100/80'
                }`}
              >
                <span>Products</span>
                <ChevronDown
                  size={15}
                  className={`transition-transform duration-200 ${productsOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {productsOpen && (
                <div
                  role="menu"
                  className="absolute left-0 mt-2 w-[420px] rounded-2xl border border-[#E5E7EB] bg-white p-3 shadow-xl"
                >
                  <div className="mb-2 flex items-center justify-between px-2 pt-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                      Modular Industrial Applications
                    </span>
                    <Link
                      to={ROUTES.PRODUCTS}
                      className="text-[12px] font-semibold text-[#0B3D2E] hover:underline"
                    >
                      View all products
                    </Link>
                  </div>
                  <div className="space-y-1">
                    {PRODUCT_MENU_ITEMS.map((item) => (
                      <Link
                        key={item.code}
                        role="menuitem"
                        to={item.to}
                        className="flex items-start gap-3 rounded-xl p-2.5 transition-colors hover:bg-[#F8FAF0]"
                      >
                        <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${item.color}`}>
                          <item.Icon size={18} />
                        </span>
                        <div>
                          <div className="text-[14px] font-bold text-[#111827]">{item.title}</div>
                          <div className="text-[12px] text-[#6B7280]">{item.desc}</div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <NavLink to={ROUTES.PRICING} className={navLinkClass}>
              Pricing
            </NavLink>
            <NavLink to={ROUTES.CONTACT_SALES} className={navLinkClass}>
              Contact Sales
            </NavLink>
          </nav>
        </div>

        {/* Right Actions */}
        <div className="hidden lg:flex items-center gap-3">

          {isSaasSuperAdmin && (
            <Link
              to={ROUTES.SAAS_SUPERADMIN}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] font-semibold text-amber-900 hover:bg-amber-100 transition-colors"
            >
              <ShieldCheck size={15} />
              <span>Platform Admin</span>
            </Link>
          )}
          {hasSaasToken ? (
            <Link
              to={ROUTES.SAAS_DASHBOARD}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#0B3D2E] bg-[#ECFDF5] px-3.5 py-2 text-[13px] font-semibold text-[#0B3D2E] hover:bg-[#D1FAE5] transition-colors"
            >
              <LayoutDashboard size={15} />
              <span>SaaS Workspace Hub</span>
            </Link>
          ) : hasToken ? (
            <Link
              to={ROUTES.DASHBOARD}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#0B3D2E] px-3.5 py-2 text-[13px] font-semibold text-[#0B3D2E] hover:bg-[#F8FAF0] transition-colors"
            >
              <LayoutDashboard size={15} />
              <span>Open Workspace</span>
            </Link>
          ) : (
            <Link
              to={`${ROUTES.LOGIN}?${selectionQuery}`}
              className="px-3 py-2 text-[14px] font-semibold text-[#374151] hover:text-[#0B3D2E] transition-colors"
            >
              Sign In
            </Link>
          )}

          <button
            type="button"
            onClick={() => startConversionFlow({ intent: 'trial', navigate })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3D2E] px-4 py-2 text-[14px] font-semibold text-white shadow-sm hover:bg-[#073318] transition-colors cursor-pointer"
          >
            <span>Start Free Trial</span>
            <ArrowRight size={15} />
          </button>
        </div>

        {/* Mobile Hamburger */}
        <button
          type="button"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileDrawerRoute((prev) => (prev === routeKey ? null : routeKey))}
          className="inline-flex lg:hidden items-center justify-center rounded-lg p-2 text-[#374151] hover:bg-gray-100 cursor-pointer"
        >
          {mobileOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden border-t border-[#E5E7EB] bg-white px-4 py-4 space-y-3"
        >
          <div className="space-y-1">
            <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
              Products
            </div>
            <Link to={ROUTES.PRODUCTS} className="block rounded-lg px-3 py-2 text-[14px] font-semibold text-[#111827] hover:bg-[#F8FAF0]">
              All Products Overview
            </Link>
            {PRODUCT_MENU_ITEMS.map(({ code, title, to }) => (
              <Link
                key={code}
                to={to}
                className="block rounded-lg px-3 py-2 text-[14px] font-medium text-[#374151] hover:bg-[#F8FAF0]"
              >
                {title}
              </Link>
            ))}
          </div>

          <div className="border-t border-gray-100 pt-2 space-y-1">
            <Link to={ROUTES.SOLUTIONS} className="block rounded-lg px-3 py-2 text-[14px] font-semibold text-[#111827] hover:bg-[#F8FAF0]">
              Solutions by Industry
            </Link>
            <Link to={ROUTES.PRICING} className="block rounded-lg px-3 py-2 text-[14px] font-semibold text-[#111827] hover:bg-[#F8FAF0]">
              Pricing & Plans
            </Link>
            <Link to={ROUTES.COMPARE} className="block rounded-lg px-3 py-2 text-[14px] font-semibold text-[#111827] hover:bg-[#F8FAF0]">
              Product Comparison
            </Link>
            <Link to={ROUTES.CONTACT_SALES} className="block rounded-lg px-3 py-2 text-[14px] font-semibold text-[#111827] hover:bg-[#F8FAF0]">
              Contact Sales
            </Link>
          </div>

          <div className="border-t border-gray-100 pt-3 flex flex-col gap-2">
            {hasToken ? (
              <Link
                to={ROUTES.DASHBOARD}
                className="w-full rounded-lg border border-[#0B3D2E] px-4 py-2.5 text-center text-[14px] font-semibold text-[#0B3D2E]"
              >
                Open Workspace
              </Link>
            ) : (
              <Link
                to={`${ROUTES.LOGIN}?${selectionQuery}`}
                className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-center text-[14px] font-semibold text-[#111827]"
              >
                Sign In
              </Link>
            )}
            <button
              type="button"
              onClick={() => startConversionFlow({ intent: 'trial', navigate })}
              className="w-full rounded-lg bg-[#0B3D2E] px-4 py-2.5 text-center text-[14px] font-semibold text-white cursor-pointer"
            >
              Start Free Trial
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}


import React, { useMemo } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
    LayoutDashboard,
    FileBarChart,
    Database,
    ShoppingCart,
    TrendingUp,
    Settings,
    X,
    Wallet,
    Boxes,
    Wrench,
    CalendarClock,
    Cpu,
    Activity,
    Building2,
    ClipboardList,
    Package,
    Briefcase,
    ShieldCheck,
    Users,
    BellRing,
} from 'lucide-react';
import logo from '../../assets/images/4MLogo.png';
import { useTranslation } from 'react-i18next';
import { usePermission } from '../../hooks/usePermission';
import { useProductEntitlements } from '../../hooks/useProductEntitlements';
import { getPortalBasePath } from '../../utils/user';

const Sidebar = ({ isOpen, setIsOpen, basePath }) => {
    const { t } = useTranslation(['modules', 'terms', 'common']);
    const location = useLocation();
    const portalBase = basePath || getPortalBasePath(location.pathname);
    const { isAdmin, hasPermission, hasAnyPermission } = usePermission();
    const entitlements = useProductEntitlements();

    const sections = useMemo(() => [
        {
            title: 'Overview',
            product: 'ALWAYS',
            items: [
                { path: `${portalBase}/dashboard`, label: t('terms:dashboard'), icon: LayoutDashboard, alwaysVisible: true },
                { path: `${portalBase}/reports`, label: t('reports'), icon: FileBarChart, modules: ['REPORT', 'REPORT_ALL', 'REPORT_PURCHASE', 'REPORT_SALES', 'REPORT_FINANCIAL'], product: 'ERP' },
            ],
        },
        {
            title: 'ERP',
            product: 'ERP',
            items: [
                { path: `${portalBase}/masters`, label: t('masters'), icon: Database, modules: ['MASTERS', 'MASTER_GROUP', 'MASTER_ACCOUNT', 'MASTER_PRODUCT', 'MASTER_ASSET', 'MASTER_UNIT', 'MASTER_CATEGORY', 'MASTER_HSN', 'MASTER_EMPLOYEE', 'MASTER_VERTICAL', 'MASTER_COST_CENTRE', 'MASTER_SHIFT'] },
                { path: `${portalBase}/purchase`, label: t('purchase'), icon: ShoppingCart, modules: ['PURCHASE', 'PURCHASE_ORDER', 'PURCHASE_GRN', 'PURCHASE_INVOICE'] },
                { path: `${portalBase}/sales`, label: t('sales'), icon: TrendingUp, modules: ['SALES', 'SALES_ORDER', 'SALES_CHALLAN', 'SALES_INVOICE'] },
                { path: `${portalBase}/finance`, label: t('finance'), icon: Wallet, modules: ['FINANCE', 'FINANCE_LEDGER', 'FINANCE_RECEIPT_VOUCHER', 'FINANCE_PAYMENT_VOUCHER'] },
            ],
        },
        {
            title: 'CMMS',
            product: 'INDUSTRIAL',
            items: [
                { path: `${portalBase}/cmms/dashboard`, label: 'CMMS Dashboard', icon: Wrench, product: 'CMMS', alwaysVisible: true },
                { path: `${portalBase}/cmms/assets`, label: 'All Assets', icon: Boxes, product: 'INDUSTRIAL', alwaysVisible: true },
                { path: `${portalBase}/cmms/master/employee`, label: 'Employee Master', icon: Users, product: 'INDUSTRIAL', hideWhenErp: true, modules: ['MASTER_EMPLOYEE'] },
                { path: `${portalBase}/cmms/manage-access`, label: 'Manage Access', icon: ShieldCheck, product: 'INDUSTRIAL', modules: ['SETTINGS_USER_ACCESS'] },
                { path: `${portalBase}/cmms/user-management`, label: 'User Management', icon: Users, product: 'INDUSTRIAL', alwaysVisible: true },
                { path: `${portalBase}/cmms/facility-management`, label: 'Facility Management', icon: Building2, product: 'INDUSTRIAL', alwaysVisible: true },
                { path: `${portalBase}/cmms/machine-management`, label: 'Machine Management', icon: Cpu, product: 'CMMS', alwaysVisible: true },
                { path: `${portalBase}/cmms/spares`, label: 'Spares Management', icon: Package, product: 'CMMS', alwaysVisible: true },
                { path: `${portalBase}/cmms/suppliers`, label: 'Suppliers Management', icon: Briefcase, product: 'CMMS', alwaysVisible: true },
                { path: `${portalBase}/cmms/work-orders`, label: 'Work Orders', icon: ClipboardList, product: 'CMMS', modules: ['WORK_ORDERS', 'WORK_ORDERS_MANAGE'] },
                { path: `${portalBase}/cmms/schedules`, label: 'Schedule Maintenance', icon: CalendarClock, product: 'CMMS', alwaysVisible: true },
            ],
        },
        {
            title: 'IoT SCADA',
            product: 'IOT',
            items: [
                { path: `${portalBase}/cmms/live-telemetry`, label: 'Live Telemetry', icon: Activity, modules: ['SCADA_IOT'] },
                { path: `${portalBase}/cmms/devices`, label: 'Devices & Alerts', icon: Cpu, modules: ['SCADA_DEVICES', 'SCADA_IOT'] },
                { path: `${portalBase}/cmms/alert-escalation`, label: 'Alert Escalation', icon: BellRing, modules: ['SCADA_ALERTS', 'SETTINGS_USER_ACCESS'] },
            ],
        },
        {
            title: 'Administration',
            product: 'ALWAYS',
            items: [
                { path: `${portalBase}/settings`, label: t('settings'), icon: Settings, modules: ['SETTINGS', 'SETTINGS_SYSTEM', 'SETTINGS_USER_ACCESS'] },
            ],
        },
    ], [t, portalBase]);

    const visibleItems = useMemo(() => {
        const allowProduct = (prod) => {
            if (!prod || prod === 'ALWAYS') return true;
            if (prod === 'ERP') return Boolean(entitlements.erpEnabled);
            if (prod === 'CMMS') return Boolean(entitlements.cmmsEnabled);
            if (prod === 'IOT') return Boolean(entitlements.iotEnabled);
            if (prod === 'INDUSTRIAL') return Boolean(entitlements.cmmsEnabled || entitlements.iotEnabled);
            return true;
        };

        return sections
            .filter((section) => allowProduct(section.product))
            .flatMap((section) =>
                section.items.filter((item) => {
                    if (!allowProduct(item.product)) return false;
                    if (item.hideWhenErp && entitlements.erpEnabled) return false;
                    if (item.alwaysVisible || isAdmin) return true;
                    if (item.modules && item.modules.length > 0) {
                        return hasAnyPermission ? hasAnyPermission(item.modules, 'view') : item.modules.some((m) => hasPermission(m, 'view'));
                    }
                    return true;
                }),
            );
    }, [sections, entitlements, isAdmin, hasPermission, hasAnyPermission]);

    return (
        <>
            {isOpen && (
                <div
                    className="fixed inset-0 bg-black/50 z-40 lg:hidden transition-opacity"
                    onClick={() => setIsOpen(false)}
                />
            )}

            <aside
                className={`fixed lg:relative inset-y-0 left-0 z-50 bg-[#073318] border-r border-[#031d0d] transform transition-all duration-300 ease-in-out flex flex-col shrink-0 overflow-hidden lg:overflow-visible
                    ${isOpen
                        ? 'w-[280px] translate-x-0 shadow-2xl'
                        : '-translate-x-full lg:translate-x-0 w-[280px] lg:w-[80px]'
                    }`}
            >
                <div className={`${isOpen ? 'w-[280px]' : 'lg:w-[80px] w-[280px]'} flex flex-col h-full transition-all duration-300`}>
                    <div className={`h-[72px] flex items-center border-b border-[#031d0d] shrink-0 transition-all duration-300 ${isOpen ? 'px-6 justify-between' : 'lg:px-0 lg:justify-center px-6 justify-between'}`}>
                        <div className={`flex items-center gap-3 ${!isOpen && 'lg:hidden'}`}>
                            <div className="bg-white/95 rounded-lg px-2.5 py-1 flex items-center">
                                <img
                                    src={logo}
                                    alt="4M Logo"
                                    className="h-[34px] md:h-[38px] object-contain"
                                    onError={(e) => { e.target.style.display = 'none'; }}
                                />
                            </div>
                        </div>
                        {!isOpen && (
                            <div className="hidden lg:flex bg-white/95 rounded-lg p-1 items-center justify-center">
                                <img
                                    src={logo}
                                    alt="4M Logo"
                                    className="h-[26px] w-[38px] object-contain"
                                    onError={(e) => { e.target.style.display = 'none'; }}
                                />
                            </div>
                        )}
                        <button onClick={() => setIsOpen(false)} className="lg:hidden p-1.5 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-colors">
                            <X size={20} />
                        </button>
                    </div>

                    <div className={`flex-1 overflow-y-auto py-5 flex flex-col gap-1.5 custom-scrollbar transition-all duration-300 ${isOpen ? 'px-3' : 'lg:px-2 px-3'}`}>
                        {visibleItems.map((item) => {
                            const Icon = item.icon;
                            const isDashboard = item.path === `${portalBase}/dashboard`;
                            const isActive = isDashboard
                                ? (location.pathname === `${portalBase}/dashboard` || location.pathname === `${portalBase}/dashboard/`)
                                : location.pathname.startsWith(item.path);

                            return (
                                <NavLink
                                    key={item.path}
                                    to={item.path}
                                    onClick={() => {
                                        if (window.innerWidth < 1024) setIsOpen(false);
                                    }}
                                    className={`flex items-center rounded-[10px] text-[14px] font-medium transition-all duration-300 whitespace-nowrap overflow-hidden ${isOpen ? 'gap-3 px-3 py-2.5' : 'lg:gap-0 lg:px-0 lg:justify-center lg:h-[48px] gap-3 px-3 py-2.5'} ${isActive
                                        ? 'bg-white/15 text-white border-l-4 border-[#A3E635]'
                                        : 'text-white/70 hover:bg-white/10 hover:text-white'
                                        }`}
                                    title={!isOpen ? item.label : ''}
                                >
                                    <Icon size={20} strokeWidth={isActive ? 2.5 : 2} className={`${isActive ? 'text-[#A3E635]' : 'text-white/60'} shrink-0`} />
                                    <span className={`transition-opacity duration-300 ${isOpen ? 'opacity-100 flex-1' : 'lg:hidden opacity-0 w-0'}`}>
                                        {item.label}
                                    </span>
                                </NavLink>
                            );
                        })}
                    </div>
                </div>
            </aside>
        </>
    );
};

export default Sidebar;

import React from 'react';
import { NavLink, Outlet, useLocation, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { getPortalBasePath } from '../../../utils/user';

const SalesLayout = () => {
    const { t } = useTranslation(['modules', 'common']);
    const location = useLocation();
    const basePath = getPortalBasePath(location.pathname);

    const tabs = [
        { name: t('salesOrder'), path: `${basePath}/sales/order` },
        { name: t('salesInvoice'), path: `${basePath}/sales/challan` },
    ];

    // If we are on the base sales route, redirect to the first tab (Sales Order)
    if (location.pathname === `${basePath}/sales` || location.pathname === `${basePath}/sales/`) {
        return <Navigate to={`${basePath}/sales/order`} replace />;
    }

    // Hide tabs and header when in detail views (add/edit/view)
    const isDetailView = location.pathname.includes('/add') || 
                         location.pathname.includes('/edit/') || 
                         location.pathname.includes('/view/') ||
                         location.pathname.includes('/print') ||
                         location.pathname.includes('/preview');
 
    return (
        <div className="flex flex-col w-full max-w-[1400px] mx-auto pb-10 font-['Plus_Jakarta_Sans'] transition-all duration-300">
            {/* Header section - Hidden in Detail/Form View */}
            {!isDetailView && (
                <div className="mb-0">
                    <h1 className="text-[28px] md:text-[32px] font-bold text-[#111827] mb-2 tracking-tight">
                        {t('sales')}
                    </h1>
                    <p className="text-[#6B7280] text-[15px] font-medium max-w-[800px] leading-relaxed mb-8">
                        {t('salesDescription')}
                    </p>
                </div>
            )}
 
            {/* Tab Navigation Level - Hidden in Detail/Form View */}
            {!isDetailView && (
                <div className="border-b border-[#E5E7EB] mb-6 overflow-x-auto scroll-smooth pb-2 [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-gray-200 [&::-webkit-scrollbar-thumb]:rounded-full">
                    <div className="flex items-center justify-center gap-2 md:gap-4 pb-2">
                        {tabs.map((tab) => {
                            const isActive = tab.name === t('salesInvoice')
                                ? (location.pathname.startsWith(`${basePath}/sales/invoice`) || location.pathname.startsWith(`${basePath}/sales/challan`))
                                : location.pathname.startsWith(tab.path);
                            return (
                                <NavLink
                                    key={tab.path}
                                    to={tab.path}
                                    className={`relative text-[14px] md:text-[15px] font-bold transition-colors duration-300 ease-in-out whitespace-nowrap px-6 py-2.5 rounded-[12px]
                                        ${isActive
                                            ? 'text-[#073318]'
                                            : 'text-[#6B7280] hover:text-[#111827] hover:bg-gray-50'
                                        }`}
                                >
                                    {isActive && (
                                        <motion.div
                                            layoutId="activeTabPill"
                                            className="absolute inset-0 bg-[#073318]/5 border-2 border-[#073318]/20 rounded-[12px] shadow-[0_2px_10px_rgba(7,51,24,0.05)]"
                                            transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                                        />
                                    )}
                                    <span className="relative z-10">{tab.name}</span>
                                </NavLink>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Content Area with Smooth Transitions */}
            <div className="flex-1 relative">
                <AnimatePresence mode="wait">
                    <motion.div
                        key={location.pathname}
                        initial={{ opacity: 0, y: 8, scale: 0.99 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -8, scale: 0.99 }}
                        transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
                        className="w-full"
                    >
                        <Outlet />
                    </motion.div>
                </AnimatePresence>
            </div>
        </div>
    );
};

export default SalesLayout;

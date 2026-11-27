import React from 'react';
import { NavLink, Outlet, useLocation, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { getPortalBasePath } from '../../../utils/user';

const MastersLayout = () => {
    const { t } = useTranslation(['modules', 'common']);
    const location = useLocation();
    const basePath = getPortalBasePath(location.pathname);

    const tabs = [
        { name: t('group_master', 'Group Master'), path: `${basePath}/masters/group-master` },
        { name: t('account_master', 'Account Master'), path: `${basePath}/masters/account-master` },
        { name: t('unit_master', 'Unit Master'), path: `${basePath}/masters/unit-master` },
        { name: t('category_master', 'Category Master'), path: `${basePath}/masters/category` },
        { name: t('hsn_master', 'HSN Master'), path: `${basePath}/masters/hsn-master` },
        { name: t('product_master', 'Product Master'), path: `${basePath}/masters/product-master` },
        { name: t('employee_master', 'Employee Master'), path: `${basePath}/masters/employee-master` },
        { name: t('department_master', 'Department Master'), path: `${basePath}/masters/department-master` },
        { name: t('cost_centre_master', 'Cost Centre Master'), path: `${basePath}/masters/cost-centre-master` },
        { name: t('asset_master', 'Asset Master'), path: `${basePath}/masters/asset-master` },
    ];

    // If we are on the base masters route, redirect to the first tab (Group Master)
    if (location.pathname === `${basePath}/masters` || location.pathname === `${basePath}/masters/`) {
        return <Navigate to={`${basePath}/masters/group-master`} replace />;
    }

    return (
        <div className="flex flex-col w-full max-w-[1400px] mx-auto pb-10 font-['Plus_Jakarta_Sans']">
            {/* Header section */}
            <div className="mb-6 md:mb-8 transition-all duration-300 ease-in-out">
                <h1 className="text-[24px] md:text-[32px] font-bold text-[#111827] mb-2 tracking-tight">
                    {t('masters')}
                </h1>
                <p className="text-[#6B7280] text-[13px] md:text-[15px] font-medium max-w-[600px] leading-relaxed">
                    {t('masters_desc')}
                </p>
            </div>

            {/* Tab Navigation */}
            <div className="border-b border-[#E5E7EB] mb-6 pb-2">
                <div className="flex flex-wrap items-center justify-start md:justify-center gap-2 pb-1">
                    {tabs.map((tab) => (
                        <NavLink
                            key={tab.path}
                            to={tab.path}
                            className={({ isActive }) =>
                                `relative text-[13px] md:text-[14px] font-bold transition-all duration-300 ease-in-out whitespace-nowrap px-3.5 py-2 rounded-[10px]
                                ${isActive
                                    ? 'text-[#073318] bg-[#073318]/5 border-2 border-[#E5E7EB] shadow-sm shadow-[#073318]/10'
                                    : 'text-[#6B7280] hover:text-[#111827] hover:bg-gray-50 border-2 border-transparent'
                                }`
                            }
                        >
                            {tab.name}
                        </NavLink>
                    ))}
                </div>
            </div>

            {/* Content Area with Smooth Transitions */}
            <div className="flex-1 relative">
                <AnimatePresence mode="wait">
                    <motion.div
                        key={location.pathname}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.3, ease: "easeInOut" }}
                        className="w-full"
                    >
                        <Outlet />
                    </motion.div>
                </AnimatePresence>
            </div>
        </div>
    );
};

export default MastersLayout;

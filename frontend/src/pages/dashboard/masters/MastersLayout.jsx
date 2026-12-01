import React, { useMemo } from 'react';
import { NavLink, Outlet, useLocation, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { usePermission } from '../../../hooks/usePermission';
import { getPortalBasePath } from '../../../utils/user';

const MotionDiv = motion.div;

const MastersLayout = () => {
    const { t } = useTranslation(['modules', 'common']);
    const location = useLocation();
    const basePath = getPortalBasePath(location.pathname);
    const { isAdmin, hasPermission } = usePermission();

    const allTabs = useMemo(() => [
        { name: t('group_master'), path: `${basePath}/masters/group-master`, moduleKey: 'MASTER_GROUP' },
        { name: t('account_master'), path: `${basePath}/masters/account-master`, moduleKey: 'MASTER_ACCOUNT' },
        { name: t('unit_master'), path: `${basePath}/masters/unit-master`, moduleKey: 'MASTER_UNIT' },
        { name: t('category_master'), path: `${basePath}/masters/category`, moduleKey: 'MASTER_CATEGORY' },
        { name: t('hsn_master', { defaultValue: 'HSN Master' }), path: `${basePath}/masters/hsn-master`, moduleKey: 'MASTER_HSN' },
        { name: t('product_master'), path: `${basePath}/masters/product-master`, moduleKey: 'MASTER_PRODUCT' },
        { name: t('asset_master', { defaultValue: 'Asset Master' }), path: `${basePath}/masters/asset-master`, moduleKey: 'MASTER_ASSET' },
        { name: t('employee_master', { defaultValue: 'Employee Master' }), path: `${basePath}/masters/employee-master`, moduleKey: 'MASTER_EMPLOYEE' },
        { name: t('department_master', { defaultValue: 'Department Master' }), path: `${basePath}/masters/department-master`, moduleKey: 'MASTER_VERTICAL' },
        { name: t('cost_centre_master', { defaultValue: 'Cost Centre Master' }), path: `${basePath}/masters/cost-centre-master`, moduleKey: 'MASTER_COST_CENTRE' },
        { name: t('shift_master', { defaultValue: 'Shift Master' }), path: `${basePath}/masters/shift-master`, moduleKey: 'MASTER_SHIFT' },
    ], [t, basePath]);

    const visibleTabs = useMemo(() => {
        if (isAdmin) return allTabs;
        return allTabs.filter((tab) => hasPermission(tab.moduleKey, 'view'));
    }, [allTabs, isAdmin, hasPermission]);

    if (location.pathname === `${basePath}/masters` || location.pathname === `${basePath}/masters/`) {
        const defaultPath = visibleTabs[0]?.path || `${basePath}/masters/group-master`;
        return <Navigate to={defaultPath} replace />;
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
            <div className="border-b border-[#E5E7EB] mb-6 overflow-x-auto scroll-smooth pb-2 [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-gray-200 [&::-webkit-scrollbar-thumb]:rounded-full">
                <div className="flex items-center gap-2 md:gap-3 min-w-max pb-1">
                    {visibleTabs.map((tab) => (
                        <NavLink
                            key={tab.path}
                            to={tab.path}
                            className={({ isActive }) =>
                                `relative text-[13px] md:text-[15px] font-bold transition-all duration-300 ease-in-out whitespace-nowrap px-3.5 py-2 rounded-[12px]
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
                    <MotionDiv
                        key={location.pathname}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.3, ease: "easeInOut" }}
                        className="w-full"
                    >
                        <Outlet />
                    </MotionDiv>
                </AnimatePresence>
            </div>
        </div>
    );
};

export default MastersLayout;

import React from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Settings2, Users, ShieldCheck } from 'lucide-react';
import { getPortalBasePath } from '../../../utils/user';

const MotionDiv = motion.div;

const SettingsLayout = () => {
  const location = useLocation();
  const basePath = getPortalBasePath(location.pathname);

  const tabs = [
    {
      name: 'System Settings',
      path: `${basePath}/settings`,
      icon: Settings2,
      exact: true,
    },
    {
      name: 'User',
      path: `${basePath}/settings/user`,
      icon: Users,
      exact: true,
    },
    {
      name: 'Manage Access',
      path: `${basePath}/settings/manage-access`,
      icon: ShieldCheck,
      exact: false,
    },
  ];

  const checkActive = (tab) => {
    const cleanPath = location.pathname.replace(/\/$/, '') || '/';
    if (tab.path === `${basePath}/settings`) {
      return cleanPath === `${basePath}/settings`;
    }
    if (tab.path === `${basePath}/settings/user`) {
      return cleanPath === `${basePath}/settings/user`;
    }
    return (
      cleanPath === `${basePath}/settings/manage-access` ||
      cleanPath === `${basePath}/settings/user/manage-access`
    );
  };

  return (
    <div className="flex flex-col w-full max-w-[1400px] mx-auto pb-10 font-['Plus_Jakarta_Sans'] transition-all duration-300">
      {/* Header Section */}
      <div className="mb-0">
        <h1 className="text-[28px] md:text-[32px] font-bold text-[#111827] mb-6 tracking-tight">
          Settings
        </h1>
      </div>

      {/* Tab Navigation Level - Matching PurchaseLayout / SalesLayout */}
      <div className="border-b border-[#E5E7EB] mb-6 overflow-x-auto scroll-smooth pb-2 [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-gray-200 [&::-webkit-scrollbar-thumb]:rounded-full">
        <div className="flex items-center justify-start gap-2 md:gap-4 pb-2">
          {tabs.map((tab) => {
            const isActive = checkActive(tab);
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.path}
                to={tab.path}
                end={tab.exact}
                className={`relative flex items-center gap-2 text-[14px] md:text-[15px] font-bold transition-colors duration-300 ease-in-out whitespace-nowrap px-5 py-2.5 rounded-[12px] ${
                  isActive
                    ? 'text-[#073318]'
                    : 'text-[#6B7280] hover:text-[#111827] hover:bg-gray-50'
                }`}
              >
                {isActive && (
                  <MotionDiv
                    layoutId="activeSettingsTabPill"
                    className="absolute inset-0 bg-[#073318]/5 border-2 border-[#073318]/20 rounded-[12px] shadow-[0_2px_10px_rgba(7,51,24,0.05)]"
                    transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }}
                  />
                )}
                <Icon
                  size={17}
                  className={`relative z-10 ${isActive ? 'text-[#073318]' : 'text-[#6B7280]'}`}
                />
                <span className="relative z-10">{tab.name}</span>
              </NavLink>
            );
          })}
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 relative">
        <AnimatePresence mode="wait">
          <MotionDiv
            key={location.pathname}
            initial={{ opacity: 0, y: 8, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
            className="w-full"
          >
            <Outlet />
          </MotionDiv>
        </AnimatePresence>
      </div>
    </div>
  );
};

export default SettingsLayout;

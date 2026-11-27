import React, { useState } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import Header from '../dashboard/Header';
import Sidebar from '../dashboard/Sidebar';
import { getSafeUser } from '../../utils/user';
import { PermissionProvider } from '../../components/common/PermissionGate';

const isAdminOnboarded = (user) =>
    user.isOnboarded === true ||
    user.onboarded === true ||
    user.isFirstTimeOnboardingComplete === true ||
    Boolean(user.onboarded_at);

const AdminLayout = () => {
    const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 1024);
    const user = getSafeUser();
    const role = (user.role || '').toString().toUpperCase();

    if (role === 'ADMIN') {
        if (!isAdminOnboarded(user)) {
            return <Navigate to="/signup?step=1" replace />;
        }
        if ((user.approvalStatus && user.approvalStatus !== 'APPROVED') || user.isFirstApprovalLogin) {
            return <Navigate to="/application-status" replace />;
        }
    }

    return (
        <PermissionProvider>
            <div className="flex h-screen bg-[#F9FAFB] font-['Plus_Jakarta_Sans',sans-serif] overflow-hidden">
                <Sidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} basePath="/admin" />

                <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
                    <Header sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
                    <main className="flex-1 overflow-x-hidden overflow-y-auto bg-[#F9FAFB] p-3 md:p-6 lg:p-8">
                        <div className="mx-auto w-full max-w-[1600px] min-h-full">
                            <Outlet />
                        </div>
                    </main>
                </div>
            </div>
        </PermissionProvider>
    );
};

export default AdminLayout;

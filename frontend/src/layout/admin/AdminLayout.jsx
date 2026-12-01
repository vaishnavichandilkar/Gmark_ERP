import React from 'react';
import { Navigate } from 'react-router-dom';
import WorkspaceShell from '../dashboard/WorkspaceShell';
import { getSafeUser } from '../../utils/user';

const isAdminOnboarded = (user) =>
    user.isOnboarded === true ||
    user.onboarded === true ||
    user.isFirstTimeOnboardingComplete === true ||
    Boolean(user.onboarded_at);

const AdminLayout = () => {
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

    return <WorkspaceShell basePath="/admin" />;
};

export default AdminLayout;

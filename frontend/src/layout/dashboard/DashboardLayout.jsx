import React from 'react';
import { Navigate } from 'react-router-dom';
import WorkspaceShell from './WorkspaceShell';
import { getSafeUser } from '../../utils/user';

const DashboardLayout = () => {
    const user = getSafeUser();
    const role = (user.role || '').toString().toUpperCase();

    // Security Gate: Ensure Sellers can only access Dashboard if they are APPROVED.
    // Otherwise, they belong on the ApplicationStatus page.
    if (role === 'SELLER' && user.approvalStatus !== 'APPROVED') {
        return <Navigate to="/application-status" replace />;
    }

    return <WorkspaceShell basePath="/seller" />;
};

export default DashboardLayout;

import React from 'react';
import { useSearchParams } from 'react-router-dom';
import CmmsWorkspaceHost from '../../../pages/dashboard/cmms/CmmsWorkspaceHost';
import ErpRoleManageAccess from '../components/ErpRoleManageAccess';
import useProductEntitlements from '../../../hooks/useProductEntitlements';

const ManageAccessPage = () => {
  const [searchParams] = useSearchParams();
  const initialEmpIdParam = searchParams.get('employeeId');
  const entitlements = useProductEntitlements();

  // Whenever CMMS or IoT SCADA is active (alone or alongside ERP), use the single
  // unified 4M Software Role Manage Access screen so both systems stay synchronized.
  if (entitlements.cmmsEnabled || entitlements.iotEnabled) {
    return (
      <div className="w-full h-[calc(100vh-220px)] min-h-[680px] rounded-[20px] overflow-hidden border border-[#E5E7EB] bg-[#F9FAFB] shadow-[0_4px_20px_rgba(0,0,0,0.03)]">
        <CmmsWorkspaceHost initialPath="/manage-access" />
      </div>
    );
  }

  // ERP-only workspaces use the identical Software Role Manage Access workflow natively.
  return <ErpRoleManageAccess initialEmployeeId={initialEmpIdParam} />;
};

export default ManageAccessPage;

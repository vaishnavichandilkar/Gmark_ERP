import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ShieldCheck, UserCheck, UserPlus, UserX, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import accessControlService from '../../../services/accessControlService';
import UserAccessDirectory from '../components/UserAccessDirectory';
import QuickCreateEmployeeModal from '../components/QuickCreateEmployeeModal';
import { getPortalBasePath } from '../../../utils/user';

const UserAccessPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = getPortalBasePath(location.pathname);

  const [directoryTab, setDirectoryTab] = useState('ACTIVE');
  const [directoryUsers, setDirectoryUsers] = useState([]);
  const [directoryCounts, setDirectoryCounts] = useState({
    activeCount: 0,
    inactiveCount: 0,
  });
  const [directorySearch, setDirectorySearch] = useState('');
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [directoryPage, setDirectoryPage] = useState(1);
  const [directoryLimit, setDirectoryLimit] = useState(15);
  const [directoryTotalPages, setDirectoryTotalPages] = useState(1);
  const [directoryTotalItems, setDirectoryTotalItems] = useState(0);
  const [isAddEmployeeOpen, setIsAddEmployeeOpen] = useState(false);

  const fetchDirectory = useCallback(async () => {
    setDirectoryLoading(true);
    try {
      const data = await accessControlService.getUsersByStatus({
        status: directoryTab,
        search: directorySearch,
        page: directoryPage,
        limit: directoryLimit,
      });

      setDirectoryUsers(Array.isArray(data?.items) ? data.items : []);
      setDirectoryCounts({
        activeCount: Number(data?.activeCount ?? 0),
        inactiveCount: Number(data?.inactiveCount ?? 0),
      });
      setDirectoryTotalPages(Number(data?.totalPages ?? 1));
      setDirectoryTotalItems(Number(data?.total ?? 0));
    } catch (err) {
      console.error('Failed to load user access directory:', err);
      toast.error(err?.response?.data?.message || 'Failed to load user access list');
      setDirectoryUsers([]);
    } finally {
      setDirectoryLoading(false);
    }
  }, [directoryTab, directorySearch, directoryPage, directoryLimit]);

  useEffect(() => {
    fetchDirectory();
  }, [fetchDirectory]);

  const handleEditAccess = (row) => {
    navigate(`${basePath}/settings/manage-access?employeeId=${row.employeeId}`);
  };

  const handleEmployeeCreated = (createdEmp) => {
    if (createdEmp?.id) {
      navigate(`${basePath}/settings/manage-access?employeeId=${createdEmp.id}`);
    }
  };

  return (
    <div className="flex flex-col gap-6 font-['Plus_Jakarta_Sans']">
      {/* Top Action Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-[#E5E7EB] rounded-[20px] p-5 sm:p-6 shadow-[0_4px_20px_rgba(0,0,0,0.03)]">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-50 rounded-xl text-[#073318]">
            <Users size={22} />
          </div>
          <div>
            <h2 className="text-[18px] font-bold text-[#111827] tracking-tight">
              User Directory
            </h2>
            <p className="text-[13px] text-[#6B7280] font-medium">
              View Active &amp; Inactive users, toggle system login access, or configure granular permissions
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsAddEmployeeOpen(true)}
            className="h-[42px] px-4 border border-[#E5E7EB] bg-white hover:bg-gray-50 text-[#374151] rounded-[10px] text-[13px] font-bold flex items-center gap-2 transition-all cursor-pointer shadow-xs"
          >
            <UserPlus size={16} className="text-[#073318]" />
            <span>Add Employee</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(`${basePath}/settings/manage-access`)}
            className="h-[42px] px-5 bg-[#073318] hover:bg-[#052611] text-white rounded-[10px] text-[13px] font-bold flex items-center gap-2 transition-all shadow-md cursor-pointer active:scale-[0.99]"
          >
            <ShieldCheck size={16} />
            <span>Manage Access</span>
          </button>
        </div>
      </div>

      {/* Active / Inactive Summary & Segmented Tab Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => {
            setDirectoryTab('ACTIVE');
            setDirectoryPage(1);
          }}
          className={`text-left bg-white p-5 rounded-[18px] border transition-all flex items-center justify-between cursor-pointer ${directoryTab === 'ACTIVE'
            ? 'border-[#073318] ring-2 ring-[#073318]/10 shadow-sm'
            : 'border-[#E5E7EB] hover:border-gray-300 shadow-[0_2px_10px_rgba(0,0,0,0.02)]'
            }`}
        >
          <div>
            <p className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wider">
              Active Users List
            </p>
            <h3 className="text-[24px] font-bold text-[#073318] mt-1">
              {directoryCounts.activeCount}
            </h3>
            <p className="text-[12px] text-[#6B7280] font-medium mt-0.5">
              Employees with active system access and assigned permissions
            </p>
          </div>
          <div className="p-3 bg-[#ECFDF5] text-[#059669] rounded-xl shrink-0">
            <UserCheck size={24} />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setDirectoryTab('INACTIVE');
            setDirectoryPage(1);
          }}
          className={`text-left bg-white p-5 rounded-[18px] border transition-all flex items-center justify-between cursor-pointer ${directoryTab === 'INACTIVE'
            ? 'border-[#DC2626] ring-2 ring-[#DC2626]/10 shadow-sm'
            : 'border-[#E5E7EB] hover:border-gray-300 shadow-[0_2px_10px_rgba(0,0,0,0.02)]'
            }`}
        >
          <div>
            <p className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wider">
              Inactive Users List
            </p>
            <h3 className="text-[24px] font-bold text-[#DC2626] mt-1">
              {directoryCounts.inactiveCount}
            </h3>
            <p className="text-[12px] text-[#6B7280] font-medium mt-0.5">
              Deactivated/revoked employees preserving historical audit logs
            </p>
          </div>
          <div className="p-3 bg-[#FEF2F2] text-[#DC2626] rounded-xl shrink-0">
            <UserX size={24} />
          </div>
        </button>
      </div>

      {/* Directory Table */}
      <UserAccessDirectory
        activeTab={directoryTab}
        onTabChange={(tab) => {
          setDirectoryTab(tab);
          setDirectoryPage(1);
        }}
        users={directoryUsers}
        activeCount={directoryCounts.activeCount}
        inactiveCount={directoryCounts.inactiveCount}
        searchQuery={directorySearch}
        onSearchChange={(q) => {
          setDirectorySearch(q);
          setDirectoryPage(1);
        }}
        loading={directoryLoading}
        onRefresh={fetchDirectory}
        onEditAccess={handleEditAccess}
        page={directoryPage}
        totalPages={directoryTotalPages}
        totalItems={directoryTotalItems}
        limit={directoryLimit}
        onPageChange={(p) => setDirectoryPage(p)}
        onLimitChange={(lim) => {
          setDirectoryLimit(lim);
          setDirectoryPage(1);
        }}
      />

      <QuickCreateEmployeeModal
        isOpen={isAddEmployeeOpen}
        onClose={() => setIsAddEmployeeOpen(false)}
        onSuccess={handleEmployeeCreated}
      />
    </div>
  );
};

export default UserAccessPage;

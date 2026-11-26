import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  Search,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import ScrollableTable from '../../../components/common/ScrollableTable';
import CustomSelect from '../../../components/common/CustomSelect';

const UserAccessDirectory = ({
  activeTab = 'ACTIVE',
  onTabChange,
  users = [],
  activeCount = 0,
  inactiveCount = 0,
  searchQuery = '',
  onSearchChange,
  loading = false,
  onRefresh,
  onEditAccess,
  selectedEmployeeId = null,
  page = 1,
  totalPages = 1,
  totalItems = 0,
  limit = 15,
  onPageChange,
  onLimitChange,
}) => {
  return (
    <div className="bg-white border border-[#E5E7EB] rounded-[20px] shadow-[0_4px_20px_rgba(0,0,0,0.03)] overflow-hidden">
      {/* Top Toolbar: Segmented Tabs + Search + Refresh */}
      <div className="p-4 sm:p-6 border-b border-[#F3F4F6] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Segmented Tabs matching Finance / Masters */}
        <div className="inline-flex p-1 bg-[#F3F4F6] rounded-[12px] self-start">
          <button
            type="button"
            onClick={() => onTabChange('ACTIVE')}
            className={`flex items-center gap-2 px-4 py-2 rounded-[9px] text-[13px] font-bold transition-all cursor-pointer ${
              activeTab === 'ACTIVE'
                ? 'bg-white text-[#073318] shadow-xs'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <UserCheck
              size={15}
              className={activeTab === 'ACTIVE' ? 'text-[#059669]' : 'text-gray-400'}
            />
            <span>Active Users List</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                activeTab === 'ACTIVE'
                  ? 'bg-[#ECFDF5] text-[#059669]'
                  : 'bg-gray-200 text-gray-600'
              }`}
            >
              {activeCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('INACTIVE')}
            className={`flex items-center gap-2 px-4 py-2 rounded-[9px] text-[13px] font-bold transition-all cursor-pointer ${
              activeTab === 'INACTIVE'
                ? 'bg-white text-[#073318] shadow-xs'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <UserX
              size={15}
              className={activeTab === 'INACTIVE' ? 'text-[#DC2626]' : 'text-gray-400'}
            />
            <span>Inactive Users List</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                activeTab === 'INACTIVE'
                  ? 'bg-[#FEF2F2] text-[#DC2626]'
                  : 'bg-gray-200 text-gray-600'
              }`}
            >
              {inactiveCount}
            </span>
          </button>
        </div>

        {/* Search & Refresh Controls */}
        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 sm:w-[290px]">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              placeholder="Search employee name..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full h-[40px] bg-[#F9FAFB] border border-[#E5E7EB] rounded-[10px] pl-10 pr-8 text-[13px] font-medium text-[#111827] placeholder:text-gray-400 outline-none focus:bg-white focus:border-[#073318] transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            className="h-[40px] px-3.5 bg-white border border-[#E5E7EB] hover:bg-gray-50 rounded-[10px] text-[13px] font-bold text-[#374151] flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
            title="Refresh user directory"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin text-[#073318]' : ''} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Directory Table (Employee Name column only) */}
      <ScrollableTable className="master-table-wrapper min-h-[260px]">
        <table className="master-table w-full">
          <thead>
            <tr className="bg-[#064E3B] text-white">
              <th className="px-4">EMPLOYEE NAME</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#F3F4F6] text-[#111827]">
            {loading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <tr key={`dir-skel-${idx}`} className="animate-pulse">
                  <td className="px-4 py-4">
                    <div className="h-4 bg-gray-200 rounded w-56" />
                  </td>
                </tr>
              ))
            ) : users.length > 0 ? (
              users.map((row) => {
                const isSelected = String(row.employeeId) === String(selectedEmployeeId);

                return (
                  <tr
                    key={row.employeeId}
                    onClick={() => onEditAccess(row)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#073318]/[0.04] ring-1 ring-inset ring-[#073318]/20'
                        : 'hover:bg-[#F9FAFB]'
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-emerald-100 text-[#073318] flex items-center justify-center font-bold text-[12px] shrink-0">
                          {(row.employeeName || 'U').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-[#111827] truncate flex items-center gap-1.5">
                            <span>{row.employeeName}</span>
                            {isSelected && (
                              <span className="px-1.5 py-0.5 rounded bg-[#073318] text-white text-[9px] font-bold uppercase tracking-wide">
                                Editing
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#6B7280] font-medium truncate">
                            {row.department || 'General'}
                            {row.designation ? ` • ${row.designation}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={1} className="px-6 py-14 text-center text-gray-400">
                  <div className="flex flex-col items-center gap-2">
                    <Users size={34} className="text-gray-300 stroke-[1.5]" />
                    <span className="font-bold text-[14px] text-[#374151]">
                      {activeTab === 'ACTIVE'
                        ? 'No Active Access Users Found'
                        : 'No Inactive Users Found'}
                    </span>
                    <span className="text-[12px] text-gray-400 max-w-md">
                      {activeTab === 'ACTIVE'
                        ? 'No active employees found. Activate an employee or add a new employee via Manage Access.'
                        : 'Deactivated employees appear here preserving audit trails without active login access.'}
                    </span>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </ScrollableTable>

      {/* Pagination Footer */}
      <div className="flex flex-wrap items-center justify-between px-4 sm:px-6 py-3.5 border-t border-[#F3F4F6] bg-white gap-4">
        <div className="flex items-center gap-2 text-[13px] text-[#6B7280] font-medium">
          <span>Show</span>
          <CustomSelect
            value={limit}
            onChange={(val) => onLimitChange(val)}
            options={[5, 10, 15, 25, 50]}
            menuPlacement="top"
          />
          <span>per page</span>
          <span className="ml-2 text-gray-400">({totalItems} total)</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="h-[34px] px-3 border border-[#E5E7EB] rounded-[8px] text-[12px] font-bold text-[#374151] hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft size={14} />
            Prev
          </button>

          <span className="text-[12px] font-bold text-[#374151] px-2">
            Page {page} of {totalPages}
          </span>

          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="h-[34px] px-3 border border-[#E5E7EB] rounded-[8px] text-[12px] font-bold text-[#374151] hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
          >
            Next
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default UserAccessDirectory;

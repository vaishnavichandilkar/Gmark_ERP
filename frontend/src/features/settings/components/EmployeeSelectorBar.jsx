import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Plus, Search, UserCheck, X, Building2 } from 'lucide-react';

const formatOptionLabel = (emp) => {
  if (!emp) return '';
  const meta = [emp.employeeCode, emp.department].filter(Boolean).join(' / ');
  return meta ? `${emp.name} (${meta})` : emp.name;
};

const EmployeeSelectorBar = ({
  employees = [],
  selectedEmployeeId,
  onSelectEmployee,
  onOpenAddEmployee,
  loading = false,
  error = '',
  selectedProfileMeta = null,
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [typedQuery, setTypedQuery] = useState('');
  const containerRef = useRef(null);

  const selectedEmployee = useMemo(() => {
    return employees.find((e) => String(e.id) === String(selectedEmployeeId)) || null;
  }, [employees, selectedEmployeeId]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
        setTypedQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const inputValue = isDropdownOpen
    ? typedQuery
    : formatOptionLabel(selectedEmployee);

  const filteredEmployees = useMemo(() => {
    const q = typedQuery.trim().toLowerCase();
    if (!q) return employees;

    return employees.filter(
      (emp) =>
        (emp.name && emp.name.toLowerCase().includes(q)) ||
        (emp.employeeCode && emp.employeeCode.toLowerCase().includes(q)) ||
        (emp.department && emp.department.toLowerCase().includes(q)) ||
        (emp.designation && emp.designation.toLowerCase().includes(q)),
    );
  }, [employees, typedQuery]);

  const handleSelect = (emp) => {
    setTypedQuery('');
    setIsDropdownOpen(false);
    if (onSelectEmployee) {
      onSelectEmployee(emp);
    }
  };

  const handleClear = (e) => {
    e.stopPropagation();
    setTypedQuery('');
    if (onSelectEmployee) {
      onSelectEmployee(null);
    }
  };

  const accessActiveFlag =
    selectedProfileMeta?.accessProfile?.isAccessActive ??
    selectedEmployee?.isAccessActive;
  const hasConfiguredProfile =
    Boolean(selectedProfileMeta?.accessProfile?.updatedAt) ||
    Boolean(selectedEmployee?.hasAccessProfile);

  return (
    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#F3F4F6]">
      {/* Left: Searchable Employee Dropdown */}
      <div className="flex-1 max-w-xl" ref={containerRef}>
        <label className="block text-[13px] font-semibold text-[#374151] mb-1.5">
          Employee Name <span className="text-red-500">*</span>
        </label>

        <div className="relative w-full">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
            />
            <input
              type="text"
              placeholder={
                loading
                  ? 'Loading active employees...'
                  : selectedEmployee
                    ? formatOptionLabel(selectedEmployee)
                    : 'Select Employee Name (Code / Department)'
              }
              value={inputValue}
              onFocus={() => {
                setTypedQuery('');
                setIsDropdownOpen(true);
              }}
              onChange={(e) => {
                setTypedQuery(e.target.value);
                setIsDropdownOpen(true);
              }}
              className={`w-full h-[46px] bg-white border rounded-[10px] pl-10 pr-14 text-[14px] font-medium text-[#111827] placeholder:text-gray-400 outline-none transition-all ${
                error
                  ? 'border-red-500 focus:border-red-500 ring-1 ring-red-500/20'
                  : isDropdownOpen
                    ? 'border-[#073318] ring-2 ring-[#073318]/10'
                    : 'border-[#E5E7EB] hover:border-gray-300'
              }`}
            />

            {selectedEmployee && (
              <button
                type="button"
                onClick={handleClear}
                className="absolute right-9 top-1/2 -translate-y-1/2 text-gray-400 hover:text-red-500 transition-colors p-1 cursor-pointer"
                title="Clear employee selection"
              >
                <X size={15} />
              </button>
            )}

            <ChevronDown
              size={18}
              className={`absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none transition-transform duration-200 ${
                isDropdownOpen ? 'rotate-180 text-[#073318]' : ''
              }`}
            />

            {/* Dropdown Menu */}
            {isDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-[55]"
                  onClick={() => {
                    setIsDropdownOpen(false);
                    setTypedQuery('');
                  }}
                />
                <div className="absolute top-full left-0 w-full mt-1.5 bg-white border border-[#E5E7EB] rounded-[16px] shadow-2xl z-[60] overflow-hidden font-outfit animate-in fade-in slide-in-from-top-1 duration-150">
                  <div className="max-h-[280px] overflow-y-auto custom-scrollbar divide-y divide-[#F3F4F6]">
                    {filteredEmployees.length > 0 ? (
                      filteredEmployees.map((emp) => {
                        const isSelected = String(emp.id) === String(selectedEmployeeId);
                        return (
                          <button
                            key={emp.id}
                            type="button"
                            onClick={() => handleSelect(emp)}
                            className={`w-full text-left px-4 py-3 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                              isSelected
                                ? 'bg-[#073318]/5'
                                : 'hover:bg-emerald-50/70'
                            }`}
                          >
                            <div className="min-w-0">
                              <div
                                className={`text-[14px] font-bold truncate ${
                                  isSelected ? 'text-[#073318]' : 'text-[#111827]'
                                }`}
                              >
                                {emp.name}
                              </div>
                              <div className="text-[12px] text-[#6B7280] font-medium mt-0.5 truncate">
                                {emp.employeeCode}
                                {emp.department ? ` • ${emp.department}` : ''}
                                {emp.designation ? ` (${emp.designation})` : ''}
                              </div>
                            </div>

                            {emp.hasAccessProfile && (
                              <span
                                className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                  emp.isAccessActive
                                    ? 'bg-[#ECFDF5] text-[#059669]'
                                    : 'bg-[#FEF2F2] text-[#DC2626]'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    emp.isAccessActive ? 'bg-[#059669]' : 'bg-[#DC2626]'
                                  }`}
                                />
                                {emp.isAccessActive ? 'Active' : 'Inactive'}
                              </span>
                            )}
                          </button>
                        );
                      })
                    ) : (
                      <div className="px-4 py-7 text-center text-[13px] text-gray-400 font-medium">
                        No matching employees found
                      </div>
                    )}
                  </div>

                  {/* Sticky Pinned "+ Add Employee" Button matching CostCentreSelect */}
                  <div className="p-3 bg-gray-50 border-t border-[#F3F4F6]">
                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        setTypedQuery('');
                        if (onOpenAddEmployee) onOpenAddEmployee();
                      }}
                      className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#073318] text-white rounded-[10px] text-[13px] font-bold hover:bg-[#052611] transition-all shadow-sm group cursor-pointer active:scale-[0.99]"
                    >
                      <Plus
                        size={16}
                        className="group-hover:scale-125 transition-transform"
                      />
                      Add Employee
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

        {error && (
          <p className="text-[12px] text-red-500 mt-1.5 font-semibold italic">
            *{error}
          </p>
        )}
      </div>

      {/* Right: Selected Employee Context Badges */}
      {selectedEmployee && (
        <div className="flex flex-wrap items-center gap-2.5 bg-[#F9FAFB] border border-[#E5E7EB] rounded-[12px] px-4 py-2.5">
          <div className="flex items-center gap-2 text-[12px] font-bold text-[#111827]">
            <UserCheck size={15} className="text-[#073318]" />
            <span>{formatOptionLabel(selectedEmployee)}</span>
          </div>

          {selectedEmployee.department && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-white border border-gray-200 text-[11px] font-semibold text-[#4B5563]">
              <Building2 size={12} className="text-gray-400" />
              {selectedEmployee.department}
            </span>
          )}

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
              !hasConfiguredProfile
                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                : accessActiveFlag
                  ? 'bg-[#ECFDF5] text-[#059669]'
                  : 'bg-[#FEF2F2] text-[#DC2626]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                !hasConfiguredProfile
                  ? 'bg-amber-500'
                  : accessActiveFlag
                    ? 'bg-[#059669]'
                    : 'bg-[#DC2626]'
              }`}
            />
            {!hasConfiguredProfile
              ? 'Not Configured'
              : accessActiveFlag
                ? 'Active Access'
                : 'Inactive Access'}
          </span>
        </div>
      )}
    </div>
  );
};

export default EmployeeSelectorBar;

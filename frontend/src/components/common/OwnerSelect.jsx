import React, { useState, useMemo } from 'react';
import { ChevronDown, Plus, X, Lock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getPortalBasePath } from '../../utils/user';

const OwnerSelect = ({
    value,
    onChange,
    employees = [],
    allEmployees = [],
    selectedVertical = null,
    hasVertical = false,
    error,
    isLocked = false,
    lockedReason = '',
    label = 'Owner',
    required = true,
    placeholder = 'Select Owner',
    onSaveDraft,
}) => {
    const navigate = useNavigate();
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    const selectedOwner = useMemo(() => {
        if (!hasVertical) return null;
        const inFiltered = employees.find((emp) => String(emp.id) === String(value));
        if (inFiltered) return inFiltered;
        // Fallback only before selectedVertical resolves on initial mount
        if (!selectedVertical) {
            return allEmployees.find((emp) => String(emp.id) === String(value)) || null;
        }
        return null;
    }, [employees, allEmployees, value, hasVertical, selectedVertical]);

    const selectedDisplayText = useMemo(() => {
        if (!selectedOwner) return '';
        return selectedOwner.employeeCode
            ? `${selectedOwner.name} (${selectedOwner.employeeCode})`
            : selectedOwner.name || '';
    }, [selectedOwner]);

    const filteredOwners = useMemo(() => {
        if (!hasVertical) return [];
        if (!searchQuery.trim()) return employees;
        const q = searchQuery.toLowerCase().trim();
        return employees.filter(
            (emp) =>
                (emp.name && emp.name.toLowerCase().includes(q)) ||
                (emp.employeeCode && emp.employeeCode.toLowerCase().includes(q)) ||
                (emp.designation && emp.designation.toLowerCase().includes(q))
        );
    }, [employees, hasVertical, searchQuery]);

    const handleSelect = (emp) => {
        if (onChange) onChange(String(emp.id), emp);
        setSearchQuery('');
        setIsDropdownOpen(false);
    };

    const handleClear = (e) => {
        e.stopPropagation();
        if (onChange) onChange('', null);
        setSearchQuery('');
    };

    const handleAddNewOwner = () => {
        setIsDropdownOpen(false);
        setSearchQuery('');
        if (onSaveDraft) {
            try {
                onSaveDraft();
            } catch (err) {
                console.error('Draft save failed:', err);
            }
        }
        const currentPath = window.location.pathname;
        const searchParams = new URLSearchParams(window.location.search);
        searchParams.set('restore', 'true');
        const returnUrl = `${currentPath}?${searchParams.toString()}`;
        const deptQuery = selectedVertical?.departmentName
            ? `defaultVertical=${encodeURIComponent(selectedVertical.departmentName)}&`
            : '';
        navigate(`${getPortalBasePath(currentPath)}/masters/employee-master/add?${deptQuery}returnTo=${encodeURIComponent(returnUrl)}`);
    };

    if (isLocked) {
        return (
            <div className="space-y-2 font-outfit">
                <label className="text-[14px] font-semibold text-[#374151]">
                    {label} {required && <span className="text-red-500">*</span>}
                    {lockedReason && (
                        <span className="text-[12px] text-gray-400 font-normal ml-1.5">
                            {lockedReason}
                        </span>
                    )}
                </label>
                <div className="w-full h-[48px] bg-gray-50 border border-[#E5E7EB] rounded-[10px] px-4 text-[14px] text-gray-600 font-bold flex items-center justify-between cursor-not-allowed shadow-sm">
                    <span className="truncate">{selectedDisplayText || 'Locked'}</span>
                    <Lock size={16} className="text-gray-400 shrink-0 ml-2" />
                </div>
                {error && <p className="text-red-500 text-[12px] mt-1 font-medium italic">*{error}</p>}
            </div>
        );
    }

    const effectivePlaceholder = !hasVertical
        ? 'Select Vertical first'
        : isDropdownOpen
        ? selectedDisplayText || placeholder
        : placeholder;

    return (
        <div className="space-y-2 relative font-outfit">
            <label className="text-[14px] font-semibold text-[#374151]">
                {label} {required && <span className="text-red-500">*</span>}
            </label>
            <div className="relative">
                <input
                    type="text"
                    placeholder={effectivePlaceholder}
                    value={isDropdownOpen ? searchQuery : selectedDisplayText}
                    onFocus={() => {
                        setSearchQuery('');
                        setIsDropdownOpen(true);
                    }}
                    onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setIsDropdownOpen(true);
                    }}
                    className={`w-full h-[48px] bg-white border rounded-[10px] px-4 pr-14 text-[14px] font-medium outline-none transition-all ${
                        error
                            ? 'border-red-500 focus:border-red-500'
                            : isDropdownOpen
                            ? 'border-[#073318]'
                            : 'border-[#E5E7EB] focus:border-[#073318]'
                    }`}
                />
                {value && !isDropdownOpen && (
                    <button
                        type="button"
                        onClick={handleClear}
                        className="absolute right-10 top-1/2 -translate-y-1/2 text-gray-400 hover:text-red-500 transition-colors"
                        title="Clear selection"
                    >
                        <X size={16} />
                    </button>
                )}
                <ChevronDown
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                    size={18}
                />

                {error && <p className="text-red-500 text-[12px] mt-1 font-medium italic">*{error}</p>}

                {isDropdownOpen && (
                    <>
                        <div
                            className="fixed inset-0 z-[65]"
                            onClick={() => {
                                setIsDropdownOpen(false);
                                setSearchQuery('');
                            }}
                        ></div>
                        <div className="absolute top-full left-0 w-full mt-1 bg-white border border-[#E5E7EB] rounded-[16px] shadow-2xl z-[70] overflow-hidden font-outfit">
                            <div className="max-h-[280px] overflow-y-auto custom-scrollbar">
                                {!hasVertical ? (
                                    <div className="px-4 py-8 text-[13px] text-gray-400 italic text-center font-outfit">
                                        Please select a Vertical first
                                    </div>
                                ) : filteredOwners.length > 0 ? (
                                    filteredOwners.map((emp) => {
                                        const isSelected = String(emp.id) === String(value);
                                        return (
                                            <button
                                                key={emp.id}
                                                type="button"
                                                onClick={() => handleSelect(emp)}
                                                className={`w-full text-left px-5 py-3.5 hover:bg-emerald-50 transition-all border-b border-[#F3F4F6] last:border-0 group cursor-pointer ${
                                                    isSelected ? 'bg-emerald-50/70' : ''
                                                }`}
                                            >
                                                <div className="font-bold text-[#111827] text-[15px] group-hover:text-emerald-900 transition-colors">
                                                    {emp.name}
                                                </div>
                                                <div className="text-[12px] text-gray-400 mt-0.5">
                                                    {emp.employeeCode || ''}
                                                    {emp.employeeCode && emp.designation ? ' • ' : ''}
                                                    {emp.designation || ''}
                                                </div>
                                            </button>
                                        );
                                    })
                                ) : (
                                    <div className="px-4 py-8 text-[13px] text-gray-400 italic text-center font-outfit">
                                        {employees.length === 0 && !searchQuery.trim()
                                            ? 'No owners found for this Vertical'
                                            : 'No results found'}
                                    </div>
                                )}
                            </div>
                            <div className="p-3 bg-gray-50 border-t border-[#F3F4F6]">
                                <button
                                    type="button"
                                    onClick={handleAddNewOwner}
                                    className="w-full flex items-center justify-center gap-2 py-3 bg-[#073318] text-white rounded-[10px] text-[14px] font-bold hover:bg-[#052611] transition-all shadow-md group font-outfit cursor-pointer active:scale-[0.99]"
                                >
                                    <Plus size={16} className="group-hover:scale-125 transition-all" />
                                    Add New Owner
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default OwnerSelect;

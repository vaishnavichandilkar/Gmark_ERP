import React, { useState, useEffect, useMemo } from 'react';
import { ChevronDown, Plus, X, Lock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getPortalBasePath } from '../../utils/user';

const CostCentreSelect = ({
    value,
    onChange,
    costCentres = [],
    onCostCentreCreated,
    error,
    isLocked = false,
    lockedReason = '',
    label = 'Cost Centre',
    required = true,
    placeholder = 'Select Cost Centre',
    onSaveDraft,
    containerClassName = 'space-y-2 relative font-outfit',
    labelClassName = 'text-[14px] font-semibold text-[#374151]',
    inputClassName = 'h-[48px] px-4 pr-14 rounded-[10px]'
}) => {
    const navigate = useNavigate();
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    const selectedCostCentre = useMemo(() => {
        return costCentres.find(c => String(c.id) === String(value));
    }, [costCentres, value]);

    const selectedDisplayText = useMemo(() => {
        if (!selectedCostCentre) return '';
        return selectedCostCentre.prefix
            ? `${selectedCostCentre.prefix} - ${selectedCostCentre.costCentreName}`
            : selectedCostCentre.costCentreName || '';
    }, [selectedCostCentre]);

    // Handle auto-selection when returning from Add Cost Centre Master page
    useEffect(() => {
        const urlParams = new URLSearchParams(window.location.search);
        const newId = urlParams.get('newCostCentreId') || sessionStorage.getItem('newly_created_cost_centre_id');
        if (newId) {
            const matched = costCentres.find(c => String(c.id) === String(newId));
            if (matched) {
                if (onChange) onChange(String(newId), matched);
                if (onCostCentreCreated) onCostCentreCreated(matched);
                sessionStorage.removeItem('newly_created_cost_centre_id');
                if (urlParams.has('newCostCentreId')) {
                    urlParams.delete('newCostCentreId');
                    const remaining = urlParams.toString();
                    const cleanUrl = window.location.pathname + (remaining ? `?${remaining}` : '');
                    window.history.replaceState(null, '', cleanUrl);
                }
            } else if (costCentres.length > 0) {
                if (onChange) onChange(String(newId));
            }
        }
    }, [costCentres, onChange, onCostCentreCreated]);

    const filteredCostCentres = useMemo(() => {
        if (!searchQuery.trim()) return costCentres;
        const q = searchQuery.toLowerCase().trim();
        return costCentres.filter(c =>
            (c.prefix && c.prefix.toLowerCase().includes(q)) ||
            (c.costCentreName && c.costCentreName.toLowerCase().includes(q))
        );
    }, [costCentres, searchQuery]);

    const handleSelect = (c) => {
        if (onChange) onChange(String(c.id), c);
        setSearchQuery('');
        setIsDropdownOpen(false);
    };

    const handleClear = (e) => {
        e.stopPropagation();
        if (onChange) onChange('', null);
        setSearchQuery('');
    };

    const handleAddNewCostCentre = () => {
        setIsDropdownOpen(false);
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
        navigate(`${getPortalBasePath(currentPath)}/masters/cost-centre-master/add?returnTo=${encodeURIComponent(returnUrl)}`);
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
                    <span className="truncate">
                        {selectedCostCentre
                            ? (selectedCostCentre.prefix ? `${selectedCostCentre.prefix} - ${selectedCostCentre.costCentreName}` : selectedCostCentre.costCentreName)
                            : 'Locked'}
                    </span>
                    <Lock size={16} className="text-gray-400 shrink-0 ml-2" />
                </div>
                {error && <p className="text-red-500 text-[12px] mt-1 font-medium italic">*{error}</p>}
            </div>
        );
    }

    return (
        <div className={containerClassName}>
            <label className={labelClassName}>
                {label} {required && <span className="text-red-500">*</span>}
            </label>
            <div className="relative">
                <input
                    type="text"
                    placeholder={isDropdownOpen ? (selectedDisplayText || placeholder) : placeholder}
                    value={isDropdownOpen ? searchQuery : selectedDisplayText}
                    onFocus={() => {
                        setSearchQuery('');
                        setIsDropdownOpen(true);
                    }}
                    onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setIsDropdownOpen(true);
                    }}
                    className={`w-full bg-white border text-[14px] outline-none transition-all ${inputClassName} ${
                        error ? 'border-red-500 focus:border-red-500' : 'border-[#E5E7EB] focus:border-[#073318]'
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
                <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={18} />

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
                            <div className="max-h-[300px] overflow-y-auto custom-scrollbar">
                                {filteredCostCentres.length > 0 ? (
                                    filteredCostCentres.map(c => (
                                        <button
                                            key={c.id}
                                            type="button"
                                            onClick={() => handleSelect(c)}
                                            className="w-full text-left px-5 py-3.5 hover:bg-emerald-50 transition-all border-b border-[#F3F4F6] last:border-0 group cursor-pointer"
                                        >
                                            <div className="font-bold text-[#111827] text-[15px] group-hover:text-emerald-900 transition-colors">
                                                {c.prefix || c.costCentreName}
                                            </div>
                                            <div className="text-[12px] text-gray-400 mt-0.5">
                                                {c.prefix ? c.costCentreName : ''}
                                            </div>
                                        </button>
                                    ))
                                ) : (
                                    <div className="px-4 py-8 text-[13px] text-gray-400 italic text-center font-outfit">
                                        No cost centres found
                                    </div>
                                )}
                            </div>
                            <div className="p-3 bg-gray-50 border-t border-[#F3F4F6]">
                                <button
                                    type="button"
                                    onClick={handleAddNewCostCentre}
                                    className="w-full flex items-center justify-center gap-2 py-3 bg-[#073318] text-white rounded-[10px] text-[14px] font-bold hover:bg-[#052611] transition-all shadow-md group font-outfit cursor-pointer active:scale-[0.99]"
                                >
                                    <Plus size={16} className="group-hover:scale-125 transition-all" />
                                    Add New Cost Centre
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default CostCentreSelect;

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Search, Download, Upload, Plus, Filter, MoreVertical, X, FileText, FileSpreadsheet, Eye, FileEdit, ArrowLeft, ArrowRight, ChevronsLeft, ChevronsRight, ChevronsUpDown, CheckCircle2, RefreshCw, ChevronDown, Database } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import UnitForm from './components/UnitForm';
import unitService from '../../../services/masters/unitService';
import toast from 'react-hot-toast';

import { translateDynamic } from '../../../utils/i18nUtils';
import SuccessToast from './components/SuccessToast';
import FilterDropdown from './components/FilterDropdown';
import ImportModal from './components/ImportModal';
import ScrollableTable from "../../../components/common/ScrollableTable";
import CustomSelect from '../../../components/common/CustomSelect';

const UnitMaster = () => {
    const { t } = useTranslation(['modules', 'common']);
    const location = useLocation();
    const navigate = useNavigate();
    const { id } = useParams();
    const defaultFilters = { gstUom: '', status: '', unitName: '' };
    const [searchQuery, setSearchQuery] = useState('');
    const [isExportOpen, setIsExportOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [isSearchExpanded, setIsSearchExpanded] = useState(false);
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [activeDropdown, setActiveDropdown] = useState(null);
    const [filterInputs, setFilterInputs] = useState(defaultFilters);
    const [appliedFilters, setAppliedFilters] = useState(defaultFilters);
    const [currentView, setCurrentView] = useState({ type: 'list', data: null });
    const exportRef = useRef(null);
    const dropdownRef = useRef(null);

    const [tableData, setTableData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [totalItems, setTotalItems] = useState(0);
    const [itemsPerPage, setItemsPerPage] = useState(15);
    const [currentPage, setCurrentPage] = useState(1);
    const [gstUomOptions, setGstUomOptions] = useState([]);
    const [debugError, setDebugError] = useState(null);
    const [showSuccessToast, setShowSuccessToast] = useState({ show: false, message: '', type: 'success' });
    const [isFilterApplied, setIsFilterApplied] = useState(false);
    const [columnFilters, setColumnFilters] = useState({
        unitName: "",
        gstUom: "",
        fullName: "",
        status: ""
    });

    const filteredTableData = useMemo(() => {
        let baseData = tableData || [];

        // Apply column filters
        Object.keys(columnFilters).forEach(key => {
            const val = columnFilters[key].toLowerCase().trim();
            if (val) {
                baseData = baseData.filter(row => {
                    let fieldVal = "";
                    if (key === 'unitName') fieldVal = row.unit_name || "";
                    else if (key === 'gstUom') fieldVal = row.gst_uom || "";
                    else if (key === 'fullName') fieldVal = row.full_name_of_measurement || "";
                    else if (key === 'status') {
                        const statusStr = (row.status || "").toLowerCase();
                        if (val === 'active') return statusStr === 'active';
                        if (val === 'inactive') return statusStr === 'inactive';
                        return statusStr.includes(val);
                    }

                    return fieldVal.toLowerCase().includes(val);
                });
            }
        });

        return baseData;
    }, [tableData, columnFilters]);

    const showToast = (message, type = 'success') => {
        setToastState({ message, type });
        setTimeout(() => setToastState(null), 3000);
    };

    const fetchUnits = async () => {
        try {
            setDebugError(null);
            setLoading(true);
            const params = {
                page: currentPage.toString(),
                limit: itemsPerPage.toString(),
                search: searchQuery,
                status: appliedFilters.status || undefined,
                gst_uom: appliedFilters.gstUom || undefined,
                unit_name: appliedFilters.unitName || undefined
            };
            const response = await unitService.getUnits(params);
            setTableData(response.data || []);
            setTotalItems(response.meta?.total || 0);
        } catch (error) {
            console.error('Error fetching units:', error);
            setDebugError(error.message + '\n' + error.stack + (error.response ? '\nResponse: ' + JSON.stringify(error.response.data) : ''));
            toast.error(t('common:error_fetching_data'));
        } finally {
            setLoading(false);
        }
    };

    const fetchGstUomList = async () => {
        try {
            const response = await unitService.getGstUoms();
            setGstUomOptions(response.data || []);
        } catch (error) {
            console.error('Error fetching GST UOMs:', error);
        }
    };

    useEffect(() => {
        fetchUnits();
    }, [currentPage, itemsPerPage, searchQuery, appliedFilters]);

    useEffect(() => {
        fetchGstUomList();
    }, []);

    // Sync currentView with URL
    useEffect(() => {
        if (location.pathname.endsWith('/add')) {
            setCurrentView({ type: 'add', data: null });
        } else if (location.pathname.includes('/edit/')) {
            const unit = tableData.find(u => String(u.id) === String(id));
            if (unit) {
                setCurrentView({ type: 'edit', data: unit });
            }
        } else if (location.pathname.includes('/view/')) {
            const unit = tableData.find(u => String(u.id) === String(id));
            if (unit) {
                setCurrentView({ type: 'view', data: unit });
            }
        } else {
            setCurrentView({ type: 'list', data: null });
        }
    }, [location.pathname, tableData, id]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            // Check if click was outside both desktop and mobile export triggers/menus
            const isOutsideExport = 
                (!exportRef.current || !exportRef.current.contains(event.target)) &&
                !event.target.closest('.mobile-export-trigger');
            
            if (isOutsideExport) {
                setIsExportOpen(false);
            }
            
            if (dropdownRef.current && !dropdownRef.current.contains(event.target) && !event.target.closest('[data-dropdown-btn="true"]')) {
                setActiveDropdown(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const toggleDropdown = (id, e) => {
        e.stopPropagation();
        setActiveDropdown(activeDropdown === id ? null : id);
    };

    const handleToggleStatus = async (id, currentStatus) => {
        try {
            const newStatus = currentStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
            await unitService.updateUnitStatus(id, newStatus);
            showToast(`Unit ${newStatus === 'ACTIVE' ? 'activated' : 'inactivated'} successfully`);
            fetchUnits();
        } catch (error) {
            console.error('Error updating status:', error);
            showToast(error.response?.data?.message || t('common:error_updating_status'), 'error');
        }
        setActiveDropdown(null);
    };

    const handleApplyFilter = () => {
        setAppliedFilters(filterInputs);
        // Check if any filter is actually selected
        const hasFilters = filterInputs.unitName || filterInputs.status || filterInputs.gstUom;
        setIsFilterApplied(!!hasFilters);
        setIsFilterOpen(false);
        setCurrentPage(1);
    };

    const handleClearFilter = () => {
        setFilterInputs(defaultFilters);
        setAppliedFilters(defaultFilters);
        setSearchQuery('');
        setIsFilterApplied(false);
        setCurrentPage(1);
    };

    const handleRefresh = async () => {
        fetchUnits();
        showToast("Data refreshed successfully");
    };

    const totalPages = Math.ceil(totalItems / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = Math.min(startIndex + itemsPerPage, totalItems);

    const handlePageChange = (page) => {
        if (page >= 1 && page <= totalPages) {
            setCurrentPage(page);
        }
    };

    const getVisiblePages = () => {
        const maxVisible = 4;
        let startPage = Math.max(1, currentPage - 1);
        let endPage = startPage + maxVisible - 1;

        if (endPage > totalPages) {
            endPage = totalPages;
            startPage = Math.max(1, endPage - maxVisible + 1);
        }

        const pages = [];
        for (let i = startPage; i <= endPage; i++) {
            if (i >= 1 && i <= totalPages) {
                pages.push(i);
            }
        }
        return pages;
    };

    const handleExportPDF = async () => {
        setIsExportOpen(false);
        try {
            const params = { 
                format: 'pdf', 
                search: searchQuery || undefined,
                status: appliedFilters.status || undefined,
                gst_uom: appliedFilters.gstUom || undefined,
                unit_name: appliedFilters.unitName || undefined
            };
            const response = await unitService.exportUnits(params);
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `unit_master_export_${Date.now()}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.parentNode.removeChild(link);
            showToast('PDF Exported Successfully');
        } catch (e) {
            console.error('Export failed', e);
            let message = 'Export failed';
            if (e.response && e.response.data instanceof Blob) {
                const text = await e.response.data.text();
                try {
                    const errorData = JSON.parse(text);
                    message = errorData.message || message;
                } catch (err) {}
            } else if (e.response?.data?.message) {
                message = e.response.data.message;
            }
            showToast(message, 'error');
        }
    };

    const handleExportExcel = async () => {
        setIsExportOpen(false);
        try {
            const params = { 
                format: 'xlsx', 
                search: searchQuery || undefined,
                status: appliedFilters.status || undefined,
                gst_uom: appliedFilters.gstUom || undefined,
                unit_name: appliedFilters.unitName || undefined
            };
            const response = await unitService.exportUnits(params);
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `unit_master_export_${Date.now()}.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.parentNode.removeChild(link);
            showToast('Excel Exported Successfully');
        } catch (e) {
            console.error('Export failed', e);
            let message = 'Export failed';
            if (e.response && e.response.data instanceof Blob) {
                const text = await e.response.data.text();
                try {
                    const errorData = JSON.parse(text);
                    message = errorData.message || message;
                } catch (err) {}
            } else if (e.response?.data?.message) {
                message = e.response.data.message;
            }
            showToast(message, 'error');
        }
    };

    const handleImportExcel = async (formData) => {
        try {
            const response = await unitService.importUnits(formData);
            const res = response?.data || response;
            fetchUnits();
            return res;
        } catch (error) {
            console.error("Import error:", error);
            throw error;
        }
    };

    return (
        <div className="flex flex-col relative w-full h-full">
            {debugError && (
                <div style={{ backgroundColor: '#fee2e2', border: '1px solid #fecaca', color: '#991b1b', padding: '16px', borderRadius: '8px', margin: '16px 0', fontFamily: 'monospace', fontSize: '12px', whiteSpace: 'pre-wrap', userSelect: 'all', zIndex: 9999 }}>
                    <strong>[DEBUG ERROR DETECTED]</strong>
                    <button onClick={() => setDebugError(null)} style={{ float: 'right', fontWeight: 'bold', color: '#ef4444', border: 'none', background: 'none', cursor: 'pointer' }}>Dismiss</button>
                    <div style={{ marginTop: '8px' }}>{debugError}</div>
                </div>
            )}

            {showSuccessToast.show && (
                <SuccessToast
                    message={showSuccessToast.message}
                    type={showSuccessToast.type}
                    onClose={() => setShowSuccessToast({ ...showSuccessToast, show: false })}
                />
            )}

            {currentView.type === 'list' ? (
                <>
                    <div className="flex flex-col gap-1 mb-4 md:mb-8">
                        {/* Desktop Header */}
                        <div className="hidden md:flex flex-row items-center justify-between gap-4">
                            <h2 className="text-[20px] md:text-[24px] font-bold text-[#111827] tracking-tight">
                                {t('modules:unit_master')}
                            </h2>

                            <button 
                                onClick={() => navigate('add')}
                                className="flex items-center gap-2 bg-[#073318] hover:bg-[#04200f] text-white px-6 h-[44px] rounded-[10px] text-[15px] font-bold transition-all shadow-sm active:scale-[0.98] shrink-0"
                            >
                                <Plus size={18} />
                                {t('modules:add_unit')}
                            </button>
                        </div>

                        {/* Mobile Header - Stacked Layout */}
                        <div className="md:hidden flex flex-col gap-3">
                            <button
                                onClick={() => navigate('add')}
                                className="flex items-center justify-center gap-2 h-[42px] px-6 bg-[#073318] text-white rounded-[10px] text-[14px] font-bold active:scale-[0.98] transition-all shadow-md w-full max-w-[358px] self-center"
                            >
                                <Plus size={18} strokeWidth={3} />
                                {t('modules:add_unit')}
                            </button>
                        </div>
                    </div>

                    <div className={`master-table-container bg-white shadow-[0_4px_20px_rgba(0,0,0,0.03)] border border-[#E5E7EB] mb-8 rounded-[20px] overflow-hidden ${activeDropdown ? '!overflow-visible' : ''}`}>
                        {/* Desktop Action Bar */}
                        <div className="hidden md:flex items-center justify-between p-6 border-b border-[#F3F4F6] bg-white gap-4 rounded-t-[20px]">
                            <div className="flex items-center gap-3 flex-1">
                                <div className="relative flex-1 max-w-[320px]">
                                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                                    <input
                                        type="text"
                                        placeholder={t('searchByAnything')}
                                        value={searchQuery}
                                        onChange={(e) => {
                                            setSearchQuery(e.target.value);
                                            setCurrentPage(1);
                                        }}
                                        className="w-full h-[42px] bg-white border border-[#E5E7EB] rounded-[10px] pl-10 pr-10 text-[14px] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm"
                                    />
                                    {searchQuery && (
                                        <button onClick={() => { setSearchQuery(''); setCurrentPage(1); }} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                                            <X size={16} />
                                        </button>
                                    )}
                                </div>
                                <button onClick={() => isFilterApplied ? handleClearFilter() : setIsFilterOpen(true)} className={`flex items-center gap-2 px-4 h-[42px] border rounded-[10px] text-[14px] font-bold transition-all shadow-sm ${isFilterApplied ? 'bg-red-50 border-red-200 text-red-600 hover:bg-red-100' : 'bg-white border-[#E5E7EB] text-[#4B5563] hover:bg-gray-50'}`}>
                                    <Filter size={18} className={isFilterApplied ? "text-red-500" : "text-gray-400"} />
                                    {isFilterApplied ? t('common:clear', 'Clear') : t('common:filter', 'Filter')}
                                </button>
                                <button onClick={handleRefresh} className="flex items-center justify-center w-[42px] h-[42px] border border-[#E5E7EB] rounded-[10px] hover:bg-gray-50 bg-white">
                                    <RefreshCw size={18} className="text-gray-400" />
                                </button>
                            </div>
                            <div className="flex items-center gap-3" ref={exportRef}>
                                <button onClick={() => setIsImportModalOpen(true)} className="flex items-center gap-2 px-4 h-[42px] border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#4B5563] hover:bg-gray-50 transition-all duration-200 bg-white">
                                    <Download size={18} className="text-gray-400" />
                                    {t('common:import')}
                                </button>
                                <div className="relative">
                                    <button onClick={() => setIsExportOpen(!isExportOpen)} className={`flex items-center gap-2 px-4 h-[42px] border rounded-[10px] text-[14px] font-bold transition-all ${isExportOpen ? 'border-[#073318] text-[#073318]' : 'border-[#E5E7EB] text-[#4B5563]'}`}>
                                        <Upload size={18} />
                                        {t('common:export')}
                                    </button>
                                    {isExportOpen && (
                                        <div className="absolute top-full right-0 mt-2 w-[160px] bg-white border border-gray-100 rounded-[12px] shadow-xl z-50 py-2 animate-in fade-in slide-in-from-top-2 duration-200">
                                            <button onClick={handleExportPDF} className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-gray-50 text-[14px] font-bold text-gray-700">
                                                <FileText size={18} className="text-red-500" /> PDF
                                            </button>
                                            <button onClick={handleExportExcel} className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-gray-50 text-[14px] font-bold text-gray-700">
                                                <FileSpreadsheet size={18} className="text-green-600" /> Excel
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Mobile Action Bar - Optimized One-line Layout */}
                        <div className="md:hidden py-3 px-4 border-b border-[#F3F4F6] rounded-t-[20px]">
                            <div className="flex items-center gap-2 h-[40px]">
                                {/* Expandable Search */}
                                <div className={`relative h-full transition-all duration-300 flex items-center ${isSearchExpanded ? 'flex-1' : 'w-[42px]'}`}>
                                    {!isSearchExpanded ? (
                                        <button 
                                            onClick={() => setIsSearchExpanded(true)}
                                            className="w-full h-full flex items-center justify-center text-gray-500"
                                        >
                                            <Search size={22} />
                                        </button>
                                    ) : (
                                        <div className="relative w-full h-full flex items-center animate-in slide-in-from-right-4 duration-300">
                                            <Search className="absolute left-3 text-gray-400" size={18} />
                                            <input
                                                type="text"
                                                autoFocus
                                                placeholder={t('common:search')}
                                                value={searchQuery}
                                                onChange={(e) => {
                                                    setSearchQuery(e.target.value);
                                                    setCurrentPage(1);
                                                }}
                                                className="w-full h-full bg-white border border-[#E5E7EB] rounded-[10px] pl-10 pr-10 text-[14px] outline-none shadow-sm placeholder:text-gray-400 font-medium"
                                            />
                                            {searchQuery && (
                                                <button 
                                                    onClick={() => { setSearchQuery(''); setCurrentPage(1); }}
                                                    className="absolute right-3 text-gray-400"
                                                >
                                                    <X size={16} />
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Action Icons - Hidden when search expanded */}
                                {!isSearchExpanded ? (
                                    <div className="flex items-center gap-1 ml-auto animate-in fade-in duration-300">
                                        <button onClick={handleRefresh} className="w-10 h-10 flex items-center justify-center text-gray-500">
                                            <RefreshCw size={20} />
                                        </button>
                                        <button onClick={() => setIsImportModalOpen(true)} className="w-10 h-10 flex items-center justify-center text-gray-500">
                                            <Download size={20} />
                                        </button>
                                        <div className="relative">
                                            <button 
                                                onClick={() => setIsExportOpen(!isExportOpen)} 
                                                className={`w-10 h-10 flex items-center justify-center transition-colors ${isExportOpen ? 'text-[#073318]' : 'text-gray-500'}`}
                                            >
                                                <Upload size={20} />
                                            </button>
                                            {isExportOpen && (
                                                <div className="absolute top-full right-0 mt-2 w-[140px] bg-white border border-gray-100 rounded-[12px] shadow-[0_10px_30px_rgba(0,0,0,0.1)] z-[100] py-1 animate-in fade-in slide-in-from-top-2 duration-200 overflow-hidden">
                                                    <button onClick={handleExportPDF} className="w-full px-4 py-2.5 flex items-center gap-3 text-[13px] text-gray-700 hover:bg-gray-50">
                                                        <FileText size={18} className="text-red-500" /> PDF
                                                    </button>
                                                    <button onClick={handleExportExcel} className="w-full px-4 py-2.5 flex items-center gap-3 text-[13px] text-gray-700 hover:bg-gray-50 border-t border-gray-50">
                                                        <FileSpreadsheet size={18} className="text-green-600" /> Excel
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                        <button
                                            onClick={() => isFilterApplied ? handleClearFilter() : setIsFilterOpen(true)}
                                            className={`w-10 h-10 flex items-center justify-center ${isFilterApplied ? 'text-red-600' : 'text-gray-500'}`}
                                            title={isFilterApplied ? t('common:clear') : t('common:filter')}
                                        >
                                            <Filter size={20} />
                                        </button>
                                    </div>
                                ) : (
                                    <button 
                                        onClick={() => { setIsSearchExpanded(false); setSearchQuery(''); setCurrentPage(1); }}
                                        className="text-[14px] font-bold text-[#073318] px-2 animate-in fade-in duration-300"
                                    >
                                        {t('common:cancel')}
                                    </button>
                                )}
                            </div>
                        </div>

                        <ScrollableTable className="master-table-wrapper">
                            <table className="master-table min-w-[1000px]">
                                <thead>
                                    <tr>
                                        <th className="border-r border-white/10">
                                            <div className="flex items-center gap-2">
                                                {t('common:sr_no')}
                                                <ChevronsUpDown size={14} className="opacity-70" />
                                            </div>
                                        </th>
                                        <th className="border-r border-white/10">
                                            <div className="flex items-center gap-2">
                                                {t('modules:unit_name')}
                                                <ChevronsUpDown size={14} className="opacity-70" />
                                            </div>
                                        </th>
                                        <th className="border-r border-white/10">
                                            <div className="flex items-center gap-2">
                                                {t('modules:gst_uom')}
                                                <ChevronsUpDown size={14} className="opacity-70" />
                                            </div>
                                        </th>
                                        <th className="border-r border-white/10">
                                            <div className="flex items-center gap-2">
                                                {t('modules:full_name_of_measurement')}
                                                <ChevronsUpDown size={14} className="opacity-70" />
                                            </div>
                                        </th>
                                        <th className="border-r border-white/10">
                                            <div className="flex items-center gap-2">
                                                {t('common:status')}
                                                <ChevronsUpDown size={14} className="opacity-70" />
                                            </div>
                                        </th>
                                        <th className="text-center">{t('common:action')}</th>
                                    </tr>
                                    <tr className="bg-[#0b543f]">
                                        {[
                                            { key: 'srNo', noSearch: true },
                                            { key: 'unitName', placeholder: 'Unit Name' },
                                            { key: 'gstUom', placeholder: 'GST UOM' },
                                            { key: 'fullName', placeholder: 'Full Name' },
                                            { key: 'status', placeholder: 'Status' },
                                            { key: 'actions', noSearch: true }
                                        ].map((col, i) => (
                                            <th key={i} className="px-2 py-2 border-r border-white/10 whitespace-nowrap align-middle">
                                                {!col.noSearch && (
                                                    <input
                                                        type="text"
                                                        placeholder={`Search ${col.placeholder}...`}
                                                        value={columnFilters[col.key] || ""}
                                                        onChange={(e) => setColumnFilters(prev => ({ ...prev, [col.key]: e.target.value }))}
                                                        className="w-full min-w-[85px] px-2 py-1 text-[12px] bg-white/10 text-white placeholder-white/40 border border-white/20 rounded focus:outline-none focus:bg-white/20 focus:border-white/50 transition-all font-medium font-outfit"
                                                    />
                                                )}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="text-[14px] text-[#111827]">
                                    {loading ? (
                                        <tr>
                                            <td colSpan="6" className="px-6 py-20 text-center text-gray-400">
                                                <div className="flex flex-col items-center gap-3">
                                                    <div className="w-10 h-10 border-4 border-[#0A3622]/10 border-t-[#0A3622] rounded-full animate-spin"></div>
                                                    <span className="font-medium">{t('common:loading')}...</span>
                                                </div>
                                            </td>
                                        </tr>
                                    ) : filteredTableData.length > 0 ? filteredTableData.map((row, index) => (
                                        <tr key={row.id} className="group">
                                            <td className="text-gray-500 font-medium border-r border-[#F3F4F6]">{startIndex + index + 1}</td>
                                            <td className="font-bold text-[#111827] border-r border-[#F3F4F6]">{row.unit_name}</td>
                                            <td className="text-[#6B7280] max-w-[300px] truncate border-r border-[#F3F4F6] font-bold text-[#111827]">{t(`modules:${row.gst_uom?.toLowerCase()}`, row.gst_uom)}</td>
                                            <td className="font-medium text-[#4B5563] border-r border-[#F3F4F6]">{row.full_name_of_measurement || '-'}</td>
                                            <td className="border-r border-[#F3F4F6]">
                                                <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[13px] font-bold ${row.status === 'ACTIVE' ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FEF2F2] text-[#DC2626]'}`}>
                                                    <span className={`w-1.5 h-1.5 rounded-full ${row.status === 'ACTIVE' ? 'bg-[#059669]' : 'bg-[#DC2626]'}`}></span>
                                                    {row.status === 'ACTIVE' ? t('common:active') : t('common:inactive')}
                                                </div>
                                            </td>
                                            <td className={`text-center relative ${activeDropdown === row.id ? 'z-[100]' : ''}`} ref={activeDropdown === row.id ? dropdownRef : null}>
                                                <button
                                                    onClick={(e) => toggleDropdown(row.id, e)}
                                                    data-dropdown-btn="true"
                                                    className={`p-2 rounded-lg transition-all ${activeDropdown === row.id ? 'bg-gray-100 text-[#111827]' : 'text-gray-400 hover:bg-gray-100 hover:text-[#111827]'}`}
                                                >
                                                    <MoreVertical size={20} />
                                                </button>

                                                {activeDropdown === row.id && (
                                                    <div
                                                        className={`absolute right-[80%] w-max min-w-[200px] bg-white border border-gray-100 rounded-[14px] shadow-[0_10px_40px_rgba(0,0,0,0.12)] z-[110] py-2 animate-in fade-in zoom-in-95 duration-200 text-left ${index >= tableData.length - 2 && tableData.length > 2
                                                            ? 'bottom-0 mb-2'
                                                            : 'top-0 mt-2'
                                                            }`}
                                                    >
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setActiveDropdown(null);
                                                                navigate(`view/${row.id}`);
                                                            }}
                                                            className="w-full px-5 py-3 flex items-center gap-3 text-[14px] text-gray-700 hover:bg-[#F9FAFB] hover:text-[#0A3622] transition-colors whitespace-nowrap font-bold"
                                                        >
                                                            <Eye size={18} className="text-gray-400" />
                                                            {t('modules:view_and_edit_unit')}
                                                        </button>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    )) : (
                                        <tr>
                                            <td colSpan="6" className="px-6 py-20 text-center">
                                                <div className="flex flex-col items-center gap-2">
                                                    <div className="p-4 bg-gray-50 rounded-full">
                                                        <Database size={32} className="text-gray-300" />
                                                    </div>
                                                    <p className="text-[#6B7280] font-medium">{t('no_units_found')}</p>
                                                </div>
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </ScrollableTable>

                        <div className="flex flex-row items-center justify-between px-4 sm:px-6 py-4 border-t border-[#F3F4F6] bg-white gap-4 w-full">
                            <div className="flex items-center gap-2 text-[13px] text-[#6B7280] font-medium">
                                <span className="hidden sm:inline">{t('common:show')}</span>
                                <CustomSelect 
                                    value={itemsPerPage}
                                    onChange={(val) => {
                                        setItemsPerPage(val);
                                        setCurrentPage(1);
                                    }}
                                    options={[5, 10, 20, 50]}
                                    menuPlacement="top"
                                />
                                <span className="hidden sm:inline">{t('common:per_page')}</span>
                            </div>

                            <div className="flex items-center gap-3">
                                <span className="text-[#6B7280] text-[13px] font-medium whitespace-nowrap">
                                    {totalItems > 0 ? `${startIndex + 1}-${endIndex} of ${totalItems}` : `0-0 of 0`}
                                </span>
                                <div className="flex items-center gap-1">
                                    <button
                                        onClick={() => handlePageChange(1)}
                                        disabled={currentPage === 1}
                                        title="First Page"
                                        className="w-8 h-8 flex items-center justify-center text-[#6B7280] hover:bg-gray-50 hover:text-[#111827] disabled:opacity-30 disabled:cursor-not-allowed transition-all rounded-lg"
                                    >
                                        <ChevronsLeft size={16} />
                                    </button>
                                    <button
                                        onClick={() => handlePageChange(currentPage - 1)}
                                        disabled={currentPage === 1}
                                        title="Previous Page"
                                        className="w-8 h-8 flex items-center justify-center text-[#6B7280] hover:bg-gray-50 hover:text-[#111827] disabled:opacity-30 disabled:cursor-not-allowed transition-all rounded-lg"
                                    >
                                        <ArrowLeft size={16} />
                                    </button>
                                    <div className="hidden md:flex items-center gap-1.5 px-1">
                                        {getVisiblePages().map((page, index) => (
                                            <button
                                                key={index}
                                                onClick={() => handlePageChange(page)}
                                                className={`min-w-[32px] h-[32px] rounded-[8px] flex items-center justify-center transition-all text-[13px] font-bold ${
                                                    currentPage === page
                                                        ? 'bg-[#F9FAFB] text-[#111827] shadow-sm border border-gray-100'
                                                        : 'text-[#6B7280] hover:bg-gray-50 hover:text-[#111827]'
                                                }`}
                                            >
                                                {page}
                                            </button>
                                        ))}
                                    </div>
                                    <button
                                        onClick={() => handlePageChange(currentPage + 1)}
                                        disabled={currentPage === totalPages || totalPages === 0}
                                        title="Next Page"
                                        className="w-8 h-8 flex items-center justify-center text-[#6B7280] hover:bg-gray-50 hover:text-[#111827] disabled:opacity-30 disabled:cursor-not-allowed transition-all rounded-lg"
                                    >
                                        <ArrowRight size={16} />
                                    </button>
                                    <button
                                        onClick={() => handlePageChange(totalPages)}
                                        disabled={currentPage === totalPages || totalPages === 0}
                                        title="Last Page"
                                        className="w-8 h-8 flex items-center justify-center text-[#6B7280] hover:bg-gray-50 hover:text-[#111827] disabled:opacity-30 disabled:cursor-not-allowed transition-all rounded-lg"
                                    >
                                        <ChevronsRight size={16} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {isFilterOpen && (
                        <div
                            className="fixed inset-0 z-[60] bg-slate-900/20 backdrop-blur-[2px] transition-all duration-300 ease-in-out"
                            onClick={() => setIsFilterOpen(false)}
                        />
                    )}

                    <div className={`fixed top-0 right-0 h-full w-screen sm:w-[440px] bg-white shadow-2xl z-[70] transform transition-all duration-300 ease-in-out flex flex-col ${isFilterOpen ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0 pointer-events-none'}`}>
                        <div className="flex items-center justify-between px-6 py-5 border-b border-[#04200f] bg-emerald-900">
                            <h2 className="text-[20px] font-bold text-white tracking-tight">{t('apply_filters')}</h2>
                            <button onClick={() => setIsFilterOpen(false)} className="text-emerald-100 hover:text-white transition-colors p-1">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="flex-1 px-5 sm:px-8 py-6 sm:py-8 overflow-y-auto space-y-6 sm:space-y-7 pb-32">
                            <FilterDropdown
                                label={t('select_gst_uom')}
                                name="gstUom"
                                value={filterInputs.gstUom}
                                onChange={(e) => setFilterInputs({ ...filterInputs, gstUom: e.target.value })}
                                options={[
                                    { label: t('common:all'), value: "" },
                                    ...gstUomOptions.map(u => ({ label: t(`modules:${u.toLowerCase()}`, u), value: u }))
                                ]}
                            />

                            <FilterDropdown
                                label={t('common:status')}
                                name="status"
                                value={filterInputs.status}
                                onChange={(e) => setFilterInputs({ ...filterInputs, status: e.target.value })}
                                options={[
                                    { label: t('common:all'), value: "" },
                                    { label: t('common:active'), value: "ACTIVE" },
                                    { label: t('common:inactive'), value: "INACTIVE" }
                                ]}
                            />

                            <div className="space-y-2.5">
                                <label className="text-[14px] font-medium text-[#4B5563]">{t('unit_name')}</label>
                                <input
                                    type="text"
                                    value={filterInputs.unitName}
                                    onChange={(e) => setFilterInputs({ ...filterInputs, unitName: e.target.value })}
                                    placeholder={t('modules:enterUnitName')}
                                    className="w-full h-[46px] border border-[#E5E7EB] rounded-[10px] px-4 text-[14px] text-[#111827] outline-none focus:border-[#014A36] bg-white font-medium"
                                />
                            </div>
                        </div>

                        <div className="px-8 py-6 border-t border-[#E5E7EB] flex items-center gap-4 bg-white">
                            <button
                                onClick={handleClearFilter}
                                className="flex-1 h-[46px] bg-white border border-[#E5E7EB] text-[#374151] text-[15px] font-semibold rounded-[10px] hover:bg-gray-50 transition-colors shadow-sm"
                            >
                                {t('modules:clear')}
                            </button>
                            <button
                                onClick={handleApplyFilter}
                                className="flex-1 h-[46px] bg-[#073318] text-white rounded-[10px] text-[15px] font-bold hover:bg-[#04200f] transition-colors shadow-sm"
                            >
                                {t('common:apply_filter') || 'Apply Filter'}
                            </button>
                        </div>
                    </div>
                </>
            ) : (
                <UnitForm
                    mode={currentView.type}
                    initialData={currentView.data}
                    onBack={() => navigate('/seller/masters/unit-master')}
                    onEdit={(data) => navigate(`/seller/masters/unit-master/edit/${data.id}`)}
                    onSuccess={() => {
                        const message = currentView.type === 'add' ? 'Unit added successfully' : 'Unit edited successfully';
                        navigate('/seller/masters/unit-master');
                        showToast(message);
                        fetchUnits();
                    }}
                />
            )}
            {showSuccessToast.show && (
                <SuccessToast 
                    message={showSuccessToast.message} 
                    type={showSuccessToast.type}
                    onClose={() => setShowSuccessToast({ ...showSuccessToast, show: false })} 
                />
            )}
            {isImportModalOpen && (
                <ImportModal
                    isOpen={isImportModalOpen}
                    onClose={() => setIsImportModalOpen(false)}
                    onImport={handleImportExcel}
                    onDownloadSample={() => unitService.downloadUnitSampleExcel()}
                    sampleFileName="Unit_Master_Sample.xlsx"
                    sampleHeaders={['Unit Name', 'GST UOM', 'Full Name Of Measurement', 'Status']}
                />
            )}
        </div>
    );
};

export default UnitMaster;

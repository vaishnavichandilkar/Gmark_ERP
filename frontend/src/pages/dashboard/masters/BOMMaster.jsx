import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Search,
    Plus,
    RefreshCw,
    MoreVertical,
    Eye,
    Edit3,
    Trash2,
    X,
    Layers,
    Package,
    ChevronsUpDown,
    Upload,
    FileText,
    FileSpreadsheet,
    CheckCircle2
} from 'lucide-react';
import toast from 'react-hot-toast';
import bomService from '../../../services/bomService';
import AddBOM from './components/AddBOM';
import ScrollableTable from '../../../components/common/ScrollableTable';

const BOMMaster = () => {
    const { t } = useTranslation(['modules', 'common']);
    const navigate = useNavigate();
    const location = useLocation();
    const params = useParams();
    const dropdownRef = useRef(null);
    const exportRef = useRef(null);

    const [boms, setBoms] = useState([]);
    const [loading, setLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalItems, setTotalItems] = useState(0);
    const [pageSize, setPageSize] = useState(15);
    const [activeDropdown, setActiveDropdown] = useState(null);
    const [isExportOpen, setIsExportOpen] = useState(false);
    const [isSearchExpanded, setIsSearchExpanded] = useState(false);

    // Per-column search filters — mirrors Product Master
    const [columnFilters, setColumnFilters] = useState({
        bomNumber: '',
        date: '',
        productName: '',
        outputQty: '',
        components: '',
        totalCost: '',
        status: '',
    });

    // Current view state: 'list' | 'add' | 'edit' | 'view'
    const [currentView, setCurrentView] = useState({ type: 'list', id: null });

    // Sync view with URL pathname
    useEffect(() => {
        if (location.pathname.endsWith('/add')) {
            setCurrentView({ type: 'add', id: null });
        } else if (location.pathname.includes('/edit/')) {
            setCurrentView({ type: 'edit', id: params.id });
        } else if (location.pathname.includes('/view/')) {
            setCurrentView({ type: 'view', id: params.id });
        } else {
            setCurrentView({ type: 'list', id: null });
        }
    }, [location.pathname, params.id]);

    // Fetch BOM list
    const fetchBOMs = async () => {
        setLoading(true);
        try {
            const res = await bomService.getBOMs({
                page: currentPage,
                limit: pageSize,
                search: searchQuery.trim() || undefined
            });

            const data = res?.data || (Array.isArray(res) ? res : []);
            setBoms(data);
            setTotalItems(res?.total || data.length);
            setTotalPages(res?.totalPages || Math.ceil((res?.total || data.length) / pageSize) || 1);
        } catch (err) {
            console.error('Failed to load BOM list:', err);
            toast.error('Failed to load BOM list');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (currentView.type === 'list') fetchBOMs();
    }, [currentPage, pageSize, currentView.type]);

    // Debounced search
    useEffect(() => {
        const timer = setTimeout(() => {
            if (currentView.type === 'list') {
                setCurrentPage(1);
                fetchBOMs();
            }
        }, 350);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    // Client-side column filtering — same pattern as Product Master
    const filteredBoms = useMemo(() => {
        let data = [...boms];
        Object.keys(columnFilters).forEach(key => {
            const val = columnFilters[key].toLowerCase().trim();
            if (!val) return;
            data = data.filter(bom => {
                if (key === 'bomNumber') return (bom.bomNumber || '').toLowerCase().includes(val);
                if (key === 'date') {
                    const d = bom.bomDate ? new Date(bom.bomDate).toLocaleDateString('en-GB') : '';
                    return d.toLowerCase().includes(val);
                }
                if (key === 'productName') return (bom.product?.product_name || '').toLowerCase().includes(val);
                if (key === 'outputQty') return String(bom.quantity || '').includes(val);
                if (key === 'components') {
                    const compNames = (bom.items || [])
                        .map(i => i.productName || i.product?.product_name || '')
                        .filter(Boolean)
                        .join(', ')
                        .toLowerCase();
                    return compNames.includes(val);
                }
                if (key === 'totalCost') return String(bom.totalAmount || '').includes(val);
                if (key === 'status') return (bom.status || 'ACTIVE').toLowerCase().includes(val);
                return true;
            });
        });
        return data;
    }, [boms, columnFilters]);

    // Toggle BOM status (Active / Inactive)
    const handleToggleStatus = async (id, currentStatus) => {
        const newStatus = (currentStatus || 'ACTIVE').toUpperCase() === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
        try {
            await bomService.updateBOM(id, { status: newStatus });
            toast.success(`Status updated to ${newStatus === 'ACTIVE' ? 'Active' : 'Inactive'}`);
            fetchBOMs();
        } catch (err) {
            console.error('Failed to update status:', err);
            toast.error('Failed to update BOM status');
        }
    };

    // Delete BOM
    const handleDelete = async (id, bomNumber) => {
        if (!window.confirm(`Are you sure you want to delete BOM ${bomNumber}? This action cannot be undone.`)) return;
        try {
            await bomService.deleteBOM(id);
            toast.success(`BOM ${bomNumber} deleted successfully`);
            fetchBOMs();
        } catch (err) {
            console.error('Failed to delete BOM:', err);
            toast.error('Failed to delete BOM');
        }
    };

    const handleRefresh = () => {
        fetchBOMs();
        toast.success('Data refreshed successfully');
    };

    // Close dropdowns on outside click
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setActiveDropdown(null);
            }
            if (exportRef.current && !exportRef.current.contains(e.target)) {
                setIsExportOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const formatCurrency = (val) => {
        const num = Number(val) || 0;
        return num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    const toggleDropdown = (id, e) => {
        e.stopPropagation();
        setActiveDropdown(activeDropdown === id ? null : id);
    };

    // Pagination
    const startIndex = (currentPage - 1) * pageSize;
    const endIndex = Math.min(startIndex + pageSize, totalItems);

    const getVisiblePages = () => {
        const maxVisible = 4;
        let startPage = Math.max(1, currentPage - 1);
        let endPage = startPage + maxVisible - 1;
        if (endPage > totalPages) { endPage = totalPages; startPage = Math.max(1, endPage - maxVisible + 1); }
        const pages = [];
        for (let i = startPage; i <= endPage; i++) pages.push(i);
        return pages;
    };

    // If view is Add / Edit / View, render the AddBOM form component
    if (currentView.type === 'add' || currentView.type === 'edit' || currentView.type === 'view') {
        return (
            <AddBOM
                bomId={currentView.id}
                viewOnly={currentView.type === 'view'}
                onBack={() => {
                    navigate('/seller/masters/bom-master');
                    setCurrentView({ type: 'list', id: null });
                }}
                onSuccess={() => {
                    navigate('/seller/masters/bom-master');
                    setCurrentView({ type: 'list', id: null });
                    fetchBOMs();
                }}
            />
        );
    }

    // ─── TABLE VIEW ──────────────────────────────────────────────────────────
    return (
        <div className="flex flex-col relative w-full h-full">

            {/* ── Page Header ─────────────────────────────────────────────── */}
            <div className="flex flex-col gap-1 mb-4 md:mb-8">
                {/* Desktop */}
                <div className="hidden md:flex flex-row items-center justify-between gap-4">
                    <h2 className="text-[20px] md:text-[24px] font-bold text-[#111827] tracking-tight">
                        BOM Master
                    </h2>
                    <button
                        onClick={() => {
                            navigate('/seller/masters/bom-master/add');
                            setCurrentView({ type: 'add', id: null });
                        }}
                        className="flex flex-row items-center justify-center gap-2 bg-[#073318] hover:bg-[#04200f] text-white px-6 h-[44px] rounded-[10px] text-[15px] font-bold transition-all shadow-sm active:scale-[0.98] shrink-0 whitespace-nowrap"
                    >
                        <Plus size={18} />
                        Add BOM
                    </button>
                </div>

                {/* Mobile */}
                <div className="md:hidden flex flex-col gap-3">
                    <button
                        onClick={() => {
                            navigate('/seller/masters/bom-master/add');
                            setCurrentView({ type: 'add', id: null });
                        }}
                        className="flex flex-row items-center justify-center gap-2 h-[42px] px-6 bg-[#073318] text-white rounded-[10px] text-[14px] font-bold active:scale-[0.98] transition-all shadow-md w-full max-w-[358px] self-center whitespace-nowrap"
                    >
                        <Plus size={18} strokeWidth={3} />
                        <span>Add BOM</span>
                    </button>
                </div>
            </div>

            {/* ── Table Container Card ─────────────────────────────────────── */}
            <div
                className={`master-table-container bg-white shadow-[0_4px_20px_rgba(0,0,0,0.03)] border border-[#E5E7EB] mb-8 rounded-[20px] overflow-hidden ${activeDropdown ? '!overflow-visible' : ''}`}
            >
                {/* Desktop Action Bar */}
                <div className="hidden md:flex items-center justify-between p-6 border-b border-[#F3F4F6] bg-white gap-4 rounded-t-[20px]">
                    {/* Left: Search + Refresh */}
                    <div className="flex items-center gap-3 flex-1">
                        <div className="relative flex-1 max-w-[320px]">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 font-bold" size={18} />
                            <input
                                type="text"
                                placeholder="Search by anything..."
                                value={searchQuery}
                                onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                                className="w-full h-[42px] bg-white border border-[#E5E7EB] rounded-[10px] pl-10 pr-10 text-[14px] text-[#111827] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm"
                            />
                            {searchQuery && (
                                <button onClick={() => { setSearchQuery(''); setCurrentPage(1); }} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                                    <X size={16} />
                                </button>
                            )}
                        </div>
                        <button
                            className="flex-shrink-0 flex items-center justify-center w-[42px] h-[42px] border border-[#E5E7EB] text-[#4B5563] rounded-[10px] hover:bg-gray-50 transition-colors bg-white shadow-sm"
                            title="Refresh Data"
                            onClick={handleRefresh}
                        >
                            <RefreshCw size={18} className={loading ? 'animate-spin text-[#073318]' : 'text-gray-400'} />
                        </button>
                    </div>

                    {/* Right: Export */}
                    <div className="flex items-center gap-3" ref={exportRef}>
                        <div className="relative">
                            <button
                                onClick={() => setIsExportOpen(!isExportOpen)}
                                className={`flex items-center gap-2 px-4 h-[42px] border rounded-[10px] text-[14px] font-bold transition-all ${isExportOpen ? 'border-[#073318] text-[#073318]' : 'border-[#E5E7EB] text-[#4B5563] hover:bg-gray-50'}`}
                            >
                                <Upload size={18} />
                                Export
                            </button>
                            {isExportOpen && (
                                <div className="absolute top-full right-0 mt-2 w-[160px] bg-white border border-gray-100 rounded-[12px] shadow-xl z-50 py-2 animate-in fade-in slide-in-from-top-2 duration-200">
                                    <button className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-gray-50 text-[14px] font-bold text-gray-700">
                                        <FileText size={18} className="text-red-500" /> PDF
                                    </button>
                                    <button className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-gray-50 text-[14px] font-bold text-gray-700">
                                        <FileSpreadsheet size={18} className="text-green-600" /> Excel
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Mobile Action Bar */}
                <div className="md:hidden py-3 px-4 border-b border-[#F3F4F6] rounded-t-[20px]">
                    <div className="flex items-center gap-2 h-[40px]">
                        <div className={`relative h-full transition-all duration-300 flex items-center ${isSearchExpanded ? 'flex-1' : 'w-[42px]'}`}>
                            {!isSearchExpanded ? (
                                <button onClick={() => setIsSearchExpanded(true)} className="w-full h-full flex items-center justify-center text-gray-500">
                                    <Search size={22} />
                                </button>
                            ) : (
                                <div className="relative w-full h-full flex items-center animate-in slide-in-from-right-4 duration-300">
                                    <Search className="absolute left-3 text-gray-400" size={18} />
                                    <input
                                        type="text"
                                        autoFocus
                                        placeholder="Search..."
                                        value={searchQuery}
                                        onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                                        className="w-full h-full bg-white border border-[#E5E7EB] rounded-[10px] pl-10 pr-10 text-[14px] outline-none shadow-sm placeholder:text-gray-400 font-medium"
                                    />
                                    {searchQuery && (
                                        <button onClick={() => { setSearchQuery(''); setCurrentPage(1); }} className="absolute right-3 text-gray-400">
                                            <X size={16} />
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>

                        {!isSearchExpanded ? (
                            <div className="flex items-center gap-1 ml-auto animate-in fade-in duration-300">
                                <button onClick={handleRefresh} className="w-10 h-10 flex items-center justify-center text-gray-500">
                                    <RefreshCw size={20} />
                                </button>
                                <div className="relative">
                                    <button onClick={() => setIsExportOpen(!isExportOpen)} className={`w-10 h-10 flex items-center justify-center transition-colors ${isExportOpen ? 'text-[#073318]' : 'text-gray-500'}`}>
                                        <Upload size={20} />
                                    </button>
                                    {isExportOpen && (
                                        <div className="absolute top-full right-0 mt-2 w-[140px] bg-white border border-gray-100 rounded-[12px] shadow-[0_10px_30px_rgba(0,0,0,0.1)] z-[100] py-1 animate-in fade-in slide-in-from-top-2 duration-200 overflow-hidden">
                                            <button className="w-full px-4 py-2.5 flex items-center gap-3 text-[13px] text-gray-700 hover:bg-gray-50">
                                                <FileText size={18} className="text-red-500" /> PDF
                                            </button>
                                            <button className="w-full px-4 py-2.5 flex items-center gap-3 text-[13px] text-gray-700 hover:bg-gray-50 border-t border-gray-50">
                                                <FileSpreadsheet size={18} className="text-green-600" /> Excel
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <button
                                onClick={() => { setIsSearchExpanded(false); setSearchQuery(''); setCurrentPage(1); }}
                                className="text-[14px] font-bold text-[#073318] px-2 animate-in fade-in duration-300"
                            >
                                Cancel
                            </button>
                        )}
                    </div>
                </div>

                {/* ── Table ────────────────────────────────────────────────── */}
                <ScrollableTable className="master-table-wrapper">
                    <table className="master-table min-w-[900px]">
                        <thead>
                            {/* Row 1: Column labels with sort icons */}
                            <tr>
                                <th className="border-r border-white/10">
                                    <div className="flex items-center gap-2">BOM No. <ChevronsUpDown size={14} className="opacity-70" /></div>
                                </th>
                                <th className="border-r border-white/10">
                                    <div className="flex items-center gap-2">Date <ChevronsUpDown size={14} className="opacity-70" /></div>
                                </th>
                                <th className="border-r border-white/10">
                                    <div className="flex items-center gap-2">Finished Product <ChevronsUpDown size={14} className="opacity-70" /></div>
                                </th>
                                <th className="border-r border-white/10">
                                    <div className="flex items-center gap-2">Output Qty <ChevronsUpDown size={14} className="opacity-70" /></div>
                                </th>
                                <th className="border-r border-white/10">
                                    <div className="flex items-center gap-2">Components <ChevronsUpDown size={14} className="opacity-70" /></div>
                                </th>
                                <th className="border-r border-white/10">
                                    <div className="flex items-center gap-2">Total Cost <ChevronsUpDown size={14} className="opacity-70" /></div>
                                </th>
                                <th className="border-r border-white/10">
                                    <div className="flex items-center gap-2">Status <ChevronsUpDown size={14} className="opacity-70" /></div>
                                </th>
                                <th className="text-center">Action</th>
                            </tr>

                            {/* Row 2: Per-column search inputs (dark sub-row, same as Product Master) */}
                            <tr className="bg-[#0b543f]">
                                {[
                                    { key: 'bomNumber',   placeholder: 'BOM No.' },
                                    { key: 'date',        placeholder: 'Date' },
                                    { key: 'productName', placeholder: 'Product' },
                                    { key: 'outputQty',   placeholder: 'Qty' },
                                    { key: 'components',  placeholder: 'Components' },
                                    { key: 'totalCost',   placeholder: 'Cost' },
                                    { key: 'status',      placeholder: 'Status' },
                                    { key: 'actions', noSearch: true }
                                ].map((col, i) => (
                                    <th key={i} className="px-2 py-2 border-r border-white/10 whitespace-nowrap align-middle">
                                        {!col.noSearch && (
                                            <input
                                                type="text"
                                                placeholder={`Search ${col.placeholder}...`}
                                                value={columnFilters[col.key] || ''}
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
                                    <td colSpan="8" className="px-6 py-20 text-center">
                                        <div className="flex flex-col items-center gap-3">
                                            <div className="w-10 h-10 border-4 border-[#073318]/10 border-t-[#073318] rounded-full animate-spin"></div>
                                            <span className="text-gray-400 font-medium">Loading Bill of Materials...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : filteredBoms.length > 0 ? (
                                filteredBoms.map((bom, index) => {
                                    const dateStr = bom.bomDate
                                        ? new Date(bom.bomDate).toLocaleDateString('en-GB')
                                        : '-';

                                    return (
                                        <tr key={bom.id} className="group">
                                            {/* BOM No */}
                                            <td className="font-bold text-[#073318] border-r border-[#F3F4F6]">
                                                {bom.bomNumber}
                                            </td>

                                            {/* Date */}
                                            <td className="font-medium text-[#4B5563] border-r border-[#F3F4F6] whitespace-nowrap">
                                                {dateStr}
                                            </td>

                                            {/* Finished Product */}
                                            <td className="border-r border-[#F3F4F6]">
                                                <div className="font-bold text-[#111827]">
                                                    {bom.product?.product_name || 'N/A'}
                                                </div>
                                                {bom.product?.product_code && (
                                                    <div className="text-[12px] font-mono text-gray-400">
                                                        {bom.product.product_code}
                                                    </div>
                                                )}
                                            </td>

                                            {/* Output Qty */}
                                            <td className="font-bold text-[#111827] border-r border-[#F3F4F6]">
                                                {bom.quantity}{bom.product?.uom?.gst_uom ? ` (${bom.product.uom.gst_uom})` : ''}
                                            </td>

                                            {/* Components */}
                                            <td className="border-r border-[#F3F4F6] text-sm text-gray-700 font-medium">
                                                {(() => {
                                                    const itemNames = (bom.items || [])
                                                        .map(item => item.productName || item.product?.product_name || '')
                                                        .filter(Boolean);

                                                    if (itemNames.length === 0) {
                                                        return <span className="text-gray-400 italic text-sm">No components</span>;
                                                    }

                                                    const fullList = itemNames.join(', ');

                                                    if (itemNames.length <= 2) {
                                                        return (
                                                            <span title={fullList} className="block truncate max-w-[260px]">
                                                                {fullList}
                                                            </span>
                                                        );
                                                    }

                                                    const visibleNames = itemNames.slice(0, 2).join(', ');
                                                    const remaining = itemNames.length - 2;

                                                    return (
                                                        <span title={fullList} className="inline-flex items-center gap-1.5 flex-wrap">
                                                            <span>{visibleNames}</span>
                                                            <span className="text-[11px] font-semibold text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded cursor-help whitespace-nowrap">
                                                                +{remaining} more
                                                            </span>
                                                        </span>
                                                    );
                                                })()}
                                            </td>

                                            {/* Total Cost */}
                                            <td className="font-bold text-[#073318] border-r border-[#F3F4F6]">
                                                ₹{formatCurrency(bom.totalAmount)}
                                            </td>

                                            {/* Status — dot badge, same as Product Master */}
                                            <td className="border-r border-[#F3F4F6]">
                                                <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[13px] font-bold ${(bom.status || 'ACTIVE').toUpperCase() === 'ACTIVE' ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FEF2F2] text-[#DC2626]'}`}>
                                                    <span className={`w-1.5 h-1.5 rounded-full ${(bom.status || 'ACTIVE').toUpperCase() === 'ACTIVE' ? 'bg-[#059669]' : 'bg-[#DC2626]'}`}></span>
                                                    {(bom.status || 'ACTIVE').toUpperCase() === 'ACTIVE' ? 'Active' : 'Inactive'}
                                                </div>
                                            </td>

                                            {/* Action Column — Inline Eye, Edit, Delete icons matching image */}
                                            <td className="text-center align-middle whitespace-nowrap">
                                                <div className="flex items-center justify-center gap-2 text-gray-500">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            navigate(`/seller/masters/bom-master/view/${bom.id}`);
                                                            setCurrentView({ type: 'view', id: bom.id });
                                                        }}
                                                        className="p-1 hover:text-[#073318] hover:bg-emerald-50 rounded transition-colors"
                                                        title="View BOM"
                                                    >
                                                        <Eye size={18} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            navigate(`/seller/masters/bom-master/edit/${bom.id}`);
                                                            setCurrentView({ type: 'edit', id: bom.id });
                                                        }}
                                                        className="p-1 hover:text-[#073318] hover:bg-emerald-50 rounded transition-colors"
                                                        title="Edit BOM"
                                                    >
                                                        <Edit3 size={18} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDelete(bom.id, bom.bomNumber)}
                                                        className="p-1 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                                                        title="Delete BOM"
                                                    >
                                                        <Trash2 size={18} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan="8" className="px-6 py-20 text-center">
                                        <div className="flex flex-col items-center justify-center gap-2 max-w-[360px] mx-auto">
                                            <Package className="w-10 h-10 text-gray-300 stroke-[1.5]" />
                                            <p className="text-[15px] font-bold text-[#374151]">No Bill of Materials found</p>
                                            <p className="text-[13px] text-gray-400">
                                                Click the <strong>Add BOM</strong> button above to create your first product formula.
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </ScrollableTable>

                {/* ── Pagination ───────────────────────────────────────────── */}
                {totalPages > 1 && (
                    <div className="flex flex-col sm:flex-row items-center justify-between p-4 border-t border-[#E5E7EB] bg-gray-50 gap-3">
                        <div className="text-[13px] text-[#6B7280]">
                            Showing {startIndex + 1} to {endIndex} of {totalItems} BOMs
                        </div>
                        <div className="flex items-center gap-1">
                            <button disabled={currentPage === 1} onClick={() => setCurrentPage(1)} className="p-2 rounded-[8px] border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed">«</button>
                            <button disabled={currentPage === 1} onClick={() => setCurrentPage(p => Math.max(1, p - 1))} className="p-2 rounded-[8px] border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed">‹</button>
                            {getVisiblePages().map(pg => (
                                <button
                                    key={pg}
                                    onClick={() => setCurrentPage(pg)}
                                    className={`w-9 h-9 rounded-[8px] text-[13px] font-bold border transition-all ${pg === currentPage ? 'bg-[#073318] text-white border-[#073318]' : 'bg-white text-[#4B5563] border-[#E5E7EB] hover:bg-gray-50'}`}
                                >
                                    {pg}
                                </button>
                            ))}
                            <button disabled={currentPage >= totalPages} onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} className="p-2 rounded-[8px] border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed">›</button>
                            <button disabled={currentPage >= totalPages} onClick={() => setCurrentPage(totalPages)} className="p-2 rounded-[8px] border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed">»</button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default BOMMaster;

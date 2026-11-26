import React, { useState, useMemo, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  Plus,
  Search,
  Download,
  Filter,
  MoreVertical,
  X,
  FileText,
  FileSpreadsheet,
  Eye,
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  Trash2,
  FileEdit,
  Upload
} from "lucide-react";
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import * as XLSX from 'xlsx';

import grnService from "@/services/grnService";
import ScrollableTable from "@/components/common/ScrollableTable";
import FilterDropdown from "@/pages/dashboard/masters/components/FilterDropdown";
import CustomSelect from "@/components/common/CustomSelect";
import ImportModal from "@/pages/dashboard/masters/components/ImportModal";
import { formatDate } from "@/utils/dateUtils";

const DeleteConfirmModal = ({ isOpen, onCancel, onConfirm, isDeleting, t }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[999] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px] animate-in fade-in duration-300" onClick={onCancel} />
      <div className="relative bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200 font-outfit">
        <div className="p-8 text-center">
          <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-6">
            <Trash2 size={32} className="text-red-500" />
          </div>
          <h3 className="text-[20px] font-bold text-[#111827] mb-2 uppercase tracking-tight">
            {t('modules:delete_grn')}
          </h3>
          <p className="text-[#6B7280] text-[15px] font-medium mb-8">
            {t('modules:delete_grn_confirm')}
          </p>
          <div className="flex gap-4">
            <button
              onClick={onCancel}
              disabled={isDeleting}
              className="flex-1 h-[52px] rounded-[14px] border border-[#E5E7EB] text-[14px] font-bold text-[#4B5563] hover:bg-gray-50 transition-all uppercase tracking-widest"
            >
              {t('common:no_keep_it')}
            </button>
            <button
              onClick={onConfirm}
              disabled={isDeleting}
              className="flex-1 h-[52px] rounded-[14px] bg-red-600 hover:bg-red-700 text-white text-[14px] font-bold transition-all shadow-lg flex items-center justify-center gap-2 uppercase tracking-widest"
            >
              {isDeleting ? <RefreshCw size={18} className="animate-spin" /> : t('common:yes_delete')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const GRN = () => {
    const { t } = useTranslation(['modules', 'common']);
    const navigate = useNavigate();

    // States
    const [searchQuery, setSearchQuery] = useState("");
    const [columnFilters, setColumnFilters] = useState({
        supplierName: "",
        challanNo: "",
        challanDate: "",
        bookingDate: "",
        poNo: "",
        gstNo: "",
        creditDays: "",
        taxableAmount: "",
        taxAmount: "",
        grossAmount: "",
        status: ""
    });
    const [activeDropdown, setActiveDropdown] = useState(null);
    const [isExportOpen, setIsExportOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [grns, setGrns] = useState([]);
    const [totalItemsCount, setTotalItemsCount] = useState(0);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [grnToDelete, setGrnToDelete] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const exportRef = useRef(null);

    const sampleHeaders = [
        'GRN No*', 'GRN Date*', 'PO NO', 'Supplier Name*', 'Product Name*', 'Qty*', 'Rate*', 'Discount (₹)', 'Discount (%)'
    ];

    const handleDownloadSample = async () => {
        try {
            const res = await grnService.downloadSample();
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', 'grn_import_sample.xlsx');
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (err) {
            console.error("Failed to download sample file:", err);
            toast.error("Failed to download sample file");
        }
    };

    const handleImportExcel = async (formData) => {
        try {
            const res = await grnService.importGRNs(formData);
            fetchData();
            return res;
        } catch (err) {
            console.error("Import error:", err);
            throw err;
        }
    };

    // Filter State
    const defaultFilters = { status: "All" };
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [filterInputs, setFilterInputs] = useState(defaultFilters);
    const [appliedFilters, setAppliedFilters] = useState(defaultFilters);
    const isFilterApplied = appliedFilters.status !== "All";

    // Pagination State
    const [itemsPerPage, setItemsPerPage] = useState(15);
    const [currentPage, setCurrentPage] = useState(1);
    const [metaGrandTotals, setMetaGrandTotals] = useState(null);

    const statusTabs = ["All", "Generated", "Deleted"];

    const fetchData = async () => {
        setIsLoading(true);
        try {
            const params = {
                page: currentPage,
                limit: itemsPerPage,
                search: searchQuery
            };
            
            const activeStatus = appliedFilters.status;
            if (activeStatus !== "All") {
                params.status = activeStatus.toLowerCase();
            }

            const response = await grnService.getAllGRNs(params);
            const data = Array.isArray(response) ? response : (response.data || []);
            setGrns(data);
            setTotalItemsCount(response.meta?.total || data.length);
            if (response.meta) {
                setMetaGrandTotals({
                    grandTaxable: response.meta.grandTaxable || 0,
                    grandTax: response.meta.grandTax || 0,
                    grandTotal: response.meta.grandTotal || 0,
                });
            }
        } catch (error) {
            console.error("Error fetching GRNs:", error);
            toast.error(t('modules:failed_to_load_grns'));
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [currentPage, itemsPerPage, searchQuery, appliedFilters]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (exportRef.current && !exportRef.current.contains(event.target)) {
                setIsExportOpen(false);
            }
            if (activeDropdown !== null) {
                const btn = document.querySelector(`[data-dropdown-id="${activeDropdown}"]`);
                const menu = document.querySelector(`[data-menu-id="${activeDropdown}"]`);
                if (btn && !btn.contains(event.target) && menu && !menu.contains(event.target)) {
                    setActiveDropdown(null);
                }
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [activeDropdown]);

    const handleExportPDF = async () => {
        setIsExportOpen(false);
        try {
            const response = await grnService.exportGRNs('pdf', searchQuery);
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `grn_report_${Date.now()}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.parentNode.removeChild(link);
            toast.success(t('common:export_pdf_success'));
        } catch (e) {
            toast.error(t('common:export_failed'));
        }
    };

    const handleExportExcel = async () => {
        setIsExportOpen(false);
        try {
            const response = await grnService.exportGRNs('xlsx', searchQuery);
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `grn_report_${Date.now()}.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.parentNode.removeChild(link);
            toast.success(t('common:export_excel_success'));
        } catch (e) {
            toast.error(t('common:export_failed'));
        }
    };

    // Derived Data
    const mappedGRNs = useMemo(() => {
        let baseData = grns.map(item => {
            const itemStatus = (item.status || "").toUpperCase();
            let statusLabel = itemStatus === 'DELETED' ? 'Deleted' : 'Generated';
            if (item.isInvoiced && statusLabel !== 'Deleted') statusLabel = 'Invoiced';
            
            // Calculate taxable and tax from items if not directly on item (though we just added them)
            const taxableAmount = item.items?.reduce((sum, i) => sum + (parseFloat(i.beforeTaxAmount) || 0), 0) || 0;
            const taxAmount = item.items?.reduce((sum, i) => sum + (parseFloat(i.taxAmount) || 0), 0) || 0;
            const grossAmount = item.grandTotal || (taxableAmount + taxAmount);
            
            return {
                ...item,
                grnNo: item.grnNumber || item.grnNo || `GRN-${String(item.id).padStart(4, '0')}`,
                supplierName: item.supplierName || "-",
                challanNo: item.challanNumber || item.challanNo || "-",
                challanDate: formatDate(item.grnDate || item.supplierChallanDate || item.challanDate || item.documentDate),
                bookingDate: formatDate(item.bookingDate),
                poNo: item.poNumber || "-",
                costCentreName: item.costCentre?.costCentreName || "-",
                departmentName: item.department?.departmentName || "-",
                ownerName: item.owner?.name ? `${item.owner.name}${item.owner.employeeCode ? ` (${item.owner.employeeCode})` : ''}` : "-",
                gstNo: item.gstNumber || "-",
                creditDays: item.creditDays || 0,
                taxableAmount: taxableAmount.toFixed(2),
                taxAmount: taxAmount.toFixed(2),
                grossAmount: grossAmount.toFixed(2),
                status: statusLabel,
                bgClass: statusLabel === 'Deleted' ? 'bg-red-50 text-red-600 border border-red-100' : (statusLabel === 'Invoiced' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-blue-50 text-blue-600 border border-blue-100')
            };
        });

        // Apply column filters
        Object.keys(columnFilters).forEach(key => {
            const val = columnFilters[key].toLowerCase().trim();
            if (val) {
                baseData = baseData.filter(row => {
                    let fieldVal = "";
                    if (key === 'grnNo') fieldVal = row.grnNo || "";
                    else if (key === 'supplierName') fieldVal = row.supplierName || "";
                    else if (key === 'challanNo') fieldVal = row.challanNo || "";
                    else if (key === 'challanDate') fieldVal = row.challanDate || "";
                    else if (key === 'bookingDate') fieldVal = row.bookingDate || "";
                    else if (key === 'poNo') fieldVal = row.poNo || "";
                    else if (key === 'costCentre') fieldVal = row.costCentreName || "";
                    else if (key === 'department') fieldVal = row.departmentName || "";
                    else if (key === 'owner') fieldVal = row.ownerName || "";
                    else if (key === 'gstNo') fieldVal = row.gstNo || "";
                    else if (key === 'creditDays') fieldVal = (row.creditDays || 0).toString();
                    else if (key === 'taxableAmount') fieldVal = row.taxableAmount || "";
                    else if (key === 'taxAmount') fieldVal = row.taxAmount || "";
                    else if (key === 'grossAmount') fieldVal = row.grossAmount || "";
                    else if (key === 'status') fieldVal = row.status || "";

                    return fieldVal.toLowerCase().includes(val);
                });
            }
        });

        return baseData;
    }, [grns, columnFilters]);

    const totalPages = Math.ceil(totalItemsCount / itemsPerPage);

    const handleClearFilter = () => {
        setFilterInputs(defaultFilters);
        setAppliedFilters(defaultFilters);
        setIsFilterApplied(false);
        setIsFilterOpen(false);
        setCurrentPage(1);
    };

    const handleApplyFilter = () => {
        setAppliedFilters(filterInputs);
        setIsFilterApplied(true);
        setIsFilterOpen(false);
        setCurrentPage(1);
    };

    const handleDeleteClick = (id) => {
        setGrnToDelete(id);
        setIsDeleteModalOpen(true);
    };

    const confirmDelete = async () => {
        if (!grnToDelete) return;
        setIsDeleting(true);
        try {
            await grnService.deleteGRN(grnToDelete);
            toast.success(t('modules:grn_deleted'));
            fetchData();
        } catch (error) {
            toast.error(t('modules:failed_to_delete_grn'));
        } finally {
            setIsDeleting(false);
            setIsDeleteModalOpen(false);
            setGrnToDelete(null);
        }
    };

    return (
        <div className="flex flex-col w-full relative font-outfit">
            {/* Header */}
            <div className="flex flex-col md:flex-row gap-4 mb-6 justify-between items-center">
                <h1 className="text-[28px] font-bold text-[#111827] tracking-tight">{t('modules:grn_title')}</h1>
                <button
                    onClick={() => navigate('add')}
                    className="px-8 h-[44px] bg-[#073318] text-white rounded-[10px] text-[15px] font-bold hover:bg-[#04200f] transition-all flex items-center gap-2 active:scale-95"
                >
                    <Plus size={18} /> {t('modules:add_grn')}
                </button>
            </div>

            {/* Sub-tabs */}
            <div className="flex justify-center gap-16 border-b border-[#E5E7EB] w-full mb-8">
                {['GRN', 'Invoice'].map((tab) => (
                    <button
                        key={tab}
                        onClick={() => navigate(tab === 'GRN' ? '/seller/purchase/grn' : '/seller/purchase/invoice')}
                        className={`relative pb-4 text-[18px] font-bold transition-colors ${tab === 'GRN' ? 'text-[#073318]' : 'text-[#6B7280]'}`}
                    >
                        {tab === 'GRN' ? t('modules:grn_tab', 'GRN') : t('modules:invoice_purchase_tab', 'Invoice')}
                        {tab === 'GRN' && <motion.div layoutId="underline" className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#073318]" />}
                    </button>
                ))}
            </div>



            {/* Main Card */}
            <div className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-[0_4px_20px_rgba(0,0,0,0.03)] overflow-hidden mb-8">
                {/* Toolbar */}
                <div className="p-4 md:p-6 border-b border-[#F3F4F6] flex flex-col md:flex-row items-center justify-between gap-4 bg-white">
                    <div className="flex items-center gap-3 flex-1">
                        <div className="relative flex-1 max-w-[320px]">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                            <input
                                type="text"
                                placeholder={t('common:search_by_anything', 'Search by anything...')}
                                value={searchQuery}
                                onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                                className="w-full h-[42px] border border-[#E5E7EB] rounded-[10px] pl-10 pr-10 text-[14px] outline-none focus:border-[#073318]"
                            />
                            {searchQuery && <X size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 cursor-pointer" onClick={() => setSearchQuery("")} />}
                        </div>
                        <button 
                            onClick={() => isFilterApplied ? handleClearFilter() : setIsFilterOpen(true)} 
                            className={`flex items-center gap-2 px-4 h-[42px] border rounded-[10px] text-[14px] font-bold transition-all ${isFilterApplied ? 'bg-red-50 border-red-200 text-red-600' : 'bg-white border-[#E5E7EB] text-[#4B5563]'}`}
                        >
                            <Filter size={18} /> {isFilterApplied ? t('common:clear_filter') : t('common:filter')}
                        </button>
                        <button onClick={fetchData} className="w-[42px] h-[42px] border border-[#E5E7EB] rounded-[10px] flex items-center justify-center bg-white hover:bg-gray-50 transition-colors">
                            <RefreshCw size={18} className={`text-gray-400 ${isLoading ? 'animate-spin border-[#073318]' : ''}`} />
                        </button>
                    </div>

                    <div className="flex items-center gap-3">
                        <button 
                            onClick={() => setIsImportModalOpen(true)} 
                            className="flex items-center gap-2 px-6 h-[42px] border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#4B5563] bg-white hover:bg-gray-50 transition-all uppercase"
                        >
                            <Upload size={18} /> {t('common:import', 'Import')}
                        </button>
                        <div className="relative" ref={exportRef}>
                            <button 
                                onClick={() => setIsExportOpen(!isExportOpen)} 
                                className={`flex items-center gap-2 px-6 h-[42px] border rounded-[10px] text-[14px] font-bold transition-all ${isExportOpen ? 'border-[#073318] text-[#073318]' : 'border-[#E5E7EB] text-[#4B5563]'}`}
                            >
                                <Download size={18} /> {t('common:export')}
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

                {/* Table */}
                <ScrollableTable>
                    <table className="w-full min-w-[1500px] border-collapse text-left">
                        <thead>
                            <tr className="bg-emerald-900 text-white font-bold text-[15px]">
                                {[
                                    t('common:sr_no', 'SR NO'), t('modules:grn_no', 'GRN NO'), t('modules:supplier_challan_no', 'Challan No'), t('modules:supplier_name', 'Supplier Name'), t('modules:supplier_challan_date', 'Challan Date'),
                                    t('modules:booking_date', 'Booking Date'), t('modules:po_no', 'PO No'),
                                    'COST CENTRE', 'VERTICAL', 'OWNER',
                                    t('modules:gst_number_col', 'GST No'),
                                    t('modules:credit_days_col', 'Credit Days'), t('modules:taxable_amount_col', 'Taxable Amount'), t('modules:tax_amount_col', 'Tax Amount'),
                                    t('modules:total_amount_col', 'Total Amount'), t('common:status', 'Status'), t('common:action', 'Action')
                                ].map(h => (
                                    <th key={h} className="px-6 py-5 border-r border-white/10 whitespace-nowrap">{h}</th>
                                ))}
                            </tr>
                            <tr className="bg-[#0b543f]">
                                {[
                                    { key: 'srNo', noSearch: true },
                                    { key: 'grnNo', placeholder: 'GRN No' },
                                    { key: 'challanNo', placeholder: 'Challan No' },
                                    { key: 'supplierName', placeholder: 'Name' },
                                    { key: 'challanDate', placeholder: 'Challan Date' },
                                    { key: 'bookingDate', placeholder: 'Booking Date' },
                                    { key: 'poNo', placeholder: 'PO No' },
                                    { key: 'costCentre', placeholder: 'Cost Centre' },
                                    { key: 'department', placeholder: 'Vertical' },
                                    { key: 'owner', placeholder: 'Owner' },
                                    { key: 'gstNo', placeholder: 'GST No' },
                                    { key: 'creditDays', placeholder: 'Credit' },
                                    { key: 'taxableAmount', placeholder: 'Taxable' },
                                    { key: 'taxAmount', placeholder: 'Tax' },
                                    { key: 'grossAmount', placeholder: 'Gross' },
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
                        <tbody className={`text-[14px] text-[#111827] ${isLoading ? 'opacity-40' : 'opacity-100'}`}>
                            {(() => {
                                const pageTaxable = mappedGRNs.reduce((sum, r) => sum + (parseFloat(r.taxableAmount) || 0), 0);
                                const pageTax = mappedGRNs.reduce((sum, r) => sum + (parseFloat(r.taxAmount) || 0), 0);
                                const pageGross = mappedGRNs.reduce((sum, r) => sum + (parseFloat(r.grossAmount) || 0), 0);

                                const grandTaxable = metaGrandTotals ? metaGrandTotals.grandTaxable : grns.reduce((sum, r) => sum + (parseFloat(r.taxableAmount) || 0), 0);
                                const grandGross = metaGrandTotals ? metaGrandTotals.grandTotal : grns.reduce((sum, r) => sum + (parseFloat(r.grandTotal) || 0), 0);
                                const grandTax = metaGrandTotals ? metaGrandTotals.grandTax : (grandGross - grandTaxable);

                                return (
                                    <>
                                        {/* Page Total Row */}
                                        <tr className="border-b border-[#E2E8F0] bg-gray-50/90 font-bold text-[13px] text-[#334155]">
                                            <td colSpan="12" className="px-6 py-3.5 text-right font-extrabold text-[#111827]">Page Total</td>
                                            <td className="px-6 py-3.5 text-left font-bold text-[#111827]">₹{pageTaxable.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                            <td className="px-6 py-3.5 text-left font-bold text-[#111827]">₹{pageTax.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                            <td className="px-6 py-3.5 text-left font-extrabold text-[#073318]">₹{pageGross.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                            <td colSpan="2" className="px-6 py-3.5 text-center">-</td>
                                        </tr>
                                        {/* Grand Total Row */}
                                        <tr className="bg-[#E6F4EA] font-extrabold text-[#064E3B] border-b border-[#A7F3D0] text-[13px]">
                                            <td colSpan="12" className="px-6 py-3.5 text-right font-black text-emerald-950">Grand Total</td>
                                            <td className="px-6 py-3.5 text-left font-extrabold text-emerald-900">₹{grandTaxable.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                            <td className="px-6 py-3.5 text-left font-extrabold text-emerald-900">₹{grandTax.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                            <td className="px-6 py-3.5 text-left font-black text-emerald-950">₹{grandGross.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                            <td colSpan="2" className="px-6 py-3.5 text-center">-</td>
                                        </tr>
                                    </>
                                );
                            })()}
                            {mappedGRNs.length > 0 ? (
                                mappedGRNs.map((row, idx) => (
                                    <tr key={row.id} className="border-b border-[#F3F4F6] hover:bg-[#F9FAFB] transition-all">
                                        <td className="px-6 py-5 text-center font-bold text-gray-500">{(currentPage - 1) * itemsPerPage + idx + 1}</td>
                                        <td className="px-6 py-4 font-bold text-[#073318]">{row.grnNo}</td>
                                        <td className="px-6 py-4">{row.challanNo}</td>
                                        <td className="px-6 py-5 font-bold">{row.supplierName}</td>
                                        <td className="px-6 py-4">{row.challanDate}</td>
                                        <td className="px-6 py-4">{row.bookingDate}</td>
                                        <td className="px-6 py-4 font-medium">{row.poNo}</td>
                                        <td className="px-6 py-4 text-gray-700">{row.costCentreName}</td>
                                        <td className="px-6 py-4 text-gray-700">{row.departmentName}</td>
                                        <td className="px-6 py-4 text-gray-700">{row.ownerName}</td>
                                        <td className="px-6 py-4">{row.gstNo}</td>
                                        <td className="px-6 py-4">{row.creditDays}</td>
                                        <td className="px-6 py-4 font-bold">₹{row.taxableAmount}</td>
                                        <td className="px-6 py-4">₹{row.taxAmount}</td>
                                        <td className="px-6 py-5 font-bold text-[#073318]">₹{row.grossAmount}</td>
                                        <td className="px-6 py-5">
                                            <span className={`px-4 py-1.5 ${row.bgClass} rounded-full text-[12px] font-bold shadow-sm inline-flex min-w-[100px] justify-center`}>{t(`common:status_${row.status.toLowerCase()}`, row.status)}</span>
                                        </td>
                                        <td className="px-6 py-5 text-center relative">
                                            <button 
                                                data-dropdown-id={row.id}
                                                onClick={() => setActiveDropdown(activeDropdown === row.id ? null : row.id)}
                                                className={`p-2 rounded-lg transition-colors ${activeDropdown === row.id ? 'bg-[#073318] text-white' : 'text-gray-400 hover:bg-gray-100'}`}
                                            >
                                                <MoreVertical size={20} />
                                            </button>
                                            {activeDropdown === row.id && (
                                                <div data-menu-id={row.id} className={`absolute right-full mr-2 w-max min-w-[200px] bg-white border border-gray-100 rounded-[14px] shadow-2xl z-[110] py-2 animate-in zoom-in-95 duration-200 text-left font-bold ${idx >= mappedGRNs.length - 2 ? 'bottom-0' : 'top-0'}`}>
                                                    <button onClick={() => navigate(`view/${row.id}`)} className="w-full px-5 py-3.5 flex items-center gap-3 text-gray-700 hover:bg-[#F9FAFB] border-b border-gray-50">
                                                        <Eye size={18} /> {row.status === 'Generated' ? t('modules:view_edit_grn') : t('modules:view_grn_action')}
                                                    </button>
                                                    {row.status === 'Generated' && (
                                                        <>
                                                            <button onClick={() => handleDeleteClick(row.id)} className="w-full px-5 py-3.5 flex items-center gap-3 text-red-600 hover:bg-red-50">
                                                                <Trash2 size={18} /> {t('modules:delete_action')}
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr><td colSpan="14" className="px-6 py-24 text-center text-gray-400 font-bold uppercase tracking-widest">{t('common:no_results_found')}</td></tr>
                            )}
                        </tbody>
                    </table>
                </ScrollableTable>

                {/* Pagination */}
                <div className="px-8 py-5 border-t border-[#F3F4F6] bg-[#F9FAFB] flex items-center justify-between font-bold text-[#6B7280]">
                    <div className="flex items-center gap-2">
                        <span>{t('common:show')}</span>
                        <CustomSelect 
                            value={itemsPerPage} 
                            onChange={(val) => {
                                setItemsPerPage(val);
                                setCurrentPage(1);
                            }} 
                            options={[10, 20, 50]}
                            menuPlacement="top"
                        />
                    </div>
                    <div className="flex items-center gap-4">
                        <span className="text-[14px]">{t('common:page_of', { current: currentPage, total: totalPages || 1 })}</span>
                        <div className="flex gap-2">
                            <button disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)} className="w-[42px] h-[42px] border border-[#E5E7EB] rounded-[10px] bg-white flex items-center justify-center hover:bg-gray-50 disabled:opacity-30 transition-all"><ArrowLeft size={18} /></button>
                            <button disabled={currentPage === totalPages || totalPages === 0} onClick={() => setCurrentPage(p => p + 1)} className="w-[42px] h-[42px] border border-[#E5E7EB] rounded-[10px] bg-white flex items-center justify-center hover:bg-gray-50 disabled:opacity-30 transition-all"><ArrowRight size={18} /></button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Modals via Portal */}
            {createPortal(
                <>
                    <DeleteConfirmModal isOpen={isDeleteModalOpen} isDeleting={isDeleting} onCancel={() => setIsDeleteModalOpen(false)} onConfirm={confirmDelete} t={t} />
                    
                    <ImportModal
                        isOpen={isImportModalOpen}
                        onClose={() => setIsImportModalOpen(false)}
                        onImport={handleImportExcel}
                        onDownloadSample={handleDownloadSample}
                        sampleFileName="grn_import_sample.xlsx"
                        sampleHeaders={sampleHeaders}
                    />
                    
                    {/* Filter Sidebar */}
                    {isFilterOpen && <div className="fixed inset-0 z-[100] bg-slate-900/20 backdrop-blur-[2px]" onClick={() => setIsFilterOpen(false)} />}
                    <div className={`fixed top-0 right-0 h-full w-[400px] bg-white shadow-2xl z-[110] transform transition-all duration-300 ${isFilterOpen ? 'translate-x-0' : 'translate-x-full'}`}>
                        <div className="flex items-center justify-between px-6 py-5 border-b border-[#04200f] bg-emerald-900 text-white font-bold">
                            <h2>{t('modules:apply_filters_title')}</h2>
                            <button onClick={() => setIsFilterOpen(false)}><X size={20} /></button>
                        </div>
                        <div className="p-8 space-y-6">
                            <p className="text-gray-500 text-sm italic">{t('common:no_additional_filters')}</p>
                        </div>
                        <div className="absolute bottom-0 left-0 right-0 p-8 border-t flex gap-4 bg-white">
                            <button onClick={handleClearFilter} className="flex-1 h-[46px] border border-[#E5E7EB] rounded-[10px] font-bold">{t('common:clear')}</button>
                            <button onClick={handleApplyFilter} className="flex-1 h-[46px] bg-[#073318] text-white rounded-[10px] font-bold">{t('common:apply')}</button>
                        </div>
                    </div>
                </>,
                document.body
            )}
        </div>
    );
};

export default GRN;

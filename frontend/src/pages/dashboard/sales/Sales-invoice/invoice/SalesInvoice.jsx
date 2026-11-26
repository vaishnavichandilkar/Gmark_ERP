import React, { useState, useMemo, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
<<<<<<< Updated upstream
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
  Upload,
  FileEdit,
  Printer
=======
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
    ChevronsLeft,
    ChevronsRight,
    RefreshCw,
    Trash2,
    Upload,
    FileEdit,
    Printer
>>>>>>> Stashed changes
} from "lucide-react";
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';

import salesInvoiceService from "@/services/salesInvoiceService";
import { ROUTES } from "@/constants/routes";
import ScrollableTable from "@/components/common/ScrollableTable";
import ImportModal from "@/pages/dashboard/masters/components/ImportModal";
import CustomSelect from "@/components/common/CustomSelect";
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
                    <h3 className="text-[20px] font-bold text-[#111827] mb-2 uppercase tracking-tight">{t('modules:delete_si')}</h3>
                    <p className="text-[#6B7280] text-[15px] font-medium mb-8">{t('modules:delete_si_confirm')}</p>
                    <div className="flex gap-4">
                        <button onClick={onCancel} disabled={isDeleting} className="flex-1 h-[52px] rounded-[14px] border border-[#E5E7EB] text-[14px] font-bold text-[#4B5563] uppercase tracking-widest hover:bg-gray-50 transition-all">{t('common:no_keep_it')}</button>
                        <button onClick={onConfirm} disabled={isDeleting} className="flex-1 h-[52px] rounded-[14px] bg-red-600 text-white text-[14px] font-bold uppercase tracking-widest shadow-lg flex items-center justify-center gap-2 hover:bg-red-700 transition-all">
                            {isDeleting ? <RefreshCw size={18} className="animate-spin" /> : t('common:yes_delete')}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

const SalesInvoice = () => {
    const { t } = useTranslation(['modules', 'common']);
    const navigate = useNavigate();

    const [searchQuery, setSearchQuery] = useState("");
    const [columnFilters, setColumnFilters] = useState({
        customerName: "",
        customerType: "",
        invoiceNo: "",
        customerInvoiceDate: "",
        bookingDate: "",
        soNo: "",
        costCentre: "",
        department: "",
        salesperson: "",
        gstNo: "",
        taxableAmount: "",
        taxAmount: "",
        grandTotal: "",
        status: ""
    });
    const [activeDropdown, setActiveDropdown] = useState(null);
    const [isExportOpen, setIsExportOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [invoices, setInvoices] = useState([]);
    const [totalItemsCount, setTotalItemsCount] = useState(0);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [invToDelete, setInvToDelete] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [importSummary, setImportSummary] = useState(null);
    const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0 });
    const exportRef = useRef(null);

    const downloadBase64File = (base64Data, filename) => {
        const byteCharacters = atob(base64Data);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
            byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const link = document.createElement('a');
        link.href = window.URL.createObjectURL(blob);
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    // Filter State
    const defaultFilters = { status: "All" };
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [filterInputs, setFilterInputs] = useState(defaultFilters);
    const [appliedFilters, setAppliedFilters] = useState(defaultFilters);
    const isFilterApplied = appliedFilters.status !== "All";

    const [itemsPerPage, setItemsPerPage] = useState(15);
    const [currentPage, setCurrentPage] = useState(1);
    const [metaGrandTotals, setMetaGrandTotals] = useState(null);

    const fetchData = async () => {
        setIsLoading(true);
        try {
            const params = { page: currentPage, limit: itemsPerPage, search: searchQuery };
            if (appliedFilters.status !== "All") {
                params.status = appliedFilters.status.toLowerCase();
            }
            const response = await salesInvoiceService.getAllInvoices(params);
            const data = Array.isArray(response) ? response : (response.data || []);
            setInvoices(data);
            setTotalItemsCount(response.meta?.total || data.length);
            if (response.meta) {
                setMetaGrandTotals({
                    grandTaxable: response.meta.grandTaxable || 0,
                    grandTax: response.meta.grandTax || 0,
                    grandTotal: response.meta.grandTotal || 0,
                });
            }
        } catch (error) {
            console.error("Error fetching invoices:", error);
            toast.error(t('modules:failed_to_load_invoices'));
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => { fetchData(); }, [currentPage, itemsPerPage, searchQuery, appliedFilters]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (activeDropdown !== null) {
                const menu = document.querySelector(`[data-menu-id="${activeDropdown}"]`);
                const btn = document.querySelector(`[data-dropdown-id="${activeDropdown}"]`);
                if (btn && !btn.contains(event.target) && menu && !menu.contains(event.target)) {
                    setActiveDropdown(null);
                }
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        window.addEventListener('scroll', () => setActiveDropdown(null));
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('scroll', () => setActiveDropdown(null));
        };
    }, [activeDropdown]);

    const handleDropdownToggle = (e, id) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setDropdownPos({
            top: rect.bottom + window.scrollY,
            left: rect.left + window.scrollX
        });
        setActiveDropdown(activeDropdown === id ? null : id);
    };

    const handleExportPDF = async () => {
        setIsExportOpen(false);
        try {
            const response = await salesInvoiceService.exportInvoices('pdf', searchQuery);
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `sales_invoices_${Date.now()}.pdf`);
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
            const response = await salesInvoiceService.exportInvoices('xlsx', searchQuery);
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `sales_invoices_${Date.now()}.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.parentNode.removeChild(link);
            toast.success(t('common:export_excel_success'));
        } catch (e) {
            toast.error(t('common:export_failed'));
        }
    };

    const handleDownloadSample = async () => {
        try {
            const response = await salesInvoiceService.downloadSample();
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `sales_invoice_sample.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.parentNode.removeChild(link);
        } catch (e) {
            toast.error(t('common:failed_to_load'));
        }
    };

    const handleImportExcel = async (formData) => {
        try {
            const response = await salesInvoiceService.importInvoices(formData);
            const res = response?.data || response;
            fetchData();
            return res;
        } catch (error) {
            console.error("Import error:", error);
            throw error;
        }
    };

    const handleDeleteClick = (id) => {
        setInvToDelete(id);
        setIsDeleteModalOpen(true);
    };

    const confirmDelete = async () => {
        if (!invToDelete) return;
        setIsDeleting(true);
        try {
            await salesInvoiceService.deleteInvoice(invToDelete);
            toast.success(t('modules:invoice_deleted'));
            fetchData();
        } catch (error) {
            toast.error(t('modules:failed_to_delete_invoice'));
        } finally {
            setIsDeleting(false);
            setIsDeleteModalOpen(false);
            setInvToDelete(null);
        }
    };

    const handlePrint = async (invoice) => {
        try {
            setIsLoading(true);
            const fullInvoice = await salesInvoiceService.getInvoiceById(invoice.id);
            const invoiceToPrint = fullInvoice.data || fullInvoice;

            // Ensure items have both printDescription and description for preview compatibility
            if (invoiceToPrint.items) {
                invoiceToPrint.items = invoiceToPrint.items.map(it => ({
                    ...it,
                    printDescription: it.printDescription || it.description || it.print_description || it.productName || it.product_name || '',
                    description: it.description || it.printDescription || it.print_description || it.productName || it.product_name || ''
                }));
            }

            navigate(ROUTES.SALES_INVOICE_PRINT, {
                state: {
                    invoiceData: invoiceToPrint,
                    from: '/seller/sales/invoice'
                }
            });
        } catch (error) {
            console.error("Print error:", error);
            toast.error(t('modules:failed_to_load_print'));
        } finally {
            setIsLoading(false);
        }
    };

    const handleClearFilter = () => {
        setFilterInputs(defaultFilters);
        setAppliedFilters(defaultFilters);
        setIsFilterOpen(false);
        setCurrentPage(1);
    };

    const handleApplyFilter = () => {
        setAppliedFilters(filterInputs);
        setIsFilterOpen(false);
        setCurrentPage(1);
    };

    const mappedInvoices = useMemo(() => {
        let baseData = invoices.map(item => {
            const statusLabel = item.status?.toUpperCase() === 'DELETED' ? 'Deleted' : 'Generated';
            const grossAmount = parseFloat(item.grandTotal) || 0;
            const taxableAmount = item.taxableAmount !== undefined && item.taxableAmount !== null && parseFloat(item.taxableAmount) > 0
                ? parseFloat(item.taxableAmount)
                : (item.items?.reduce((sum, i) => sum + (parseFloat(i.beforeTaxAmount) || 0), 0) || 0);
            const taxAmount = ((item.cgstAmount || 0) + (item.sgstAmount || 0) + (item.igstAmount || 0)) || (grossAmount > taxableAmount ? (grossAmount - taxableAmount) : 0);

            return {
                ...item,
                customerName: item.customerName || "-",
                customerType: item.customerType || item.customer?.customerType || item.salesOrder?.customerType || 'Retail',
                invoiceNo: item.invoiceNumber || "-",
                customerInvNo: item.customerInvoiceNumber || "-",
                customerInvoiceDate: formatDate(item.customerInvoiceDate || item.invoiceDate),
                bookingDate: formatDate(item.bookingDate || item.createdAt),
                soNo: item.soNumber || "-",
                costCentreName: item.costCentre?.costCentreName || "-",
                departmentName: item.department?.departmentName || "-",
                salespersonName: item.salesperson?.name || "-",
                gstNo: item.gstNumber || "-",
                taxableAmount: taxableAmount.toFixed(2),
                taxAmount: taxAmount.toFixed(2),
                grandTotal: grossAmount.toFixed(2),
                status: statusLabel,
                bgClass: statusLabel === 'Generated' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-red-50 text-red-600 border border-red-100'
            };
        });

        // Apply column filters
        Object.keys(columnFilters).forEach(key => {
            const val = columnFilters[key].toLowerCase().trim();
            if (val) {
                baseData = baseData.filter(row => {
                    let fieldVal = "";
                    if (key === 'customerName') fieldVal = row.customerName || "";
                    else if (key === 'customerType') fieldVal = row.customerType || "";
                    else if (key === 'invoiceNo') fieldVal = row.customerInvNo || "";
                    else if (key === 'customerInvoiceDate') fieldVal = row.customerInvoiceDate || "";
                    else if (key === 'bookingDate') fieldVal = row.bookingDate || "";
                    else if (key === 'soNo') fieldVal = row.soNo || "";
                    else if (key === 'costCentre') fieldVal = row.costCentreName || "";
                    else if (key === 'department') fieldVal = row.departmentName || "";
                    else if (key === 'salesperson') fieldVal = row.salespersonName || "";
                    else if (key === 'gstNo') fieldVal = row.gstNo || "";
                    else if (key === 'taxableAmount') fieldVal = row.taxableAmount || "";
                    else if (key === 'taxAmount') fieldVal = row.taxAmount || "";
                    else if (key === 'grandTotal') fieldVal = row.grandTotal || "";
                    else if (key === 'status') fieldVal = row.status || "";

                    return fieldVal.toLowerCase().includes(val);
                });
            }
        });

        return baseData;
    }, [invoices, columnFilters]);

    const totalPages = Math.ceil(totalItemsCount / itemsPerPage);

    return (
        <div className="flex flex-col w-full relative font-outfit">
            {/* Header */}
            <div className="flex flex-col md:flex-row gap-4 mb-6 justify-between items-center">
                <h1 className="text-[28px] font-bold text-[#111827] tracking-tight">{t('modules:sales_invoice_title', 'Sales Invoice')}</h1>
                <button
                    onClick={() => {
                        sessionStorage.removeItem('add_si_draft');
                        navigate('add');
                    }}
                    className="px-8 h-[44px] bg-[#073318] text-white rounded-[10px] text-[15px] font-bold hover:bg-[#04200f] transition-all flex items-center gap-2 active:scale-95"
                >
                    <Plus size={18} /> {t('modules:add_invoice_btn')}
                </button>
            </div>

            {/* Sub-tabs */}
            <div className="flex justify-center gap-16 border-b border-[#E5E7EB] w-full mb-8">
                {['Challan', 'Invoice'].map((tab) => (
                    <button
                        key={tab}
                        onClick={() => navigate(tab === 'Challan' ? '/seller/sales/challan' : '/seller/sales/invoice')}
                        className={`relative pb-4 text-[18px] font-bold transition-colors ${tab === 'Invoice' ? 'text-[#073318]' : 'text-[#6B7280]'}`}
                    >
                        {tab === 'Challan' ? t('modules:challan_tab', 'Challan') : t('modules:invoice_tab', 'Invoice')}
                        {tab === 'Invoice' && <motion.div layoutId="underline" className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#073318]" />}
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
                                placeholder={t('common:search')}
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
                            <RefreshCw size={18} className={`text-gray-400 ${isLoading ? 'animate-spin' : ''}`} />
                        </button>
                    </div>

                    <div className="flex items-center gap-3">
                        <button onClick={() => setIsImportModalOpen(true)} className="flex items-center gap-2 px-6 h-[42px] border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#4B5563] bg-white hover:bg-gray-50 transition-all">
                            <Download size={18} className="text-gray-400" /> {t('common:import')}
                        </button>
                        <div className="relative" ref={exportRef}>
                            <button
                                onClick={() => setIsExportOpen(!isExportOpen)}
                                className={`flex items-center gap-2 px-6 h-[42px] border rounded-[10px] text-[14px] font-bold transition-all ${isExportOpen ? 'border-[#073318] text-[#073318]' : 'border-[#E5E7EB] text-[#4B5563]'}`}
                            >
                                <Upload size={18} /> {t('common:export')}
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
                    <table className="w-full min-w-[1200px] border-collapse text-left">
                        <thead>
                            <tr className="bg-emerald-900 text-white font-bold text-[15px]">
                                {[
                                    t('common:sr_no', 'SR NO'), t('modules:cust_inv_no'), t('modules:customerName'), t('modules:customer_type'), t('modules:customer_invoice_date'),
                                    t('modules:bookingDate'), t('modules:soNo'), t('modules:cost_centre', 'Cost Centre'), t('modules:vertical', 'Vertical'), t('modules:salesperson', 'Salesperson'), t('modules:gst_no'),
                                    t('modules:taxable_amount_col', 'Taxable Amount'), t('modules:tax_amount_col', 'Tax Amount'),
                                    t('modules:total_amount_col', 'Total Amount'), t('common:status'), t('common:action')
                                ].map(h => (
                                    <th key={h} className="px-6 py-5 border-r border-white/10 whitespace-nowrap">{h}</th>
                                ))}
                            </tr>
                            <tr className="bg-[#0b543f]">
                                {[
                                    { key: 'srNo', noSearch: true },
                                    { key: 'invoiceNo', placeholder: 'Inv No' },
                                    { key: 'customerName', placeholder: 'Name' },
                                    { key: 'customerType', placeholder: 'Type' },
                                    { key: 'customerInvoiceDate', placeholder: 'Inv Date' },
                                    { key: 'bookingDate', placeholder: 'Booking Date' },
                                    { key: 'soNo', placeholder: 'SO No' },
                                    { key: 'costCentre', placeholder: 'Cost Centre' },
                                    { key: 'department', placeholder: 'Vertical' },
                                    { key: 'salesperson', placeholder: 'Salesperson' },
                                    { key: 'gstNo', placeholder: 'GST No' },
                                    { key: 'taxableAmount', placeholder: 'Taxable' },
                                    { key: 'taxAmount', placeholder: 'Tax' },
                                    { key: 'grandTotal', placeholder: 'Total' },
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
                                const pageTaxable = mappedInvoices.reduce((sum, r) => sum + (parseFloat(r.taxableAmount) || 0), 0);
                                const pageTax = mappedInvoices.reduce((sum, r) => sum + (parseFloat(r.taxAmount) || 0), 0);
                                const pageGross = mappedInvoices.reduce((sum, r) => sum + (parseFloat(r.grandTotal) || 0), 0);

                                const grandTaxable = metaGrandTotals ? metaGrandTotals.grandTaxable : invoices.reduce((sum, r) => sum + (parseFloat(r.taxableAmount) || 0), 0);
                                const grandGross = metaGrandTotals ? metaGrandTotals.grandTotal : invoices.reduce((sum, r) => sum + (parseFloat(r.grandTotal) || 0), 0);
                                const grandTax = metaGrandTotals ? metaGrandTotals.grandTax : (grandGross - grandTaxable);

                                return (
                                    <>
                                        {/* Page Total Row */}
                                        <tr className="border-b border-[#E2E8F0] bg-gray-50/90 font-bold text-[13px] text-[#334155]">
                                            <td colSpan="11" className="px-6 py-3.5 text-right font-extrabold text-[#111827]">Page Total</td>
                                            <td className="px-6 py-3.5 text-right font-bold text-[#111827]">₹{pageTaxable.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                            <td className="px-6 py-3.5 text-right font-bold text-[#111827]">₹{pageTax.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                            <td className="px-6 py-3.5 text-right font-extrabold text-[#073318]">₹{pageGross.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                            <td colSpan="2" className="px-6 py-3.5 text-center">-</td>
                                        </tr>
                                        {/* Grand Total Row */}
                                        <tr className="bg-[#E6F4EA] font-extrabold text-[#064E3B] border-b border-[#A7F3D0] text-[13px]">
                                            <td colSpan="11" className="px-6 py-3.5 text-right font-black text-emerald-950">Grand Total</td>
                                            <td className="px-6 py-3.5 text-right font-extrabold text-emerald-900">₹{grandTaxable.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                            <td className="px-6 py-3.5 text-right font-extrabold text-emerald-900">₹{grandTax.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                            <td className="px-6 py-3.5 text-right font-black text-emerald-950">₹{grandGross.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                            <td colSpan="2" className="px-6 py-3.5 text-center">-</td>
                                        </tr>
                                    </>
                                );
                            })()}
                            {mappedInvoices.length > 0 ? (
                                mappedInvoices.map((row, idx) => (
                                    <tr key={row.id} className="border-b border-[#F3F4F6] hover:bg-[#F9FAFB] transition-all">
                                        <td className="px-6 py-5 text-center font-bold text-gray-500">{(currentPage - 1) * itemsPerPage + idx + 1}</td>
                                        <td className="px-6 py-4 font-bold text-gray-500">{row.customerInvNo}</td>
                                        <td className="px-6 py-5 font-bold">{row.customerName}</td>
                                        <td className="px-6 py-5 font-bold capitalize lowercase text-[#6B7280]">{row.customerType || 'Retail'}</td>
                                        <td className="px-6 py-4">{row.customerInvoiceDate}</td>
                                        <td className="px-6 py-4">{row.bookingDate}</td>
                                        <td className="px-6 py-4 font-bold text-gray-500">{row.soNo}</td>
                                        <td className="px-6 py-4">{row.costCentreName}</td>
                                        <td className="px-6 py-4">{row.departmentName}</td>
                                        <td className="px-6 py-4">{row.salespersonName}</td>
                                        <td className="px-6 py-4 font-medium uppercase">{row.gstNo}</td>
                                        <td className="px-6 py-4 text-right font-bold">₹{row.taxableAmount}</td>
                                        <td className="px-6 py-4 text-right">₹{row.taxAmount}</td>
                                        <td className="px-6 py-4 text-right font-bold text-[#073318]">₹{row.grandTotal}</td>
                                        <td className="px-6 py-5">
                                            <span className={`px-4 py-1.5 ${row.bgClass} rounded-full text-[12px] font-bold shadow-sm inline-flex min-w-[100px] justify-center`}>{t(`common:status_${row.status.toLowerCase()}`, row.status)}</span>
                                        </td>
                                        <td className="px-6 py-5 text-center relative">
                                            <button
                                                data-dropdown-id={row.id}
                                                onClick={(e) => handleDropdownToggle(e, row.id)}
                                                className={`p-2 rounded-lg transition-colors ${activeDropdown === row.id ? 'bg-[#073318] text-white' : 'text-gray-400 hover:bg-gray-100'}`}
                                            >
                                                <MoreVertical size={20} />
                                            </button>
                                            {activeDropdown === row.id && createPortal(
                                                <div
                                                    data-menu-id={row.id}
                                                    style={{
                                                        position: 'absolute',
                                                        top: dropdownPos.top + 8,
                                                        left: dropdownPos.left - 180,
                                                        zIndex: 9999
                                                    }}
                                                    className="w-max min-w-[200px] bg-white border border-gray-100 rounded-[14px] shadow-2xl py-2 animate-in zoom-in-95 duration-200 text-left font-bold"
                                                >
                                                    <button onClick={() => { setActiveDropdown(null); navigate(`view/${row.id}`); }} className="w-full px-5 py-3.5 flex items-center gap-3 text-gray-700 hover:bg-[#F9FAFB] border-b border-gray-50">
                                                        <Eye size={18} className="text-emerald-600" />
                                                        {row.status === 'Deleted' ? t('modules:view_invoice_action') : t('modules:view_edit_invoice')}
                                                    </button>
                                                    {row.status !== 'Deleted' && (
                                                        <>
                                                            <button
                                                                onClick={() => { setActiveDropdown(null); handlePrint(row); }}
                                                                className="w-full px-5 py-3.5 flex items-center gap-3 text-gray-700 hover:bg-[#F9FAFB] border-b border-gray-50"
                                                            >
                                                                <Printer size={18} className="text-[#073318]" /> {t('modules:print_invoice')}
                                                            </button>
                                                            <button onClick={() => { setActiveDropdown(null); handleDeleteClick(row.id); }} className="w-full px-5 py-3.5 flex items-center gap-3 text-red-600 hover:bg-red-50">
                                                                <Trash2 size={18} /> {t('modules:delete_action')}
                                                            </button>
                                                        </>
                                                    )}
                                                </div>,
                                                document.body
                                            )}
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr><td colSpan="16" className="px-6 py-24 text-center text-gray-400 font-bold uppercase tracking-widest">{t('common:no_results_found')}</td></tr>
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
                    {importSummary && (
                        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
                            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-[2px]" onClick={() => setImportSummary(null)} />
                            <div className="relative bg-white w-full max-w-[550px] rounded-[24px] shadow-2xl p-10 space-y-8 animate-in zoom-in-95 duration-300 border border-gray-100 font-outfit text-left">
                                <div className="text-center space-y-2">
                                    <h3 className="text-[24px] font-bold text-[#111827] uppercase tracking-tight">Import Summary</h3>
                                    <p className="text-gray-500 text-[14px] font-medium font-outfit">Here are the results of the import process</p>
                                </div>

                                <div className="grid grid-cols-3 gap-4 text-center">
                                    <div className="bg-gray-50 p-5 rounded-[16px]">
                                        <span className="text-[28px] font-bold text-[#111827]">{importSummary.totalRows}</span>
                                        <p className="text-[12px] font-bold text-gray-400 uppercase tracking-wider mt-1">Total Rows</p>
                                    </div>
                                    <div className="bg-emerald-50 p-5 rounded-[16px]">
                                        <span className="text-[28px] font-bold text-emerald-700">{importSummary.successful}</span>
                                        <p className="text-[12px] font-bold text-emerald-600 uppercase tracking-wider mt-1">Successful</p>
                                    </div>
                                    <div className="bg-red-50 p-5 rounded-[16px]">
                                        <span className="text-[28px] font-bold text-red-600">{importSummary.failed}</span>
                                        <p className="text-[12px] font-bold text-red-500 uppercase tracking-wider mt-1">Failed</p>
                                    </div>
                                </div>

                                <div className="space-y-3">
                                    {importSummary.successful > 0 && (
                                        <button
                                            onClick={() => downloadBase64File(importSummary.successFile, 'Sales_Invoice_Import_Success_Report.xlsx')}
                                            className="w-full py-4 border-2 border-emerald-100 bg-emerald-50/50 text-emerald-800 rounded-[14px] font-bold uppercase transition-all hover:bg-emerald-100/50 flex items-center justify-center gap-3 active:scale-95 duration-200"
                                        >
                                            <Download size={18} /> Download Success Report
                                        </button>
                                    )}
                                    {importSummary.failed > 0 && (
                                        <button
                                            onClick={() => downloadBase64File(importSummary.errorFile, 'Sales_Invoice_Import_Error_Report.xlsx')}
                                            className="w-full py-4 border-2 border-red-100 bg-red-50 text-red-700 rounded-[14px] font-bold uppercase transition-all hover:bg-red-100 flex items-center justify-center gap-3 active:scale-95 duration-200"
                                        >
                                            <X size={18} className="text-red-600" /> Download Error Report
                                        </button>
                                    )}
                                </div>

                                <button
                                    onClick={() => setImportSummary(null)}
                                    className="w-full py-4 bg-[#073318] text-white hover:bg-[#04200f] rounded-[14px] font-bold uppercase shadow-lg transition-all active:scale-95 duration-200"
                                >
                                    Close Summary
                                </button>
                            </div>
                        </div>
                    )}
                    <DeleteConfirmModal isOpen={isDeleteModalOpen} isDeleting={isDeleting} onCancel={() => setIsDeleteModalOpen(false)} onConfirm={confirmDelete} t={t} />
                    <ImportModal
                        isOpen={isImportModalOpen}
                        onClose={() => setIsImportModalOpen(false)}
                        onImport={handleImportExcel}
                        onDownloadSample={handleDownloadSample}
                        sampleFileName="Sales_Invoice_Import_Sample.xlsx"
                    />

                    {/* Filter Sidebar */}
                    {isFilterOpen && <div className="fixed inset-0 z-[100] bg-slate-900/20 backdrop-blur-[2px]" onClick={() => setIsFilterOpen(false)} />}
                    <div className={`fixed top-0 right-0 h-full w-[400px] bg-white shadow-2xl z-[110] transform transition-all duration-300 ${isFilterOpen ? 'translate-x-0' : 'translate-x-full'}`}>
                        <div className="flex items-center justify-between px-6 py-5 border-b border-[#04200f] bg-emerald-900 text-white font-bold">
                            <h2>{t('modules:apply_filters_title')}</h2>
                            <button onClick={() => setIsFilterOpen(false)}><X size={20} /></button>
                        </div>
                        <div className="p-8 space-y-6">
                            <div className="space-y-2">
                                <label className="text-[13px] font-bold text-[#374151]">{t('common:status')}</label>
                                <select
                                    value={filterInputs.status}
                                    onChange={(e) => setFilterInputs(prev => ({ ...prev, status: e.target.value }))}
                                    className="w-full h-[44px] border border-[#E5E7EB] rounded-[10px] px-4 text-[14px] outline-none focus:border-[#073318]"
                                >
                                    {["All", "Generated", "Deleted"].map(s => <option key={s} value={s}>{t(`common:status_${s.toLowerCase()}`, s)}</option>)}
                                </select>
                            </div>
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

export default SalesInvoice;

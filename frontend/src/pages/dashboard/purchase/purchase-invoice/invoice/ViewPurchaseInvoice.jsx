import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams } from 'react-router-dom';
import { ROUTES } from '@/constants/routes';
import { 
    ArrowLeft, 
    RefreshCw,
    FileText
} from 'lucide-react';
import toast from 'react-hot-toast';

import purchaseInvoiceService from '@/services/purchaseInvoiceService';
import { getStandardGstUom } from '@/utils/uomUtils';
import { useTranslation } from 'react-i18next';
import { formatDate } from '@/utils/dateUtils';
import { getImageUrl, getCleanFileName } from '@/utils/url';

const InfoTableRow = ({ label1, value1, label2, value2 }) => (
    <div className="flex flex-col sm:flex-row border-[#E5E7EB] border-b last:border-0 font-outfit">
        <div className="sm:w-1/4 py-3.5 px-6 text-[13px] text-[#6B7280] border-r border-b sm:border-b-0 border-[#E5E7EB] bg-gray-50/10 font-semibold flex items-center">
            {label1}
        </div>
        <div className="sm:w-1/4 py-3.5 px-6 text-[13px] text-[#111827] border-r border-b sm:border-b-0 border-[#E5E7EB] bg-white flex items-center">
            {value1 !== null && value1 !== undefined && value1 !== '' ? value1 : '-'}
        </div>
        <div className="sm:w-1/4 py-3.5 px-6 text-[13px] text-[#6B7280] border-r border-b sm:border-b-0 border-[#E5E7EB] bg-gray-50/10 font-semibold flex items-center">
            {label2}
        </div>
        <div className="sm:w-1/4 py-3.5 px-6 text-[13px] text-[#111827] bg-white flex items-center">
            {value2 !== null && value2 !== undefined && value2 !== '' ? value2 : '-'}
        </div>
    </div>
);

const ViewPurchaseInvoice = () => {
    const { t } = useTranslation(['modules', 'common']);
    const navigate = useNavigate();
    const { id } = useParams();
    
    const [isLoading, setIsLoading] = useState(true);
    const [invoice, setInvoice] = useState(null);
    const [items, setItems] = useState([]);
    const [expenses, setExpenses] = useState([]);

    const [hoveredDoc, setHoveredDoc] = useState(null);

    const handleMouseEnter = (e, url) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setHoveredDoc({ url, rect });
    };

    const handleMouseLeave = () => {
        setHoveredDoc(null);
    };

    useEffect(() => {
        const fetchInvoice = async () => {
            console.log("Fetching invoice with ID:", id);
            setIsLoading(true);
            try {
                // Try both methods for robustness
                const service = purchaseInvoiceService;
                if (!service) throw new Error("purchaseInvoiceService is undefined");
                
                const data = await (service.getInvoiceById ? service.getInvoiceById(id) : service.getInvoice(id));
                console.log("Successfully loaded invoice data:", data);
                
                setInvoice(data);
                setItems(data.items || []);
                setExpenses(data.expenses || []);
            } catch (error) {
                console.error("Error fetching invoice details:", error);
                const errorMsg = error.response?.data?.message || error.message || "Unknown error";
                toast.error(`Failed to load: ${errorMsg}`);
            } finally {
                setIsLoading(false);
            }
        };
        if (id) fetchInvoice();
    }, [id]);



    if (isLoading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <RefreshCw className="animate-spin text-emerald-800" size={32} />
            </div>
        );
    }

    if (!invoice) {
        return (
            <div className="text-center py-20">
                <h2 className="text-xl font-bold text-gray-600">Purchase Invoice not found</h2>
                <button onClick={() => navigate(-1)} className="mt-4 text-emerald-800 font-bold underline">Go Back</button>
            </div>
        );
    }

    const materialSubtotal = items.reduce((s, i) => s + (parseFloat(i.beforeTaxAmount) || 0), 0);
    const materialTax = items.reduce((s, i) => s + (parseFloat(i.taxAmount) || 0), 0);
    
    const taxableExpensesSubtotal = expenses.filter(e => e.isGstApplicable).reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);
    const nonTaxableExpensesSubtotal = expenses.filter(e => !e.isGstApplicable).reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);
    
    // In many implementations, expense tax is stored or calculated. 
    // Usually, invoice record level grandTotal and tax fields are most reliable.
    const totalTax = invoice.taxAmount || (materialTax + expenses.reduce((s, e) => s + (parseFloat(e.taxAmount) || 0), 0));

    return (
        <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-2 duration-500 pb-20 font-outfit">
            <style>{`
                .custom-invoice-scrollbar::-webkit-scrollbar { height: 6px; }
                .custom-invoice-scrollbar::-webkit-scrollbar-track { background: #E5E7EB; }
                .custom-invoice-scrollbar::-webkit-scrollbar-thumb { background: #A7C0B8; border-radius: 4px; }
                .custom-invoice-scrollbar::-webkit-scrollbar-thumb:hover { background: #014A36; }
            `}</style>

            <div className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-[0_4px_20px_rgba(0,0,0,0.03)] overflow-hidden">
                {/* Header Section */}
                <div className="flex flex-col sm:flex-row items-center justify-between px-8 py-6 border-b border-[#F3F4F6] gap-4">
                    <h2 className="text-[20px] font-bold text-[#111827]">{t('modules:view_purchase_invoice', 'View Purchase Invoice')}</h2>
                    <div className="flex items-center gap-3">
                        {invoice.status !== 'DELETED' && (
                            <button 
                                onClick={() => navigate(`/seller/purchase/invoice/edit/${id}`)}
                                className="px-6 h-[44px] bg-[#073318] text-white rounded-[10px] text-[15px] font-bold hover:bg-[#04200f] transition-all flex items-center gap-2"
                            >
                                {t('common:edit')}
                            </button>
                        )}
                        <button 
                            onClick={() => navigate(-1)}
                            className="flex items-center gap-2 px-6 h-[44px] border border-[#E5E7EB] rounded-[10px] text-[15px] font-bold text-[#4B5563] bg-white hover:bg-gray-50 transition-all"
                        >
                            <ArrowLeft size={18} /> {t('common:back')}
                        </button>
                    </div>
                </div>

                {/* Information Section */}
                <div className="p-8 border-b border-[#F3F4F6]">
                    <div className="mb-6">
                        <h1 className="text-[32px] font-bold text-[#111827] mb-2 uppercase tracking-tight">#{invoice.invoiceNumber}</h1>
                        <div className="flex gap-2">
                            <span className="px-4 py-1.5 bg-[#4B5563] text-white rounded-full text-[13px] font-bold">{t('modules:invoice_details', 'INVOICE DETAILS')}</span>
                            <span className={`px-4 py-1.5 rounded-full text-[13px] font-bold border ${
                                invoice.status === 'DELETED' ? 'bg-red-50 text-red-600 border-red-100' : 'bg-emerald-50 text-emerald-600 border-emerald-100'
                            }`}>
                                {invoice.status === 'DELETED' ? t('modules:deleted', 'DELETED') : t('modules:posted', 'POSTED')}
                            </span>
                        </div>
                    </div>

                    <div className="border border-[#E5E7EB] rounded-[12px] overflow-hidden shadow-sm">
                        <InfoTableRow label1={t('modules:supplier_name') + ":"} value1={invoice.supplierName} label2={t('modules:credit_days_col') + ":"} value2={invoice.creditDays} />
                        <InfoTableRow label1={t('modules:supplier_address', 'Supplier Address') + ":"} value1={invoice.address} label2={t('modules:po_number', 'PO Number') + ":"} value2={invoice.poNumber} />
                        <InfoTableRow label1={t('modules:supplier_invoice_no', 'Supplier Invoice No') + ":"} value1={invoice.supplierInvoiceNumber} label2={t('modules:booking_date', 'Booking Date') + ":"} value2={formatDate(invoice.bookingDate)} />
                        <InfoTableRow label1={t('modules:invoice_date', 'Invoice Date') + ":"} value1={formatDate(invoice.supplierInvoiceDate)} label2={t('modules:gst_number_col') + ":"} value2={invoice.gstNumber} />
                        <InfoTableRow label1={'Cost Centre:'} value1={invoice.costCentre?.costCentreName || '-'} label2={'Vertical:'} value2={invoice.department?.departmentName || '-'} />
                        <InfoTableRow label1={'Owner:'} value1={invoice.owner?.name ? `${invoice.owner.name}${invoice.owner.employeeCode ? ` (${invoice.owner.employeeCode})` : ''}` : '-'} label2={''} value2={''} />
                        <InfoTableRow 
                            label1={t('modules:uploaded_document', 'Uploaded Document') + ":"} 
                            value1={invoice.uploadedFilePath ? (
                                <a 
                                    href={getImageUrl(invoice.uploadedFilePath)} 
                                    target="_blank" 
                                    rel="noopener noreferrer" 
                                    className="text-[#014A36] hover:underline font-semibold flex items-center gap-1.5 cursor-pointer max-w-[300px] truncate"
                                    onMouseEnter={(e) => handleMouseEnter(e, invoice.uploadedFilePath)}
                                    onMouseLeave={handleMouseLeave}
                                    title={getCleanFileName(invoice.uploadedFilePath)}
                                >
                                    <FileText size={16} className="shrink-0" /> {getCleanFileName(invoice.uploadedFilePath)}
                                </a>
                            ) : '-'} 
                            label2={''} value2={''} 
                        />
                    </div>
                </div>

                {/* Table Section */}
                <div className="p-8">
                    <h3 className="text-[16px] font-bold text-gray-800 mb-4 uppercase tracking-wider">{t('modules:item_details', 'Item Details')}</h3>
                    <div className="overflow-x-auto custom-invoice-scrollbar border border-[#E5E7EB] rounded-[12px] mb-8">
                        <table className="w-full min-w-[1200px] border-collapse bg-white">
                            <thead>
                                <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB]">
                                    <th className="px-4 py-4 w-[60px] text-center text-[13px] font-bold text-[#4B5563]">#</th>
                                    <th className="px-4 py-4 text-[13px] font-bold text-[#4B5563] text-left border-l border-[#F3F4F6]">{t('modules:product_code')}</th>
                                    <th className="px-4 py-4 text-[13px] font-bold text-[#4B5563] text-left border-l border-[#F3F4F6]">{t('modules:product_name')}</th>
                                    <th className="px-4 py-4 text-[13px] font-bold text-[#4B5563] text-right border-l border-[#F3F4F6]">{t('modules:quantity')}</th>
                                    <th className="px-4 py-4 text-[13px] font-bold text-[#4B5563] text-left border-l border-[#F3F4F6]">{t('modules:uom')}</th>
                                    <th className="px-4 py-4 text-[13px] font-bold text-[#4B5563] text-right border-l border-[#F3F4F6]">{t('modules:rate')}</th>
                                    <th className="px-4 py-4 text-[13px] font-bold text-[#4B5563] text-right border-l border-[#F3F4F6]">{t('modules:tax_percent', 'Tax %')}</th>
                                    <th className="px-4 py-4 text-[13px] font-bold text-[#4B5563] text-right border-l border-[#F3F4F6]">{t('modules:before_tax', 'Before Tax')}</th>
                                    <th className="px-4 py-4 text-[13px] font-bold text-[#4B5563] text-right border-l border-[#F3F4F6]">{t('modules:tax_amount')}</th>
                                    <th className="px-4 py-4 text-[13px] font-bold text-[#4B5563] text-right border-l border-[#F3F4F6]">{t('modules:amount_col')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F3F4F6]">
                                {items.map((item, index) => (
                                    <tr key={item.id} className="hover:bg-gray-50/50 transition-colors h-[52px]">
                                        <td className="px-4 py-4 text-center text-[13px] text-[#6B7280]">{index + 1}</td>
                                        <td className="px-4 py-4 text-[13px] border-l border-[#F3F4F6] text-[#111827]">{item.productCode}</td>
                                        <td className="px-4 py-4 text-[13px] border-l border-[#F3F4F6] font-bold text-[#111827]">{item.productName}</td>
                                        <td className="px-4 py-4 text-[13px] border-l border-[#F3F4F6] text-right font-medium">{parseFloat(item.quantity).toFixed(2)}</td>
                                        <td className="px-4 py-4 text-[13px] border-l border-[#F3F4F6] text-center text-gray-500 uppercase">{getStandardGstUom(item.uom)}</td>
                                        <td className="px-4 py-4 text-[13px] border-l border-[#F3F4F6] text-right">₹{parseFloat(item.rate).toFixed(2)}</td>
                                        <td className="px-4 py-4 text-[13px] border-l border-[#F3F4F6] text-right font-bold text-emerald-800">
                                            {parseFloat((invoice.gstNumber && invoice.gstNumber.trim() !== '' && invoice.gstNumber !== '-') ? (item.taxPercent || 0) : 0).toFixed(2)}%
                                        </td>
                                        <td className="px-4 py-4 text-[13px] border-l border-[#F3F4F6] text-right">₹{parseFloat(item.beforeTaxAmount || 0).toFixed(2)}</td>
                                        <td className="px-4 py-4 text-[13px] border-l border-[#F3F4F6] text-right">₹{parseFloat(item.taxAmount || 0).toFixed(2)}</td>
                                        <td className="px-4 py-4 text-[13px] border-l border-[#F3F4F6] text-right font-bold text-[#073318]">₹{parseFloat(item.totalAmount || (parseFloat(item.beforeTaxAmount || 0) + parseFloat(item.taxAmount || 0))).toFixed(2)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Account Summary */}
                    <h3 className="text-[16px] font-bold text-gray-800 mb-4 uppercase tracking-wider">{t('modules:account_summary', 'Account Summary')}</h3>
                    <div className="border border-[#E5E7EB] rounded-[16px] overflow-hidden shadow-sm w-full">
                        <table className="w-full text-left">
                            <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
                                <tr>
                                    <th className="px-6 py-4 text-[13px] font-bold text-[#64748B] uppercase tracking-wider">{t('modules:account_description', 'Account Description')}</th>
                                    <th className="px-6 py-4 text-right text-[13px] font-bold text-[#64748B] uppercase tracking-wider border-l border-[#F1F5F9]">{t('modules:amount_col')}</th>
                                    <th className="px-6 py-4 text-right text-[13px] font-bold text-[#64748B] uppercase tracking-wider border-l border-[#F1F5F9]">{t('modules:cum_balance')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F1F5F9]">
                                {/* Material Row */}
                                {(() => {
                                    let runningBalance = materialSubtotal;
                                    return (
                                        <tr>
                                            <td className="px-6 py-4 text-[14px] font-bold text-[#475569]">{t('modules:material_purchase_excl_gst', 'MATERIAL PURCHASE (EXCL. GST)')}</td>
                                            <td className="px-6 py-4 text-right font-bold text-[#1e293b] border-l border-[#F1F5F9]">₹{materialSubtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                            <td className="px-6 py-4 text-right font-bold text-[#64748B] border-l border-[#F1F5F9]">₹{runningBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                        </tr>
                                    );
                                })()}
                                
                                {/* Direct Expenses (Taxable) */}
                                {(() => {
                                    let runningBalance = materialSubtotal;
                                    return expenses.filter(e => e.isGstApplicable).map(exp => {
                                        runningBalance += parseFloat(exp.amount) || 0;
                                        return (
                                            <tr key={exp.id}>
                                                <td className="px-6 py-4 text-[14px] font-medium text-[#64748B] italic">{exp.groupName || 'Direct Expense'}</td>
                                                <td className="px-6 py-4 text-right font-bold text-[#1e293b] border-l border-[#F1F5F9]">₹{parseFloat(exp.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                                <td className="px-6 py-4 text-right font-bold text-[#64748b] border-l border-[#F1F5F9]">₹{runningBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                            </tr>
                                        );
                                    });
                                })()}

                                {/* GST Rows */}
                                {(() => {
                                    const beforeGstTotal = materialSubtotal + expenses.filter(e => e.isGstApplicable).reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);
                                    let currentWithGst = beforeGstTotal;
                                    const rows = [];
                                    
                                    const cgst = totalTax / 2;
                                    const sgst = totalTax / 2;

                                    if (cgst > 0) {
                                        currentWithGst += cgst;
                                        rows.push(
                                            <tr key="cgst" className="bg-emerald-50/20">
                                                <td className="px-6 py-3 text-[13px] font-bold text-emerald-800 uppercase">C-GST</td>
                                                <td className="px-6 py-3 text-right font-bold text-emerald-800 border-l border-[#F1F5F9]">₹{cgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                                <td className="px-6 py-3 text-right font-bold text-[#64748b] border-l border-[#F1F5F9]">₹{currentWithGst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                            </tr>
                                        );
                                    }
                                    if (sgst > 0) {
                                        currentWithGst += sgst;
                                        rows.push(
                                            <tr key="sgst" className="bg-emerald-50/20">
                                                <td className="px-6 py-3 text-[13px] font-bold text-emerald-800 uppercase">S-GST</td>
                                                <td className="px-6 py-3 text-right font-bold text-emerald-800 border-l border-[#F1F5F9]">₹{sgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                                <td className="px-6 py-3 text-right font-bold text-[#64748b] border-l border-[#F1F5F9]">₹{currentWithGst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                            </tr>
                                        );
                                    }
                                    return rows;
                                })()}

                                {/* Post-GST Charges */}
                                {(() => {
                                    const baseWithGst = materialSubtotal + 
                                                      expenses.filter(e => e.isGstApplicable).reduce((s, e) => s + (parseFloat(e.amount) || 0), 0) +
                                                      totalTax;
                                    let runningBalance = baseWithGst;
                                    return expenses.filter(e => !e.isGstApplicable).map(exp => {
                                        runningBalance += parseFloat(exp.amount) || 0;
                                        return (
                                            <tr key={exp.id}>
                                                <td className="px-6 py-4 text-[14px] font-medium text-[#64748B] italic">{exp.groupName || 'Post-GST Charge'}</td>
                                                <td className="px-6 py-4 text-right font-bold text-[#1e293b] border-l border-[#F1F5F9]">₹{parseFloat(exp.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                                <td className="px-6 py-4 text-right font-bold text-[#64748b] border-l border-[#F1F5F9]">₹{runningBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                            </tr>
                                        );
                                    });
                                })()}

                                {/* Grand Total */}
                                <tr className="bg-[#073318] text-white">
                                    <td className="px-6 py-5 text-[16px] font-black uppercase tracking-widest">{t('modules:grand_total')}</td>
                                    <td className="px-6 py-5 text-right text-[20px] font-black border-l border-[#ffffff20]">₹{parseFloat(invoice.grandTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                    <td className="px-6 py-5 border-l border-[#ffffff20]"></td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>

            </div>

            {hoveredDoc && createPortal(
                <div 
                    className="fixed z-[9999] bg-white border border-gray-200 rounded-xl shadow-[0_10px_25px_rgba(0,0,0,0.15)] p-2 w-[320px] h-[220px] pointer-events-none flex items-center justify-center overflow-hidden animate-in zoom-in-95 duration-150"
                    style={{
                        top: `${hoveredDoc.rect.top - 235 < 10 ? hoveredDoc.rect.bottom + 10 : hoveredDoc.rect.top - 235}px`,
                        left: `${Math.max(10, Math.min(window.innerWidth - 330, hoveredDoc.rect.left + (hoveredDoc.rect.width / 2) - 160))}px`,
                    }}
                >
                    {/\.(jpg|jpeg|png|gif|webp)$/i.test(hoveredDoc.url) ? (
                        <img 
                            src={getImageUrl(hoveredDoc.url)} 
                            alt="Preview" 
                            className="w-full h-full object-contain rounded-lg"
                        />
                    ) : /\.pdf$/i.test(hoveredDoc.url) ? (
                        <iframe 
                            src={`${getImageUrl(hoveredDoc.url)}#toolbar=0&navpanes=0&scrollbar=0`} 
                            title="PDF Preview" 
                            className="w-full h-full border-0 rounded-lg pointer-events-none"
                            scrolling="no"
                        />
                    ) : (
                        <div className="text-[12px] text-gray-500 font-medium flex flex-col items-center gap-2">
                            <FileText size={32} className="text-gray-400" />
                            <span>Preview not available</span>
                        </div>
                    )}
                </div>,
                document.body
            )}
        </div>
    );
};

export default ViewPurchaseInvoice;

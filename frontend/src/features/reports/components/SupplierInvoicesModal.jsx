import React, { useState, useMemo } from 'react';
import {
  X,
  Truck,
  IndianRupee,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Search,
  Calendar,
  FileText,
  Building2,
  ShieldCheck,
  Percent,
} from 'lucide-react';

const formatCurrency = (val) => {
  return Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const formatDateDDMMYYYY = (dStr) => {
  if (!dStr) return 'N/A';
  const parts = dStr.split('T')[0].split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dStr;
};

const SupplierInvoicesModal = ({
  isOpen,
  onClose,
  supplier,
  asOnDate = '',
  slabs = { belowDays: 30, aboveDays: 90 },
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'SETTLED' | 'OVERDUE'

  if (!isOpen || !supplier) return null;

  const invoices = supplier.invoices || [];

  // Totals calculated from actual invoices
  const totalInvoiced = Number(supplier.invoiceAmount || 0);
  const totalPaid = Number(supplier.paidAmount || 0);
  const totalOutstanding = Number(supplier.outstandingAmount || 0);
  const paymentRate = totalInvoiced > 0 ? (totalPaid / totalInvoiced) * 100 : 0;

  // Overdue count and amount
  const overdueInvoices = invoices.filter((inv) => Number(inv.daysOverdue || 0) > 0 && Number(inv.outstandingAmount || 0) > 0.001);
  const overdueAmount = overdueInvoices.reduce((sum, inv) => sum + Number(inv.outstandingAmount || 0), 0);
  const criticalOverdueAmount = Number(supplier.aboveDaysAmount || 0);

  // Filtered invoices
  const filteredInvoices = invoices.filter((inv) => {
    // Status filter
    const isDue = Number(inv.outstandingAmount || 0) > 0.001;
    const isOverdue = Number(inv.daysOverdue || 0) > 0 && isDue;

    if (statusFilter === 'PENDING' && !isDue) return false;
    if (statusFilter === 'SETTLED' && isDue) return false;
    if (statusFilter === 'OVERDUE' && !isOverdue) return false;

    // Search filter
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      const numMatch = (inv.invoiceNumber || '').toLowerCase().includes(q);
      const suppNumMatch = (inv.supplierInvoiceNumber || '').toLowerCase().includes(q);
      const dateMatch = (inv.invoiceDate || '').includes(q);
      const dueMatch = (inv.dueDate || '').includes(q);
      const agingMatch = (inv.agingBucket || '').toLowerCase().includes(q);
      return numMatch || suppNumMatch || dateMatch || dueMatch || agingMatch;
    }

    return true;
  });

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 animate-in fade-in duration-200">
      <div
        className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between gap-3 bg-gradient-to-r from-emerald-50/70 via-gray-50/50 to-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-emerald-100 text-[#073318] flex items-center justify-center shrink-0 shadow-2xs font-extrabold text-sm">
              <Truck size={22} strokeWidth={2.5} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-extrabold text-gray-900 leading-tight">
                  {supplier.accountName || supplier.displayName || 'Supplier Invoices'}
                </h3>
                {supplier.supplierCode && (
                  <span className="text-[11px] font-mono font-bold text-gray-600 bg-gray-100 px-2 py-0.5 rounded-md border border-gray-200">
                    {supplier.supplierCode}
                  </span>
                )}
                {supplier.customerType && (
                  <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 capitalize">
                    {supplier.customerType}
                  </span>
                )}
                {supplier.msmeEnabled && (
                  <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200 flex items-center gap-1">
                    <ShieldCheck size={11} />
                    MSME
                  </span>
                )}
                {asOnDate && (
                  <span className="text-[11px] font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-md border border-gray-200/80 flex items-center gap-1">
                    <Calendar size={11} className="text-gray-400" />
                    As on {formatDateDDMMYYYY(asOnDate)}
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 truncate mt-0.5">
                Complete purchase invoice ledger, payment settlements, and aging payable breakdown
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Section 1: 4 KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {/* Total Invoiced */}
            <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200/80">
              <span className="text-[10px] uppercase font-bold text-emerald-800 tracking-wider">
                Total Invoiced
              </span>
              <div className="text-xl font-black text-emerald-950 mt-0.5">
                ₹{formatCurrency(totalInvoiced)}
              </div>
              <span className="text-[11px] text-emerald-700 font-medium">
                across {invoices.length} {invoices.length === 1 ? 'invoice' : 'invoices'}
              </span>
            </div>

            {/* Total Paid */}
            <div className="p-3 bg-indigo-50/60 rounded-xl border border-indigo-200/80">
              <span className="text-[10px] uppercase font-bold text-indigo-800 tracking-wider">
                Total Paid / Settled
              </span>
              <div className="text-xl font-black text-indigo-950 mt-0.5">
                ₹{formatCurrency(totalPaid)}
              </div>
              <span className="text-[11px] text-indigo-700 font-medium">
                {paymentRate.toFixed(1)}% paid rate
              </span>
            </div>

            {/* Total Outstanding */}
            <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200/80">
              <span className="text-[10px] uppercase font-bold text-amber-800 tracking-wider">
                Net Outstanding
              </span>
              <div className="text-xl font-black text-amber-950 mt-0.5">
                ₹{formatCurrency(totalOutstanding)}
              </div>
              <span className="text-[11px] text-amber-700 font-medium">
                {totalOutstanding > 0.001 ? 'pending payable' : 'fully cleared'}
              </span>
            </div>

            {/* Overdue */}
            <div className="p-3 bg-rose-50/70 rounded-xl border border-rose-200/80">
              <span className="text-[10px] uppercase font-bold text-rose-800 tracking-wider">
                Total Overdue
              </span>
              <div className="text-xl font-black text-rose-950 mt-0.5">
                ₹{formatCurrency(overdueAmount)}
              </div>
              <span className="text-[11px] text-rose-700 font-medium">
                {overdueInvoices.length} overdue invoices
              </span>
            </div>
          </div>

          {/* Section 2: Aging Slabs Bar */}
          <div className="p-3.5 bg-gray-50/80 rounded-xl border border-gray-200/80">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] uppercase font-bold text-gray-700 tracking-wider flex items-center gap-1.5">
                <Clock size={13} className="text-gray-500" />
                Payable Aging Distribution (As on {formatDateDDMMYYYY(asOnDate)})
              </span>
              <span className="text-[11px] font-bold text-gray-700">
                Total Aging: ₹{formatCurrency(supplier.totalAgingOutstanding || totalOutstanding)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
              <div className="bg-white p-2 rounded-lg border border-gray-200">
                <div className="text-[10px] text-gray-500 font-semibold">&lt; {slabs.belowDays || 30} Days</div>
                <div className="font-bold text-emerald-700 mt-0.5">
                  ₹{formatCurrency(supplier.belowDaysAmount)}
                </div>
              </div>
              <div className="bg-white p-2 rounded-lg border border-gray-200">
                <div className="text-[10px] text-gray-500 font-semibold">{slabs.slab1Min || 30} to {slabs.slab1Max || 44} Days</div>
                <div className="font-bold text-blue-700 mt-0.5">
                  ₹{formatCurrency(supplier.slab1Amount)}
                </div>
              </div>
              <div className="bg-white p-2 rounded-lg border border-gray-200">
                <div className="text-[10px] text-gray-500 font-semibold">{slabs.slab2Min || 45} to {slabs.slab2Max || 59} Days</div>
                <div className="font-bold text-amber-700 mt-0.5">
                  ₹{formatCurrency(supplier.slab2Amount)}
                </div>
              </div>
              <div className="bg-white p-2 rounded-lg border border-gray-200">
                <div className="text-[10px] text-gray-500 font-semibold">{slabs.slab3Min || 60} to {slabs.slab3Max || 89} Days</div>
                <div className="font-bold text-orange-700 mt-0.5">
                  ₹{formatCurrency(supplier.slab3Amount)}
                </div>
              </div>
              <div className="bg-white p-2 rounded-lg border border-gray-200">
                <div className="text-[10px] text-gray-500 font-semibold">≥ {slabs.aboveDays || 90} Days (Critical)</div>
                <div className={`font-bold mt-0.5 ${Number(supplier.aboveDaysAmount || 0) > 0.001 ? 'text-rose-700 font-black' : 'text-gray-700'}`}>
                  ₹{formatCurrency(supplier.aboveDaysAmount)}
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Invoices Table with Search & Status Filter */}
          <div className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-2xs">
            {/* Table Control Bar */}
            <div className="p-3 bg-gray-50/70 border-b border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-2.5">
              <div className="relative w-full sm:w-72">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Filter invoices..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-gray-200 rounded-lg focus:outline-none focus:border-[#073318]"
                />
              </div>

              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setStatusFilter('ALL')}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors cursor-pointer ${
                    statusFilter === 'ALL'
                      ? 'bg-[#073318] text-white'
                      : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  All ({invoices.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('PENDING')}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors cursor-pointer ${
                    statusFilter === 'PENDING'
                      ? 'bg-amber-600 text-white'
                      : 'bg-white text-amber-700 border border-amber-200 hover:bg-amber-50'
                  }`}
                >
                  Pending ({invoices.filter((i) => Number(i.outstandingAmount || 0) > 0.001).length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('OVERDUE')}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors cursor-pointer ${
                    statusFilter === 'OVERDUE'
                      ? 'bg-rose-600 text-white'
                      : 'bg-white text-rose-700 border border-rose-200 hover:bg-rose-50'
                  }`}
                >
                  Overdue ({overdueInvoices.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('SETTLED')}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors cursor-pointer ${
                    statusFilter === 'SETTLED'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-white text-emerald-700 border border-emerald-200 hover:bg-emerald-50'
                  }`}
                >
                  Settled ({invoices.filter((i) => Number(i.outstandingAmount || 0) <= 0.001).length})
                </button>
              </div>
            </div>

            {/* Invoices List */}
            <div className="overflow-x-auto max-h-[380px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-gray-50/90 sticky top-0 z-10 border-b border-gray-200 text-gray-700 uppercase font-black text-[10px] tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Invoice No</th>
                    <th className="py-2.5 px-3">Supplier Inv No</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Due Date</th>
                    <th className="py-2.5 px-3 text-center">Credit Days</th>
                    <th className="py-2.5 px-3 text-center">Overdue Days</th>
                    <th className="py-2.5 px-3 text-right">Inv Amount (₹)</th>
                    <th className="py-2.5 px-3 text-right">Paid (₹)</th>
                    <th className="py-2.5 px-3 text-right">Outstanding (₹)</th>
                    <th className="py-2.5 px-3 text-center">Aging Bucket</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-gray-400">
                        No purchase invoices found matching filter
                      </td>
                    </tr>
                  ) : (
                    filteredInvoices.map((inv) => {
                      const isOverdue = Number(inv.daysOverdue || 0) > 0 && Number(inv.outstandingAmount || 0) > 0.001;
                      const isSettled = Number(inv.outstandingAmount || 0) <= 0.001;

                      return (
                        <tr
                          key={inv.id || inv.invoiceNumber}
                          className={`hover:bg-emerald-50/30 transition-colors ${
                            isOverdue ? 'bg-rose-50/20' : isSettled ? 'bg-gray-50/30' : ''
                          }`}
                        >
                          <td className="py-2.5 px-3 font-bold text-gray-900 whitespace-nowrap">
                            {inv.invoiceNumber}
                          </td>
                          <td className="py-2.5 px-3 text-gray-600 font-mono text-[11px] whitespace-nowrap">
                            {inv.supplierInvoiceNumber || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-gray-600 whitespace-nowrap">
                            {formatDateDDMMYYYY(inv.invoiceDate)}
                          </td>
                          <td className="py-2.5 px-3 text-gray-600 whitespace-nowrap">
                            {formatDateDDMMYYYY(inv.dueDate)}
                          </td>
                          <td className="py-2.5 px-3 text-center text-gray-600">
                            {inv.creditDays ?? 0}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {inv.daysOverdue > 0 ? (
                              <span className="font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                                {inv.daysOverdue} d
                              </span>
                            ) : (
                              <span className="text-gray-400">0</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-medium text-gray-800">
                            {formatCurrency(inv.grandTotal)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-medium text-emerald-800">
                            {formatCurrency(inv.paidAmount)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-black text-gray-900">
                            {formatCurrency(inv.outstandingAmount)}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                inv.daysOverdue >= (slabs.aboveDays || 90)
                                  ? 'bg-rose-100 text-rose-800 border-rose-300'
                                  : inv.daysOverdue >= (slabs.slab3Min || 60)
                                  ? 'bg-orange-100 text-orange-800 border-orange-300'
                                  : inv.daysOverdue >= (slabs.slab2Min || 45)
                                  ? 'bg-amber-100 text-amber-800 border-amber-300'
                                  : inv.daysOverdue >= (slabs.slab1Min || 30)
                                  ? 'bg-blue-100 text-blue-800 border-blue-300'
                                  : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              }`}
                            >
                              {inv.agingBucket || `< ${slabs.belowDays || 30} Days`}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-gray-100 bg-gray-50 flex items-center justify-between">
          <span className="text-xs text-gray-500">
            Showing {filteredInvoices.length} of {invoices.length} invoices
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-bold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default SupplierInvoicesModal;


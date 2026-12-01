import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  Link2,
  RefreshCw,
  Search,
  ShoppingCart,
  Wrench,
} from 'lucide-react';
import { integrationService } from '../../../services/integrationService';
import { usePermission } from '../../../hooks/usePermission';

const InventoryHub = () => {
  const { t } = useTranslation(['modules', 'common']);
  const navigate = useNavigate();
  const { allowed: canCreatePo } = usePermission('PURCHASE_ORDER', 'add');

  const [activeTab, setActiveTab] = useState('stock');
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [inventoryRows, setInventoryRows] = useState([]);
  const [issueRows, setIssueRows] = useState([]);
  const [cmmsSpares, setCmmsSpares] = useState([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [availRes, issuesRes] = await Promise.all([
        integrationService.getInventoryAvailability({ limit: 100 }),
        integrationService.getInventoryIssues({ limit: 100 }),
      ]);

      setInventoryRows(Array.isArray(availRes?.items) ? availRes.items : Array.isArray(availRes) ? availRes : []);
      setIssueRows(Array.isArray(issuesRes?.items) ? issuesRes.items : Array.isArray(issuesRes) ? issuesRes : []);

      try {
        await integrationService.ensureCmmsSession();
        const spares = await integrationService.getCmmsSpares();
        setCmmsSpares(Array.isArray(spares) ? spares : []);
      } catch {
        setCmmsSpares([]);
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load ERP inventory availability.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const spareMap = useMemo(() => {
    const map = new Map();
    cmmsSpares.forEach((s) => map.set(Number(s.id), s));
    return map;
  }, [cmmsSpares]);

  const filteredStock = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventoryRows.filter((row) => {
      if (lowStockOnly && Number(row.availableQuantity ?? 0) > 5) return false;
      if (!q) return true;
      return (
        String(row.productName || '').toLowerCase().includes(q) ||
        String(row.productCode || '').toLowerCase().includes(q) ||
        String(row.hsnCode || '').toLowerCase().includes(q)
      );
    });
  }, [inventoryRows, search, lowStockOnly]);

  const filteredIssues = useMemo(() => {
    const q = search.trim().toLowerCase();
    return issueRows.filter((row) => {
      if (!q) return true;
      return (
        String(row.woNumber || '').toLowerCase().includes(q) ||
        String(row.partName || '').toLowerCase().includes(q) ||
        String(row.partCode || '').toLowerCase().includes(q) ||
        String(row.machineName || '').toLowerCase().includes(q)
      );
    });
  }, [issueRows, search]);

  return (
    <div className="space-y-6 pb-10">
      {/* Page Title */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {t('modules:inventory_hub', { defaultValue: 'Inventory & Spares' })}
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {t('modules:inventory_hub_desc', { defaultValue: 'Track net ERP stock availability, CMMS spare reservations, and maintenance spare issues.' })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          <a
            href={integrationService.buildCmmsSsoUrl('/spares')}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#073318] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0a4a24]"
          >
            <span>CMMS Spares Portal</span>
            <ArrowUpRight size={15} />
          </a>
        </div>
      </div>

      {/* Tabs + Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('stock')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${activeTab === 'stock'
              ? 'bg-[#073318] text-white'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
          >
            <Boxes size={15} />
            <span>Net Stock Availability ({inventoryRows.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('issues')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${activeTab === 'issues'
              ? 'bg-[#073318] text-white'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
          >
            <Wrench size={15} />
            <span>{t('modules:maintenance_issues', { defaultValue: 'Maintenance Spare Issues' })} ({issueRows.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'stock' && (
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(e) => setLowStockOnly(e.target.checked)}
                className="accent-amber-600"
              />
              Low stock only (&le; 5)
            </label>
          )}
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, product, or WO..."
              className="w-64 rounded-xl border border-gray-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#073318]"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Table Content */}
      {activeTab === 'stock' ? (
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-600">
                <tr>
                  <th className="px-4 py-3">Product Code</th>
                  <th className="px-4 py-3">Product Name</th>
                  <th className="px-4 py-3">UOM</th>
                  <th className="px-4 py-3 text-right">Purchased</th>
                  <th className="px-4 py-3 text-right">Sold</th>
                  <th className="px-4 py-3 text-right">Maint. Issued</th>
                  <th className="px-4 py-3 text-right">Net Available</th>
                  <th className="px-4 py-3">CMMS Spare Link</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-gray-500">Loading ERP stock availability...</td>
                  </tr>
                ) : filteredStock.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-gray-500">No inventory products match your filter.</td>
                  </tr>
                ) : (
                  filteredStock.map((item) => {
                    const linkedSpare = item.cmmsSparePartId ? spareMap.get(Number(item.cmmsSparePartId)) : null;
                    const isLow = Number(item.availableQuantity ?? 0) <= 5;
                    return (
                      <tr key={item.productId} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-gray-700">{item.productCode}</td>
                        <td className="px-4 py-3 font-medium text-gray-900">{item.productName}</td>
                        <td className="px-4 py-3 text-xs text-gray-600">{item.uom}</td>
                        <td className="px-4 py-3 text-right font-mono">{item.purchasedQuantity}</td>
                        <td className="px-4 py-3 text-right font-mono text-gray-600">{item.soldQuantity}</td>
                        <td className="px-4 py-3 text-right font-mono text-amber-700">{item.issuedQuantity}</td>
                        <td className="px-4 py-3 text-right">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${isLow ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>
                            {item.availableQuantity} {item.uom}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {item.cmmsSparePartId ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
                              <Link2 size={12} />
                              {linkedSpare?.partNumber || linkedSpare?.name || `Spare #${item.cmmsSparePartId}`}
                            </span>
                          ) : (
                            <span className="text-xs text-gray-400">ERP only</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => navigate(`/seller/masters/product-master/view/${item.productId}`)}
                              className="rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-100"
                            >
                              Details
                            </button>
                            {canCreatePo && (
                              <button
                                onClick={() =>
                                  navigate(
                                    `/seller/purchase/order/add?productCode=${encodeURIComponent(item.productCode || '')}&productName=${encodeURIComponent(item.productName || '')}&uom=${encodeURIComponent(item.uom || '')}&tax=${encodeURIComponent(item.taxRate || 18)}`,
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-[#073318] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#0a4a24]"
                              >
                                <ShoppingCart size={12} />
                                <span>PO</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
            <CheckCircle2 size={15} className="shrink-0" />
            <span>
              Maintenance spare deductions are idempotently synced per completed CMMS Work Order without posting unapproved accounting GL vouchers.
            </span>
          </div>
          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-600">
                  <tr>
                    <th className="px-4 py-3">Work Order</th>
                    <th className="px-4 py-3">Machine</th>
                    <th className="px-4 py-3">Part Code</th>
                    <th className="px-4 py-3">Part Name</th>
                    <th className="px-4 py-3 text-right">Issued Qty</th>
                    <th className="px-4 py-3 text-right">Total Cost (INR)</th>
                    <th className="px-4 py-3">Issued At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-gray-500">Loading maintenance spare issues...</td>
                    </tr>
                  ) : filteredIssues.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-gray-500">No maintenance spare issues recorded yet.</td>
                    </tr>
                  ) : (
                    filteredIssues.map((issue) => (
                      <tr key={issue.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-mono text-xs font-bold text-[#073318]">{issue.woNumber || `WO-${issue.workOrderId}`}</td>
                        <td className="px-4 py-3 text-gray-800">{issue.machineName || '-'}</td>
                        <td className="px-4 py-3 font-mono text-xs text-gray-600">{issue.partCode || '-'}</td>
                        <td className="px-4 py-3 font-medium text-gray-900">{issue.partName || '-'}</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold">{issue.quantity}</td>
                        <td className="px-4 py-3 text-right font-mono">{Number(issue.totalCost || 0).toFixed(2)}</td>
                        <td className="px-4 py-3 text-xs text-gray-500">
                          {issue.createdAt ? new Date(issue.createdAt).toLocaleString() : '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InventoryHub;


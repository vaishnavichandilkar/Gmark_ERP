import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  RefreshCw,
  ShoppingCart,
  Wrench,
  XCircle,
} from 'lucide-react';
import { integrationService } from '../../../services/integrationService';
import { usePermission } from '../../../hooks/usePermission';

const STATUS_BADGES = {
  OPEN: 'bg-slate-100 text-slate-700',
  PENDING_APPROVAL: 'bg-amber-100 text-amber-800',
  APPROVED: 'bg-blue-100 text-blue-800',
  IN_PROGRESS: 'bg-indigo-100 text-indigo-800',
  REVISION_REQUESTED: 'bg-orange-100 text-orange-800',
  COMPLETED: 'bg-emerald-100 text-emerald-800',
  CLOSED: 'bg-gray-200 text-gray-800',
  REJECTED: 'bg-rose-100 text-rose-800',
};

const WorkOrdersHub = () => {
  const { t } = useTranslation(['modules', 'common']);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const { allowed: canCreateWo } = usePermission('WORK_ORDERS', 'add');
  const { allowed: canEditWo } = usePermission('WORK_ORDERS', 'edit');
  const { allowed: canApproveWo } = usePermission('WORK_ORDERS', 'approve');
  const { allowed: canReportWo } = usePermission('WORK_ORDERS', 'report');
  const { allowed: canCreatePo } = usePermission('PURCHASE_ORDER', 'add');

  const [workOrders, setWorkOrders] = useState([]);
  const [machines, setMachines] = useState([]);
  const [cmmsUsers, setCmmsUsers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [spares, setSpares] = useState([]);
  const [poLinks, setPoLinks] = useState([]);
  const [metrics, setMetrics] = useState(null);

  const [statusTab, setStatusTab] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    machineId: '',
    priority: 'MEDIUM',
    maintenanceType: 'Corrective',
    summaryOfIssue: '',
    workInstructions: '',
    suggestedCompletionDate: '',
  });

  const [approveTarget, setApproveTarget] = useState(null);
  const [approveForm, setApproveForm] = useState({ technicianId: '', remarks: '' });

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const [completeTarget, setCompleteTarget] = useState(null);
  const [completeForm, setCompleteForm] = useState({
    completionNotes: '',
    sparePartId: '',
    partCode: '',
    partName: '',
    quantity: 1,
    unitCost: 0,
  });

  const [poTarget, setPoTarget] = useState(null);
  const [poForm, setPoForm] = useState({
    erpSupplierId: '',
    expiryDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    productId: '',
    quantity: 1,
    rate: 0,
  });

  const [busyAction, setBusyAction] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      await integrationService.ensureCmmsSession();
      const [
        woRes,
        machRes,
        userRes,
        supRes,
        invRes,
        spareRes,
        linkRes,
      ] = await Promise.allSettled([
        integrationService.getCmmsWorkOrders(),
        integrationService.getCmmsMachines(),
        integrationService.getCmmsUsers(),
        integrationService.getSuppliersWithLinks({ limit: 100 }),
        integrationService.getInventoryAvailability({ limit: 150 }),
        integrationService.getCmmsSpares(),
        integrationService.listLinks('WORK_ORDER_PO'),
      ]);

      let woList = woRes.status === 'fulfilled' && Array.isArray(woRes.value) ? woRes.value : [];
      if (woRes.status === 'rejected') {
        const proxy = await integrationService.getCmmsWorkOrdersViaErp({ limit: 100 }).catch(() => null);
        woList = Array.isArray(proxy?.data) ? proxy.data : [];
      }

      setWorkOrders(woList);
      setMachines(machRes.status === 'fulfilled' && Array.isArray(machRes.value) ? machRes.value : []);
      setCmmsUsers(userRes.status === 'fulfilled' && Array.isArray(userRes.value) ? userRes.value : []);

      const supData = supRes.status === 'fulfilled' ? supRes.value : [];
      setSuppliers(Array.isArray(supData?.items) ? supData.items : Array.isArray(supData) ? supData : []);

      const prodData = invRes.status === 'fulfilled' ? invRes.value : [];
      setProducts(Array.isArray(prodData?.items) ? prodData.items : Array.isArray(prodData) ? prodData : []);

      setSpares(spareRes.status === 'fulfilled' && Array.isArray(spareRes.value) ? spareRes.value : []);
      setPoLinks(linkRes.status === 'fulfilled' && Array.isArray(linkRes.value) ? linkRes.value : []);

      if (canReportWo) {
        const m = await integrationService.getCmmsWorkOrderMetrics().catch(() => null);
        setMetrics(m);
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to connect to CMMS Work Orders API.');
    } finally {
      setLoading(false);
    }
  }, [canReportWo]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (searchParams.get('create') === '1' && canCreateWo) {
      setShowCreateModal(true);
      const next = new URLSearchParams(searchParams);
      next.delete('create');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, canCreateWo]);

  const poByWoId = useMemo(() => {
    const map = new Map();
    poLinks.forEach((link) => {
      map.set(Number(link.cmmsEntityId), link);
    });
    return map;
  }, [poLinks]);

  const filteredWos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workOrders.filter((wo) => {
      if (statusTab !== 'ALL' && wo.status !== statusTab) return false;
      if (!q) return true;
      return (
        String(wo.workOrderNumber || '').toLowerCase().includes(q) ||
        String(wo.summaryOfIssue || wo.problemDescription || '').toLowerCase().includes(q) ||
        String(wo.machine?.name || '').toLowerCase().includes(q)
      );
    });
  }, [workOrders, statusTab, search]);

  const handleCreateWo = async (e) => {
    e.preventDefault();
    if (!createForm.machineId || !createForm.summaryOfIssue.trim()) return;
    setBusyAction(true);
    setError('');
    try {
      const created = await integrationService.createCmmsWorkOrder({
        machineId: Number(createForm.machineId),
        priority: createForm.priority,
        maintenanceType: createForm.maintenanceType,
        summaryOfIssue: createForm.summaryOfIssue.trim(),
        problemDescription: createForm.summaryOfIssue.trim(),
        workInstructions: createForm.workInstructions.trim() || undefined,
        suggestedCompletionDate: createForm.suggestedCompletionDate || undefined,
      });
      setNotice(`Work Order ${created?.workOrderNumber || created?.id} created.`);
      setShowCreateModal(false);
      setCreateForm({
        machineId: '',
        priority: 'MEDIUM',
        maintenanceType: 'Corrective',
        summaryOfIssue: '',
        workInstructions: '',
        suggestedCompletionDate: '',
      });
      await loadAll();
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to create Work Order.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleApproveWo = async (e) => {
    e.preventDefault();
    if (!approveTarget || !approveForm.technicianId) return;
    setBusyAction(true);
    setError('');
    try {
      await integrationService.approveCmmsWorkOrder(approveTarget.id, {
        technicianId: Number(approveForm.technicianId),
        remarks: approveForm.remarks.trim() || undefined,
      });
      setNotice(`Work Order ${approveTarget.workOrderNumber || approveTarget.id} approved.`);
      setApproveTarget(null);
      await loadAll();
    } catch (err) {
      setError(err?.response?.data?.message || 'Approval failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleRejectWo = async (e) => {
    e.preventDefault();
    if (!rejectTarget || !rejectReason.trim()) return;
    setBusyAction(true);
    setError('');
    try {
      await integrationService.rejectCmmsWorkOrder(rejectTarget.id, rejectReason.trim());
      setNotice(`Work Order ${rejectTarget.workOrderNumber || rejectTarget.id} rejected.`);
      setRejectTarget(null);
      setRejectReason('');
      await loadAll();
    } catch (err) {
      setError(err?.response?.data?.message || 'Rejection failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCompleteWo = async (e) => {
    e.preventDefault();
    if (!completeTarget || !completeForm.completionNotes.trim()) return;
    setBusyAction(true);
    setError('');
    try {
      const sparePartsUsed = completeForm.partName
        ? [
            {
              ...(completeForm.sparePartId ? { sparePartId: Number(completeForm.sparePartId) } : {}),
              partCode: completeForm.partCode || undefined,
              partName: completeForm.partName,
              quantity: Number(completeForm.quantity || 1),
              unitCost: Number(completeForm.unitCost || 0),
            },
          ]
        : [];

      await integrationService.completeCmmsWorkOrder(completeTarget.id, {
        completionNotes: completeForm.completionNotes.trim(),
        sparePartsUsed,
      });
      setNotice(`Work Order ${completeTarget.workOrderNumber || completeTarget.id} completed and synced cleanly.`);
      setCompleteTarget(null);
      await loadAll();
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to complete Work Order.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCloseWo = async (wo) => {
    setBusyAction(true);
    setError('');
    try {
      await integrationService.closeCmmsWorkOrder(wo.id);
      setNotice(`Work Order ${wo.workOrderNumber || wo.id} closed.`);
      await loadAll();
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to close Work Order.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreatePoForWo = async (e) => {
    e.preventDefault();
    if (!poTarget || !poForm.erpSupplierId || !poForm.productId) return;
    const selectedProduct = products.find((p) => String(p.productId) === String(poForm.productId));
    if (!selectedProduct) return;

    setBusyAction(true);
    setError('');
    try {
      const po = await integrationService.createPurchaseOrderForWorkOrder(poTarget.id, {
        erpSupplierId: Number(poForm.erpSupplierId),
        expiryDate: poForm.expiryDate,
        creditDays: 30,
        items: [
          {
            productId: Number(selectedProduct.productId),
            productCode: selectedProduct.productCode,
            productName: selectedProduct.productName,
            hsnCode: selectedProduct.hsnCode || '8483',
            quantity: Number(poForm.quantity || 1),
            rate: Number(poForm.rate || selectedProduct.lastPurchaseRate || 0),
            uom: selectedProduct.uom || 'PCS',
            taxPercent: Number(selectedProduct.taxRate || 18),
          },
        ],
      });
      setNotice(`ERP Purchase Order ${po?.poNumber || po?.id || ''} created for ${poTarget.workOrderNumber}.`);
      setPoTarget(null);
      await loadAll();
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to create ERP Purchase Order for Work Order.');
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {t('modules:maintenance_hub', { defaultValue: 'Maintenance & Work Orders' })}
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {t('modules:maintenance_hub_desc', { defaultValue: 'Create, approve, procure spares for, and complete industrial maintenance work orders.' })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          {canCreateWo && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#073318] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0a4a24]"
            >
              <Plus size={16} />
              <span>{t('modules:create_wo', { defaultValue: 'New Work Order' })}</span>
            </button>
          )}
          <a
            href={integrationService.buildCmmsSsoUrl('/work-orders')}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <span>Full 9-Tab Editor</span>
            <ArrowUpRight size={15} />
          </a>
        </div>
      </div>

      {/* Historical Reporting Summary (Gated by WORK_ORDERS report permission) */}
      {canReportWo && metrics && (
        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-xs sm:grid-cols-4">
          <div>
            <p className="flex items-center gap-1 text-xs font-semibold text-gray-500">
              <BarChart3 size={13} /> Total Historical WOs
            </p>
            <p className="mt-1 text-xl font-bold text-gray-900">{metrics.totalWorkOrders ?? workOrders.length}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500">Completed / Closed</p>
            <p className="mt-1 text-xl font-bold text-emerald-700">{metrics.completedCount ?? '-'}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500">Breakdown Maintenance</p>
            <p className="mt-1 text-xl font-bold text-rose-700">{metrics.breakdownCount ?? '-'}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500">Preventive Compliance</p>
            <p className="mt-1 text-xl font-bold text-blue-700">
              {metrics.preventiveComplianceRate !== undefined ? `${metrics.preventiveComplianceRate}%` : '-'}
            </p>
          </div>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 size={16} />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {['ALL', 'OPEN', 'PENDING_APPROVAL', 'APPROVED', 'IN_PROGRESS', 'COMPLETED', 'CLOSED'].map((tab) => (
            <button
              key={tab}
              onClick={() => setStatusTab(tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${statusTab === tab
                ? 'bg-[#073318] text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
            >
              {tab.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search WO number, machine, issue..."
          className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-[#073318] lg:w-64"
        />
      </div>

      {/* Work Orders Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-600">
              <tr>
                <th className="px-4 py-3">WO Number</th>
                <th className="px-4 py-3">Machine</th>
                <th className="px-4 py-3">Summary</th>
                <th className="px-4 py-3">Priority / Type</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Linked ERP PO</th>
                <th className="px-4 py-3 text-right">Workflow Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-gray-500">Loading Work Orders...</td>
                </tr>
              ) : filteredWos.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-gray-500">No work orders match this filter.</td>
                </tr>
              ) : (
                filteredWos.map((wo) => {
                  const linkedPo = poByWoId.get(Number(wo.id));
                  const canCompleteStatus = wo.status === 'APPROVED' || wo.status === 'IN_PROGRESS' || wo.status === 'OPEN';
                  return (
                    <tr key={wo.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-[#073318]">
                        {wo.workOrderNumber || `WO-${wo.id}`}
                      </td>
                      <td className="px-4 py-3 text-gray-800">{wo.machine?.name || `Machine #${wo.machineId || '-'}`}</td>
                      <td className="px-4 py-3 max-w-xs truncate text-gray-700">
                        {wo.summaryOfIssue || wo.problemDescription || wo.title || '-'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="font-semibold text-gray-800">{wo.priority || 'MEDIUM'}</span>
                        <span className="block text-gray-500">{wo.maintenanceType || 'General'}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_BADGES[wo.status] || 'bg-gray-100 text-gray-700'}`}>
                          {wo.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {linkedPo ? (
                          <button
                            onClick={() => navigate(`/seller/purchase/order/view/${linkedPo.erpEntityId}`)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            <span>{linkedPo.externalCode || `PO #${linkedPo.erpEntityId}`}</span>
                            <ArrowUpRight size={12} />
                          </button>
                        ) : (
                          <span className="text-xs text-gray-400">None</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {canApproveWo && (wo.status === 'PENDING_APPROVAL' || wo.status === 'OPEN') && (
                            <>
                              <button
                                onClick={() => {
                                  setApproveTarget(wo);
                                  setApproveForm({
                                    technicianId: String(wo.assignedTechnicianId || cmmsUsers[0]?.id || ''),
                                    remarks: '',
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                              >
                                <ClipboardCheck size={12} />
                                <span>{t('modules:approve_wo', { defaultValue: 'Approve' })}</span>
                              </button>
                              <button
                                onClick={() => {
                                  setRejectTarget(wo);
                                  setRejectReason('');
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                              >
                                <XCircle size={12} />
                                <span>{t('modules:reject_wo', { defaultValue: 'Reject' })}</span>
                              </button>
                            </>
                          )}

                          {canCreatePo && wo.status !== 'CLOSED' && wo.status !== 'REJECTED' && (
                            <button
                              onClick={() => {
                                setPoTarget(wo);
                                setPoForm({
                                  erpSupplierId: String(suppliers[0]?.id || ''),
                                  expiryDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
                                  productId: String(products[0]?.productId || ''),
                                  quantity: 1,
                                  rate: Number(products[0]?.lastPurchaseRate || 0),
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                            >
                              <ShoppingCart size={12} />
                              <span>{t('modules:create_po_for_wo', { defaultValue: 'Raise ERP PO' })}</span>
                            </button>
                          )}

                          {canEditWo && canCompleteStatus && (
                            <button
                              onClick={() => {
                                setCompleteTarget(wo);
                                setCompleteForm({
                                  completionNotes: '',
                                  sparePartId: '',
                                  partCode: '',
                                  partName: '',
                                  quantity: 1,
                                  unitCost: 0,
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#073318] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#0a4a24]"
                            >
                              <Wrench size={12} />
                              <span>{t('modules:complete_wo', { defaultValue: 'Complete' })}</span>
                            </button>
                          )}

                          {canEditWo && wo.status === 'COMPLETED' && (
                            <button
                              disabled={busyAction}
                              onClick={() => handleCloseWo(wo)}
                              className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-100"
                            >
                              {t('modules:close_wo', { defaultValue: 'Close' })}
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

      {/* Create Work Order Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-gray-900">Create Work Order</h3>
            <form onSubmit={handleCreateWo} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700">Machine *</label>
                <select
                  required
                  value={createForm.machineId}
                  onChange={(e) => setCreateForm((p) => ({ ...p, machineId: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                >
                  <option value="">Select Machine...</option>
                  {machines.map((m) => (
                    <option key={m.id} value={m.id}>{m.name} {m.code ? `(${m.code})` : ''}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">Priority</label>
                  <select
                    value={createForm.priority}
                    onChange={(e) => setCreateForm((p) => ({ ...p, priority: e.target.value }))}
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                  >
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                    <option value="EMERGENCY">EMERGENCY</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">Maintenance Type</label>
                  <select
                    value={createForm.maintenanceType}
                    onChange={(e) => setCreateForm((p) => ({ ...p, maintenanceType: e.target.value }))}
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                  >
                    <option value="Corrective">Corrective</option>
                    <option value="Breakdown">Breakdown</option>
                    <option value="Preventive">Preventive</option>
                    <option value="Inspection">Inspection</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700">Summary of Issue *</label>
                <textarea
                  required
                  rows={2}
                  value={createForm.summaryOfIssue}
                  onChange={(e) => setCreateForm((p) => ({ ...p, summaryOfIssue: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">Target Completion Date</label>
                  <input
                    type="date"
                    value={createForm.suggestedCompletionDate}
                    onChange={(e) => setCreateForm((p) => ({ ...p, suggestedCompletionDate: e.target.value }))}
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreateModal(false)} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700">Cancel</button>
                <button type="submit" disabled={busyAction} className="rounded-xl bg-[#073318] px-4 py-2 text-sm font-semibold text-white">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Approve Modal */}
      {approveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-gray-900">Approve {approveTarget.workOrderNumber}</h3>
            <form onSubmit={handleApproveWo} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700">Assign Technician *</label>
                <select
                  required
                  value={approveForm.technicianId}
                  onChange={(e) => setApproveForm((p) => ({ ...p, technicianId: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                >
                  <option value="">Select technician...</option>
                  {cmmsUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.firstName ? `${u.firstName} ${u.lastName || ''}`.trim() : u.username || u.email}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700">Approval Remarks</label>
                <textarea
                  rows={2}
                  value={approveForm.remarks}
                  onChange={(e) => setApproveForm((p) => ({ ...p, remarks: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setApproveTarget(null)} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold">Cancel</button>
                <button type="submit" disabled={busyAction} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white">Approve &amp; Assign</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-gray-900">Reject {rejectTarget.workOrderNumber}</h3>
            <form onSubmit={handleRejectWo} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700">Rejection Reason *</label>
                <textarea
                  required
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRejectTarget(null)} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold">Cancel</button>
                <button type="submit" disabled={busyAction} className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white">Reject Work Order</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Complete Work Order + Spare Consumption Sync Modal */}
      {completeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-gray-900">Complete {completeTarget.workOrderNumber}</h3>
            <p className="mt-1 text-xs text-gray-500">
              {completeTarget.status === 'OPEN'
                ? 'Approve this Work Order before issuing spares, or complete without spare consumption.'
                : 'Consumed spares will be deducted idempotently from ERP inventory availability.'}
            </p>
            <form onSubmit={handleCompleteWo} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700">Completion Notes *</label>
                <textarea
                  required
                  rows={2}
                  value={completeForm.completionNotes}
                  onChange={(e) => setCompleteForm((p) => ({ ...p, completionNotes: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
              {completeTarget.status !== 'OPEN' && (
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 space-y-3">
                  <label className="block text-xs font-bold text-gray-700">Spare Part Consumed (Optional)</label>
                  <select
                    value={completeForm.sparePartId}
                    onChange={(e) => {
                      const spare = spares.find((s) => String(s.id) === e.target.value);
                      setCompleteForm((p) => ({
                        ...p,
                        sparePartId: e.target.value,
                        partCode: spare?.partNumber || spare?.partCode || '',
                        partName: spare?.name || '',
                        unitCost: Number(spare?.cost || 0),
                      }));
                    }}
                    className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">No spare consumed...</option>
                    {spares.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.partNumber || s.partCode || `SP-${s.id}`}) — In Stock: {s.inStock ?? 0}
                      </option>
                    ))}
                  </select>
                  {completeForm.partName && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-gray-600">Quantity</label>
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={completeForm.quantity}
                          onChange={(e) => setCompleteForm((p) => ({ ...p, quantity: e.target.value }))}
                          className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-gray-600">Unit Cost (INR)</label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={completeForm.unitCost}
                          onChange={(e) => setCompleteForm((p) => ({ ...p, unitCost: e.target.value }))}
                          className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCompleteTarget(null)} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold">Cancel</button>
                <button type="submit" disabled={busyAction} className="rounded-xl bg-[#073318] px-4 py-2 text-sm font-semibold text-white">Complete &amp; Sync</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Raise ERP Purchase Order Modal */}
      {poTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">Raise ERP PO for {poTarget.workOrderNumber}</h3>
              <button
                type="button"
                onClick={() => navigate(`/seller/purchase/order/add?workOrderId=${poTarget.id}&supplierId=${poForm.erpSupplierId || ''}`)}
                className="text-xs font-semibold text-[#073318] hover:underline"
              >
                Open Full ERP PO Form &rarr;
              </button>
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Select a verified SUNDRY_CREDITORS vendor and ERP product to raise an integrated Purchase Order.
            </p>
            <form onSubmit={handleCreatePoForWo} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700">ERP Supplier (SUNDRY_CREDITORS) *</label>
                <select
                  required
                  value={poForm.erpSupplierId}
                  onChange={(e) => setPoForm((p) => ({ ...p, erpSupplierId: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                >
                  <option value="">Select Supplier...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.accountName} {s.supplierCode ? `(${s.supplierCode})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700">ERP Product *</label>
                <select
                  required
                  value={poForm.productId}
                  onChange={(e) => {
                    const pr = products.find((p) => String(p.productId) === e.target.value);
                    setPoForm((prev) => ({
                      ...prev,
                      productId: e.target.value,
                      rate: Number(pr?.lastPurchaseRate || prev.rate || 0),
                    }));
                  }}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                >
                  <option value="">Select Product...</option>
                  {products.map((p) => (
                    <option key={p.productId} value={p.productId}>
                      {p.productName} ({p.productCode}) — Avail: {p.availableQuantity} {p.uom}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">Qty *</label>
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="any"
                    value={poForm.quantity}
                    onChange={(e) => setPoForm((p) => ({ ...p, quantity: e.target.value }))}
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">Rate (INR) *</label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="any"
                    value={poForm.rate}
                    onChange={(e) => setPoForm((p) => ({ ...p, rate: e.target.value }))}
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">Expiry Date *</label>
                  <input
                    required
                    type="date"
                    value={poForm.expiryDate}
                    onChange={(e) => setPoForm((p) => ({ ...p, expiryDate: e.target.value }))}
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPoTarget(null)} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold">Cancel</button>
                <button type="submit" disabled={busyAction} className="rounded-xl bg-[#073318] px-4 py-2 text-sm font-semibold text-white">Create ERP PO</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default WorkOrdersHub;


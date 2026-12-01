import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import { integrationService } from '../../../services/integrationService';
import { usePermission } from '../../../hooks/usePermission';

const IotScadaHub = () => {
  const { t } = useTranslation(['modules', 'common']);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { allowed: canCreateWo } = usePermission('WORK_ORDERS', 'add');

  const [devices, setDevices] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [machines, setMachines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [woModalAlert, setWoModalAlert] = useState(null);
  const [woForm, setWoForm] = useState({
    machineId: '',
    priority: 'HIGH',
    maintenanceType: 'Corrective',
    problemDescription: '',
    workInstructions: '',
  });
  const [submittingWo, setSubmittingWo] = useState(false);

  const loadIot = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      await integrationService.ensureCmmsSession();
      const [devRes, alertRes, machRes] = await Promise.allSettled([
        integrationService.getCmmsDevices(),
        integrationService.getCmmsAlerts(),
        integrationService.getCmmsMachines(),
      ]);

      let devList = devRes.status === 'fulfilled' && Array.isArray(devRes.value) ? devRes.value : [];
      let alertList = alertRes.status === 'fulfilled' && Array.isArray(alertRes.value) ? alertRes.value : [];

      if (devRes.status === 'rejected') {
        const proxyDev = await integrationService.getCmmsDevicesViaErp().catch(() => []);
        devList = Array.isArray(proxyDev?.data) ? proxyDev.data : Array.isArray(proxyDev) ? proxyDev : [];
      }
      if (alertRes.status === 'rejected') {
        const proxyAlert = await integrationService.getCmmsAlertsViaErp().catch(() => []);
        alertList = Array.isArray(proxyAlert?.data) ? proxyAlert.data : Array.isArray(proxyAlert) ? proxyAlert : [];
      }

      setDevices(devList);
      setAlerts(alertList);
      setMachines(machRes.status === 'fulfilled' && Array.isArray(machRes.value) ? machRes.value : []);
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to connect to IoT & SCADA service.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIot();
  }, [loadIot]);

  const openRaiseWoModal = useCallback(
    (alertItem) => {
      const matchedDevice = devices.find((d) => Number(d.id) === Number(alertItem?.deviceId));
      const matchedMachineId = matchedDevice?.machineId || alertItem?.machineId || machines[0]?.id || '';
      setWoModalAlert(alertItem);
      setWoForm({
        machineId: String(matchedMachineId),
        priority: alertItem?.severity === 'CRITICAL' ? 'EMERGENCY' : 'HIGH',
        maintenanceType: 'Corrective',
        problemDescription: alertItem?.message || alertItem?.title || 'IoT Telemetry Fault Alert',
        workInstructions: `Triggered from IoT Alert #${alertItem?.id || ''} (${matchedDevice?.deviceId || matchedDevice?.name || 'IoT Device'})`,
      });
    },
    [devices, machines],
  );

  useEffect(() => {
    const alertId = searchParams.get('alertId');
    if (alertId && alerts.length > 0 && canCreateWo) {
      const target = alerts.find((a) => String(a.id) === String(alertId));
      if (target) {
        openRaiseWoModal(target);
        const next = new URLSearchParams(searchParams);
        next.delete('alertId');
        setSearchParams(next, { replace: true });
      }
    }
  }, [searchParams, setSearchParams, alerts, canCreateWo, openRaiseWoModal]);

  const filteredDevices = useMemo(() => {
    if (statusFilter === 'ALL') return devices;
    return devices.filter((d) => String(d.status || '').toUpperCase() === statusFilter);
  }, [devices, statusFilter]);

  const handleRaiseWoSubmit = async (e) => {
    e.preventDefault();
    if (!woForm.machineId || !woForm.problemDescription.trim()) return;
    setSubmittingWo(true);
    setError('');
    try {
      const created = await integrationService.createCmmsWorkOrderViaErp({
        machineId: Number(woForm.machineId),
        priority: woForm.priority,
        maintenanceType: woForm.maintenanceType,
        problemDescription: woForm.problemDescription.trim(),
        workInstructions: woForm.workInstructions.trim() || undefined,
      });
      setNotice(`Work Order ${created?.workOrderNumber || created?.id || ''} created cleanly from IoT alert.`);
      setWoModalAlert(null);
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to raise Work Order from IoT alert.');
    } finally {
      setSubmittingWo(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {t('modules:iot_scada', { defaultValue: 'IoT & SCADA Monitoring' })}
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {t('modules:iot_scada_desc', { defaultValue: 'Monitor industrial PLC/IoT connectivity, telemetry health, and fault alarms.' })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={loadIot}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          <a
            href={integrationService.buildCmmsSsoUrl('/live-telemetry')}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#073318] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0a4a24]"
          >
            <span>Live Telemetry & 3D SCADA</span>
            <ArrowUpRight size={15} />
          </a>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} />
            <span>{notice}</span>
          </div>
          <button
            onClick={() => navigate('/seller/maintenance/work-orders')}
            className="font-semibold underline"
          >
            View Work Orders &rarr;
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Active Alerts Section */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
            <AlertTriangle size={18} className="text-rose-600" />
            <span>Industrial Fault & Threshold Alerts ({alerts.length})</span>
          </h2>
        </div>
        {alerts.length === 0 ? (
          <p className="text-sm text-gray-500">No IoT fault alerts triggered.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {alerts.slice(0, 8).map((alert) => (
              <div
                key={alert.id}
                className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 ${alert.acknowledged ? 'border-gray-200 bg-gray-50' : 'border-rose-200 bg-rose-50/40'}`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${alert.severity === 'CRITICAL' ? 'bg-rose-600 text-white' : 'bg-amber-100 text-amber-800'}`}>
                      {alert.severity || 'ALERT'}
                    </span>
                    <span className="text-xs text-gray-500">
                      {alert.createdAt ? new Date(alert.createdAt).toLocaleString() : ''}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-gray-900">{alert.message || alert.title}</p>
                </div>
                {canCreateWo && (
                  <button
                    onClick={() => openRaiseWoModal(alert)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#073318] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0a4a24]"
                  >
                    <Wrench size={12} />
                    <span>{t('modules:raise_work_order', { defaultValue: 'Raise Work Order' })}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Connected Devices Grid */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
            <Cpu size={18} className="text-emerald-700" />
            <span>PLC & IoT Devices ({devices.length})</span>
          </h2>
          <div className="flex items-center gap-1.5">
            {['ALL', 'ONLINE', 'OFFLINE'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${statusFilter === st ? 'bg-[#073318] text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredDevices.length === 0 ? (
            <p className="text-sm text-gray-500">No IoT devices match this filter.</p>
          ) : (
            filteredDevices.map((dev) => {
              const isOnline = String(dev.status || '').toUpperCase() === 'ONLINE';
              return (
                <div key={dev.id} className="rounded-xl border border-gray-200 p-4 hover:border-emerald-300 transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-gray-900">{dev.name || dev.deviceId}</p>
                      <p className="font-mono text-xs text-gray-500">{dev.deviceId} &bull; {dev.type || 'PLC'}</p>
                    </div>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${isOnline ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'}`}>
                      <Activity size={11} />
                      {dev.status || 'OFFLINE'}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3 text-xs">
                    <span className="text-gray-500">
                      {dev.machine?.name ? `Machine: ${dev.machine.name}` : 'Unlinked / Standalone Device'}
                    </span>
                    <a
                      href={integrationService.buildCmmsSsoUrl(`/devices/${dev.id}/live`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#073318] hover:underline"
                    >
                      SCADA View &rarr;
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Raise Work Order Modal */}
      {woModalAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-gray-900">Raise Maintenance Work Order</h3>
            <p className="mt-1 text-xs text-gray-500">
              Creates a CMMS Work Order linked to the selected machine for fault inspection & spare allocation.
            </p>
            <form onSubmit={handleRaiseWoSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700">Target Machine *</label>
                <select
                  required
                  value={woForm.machineId}
                  onChange={(e) => setWoForm((p) => ({ ...p, machineId: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#073318]"
                >
                  <option value="">Select Machine...</option>
                  {machines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.code ? `(${m.code})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">Priority</label>
                  <select
                    value={woForm.priority}
                    onChange={(e) => setWoForm((p) => ({ ...p, priority: e.target.value }))}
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
                    value={woForm.maintenanceType}
                    onChange={(e) => setWoForm((p) => ({ ...p, maintenanceType: e.target.value }))}
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                  >
                    <option value="Corrective">Corrective</option>
                    <option value="Breakdown">Breakdown</option>
                    <option value="Inspection">Inspection</option>
                    <option value="Preventive">Preventive</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700">Problem Description *</label>
                <textarea
                  required
                  rows={2}
                  value={woForm.problemDescription}
                  onChange={(e) => setWoForm((p) => ({ ...p, problemDescription: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#073318]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700">Instructions</label>
                <textarea
                  rows={2}
                  value={woForm.workInstructions}
                  onChange={(e) => setWoForm((p) => ({ ...p, workInstructions: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#073318]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWoModalAlert(null)}
                  className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingWo}
                  className="rounded-xl bg-[#073318] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0a4a24] disabled:opacity-50"
                >
                  {submittingWo ? 'Creating...' : 'Create Work Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default IotScadaHub;


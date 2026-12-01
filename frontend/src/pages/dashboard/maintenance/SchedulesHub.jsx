import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Play,
  RefreshCw,
} from 'lucide-react';
import { integrationService } from '../../../services/integrationService';
import { usePermission } from '../../../hooks/usePermission';

const SchedulesHub = () => {
  const { t } = useTranslation(['modules', 'common']);
  const { allowed: canTriggerWo } = usePermission('WORK_ORDERS', 'add');

  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [triggeringId, setTriggeringId] = useState(null);

  const loadSchedules = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      await integrationService.ensureCmmsSession();
      const rows = await integrationService.getCmmsSchedules();
      setSchedules(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to connect to CMMS Preventive Maintenance schedules.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSchedules();
  }, [loadSchedules]);

  const handleTrigger = async (id) => {
    setTriggeringId(id);
    setNotice('');
    setError('');
    try {
      const wo = await integrationService.triggerCmmsSchedule(id);
      setNotice(`Triggered Work Order ${wo?.workOrderNumber || wo?.id || ''} successfully.`);
      await loadSchedules();
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to trigger Work Order from schedule.');
    } finally {
      setTriggeringId(null);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {t('modules:preventive_schedules', { defaultValue: 'Preventive Maintenance Schedules' })}
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {t('modules:preventive_schedules_desc', { defaultValue: 'Monitor recurring maintenance checklists and trigger scheduled work orders.' })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadSchedules}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          <a
            href={integrationService.buildCmmsSsoUrl('/schedules')}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#073318] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0a4a24]"
          >
            <span>Open Schedule Builder</span>
            <ArrowUpRight size={15} />
          </a>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 size={16} />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-600">
              <tr>
                <th className="px-4 py-3">Schedule</th>
                <th className="px-4 py-3">Machine</th>
                <th className="px-4 py-3">Frequency</th>
                <th className="px-4 py-3">Next Due Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-gray-500">Loading preventive schedules...</td>
                </tr>
              ) : schedules.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-gray-500">
                    <div className="mx-auto flex flex-col items-center gap-2">
                      <CalendarClock size={24} className="text-gray-400" />
                      <span>No preventive maintenance schedules found.</span>
                    </div>
                  </td>
                </tr>
              ) : (
                schedules.map((sch) => (
                  <tr key={sch.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-gray-900">{sch.title || sch.name || `Schedule #${sch.id}`}</p>
                      <p className="text-xs text-gray-500">{sch.summary || sch.description || ''}</p>
                    </td>
                    <td className="px-4 py-3 text-gray-700">{sch.machine?.name || `Machine #${sch.machineId || '-'}`}</td>
                    <td className="px-4 py-3 text-xs font-semibold uppercase text-gray-600">{sch.frequency || 'CUSTOM'}</td>
                    <td className="px-4 py-3 text-xs text-gray-600">
                      {sch.nextDueDate ? new Date(sch.nextDueDate).toLocaleDateString() : '-'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${sch.isActive === false ? 'bg-gray-100 text-gray-600' : 'bg-emerald-100 text-emerald-800'}`}>
                        {sch.isActive === false ? 'PAUSED' : 'ACTIVE'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canTriggerWo && (
                        <button
                          onClick={() => handleTrigger(sch.id)}
                          disabled={triggeringId === sch.id}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#073318] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0a4a24] disabled:opacity-50"
                        >
                          <Play size={12} />
                          <span>{triggeringId === sch.id ? 'Starting...' : t('modules:trigger_pm', { defaultValue: 'Trigger WO' })}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default SchedulesHub;


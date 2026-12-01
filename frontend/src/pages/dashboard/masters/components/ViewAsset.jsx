import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Cpu, ExternalLink, Link2, RefreshCw, Wrench } from 'lucide-react';
import { integrationService } from '../../../../services/integrationService';

const InfoTableRow = ({ label1, value1, label2, value2, noBorder }) => (
    <div className={`flex flex-col sm:flex-row border-[#E5E7EB] ${noBorder ? '' : 'border-b'}`}>
        <div className="sm:w-1/4 py-3.5 px-4 md:px-6 text-[13px] font-bold text-[#6B7280] border-r border-b sm:border-b-0 border-[#E5E7EB] bg-white">
            {label1}
        </div>
        <div className="sm:w-1/4 py-3.5 px-4 md:px-6 text-[13px] font-medium text-[#111827] border-r border-b sm:border-b-0 border-[#E5E7EB] bg-white">
            {value1 || '-'}
        </div>
        <div className="sm:w-1/4 py-3.5 px-4 md:px-6 text-[13px] font-bold text-[#6B7280] border-r border-b sm:border-b-0 border-[#E5E7EB] bg-white">
            {label2}
        </div>
        <div className="sm:w-1/4 py-3.5 px-4 md:px-6 text-[13px] font-medium text-[#111827] bg-white">
            {value2 || '-'}
        </div>
    </div>
);

const SectionHeading = ({ title }) => (
    <div className="py-4 px-4 md:px-6 border-b border-[#E5E7EB] bg-white">
        <h3 className="text-[16px] font-bold text-[#111827]">{title}</h3>
    </div>
);

const ViewAsset = ({ initialData, onBack, onEdit }) => {
    const data = initialData || {};
    const assetType = data.assetType || 'Tangible';
    const isIntangible = assetType === 'Intangible';
    const statusUpper = String(data.status || 'ACTIVE').toUpperCase();

    const [cmmsLoading, setCmmsLoading] = useState(false);
    const [cmmsError, setCmmsError] = useState('');
    const [linkedMachine, setLinkedMachine] = useState(null);
    const [machines, setMachines] = useState([]);
    const [selectedMachineId, setSelectedMachineId] = useState('');
    const [linkedDevices, setLinkedDevices] = useState([]);
    const [machineWorkOrders, setMachineWorkOrders] = useState([]);
    const [linking, setLinking] = useState(false);

    const loadCmmsContext = useCallback(async () => {
        if (!data?.id) return;
        setCmmsLoading(true);
        setCmmsError('');
        try {
            const links = await integrationService.listLinks('ASSET_MACHINE').catch(() => []);
            const currentLink = links.find((l) => Number(l.erpEntityId) === Number(data.id));

            await integrationService.ensureCmmsSession();
            const [machList, devList, woList] = await Promise.all([
                integrationService.getCmmsMachines().catch(() => []),
                integrationService.getCmmsDevices().catch(() => []),
                integrationService.getCmmsWorkOrders().catch(() => []),
            ]);

            setMachines(Array.isArray(machList) ? machList : []);
            const matchedMachine = currentLink
                ? (machList || []).find((m) => Number(m.id) === Number(currentLink.cmmsEntityId))
                : (machList || []).find((m) => Number(m.erpAssetId) === Number(data.id));

            setLinkedMachine(matchedMachine || null);
            setSelectedMachineId(matchedMachine ? String(matchedMachine.id) : '');

            if (matchedMachine) {
                setLinkedDevices((devList || []).filter((d) => Number(d.machineId) === Number(matchedMachine.id)));
                setMachineWorkOrders((woList || []).filter((w) => Number(w.machineId) === Number(matchedMachine.id)).slice(0, 5));
            } else {
                setLinkedDevices([]);
                setMachineWorkOrders([]);
            }
        } catch {
            setCmmsError('CMMS / IoT service unreachable right now.');
        } finally {
            setCmmsLoading(false);
        }
    }, [data?.id]);

    useEffect(() => {
        loadCmmsContext();
    }, [loadCmmsContext]);

    const handleLinkMachine = async () => {
        if (!selectedMachineId || !data?.id) return;
        setLinking(true);
        setCmmsError('');
        try {
            await integrationService.ensureCmmsSession();
            await integrationService.linkMachineToAsset(Number(selectedMachineId), Number(data.id));
            await integrationService.upsertLink({
                entityType: 'ASSET_MACHINE',
                erpEntityId: Number(data.id),
                cmmsEntityId: Number(selectedMachineId),
                externalCode: data.assetName,
            }).catch(() => null);
            await loadCmmsContext();
        } catch (err) {
            setCmmsError(err?.response?.data?.message || 'Failed to link CMMS Machine to AssetMaster.');
        } finally {
            setLinking(false);
        }
    };

    const costCentreDisplay = data.costCentre
        ? data.costCentre.prefix
            ? `${data.costCentre.prefix} - ${data.costCentre.costCentreName}`
            : data.costCentre.costCentreName
        : '-';

    const ownerDisplay = data.owner
        ? data.owner.employeeCode
            ? `${data.owner.name} (${data.owner.employeeCode})`
            : data.owner.name
        : '-';

    const uomDisplay = data.uom
        ? data.uom.gst_uom && data.uom.unit_name
            ? `${data.uom.gst_uom} - ${data.uom.unit_name}`
            : data.uom.gst_uom || data.uom.unit_name
        : '-';

    return (
        <div className="flex flex-col w-full h-full animate-in fade-in duration-300">
            <div className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-[0_4px_20px_rgba(0,0,0,0.03)] flex flex-col w-full animate-in fade-in slide-in-from-left-2 duration-300 overflow-hidden">
                {/* Header */}
                <div className="flex justify-between items-center px-6 py-5 border-b border-[#E5E7EB]">
                    <h2 className="text-[18px] md:text-[20px] font-bold text-[#111827]">View Asset</h2>
                    <div className="flex items-center gap-3">
                        {onEdit && (
                            <button
                                type="button"
                                onClick={() => onEdit(data)}
                                className="px-6 h-[40px] bg-[#073318] text-white rounded-[8px] text-[14px] font-semibold hover:bg-[#04200f] transition-colors shadow-sm flex items-center justify-center"
                            >
                                Edit Asset
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onBack}
                            className="px-6 h-[40px] bg-white border border-[#E5E7EB] text-[#4B5563] rounded-[8px] text-[14px] font-semibold hover:bg-gray-50 transition-colors shadow-sm flex items-center justify-center gap-2"
                        >
                            <ArrowLeft size={16} />
                            Back
                        </button>
                    </div>
                </div>

                {/* Body */}
                <div className="p-6 md:p-8 flex flex-col gap-6">
                    {/* Summary Banner */}
                    <div>
                        <h1 className="text-[26px] md:text-[30px] font-bold text-[#111827] mb-2">
                            {data.assetName || '-'}
                        </h1>
                        <div className="flex flex-wrap gap-2">
                            <div
                                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[100px] text-[13px] font-bold ${
                                    statusUpper === 'ACTIVE'
                                        ? 'bg-[#ECFDF5] text-[#059669]'
                                        : 'bg-[#FEF2F2] text-[#DC2626]'
                                }`}
                            >
                                <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                        statusUpper === 'ACTIVE' ? 'bg-[#059669]' : 'bg-[#DC2626]'
                                    }`}
                                />
                                {statusUpper === 'ACTIVE' ? 'Active' : 'Inactive'}
                            </div>
                            <div className="inline-flex items-center px-4 py-1.5 rounded-[100px] text-[13px] font-bold bg-[#073318]/10 text-[#073318]">
                                {assetType}
                            </div>
                            {linkedMachine && (
                                <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[100px] text-[13px] font-bold bg-blue-50 text-blue-700">
                                    <Link2 size={14} />
                                    CMMS Machine: {linkedMachine.name}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Details Table */}
                    <div className="border border-[#E5E7EB] rounded-[12px] overflow-hidden flex flex-col w-full">
                        <SectionHeading title="Asset Information" />
                        <InfoTableRow
                            label1="Asset Type:"
                            value1={assetType}
                            label2="Asset Name:"
                            value2={data.assetName}
                        />
                        <InfoTableRow
                            label1="Cost Centre:"
                            value1={costCentreDisplay}
                            label2="Vertical:"
                            value2={data.department?.departmentName || '-'}
                        />
                        <InfoTableRow
                            label1="Owner:"
                            value1={ownerDisplay}
                            label2="Make:"
                            value2={data.make}
                        />
                        <InfoTableRow
                            label1="Model:"
                            value1={data.model}
                            label2="UOM:"
                            value2={uomDisplay}
                        />
                        <InfoTableRow
                            label1={isIntangible ? 'SAC Code:' : 'HSN Code:'}
                            value1={data.hsnCode}
                            label2="Tax %:"
                            value2={
                                data.taxRate !== null &&
                                data.taxRate !== undefined &&
                                data.taxRate !== ''
                                    ? `${data.taxRate}%`
                                    : '-'
                            }
                        />
                        <div className="flex flex-col sm:flex-row">
                            <div className="sm:w-1/4 py-3.5 px-4 md:px-6 text-[13px] font-bold text-[#6B7280] border-r border-b sm:border-b-0 border-[#E5E7EB] bg-white">
                                Description:
                            </div>
                            <div className="flex-1 py-3.5 px-4 md:px-6 text-[13px] font-medium text-[#111827] bg-white whitespace-pre-wrap">
                                {data.description || '-'}
                            </div>
                        </div>
                    </div>

                    {/* CMMS Machine & IoT Connectivity Panel */}
                    <div className="border border-[#E5E7EB] rounded-[12px] p-5 bg-[#F9FAFB] space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h3 className="text-[16px] font-bold text-[#111827] flex items-center gap-2">
                                    <Cpu size={18} className="text-[#073318]" />
                                    CMMS Machine &amp; IoT Integration
                                </h3>
                                <p className="text-xs text-[#6B7280] mt-0.5">
                                    Connect this ERP Asset to a CMMS plant machine, view warranty/location/IoT status, and jump to SCADA or Maintenance history.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={loadCmmsContext}
                                disabled={cmmsLoading}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                            >
                                <RefreshCw size={13} className={cmmsLoading ? 'animate-spin' : ''} />
                                Refresh
                            </button>
                        </div>

                        {cmmsError && (
                            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                                {cmmsError}
                            </div>
                        )}

                        <div className="flex flex-wrap items-center gap-3 bg-white p-3.5 rounded-xl border border-gray-200">
                            <select
                                value={selectedMachineId}
                                onChange={(e) => setSelectedMachineId(e.target.value)}
                                className="flex-1 min-w-[220px] rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#073318]"
                            >
                                <option value="">ERP-Only Asset (No CMMS Machine linked)</option>
                                {machines.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name} {m.code ? `(${m.code})` : ''} — {m.operationalStatus || m.status || 'OPERATIONAL'}
                                    </option>
                                ))}
                            </select>
                            <button
                                type="button"
                                disabled={!selectedMachineId || linking}
                                onClick={handleLinkMachine}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#073318] px-4 py-2 text-xs font-semibold text-white hover:bg-[#04200f] disabled:opacity-50"
                            >
                                <Link2 size={14} />
                                {linking ? 'Linking...' : linkedMachine ? 'Update Link' : 'Link CMMS Machine'}
                            </button>
                            {linkedMachine && (
                                <a
                                    href={integrationService.buildCmmsSsoUrl(`/machine-management/edit/${linkedMachine.id}`)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                                >
                                    Open Machine Record
                                    <ExternalLink size={13} />
                                </a>
                            )}
                        </div>

                        {linkedMachine ? (
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-2 text-xs">
                                    <p className="font-bold text-gray-800 text-sm">Machine &amp; IoT Devices</p>
                                    <p className="text-gray-600">
                                        Location: <span className="font-semibold text-gray-900">{linkedMachine.location || linkedMachine.facility?.name || '-'}</span> &bull; Serial: <span className="font-semibold text-gray-900">{linkedMachine.serialNumber || '-'}</span>
                                    </p>
                                    <p className="text-gray-600">
                                        Warranty Expiry: <span className="font-semibold text-gray-900">{linkedMachine.warrantyExpiry ? new Date(linkedMachine.warrantyExpiry).toLocaleDateString() : 'N/A'}</span>
                                    </p>
                                    {linkedDevices.length === 0 ? (
                                        <p className="rounded-lg bg-gray-50 px-3 py-2 text-gray-500">
                                            Non-IoT Machine (No telemetry gateway attached).
                                        </p>
                                    ) : (
                                        <div className="space-y-1.5 pt-1">
                                            {linkedDevices.map((d) => (
                                                <div key={d.id} className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 px-3 py-2">
                                                    <span className="font-semibold text-gray-800">{d.name || d.deviceId}</span>
                                                    <div className="flex items-center gap-2">
                                                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${String(d.status).toUpperCase() === 'ONLINE' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'}`}>
                                                            {d.status || 'OFFLINE'}
                                                        </span>
                                                        <a
                                                            href={integrationService.buildCmmsSsoUrl(`/devices/${d.id}/live`)}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="font-semibold text-[#073318] hover:underline"
                                                        >
                                                            SCADA
                                                        </a>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-2 text-xs">
                                    <p className="font-bold text-gray-800 text-sm flex items-center gap-1.5">
                                        <Wrench size={14} className="text-[#073318]" />
                                        Recent Maintenance Work Orders ({machineWorkOrders.length})
                                    </p>
                                    {machineWorkOrders.length === 0 ? (
                                        <p className="text-gray-500">No work orders logged for this machine.</p>
                                    ) : (
                                        <div className="space-y-1.5">
                                            {machineWorkOrders.map((wo) => (
                                                <div key={wo.id} className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 px-3 py-2">
                                                    <div className="min-w-0 pr-2">
                                                        <p className="font-mono font-bold text-[#073318]">{wo.workOrderNumber}</p>
                                                        <p className="truncate text-gray-600">{wo.summaryOfIssue || wo.problemDescription}</p>
                                                    </div>
                                                    <span className="shrink-0 rounded bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                                                        {wo.status}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <p className="text-xs text-gray-500">
                                This ERP Asset is currently managed solely inside ERP (not linked to CMMS maintenance schedules).
                            </p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ViewAsset;

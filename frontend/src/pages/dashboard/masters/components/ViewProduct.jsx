import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Boxes, ExternalLink, Link2, RefreshCw, ShoppingCart } from 'lucide-react';
import { translateDynamic } from '../../../../utils/i18nUtils';
import { integrationService } from '../../../../services/integrationService';

const InfoTableRow = ({ label1, value1, label2, value2, noBorder }) => (
    <div className={`flex flex-col sm:flex-row border-[#E5E7EB] ${noBorder ? '' : 'border-b'}`}>
        <div className="sm:w-1/4 py-3.5 px-4 md:px-6 text-[13px] text-[#6B7280] border-r border-b sm:border-b-0 border-[#E5E7EB] bg-white">
            {label1}
        </div>
        <div className="sm:w-1/4 py-3.5 px-4 md:px-6 text-[13px] text-[#111827] border-r border-b sm:border-b-0 border-[#E5E7EB] bg-white">
            {value1 || '-'}
        </div>
        <div className="sm:w-1/4 py-3.5 px-4 md:px-6 text-[13px] text-[#6B7280] border-r border-b sm:border-b-0 border-[#E5E7EB] bg-white">
            {label2}
        </div>
        <div className="sm:w-1/4 py-3.5 px-4 md:px-6 text-[13px] text-[#111827] bg-white">
            {value2 || '-'}
        </div>
    </div>
);

const SectionHeading = ({ title }) => (
    <div className="py-4 px-4 md:px-6 border-b border-[#E5E7EB] bg-white">
        <h3 className="text-[16px] font-bold text-[#111827]">{title}</h3>
    </div>
);

const ViewProduct = ({ initialData, onBack, onEdit }) => {
    const { t } = useTranslation(['modules', 'common']);
    const navigate = useNavigate();
    const data = initialData || {};

    const [stockInfo, setStockInfo] = useState(null);
    const [spares, setSpares] = useState([]);
    const [selectedSpareId, setSelectedSpareId] = useState('');
    const [loadingInt, setLoadingInt] = useState(false);
    const [linking, setLinking] = useState(false);

    const loadStockAndSpares = useCallback(async () => {
        if (!data?.id) return;
        setLoadingInt(true);
        try {
            const availRes = await integrationService.getInventoryAvailability({
                search: data.product_code || data.product_name,
                limit: 50,
            }).catch(() => null);
            const rows = Array.isArray(availRes?.items) ? availRes.items : [];
            const match = rows.find((r) => Number(r.productId) === Number(data.id)) || null;
            setStockInfo(match);
            if (match?.cmmsSparePartId) {
                setSelectedSpareId(String(match.cmmsSparePartId));
            }

            await integrationService.ensureCmmsSession().catch(() => null);
            const spareList = await integrationService.getCmmsSpares().catch(() => []);
            setSpares(Array.isArray(spareList) ? spareList : []);
        } finally {
            setLoadingInt(false);
        }
    }, [data?.id, data?.product_code, data?.product_name]);

    useEffect(() => {
        loadStockAndSpares();
    }, [loadStockAndSpares]);

    const handleLinkSpare = async () => {
        if (!selectedSpareId || !data?.id) return;
        setLinking(true);
        try {
            await integrationService.ensureCmmsSession();
            await integrationService.linkSpareToProduct(Number(selectedSpareId), Number(data.id));
            await integrationService.upsertLink({
                entityType: 'PRODUCT_SPARE',
                erpEntityId: Number(data.id),
                cmmsEntityId: Number(selectedSpareId),
                externalCode: data.product_code,
            }).catch(() => null);
            await loadStockAndSpares();
        } finally {
            setLinking(false);
        }
    };

    const linkedSpare = spares.find((s) => String(s.id) === String(selectedSpareId));

    return (
        <div className="flex flex-col w-full h-full animate-in fade-in duration-300">
            {/* Form Container */}
            <div className="bg-white rounded-[12px] border border-[#E5E7EB] shadow-sm flex flex-col w-full animate-in fade-in slide-in-from-left-2 duration-300">
                {/* Header */}
                <div className="flex justify-between items-center px-6 py-5 border-b border-[#E5E7EB]">
                    <h2 className="text-[18px] font-bold text-[#111827]">{t('view_product')}</h2>
                    <div className="flex items-center gap-3">
                        {onEdit && (
                            <button
                                onClick={() => onEdit(data)}
                                className="px-6 h-[40px] bg-[#073318] text-white rounded-[8px] text-[14px] font-semibold hover:bg-[#04200f] transition-colors shadow-sm flex items-center justify-center"
                            >
                                {t('edit_product')}
                            </button>
                        )}
                        <button
                            onClick={onBack}
                            className="px-6 h-[40px] bg-white border border-[#E5E7EB] text-[#4B5563] rounded-[8px] text-[14px] font-semibold hover:bg-gray-50 transition-colors shadow-sm flex items-center justify-center gap-2"
                        >
                            <ArrowLeft size={16} />
                            {t('common:back')}
                        </button>
                    </div>
                </div>

                {/* Form Body */}
                <div className="p-6 md:p-8 flex flex-col gap-6">
                    {/* Header Section */}
                    <div>
                        <h1 className="text-[28px] md:text-[32px] font-bold text-[#111827] mb-2">{translateDynamic(data.product_name, t)}</h1>
                        <div className="flex flex-wrap gap-2">
                            <div className={`inline-flex items-center px-4 py-1.5 rounded-[100px] text-[14px] font-medium ${String(data.status || '').toUpperCase() === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                {String(data.status || '').toUpperCase() === 'ACTIVE' ? 'Active' : 'Inactive'}
                            </div>
                            <div className="inline-flex items-center px-4 py-1.5 bg-blue-100 text-blue-700 rounded-[100px] text-[14px] font-medium">
                                {data.product_type}
                            </div>
                        </div>
                    </div>

                    {/* Table Style Layout */}
                    <div className="border border-[#E5E7EB] rounded-[8px] overflow-hidden flex flex-col w-full">
                        <SectionHeading title={t('modules:product_information')} />
                        <InfoTableRow
                            label1={`${data.product_type === 'SERVICES' ? t('modules:service_name', 'Service Name') : t('modules:product_name')}:`} value1={translateDynamic(data.product_name, t)}
                            label2={`${data.product_type === 'SERVICES' ? t('modules:service_code') : t('modules:product_code')}:`} value2={data.product_code}
                        />
                        <InfoTableRow
                            label1={`${t('modules:product_type')}:`} value1={data.product_type}
                            label2={`${t('modules:uom')}:`} value2={translateDynamic(data.uom?.unit_name, t)}
                        />
                        <InfoTableRow
                            label1={`${t('modules:category')}:`} value1={translateDynamic(data.category?.name, t)}
                            label2={`${t('modules:sub_category')}:`} value2={translateDynamic(data.sub_category?.name, t)}
                        />
                        <InfoTableRow
                            label1={`${data.product_type === 'SERVICES' ? t('modules:sac_code', 'SAC Code') : t('modules:hsn_code')}:`} value1={data.hsn_code}
                            label2={`${t('modules:tax_percent')}:`} value2={(data.tax_rate !== null && data.tax_rate !== undefined && data.tax_rate !== '') ? `${data.tax_rate}%` : '-'}
                        />

                        <div className="flex flex-col sm:flex-row bg-[#F9FAFB]/30">
                            <div className="sm:w-1/4 py-3.5 px-4 md:px-6 text-[13px] text-[#6B7280] border-r border-[#E5E7EB] bg-white">
                                {t('modules:product_desc')}:
                            </div>
                            <div className="flex-1 py-3.5 px-4 md:px-6 text-[13px] text-[#111827] bg-white">
                                {data.description || '-'}
                            </div>
                        </div>
                    </div>

                    {/* Integrated ERP Inventory & CMMS SparePartMaster Card */}
                    <div className="border border-[#E5E7EB] rounded-[12px] p-5 bg-[#F9FAFB] space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h3 className="text-[16px] font-bold text-[#111827] flex items-center gap-2">
                                    <Boxes size={18} className="text-[#073318]" />
                                    ERP Stock Availability &amp; CMMS Spare Link
                                </h3>
                                <p className="text-xs text-[#6B7280] mt-0.5">
                                    ERP remains the authoritative commercial record. Connect to a CMMS Spare Part for live maintenance visibility.
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={loadStockAndSpares}
                                    disabled={loadingInt}
                                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                                >
                                    <RefreshCw size={12} className={loadingInt ? 'animate-spin' : ''} />
                                    Refresh
                                </button>
                                <button
                                    type="button"
                                    onClick={() =>
                                        navigate(
                                            `/seller/purchase/order/add?productCode=${encodeURIComponent(data.product_code || '')}&productName=${encodeURIComponent(data.product_name || '')}&uom=${encodeURIComponent(data.uom?.gst_uom || data.uom?.unit_name || '')}&tax=${encodeURIComponent(data.tax_rate ?? 18)}`,
                                        )
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#073318] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#04200f]"
                                >
                                    <ShoppingCart size={13} />
                                    Raise Purchase Order
                                </button>
                            </div>
                        </div>

                        {stockInfo && (
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <div className="rounded-xl border border-gray-200 bg-white p-3">
                                    <p className="text-[11px] text-gray-500">Purchased (GRN)</p>
                                    <p className="mt-0.5 text-lg font-bold text-gray-900">{stockInfo.purchasedQuantity}</p>
                                </div>
                                <div className="rounded-xl border border-gray-200 bg-white p-3">
                                    <p className="text-[11px] text-gray-500">Sold (Sales Inv.)</p>
                                    <p className="mt-0.5 text-lg font-bold text-gray-900">{stockInfo.soldQuantity}</p>
                                </div>
                                <div className="rounded-xl border border-gray-200 bg-white p-3">
                                    <p className="text-[11px] text-gray-500">Maint. Issued</p>
                                    <p className="mt-0.5 text-lg font-bold text-amber-700">{stockInfo.issuedQuantity}</p>
                                </div>
                                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                                    <p className="text-[11px] text-emerald-700 font-semibold">Net Available Stock</p>
                                    <p className="mt-0.5 text-lg font-bold text-emerald-900">{stockInfo.availableQuantity} {stockInfo.uom}</p>
                                </div>
                            </div>
                        )}

                        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white p-3.5">
                            <select
                                value={selectedSpareId}
                                onChange={(e) => setSelectedSpareId(e.target.value)}
                                className="flex-1 min-w-[220px] rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#073318]"
                            >
                                <option value="">Not linked to CMMS Spare Part...</option>
                                {spares.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name} ({s.partNumber || s.partCode || `SP-${s.id}`}) — CMMS Stock: {s.inStock ?? 0}
                                    </option>
                                ))}
                            </select>
                            <button
                                type="button"
                                disabled={!selectedSpareId || linking}
                                onClick={handleLinkSpare}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#073318] px-4 py-2 text-xs font-semibold text-white hover:bg-[#04200f] disabled:opacity-50"
                            >
                                <Link2 size={13} />
                                {linking ? 'Linking...' : 'Link CMMS Spare'}
                            </button>
                            {linkedSpare && (
                                <a
                                    href={integrationService.buildCmmsSsoUrl(`/spares/${linkedSpare.id}`)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                                >
                                    View CMMS Spare
                                    <ExternalLink size={12} />
                                </a>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ViewProduct;

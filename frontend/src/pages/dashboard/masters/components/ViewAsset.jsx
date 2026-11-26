import React from 'react';
import { ArrowLeft } from 'lucide-react';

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
                <div className="p-6 md:p-8 flex flex-col">
                    {/* Summary Banner */}
                    <div className="mb-6">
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
                </div>
            </div>
        </div>
    );
};

export default ViewAsset;

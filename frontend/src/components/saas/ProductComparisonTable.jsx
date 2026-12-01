import React, { useState } from 'react';
import { Check, Minus } from 'lucide-react';

function CellValue({ value }) {
  if (value === true) {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#ECFDF5] text-[#0B3D2E]">
        <Check size={14} strokeWidth={2.5} />
      </span>
    );
  }
  if (value === false) {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center text-gray-300" aria-label="Not included">
        <Minus size={14} />
      </span>
    );
  }
  return (
    <span className="inline-block rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#374151]">
      {String(value)}
    </span>
  );
}

export default function ProductComparisonTable({ comparisonMatrix = [] }) {
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  const categories = comparisonMatrix.map((c) => c.category);
  const filteredGroups =
    selectedCategory === 'ALL'
      ? comparisonMatrix
      : comparisonMatrix.filter((c) => c.category === selectedCategory);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSelectedCategory('ALL')}
          className={`rounded-full px-3.5 py-1.5 text-[12px] font-bold transition-colors cursor-pointer ${
            selectedCategory === 'ALL'
              ? 'bg-[#0B3D2E] text-white'
              : 'border border-gray-200 bg-white text-[#374151] hover:border-[#0B3D2E]'
          }`}
        >
          All Capabilities
        </button>
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`rounded-full px-3.5 py-1.5 text-[12px] font-bold transition-colors cursor-pointer ${
              selectedCategory === cat
                ? 'bg-[#0B3D2E] text-white'
                : 'border border-gray-200 bg-white text-[#374151] hover:border-[#0B3D2E]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E5E7EB] bg-white shadow-sm">
        <table className="w-full min-w-[720px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[#E5E7EB] bg-[#073318] text-white">
              <th scope="col" className="px-5 py-4 text-[13px] font-bold w-[40%]">
                Capability / Module
              </th>
              <th scope="col" className="px-4 py-4 text-center text-[13px] font-bold">
                Gmark ERP
              </th>
              <th scope="col" className="px-4 py-4 text-center text-[13px] font-bold">
                Gmark CMMS
              </th>
              <th scope="col" className="px-4 py-4 text-center text-[13px] font-bold">
                IoT / SCADA
              </th>
              <th scope="col" className="px-4 py-4 text-center text-[13px] font-bold bg-[#0B3D2E] text-[#B2D534]">
                Unified Suite
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredGroups.map((group) => (
              <React.Fragment key={group.category}>
                <tr className="border-b border-gray-100 bg-[#F8FAF0]">
                  <th
                    colSpan={5}
                    scope="colgroup"
                    className="px-5 py-2.5 text-[11px] font-extrabold uppercase tracking-wider text-[#073318]"
                  >
                    {group.category}
                  </th>
                </tr>
                {group.rows.map((row) => (
                  <tr
                    key={row.feature}
                    className="border-b border-gray-100 last:border-b-0 hover:bg-gray-50/70 transition-colors"
                  >
                    <td className="px-5 py-3.5 text-[13px] font-medium text-[#111827]">
                      {row.feature}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <CellValue value={row.erp} />
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <CellValue value={row.cmms} />
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <CellValue value={row.iot} />
                    </td>
                    <td className="px-4 py-3.5 text-center bg-[#ECFDF5]/40">
                      <CellValue value={row.suite} />
                    </td>
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}


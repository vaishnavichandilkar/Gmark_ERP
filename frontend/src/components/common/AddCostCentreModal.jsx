import React, { useState, useEffect } from 'react';
import { X, Loader2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import axiosInstance from '@/services/axiosInstance';

const AddCostCentreModal = ({ isOpen, onClose, onSuccess }) => {
    const [isLoading, setIsLoading] = useState(false);
    const [formData, setFormData] = useState({
        costCentreName: '',
        prefix: '',
        description: ''
    });
    const [errors, setErrors] = useState({});
    const [isPrefixCustomized, setIsPrefixCustomized] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setFormData({
                costCentreName: '',
                prefix: '',
                description: ''
            });
            setErrors({});
            setIsPrefixCustomized(false);
        }
    }, [isOpen]);

    const handleNameChange = (e) => {
        const name = e.target.value;
        setFormData(prev => {
            const next = { ...prev, costCentreName: name };
            if (!isPrefixCustomized) {
                // Auto-suggest prefix from initials or first 3 letters
                const words = name.trim().split(/\s+/).filter(Boolean);
                let suggested = '';
                if (words.length > 1) {
                    suggested = words.map(w => w[0]).join('').slice(0, 4).toUpperCase();
                } else if (words.length === 1) {
                    suggested = words[0].slice(0, 3).toUpperCase();
                }
                next.prefix = suggested;
            }
            return next;
        });
        if (errors.costCentreName) setErrors(prev => ({ ...prev, costCentreName: '' }));
    };

    const handleSave = async (e) => {
        if (e) e.preventDefault();
        const trimmedName = formData.costCentreName.trim();
        const trimmedPrefix = (formData.prefix || '').trim().toUpperCase();

        const newErrors = {};
        if (!trimmedName) newErrors.costCentreName = 'Cost Centre Name is required';
        if (!trimmedPrefix) newErrors.prefix = 'Cost Centre Code / Prefix is required';

        if (Object.keys(newErrors).length > 0) {
            setErrors(newErrors);
            return;
        }

        setIsLoading(true);
        try {
            const response = await axiosInstance.post('/masters/cost-centre-master', {
                costCentreName: trimmedName,
                prefix: trimmedPrefix
            });
            const created = response.data?.data || response.data;
            toast.success('Cost Centre created successfully!');
            if (onSuccess) {
                onSuccess(created);
            }
            onClose();
        } catch (error) {
            console.error('Error creating cost centre:', error);
            const msg = error.response?.data?.message || 'Failed to create cost centre';
            toast.error(msg);
        } finally {
            setIsLoading(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px] animate-in fade-in duration-200 font-outfit">
            <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200 border border-gray-100">
                {/* Header */}
                <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between bg-white">
                    <h3 className="text-[18px] font-bold text-[#111827] tracking-tight">Add New Cost Centre</h3>
                    <button
                        onClick={onClose}
                        type="button"
                        className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-all"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <form onSubmit={handleSave} className="p-6 space-y-4">
                    {/* Cost Centre Name */}
                    <div className="space-y-1.5">
                        <label className="text-[14px] font-semibold text-[#374151]">
                            Cost Centre Name <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. Pune Plant, Assembly Line 1"
                            value={formData.costCentreName}
                            onChange={handleNameChange}
                            autoFocus
                            className={`w-full h-[48px] bg-white border rounded-[10px] px-4 text-[14px] font-bold outline-none transition-all ${
                                errors.costCentreName ? 'border-red-500' : 'border-[#E5E7EB] focus:border-[#073318]'
                            }`}
                        />
                        {errors.costCentreName && (
                            <p className="text-[12px] text-red-500 font-medium italic">*{errors.costCentreName}</p>
                        )}
                    </div>

                    {/* Cost Centre Code / Prefix */}
                    <div className="space-y-1.5">
                        <label className="text-[14px] font-semibold text-[#374151]">
                            Cost Centre Code / Prefix <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            maxLength={10}
                            placeholder="e.g. PP, FC, AL1"
                            value={formData.prefix}
                            onChange={(e) => {
                                setIsPrefixCustomized(true);
                                setFormData(prev => ({ ...prev, prefix: e.target.value.toUpperCase() }));
                                if (errors.prefix) setErrors(prev => ({ ...prev, prefix: '' }));
                            }}
                            className={`w-full h-[48px] bg-white border rounded-[10px] px-4 text-[14px] font-bold outline-none uppercase transition-all ${
                                errors.prefix ? 'border-red-500' : 'border-[#E5E7EB] focus:border-[#073318]'
                            }`}
                        />
                        {errors.prefix && (
                            <p className="text-[12px] text-red-500 font-medium italic">*{errors.prefix}</p>
                        )}
                    </div>

                    {/* Description (Optional) */}
                    <div className="space-y-1.5">
                        <label className="text-[14px] font-semibold text-[#374151]">
                            Description <span className="text-gray-400 font-normal text-[12px]">(Optional)</span>
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. Manufacturing and fabrication unit"
                            value={formData.description}
                            onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                            className="w-full h-[48px] bg-white border border-[#E5E7EB] rounded-[10px] px-4 text-[14px] font-medium outline-none focus:border-[#073318] transition-all"
                        />
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-3 pt-4">
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-[100px] h-[48px] border border-gray-200 rounded-[10px] text-[15px] font-bold text-gray-500 hover:bg-gray-50 transition-all"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={isLoading}
                            className="flex-1 h-[48px] bg-[#073318] hover:bg-[#052611] text-white rounded-[10px] text-[15px] font-bold shadow-md transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
                        >
                            {isLoading ? <Loader2 size={18} className="animate-spin" /> : 'Save Cost Centre'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default AddCostCentreModal;

import React, { useState, useEffect } from 'react';
import { X, Loader2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import axiosInstance from '@/services/axiosInstance';

const AddOwnerModal = ({ isOpen, onClose, onSuccess, defaultVertical = null, verticalList = [] }) => {
    const [isLoading, setIsLoading] = useState(false);
    const [formData, setFormData] = useState({
        name: '',
        department: '',
        mobileNo: '',
        personalEmail: '',
        designation: 'Staff'
    });
    const [errors, setErrors] = useState({});
    const [availableVerticals, setAvailableVerticals] = useState(verticalList);

    useEffect(() => {
        if (isOpen) {
            const initialDeptName = defaultVertical?.departmentName || (typeof defaultVertical === 'string' ? defaultVertical : '');
            setFormData({
                name: '',
                department: initialDeptName,
                mobileNo: '',
                personalEmail: '',
                designation: 'Staff'
            });
            setErrors({});

            // If verticalList is empty or not passed, fetch from department-master
            if (!verticalList || verticalList.length === 0) {
                axiosInstance.get('/masters/department-master')
                    .then(res => {
                        const list = Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.data) ? res.data.data : []);
                        const activeList = list.filter(d => d.status === 'ACTIVE' || !d.status);
                        setAvailableVerticals(activeList);
                        if (!initialDeptName && activeList.length > 0) {
                            setFormData(prev => ({ ...prev, department: activeList[0].departmentName }));
                        }
                    })
                    .catch(err => console.error('Failed to load verticals in AddOwnerModal:', err));
            } else {
                setAvailableVerticals(verticalList);
            }
        }
    }, [isOpen, defaultVertical, verticalList]);

    const handleSave = async (e) => {
        if (e) e.preventDefault();
        const trimmedName = formData.name.trim();
        const trimmedDept = formData.department.trim();

        const newErrors = {};
        if (!trimmedName) newErrors.name = 'Employee / Owner Name is required';
        if (!trimmedDept) newErrors.department = 'Vertical is required';

        if (Object.keys(newErrors).length > 0) {
            setErrors(newErrors);
            return;
        }

        setIsLoading(true);
        try {
            const payload = {
                name: trimmedName,
                department: trimmedDept,
                mobileNo: formData.mobileNo.trim() || undefined,
                personalEmail: formData.personalEmail.trim() || undefined,
                designation: formData.designation.trim() || 'Staff'
            };

            const response = await axiosInstance.post('/masters/employee-master', payload);
            const created = response.data?.data || response.data;
            toast.success(`Owner "${created.name}" created and assigned to ${trimmedDept}!`);
            if (onSuccess) {
                onSuccess(created);
            }
            onClose();
        } catch (error) {
            console.error('Error creating employee/owner:', error);
            const msg = error.response?.data?.message || 'Failed to create owner';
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
                    <h3 className="text-[18px] font-bold text-[#111827] tracking-tight">Add New Owner</h3>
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
                    {/* Owner / Employee Name */}
                    <div className="space-y-1.5">
                        <label className="text-[14px] font-semibold text-[#374151]">
                            Owner Name <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. Ramesh Sharma"
                            value={formData.name}
                            onChange={(e) => {
                                setFormData(prev => ({ ...prev, name: e.target.value }));
                                if (errors.name) setErrors(prev => ({ ...prev, name: '' }));
                            }}
                            autoFocus
                            className={`w-full h-[48px] bg-white border rounded-[10px] px-4 text-[14px] font-bold outline-none transition-all ${
                                errors.name ? 'border-red-500' : 'border-[#E5E7EB] focus:border-[#073318]'
                            }`}
                        />
                        {errors.name && (
                            <p className="text-[12px] text-red-500 font-medium italic">*{errors.name}</p>
                        )}
                    </div>

                    {/* Assigned Vertical */}
                    <div className="space-y-1.5">
                        <label className="text-[14px] font-semibold text-[#374151]">
                            Assigned Vertical <span className="text-red-500">*</span>
                        </label>
                        <select
                            value={formData.department}
                            onChange={(e) => {
                                setFormData(prev => ({ ...prev, department: e.target.value }));
                                if (errors.department) setErrors(prev => ({ ...prev, department: '' }));
                            }}
                            className={`w-full h-[48px] bg-white border rounded-[10px] px-4 text-[14px] font-bold outline-none transition-all cursor-pointer ${
                                errors.department ? 'border-red-500' : 'border-[#E5E7EB] focus:border-[#073318]'
                            }`}
                        >
                            <option value="">Select Vertical</option>
                            {availableVerticals.map(v => (
                                <option key={v.id || v.departmentName} value={v.departmentName}>
                                    {v.departmentName}
                                </option>
                            ))}
                        </select>
                        {errors.department && (
                            <p className="text-[12px] text-red-500 font-medium italic">*{errors.department}</p>
                        )}
                    </div>

                    {/* Designation */}
                    <div className="space-y-1.5">
                        <label className="text-[14px] font-semibold text-[#374151]">
                            Designation <span className="text-gray-400 font-normal text-[12px]">(Optional)</span>
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. Procurement Lead, Manager"
                            value={formData.designation}
                            onChange={(e) => setFormData(prev => ({ ...prev, designation: e.target.value }))}
                            className="w-full h-[48px] bg-white border border-[#E5E7EB] rounded-[10px] px-4 text-[14px] font-medium outline-none focus:border-[#073318] transition-all"
                        />
                    </div>

                    {/* Contact Number */}
                    <div className="space-y-1.5">
                        <label className="text-[14px] font-semibold text-[#374151]">
                            Contact Number <span className="text-gray-400 font-normal text-[12px]">(Optional)</span>
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. 9876543210"
                            value={formData.mobileNo}
                            onChange={(e) => setFormData(prev => ({ ...prev, mobileNo: e.target.value }))}
                            className="w-full h-[48px] bg-white border border-[#E5E7EB] rounded-[10px] px-4 text-[14px] font-medium outline-none focus:border-[#073318] transition-all"
                        />
                    </div>

                    {/* Personal Email */}
                    <div className="space-y-1.5">
                        <label className="text-[14px] font-semibold text-[#374151]">
                            Email <span className="text-gray-400 font-normal text-[12px]">(Optional)</span>
                        </label>
                        <input
                            type="email"
                            placeholder="e.g. ramesh@example.com"
                            value={formData.personalEmail}
                            onChange={(e) => setFormData(prev => ({ ...prev, personalEmail: e.target.value }))}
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
                            {isLoading ? <Loader2 size={18} className="animate-spin" /> : 'Save Owner'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default AddOwnerModal;

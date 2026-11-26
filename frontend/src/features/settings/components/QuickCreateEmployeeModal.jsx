import React, { useState, useEffect } from 'react';
import { X, Loader2, UserPlus } from 'lucide-react';
import { toast } from 'react-hot-toast';
import accessControlService from '../../../services/accessControlService';

const QuickCreateEmployeeModal = ({ isOpen, onClose, onSuccess }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [verticals, setVerticals] = useState([]);
  const [errors, setErrors] = useState({});
  const [formData, setFormData] = useState({
    name: '',
    department: '',
    designation: 'Staff',
    mobileNo: '',
    personalEmail: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    setFormData({
      name: '',
      department: '',
      designation: 'Staff',
      mobileNo: '',
      personalEmail: '',
    });
    setErrors({});

    accessControlService
      .getActiveVerticals()
      .then((list) => {
        setVerticals(list);
        if (list.length > 0) {
          setFormData((prev) => ({
            ...prev,
            department: prev.department || list[0].departmentName || '',
          }));
        }
      })
      .catch((err) => {
        console.error('Failed to load verticals for quick employee modal:', err);
      });
  }, [isOpen]);

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    const trimmedName = formData.name.trim();
    const trimmedDept = formData.department.trim();

    const validationErrors = {};
    if (!trimmedName) validationErrors.name = 'Employee Name is required';
    if (!trimmedDept) validationErrors.department = 'Department / Vertical is required';
    if (
      formData.personalEmail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.personalEmail.trim())
    ) {
      validationErrors.personalEmail = 'Please enter a valid email address';
    }

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsLoading(true);
    try {
      const payload = {
        name: trimmedName,
        department: trimmedDept,
        designation: formData.designation.trim() || 'Staff',
        mobileNo: formData.mobileNo.trim() || undefined,
        personalEmail: formData.personalEmail.trim() || undefined,
      };
      const created = await accessControlService.quickCreateEmployee(payload);
      toast.success(
        `Employee "${created.name}" (${created.employeeCode}) added and selected!`,
      );
      if (onSuccess) {
        onSuccess(created);
      }
      onClose();
    } catch (err) {
      console.error('Error creating employee:', err);
      toast.error(err?.response?.data?.message || 'Failed to create employee');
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
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#073318] flex items-center justify-center">
              <UserPlus size={18} />
            </div>
            <div>
              <h3 className="text-[18px] font-bold text-[#111827] tracking-tight">
                Add New Employee
              </h3>
              <p className="text-[11px] text-[#6B7280] font-medium">
                Quick-create Employee Master record without leaving this page
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            type="button"
            className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-all cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="p-6 space-y-4">
          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold text-[#374151]">
              Employee Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Tejashree Dure"
              value={formData.name}
              onChange={(e) => {
                setFormData((prev) => ({ ...prev, name: e.target.value }));
                if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
              }}
              autoFocus
              className={`w-full h-[46px] bg-white border rounded-[10px] px-4 text-[14px] font-semibold text-[#111827] outline-none transition-all ${
                errors.name
                  ? 'border-red-500'
                  : 'border-[#E5E7EB] focus:border-[#073318] focus:ring-2 focus:ring-[#073318]/10'
              }`}
            />
            {errors.name && (
              <p className="text-[12px] text-red-500 font-medium italic">
                *{errors.name}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold text-[#374151]">
              Department / Vertical <span className="text-red-500">*</span>
            </label>
            {verticals.length > 0 ? (
              <select
                value={formData.department}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, department: e.target.value }));
                  if (errors.department)
                    setErrors((prev) => ({ ...prev, department: '' }));
                }}
                className={`w-full h-[46px] bg-white border rounded-[10px] px-4 text-[14px] font-semibold text-[#111827] outline-none transition-all cursor-pointer ${
                  errors.department
                    ? 'border-red-500'
                    : 'border-[#E5E7EB] focus:border-[#073318] focus:ring-2 focus:ring-[#073318]/10'
                }`}
              >
                <option value="">Select Department / Vertical</option>
                {verticals.map((v) => (
                  <option key={v.id || v.departmentName} value={v.departmentName}>
                    {v.departmentName}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                placeholder="e.g. Sales, Accounts, Purchase"
                value={formData.department}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, department: e.target.value }));
                  if (errors.department)
                    setErrors((prev) => ({ ...prev, department: '' }));
                }}
                className={`w-full h-[46px] bg-white border rounded-[10px] px-4 text-[14px] font-semibold text-[#111827] outline-none transition-all ${
                  errors.department
                    ? 'border-red-500'
                    : 'border-[#E5E7EB] focus:border-[#073318]'
                }`}
              />
            )}
            {errors.department && (
              <p className="text-[12px] text-red-500 font-medium italic">
                *{errors.department}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold text-[#374151]">
              Designation{' '}
              <span className="text-gray-400 font-normal text-[12px]">(Optional)</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Purchase Executive, Manager"
              value={formData.designation}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, designation: e.target.value }))
              }
              className="w-full h-[46px] bg-white border border-[#E5E7EB] rounded-[10px] px-4 text-[14px] font-medium outline-none focus:border-[#073318] focus:ring-2 focus:ring-[#073318]/10 transition-all"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold text-[#374151]">
                Mobile No{' '}
                <span className="text-gray-400 font-normal text-[12px]">(Optional)</span>
              </label>
              <input
                type="text"
                placeholder="e.g. 9876543210"
                value={formData.mobileNo}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, mobileNo: e.target.value }))
                }
                className="w-full h-[46px] bg-white border border-[#E5E7EB] rounded-[10px] px-4 text-[14px] font-medium outline-none focus:border-[#073318] focus:ring-2 focus:ring-[#073318]/10 transition-all"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold text-[#374151]">
                Email{' '}
                <span className="text-gray-400 font-normal text-[12px]">(Optional)</span>
              </label>
              <input
                type="email"
                placeholder="name@company.com"
                value={formData.personalEmail}
                onChange={(e) => {
                  setFormData((prev) => ({
                    ...prev,
                    personalEmail: e.target.value,
                  }));
                  if (errors.personalEmail)
                    setErrors((prev) => ({ ...prev, personalEmail: '' }));
                }}
                className={`w-full h-[46px] bg-white border rounded-[10px] px-4 text-[14px] font-medium outline-none transition-all ${
                  errors.personalEmail
                    ? 'border-red-500'
                    : 'border-[#E5E7EB] focus:border-[#073318] focus:ring-2 focus:ring-[#073318]/10'
                }`}
              />
            </div>
          </div>
          {errors.personalEmail && (
            <p className="text-[12px] text-red-500 font-medium italic">
              *{errors.personalEmail}
            </p>
          )}

          {/* Footer Actions */}
          <div className="flex items-center gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="w-[110px] h-[46px] border border-gray-200 rounded-[10px] text-[14px] font-bold text-gray-600 hover:bg-gray-50 transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="flex-1 h-[46px] bg-[#073318] hover:bg-[#052611] text-white rounded-[10px] text-[14px] font-bold shadow-md transition-all flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                'Save & Select Employee'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default QuickCreateEmployeeModal;

import React, { useState, useMemo, useEffect } from 'react';
import { ChevronDown, Calendar, Plus, X, Lock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ROUTES } from "@/constants/routes";
import ChallanMultiSelect from '../../challan/components/ChallanMultiSelect';
import { toDisplayDate } from '@/utils/dateUtils';
import DateInput from '@/components/common/DateInput';
import axiosInstance from '@/services/axiosInstance';
import AddCostCentreModal from '@/components/common/AddCostCentreModal';
import AddOwnerModal from '@/components/common/AddOwnerModal';
import CostCentreSelect from '@/components/common/CostCentreSelect';

const InvoiceForm = ({
    formData,
    setFormData,
    handleCustomerChange,
    handleSOChange,
    handleChallanChange,
    customers = [],
    sos = [],
    challans = [],
    errors = {},
    bookingDateRef,
    invoiceDateRef,
    onAddCustomer,
    onSaveDraft,
    minDate,
    maxDate,
    isLocked,
    isEditMode = false
}) => {
    const { t } = useTranslation(['modules', 'common']);
    const navigate = useNavigate();
    const [customerSearch, setCustomerSearch] = useState(formData.customerName || '');
    const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
    const [costCentres, setCostCentres] = useState([]);
    const [departments, setDepartments] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [isAddCostCentreModalOpen, setIsAddCostCentreModalOpen] = useState(false);
    const [isAddSalespersonModalOpen, setIsAddSalespersonModalOpen] = useState(false);

    const isLockedSalesMeta = Boolean(isEditMode || isLocked || formData.soId || formData.soNumber || (formData.challanIds && formData.challanIds.length > 0));

    const selectedVertical = useMemo(() => {
        return departments.find(d => String(d.id) === String(formData.department_id));
    }, [departments, formData.department_id]);

    const filteredEmployees = useMemo(() => {
        if (!formData.department_id || !selectedVertical) return [];
        const targetName = (selectedVertical.departmentName || '').trim().toLowerCase();
        const targetId = String(selectedVertical.id);
        return employees.filter(emp => {
            const empDept = (emp.department || '').trim().toLowerCase();
            return empDept === targetName || empDept === targetId;
        });
    }, [employees, formData.department_id, selectedVertical]);

    const handleVerticalChange = (e) => {
        const newVerticalId = e.target.value;
        setFormData(prev => {
            const newVertObj = departments.find(d => String(d.id) === String(newVerticalId));
            const currentSalesperson = employees.find(emp => String(emp.id) === String(prev.salesperson_id));
            let keepSalesperson = false;
            if (currentSalesperson && newVertObj) {
                const spDept = (currentSalesperson.department || '').trim().toLowerCase();
                const targetDept = (newVertObj.departmentName || '').trim().toLowerCase();
                if (spDept === targetDept || spDept === String(newVertObj.id)) {
                    keepSalesperson = true;
                }
            }
            return {
                ...prev,
                department_id: newVerticalId,
                salesperson_id: keepSalesperson ? prev.salesperson_id : ''
            };
        });
    };

    useEffect(() => {
        const fetchMasters = async () => {
            try {
                const [ccRes, deptRes, empRes] = await Promise.all([
                    axiosInstance.get('/masters/cost-centre-master'),
                    axiosInstance.get('/masters/department-master'),
                    axiosInstance.get('/masters/employee-master'),
                ]);
                const ccList = Array.isArray(ccRes.data) ? ccRes.data : (Array.isArray(ccRes.data?.data) ? ccRes.data.data : []);
                const deptList = Array.isArray(deptRes.data) ? deptRes.data : (Array.isArray(deptRes.data?.data) ? deptRes.data.data : []);
                const empList = Array.isArray(empRes.data) ? empRes.data : (Array.isArray(empRes.data?.data) ? empRes.data.data : []);
                setCostCentres(ccList.filter(c => c.status === 'ACTIVE' || !c.status));
                setDepartments(deptList.filter(d => d.status === 'ACTIVE' || !d.status));
                setEmployees(empList.filter(e => e.status === 'ACTIVE' || !e.status));

                // Auto-default Vertical & Salesperson to logged-in user if fresh
                if (!isLockedSalesMeta && !isEditMode) {
                    const loggedUser = JSON.parse(localStorage.getItem('user') || '{}');
                    const activeEmps = empList.filter(e => e.status === 'ACTIVE' || !e.status);
                    const activeDepts = deptList.filter(d => d.status === 'ACTIVE' || !d.status);
                    const matchedEmp = activeEmps.find(e => 
                        (loggedUser.id && e.userId === loggedUser.id) ||
                        (loggedUser.name && e.name?.toLowerCase() === loggedUser.name?.toLowerCase()) ||
                        (loggedUser.email && (e.personalEmail === loggedUser.email || e.companyEmail === loggedUser.email))
                    );
                    if (matchedEmp) {
                        const matchedVert = activeDepts.find(d => 
                            (d.departmentName && matchedEmp.department && d.departmentName.trim().toLowerCase() === matchedEmp.department.trim().toLowerCase()) ||
                            String(d.id) === String(matchedEmp.department)
                        );
                        setFormData(prev => ({
                            ...prev,
                            department_id: prev.department_id || (matchedVert ? String(matchedVert.id) : ''),
                            salesperson_id: prev.salesperson_id || (matchedVert ? String(matchedEmp.id) : '')
                        }));
                    }
                }
            } catch (err) {
                console.error("Error fetching master dropdowns in InvoiceForm:", err);
            }
        };
        fetchMasters();
    }, [isLockedSalesMeta, isEditMode]);

    React.useEffect(() => {
        setCustomerSearch(formData.customerName || '');
    }, [formData.customerName]);

    // Condition 3 & General Sync: If locked, force invoiceDate to minDate (which is today)
    React.useEffect(() => {
        if (isLocked && minDate && formData.customerInvoiceDate !== minDate) {
            setFormData(prev => ({ ...prev, customerInvoiceDate: minDate }));
        }
    }, [isLocked, minDate, formData.customerInvoiceDate]);

    const filteredCustomers = useMemo(() => {
        return (customers || []).filter(c =>
            (c.customerName || c.accountName)?.toLowerCase().includes(customerSearch.toLowerCase())
        );
    }, [customerSearch, customers]);

    // Local toDisplayDate duplicate removed in favor of central import

    const handleDateTextChange = (e, field) => {
        // Handled via readOnly + picker
    };

    return (
        <div className="space-y-8 font-outfit">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                {/* 1. Customer Name */}
                <div className="space-y-2 relative">
                    <label className="text-[14px] font-semibold text-[#374151]">{t('modules:customerName')} <span className="text-red-500">*</span></label>
                    <div className="relative">
                        <input
                            type="text"
                            placeholder={t('modules:select_customer_name')}
                            value={customerSearch}
                            onFocus={() => setIsCustomerDropdownOpen(true)}
                            onChange={(e) => {
                                setCustomerSearch(e.target.value);
                                setIsCustomerDropdownOpen(true);
                            }}
                            className={`w-full h-[48px] bg-white border rounded-[10px] px-4 pr-14 text-[14px] font-bold outline-none transition-all ${errors.customerName ? 'border-red-500' : 'border-[#E5E7EB] focus:border-[#073318]'}`}
                        />
                        {formData.customerId && !isCustomerDropdownOpen && (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleCustomerChange(''); // Assuming empty ID clears it
                                    // Actually, looking at handleCustomerChange in AddSalesInvoice, it needs a valid ID.
                                    // I should probably pass null or empty string and handle it there, 
                                    // OR just manually clear the formData fields here if possible, 
                                    // but setFormData is available.
                                    setFormData(prev => ({
                                        ...prev,
                                        customerId: '',
                                        customerName: '',
                                        customerType: '',
                                        address: '',
                                        gstNo: '',
                                        creditDays: 0,
                                        customerState: '',
                                        challanIds: [],
                                        soId: '',
                                        soNumber: ''
                                    }));
                                    setCustomerSearch('');
                                }}
                                className="absolute right-10 top-1/2 -translate-y-1/2 text-gray-400 hover:text-red-500 transition-colors"
                            >
                                <X size={16} />
                            </button>
                        )}
                        <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={18} />

                        {isCustomerDropdownOpen && (
                            <>
                                <div className="fixed inset-0 z-[65]" onClick={() => setIsCustomerDropdownOpen(false)}></div>
                                <div className="absolute top-full left-0 w-full mt-1 bg-white border border-[#E5E7EB] rounded-[16px] shadow-[0_10px_30px_rgba(0,0,0,0.1)] z-[70] overflow-hidden border-t-4 border-t-emerald-800">
                                    <div className="max-h-[300px] overflow-y-auto custom-scrollbar">
                                        {filteredCustomers.map(c => (
                                            <button
                                                key={c.id}
                                                onClick={() => {
                                                    handleCustomerChange(c.id);
                                                    setCustomerSearch(c.customerName || c.accountName);
                                                    setIsCustomerDropdownOpen(false);
                                                }}
                                                className="w-full text-left px-5 py-3.5 hover:bg-emerald-50 transition-all border-b border-[#F3F4F6] last:border-0"
                                            >
                                                <div className="font-bold text-[#111827] text-[15px]">{c.customerName || c.accountName}</div>
                                                <div className="text-[12px] text-gray-400 mt-0.5 font-medium">{c.gstNo || t('common:no_gst_number', 'No GST Number')}</div>
                                            </button>
                                        ))}
                                        {filteredCustomers.length === 0 && (
                                            <div className="px-5 py-8 text-[13px] text-gray-400 italic text-center">{t('modules:no_results_for')} "{customerSearch}"</div>
                                        )}
                                    </div>
                                    <div className="p-3 bg-gray-50 border-t border-[#F3F4F6]">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (onAddCustomer) {
                                                    onAddCustomer();
                                                } else {
                                                    navigate(`/seller/masters/account-master/add?redirect=${ROUTES.SALES_INVOICE_ADD}`);
                                                }
                                            }}
                                            className="w-full flex items-center justify-center gap-2 py-3 bg-[#073318] text-white rounded-[10px] text-[14px] font-bold shadow-md hover:bg-[#052611] transition-all"
                                        >
                                            <Plus size={16} /> {t('modules:add_new_customer')}
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                    {errors.customerName && <p className="text-red-500 text-[12px] mt-1 font-medium italic">*{errors.customerName}</p>}
                </div>

                {/* 2. Customer Type */}
                <div className="space-y-2">
                    <label className="text-[14px] font-semibold text-[#374151]">{t('modules:customerType')} <span className="text-red-500">*</span></label>
                    <input
                        type="text"
                        readOnly
                        value={formData.customerType || ''}
                        placeholder={t('modules:auto_fetched_customer')}
                        className="w-full h-[48px] bg-gray-50 border border-[#E5E7EB] rounded-[10px] px-4 text-[14px] font-bold outline-none text-gray-500 cursor-not-allowed shadow-sm"
                    />
                </div>

                {/* 3. Credit Days */}
                <div className="space-y-2">
                    <label className="text-[14px] font-semibold text-[#374151]">{t('modules:creditDays')} <span className="text-red-500">*</span></label>
                    <input
                        type="number"
                        min="0"
                        placeholder={t('modules:enter_credit_days_placeholder')}
                        value={formData.creditDays !== undefined && formData.creditDays !== null && formData.creditDays !== '' ? formData.creditDays : ''}
                        onChange={(e) => setFormData(prev => ({ ...prev, creditDays: e.target.value }))}
                        readOnly={!!formData.soId || (formData.challanIds && formData.challanIds.length > 0)}
                        className={`w-full h-[48px] border rounded-[10px] px-4 text-[14px] font-bold outline-none transition-all shadow-sm ${
                            (formData.soId || (formData.challanIds && formData.challanIds.length > 0))
                                ? 'bg-gray-50 border-[#E5E7EB] text-gray-500 cursor-not-allowed'
                                : `bg-white focus:border-[#073318] ${errors.creditDays ? 'border-red-500' : 'border-[#E5E7EB]'}`
                        }`}
                    />
                    {errors.creditDays && <p className="text-red-500 text-[12px] mt-1 font-medium italic">*{errors.creditDays}</p>}
                </div>

                {/* 4. Address */}
                <div className="space-y-2">
                    <label className="text-[14px] font-semibold text-[#374151]">{t('modules:address')} <span className="text-red-500">*</span></label>
                    <input
                        type="text"
                        readOnly
                        value={formData.address || ''}
                        placeholder={t('modules:auto_fetched_customer')}
                        className="w-full h-[48px] bg-gray-50 border border-[#E5E7EB] rounded-[10px] px-4 text-[14px] font-bold outline-none text-gray-500 cursor-not-allowed shadow-sm"
                    />
                    {errors.address && <p className="text-red-500 text-[12px] mt-1 font-medium italic">*{errors.address}</p>}
                </div>

                {/* 5. GST Number (Optional) */}
                <div className="space-y-2">
                    <label className="text-[14px] font-semibold text-[#374151]">{t('modules:gst_number_optional')}</label>
                    <input
                        type="text"
                        readOnly
                        value={formData.gstNo || ''}
                        placeholder={t('modules:auto_fetched_customer')}
                        className="w-full h-[48px] bg-gray-50 border border-[#E5E7EB] rounded-[10px] px-4 text-[14px] font-bold outline-none text-gray-500 cursor-not-allowed shadow-sm"
                    />
                </div>

                {/* 6. SO Number (Optional) */}
                <div className="space-y-2">
                    <label className="text-[14px] font-semibold text-[#374151]">{t('modules:so_number_optional')}</label>
                    <div className="relative">
                        <select
                            className="w-full h-[48px] bg-white border border-[#E5E7EB] rounded-[10px] px-4 pr-14 text-[14px] font-bold outline-none focus:border-[#073318] appearance-none"
                            value={formData.soId || ""}
                            onChange={(e) => handleSOChange(e.target.value)}
                        >
                            <option value="">{t('modules:enter_so_number')}</option>
                            {sos.map(p => <option key={p.id} value={p.id}>{p.soNumber}</option>)}
                            {formData.soNumber && !sos.find(s => String(s.id) === String(formData.soId)) && (
                                <option value={formData.soId}>{formData.soNumber}</option>
                            )}
                        </select>
                        {formData.soId && (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleSOChange("");
                                }}
                                className="absolute right-10 top-1/2 -translate-y-1/2 text-gray-400 hover:text-red-500 transition-colors z-10"
                            >
                                <X size={16} />
                            </button>
                        )}
                        <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={18} />
                    </div>
                </div>

                {/* 7. Customer Invoice Date */}
                <DateInput
                    label={t('modules:customer_invoice_date')}
                    required
                    value={formData.customerInvoiceDate}
                    minDate={minDate}
                    maxDate={maxDate}
                    isLocked={isLocked}
                    onChange={(val) => setFormData({ ...formData, customerInvoiceDate: val })}
                    error={errors.customerInvoiceDate}
                />

                {/* 8. Booking Date */}
                <DateInput
                    label={t('modules:booking_date_current')}
                    required
                    value={formData.bookingDate}
                    isLocked={true}
                    onChange={() => {}}
                />

                {/* 9. Customer Invoice Number */}
                <div className="space-y-2">
                    <label className="text-[14px] font-semibold text-[#374151]">{t('modules:customer_invoice_number')} <span className="text-red-500">*</span></label>
                    <input
                        type="text"
                        placeholder={t('modules:enter_customer_invoice_number')}
                        value={formData.customerInvoiceNumber || ''}
                        onChange={(e) => setFormData({ ...formData, customerInvoiceNumber: e.target.value })}
                        className={`w-full h-[48px] bg-white border rounded-[10px] px-4 text-[14px] font-bold outline-none focus:border-[#073318] transition-all ${errors.customerInvoiceNumber ? 'border-red-500' : 'border-[#E5E7EB]'}`}
                    />
                    {errors.customerInvoiceNumber && <p className="text-red-500 text-[12px] mt-1 font-medium italic">*{errors.customerInvoiceNumber}</p>}
                </div>

                {/* 10. Customer Challan Number (Optional) */}
                <div className="space-y-2 relative">
                    <label className="text-[14px] font-semibold text-[#374151]">{t('modules:customer_challan_number_optional')}</label>
                    <ChallanMultiSelect
                        challans={challans}
                        selectedIds={formData.challanIds || []}
                        onChange={(ids) => handleChallanChange(ids)}
                    />
                </div>

                {/* 11. Cost Centre * */}
                <CostCentreSelect
                    value={formData.cost_centre_id}
                    onChange={(val) => {
                        setFormData(prev => ({ ...prev, cost_centre_id: val }));
                        if (errors.cost_centre_id) setErrors(prev => ({ ...prev, cost_centre_id: '' }));
                    }}
                    costCentres={costCentres}
                    onCostCentreCreated={(newCC) => {
                        setCostCentres(prev => [...prev, newCC]);
                        setFormData(prev => ({ ...prev, cost_centre_id: String(newCC.id) }));
                        if (errors.cost_centre_id) setErrors(prev => ({ ...prev, cost_centre_id: '' }));
                    }}
                    onSaveDraft={onSaveDraft}
                    error={errors.cost_centre_id}
                    isLocked={isLockedSalesMeta}
                    lockedReason={isLockedSalesMeta ? (Boolean(formData.soId || formData.soNumber || (formData.challanIds && formData.challanIds.length > 0)) ? '(Inherited from SO/DC)' : '(Locked)') : ''}
                />

                {/* 12. Vertical * */}
                <div className="space-y-2">
                    <label className="text-[14px] font-semibold text-[#374151]">
                        {t('modules:vertical', 'Vertical')} <span className="text-red-500">*</span>
                        {isLockedSalesMeta && (
                            <span className="text-[12px] text-gray-400 font-normal ml-1.5">
                                {Boolean(formData.soId || formData.soNumber || (formData.challanIds && formData.challanIds.length > 0)) ? '(Inherited from SO/DC)' : '(Locked)'}
                            </span>
                        )}
                    </label>
                    {isLockedSalesMeta ? (
                        <div className="w-full h-[48px] bg-gray-50 border border-[#E5E7EB] rounded-[10px] px-4 text-[14px] text-gray-600 font-bold flex items-center justify-between cursor-not-allowed shadow-sm">
                            <span>
                                {departments.find(d => String(d.id) === String(formData.department_id))?.departmentName || 'Locked'}
                            </span>
                            <Lock size={16} className="text-gray-400" />
                        </div>
                    ) : (
                        <div className="relative">
                            <select
                                className={`w-full h-[48px] bg-white border rounded-[10px] px-4 pr-10 text-[14px] font-bold outline-none transition-all appearance-none cursor-pointer ${
                                    errors.department_id ? 'border-red-500' : 'border-[#E5E7EB] focus:border-[#073318]'
                                }`}
                                value={formData.department_id || ""}
                                onChange={handleVerticalChange}
                            >
                                <option value="">{t('modules:select_vertical', 'Select Vertical')}</option>
                                {departments.map(d => (
                                    <option key={d.id} value={d.id}>
                                        {d.departmentName}
                                    </option>
                                ))}
                            </select>
                            <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={18} />
                        </div>
                    )}
                    {errors.department_id && <p className="text-red-500 text-[12px] mt-1 font-medium italic">*{errors.department_id}</p>}
                </div>

                {/* 13. Salesperson * */}
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <label className="text-[14px] font-semibold text-[#374151]">
                            {t('modules:salesperson', 'Salesperson')} <span className="text-red-500">*</span>
                            {isLockedSalesMeta && (
                                <span className="text-[12px] text-gray-400 font-normal ml-1.5">
                                    {Boolean(formData.soId || formData.soNumber || (formData.challanIds && formData.challanIds.length > 0)) ? '(Inherited from SO/DC)' : '(Locked)'}
                                </span>
                            )}
                        </label>
                        {!isLockedSalesMeta && formData.department_id && (
                            <button
                                type="button"
                                onClick={() => setIsAddSalespersonModalOpen(true)}
                                className="text-[12px] font-bold text-[#073318] hover:underline cursor-pointer"
                            >
                                + Add New Salesperson
                            </button>
                        )}
                    </div>
                    {isLockedSalesMeta ? (
                        <div className="w-full h-[48px] bg-gray-50 border border-[#E5E7EB] rounded-[10px] px-4 text-[14px] text-gray-600 font-bold flex items-center justify-between cursor-not-allowed shadow-sm">
                            <span>
                                {(() => {
                                    const sp = employees.find(emp => String(emp.id) === String(formData.salesperson_id));
                                    return sp ? `${sp.name}${sp.employeeCode ? ` (${sp.employeeCode})` : ''}` : 'Locked';
                                })()}
                            </span>
                            <Lock size={16} className="text-gray-400" />
                        </div>
                    ) : (
                        <div className="relative">
                            <select
                                disabled={!formData.department_id}
                                className={`w-full h-[48px] border rounded-[10px] px-4 pr-10 text-[14px] font-bold outline-none transition-all appearance-none ${
                                    !formData.department_id
                                        ? 'bg-gray-50 border-gray-200 text-gray-400 cursor-not-allowed'
                                        : (errors.salesperson_id ? 'bg-white border-red-500 cursor-pointer' : 'bg-white border-[#E5E7EB] focus:border-[#073318] cursor-pointer')
                                }`}
                                value={formData.salesperson_id || ""}
                                onChange={(e) => {
                                    setFormData(prev => ({ ...prev, salesperson_id: e.target.value }));
                                }}
                            >
                                <option value="">
                                    {!formData.department_id
                                        ? "Select Vertical first"
                                        : (filteredEmployees.length === 0 ? "No salespersons found for this Vertical" : t('modules:select_salesperson', 'Select Salesperson'))}
                                </option>
                                {filteredEmployees.map(emp => (
                                    <option key={emp.id} value={emp.id}>
                                        {emp.name} {emp.employeeCode ? `(${emp.employeeCode})` : ''}
                                    </option>
                                ))}
                            </select>
                            <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={18} />
                        </div>
                    )}
                    {errors.salesperson_id && <p className="text-red-500 text-[12px] mt-1 font-medium italic">*{errors.salesperson_id}</p>}
                </div>
            </div>

            <AddOwnerModal
                isOpen={isAddSalespersonModalOpen}
                onClose={() => setIsAddSalespersonModalOpen(false)}
                defaultVertical={selectedVertical}
                verticalList={departments}
                onSuccess={(newEmp) => {
                    setEmployees(prev => [...prev, newEmp]);
                    setFormData(prev => ({ ...prev, salesperson_id: String(newEmp.id) }));
                }}
            />
        </div>
    );
};

export default InvoiceForm;

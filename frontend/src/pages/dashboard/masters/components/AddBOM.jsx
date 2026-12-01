import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    ArrowLeft,
    Plus,
    Trash2,
    Save,
    CheckCircle2,
    AlertCircle,
    Calendar,
    Hash,
    Package,
    Layers,
    Info,
    RefreshCw,
    ChevronDown,
    Search,
    Check,
    X
} from 'lucide-react';
import toast from 'react-hot-toast';
import bomService from '../../../../services/bomService';
import productService from '../../../../services/productService';
import { ROUTES } from '../../../../constants/routes';

const AddBOM = ({ onBack, onSuccess, bomId: propBomId, viewOnly = false }) => {
    const { t } = useTranslation(['modules', 'common']);
    const navigate = useNavigate();
    const params = useParams();
    const bomId = propBomId || params.id;
    const isEditMode = Boolean(bomId) && !viewOnly;
    const isViewMode = Boolean(bomId) && viewOnly;

    // Helper: today's date in YYYY-MM-DD
    const getTodayDate = () => {
        const d = new Date();
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    // Form state
    const [formData, setFormData] = useState({
        bomDate: getTodayDate(),
        bomNumber: '',
        productId: '',
        quantity: 1,
        description: '',
    });

    // Item rows state
    const [items, setItems] = useState([]);

    const [productsList, setProductsList] = useState([]);
    const [existingBOMs, setExistingBOMs] = useState([]);
    const [loadingProducts, setLoadingProducts] = useState(false);
    const [loadingBom, setLoadingBom] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [errors, setErrors] = useState({});

    // Raw Materials Multi-Select Dropdown state
    const [isRawDropdownOpen, setIsRawDropdownOpen] = useState(false);
    const [rawSearchTerm, setRawSearchTerm] = useState('');
    const rawDropdownRef = useRef(null);

    // Close multi-select dropdown on click outside
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (rawDropdownRef.current && !rawDropdownRef.current.contains(e.target)) {
                setIsRawDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Currency Formatter
    const formatCurrency = (val) => {
        const num = Number(val) || 0;
        return num.toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    };

    // Load active products from Product Master and existing BOMs
    const fetchMasterData = async (silent = false) => {
        if (!silent) setLoadingProducts(true);
        try {
            const [prodRes, bomRes] = await Promise.all([
                productService.getProducts({ limit: 1000, status: 'ACTIVE' }),
                bomService.getBOMs({ limit: 1000 }).catch(() => null)
            ]);
            const list = prodRes?.products || prodRes?.data || (Array.isArray(prodRes) ? prodRes : []);
            setProductsList(list);

            const boms = bomRes?.boms || bomRes?.data || (Array.isArray(bomRes) ? bomRes : []);
            setExistingBOMs(boms);
        } catch (err) {
            console.error('Failed to load products for BOM:', err);
            if (!silent) toast.error('Failed to load products from Product Master');
        } finally {
            if (!silent) setLoadingProducts(false);
        }
    };

    useEffect(() => {
        fetchMasterData();

        // Refetch when window gains focus (e.g. user added product in another tab)
        const handleWindowFocus = () => {
            fetchMasterData(true);
        };
        window.addEventListener('focus', handleWindowFocus);

        // Custom event listener for product updates within the same application
        const handleProductsUpdated = () => {
            fetchMasterData(true);
        };
        window.addEventListener('productsUpdated', handleProductsUpdated);

        return () => {
            window.removeEventListener('focus', handleWindowFocus);
            window.removeEventListener('productsUpdated', handleProductsUpdated);
        };
    }, []);

    // Load initial BOM number or fetch existing BOM for edit/view
    useEffect(() => {
        let isMounted = true;

        const initForm = async () => {
            if (bomId) {
                // Fetch existing BOM
                setLoadingBom(true);
                try {
                    const data = await bomService.getBOMById(bomId);
                    if (isMounted && data) {
                        const dateFormatted = data.bomDate
                            ? new Date(data.bomDate).toISOString().split('T')[0]
                            : getTodayDate();

                        setFormData({
                            bomDate: dateFormatted,
                            bomNumber: data.bomNumber || '',
                            productId: data.productId || '',
                            quantity: data.quantity || 1,
                            description: data.description || '',
                        });

                        if (data.items && data.items.length > 0) {
                            setItems(data.items.map((item, idx) => ({
                                id: `row-${idx + 1}-${Date.now()}`,
                                productId: item.productId,
                                productName: item.productName || item.product?.product_name || '',
                                productCode: item.product?.product_code || '',
                                quantity: item.quantity,
                                rate: item.rate,
                                amount: item.amount || (item.quantity * item.rate),
                                description: item.description || '',
                                uom: item.uom || item.product?.uom?.gst_uom || '',
                            })));
                        }
                    }
                } catch (err) {
                    console.error('Failed to fetch BOM details:', err);
                    toast.error('Failed to load BOM details');
                    handleBack();
                } finally {
                    if (isMounted) setLoadingBom(false);
                }
            } else {
                // Generate sequential BOM number for new BOM
                try {
                    const res = await bomService.generateBOMNumber();
                    if (isMounted && res?.bomNumber) {
                        setFormData((prev) => ({ ...prev, bomNumber: res.bomNumber }));
                    }
                } catch (err) {
                    console.error('Error generating BOM number:', err);
                    // Fallback
                    if (isMounted) {
                        setFormData((prev) => ({ ...prev, bomNumber: 'BOM0001' }));
                    }
                }
            }
        };

        initForm();
        return () => { isMounted = false; };
    }, [bomId]);

    // Handle Back navigation
    const handleBack = () => {
        if (onBack) {
            onBack();
        } else {
            navigate('/seller/masters/bom-master');
        }
    };

    // Handle main form changes
    const handleFormChange = (field, value) => {
        let finalVal = value;
        if (field === 'bomDate' && value) {
            const today = getTodayDate();
            if (value > today) {
                setErrors((prev) => ({ ...prev, bomDate: 'Future dates are not allowed' }));
                toast.error('Future dates are not allowed');
                return;
            }
        }
        if (field === 'productId') {
            const selectedProdId = value ? Number(value) : null;
            // Check if another BOM already exists for this finished product
            if (selectedProdId) {
                const duplicateBom = existingBOMs.find((b) => {
                    const bProdId = Number(b.productId || b.product?.id);
                    const bId = Number(b.id);
                    // Exclude current BOM if editing
                    if (isEditMode && bomId && bId === Number(bomId)) return false;
                    return bProdId === selectedProdId;
                });
                if (duplicateBom) {
                    setErrors((prev) => ({
                        ...prev,
                        productId: `A BOM (${duplicateBom.bomNumber || 'already created'}) already exists for this Finished Product.`
                    }));
                }
                // If the selected finished product was already selected in raw materials, remove it
                setItems((prev) => prev.filter((it) => Number(it.productId) !== selectedProdId));
            }
        }
        setFormData((prev) => ({ ...prev, [field]: finalVal }));
        if (errors[field]) {
            setErrors((prev) => {
                const next = { ...prev };
                delete next[field];
                return next;
            });
        }
    };

    // Calculate total amount of all component items
    const totalAmount = useMemo(() => {
        return items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    }, [items]);

    // Handle Item Row changes
    const handleItemChange = (index, field, value) => {
        setItems((prevItems) => {
            const updated = [...prevItems];
            const currentItem = { ...updated[index] };

            if (field === 'productId') {
                const selectedProd = productsList.find((p) => String(p.id) === String(value));
                currentItem.productId = value ? Number(value) : '';
                currentItem.productName = selectedProd?.product_name || '';
                currentItem.uom = selectedProd?.uom?.gst_uom || '';
                // If rate not set or 0, check product rate/price if available
                if (!currentItem.rate && selectedProd?.purchaseRate) {
                    currentItem.rate = Number(selectedProd.purchaseRate);
                }
                const qty = Number(currentItem.quantity) || 0;
                const rate = Number(currentItem.rate) || 0;
                currentItem.amount = Number((qty * rate).toFixed(2));
            } else if (field === 'quantity') {
                const numVal = value === '' ? '' : Math.max(0, parseFloat(value) || 0);
                currentItem.quantity = numVal;
                const rate = Number(currentItem.rate) || 0;
                currentItem.amount = Number(((Number(numVal) || 0) * rate).toFixed(2));
            } else if (field === 'rate') {
                const numVal = value === '' ? '' : Math.max(0, parseFloat(value) || 0);
                currentItem.rate = numVal;
                const qty = Number(currentItem.quantity) || 0;
                currentItem.amount = Number((qty * (Number(numVal) || 0)).toFixed(2));
            } else {
                currentItem[field] = value;
            }

            updated[index] = currentItem;
            return updated;
        });

        // Clear row error if any
        if (errors[`item_${index}_${field}`]) {
            setErrors((prev) => {
                const next = { ...prev };
                delete next[`item_${index}_${field}`];
                return next;
            });
        }
    };

    // Toggle multi-select of raw material product
    const handleToggleRawProduct = (product) => {
        const prodId = Number(product.id);
        const existingIdx = items.findIndex((it) => Number(it.productId) === prodId);

        if (existingIdx !== -1) {
            // Already selected -> unselect / remove row
            setItems((prev) => prev.filter((_, i) => i !== existingIdx));
        } else {
            // Add new row for selected product
            const rate = Number(product.purchaseRate || 0);
            const qty = 1;
            const newRow = {
                id: `row-${prodId}-${Date.now()}`,
                productId: prodId,
                productName: product.product_name,
                productCode: product.product_code || '',
                quantity: qty,
                rate: rate,
                amount: Number((qty * rate).toFixed(2)),
                description: '',
                uom: product.uom?.gst_uom || '',
            };
            setItems((prev) => [...prev, newRow]);
        }
    };

    // Remove a component item row (via table trash or chip cross)
    const handleRemoveItem = (index) => {
        setItems((prev) => prev.filter((_, i) => i !== index));
    };

    // Form Validation
    const validate = () => {
        const newErrors = {};

        if (!formData.bomDate) {
            newErrors.bomDate = 'Date is required';
        } else if (formData.bomDate > getTodayDate()) {
            newErrors.bomDate = 'Future dates are not allowed';
        }
        if (!formData.bomNumber) {
            newErrors.bomNumber = 'BOM Number is required';
        }
        if (!formData.productId) {
            newErrors.productId = 'Main Product is required';
        } else {
            const selectedProdId = Number(formData.productId);
            const duplicateBom = existingBOMs.find((b) => {
                const bProdId = Number(b.productId || b.product?.id);
                const bId = Number(b.id);
                if (isEditMode && bomId && bId === Number(bomId)) return false;
                return bProdId === selectedProdId;
            });
            if (duplicateBom) {
                newErrors.productId = 'A BOM already exists for this Finished Product.';
            }
        }
        if (!formData.quantity || Number(formData.quantity) <= 0) {
            newErrors.quantity = 'Quantity must be greater than 0';
        }

        if (!items || items.length === 0) {
            newErrors.items = 'At least one component item is required';
        } else {
            items.forEach((item, index) => {
                if (!item.productId) {
                    newErrors[`item_${index}_productId`] = 'Product is required';
                }
                if (!item.quantity || Number(item.quantity) <= 0) {
                    newErrors[`item_${index}_quantity`] = 'Qty > 0 required';
                }
                if (item.rate === '' || Number(item.rate) < 0) {
                    newErrors[`item_${index}_rate`] = 'Rate >= 0 required';
                }
                if (!item.description || !item.description.trim()) {
                    newErrors[`item_${index}_description`] = 'Description is required';
                }
            });
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    // Save BOM
    const handleSave = async (e) => {
        if (e) e.preventDefault();

        if (!validate()) {
            toast.error('Please correct all validation errors highlighted in the form.');
            return;
        }

        setIsSaving(true);
        try {
            const payload = {
                bomDate: formData.bomDate,
                bomNumber: formData.bomNumber,
                productId: Number(formData.productId),
                quantity: Number(formData.quantity),
                description: formData.description?.trim() || null,
                items: items.map((item) => ({
                    productId: Number(item.productId),
                    productName: item.productName || 'Component',
                    quantity: Number(item.quantity),
                    rate: Number(item.rate),
                    amount: Number((Number(item.quantity) * Number(item.rate)).toFixed(2)),
                    description: item.description?.trim(),
                    uom: item.uom || ''
                }))
            };

            if (isEditMode) {
                await bomService.updateBOM(bomId, payload);
                toast.success(`BOM ${formData.bomNumber} updated successfully!`);
            } else {
                const res = await bomService.createBOM(payload);
                toast.success(`BOM ${res?.bomNumber || formData.bomNumber} created successfully!`);
            }

            if (onSuccess) {
                onSuccess();
            } else {
                handleBack();
            }
        } catch (err) {
            console.error('Failed to save BOM:', err);
            const errMsg = err?.response?.data?.message || err?.message || 'Failed to save BOM';
            toast.error(Array.isArray(errMsg) ? errMsg.join(', ') : errMsg);
        } finally {
            setIsSaving(false);
        }
    };

    if (loadingBom) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[400px] bg-white rounded-[20px] border border-[#E5E7EB] p-8">
                <RefreshCw className="w-8 h-8 text-[#073318] animate-spin mb-3" />
                <p className="text-[15px] font-semibold text-[#4B5563]">Loading BOM Details...</p>
            </div>
        );
    }

    return (
        <div className="w-full flex flex-col gap-6">
            {/* Top Bar / Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[#E5E7EB]">
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={handleBack}
                        className="flex items-center justify-center w-10 h-10 rounded-[10px] border border-[#E5E7EB] bg-white text-[#4B5563] hover:text-[#073318] hover:border-[#073318] hover:bg-emerald-50/50 transition-all shadow-sm"
                        title="Back to BOM Master"
                    >
                        <ArrowLeft size={20} />
                    </button>
                    <div>
                        <h2 className="text-[20px] md:text-[24px] font-bold text-[#111827] tracking-tight flex items-center gap-2">
                            {isViewMode ? 'View BOM' : isEditMode ? 'Edit BOM' : 'Base Of Materials (BOM)'}
                            {formData.bomNumber && (
                                <span className="text-[14px] font-mono font-bold bg-[#073318]/10 text-[#073318] px-2.5 py-0.5 rounded-full border border-[#073318]/20">
                                    {formData.bomNumber}
                                </span>
                            )}
                        </h2>
                        <p className="text-[13px] text-[#6B7280]">
                            Define product formulation, raw material components, and standard manufacturing rates.
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    {isViewMode && (
                        <button
                            type="button"
                            onClick={() => {
                                navigate(`/seller/masters/bom-master/edit/${bomId}`);
                            }}
                            className="flex items-center gap-2 px-6 h-[42px] bg-[#073318] hover:bg-[#04200f] text-white rounded-[10px] text-[14px] font-bold shadow-md hover:shadow-lg transition-all active:scale-[0.98]"
                        >
                            <Edit3 size={16} />
                            Edit BOM
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={handleBack}
                        disabled={isSaving}
                        className="flex items-center gap-2 px-5 h-[42px] border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#4B5563] hover:bg-gray-100 transition-all bg-white shadow-sm"
                    >
                        <ArrowLeft size={16} />
                        Back
                    </button>

                    {!isViewMode && (
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={isSaving}
                            className="flex items-center gap-2 px-6 h-[42px] bg-[#073318] hover:bg-[#04200f] text-white rounded-[10px] text-[14px] font-bold shadow-md hover:shadow-lg transition-all active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                            {isSaving ? (
                                <>
                                    <RefreshCw size={16} className="animate-spin" />
                                    Saving...
                                </>
                            ) : (
                                <>
                                    <Save size={16} />
                                    Save BOM
                                </>
                            )}
                        </button>
                    )}
                </div>
            </div>

            {/* Main Header Form Card */}
            <div className="bg-white rounded-[18px] border border-[#E5E7EB] p-6 shadow-[0_4px_20px_rgba(0,0,0,0.02)]">
                <div className="flex items-center gap-2 pb-4 mb-5 border-b border-gray-100">
                    <Package size={20} className="text-[#073318]" />
                    <h3 className="text-[16px] font-bold text-[#111827]">
                        Finished Goods
                    </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                    {/* 1. Date Field */}
                    <div className="flex flex-col gap-1.5">
                        <label className="text-[13px] font-bold text-[#374151] flex items-center gap-1">
                            <Calendar size={14} className="text-gray-400" />
                            Date <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="date"
                            disabled={isViewMode}
                            max={getTodayDate()}
                            value={formData.bomDate}
                            onChange={(e) => handleFormChange('bomDate', e.target.value)}
                            className={`h-[42px] px-3.5 bg-white border ${errors.bomDate ? 'border-red-500' : 'border-[#E5E7EB]'} rounded-[10px] text-[14px] font-medium text-[#111827] focus:outline-none focus:border-[#073318] focus:ring-1 focus:ring-[#073318] transition-all`}
                        />
                        {errors.bomDate && (
                            <span className="text-[12px] font-medium text-red-500 flex items-center gap-1">
                                <AlertCircle size={12} /> {errors.bomDate}
                            </span>
                        )}
                    </div>

                    {/* 2. BOM No. (Autogenerated, Unique, Sequential) */}
                    <div className="flex flex-col gap-1.5">
                        <label className="text-[13px] font-bold text-[#374151] flex items-center gap-1">
                            <Hash size={14} className="text-gray-400" />
                            BOM No. <span className="text-red-500">*</span>
                            <span className="text-[11px] font-normal text-gray-400 ml-auto">(System Generated)</span>
                        </label>
                        <input
                            type="text"
                            readOnly
                            disabled
                            value={formData.bomNumber}
                            placeholder="Generating..."
                            className="h-[42px] px-3.5 bg-gray-50 border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold font-mono text-[#073318] cursor-not-allowed shadow-inner"
                        />
                        {errors.bomNumber && (
                            <span className="text-[12px] font-medium text-red-500 flex items-center gap-1">
                                <AlertCircle size={12} /> {errors.bomNumber}
                            </span>
                        )}
                    </div>

                    {/* 3. Finished Product (Product Master Dropdown) */}
                    <div className="flex flex-col gap-1.5">
                        <label className="text-[13px] font-bold text-[#374151] flex items-center gap-1">
                            <Package size={14} className="text-gray-400" />
                            Product <span className="text-red-500">*</span>
                        </label>
                        <select
                            disabled={isViewMode}
                            value={formData.productId}
                            onFocus={() => fetchMasterData(true)}
                            onChange={(e) => handleFormChange('productId', e.target.value)}
                            className={`h-[42px] px-3 bg-white border ${errors.productId ? 'border-red-500' : 'border-[#E5E7EB]'} rounded-[10px] text-[14px] font-medium text-[#111827] focus:outline-none focus:border-[#073318] focus:ring-1 focus:ring-[#073318] transition-all`}
                        >
                            <option value="">-- Select Main Finished Product --</option>
                            {productsList.map((prod) => {
                                const prodId = Number(prod.id);
                                const duplicateBom = existingBOMs.find((b) => {
                                    const bProdId = Number(b.productId || b.product?.id);
                                    const bId = Number(b.id);
                                    if (isEditMode && bomId && bId === Number(bomId)) return false;
                                    return bProdId === prodId;
                                });
                                const isAlreadyUsed = Boolean(duplicateBom);

                                return (
                                    <option
                                        key={prod.id}
                                        value={prod.id}
                                        disabled={isAlreadyUsed}
                                        className={isAlreadyUsed ? 'text-gray-400 bg-gray-50' : 'text-[#111827]'}
                                    >
                                        {prod.product_name}{isAlreadyUsed ? ` (Already has BOM: ${duplicateBom.bomNumber})` : ''}
                                    </option>
                                );
                            })}
                        </select>
                        {errors.productId && (
                            <span className="text-[12px] font-medium text-red-500 flex items-center gap-1">
                                <AlertCircle size={12} /> {errors.productId}
                            </span>
                        )}
                    </div>

                    {/* 4. Output Quantity */}
                    <div className="flex flex-col gap-1.5">
                        <label className="text-[13px] font-bold text-[#374151] flex items-center gap-1">
                            <Layers size={14} className="text-gray-400" />
                            Quantity <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="number"
                            min="0.0001"
                            step="any"
                            disabled={isViewMode}
                            value={formData.quantity}
                            onChange={(e) => handleFormChange('quantity', e.target.value)}
                            className={`h-[42px] px-3.5 bg-white border ${errors.quantity ? 'border-red-500' : 'border-[#E5E7EB]'} rounded-[10px] text-[14px] font-bold text-[#111827] focus:outline-none focus:border-[#073318] focus:ring-1 focus:ring-[#073318] transition-all`}
                            placeholder="Output Quantity"
                        />
                        {errors.quantity && (
                            <span className="text-[12px] font-medium text-red-500 flex items-center gap-1">
                                <AlertCircle size={12} /> {errors.quantity}
                            </span>
                        )}
                    </div>
                </div>

                {/* Optional overall notes */}
                <div className="mt-4 pt-3 border-t border-gray-100 flex flex-col gap-1.5">
                    <label className="text-[13px] font-semibold text-[#4B5563] flex items-center gap-1">
                        <Info size={14} className="text-gray-400" />
                        BOM Notes / Process Remarks (Optional)
                    </label>
                    <input
                        type="text"
                        disabled={isViewMode}
                        value={formData.description}
                        onChange={(e) => handleFormChange('description', e.target.value)}
                        placeholder="e.g. Standard manufacturing batch size, assembly instructions, or machine line remarks"
                        className="h-[40px] px-3.5 bg-white border border-[#E5E7EB] rounded-[10px] text-[13px] font-medium text-[#111827] focus:outline-none focus:border-[#073318] focus:ring-1 focus:ring-[#073318]"
                    />
                </div>
            </div>

            {/* BOM Items Table Section */}
            <div className="bg-white rounded-[18px] border border-[#E5E7EB] shadow-[0_4px_20px_rgba(0,0,0,0.02)] overflow-hidden">
                {/* Table Header Action Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between p-5 border-b border-[#F3F4F6] bg-gray-50/50 gap-3">
                    <div>
                        <h3 className="text-[16px] font-bold text-[#111827] flex items-center gap-2">
                            Raw Materials
                            <span className="text-[12px] font-bold bg-[#073318] text-white px-2 py-0.5 rounded-full">
                                {items.filter(i => Boolean(i.productId)).length} {items.filter(i => Boolean(i.productId)).length === 1 ? 'Item' : 'Items'}
                            </span>
                        </h3>
                        <p className="text-[13px] text-[#6B7280]">
                            Select raw materials from the dropdown to automatically generate component rows.
                        </p>
                    </div>
                </div>

                {/* Multi-Select Raw Materials Bar */}
                {!isViewMode && (
                    <div className="p-4 sm:p-5 border-b border-[#F3F4F6] bg-white">
                        <label className="text-[13px] font-bold text-[#374151] flex items-center gap-1.5 mb-2">
                            <Package size={15} className="text-[#073318]" />
                            Select Raw Materials (Multi-Select) <span className="text-red-500">*</span>
                        </label>

                        <div className="relative" ref={rawDropdownRef}>
                            {/* Trigger Box with Chips */}
                            <div
                                onClick={() => setIsRawDropdownOpen((prev) => !prev)}
                                className={`min-h-[44px] w-full bg-white border rounded-[10px] px-3 py-2 cursor-pointer transition-all flex flex-wrap gap-2 items-center ${
                                    isRawDropdownOpen
                                        ? 'border-[#073318] ring-2 ring-[#073318]/10'
                                        : 'border-[#E5E7EB] hover:border-gray-300'
                                }`}
                            >
                                {items.filter((it) => Boolean(it.productId)).length > 0 ? (
                                    <div className="flex flex-wrap gap-1.5 flex-1 items-center">
                                        {items
                                            .filter((it) => Boolean(it.productId))
                                            .map((it) => {
                                                const prod = productsList.find((p) => Number(p.id) === Number(it.productId));
                                                return (
                                                    <div
                                                        key={it.productId}
                                                        className="inline-flex items-center gap-1.5 bg-[#073318]/10 border border-[#073318]/20 px-2.5 py-1 rounded-[8px] text-[#073318] text-[12px] font-bold animate-in fade-in duration-150"
                                                    >
                                                        <span>{it.productName || prod?.product_name || `Product #${it.productId}`}</span>
                                                        <span
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleRemoveItem(items.findIndex((item) => Number(item.productId) === Number(it.productId)));
                                                            }}
                                                            className="hover:bg-[#073318]/20 p-0.5 rounded cursor-pointer transition-colors"
                                                            title="Remove"
                                                        >
                                                            <X size={13} />
                                                        </span>
                                                    </div>
                                                );
                                            })}
                                    </div>
                                ) : (
                                    <span className="text-gray-400 text-[13px]">
                                        -- Click to select multiple raw materials --
                                    </span>
                                )}

                                <div className="flex items-center gap-2 ml-auto shrink-0 pl-2">
                                    {items.filter((it) => Boolean(it.productId)).length > 0 && (
                                        <span className="text-[11px] font-bold bg-[#073318] text-white px-2 py-0.5 rounded-full">
                                            {items.filter((it) => Boolean(it.productId)).length} selected
                                        </span>
                                    )}
                                    <ChevronDown
                                        size={18}
                                        className={`text-gray-400 transition-transform duration-200 ${
                                            isRawDropdownOpen ? 'rotate-180' : ''
                                        }`}
                                    />
                                </div>
                            </div>

                            {/* Dropdown Menu */}
                            {isRawDropdownOpen && (
                                <div className="absolute z-50 top-[calc(100%+6px)] left-0 w-full bg-white border border-[#E5E7EB] rounded-[14px] shadow-[0_12px_40px_rgba(0,0,0,0.12)] overflow-hidden border-t-4 border-t-[#073318] animate-in fade-in duration-150">
                                    {/* Search Input */}
                                    <div className="p-3 border-b border-[#F3F4F6] bg-gray-50/70">
                                        <div className="relative">
                                            <Search
                                                size={15}
                                                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                                            />
                                            <input
                                                type="text"
                                                autoFocus
                                                value={rawSearchTerm}
                                                onChange={(e) => setRawSearchTerm(e.target.value)}
                                                onClick={(e) => e.stopPropagation()}
                                                placeholder="Search products by name or code..."
                                                className="w-full h-[36px] bg-white border border-[#E5E7EB] rounded-[8px] pl-9 pr-3 text-[13px] font-medium outline-none focus:border-[#073318]"
                                            />
                                        </div>
                                    </div>

                                    {/* Options List */}
                                    <div className="max-h-[260px] overflow-y-auto p-1.5 space-y-0.5">
                                        {productsList
                                            .filter((p) => Number(p.id) !== Number(formData.productId))
                                            .filter((p) => {
                                                const term = rawSearchTerm.toLowerCase();
                                                return (
                                                    (p.product_name || '').toLowerCase().includes(term) ||
                                                    (p.product_code || '').toLowerCase().includes(term)
                                                );
                                            }).length > 0 ? (
                                            productsList
                                                .filter((p) => Number(p.id) !== Number(formData.productId))
                                                .filter((p) => {
                                                    const term = rawSearchTerm.toLowerCase();
                                                    return (
                                                        (p.product_name || '').toLowerCase().includes(term) ||
                                                        (p.product_code || '').toLowerCase().includes(term)
                                                    );
                                                })
                                                .map((prod) => {
                                                    const isChecked = items.some(
                                                        (it) => Number(it.productId) === Number(prod.id)
                                                    );
                                                    return (
                                                        <div
                                                            key={prod.id}
                                                            onClick={() => handleToggleRawProduct(prod)}
                                                            className={`flex items-center gap-3 px-3 py-2 rounded-[8px] cursor-pointer text-[13px] font-medium transition-all ${
                                                                isChecked
                                                                    ? 'bg-emerald-50 text-[#073318] font-bold'
                                                                    : 'hover:bg-gray-50 text-[#374151]'
                                                            }`}
                                                        >
                                                            {/* Checkbox */}
                                                            <div
                                                                className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${
                                                                    isChecked
                                                                        ? 'bg-[#073318] border-[#073318] text-white'
                                                                        : 'border-gray-300 bg-white'
                                                                }`}
                                                            >
                                                                {isChecked && <Check size={12} strokeWidth={3} />}
                                                            </div>
                                                            <span className="flex-1">
                                                                {prod.product_name}{' '}
                                                                {prod.product_code ? (
                                                                    <span className="text-[11px] text-gray-400 font-normal">
                                                                        ({prod.product_code})
                                                                    </span>
                                                                ) : null}
                                                            </span>
                                                            {prod.uom?.gst_uom && (
                                                                <span className="text-[11px] px-2 py-0.5 bg-gray-100 rounded text-gray-500 font-mono">
                                                                    {prod.uom.gst_uom}
                                                                </span>
                                                            )}
                                                        </div>
                                                    );
                                                })
                                        ) : (
                                            <div className="py-6 text-center text-[13px] text-gray-400">
                                                No products found matching &ldquo;{rawSearchTerm}&rdquo;
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {errors.items && (
                    <div className="m-4 p-3 bg-red-50 border border-red-200 rounded-[10px] text-[13px] text-red-600 font-medium flex items-center gap-2">
                        <AlertCircle size={16} /> {errors.items}
                    </div>
                )}

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[850px]">
                        <thead>
                            <tr className="border-b border-[#E5E7EB] bg-gray-50/75 text-[12px] font-bold text-[#4B5563] uppercase tracking-wider">
                                <th className="py-3 px-4 w-[60px] text-center">Sr. No.</th>
                                <th className="py-3 px-4 min-w-[240px]">Product Name <span className="text-red-500">*</span></th>
                                <th className="py-3 px-4 w-[110px]">Qty <span className="text-red-500">*</span></th>
                                <th className="py-3 px-4 w-[120px]">Rate <span className="text-red-500">*</span></th>
                                <th className="py-3 px-4 w-[130px] text-right">Amount <span className="text-red-500">*</span></th>
                                <th className="py-3 px-4 min-w-[200px]">Description <span className="text-red-500">*</span></th>
                                {!isViewMode && <th className="py-3 px-4 w-[70px] text-center">Action</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F3F4F6] text-[14px]">
                            {items.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={isViewMode ? 6 : 7}
                                        onClick={() => !isViewMode && setIsRawDropdownOpen(true)}
                                        className={`py-12 text-center text-gray-400 ${!isViewMode ? 'cursor-pointer hover:bg-gray-50/70 transition-colors' : ''}`}
                                    >
                                        <div className="flex flex-col items-center justify-center gap-1.5">
                                            <Package size={32} className="text-gray-300 stroke-[1.5]" />
                                            <p className="text-[14px] font-bold text-gray-600">No raw materials selected</p>
                                            <p className="text-[12px] text-gray-400">
                                                Click here or use the &ldquo;Select Raw Materials&rdquo; dropdown above to select products.
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                items.map((item, index) => {
                                    const prodErr = errors[`item_${index}_productId`];
                                    const qtyErr = errors[`item_${index}_quantity`];
                                    const rateErr = errors[`item_${index}_rate`];
                                    const descErr = errors[`item_${index}_description`];

                                    return (
                                        <tr key={item.id} className="hover:bg-gray-50/50 transition-colors">
                                        {/* Sr. No. */}
                                        <td className="py-3 px-4 text-center font-bold text-[#6B7280]">
                                            {index + 1}
                                        </td>

                                        {/* Product Name (Plain Text Display) */}
                                        <td className="py-3 px-4">
                                            {(() => {
                                                const prod = productsList.find(p => Number(p.id) === Number(item.productId));
                                                const displayName = item.productName || prod?.product_name || `Product #${item.productId}`;
                                                const code = item.productCode || prod?.product_code || '';
                                                const uom = item.uom || prod?.uom?.gst_uom || '';
                                                return (
                                                    <div className="flex flex-col gap-0.5">
                                                        <div className="flex items-center gap-2">
                                                            <span className="font-bold text-[#111827] text-[13px]">
                                                                {displayName}
                                                            </span>
                                                            {code && (
                                                                <span className="text-[12px] font-mono text-gray-400">
                                                                    ({code})
                                                                </span>
                                                            )}
                                                            {uom && (
                                                                <span className="text-[11px] font-mono px-2 py-0.5 bg-gray-100 rounded text-gray-600">
                                                                    {uom}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })()}
                                        </td>

                                        {/* Quantity */}
                                        <td className="py-3 px-4">
                                            <div className="flex flex-col gap-1">
                                                <input
                                                    type="number"
                                                    min="0.0001"
                                                    step="any"
                                                    disabled={isViewMode}
                                                    value={item.quantity}
                                                    onChange={(e) => handleItemChange(index, 'quantity', e.target.value)}
                                                    className={`h-[38px] px-2.5 bg-white border ${qtyErr ? 'border-red-500' : 'border-[#E5E7EB]'} rounded-[8px] text-[13px] font-bold text-[#111827] focus:outline-none focus:border-[#073318] focus:ring-1 focus:ring-[#073318] w-full`}
                                                    placeholder="Qty"
                                                />
                                                {qtyErr && (
                                                    <span className="text-[11px] text-red-500 font-medium">
                                                        {qtyErr}
                                                    </span>
                                                )}
                                            </div>
                                        </td>

                                        {/* Rate */}
                                        <td className="py-3 px-4">
                                            <div className="flex flex-col gap-1">
                                                <div className="relative">
                                                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 font-semibold text-[12px]">
                                                        ₹
                                                    </span>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="any"
                                                        disabled={isViewMode}
                                                        value={item.rate}
                                                        onChange={(e) => handleItemChange(index, 'rate', e.target.value)}
                                                        className={`h-[38px] pl-6 pr-2 bg-white border ${rateErr ? 'border-red-500' : 'border-[#E5E7EB]'} rounded-[8px] text-[13px] font-medium text-[#111827] focus:outline-none focus:border-[#073318] focus:ring-1 focus:ring-[#073318] w-full`}
                                                        placeholder="Rate"
                                                    />
                                                </div>
                                                {rateErr && (
                                                    <span className="text-[11px] text-red-500 font-medium">
                                                        {rateErr}
                                                    </span>
                                                )}
                                            </div>
                                        </td>

                                        {/* Amount (Qty x Rate) */}
                                        <td className="py-3 px-4 text-right">
                                            <div className="font-bold text-[#073318] text-[14px]">
                                                ₹{formatCurrency(item.amount)}
                                            </div>
                                            <div className="text-[11px] text-gray-400 font-mono">
                                                {(Number(item.quantity) || 0)} × ₹{(Number(item.rate) || 0)}
                                            </div>
                                        </td>

                                        {/* Description */}
                                        <td className="py-3 px-4">
                                            <div className="flex flex-col gap-1">
                                                <input
                                                    type="text"
                                                    disabled={isViewMode}
                                                    value={item.description}
                                                    onChange={(e) => handleItemChange(index, 'description', e.target.value)}
                                                    placeholder="Item specifications / remarks"
                                                    className={`h-[38px] px-3 bg-white border ${descErr ? 'border-red-500' : 'border-[#E5E7EB]'} rounded-[8px] text-[13px] font-medium text-[#111827] focus:outline-none focus:border-[#073318] focus:ring-1 focus:ring-[#073318] w-full`}
                                                />
                                                {descErr && (
                                                    <span className="text-[11px] text-red-500 font-medium">
                                                        {descErr}
                                                    </span>
                                                )}
                                            </div>
                                        </td>

                                        {/* Action: Remove Row */}
                                        {!isViewMode && (
                                            <td className="py-3 px-4 text-center">
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveItem(index)}
                                                    className="inline-flex items-center justify-center w-8 h-8 rounded-[8px] text-red-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                                                    title="Remove component"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </td>
                                        )}
                                    </tr>
                                );
                            })
                        )}
                        </tbody>
                    </table>
                </div>

                {/* Table Summary Footer */}
                <div className="p-4 sm:p-5 bg-gray-50 border-t border-[#E5E7EB] flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="text-[13px] text-[#6B7280]">
                        Total items in BOM: <strong className="text-[#111827]">{items.length}</strong>
                    </div>

                    <div className="flex items-center gap-4 bg-white px-5 py-2.5 rounded-[12px] border border-[#E5E7EB] shadow-sm">
                        <span className="text-[14px] font-bold text-[#4B5563]">Total:</span>
                        <span className="text-[18px] font-black text-[#073318]">
                            ₹{formatCurrency(totalAmount)}
                        </span>
                    </div>
                </div>
            </div>

            {/* Bottom Form Actions */}
            <div className="flex items-center justify-between p-4 bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm">
                <button
                    type="button"
                    onClick={handleBack}
                    disabled={isSaving}
                    className="flex items-center gap-2 px-5 h-[42px] border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#4B5563] hover:bg-gray-50 transition-all bg-white"
                >
                    <ArrowLeft size={16} />
                    Back
                </button>

                {isViewMode ? (
                    <button
                        type="button"
                        onClick={() => {
                            navigate(`/seller/masters/bom-master/edit/${bomId}`);
                        }}
                        className="flex items-center gap-2 px-7 h-[44px] bg-[#073318] hover:bg-[#04200f] text-white rounded-[10px] text-[15px] font-bold shadow-md hover:shadow-lg transition-all active:scale-[0.98]"
                    >
                        <Edit3 size={18} />
                        Edit BOM
                    </button>
                ) : (
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={isSaving}
                        className="flex items-center gap-2 px-7 h-[44px] bg-[#073318] hover:bg-[#04200f] text-white rounded-[10px] text-[15px] font-bold shadow-md hover:shadow-lg transition-all active:scale-[0.98] disabled:opacity-60"
                    >
                        {isSaving ? (
                            <>
                                <RefreshCw size={18} className="animate-spin" />
                                Saving BOM...
                            </>
                        ) : (
                            <>
                                <Save size={18} />
                                Save BOM
                            </>
                        )}
                    </button>
                )}
            </div>
        </div>
    );
};

export default AddBOM;

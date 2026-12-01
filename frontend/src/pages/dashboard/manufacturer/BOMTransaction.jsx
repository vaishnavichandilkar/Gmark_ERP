import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Plus,
    Search,
    Filter,
    RefreshCw,
    Upload,
    X,
    FileSpreadsheet,
    FileText,
    FileCog,
    ArrowLeft,
    Calendar,
    Save,
    Trash2,
    Eye,
    Edit3,
    CheckCircle2,
    AlertCircle,
    Info,
    ChevronDown,
    Layers,
    Package,
    Check,
    MoreVertical
} from 'lucide-react';
import toast from 'react-hot-toast';
import bomTransactionService from '../../../services/bomTransactionService';
import bomService from '../../../services/bomService';
import productService from '../../../services/productService';
import FinancialYearDatePicker, { getFinancialYearBounds } from '@/components/common/FinancialYearDatePicker';

const BOMTransaction = () => {
    const { t } = useTranslation(['modules', 'common']);

    // List view state
    const [transactions, setTransactions] = useState([]);
    const [loadingList, setLoadingList] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('All');
    const [refreshing, setRefreshing] = useState(false);
    const [isExportOpen, setIsExportOpen] = useState(false);
    const [showFilterBar, setShowFilterBar] = useState(false);
    const [activeDropdown, setActiveDropdown] = useState(null);
    const exportRef = useRef(null);
    const dropdownRef = useRef(null);

    // View routing: 'list' | 'add' | 'edit' | 'view'
    const [currentView, setCurrentView] = useState('list');
    const [activeTxId, setActiveTxId] = useState(null);
    const [activeSectionTab, setActiveSectionTab] = useState('finished_goods'); // 'finished_goods' | 'raw_materials'

    // Form Master Data
    const [allProducts, setAllProducts] = useState([]);
    const [allBOMs, setAllBOMs] = useState([]);
    const [loadingFormData, setLoadingFormData] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    // Helper: today's date formatted YYYY-MM-DD
    const getTodayDate = () => {
        const d = new Date();
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    // Form State
    const [formHeader, setFormHeader] = useState({
        bookingDate: getTodayDate(),
        transactionDate: getTodayDate(),
        transactionNumber: '',
        status: 'COMPLETED',
        remarks: ''
    });
    const [dateError, setDateError] = useState('');

    // Finished Goods table rows state (supports multiple finished goods)
    const [finishedGoods, setFinishedGoods] = useState([]);

    // Helper: Create an empty default Raw Material row
    const createEmptyRawMaterial = () => ({
        rawProductId: '',
        productName: '',
        productCode: '',
        bomQuantity: 0,
        actualQuantity: 0,
        isManualActualQty: false,
        units: 'Nos',
        currentStock: 0,
        rate: 0,
        netAmount: 0,
        printDescription: ''
    });

    // Raw Materials rows state
    // Array of: { rawProductId, productName, productCode, bomQuantity, actualQuantity, units, currentStock, rate, netAmount, printDescription }
    const [rawMaterials, setRawMaterials] = useState([]);

    // Raw Materials Multi-Select State
    const [isRawDropdownOpen, setIsRawDropdownOpen] = useState(false);
    const [rawSearchTerm, setRawSearchTerm] = useState('');
    const rawDropdownRef = useRef(null);

    // Rich PO-Style Product Dropdown State for Existing Finished Goods rows: index -> boolean
    const [openFGDropdownIndex, setOpenFGDropdownIndex] = useState(null);
    const [fgRowSearch, setFgRowSearch] = useState('');
    const fgRowDropdownRef = useRef(null);

    // Rich PO-Style Product Dropdown State for Blank Row Finished Good
    const [isBlankFGSearchOpen, setIsBlankFGSearchOpen] = useState(false);
    const [blankFGSearch, setBlankFGSearch] = useState('');
    const blankFGDropdownRef = useRef(null);

    // Rich PO-Style Product Dropdown State for Raw Materials Blank Row
    const [isRMProductSearchOpen, setIsRMProductSearchOpen] = useState(false);
    const [rmProductSearch, setRMProductSearch] = useState('');
    const rmDropdownRef = useRef(null);

    // Finished Goods products list (only products configured with a BOM recipe in BOM Master)
    const finishedGoodsProducts = useMemo(() => {
        const bomProductIds = new Set(allBOMs.map((b) => Number(b.productId)).filter(Boolean));
        const filtered = allProducts.filter((p) => bomProductIds.has(Number(p.id)));
        // Fallback: If no BOMs configured yet, show all products to avoid empty dropdown
        return filtered.length > 0 ? filtered : allProducts;
    }, [allProducts, allBOMs]);

    // Currency Formatter
    const formatCurrency = (val) => {
        const num = Number(val) || 0;
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(num);
    };

    // Close export, dropdowns & raw materials dropdown on outside click
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (exportRef.current && !exportRef.current.contains(e.target)) {
                setIsExportOpen(false);
            }
            if (rawDropdownRef.current && !rawDropdownRef.current.contains(e.target)) {
                setIsRawDropdownOpen(false);
            }
            if (fgRowDropdownRef.current && !fgRowDropdownRef.current.contains(e.target)) {
                setOpenFGDropdownIndex(null);
            }
            if (blankFGDropdownRef.current && !blankFGDropdownRef.current.contains(e.target)) {
                setIsBlankFGSearchOpen(false);
            }
            if (rmDropdownRef.current && !rmDropdownRef.current.contains(e.target)) {
                setIsRMProductSearchOpen(false);
            }
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setActiveDropdown(null);
            }
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setActiveDropdown(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Load transactions list
    const fetchTransactions = async () => {
        try {
            setLoadingList(true);
            const res = await bomTransactionService.getTransactions({
                search: searchQuery || undefined,
                status: statusFilter !== 'All' ? statusFilter : undefined
            });
            if (res && res.data) {
                setTransactions(res.data);
            } else if (Array.isArray(res)) {
                setTransactions(res);
            } else {
                setTransactions([]);
            }
        } catch (err) {
            console.error('Error fetching BOM transactions:', err);
            // Non-blocking toast on initial load
        } finally {
            setLoadingList(false);
        }
    };

    useEffect(() => {
        if (currentView === 'list') {
            fetchTransactions();
            loadMasterData();
        }
    }, [currentView, statusFilter]);

    // Refresh handler
    const handleRefresh = async () => {
        setRefreshing(true);
        await fetchTransactions();
        setRefreshing(false);
        toast.success(t('common:data_refreshed', 'Data refreshed successfully'));
    };

    // Load master products & BOMs for form
    const loadMasterData = async () => {
        try {
            setLoadingFormData(true);
            const [prodRes, bomRes] = await Promise.all([
                productService.getProducts({ limit: 1000 }),
                bomService.getBOMs({ limit: 1000 })
            ]);

            const products = prodRes?.products || prodRes?.data || (Array.isArray(prodRes) ? prodRes : []);
            const boms = bomRes?.boms || bomRes?.data || (Array.isArray(bomRes) ? bomRes : []);

            setAllProducts(products);
            setAllBOMs(boms);
            return { products, boms };
        } catch (err) {
            console.error('Failed to load master products or BOMs:', err);
            toast.error('Failed to load products and BOM formulas');
            return { products: [], boms: [] };
        } finally {
            setLoadingFormData(false);
        }
    };

    // Open Add Transaction
    const handleOpenAdd = async () => {
        setCurrentView('add');
        setActiveTxId(null);
        setActiveSectionTab('finished_goods');
        setDateError('');
        setFormHeader({
            bookingDate: getTodayDate(),
            transactionDate: getTodayDate(),
            transactionNumber: '',
            status: 'COMPLETED',
            remarks: ''
        });
        setFinishedGoods([]);
        setRawMaterials([]);

        // Generate next transaction number
        try {
            const numRes = await bomTransactionService.generateTransactionNumber();
            if (numRes && numRes.nextNumber) {
                setFormHeader((prev) => ({ ...prev, transactionNumber: numRes.nextNumber }));
            }
        } catch (err) {
            console.error('Could not generate next transaction number', err);
        }

        await loadMasterData();
    };

    // Open Edit / View
    const handleOpenDetail = async (id, mode = 'view') => {
        try {
            setLoadingFormData(true);
            setCurrentView(mode);
            setActiveTxId(id);
            setActiveSectionTab('finished_goods');
            setDateError('');
            const { products } = await loadMasterData();

            const tx = await bomTransactionService.getTransactionById(id);
            if (!tx) {
                toast.error('Transaction details not found');
                setCurrentView('list');
                return;
            }

            setFormHeader({
                bookingDate: tx.bookingDate ? tx.bookingDate.split('T')[0] : getTodayDate(),
                transactionDate: tx.transactionDate ? tx.transactionDate.split('T')[0] : getTodayDate(),
                transactionNumber: tx.transactionNumber,
                status: tx.status || 'COMPLETED',
                remarks: tx.remarks || ''
            });

            // Populate Finished Goods array
            let loadedFGs = [];
            if (tx.finishedItems && Array.isArray(tx.finishedItems) && tx.finishedItems.length > 0) {
                loadedFGs = tx.finishedItems.map((item) => {
                    const itemMaster = allProducts.find((p) => Number(p.id) === Number(item.productId));
                    const p = item.product || itemMaster || {};
                    return {
                        id: item.id,
                        productId: item.productId,
                        productName: p.product_name || p.productName || item.productName || `Product #${item.productId}`,
                        productCode: p.product_code || p.productCode || '',
                        bomId: item.bomId || null,
                        bomNumber: item.bomNumber || item.bom?.bomNumber || '',
                        bomQuantity: Number(item.bomQuantity) || 1,
                        units: item.units || p.uom?.gst_uom || p.uom?.name || 'Nos',
                        currentStock: Number(item.currentStock) || 0,
                        rate: Number(item.rate) || 0,
                        netAmount: Number(item.netAmount) || 0,
                        printDescription: item.printDescription || ''
                    };
                });
            } else {
                const fgProd = tx.product || tx.finishedProduct || {};
                loadedFGs = [{
                    productId: tx.productId || tx.finishedProductId || '',
                    productName: fgProd.product_name || fgProd.productName || '',
                    productCode: fgProd.product_code || fgProd.productCode || '',
                    bomId: tx.bomId || tx.billOfMaterialId,
                    bomNumber: tx.bom?.bomNumber || tx.billOfMaterial?.bomNumber || '',
                    bomQuantity: Number(tx.bomQuantity) || 1,
                    units: tx.units || fgProd.uom?.gst_uom || fgProd.uom?.name || 'Nos',
                    currentStock: Number(tx.currentStock) || 0,
                    rate: Number(tx.rate) || 0,
                    netAmount: Number(tx.netAmount) || 0,
                    printDescription: tx.printDescription || ''
                }];
            }
            setFinishedGoods(loadedFGs);

            // Populate Raw Materials
            const rawList = tx.rawItems || tx.rawMaterials || [];
            const rmItems = rawList.map((rm) => {
                const p = rm.product || rm.rawProduct || {};
                return {
                    id: rm.id,
                    rawProductId: rm.productId || rm.rawProductId,
                    productName: rm.productName || p.product_name || p.productName || '',
                    productCode: p.product_code || p.productCode || '',
                    bomQuantity: Number(rm.bomQuantity) || 0,
                    actualQuantity: Number(rm.actualQuantity) || 0,
                    isManualActualQty: true,
                    units: rm.units || p.uom?.gst_uom || p.uom?.name || 'Nos',
                    currentStock: Number(rm.currentStock) || 0,
                    rate: Number(rm.rate) || 0,
                    netAmount: Number(rm.netAmount) || 0,
                    printDescription: rm.printDescription || ''
                };
            });
            setRawMaterials(rmItems);
        } catch (err) {
            console.error('Failed to load transaction details', err);
            toast.error('Failed to load transaction details');
            setCurrentView('list');
        } finally {
            setLoadingFormData(false);
        }
    };

    // Delete Transaction
    const handleDelete = async (id, txNum) => {
        if (!window.confirm(`Are you sure you want to delete BOM Transaction ${txNum || ''}?`)) {
            return;
        }
        try {
            await bomTransactionService.deleteTransaction(id);
            toast.success('BOM Transaction deleted successfully');
            fetchTransactions();
        } catch (err) {
            console.error('Delete error', err);
            toast.error('Failed to delete BOM Transaction');
        }
    };

    // Recalculate raw materials whenever finished goods change
    const recalculateRawMaterialsForFGs = async (updatedFGs) => {
        // Collect all BOM items across all active finished goods
        const fgBOMs = updatedFGs.map((fg) => {
            const bom = allBOMs.find((b) => Number(b.id) === Number(fg.bomId)) ||
                        allBOMs.find((b) => Number(b.productId) === Number(fg.productId));
            return {
                fg,
                bom,
                qty: Number(fg.bomQuantity) || 0
            };
        });

        // Determine all raw product IDs involved across recipes
        const allRawIds = new Set();
        fgBOMs.forEach(({ bom }) => {
            const items = bom?.items || bom?.rawMaterials || [];
            items.forEach((item) => {
                const rId = Number(item.productId);
                if (rId) allRawIds.add(rId);
            });
        });

        let rawStockMap = {};
        if (allRawIds.size > 0) {
            try {
                rawStockMap = await bomTransactionService.getStockDetails(Array.from(allRawIds));
            } catch (e) {
                console.warn('Could not fetch stock for aggregated RMs', e);
            }
        }

        // Aggregate by rawProductId
        const aggregatedMap = new Map();

        fgBOMs.forEach(({ fg, bom, qty }) => {
            if (!bom) return;
            const items = bom?.items || bom?.rawMaterials || [];
            const baseOutputQty = Number(bom.quantity) || 1;

            items.forEach((item) => {
                const rProdId = Number(item.productId);
                if (!rProdId) return;

                const itemQty = Number(item.quantity) || 0;
                const unitRatio = itemQty / baseOutputQty;
                const requiredBOMQty = Math.round(qty * unitRatio * 1000) / 1000;

                const rmMaster = allProducts.find((p) => p.id === rProdId) || item.product;
                const rRate = Number(item.rate || rawStockMap[rProdId]?.rate || rmMaster?.purchase_price || rmMaster?.sale_price || 0);
                const rStock = rawStockMap[rProdId]?.currentStock ?? 0;
                const rUnits = item.uom || rawStockMap[rProdId]?.units || rmMaster?.uom?.gst_uom || rmMaster?.uom?.name || 'Nos';

                if (aggregatedMap.has(rProdId)) {
                    const existing = aggregatedMap.get(rProdId);
                    existing.bomQuantity = Math.round((existing.bomQuantity + requiredBOMQty) * 1000) / 1000;
                } else {
                    aggregatedMap.set(rProdId, {
                        rawProductId: rProdId,
                        productName: item.productName || rmMaster?.product_name || `Product #${rProdId}`,
                        productCode: rmMaster?.product_code || '',
                        bomQuantity: requiredBOMQty,
                        actualQuantity: 0,
                        isManualActualQty: false,
                        units: rUnits,
                        currentStock: rStock,
                        rate: rRate,
                        netAmount: 0,
                        printDescription: ''
                    });
                }
            });
        });

        // Preserve manually added extra raw materials or entered actual quantities where possible
        setRawMaterials((prevRMs) => {
            const prevMap = new Map(prevRMs.map((rm) => [Number(rm.rawProductId), rm]));
            const nextList = [];

            aggregatedMap.forEach((newItem, rProdId) => {
                const prev = prevMap.get(rProdId);
                if (prev) {
                    const actualQty = prev.isManualActualQty ? prev.actualQuantity : 0;
                    const netAmt = Math.round(Number(actualQty) * Number(prev.rate || newItem.rate) * 100) / 100;
                    nextList.push({
                        ...newItem,
                        actualQuantity: actualQty,
                        isManualActualQty: prev.isManualActualQty,
                        rate: prev.rate || newItem.rate,
                        netAmount: netAmt,
                        printDescription: prev.printDescription || newItem.printDescription
                    });
                    prevMap.delete(rProdId);
                } else {
                    nextList.push(newItem);
                }
            });

            // Keep any manually added raw material that was NOT part of the BOM recipe
            prevMap.forEach((leftover) => {
                nextList.push(leftover);
            });

            return nextList;
        });
    };

    // Helper: Build a finished good row object for a product
    const buildFinishedGoodRow = async (productIdVal) => {
        const pId = Number(productIdVal);
        const prod = allProducts.find((p) => p.id === pId);
        if (!prod) return null;

        const matchedBom = allBOMs.find((b) => Number(b.productId) === pId);

        let stock = 0;
        let unitName = prod.uom?.gst_uom || prod.uom?.name || 'Nos';
        let defaultRate = Number(prod.purchase_price || prod.sale_price || 0);

        try {
            const stockRes = await bomTransactionService.getStockDetails([pId]);
            if (stockRes && stockRes[pId]) {
                stock = stockRes[pId].currentStock ?? 0;
                if (stockRes[pId].units) unitName = stockRes[pId].units;
                if (stockRes[pId].rate) defaultRate = stockRes[pId].rate;
            }
        } catch (e) {
            console.warn('Could not fetch stock for FG', e);
        }

        const defaultQty = matchedBom ? (Number(matchedBom.quantity) || 1) : 1;
        const initialNetAmount = defaultQty * defaultRate;

        return {
            productId: pId,
            productName: prod.product_name,
            productCode: prod.product_code || '',
            bomId: matchedBom ? matchedBom.id : null,
            bomNumber: matchedBom ? matchedBom.bomNumber : '',
            bomQuantity: defaultQty,
            units: unitName,
            currentStock: stock,
            rate: defaultRate,
            netAmount: Math.round(initialNetAmount * 100) / 100,
            printDescription: ''
        };
    };

    // Add a new finished good from bottom blank row
    const handleAddFinishedGood = async (productIdVal) => {
        if (!productIdVal) return;
        const pId = Number(productIdVal);

        // Check if finished good is already added
        if (finishedGoods.some((fg) => Number(fg.productId) === pId)) {
            toast.error('This Finished Good is already added in the table');
            return;
        }

        const newFG = await buildFinishedGoodRow(pId);
        if (!newFG) return;

        const updated = [...finishedGoods, newFG];
        setFinishedGoods(updated);
        await recalculateRawMaterialsForFGs(updated);
    };

    // Update an existing finished good product selection
    const handleFinishedGoodChange = async (index, productIdVal) => {
        if (!productIdVal) return;
        const pId = Number(productIdVal);

        // Check duplicate
        if (finishedGoods.some((fg, idx) => idx !== index && Number(fg.productId) === pId)) {
            toast.error('This Finished Good is already added in the table');
            return;
        }

        const updatedFG = await buildFinishedGoodRow(pId);
        if (!updatedFG) return;

        const updated = [...finishedGoods];
        updated[index] = updatedFG;
        setFinishedGoods(updated);
        await recalculateRawMaterialsForFGs(updated);
    };

    // Remove a Finished Good row
    const handleRemoveFGRow = async (index) => {
        const updated = finishedGoods.filter((_, i) => i !== index);
        setFinishedGoods(updated);
        await recalculateRawMaterialsForFGs(updated);
    };

    // Update Finished Good Quantity
    const handleFGQuantityChange = (index, qtyVal) => {
        const qty = Math.max(0, Number(qtyVal) || 0);
        const updated = [...finishedGoods];
        const item = { ...updated[index] };
        item.bomQuantity = qtyVal;
        item.netAmount = Math.round(qty * Number(item.rate) * 100) / 100;
        updated[index] = item;
        setFinishedGoods(updated);

        // Dynamically update raw material expected BOM Qty for these FGs
        recalculateRawMaterialsForFGs(updated);
    };

    // Update Finished Good Rate
    const handleFGRateChange = (index, rateVal) => {
        const rate = Math.max(0, Number(rateVal) || 0);
        const updated = [...finishedGoods];
        const item = { ...updated[index] };
        item.rate = rateVal;
        item.netAmount = Math.round(Number(item.bomQuantity) * rate * 100) / 100;
        updated[index] = item;
        setFinishedGoods(updated);
    };

    // Update Finished Good Description
    const handleFGDescriptionChange = (index, desc) => {
        setFinishedGoods((prev) => {
            const copy = [...prev];
            copy[index] = { ...copy[index], printDescription: desc };
            return copy;
        });
    };

    // Update Raw Material Product Selection
    const handleRMProductChange = async (index, productIdVal) => {
        const pId = Number(productIdVal);
        if (!pId) {
            setRawMaterials((prev) => {
                const copy = [...prev];
                copy[index] = createEmptyRawMaterial();
                return copy;
            });
            return;
        }

        // Prevent duplicate raw material products
        const alreadyExists = rawMaterials.some((rm, idx) => idx !== index && Number(rm.rawProductId) === pId);
        if (alreadyExists) {
            toast.error('This raw material is already added to the list');
            return;
        }

        const prod = allProducts.find((p) => p.id === pId);
        let stock = 0;
        let unitName = prod?.uom?.gst_uom || prod?.uom?.name || 'Nos';
        let defaultRate = Number(prod?.purchase_price || prod?.sale_price || 0);

        try {
            const stockRes = await bomTransactionService.getStockDetails([pId]);
            if (stockRes && stockRes[pId]) {
                stock = stockRes[pId].currentStock ?? 0;
                if (stockRes[pId].units) unitName = stockRes[pId].units;
                if (stockRes[pId].rate) defaultRate = stockRes[pId].rate;
            }
        } catch (e) {
            console.warn('Could not fetch stock for RM item', e);
        }

        setRawMaterials((prev) => {
            const copy = [...prev];
            const item = { ...copy[index] };
            item.rawProductId = pId;
            item.productName = prod?.product_name || `Product #${pId}`;
            item.productCode = prod?.product_code || '';
            item.units = unitName;
            item.currentStock = stock;
            item.rate = defaultRate;
            const numericQty = Number(item.actualQuantity) || 0;
            item.netAmount = Math.round(numericQty * defaultRate * 100) / 100;
            if (!item.printDescription) {
                item.printDescription = prod?.product_name || '';
            }
            copy[index] = item;
            return copy;
        });
    };

    // Update Raw Material BOM Quantity
    const handleRMBOMQtyChange = (index, qtyVal) => {
        setRawMaterials((prev) => {
            const copy = [...prev];
            const item = { ...copy[index] };
            item.bomQuantity = qtyVal;
            // If actual quantity hasn't been manually set, align with BOM qty
            if (!item.isManualActualQty) {
                item.actualQuantity = qtyVal;
                const numericQty = Number(qtyVal) || 0;
                const numericRate = Number(item.rate) || 0;
                item.netAmount = Math.round(numericQty * numericRate * 100) / 100;
            }
            copy[index] = item;
            return copy;
        });
    };

    // Update Raw Material Actual Quantity & Recalculate Net Amount
    const handleRMActualQtyChange = (index, qtyVal) => {
        setRawMaterials((prev) => {
            const copy = [...prev];
            const item = { ...copy[index] };
            item.actualQuantity = qtyVal;
            item.isManualActualQty = true; // Mark as custom user entry
            const numericQty = Number(qtyVal) || 0;
            const numericRate = Number(item.rate) || 0;
            item.netAmount = Math.round(numericQty * numericRate * 100) / 100;
            copy[index] = item;
            return copy;
        });
    };

    // Update Raw Material Rate & Recalculate Net Amount
    const handleRMRateChange = (index, rateVal) => {
        setRawMaterials((prev) => {
            const copy = [...prev];
            const item = { ...copy[index] };
            item.rate = rateVal;
            const numericQty = Number(item.actualQuantity) || 0;
            const numericRate = Number(rateVal) || 0;
            item.netAmount = Math.round(numericQty * numericRate * 100) / 100;
            copy[index] = item;
            return copy;
        });
    };

    // Update Raw Material Print Description
    const handleRMDescriptionChange = (index, descVal) => {
        setRawMaterials((prev) => {
            const copy = [...prev];
            copy[index] = { ...copy[index], printDescription: descVal };
            return copy;
        });
    };

    // Toggle multi-select of raw material product
    const handleToggleRawProduct = async (product) => {
        const prodId = Number(product.id);
        const existingIdx = rawMaterials.findIndex((it) => Number(it.rawProductId) === prodId);

        if (existingIdx !== -1) {
            // Already selected -> unselect / remove row
            setRawMaterials((prev) => prev.filter((_, i) => i !== existingIdx));
        } else {
            // Check if this product is in any of the selected FGs' configured BOM recipes
            let totalCalculatedBOMQty = 0;
            let foundRate = Number(product.purchase_price || product.sale_price || 0);
            let foundUom = product.uom?.gst_uom || product.uom?.name || 'Nos';

            finishedGoods.forEach((fg) => {
                const bom = allBOMs.find((b) => Number(b.id) === Number(fg.bomId)) ||
                            allBOMs.find((b) => Number(b.productId) === Number(fg.productId));
                if (!bom) return;
                const bomRecipeItems = bom.items || bom.rawMaterials || [];
                const recipeItem = bomRecipeItems.find((rm) => Number(rm.productId) === prodId);
                if (recipeItem) {
                    const baseOutputQty = Number(bom.quantity) || 1;
                    const recipeItemQty = Number(recipeItem.quantity) || 0;
                    const unitRatio = recipeItemQty / baseOutputQty;
                    totalCalculatedBOMQty += Math.round((Number(fg.bomQuantity) || 0) * unitRatio * 1000) / 1000;
                    if (recipeItem.rate) foundRate = Number(recipeItem.rate);
                    if (recipeItem.uom) foundUom = recipeItem.uom;
                }
            });

            let stock = 0;
            let unitName = foundUom;
            let defaultRate = foundRate;

            try {
                const stockRes = await bomTransactionService.getStockDetails([prodId]);
                if (stockRes && stockRes[prodId]) {
                    stock = stockRes[prodId].currentStock ?? 0;
                    if (stockRes[prodId].units) unitName = stockRes[prodId].units;
                    if (stockRes[prodId].rate) defaultRate = stockRes[prodId].rate;
                }
            } catch (e) {
                console.warn('Could not fetch stock for RM item', e);
            }

            const newRow = {
                rawProductId: prodId,
                productName: product.product_name,
                productCode: product.product_code || '',
                bomQuantity: Math.round(totalCalculatedBOMQty * 1000) / 1000,
                actualQuantity: 0,
                isManualActualQty: true,
                units: unitName,
                currentStock: stock,
                rate: defaultRate,
                netAmount: 0,
                printDescription: ''
            };

            setRawMaterials((prev) => [...prev, newRow]);
        }
    };

    // Remove Raw Material row
    const handleRemoveRMRow = (index) => {
        setRawMaterials((prev) => prev.filter((_, i) => i !== index));
    };

    // Dynamic Summaries
    const totalFGQuantity = useMemo(() => {
        return finishedGoods.reduce((acc, item) => acc + (Number(item.bomQuantity) || 0), 0);
    }, [finishedGoods]);

    const totalFGAmount = useMemo(() => {
        return finishedGoods.reduce((acc, item) => acc + (Number(item.netAmount) || 0), 0);
    }, [finishedGoods]);

    const totalRMBOMQuantity = useMemo(() => {
        return rawMaterials.reduce((acc, item) => acc + (Number(item.bomQuantity) || 0), 0);
    }, [rawMaterials]);

    const totalRMActualQuantity = useMemo(() => {
        return rawMaterials.reduce((acc, item) => acc + (Number(item.actualQuantity) || 0), 0);
    }, [rawMaterials]);

    const totalRMAmount = useMemo(() => {
        return rawMaterials.reduce((acc, item) => acc + (Number(item.netAmount) || 0), 0);
    }, [rawMaterials]);

    const grandDifference = useMemo(() => {
        return Math.round((totalFGAmount - totalRMAmount) * 100) / 100;
    }, [totalFGAmount, totalRMAmount]);

    // Handle Form Submit (Save / Update)
    const handleSaveTransaction = async (e) => {
        e?.preventDefault();

        if (!formHeader.bookingDate) {
            toast.error('Please select Booking Date');
            return;
        }
        if (!formHeader.transactionDate) {
            setDateError('Please select Transaction Date');
            toast.error('Please select Transaction Date');
            return;
        }

        // Validate Transaction Date against current Financial Year
        const currentFY = getFinancialYearBounds(new Date());
        if (formHeader.transactionDate < currentFY.minDate || formHeader.transactionDate > currentFY.maxDate) {
            const err = `Transaction Date must be within ${currentFY.label} (${currentFY.displayMinDate} – ${currentFY.displayMaxDate})`;
            setDateError(err);
            toast.error(err);
            return;
        }
        setDateError('');
        if (finishedGoods.length === 0) {
            toast.error('Please select at least one Finished Product');
            return;
        }

        for (const fg of finishedGoods) {
            if (!fg.productId) {
                toast.error('Please select Finished Product');
                return;
            }
            if (Number(fg.bomQuantity) <= 0) {
                toast.error(`Finished Good "${fg.productName}" Quantity must be greater than 0`);
                return;
            }
        }

        const validRMs = rawMaterials.filter((rm) => rm.rawProductId && Number(rm.rawProductId) > 0);
        if (validRMs.length === 0) {
            toast.error('At least one Raw Material is required');
            return;
        }

        for (const rm of validRMs) {
            const actualQty = Number(rm.actualQuantity) || 0;
            if (actualQty <= 0) {
                toast.error(`Actual quantity for "${rm.productName}" must be greater than 0`);
                return;
            }
            if (Number(rm.rate) < 0) {
                toast.error(`Rate for "${rm.productName}" cannot be negative`);
                return;
            }
            if (actualQty > Number(rm.currentStock || 0)) {
                toast.error(`Insufficient stock for "${rm.productName}". Available: ${rm.currentStock}, Consumed: ${actualQty}`);
                return;
            }
        }

        const rawItemsPayload = validRMs.map((rm) => ({
            productId: Number(rm.rawProductId),
            productName: rm.productName,
            bomQuantity: Number(rm.bomQuantity) || 0,
            actualQuantity: Number(rm.actualQuantity) || 0,
            units: rm.units || 'Nos',
            currentStock: Number(rm.currentStock) || 0,
            rate: Number(rm.rate) || 0,
            netAmount: Number(rm.netAmount) || 0,
            printDescription: rm.printDescription || undefined
        }));

        const finishedItemsPayload = finishedGoods.map((fg) => ({
            productId: Number(fg.productId),
            bomId: fg.bomId ? Number(fg.bomId) : undefined,
            bomNumber: fg.bomNumber || undefined,
            bomQuantity: Number(fg.bomQuantity) || 1,
            units: fg.units || 'Nos',
            currentStock: Number(fg.currentStock) || 0,
            rate: Number(fg.rate) || 0,
            netAmount: Number(fg.netAmount) || 0,
            printDescription: fg.printDescription || undefined
        }));

        const primaryFG = finishedGoods[0];
        const totalFGQty = finishedGoods.reduce((sum, it) => sum + (Number(it.bomQuantity) || 0), 0);
        const totalFGAmt = finishedGoods.reduce((sum, it) => sum + (Number(it.netAmount) || 0), 0);

        try {
            setIsSaving(true);
            if (activeTxId && currentView === 'edit') {
                const payload = {
                    transactionNumber: formHeader.transactionNumber || undefined,
                    bookingDate: formHeader.bookingDate,
                    transactionDate: formHeader.transactionDate,
                    productId: Number(primaryFG.productId),
                    bomId: primaryFG.bomId ? Number(primaryFG.bomId) : undefined,
                    bomQuantity: totalFGQty,
                    units: primaryFG.units,
                    currentStock: Number(primaryFG.currentStock),
                    rate: Number(primaryFG.rate),
                    netAmount: totalFGAmt,
                    printDescription: primaryFG.printDescription,
                    finishedItems: finishedItemsPayload,
                    rawItems: rawItemsPayload
                };
                await bomTransactionService.updateTransaction(activeTxId, payload);
                toast.success('BOM Transaction updated successfully');
            } else {
                // In Add mode, save all finished goods and raw materials in a SINGLE transaction
                const payload = {
                    transactionNumber: formHeader.transactionNumber || undefined,
                    bookingDate: formHeader.bookingDate,
                    transactionDate: formHeader.transactionDate,
                    productId: Number(primaryFG.productId),
                    bomId: primaryFG.bomId ? Number(primaryFG.bomId) : undefined,
                    bomQuantity: totalFGQty,
                    units: primaryFG.units,
                    currentStock: Number(primaryFG.currentStock),
                    rate: Number(primaryFG.rate),
                    netAmount: totalFGAmt,
                    printDescription: primaryFG.printDescription,
                    finishedItems: finishedItemsPayload,
                    rawItems: rawItemsPayload
                };
                await bomTransactionService.createTransaction(payload);
                toast.success('BOM Transaction saved successfully');
            }
            setCurrentView('list');
            fetchTransactions();
        } catch (err) {
            console.error('Save BOM Transaction error:', err);
            const msg = err.response?.data?.message || 'Failed to save BOM Transaction';
            toast.error(Array.isArray(msg) ? msg.join(', ') : msg);
        } finally {
            setIsSaving(false);
        }
    };

    // Filtered transactions for list view
    const filteredTransactions = useMemo(() => {
        return transactions.filter((tx) => {
            const query = searchQuery.toLowerCase().trim();
            const prod = tx.product || tx.finishedProduct || allProducts.find((p) => Number(p.id) === Number(tx.productId || tx.finishedProductId));
            const prodName = prod?.product_name || prod?.productName || '';
            const bomNum = tx.bom?.bomNumber || tx.billOfMaterial?.bomNumber || '';
            const txNum = tx.transactionNumber || '';

            const matchesQuery = !query ||
                txNum.toLowerCase().includes(query) ||
                prodName.toLowerCase().includes(query) ||
                bomNum.toLowerCase().includes(query);

            const matchesStatus = statusFilter === 'All' || tx.status === statusFilter;
            return matchesQuery && matchesStatus;
        });
    }, [transactions, searchQuery, statusFilter, allProducts]);

    // ==========================================
    // VIEW: FORM (ADD / EDIT / VIEW)
    // ==========================================
    if (currentView === 'add' || currentView === 'edit' || currentView === 'view') {
        const isReadonly = currentView === 'view';

        return (
            <div className="flex flex-col w-full h-full animate-in fade-in duration-300 font-['Plus_Jakarta_Sans'] pb-12">
                {/* Header Bar */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                    <div className="flex items-center gap-4">
                        <button
                            type="button"
                            onClick={() => setCurrentView('list')}
                            className="w-10 h-10 rounded-[10px] border border-[#E5E7EB] bg-white flex items-center justify-center text-gray-500 hover:text-gray-900 hover:bg-gray-50 transition-colors shadow-sm"
                        >
                            <ArrowLeft size={18} />
                        </button>
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-[20px] md:text-[22px] font-bold text-[#111827] tracking-tight">
                                    {currentView === 'add' && 'Create BOM Transaction'}
                                    {currentView === 'edit' && `Edit BOM Transaction ${formHeader.transactionNumber ? `(${formHeader.transactionNumber})` : ''}`}
                                    {currentView === 'view' && `BOM Transaction Details ${formHeader.transactionNumber ? `(${formHeader.transactionNumber})` : ''}`}
                                </h2>
                                {formHeader.transactionNumber && (
                                    <span className="px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#073318]/10 text-[#073318]">
                                        {formHeader.transactionNumber}
                                    </span>
                                )}
                            </div>
                            <p className="text-[#6B7280] text-[13px] font-medium mt-0.5">
                                Record finished goods manufacturing and raw material consumption against Bill of Materials.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        {isReadonly ? (
                            <button
                                type="button"
                                onClick={() => setCurrentView('edit')}
                                className="flex items-center gap-2 bg-[#073318] hover:bg-[#04200f] text-white px-6 h-[42px] rounded-[10px] text-[14px] font-bold transition-all shadow-sm active:scale-[0.98]"
                            >
                                <Edit3 size={16} />
                                <span>Edit</span>
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={handleSaveTransaction}
                                disabled={isSaving}
                                className="flex items-center gap-2 bg-[#073318] hover:bg-[#04200f] disabled:bg-[#073318]/60 text-white px-6 h-[42px] rounded-[10px] text-[14px] font-bold transition-all shadow-sm active:scale-[0.98]"
                            >
                                <Save size={16} />
                                <span>{isSaving ? 'Saving...' : 'Save BOM Transaction'}</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setCurrentView('list')}
                            className="px-5 h-[42px] border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#4B5563] hover:bg-gray-50 transition-all bg-white shadow-sm"
                        >
                            Back
                        </button>
                    </div>
                </div>

                {/* UNIFIED FORM CONTAINER */}
                <form onSubmit={handleSaveTransaction} className="bg-white rounded-[20px] border border-[#E5E7EB] shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-6 md:p-8 flex flex-col gap-6">
                    {/* 1. TRANSACTION DATE SECTION */}
                    <div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                            {/* Booking Date */}
                            <div>
                                <label className="block text-[13px] font-bold text-[#374151] mb-1.5">
                                    Booking Date <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="date"
                                    disabled={true}
                                    readOnly={true}
                                    value={formHeader.bookingDate || getTodayDate()}
                                    className="w-full h-[42px] px-3.5 bg-gray-50 border border-[#E5E7EB] rounded-[10px] text-[14px] text-gray-700 font-semibold cursor-not-allowed select-none outline-none"
                                />
                            </div>

                            {/* Transaction Date (Restricted to Active Financial Year derived from System Date) */}
                            <div>
                                <FinancialYearDatePicker
                                    label="Transaction Date"
                                    required={true}
                                    disabled={isReadonly}
                                    value={formHeader.transactionDate}
                                    error={dateError}
                                    onChange={(newIsoDate) => {
                                        setFormHeader((prev) => ({ ...prev, transactionDate: newIsoDate }));
                                        if (dateError) setDateError('');
                                    }}
                                />
                            </div>
                        </div>
                    </div>

                    {/* SECTION TABS (Finished Goods & Raw Materials) */}
                    <div className="pt-2 border-t border-[#F3F4F6]">
                        <div className="flex items-center gap-2 mb-4 border-b border-[#E5E7EB] pb-3">
                            <button
                                type="button"
                                onClick={() => setActiveSectionTab('finished_goods')}
                                className={`flex items-center gap-2 px-5 py-2.5 rounded-[12px] text-[14px] font-bold transition-all duration-200 ${
                                    activeSectionTab === 'finished_goods'
                                        ? 'bg-[#073318] text-white shadow-sm'
                                        : 'bg-white text-[#4B5563] border border-[#E5E7EB] hover:bg-gray-50 hover:text-[#073318]'
                                }`}
                            >
                                <Package size={17} />
                                <span>Finished Goods</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setActiveSectionTab('raw_materials')}
                                className={`flex items-center gap-2 px-5 py-2.5 rounded-[12px] text-[14px] font-bold transition-all duration-200 ${
                                    activeSectionTab === 'raw_materials'
                                        ? 'bg-[#073318] text-white shadow-sm'
                                        : 'bg-white text-[#4B5563] border border-[#E5E7EB] hover:bg-gray-50 hover:text-[#073318]'
                                }`}
                            >
                                <Layers size={17} />
                                <span>Raw Materials</span>
                                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                    activeSectionTab === 'raw_materials'
                                        ? 'bg-white/20 text-white'
                                        : 'bg-gray-100 text-gray-700'
                                }`}>
                                    {rawMaterials.length}
                                </span>
                            </button>
                        </div>

                        {/* 2. FINISHED GOODS TABLE (CONDITIONAL RENDERING) */}
                        {activeSectionTab === 'finished_goods' && (
                        <div className="border border-[#E5E7EB] rounded-[16px] p-5 bg-white">
                            <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#F3F4F6]">
                                <div className="flex items-center gap-2">
                                    <Package size={18} className="text-[#073318]" />
                                    <h3 className="text-[16px] font-bold text-[#111827] tracking-tight">
                                        Finished Goods
                                    </h3>
                                </div>
                            </div>

                            <div className="overflow-x-auto min-h-[380px] pb-32">
                                <table className="w-full text-left border-collapse min-w-[1100px]">
                                    <thead>
                                        <tr className="bg-[#073318] text-white text-[12px] font-bold uppercase tracking-wider">
                                            <th className="py-3 px-3 text-center align-middle whitespace-nowrap w-[50px] border-r border-white/10">#</th>
                                            <th className="py-3 px-4 align-middle whitespace-nowrap w-[140px] border-r border-white/10">Product Code</th>
                                            <th className="py-3 px-4 align-middle whitespace-nowrap min-w-[260px] border-r border-white/10">Product Name <span className="text-red-300">*</span></th>
                                            <th className="py-3 px-3 align-middle whitespace-nowrap w-[160px] border-r border-white/10">Print Description</th>
                                            <th className="py-3 px-3 text-right align-middle whitespace-nowrap w-[120px] border-r border-white/10">Quantity <span className="text-red-300">*</span></th>
                                            <th className="py-3 px-3 text-right align-middle whitespace-nowrap w-[120px] border-r border-white/10">Rate (₹) <span className="text-red-300">*</span></th>
                                            <th className="py-3 px-3 text-center align-middle whitespace-nowrap w-[90px] border-r border-white/10">UOM</th>
                                            <th className="py-3 px-3 text-right align-middle whitespace-nowrap w-[110px] border-r border-white/10">Current Stock</th>
                                            <th className="py-3 px-4 text-right align-middle whitespace-nowrap w-[130px] border-r border-white/10">Net Amount</th>
                                            {!isReadonly && <th className="py-3 px-3 text-center align-middle whitespace-nowrap w-[60px]">Action</th>}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#F3F4F6] text-[13px] text-[#374151]">
                                        {finishedGoods.map((fg, idx) => (
                                            <tr key={fg.productId ? `${fg.productId}-${idx}` : idx} className="hover:bg-gray-50/60 transition-colors">
                                                {/* # */}
                                                <td className="py-2.5 px-3 text-center align-middle font-bold text-gray-400">{idx + 1}</td>

                                                {/* Product Code */}
                                                <td className="py-2.5 px-4 align-middle border-l border-[#F3F4F6]">
                                                    <span className="font-mono text-[13px] font-bold text-gray-500">
                                                        {fg.productCode || (allProducts.find((p) => Number(p.id) === Number(fg.productId))?.product_code) || '—'}
                                                    </span>
                                                </td>

                                                {/* Product Name Dropdown / Selector */}
                                                <td className="py-2.5 px-4 align-middle border-l border-[#F3F4F6] relative">
                                                    {isReadonly ? (
                                                        <div className="w-full h-[38px] px-3 flex items-center bg-gray-50 border border-gray-200 rounded-[8px] font-bold text-gray-900 truncate">
                                                            {fg.productName || '—'}
                                                        </div>
                                                    ) : (
                                                        <div className="relative" ref={openFGDropdownIndex === idx ? fgRowDropdownRef : null}>
                                                            <div
                                                                onClick={() => {
                                                                    setOpenFGDropdownIndex(openFGDropdownIndex === idx ? null : idx);
                                                                    setFgRowSearch('');
                                                                }}
                                                                className="w-full h-[38px] px-3 bg-white border border-[#E5E7EB] hover:border-[#073318] rounded-[8px] flex items-center justify-between text-[13px] text-[#111827] font-bold cursor-pointer transition-all shadow-sm"
                                                            >
                                                                <span className="truncate">
                                                                    {fg.productName || 'Select product...'}
                                                                </span>
                                                                <ChevronDown size={16} className={`text-gray-400 transition-transform ${openFGDropdownIndex === idx ? 'rotate-180' : ''}`} />
                                                            </div>

                                                            {/* PO-Style Product Dropdown */}
                                                            {openFGDropdownIndex === idx && (
                                                                <div className="absolute top-full left-0 w-full sm:w-[480px] mt-2 bg-white border border-gray-100 rounded-[16px] shadow-[0_20px_50px_rgba(0,0,0,0.2)] z-[70] flex flex-col overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200 font-outfit border-t-4 border-t-emerald-800">
                                                                    {/* Search Input */}
                                                                    <div className="p-3 bg-gray-50/70 border-b border-gray-100">
                                                                        <div className="relative">
                                                                            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                                                            <input
                                                                                type="text"
                                                                                autoFocus
                                                                                placeholder="Search products by name or code..."
                                                                                value={fgRowSearch}
                                                                                onChange={(e) => setFgRowSearch(e.target.value)}
                                                                                className="w-full h-[38px] bg-white border border-[#E5E7EB] rounded-[10px] pl-9 pr-3 text-[13px] font-medium outline-none focus:border-[#073318]"
                                                                            />
                                                                        </div>
                                                                    </div>

                                                                    {/* Product List */}
                                                                    <div className="max-h-[300px] overflow-y-auto">
                                                                        {finishedGoodsProducts
                                                                            .filter((p) => {
                                                                                const term = fgRowSearch.toLowerCase();
                                                                                return (
                                                                                    (p.product_name || '').toLowerCase().includes(term) ||
                                                                                    (p.product_code || '').toLowerCase().includes(term)
                                                                                );
                                                                            })
                                                                            .map((prod) => (
                                                                                <button
                                                                                    key={prod.id}
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        handleFinishedGoodChange(idx, prod.id);
                                                                                        setOpenFGDropdownIndex(null);
                                                                                    }}
                                                                                    className={`w-full px-4 py-3 flex items-center justify-between hover:bg-emerald-50/80 transition-all text-left outline-none border-b border-gray-50 last:border-0 group ${Number(fg.productId) === Number(prod.id) ? 'bg-emerald-50/50' : ''}`}
                                                                                >
                                                                                    <div className="flex flex-col gap-1">
                                                                                        <div className="flex items-center gap-2">
                                                                                            <span className="font-bold text-[#111827] text-[14px] group-hover:text-emerald-900 transition-colors">
                                                                                                {prod.product_name}
                                                                                            </span>
                                                                                            {prod.product_code && (
                                                                                                <span className="px-2 py-0.5 bg-gray-100 rounded text-[10px] font-extrabold text-gray-500 tracking-wider">
                                                                                                    #{prod.product_code}
                                                                                                </span>
                                                                                            )}
                                                                                        </div>
                                                                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-400">
                                                                                            <span>UOM: <strong className="text-gray-700">{prod.uom?.gst_uom || prod.uom?.name || 'Nos'}</strong></span>
                                                                                            <span>Rate: <strong className="text-emerald-700">₹{prod.purchaseRate || prod.sale_price || prod.purchase_price || 0}</strong></span>
                                                                                        </div>
                                                                                    </div>
                                                                                    <div className="flex items-center gap-2 shrink-0">
                                                                                        {Number(fg.productId) === Number(prod.id) && (
                                                                                            <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                                                                                                Selected
                                                                                            </span>
                                                                                        )}
                                                                                        <div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-all shadow-sm">
                                                                                            <Plus size={16} />
                                                                                        </div>
                                                                                    </div>
                                                                                </button>
                                                                            ))}
                                                                        {finishedGoodsProducts.filter((p) => {
                                                                            const term = fgRowSearch.toLowerCase();
                                                                            return (
                                                                                (p.product_name || '').toLowerCase().includes(term) ||
                                                                                (p.product_code || '').toLowerCase().includes(term)
                                                                            );
                                                                        }).length === 0 && (
                                                                            <div className="px-5 py-8 text-center text-[13px] text-gray-400 italic">
                                                                                No products found
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>

                                                {/* Print Description */}
                                                <td className="py-2.5 px-3 align-middle border-l border-[#F3F4F6]">
                                                    <input
                                                        type="text"
                                                        disabled={isReadonly}
                                                        value={fg.printDescription}
                                                        placeholder="Description"
                                                        onChange={(e) => handleFGDescriptionChange(idx, e.target.value)}
                                                        className="w-full h-[38px] px-3 bg-white border border-[#E5E7EB] rounded-[8px] text-[13px] text-[#111827] placeholder:text-gray-400 outline-none focus:border-[#073318] focus:ring-1 focus:ring-[#073318]/10 transition-all disabled:bg-gray-50 disabled:border-gray-200 disabled:text-gray-700"
                                                    />
                                                </td>

                                                {/* Quantity (BOM Quantity) */}
                                                <td className="py-2.5 px-3 align-middle border-l border-[#F3F4F6]">
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="any"
                                                        disabled={isReadonly}
                                                        value={fg.bomQuantity}
                                                        placeholder="0"
                                                        onChange={(e) => handleFGQuantityChange(idx, e.target.value)}
                                                        className="w-full h-[38px] px-3 bg-white border border-[#E5E7EB] rounded-[8px] text-[13px] text-right text-[#111827] font-bold outline-none focus:border-[#073318] focus:ring-1 focus:ring-[#073318]/10 transition-all disabled:bg-gray-50 disabled:border-gray-200 disabled:text-gray-700"
                                                    />
                                                </td>

                                                {/* Rate */}
                                                <td className="py-2.5 px-3 align-middle border-l border-[#F3F4F6]">
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="any"
                                                        disabled={isReadonly}
                                                        value={fg.rate}
                                                        placeholder="0.00"
                                                        onChange={(e) => handleFGRateChange(idx, e.target.value)}
                                                        className="w-full h-[38px] px-3 bg-white border border-[#E5E7EB] rounded-[8px] text-[13px] text-right text-[#111827] font-medium outline-none focus:border-[#073318] focus:ring-1 focus:ring-[#073318]/10 transition-all disabled:bg-gray-50 disabled:border-gray-200 disabled:text-gray-700"
                                                    />
                                                </td>

                                                {/* Units / UOM */}
                                                <td className="py-2.5 px-3 text-center align-middle border-l border-[#F3F4F6]">
                                                    <span className="text-[12px] font-bold text-gray-600 uppercase">
                                                        {fg.units || 'Nos'}
                                                    </span>
                                                </td>

                                                {/* Current Stock */}
                                                <td className="py-2.5 px-3 text-right align-middle border-l border-[#F3F4F6]">
                                                    <span className="text-[13px] font-semibold text-gray-700">
                                                        {Number(fg.currentStock).toLocaleString('en-IN')}
                                                    </span>
                                                </td>

                                                {/* Net Amount */}
                                                <td className="py-2.5 px-4 text-right align-middle border-l border-[#F3F4F6]">
                                                    <span className="font-bold text-[#073318] text-[14px]">
                                                        {formatCurrency(fg.netAmount)}
                                                    </span>
                                                </td>

                                                {/* Delete / Action */}
                                                {!isReadonly && (
                                                    <td className="py-2.5 px-3 text-center align-middle border-l border-[#F3F4F6]">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRemoveFGRow(idx)}
                                                            className="inline-flex items-center justify-center w-8 h-8 rounded-[8px] text-red-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                                                            title="Remove finished good"
                                                        >
                                                            <Trash2 size={16} />
                                                        </button>
                                                    </td>
                                                )}
                                            </tr>
                                        ))}

                                        {/* Blank Row to Add / Select Finished Good */}
                                        {!isReadonly && (
                                            <tr className="bg-white hover:bg-emerald-50/20 transition-colors border-t border-dashed border-[#E5E7EB]">
                                                {/* # */}
                                                <td className="py-2.5 px-3 text-center align-middle font-bold text-gray-300">
                                                    +
                                                </td>

                                                {/* Product Code */}
                                                <td className="py-2.5 px-4 align-middle border-l border-[#F3F4F6]">
                                                    <span className="font-mono text-[13px] text-gray-400 italic">
                                                        Auto
                                                    </span>
                                                </td>

                                                {/* Product Name Selector */}
                                                <td className="py-2.5 px-4 align-middle border-l border-[#F3F4F6] relative">
                                                    <div className="relative" ref={blankFGDropdownRef}>
                                                        <div
                                                            onClick={() => {
                                                                setIsBlankFGSearchOpen((prev) => !prev);
                                                                setBlankFGSearch('');
                                                            }}
                                                            className="w-full h-[38px] px-3 bg-white border border-dashed border-gray-300 hover:border-[#073318] rounded-[8px] flex items-center justify-between text-[13px] text-gray-600 font-medium cursor-pointer transition-all hover:bg-emerald-50/20"
                                                        >
                                                            <span className="truncate flex items-center gap-1.5 text-gray-500">
                                                                <Plus size={14} className="text-[#073318]" /> Select Finished Good from Product Master...
                                                            </span>
                                                            <ChevronDown size={16} className={`text-gray-400 transition-transform ${isBlankFGSearchOpen ? 'rotate-180' : ''}`} />
                                                        </div>

                                                        {/* Rich PO-Style Product Dropdown */}
                                                        {isBlankFGSearchOpen && (
                                                            <div className="absolute top-full left-0 w-full sm:w-[480px] mt-2 bg-white border border-gray-100 rounded-[16px] shadow-[0_20px_50px_rgba(0,0,0,0.2)] z-[70] flex flex-col overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200 font-outfit border-t-4 border-t-emerald-800">
                                                                {/* Search Input */}
                                                                <div className="p-3 bg-gray-50/70 border-b border-gray-100">
                                                                    <div className="relative">
                                                                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                                                        <input
                                                                            type="text"
                                                                            autoFocus
                                                                            placeholder="Search products by name or code..."
                                                                            value={blankFGSearch}
                                                                            onChange={(e) => setBlankFGSearch(e.target.value)}
                                                                            className="w-full h-[38px] bg-white border border-[#E5E7EB] rounded-[10px] pl-9 pr-3 text-[13px] font-medium outline-none focus:border-[#073318]"
                                                                        />
                                                                    </div>
                                                                </div>

                                                                {/* Product List */}
                                                                <div className="max-h-[300px] overflow-y-auto">
                                                                    {finishedGoodsProducts
                                                                        .filter((p) => !finishedGoods.some((fg) => Number(fg.productId) === Number(p.id)))
                                                                        .filter((p) => {
                                                                            const term = blankFGSearch.toLowerCase();
                                                                            return (
                                                                                (p.product_name || '').toLowerCase().includes(term) ||
                                                                                (p.product_code || '').toLowerCase().includes(term)
                                                                            );
                                                                        })
                                                                        .map((prod) => (
                                                                            <button
                                                                                key={prod.id}
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    handleAddFinishedGood(prod.id);
                                                                                    setIsBlankFGSearchOpen(false);
                                                                                }}
                                                                                className="w-full px-4 py-3 flex items-center justify-between hover:bg-emerald-50/80 transition-all text-left outline-none border-b border-gray-50 last:border-0 group"
                                                                            >
                                                                                <div className="flex flex-col gap-1">
                                                                                    <div className="flex items-center gap-2">
                                                                                        <span className="font-bold text-[#111827] text-[14px] group-hover:text-emerald-900 transition-colors">
                                                                                            {prod.product_name}
                                                                                        </span>
                                                                                        {prod.product_code && (
                                                                                            <span className="px-2 py-0.5 bg-gray-100 rounded text-[10px] font-extrabold text-gray-500 tracking-wider">
                                                                                                #{prod.product_code}
                                                                                            </span>
                                                                                        )}
                                                                                    </div>
                                                                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-400">
                                                                                        <span>UOM: <strong className="text-gray-700">{prod.uom?.gst_uom || prod.uom?.name || 'Nos'}</strong></span>
                                                                                        <span>Rate: <strong className="text-emerald-700">₹{prod.purchaseRate || prod.sale_price || prod.purchase_price || 0}</strong></span>
                                                                                    </div>
                                                                                </div>
                                                                                <div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-all shadow-sm shrink-0">
                                                                                    <Plus size={16} />
                                                                                </div>
                                                                            </button>
                                                                        ))}
                                                                    {finishedGoodsProducts
                                                                        .filter((p) => !finishedGoods.some((fg) => Number(fg.productId) === Number(p.id)))
                                                                        .filter((p) => {
                                                                            const term = blankFGSearch.toLowerCase();
                                                                            return (
                                                                                (p.product_name || '').toLowerCase().includes(term) ||
                                                                                (p.product_code || '').toLowerCase().includes(term)
                                                                            );
                                                                        }).length === 0 && (
                                                                        <div className="px-5 py-8 text-center text-[13px] text-gray-400 italic">
                                                                            No products found
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </td>

                                                {/* Print Description */}
                                                <td className="py-2.5 px-3 align-middle border-l border-[#F3F4F6]">
                                                    <input
                                                        type="text"
                                                        disabled
                                                        placeholder="Description"
                                                        className="w-full h-[38px] px-3 bg-gray-50/50 border border-dashed border-gray-200 rounded-[8px] text-[13px] text-gray-400 placeholder:text-gray-300 cursor-not-allowed"
                                                    />
                                                </td>

                                                {/* Quantity */}
                                                <td className="py-2.5 px-3 align-middle border-l border-[#F3F4F6]">
                                                    <input
                                                        type="text"
                                                        disabled
                                                        placeholder="0"
                                                        className="w-full h-[38px] px-3 bg-gray-50/50 border border-dashed border-gray-200 rounded-[8px] text-[13px] text-right text-gray-400 placeholder:text-gray-300 cursor-not-allowed"
                                                    />
                                                </td>

                                                {/* Rate */}
                                                <td className="py-2.5 px-3 align-middle border-l border-[#F3F4F6]">
                                                    <input
                                                        type="text"
                                                        disabled
                                                        placeholder="0.00"
                                                        className="w-full h-[38px] px-3 bg-gray-50/50 border border-dashed border-gray-200 rounded-[8px] text-[13px] text-right text-gray-400 placeholder:text-gray-300 cursor-not-allowed"
                                                    />
                                                </td>

                                                {/* UOM */}
                                                <td className="py-2.5 px-3 text-center align-middle border-l border-[#F3F4F6]">
                                                    <span className="text-[12px] font-medium text-gray-400">—</span>
                                                </td>

                                                {/* Current Stock */}
                                                <td className="py-2.5 px-3 text-right align-middle border-l border-[#F3F4F6]">
                                                    <span className="text-[13px] font-medium text-gray-400">—</span>
                                                </td>

                                                {/* Net Amount */}
                                                <td className="py-2.5 px-4 text-right align-middle border-l border-[#F3F4F6]">
                                                    <span className="font-bold text-gray-400 text-[14px]">₹0.00</span>
                                                </td>

                                                {/* Action */}
                                                <td className="py-2.5 px-3 text-center align-middle border-l border-[#F3F4F6]">
                                                    <span className="text-gray-300">—</span>
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                    <tfoot>
                                        <tr className="bg-gray-50/80 border-t border-[#E5E7EB] font-bold text-[#111827] text-[13px]">
                                            <td className="py-3 px-3 text-center text-gray-500">total</td>
                                            <td colSpan={3}></td>
                                            <td className="py-3 px-3 text-right text-[#111827] font-bold">
                                                {Number(totalFGQuantity || 0).toLocaleString('en-IN')}
                                            </td>
                                            <td colSpan={3}></td>
                                            <td className="py-3 px-4 text-right text-[#073318] font-black text-[14px]">
                                                {formatCurrency(totalFGAmount)}
                                            </td>
                                            {!isReadonly && <td></td>}
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>
                        )}

                        {/* 3. RAW MATERIALS SECTION (CONDITIONAL RENDERING) */}
                        {activeSectionTab === 'raw_materials' && (
                        <div className="border border-[#E5E7EB] rounded-[16px] bg-white overflow-hidden">
                            <div className="flex items-center justify-between p-5 pb-3 border-b border-[#F3F4F6]">
                                <div className="flex items-center gap-2">
                                    <Layers size={18} className="text-[#073318]" />
                                    <h3 className="text-[16px] font-bold text-[#111827] tracking-tight">
                                        Raw Materials
                                    </h3>
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-gray-100 text-gray-700">
                                        {rawMaterials.length} Items
                                    </span>
                                </div>
                                <div className="flex items-center gap-3">
                                    <p className="text-[12px] text-gray-500 hidden sm:block">
                                        Component products consumed in this production batch
                                    </p>
                                </div>
                            </div>



                            <div className="overflow-x-auto min-h-[380px] pb-32">
                                <table className="w-full text-left border-collapse min-w-[1200px]">
                                    <thead>
                                        <tr className="bg-[#073318] text-white text-[12px] font-bold uppercase tracking-wider">
                                            <th className="py-3 px-3 text-center align-middle whitespace-nowrap w-[50px] border-r border-white/10">#</th>
                                            <th className="py-3 px-4 align-middle whitespace-nowrap w-[140px] border-r border-white/10">Product Code</th>
                                            <th className="py-3 px-4 align-middle whitespace-nowrap min-w-[240px] border-r border-white/10">Product Name <span className="text-red-300">*</span></th>
                                            <th className="py-3 px-3 align-middle whitespace-nowrap w-[160px] border-r border-white/10">Print Description</th>
                                            <th className="py-3 px-3 text-right align-middle whitespace-nowrap w-[110px] border-r border-white/10">BOM Qty</th>
                                            <th className="py-3 px-3 text-right align-middle whitespace-nowrap w-[110px] border-r border-white/10">Actual Qty <span className="text-red-300">*</span></th>
                                            <th className="py-3 px-3 text-right align-middle whitespace-nowrap w-[110px] border-r border-white/10">Rate (₹) <span className="text-red-300">*</span></th>
                                            <th className="py-3 px-3 text-center align-middle whitespace-nowrap w-[90px] border-r border-white/10">UOM</th>
                                            <th className="py-3 px-3 text-right align-middle whitespace-nowrap w-[110px] border-r border-white/10">Current Stock</th>
                                            <th className="py-3 px-4 text-right align-middle whitespace-nowrap w-[130px] border-r border-white/10">Net Amount</th>
                                            {!isReadonly && <th className="py-3 px-3 text-center align-middle whitespace-nowrap w-[60px]">Action</th>}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#F3F4F6] text-[13px] text-[#374151]">
                                        {rawMaterials.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={isReadonly ? 10 : 11}
                                                    onClick={() => !isReadonly && setIsRawDropdownOpen(true)}
                                                    className={`py-12 text-center text-gray-400 ${!isReadonly ? 'cursor-pointer hover:bg-gray-50/70 transition-colors' : ''}`}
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
                                            rawMaterials.map((rm, idx) => {
                                                const prod = allProducts.find((p) => Number(p.id) === Number(rm.rawProductId));
                                                const displayName = rm.productName || prod?.product_name || `Product #${rm.rawProductId}`;
                                                const code = rm.productCode || prod?.product_code || '—';

                                                return (
                                                    <tr key={rm.rawProductId ? `${rm.rawProductId}-${idx}` : idx} className="hover:bg-gray-50/60 transition-colors">
                                                        {/* # */}
                                                        <td className="py-2.5 px-3 text-center align-middle font-bold text-gray-400">{idx + 1}</td>

                                                        {/* Product Code */}
                                                        <td className="py-2.5 px-4 align-middle border-l border-[#F3F4F6]">
                                                            <span className="font-mono text-[13px] font-bold text-gray-500">
                                                                {code}
                                                            </span>
                                                        </td>

                                                        {/* Product Name */}
                                                        <td className="py-2.5 px-4 align-middle border-l border-[#F3F4F6]">
                                                            <span className="font-bold text-[#111827] text-[13px]">
                                                                {displayName}
                                                            </span>
                                                        </td>

                                                        {/* Print Description */}
                                                        <td className="py-2.5 px-3 align-middle border-l border-[#F3F4F6]">
                                                            <input
                                                                type="text"
                                                                disabled={isReadonly}
                                                                value={rm.printDescription || ''}
                                                                placeholder="Description"
                                                                onChange={(e) => handleRMDescriptionChange(idx, e.target.value)}
                                                                className="w-full h-[38px] px-3 bg-white border border-[#E5E7EB] rounded-[8px] text-[13px] text-[#111827] placeholder:text-gray-400 outline-none focus:border-[#073318] focus:ring-1 focus:ring-[#073318]/10 transition-all disabled:bg-gray-50 disabled:border-gray-200 disabled:text-gray-700"
                                                            />
                                                        </td>

                                                        {/* BOM Quantity (Frozen / Read-only Recipe Quantity) */}
                                                        <td className="py-2.5 px-3 align-middle border-l border-[#F3F4F6]">
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                step="any"
                                                                disabled
                                                                readOnly
                                                                value={rm.bomQuantity}
                                                                placeholder="0"
                                                                className="w-full h-[38px] px-3 bg-gray-50 border border-gray-200 rounded-[8px] text-[13px] text-right text-gray-700 font-semibold outline-none cursor-not-allowed shadow-inner"
                                                                title="BOM Quantity is fixed from BOM Master formulation"
                                                            />
                                                        </td>

                                                        {/* Actual Quantity */}
                                                        <td className="py-2.5 px-3 align-middle border-l border-[#F3F4F6]">
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                step="any"
                                                                disabled={isReadonly}
                                                                value={rm.actualQuantity}
                                                                placeholder="0"
                                                                onChange={(e) => handleRMActualQtyChange(idx, e.target.value)}
                                                                className="w-full h-[38px] px-3 bg-white border border-[#E5E7EB] rounded-[8px] text-[13px] text-right text-[#111827] font-bold outline-none focus:border-[#073318] focus:ring-1 focus:ring-[#073318]/10 transition-all disabled:bg-gray-50 disabled:border-gray-200 disabled:text-gray-700"
                                                            />
                                                        </td>

                                                        {/* Rate */}
                                                        <td className="py-2.5 px-3 align-middle border-l border-[#F3F4F6]">
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                step="any"
                                                                disabled={isReadonly}
                                                                value={rm.rate}
                                                                placeholder="0.00"
                                                                onChange={(e) => handleRMRateChange(idx, e.target.value)}
                                                                className="w-full h-[38px] px-3 bg-white border border-[#E5E7EB] rounded-[8px] text-[13px] text-right text-[#111827] font-medium outline-none focus:border-[#073318] focus:ring-1 focus:ring-[#073318]/10 transition-all disabled:bg-gray-50 disabled:border-gray-200 disabled:text-gray-700"
                                                            />
                                                        </td>

                                                        {/* Units / UOM */}
                                                        <td className="py-2.5 px-3 text-center align-middle border-l border-[#F3F4F6]">
                                                            <span className="text-[12px] font-bold text-gray-600 uppercase">
                                                                {rm.units || 'Nos'}
                                                            </span>
                                                        </td>

                                                        {/* Current Stock */}
                                                        <td className="py-2.5 px-3 text-right align-middle border-l border-[#F3F4F6]">
                                                            <span className="text-[13px] font-semibold text-gray-700">
                                                                {Number(rm.currentStock).toLocaleString('en-IN')}
                                                            </span>
                                                        </td>

                                                        {/* Net Amount */}
                                                        <td className="py-2.5 px-4 text-right align-middle border-l border-[#F3F4F6]">
                                                            <span className="font-bold text-[#073318] text-[14px]">
                                                                {formatCurrency(rm.netAmount)}
                                                            </span>
                                                        </td>

                                                        {/* Delete / Action */}
                                                        {!isReadonly && (
                                                            <td className="py-2.5 px-3 text-center align-middle border-l border-[#F3F4F6]">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleRemoveRMRow(idx)}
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
                                        {/* Blank Row to Add Products from Product Master */}
                                        {!isReadonly && (
                                            <tr className="bg-white hover:bg-emerald-50/20 transition-colors border-t border-dashed border-[#E5E7EB]">
                                                {/* # */}
                                                <td className="py-2.5 px-3 text-center align-middle font-bold text-gray-300">
                                                    +
                                                </td>

                                                {/* Product Code */}
                                                <td className="py-2.5 px-4 align-middle border-l border-[#F3F4F6]">
                                                    <span className="font-mono text-[13px] text-gray-400 italic">
                                                        Auto
                                                    </span>
                                                </td>

                                                {/* Product Name Selector */}
                                                <td className="py-2.5 px-4 align-middle border-l border-[#F3F4F6] relative">
                                                    <div className="relative" ref={rmDropdownRef}>
                                                        <div
                                                            onClick={() => {
                                                                setIsRMProductSearchOpen((prev) => !prev);
                                                                setRMProductSearch('');
                                                            }}
                                                            className="w-full h-[38px] px-3 bg-white border border-dashed border-gray-300 hover:border-[#073318] rounded-[8px] flex items-center justify-between text-[13px] text-gray-600 font-medium cursor-pointer transition-all hover:bg-emerald-50/20"
                                                        >
                                                            <span className="truncate flex items-center gap-1.5 text-gray-500">
                                                                <Plus size={14} className="text-[#073318]" /> Add Product from Product Master...
                                                            </span>
                                                            <ChevronDown size={16} className={`text-gray-400 transition-transform ${isRMProductSearchOpen ? 'rotate-180' : ''}`} />
                                                        </div>

                                                        {/* Rich PO-Style Product Dropdown */}
                                                        {isRMProductSearchOpen && (
                                                            <div className="absolute top-full left-0 w-full sm:w-[480px] mt-2 bg-white border border-gray-100 rounded-[16px] shadow-[0_20px_50px_rgba(0,0,0,0.2)] z-[70] flex flex-col overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200 font-outfit border-t-4 border-t-emerald-800">
                                                                {/* Search Input */}
                                                                <div className="p-3 bg-gray-50/70 border-b border-gray-100">
                                                                    <div className="relative">
                                                                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                                                        <input
                                                                            type="text"
                                                                            autoFocus
                                                                            placeholder="Search products by name or code..."
                                                                            value={rmProductSearch}
                                                                            onChange={(e) => setRMProductSearch(e.target.value)}
                                                                            className="w-full h-[38px] bg-white border border-[#E5E7EB] rounded-[10px] pl-9 pr-3 text-[13px] font-medium outline-none focus:border-[#073318]"
                                                                        />
                                                                    </div>
                                                                </div>

                                                                {/* Product List */}
                                                                <div className="max-h-[300px] overflow-y-auto">
                                                                    {allProducts
                                                                        .filter((p) => !finishedGoods.some((fg) => Number(fg.productId) === Number(p.id)))
                                                                        .filter((p) => !rawMaterials.some((rm) => Number(rm.rawProductId) === Number(p.id)))
                                                                        .filter((p) => {
                                                                            const term = rmProductSearch.toLowerCase();
                                                                            return (
                                                                                (p.product_name || '').toLowerCase().includes(term) ||
                                                                                (p.product_code || '').toLowerCase().includes(term)
                                                                            );
                                                                        })
                                                                        .map((prod) => (
                                                                            <button
                                                                                key={prod.id}
                                                                                type="button"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    handleToggleRawProduct(prod);
                                                                                }}
                                                                                className="w-full px-4 py-3 flex items-center justify-between hover:bg-emerald-50/80 transition-all text-left outline-none border-b border-gray-50 last:border-0 group"
                                                                            >
                                                                                <div className="flex flex-col gap-1">
                                                                                    <div className="flex items-center gap-2">
                                                                                        <span className="font-bold text-[#111827] text-[14px] group-hover:text-emerald-900 transition-colors">
                                                                                            {prod.product_name}
                                                                                        </span>
                                                                                        {prod.product_code && (
                                                                                            <span className="px-2 py-0.5 bg-gray-100 rounded text-[10px] font-extrabold text-gray-500 tracking-wider">
                                                                                                #{prod.product_code}
                                                                                            </span>
                                                                                        )}
                                                                                    </div>
                                                                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-400">
                                                                                        <span>UOM: <strong className="text-gray-700">{prod.uom?.gst_uom || prod.uom?.name || 'Nos'}</strong></span>
                                                                                        <span>Rate: <strong className="text-emerald-700">₹{prod.purchaseRate || prod.purchase_price || prod.sale_price || 0}</strong></span>
                                                                                    </div>
                                                                                </div>
                                                                                <div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-all shadow-sm shrink-0">
                                                                                    <Plus size={16} />
                                                                                </div>
                                                                            </button>
                                                                        ))}
                                                                    {allProducts
                                                                        .filter((p) => !finishedGoods.some((fg) => Number(fg.productId) === Number(p.id)))
                                                                        .filter((p) => !rawMaterials.some((rm) => Number(rm.rawProductId) === Number(p.id)))
                                                                        .filter((p) => {
                                                                            const term = rmProductSearch.toLowerCase();
                                                                            return (
                                                                                (p.product_name || '').toLowerCase().includes(term) ||
                                                                                (p.product_code || '').toLowerCase().includes(term)
                                                                            );
                                                                        }).length === 0 && (
                                                                        <div className="px-5 py-8 text-center text-[13px] text-gray-400 italic">
                                                                            No products found
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </td>

                                                {/* Print Description */}
                                                <td className="py-2.5 px-3 align-middle border-l border-[#F3F4F6]">
                                                    <input
                                                        type="text"
                                                        disabled
                                                        placeholder="Description"
                                                        className="w-full h-[38px] px-3 bg-gray-50/50 border border-dashed border-gray-200 rounded-[8px] text-[13px] text-gray-400 placeholder:text-gray-300 cursor-not-allowed"
                                                    />
                                                </td>

                                                {/* BOM Qty */}
                                                <td className="py-2.5 px-3 align-middle border-l border-[#F3F4F6]">
                                                    <input
                                                        type="text"
                                                        disabled
                                                        placeholder="0"
                                                        className="w-full h-[38px] px-3 bg-gray-50/50 border border-dashed border-gray-200 rounded-[8px] text-[13px] text-right text-gray-400 placeholder:text-gray-300 cursor-not-allowed"
                                                    />
                                                </td>

                                                {/* Actual Qty */}
                                                <td className="py-2.5 px-3 align-middle border-l border-[#F3F4F6]">
                                                    <input
                                                        type="text"
                                                        disabled
                                                        placeholder="0"
                                                        className="w-full h-[38px] px-3 bg-gray-50/50 border border-dashed border-gray-200 rounded-[8px] text-[13px] text-right text-gray-400 placeholder:text-gray-300 cursor-not-allowed"
                                                    />
                                                </td>

                                                {/* Rate */}
                                                <td className="py-2.5 px-3 align-middle border-l border-[#F3F4F6]">
                                                    <input
                                                        type="text"
                                                        disabled
                                                        placeholder="0.00"
                                                        className="w-full h-[38px] px-3 bg-gray-50/50 border border-dashed border-gray-200 rounded-[8px] text-[13px] text-right text-gray-400 placeholder:text-gray-300 cursor-not-allowed"
                                                    />
                                                </td>

                                                {/* UOM */}
                                                <td className="py-2.5 px-3 text-center align-middle border-l border-[#F3F4F6]">
                                                    <span className="text-[12px] font-medium text-gray-400">—</span>
                                                </td>

                                                {/* Current Stock */}
                                                <td className="py-2.5 px-3 text-right align-middle border-l border-[#F3F4F6]">
                                                    <span className="text-[13px] font-medium text-gray-400">—</span>
                                                </td>

                                                {/* Net Amount */}
                                                <td className="py-2.5 px-4 text-right align-middle border-l border-[#F3F4F6]">
                                                    <span className="font-bold text-gray-400 text-[14px]">₹0.00</span>
                                                </td>

                                                {/* Action */}
                                                <td className="py-2.5 px-3 text-center align-middle border-l border-[#F3F4F6]"></td>
                                            </tr>
                                        )}
                                    </tbody>
                                    {rawMaterials.length > 0 && (
                                        <tfoot>
                                            <tr className="bg-gray-50/80 border-t border-[#E5E7EB] font-bold text-[#111827] text-[13px]">
                                                <td className="py-3 px-3 text-center text-gray-500">total</td>
                                                <td colSpan={3}></td>
                                                <td className="py-3 px-3 text-right text-gray-600 font-bold">
                                                    {rawMaterials.reduce((acc, r) => acc + (parseFloat(r.bomQuantity) || 0), 0).toLocaleString('en-IN')}
                                                </td>
                                                <td className="py-3 px-3 text-right text-[#111827] font-bold">
                                                    {rawMaterials.reduce((acc, r) => acc + (parseFloat(r.actualQuantity) || 0), 0).toLocaleString('en-IN')}
                                                </td>
                                                <td colSpan={3}></td>
                                                <td className="py-3 px-4 text-right text-[#073318] font-black text-[14px]">
                                                    {formatCurrency(totalRMAmount)}
                                                </td>
                                                {!isReadonly && <td></td>}
                                            </tr>
                                        </tfoot>
                                    )}
                                </table>
                            </div>
                        </div>
                        )}
                    </div>

                    {/* 4. TOTAL BOX & ACTION BUTTONS */}
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 border-t border-[#F3F4F6]">
                        <div className="flex items-center gap-3">
                            {isReadonly ? (
                                <button
                                    type="button"
                                    onClick={() => setCurrentView('edit')}
                                    className="flex items-center gap-2 bg-[#073318] hover:bg-[#04200f] text-white px-6 h-[42px] rounded-[10px] text-[14px] font-bold transition-all shadow-sm active:scale-[0.98]"
                                >
                                    <Edit3 size={16} />
                                    <span>Edit BOM Transaction</span>
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={handleSaveTransaction}
                                    disabled={isSaving}
                                    className="flex items-center gap-2 bg-[#073318] hover:bg-[#04200f] disabled:bg-[#073318]/60 text-white px-6 h-[42px] rounded-[10px] text-[14px] font-bold transition-all shadow-sm active:scale-[0.98]"
                                >
                                    <Save size={16} />
                                    <span>{isSaving ? 'Saving...' : 'Save BOM Transaction'}</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setCurrentView('list')}
                                className="px-5 h-[42px] border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#4B5563] hover:bg-gray-50 transition-all bg-white shadow-sm"
                            >
                                Back
                            </button>
                        </div>

                        <div className="flex items-center gap-4 bg-gray-50/70 px-5 py-2.5 rounded-[12px] border border-[#E5E7EB] shadow-sm">
                            <span className="text-[14px] font-bold text-[#4B5563]">Total:</span>
                            <span className="text-[18px] font-black text-[#073318]">
                                {formatCurrency(activeSectionTab === 'finished_goods' ? totalFGAmount : totalRMAmount)}
                            </span>
                        </div>
                    </div>
                </form>
            </div>
        );
    }

    // ==========================================
    // VIEW: LIST TRANSACTIONS
    // ==========================================
    return (
        <div className="flex flex-col font-['Plus_Jakarta_Sans'] w-full relative">
            {/* 1. Header Section */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4 md:mb-6">
                <div>
                    <h2 className="text-[20px] md:text-[24px] font-bold text-[#111827] tracking-tight">
                        BOM Transaction
                    </h2>
                    <p className="text-[#6B7280] text-[13px] md:text-[14px] font-medium mt-1 leading-relaxed max-w-[700px]">
                        Track raw material consumption, issue production batches, and record finished goods against Bills of Materials.
                    </p>
                </div>

                <button
                    onClick={handleOpenAdd}
                    className="flex flex-row items-center justify-center gap-2 bg-[#073318] hover:bg-[#04200f] text-white px-6 h-[44px] rounded-[10px] text-[15px] font-bold transition-all shadow-sm active:scale-[0.98] shrink-0 whitespace-nowrap"
                >
                    <Plus size={18} strokeWidth={2.5} />
                    <span>BOM Transaction</span>
                </button>
            </div>

            {/* 2. Action Toolbar (Search, Filter, Refresh, Export) */}
            <div className="bg-white border border-[#E5E7EB] rounded-[16px] p-4 md:p-5 mb-6 shadow-[0_4px_20px_rgba(0,0,0,0.02)]">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    {/* Left: Search Bar, Filter, Refresh */}
                    <div className="flex items-center gap-3 flex-1">
                        <div className="relative flex-1 max-w-[320px]">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                            <input
                                type="text"
                                placeholder="Search by anything..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full h-[42px] bg-white border border-[#E5E7EB] rounded-[10px] pl-10 pr-10 text-[14px] text-[#111827] outline-none focus:border-[#073318] focus:ring-1 focus:ring-[#073318]/10 transition-all placeholder:text-gray-400"
                            />
                            {searchQuery && (
                                <button
                                    onClick={() => setSearchQuery('')}
                                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                                >
                                    <X size={16} />
                                </button>
                            )}
                        </div>

                        {/* Filter Button */}
                        <button
                            onClick={() => setShowFilterBar(!showFilterBar)}
                            className="flex items-center gap-2 px-4 h-[42px] border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#4B5563] bg-white hover:bg-gray-50 transition-all shadow-sm"
                        >
                            <Filter size={18} className="text-gray-400" />
                            <span>{t('common:filter', 'Filter')}</span>
                        </button>

                        {/* Refresh Button */}
                        <button
                            onClick={handleRefresh}
                            disabled={refreshing}
                            className="w-[42px] h-[42px] flex items-center justify-center text-gray-500 hover:text-gray-700 hover:bg-gray-50 rounded-[10px] transition-colors border border-[#E5E7EB] bg-white"
                            title={t('common:refresh', 'Refresh')}
                        >
                            <RefreshCw size={18} className={refreshing ? 'animate-spin text-[#073318]' : 'text-gray-400'} />
                        </button>
                    </div>

                    {/* Right: Export Button */}
                    <div className="relative" ref={exportRef}>
                        <button
                            onClick={() => setIsExportOpen(!isExportOpen)}
                            className={`flex items-center gap-2 px-6 h-[42px] border rounded-[10px] text-[14px] font-bold transition-all bg-white ${
                                isExportOpen
                                    ? 'border-[#073318] text-[#073318]'
                                    : 'border-[#E5E7EB] text-[#4B5563] hover:bg-gray-50'
                            }`}
                        >
                            <Upload size={18} />
                            <span>{t('common:export', 'Export')}</span>
                        </button>

                        {isExportOpen && (
                            <div className="absolute top-full right-0 mt-2 w-[170px] bg-white border border-gray-100 rounded-[12px] shadow-xl z-50 py-2 animate-in fade-in slide-in-from-top-2 duration-200">
                                <button
                                    onClick={() => {
                                        setIsExportOpen(false);
                                        toast.success('Export completed (CSV format)');
                                    }}
                                    className="flex items-center gap-2.5 px-4 py-2.5 text-[13px] font-bold text-[#374151] hover:bg-emerald-50 hover:text-[#073318] w-full text-left transition-colors"
                                >
                                    <FileSpreadsheet size={16} className="text-emerald-700" />
                                    <span>Export Excel</span>
                                </button>
                                <button
                                    onClick={() => {
                                        setIsExportOpen(false);
                                        toast.success('Export completed (PDF format)');
                                    }}
                                    className="flex items-center gap-2.5 px-4 py-2.5 text-[13px] font-bold text-[#374151] hover:bg-emerald-50 hover:text-[#073318] w-full text-left transition-colors"
                                >
                                    <FileText size={16} className="text-red-600" />
                                    <span>Export PDF</span>
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* Optional Expandable Filter Bar */}
                {showFilterBar && (
                    <div className="mt-4 pt-4 border-t border-gray-100 flex flex-wrap items-center gap-3 animate-in fade-in duration-150">
                        <span className="text-[13px] font-bold text-gray-500">Filter By Status:</span>
                        {['All', 'COMPLETED', 'IN_PRODUCTION', 'DRAFT', 'CANCELLED'].map((st) => (
                            <button
                                key={st}
                                onClick={() => setStatusFilter(st)}
                                className={`px-3 py-1.5 rounded-[8px] text-[12px] font-bold border transition-all ${
                                    statusFilter === st
                                        ? 'bg-[#073318] text-white border-[#073318]'
                                        : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-emerald-50 hover:text-[#073318]'
                                }`}
                            >
                                {st === 'All' ? 'All' : st.replace('_', ' ')}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {/* 3. Transactions Content: Table or Empty State Container */}
            {filteredTransactions.length === 0 ? (
                <div className="bg-white rounded-[20px] border border-[#E5E7EB] shadow-[0_4px_20px_rgba(0,0,0,0.02)] p-12 md:p-20 flex flex-col items-center justify-center text-center">
                    <div className="relative mb-5">
                        <div className="w-20 h-20 rounded-[22px] bg-[#073318]/5 border border-[#073318]/15 flex items-center justify-center text-[#073318] shadow-sm">
                            <FileCog size={40} strokeWidth={1.6} />
                        </div>
                    </div>

                    <h3 className="text-[20px] md:text-[22px] font-bold text-[#111827] mb-2 tracking-tight">
                        No BOM Transactions Found
                    </h3>

                    <p className="text-[14px] text-[#6B7280] max-w-[540px] mb-8 leading-relaxed font-medium">
                        Log material issues and finished output against configured BOMs to manage stock deductions and assemblies.
                    </p>

                    <button
                        onClick={handleOpenAdd}
                        className="inline-flex items-center gap-2 bg-[#073318] hover:bg-[#04200f] text-white px-7 h-[44px] rounded-[10px] text-[15px] font-bold transition-all shadow-md active:scale-[0.98]"
                    >
                        <Plus size={18} strokeWidth={2.5} />
                        <span>BOM Transaction</span>
                    </button>
                </div>
            ) : (
                <div className="bg-white rounded-[20px] border border-[#E5E7EB] shadow-[0_4px_20px_rgba(0,0,0,0.02)] overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[900px]">
                            <thead>
                                <tr className="border-b border-[#E5E7EB] bg-[#073318] text-white text-[12px] font-bold uppercase tracking-wider">
                                    <th className="py-3.5 px-4">TX No.</th>
                                    <th className="py-3.5 px-4">Booking Date</th>
                                    <th className="py-3.5 px-4">Transaction Date</th>
                                    <th className="py-3.5 px-4">Finished Product</th>
                                    <th className="py-3.5 px-4 text-center">Output Qty</th>
                                    <th className="py-3.5 px-4 text-center">RM Items</th>
                                    <th className="py-3.5 px-4 text-right">Net Amount</th>
                                    <th className="py-3.5 px-4 text-center">Status</th>
                                    <th className="py-3.5 px-4 text-center">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F3F4F6] text-[13px] text-[#374151]">
                                {filteredTransactions.map((tx) => {
                                    const hasFinishedItems = tx.finishedItems && Array.isArray(tx.finishedItems) && tx.finishedItems.length > 0;
                                    const fgMaster = allProducts.find((p) => Number(p.id) === Number(tx.productId || tx.finishedProductId));
                                    const fgProd = tx.product || tx.finishedProduct || fgMaster;
                                    const primaryFgName = fgProd?.product_name || fgProd?.productName || fgMaster?.product_name || `Product #${tx.productId || tx.finishedProductId || tx.id}`;
                                    const bomNum = tx.bom?.bomNumber || tx.billOfMaterial?.bomNumber;
                                    const rmCount = (tx.rawItems || tx.rawMaterials || []).length;

                                    return (
                                    <tr key={tx.id} className="hover:bg-gray-50/70 transition-colors">
                                        <td className="py-3.5 px-4 font-bold text-[#073318]">
                                            {tx.transactionNumber}
                                        </td>
                                        <td className="py-3.5 px-4 font-medium text-gray-700">
                                            {tx.bookingDate ? tx.bookingDate.split('T')[0] : '—'}
                                        </td>
                                        <td className="py-3.5 px-4 font-medium text-gray-700">
                                            {tx.transactionDate ? tx.transactionDate.split('T')[0] : '—'}
                                        </td>
                                        <td className="py-3.5 px-4">
                                            {hasFinishedItems ? (
                                                <div className="flex flex-col gap-1">
                                                    {tx.finishedItems.map((fi, fiIdx) => {
                                                        const pMaster = allProducts.find((p) => Number(p.id) === Number(fi.productId));
                                                        const pName = fi.product?.product_name || fi.productName || pMaster?.product_name || `Product #${fi.productId}`;
                                                        const bNum = fi.bomNumber || fi.bom?.bomNumber;
                                                        return (
                                                            <div key={fi.id || fiIdx} className="text-[13px]">
                                                                <span className="font-bold text-gray-900">{pName}</span>
                                                                <span className="text-[11px] text-gray-500 font-medium ml-1.5">
                                                                    ({fi.bomQuantity} {fi.units || 'Nos'})
                                                                </span>
                                                                {bNum && (
                                                                    <span className="text-[10px] text-gray-400 ml-1.5">
                                                                        [BOM: {bNum}]
                                                                    </span>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                <div>
                                                    <div className="font-bold text-gray-900">
                                                        {primaryFgName}
                                                    </div>
                                                    {bomNum && (
                                                        <div className="text-[11px] text-gray-400">
                                                            BOM: {bomNum}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                        <td className="py-3.5 px-4 text-center font-bold text-gray-800">
                                            {tx.bomQuantity} {tx.units || 'Nos'}
                                        </td>
                                        <td className="py-3.5 px-4 text-center">
                                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-gray-100 text-gray-700">
                                                {rmCount} items
                                            </span>
                                        </td>
                                        <td className="py-3.5 px-4 text-right font-extrabold text-[#073318]">
                                            {formatCurrency(tx.netAmount)}
                                        </td>
                                        <td className="py-3.5 px-4 text-center">
                                            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                                tx.status === 'COMPLETED'
                                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                    : tx.status === 'IN_PRODUCTION'
                                                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                                    : tx.status === 'CANCELLED'
                                                    ? 'bg-red-50 text-red-700 border border-red-200'
                                                    : 'bg-gray-100 text-gray-600 border border-gray-200'
                                            }`}>
                                                {tx.status || 'COMPLETED'}
                                            </span>
                                        </td>
                                        <td
                                            className={`py-3.5 px-4 text-center relative ${activeDropdown === tx.id ? 'z-[100]' : ''}`}
                                            ref={activeDropdown === tx.id ? dropdownRef : null}
                                        >
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setActiveDropdown(activeDropdown === tx.id ? null : tx.id);
                                                }}
                                                className={`p-2 rounded-lg transition-all ${
                                                    activeDropdown === tx.id
                                                        ? 'bg-gray-100 text-[#111827]'
                                                        : 'text-gray-400 hover:bg-gray-100 hover:text-[#111827]'
                                                }`}
                                            >
                                                <MoreVertical size={20} />
                                            </button>

                                            {activeDropdown === tx.id && (
                                                <div
                                                    className="absolute right-[80%] top-0 mt-1 w-max min-w-[200px] bg-white border border-gray-100 rounded-[14px] shadow-[0_10px_40px_rgba(0,0,0,0.12)] z-[110] py-2 animate-in fade-in zoom-in-95 duration-200 text-left"
                                                >
                                                    <button
                                                        onClick={() => {
                                                            setActiveDropdown(null);
                                                            handleOpenDetail(tx.id, 'view');
                                                        }}
                                                        className="w-full px-5 py-3 flex items-center gap-3 text-[14px] text-gray-700 hover:bg-[#F9FAFB] hover:text-[#073318] transition-colors whitespace-nowrap font-bold"
                                                    >
                                                        <Eye size={18} className="text-gray-400" />
                                                        View and Edit Product
                                                    </button>
                                                    <div className="h-[1px] bg-[#F3F4F6] mx-2 my-1" />
                                                    <button
                                                        onClick={async () => {
                                                            setActiveDropdown(null);
                                                            const newStatus = tx.status === 'COMPLETED' ? 'CANCELLED' : 'COMPLETED';
                                                            try {
                                                                await bomTransactionService.updateTransaction(tx.id, { status: newStatus });
                                                                toast.success(`Status updated to ${newStatus === 'COMPLETED' ? 'Completed' : 'Cancelled'}`);
                                                                fetchTransactions();
                                                            } catch (err) {
                                                                toast.error('Failed to update status');
                                                            }
                                                        }}
                                                        className="w-full px-5 py-3 flex items-center gap-3 text-[14px] text-gray-700 hover:bg-[#F9FAFB] hover:text-[#073318] transition-colors whitespace-nowrap font-bold"
                                                    >
                                                        <CheckCircle2
                                                            size={18}
                                                            className={
                                                                tx.status === 'COMPLETED'
                                                                    ? 'text-gray-400'
                                                                    : 'text-[#073318]'
                                                            }
                                                        />
                                                        {tx.status === 'COMPLETED' ? 'Inactive' : 'Active'}
                                                    </button>
                                                    <div className="h-[1px] bg-[#F3F4F6] mx-2 my-1" />
                                                    <button
                                                        onClick={() => {
                                                            setActiveDropdown(null);
                                                            handleDelete(tx.id, tx.transactionNumber);
                                                        }}
                                                        className="w-full px-5 py-3 flex items-center gap-3 text-[14px] text-red-600 hover:bg-red-50 transition-colors whitespace-nowrap font-bold"
                                                    >
                                                        <Trash2 size={18} className="text-red-500" />
                                                        Delete
                                                    </button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
};

export default BOMTransaction;

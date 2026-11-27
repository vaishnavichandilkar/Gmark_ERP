import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronDown, ChevronUp, Plus, Search } from "lucide-react";
import assetService from "../../../../services/assetService";
import CostCentreSelect from "../../../../components/common/CostCentreSelect";
import { getPortalBasePath } from "../../../../utils/user";
import toast from "react-hot-toast";

const ASSET_DRAFT_KEY = "asset_master_form_draft";
const ASSET_TYPES = ["Tangible", "Intangible"];

const clearTransientStorage = () => {
  sessionStorage.removeItem(ASSET_DRAFT_KEY);
  sessionStorage.removeItem("newly_created_cost_centre_id");
  sessionStorage.removeItem("newly_created_hsn_id");
  sessionStorage.removeItem("newly_created_hsn_code");
  sessionStorage.removeItem("newly_created_hsn_tax_rate");
};

const matchesVertical = (employee, vertical) => {
  if (!employee || !vertical) return false;
  const empDept = (employee.department || "").trim().toLowerCase();
  const targetName = (vertical.departmentName || "").trim().toLowerCase();
  const targetPrefix = (vertical.prefix || "").trim().toLowerCase();
  const targetId = String(vertical.id);
  return (
    empDept === targetName ||
    empDept === targetId ||
    (targetPrefix && empDept === targetPrefix)
  );
};

const DropdownSelect = ({
  label,
  options = [],
  value,
  onChange,
  placeholder,
  required = false,
  searchable = true,
  getOptionLabel,
  getOptionKey,
  renderOption = null,
  footerLabel = "",
  onFooterClick = null,
  emptyMessage = "No options found",
  error = "",
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
        setSearchTerm("");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredOptions =
    searchable && searchTerm
      ? options.filter((opt) => {
          const text = getOptionLabel ? getOptionLabel(opt) : String(opt);
          const desc =
            typeof opt === "object" && opt?.description
              ? String(opt.description)
              : "";
          return (
            text?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            desc?.toLowerCase().includes(searchTerm.toLowerCase())
          );
        })
      : options;

  const displayLabel = value
    ? getOptionLabel
      ? getOptionLabel(value)
      : String(value)
    : "";

  return (
    <div className="flex flex-col gap-1.5 relative w-full" ref={dropdownRef}>
      <label className="text-[13px] font-semibold text-[#374151]">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <div
        tabIndex={disabled ? -1 : 0}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setIsOpen(!isOpen);
          } else if (e.key === "Escape" && isOpen) {
            e.preventDefault();
            setIsOpen(false);
            setSearchTerm("");
          }
        }}
        className={`w-full h-[44px] flex items-center justify-between px-3.5 border rounded-[10px] bg-white transition-all outline-none ${
          disabled
            ? "cursor-not-allowed bg-gray-50 border-[#E5E7EB] text-gray-400"
            : error
            ? "border-red-500 ring-1 ring-red-500/20 cursor-pointer"
            : isOpen
            ? "border-[#073318] ring-2 ring-[#073318]/10 cursor-pointer"
            : "border-[#E5E7EB] hover:border-gray-300 cursor-pointer"
        }`}
      >
        <span
          className={`text-[14px] truncate ${
            displayLabel
              ? disabled
                ? "text-gray-500 font-medium"
                : "text-[#111827] font-medium"
              : "text-gray-400 font-normal"
          }`}
        >
          {displayLabel || placeholder}
        </span>
        {!disabled &&
          (isOpen ? (
            <ChevronUp size={16} className="text-gray-400 shrink-0 ml-2" />
          ) : (
            <ChevronDown size={16} className="text-gray-400 shrink-0 ml-2" />
          ))}
      </div>

      {isOpen && !disabled && (
        <div className="absolute top-[calc(100%+4px)] left-0 w-full bg-white border border-[#E5E7EB] rounded-[12px] shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
          {searchable && (
            <div className="p-2 border-b border-gray-100 bg-gray-50/50">
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  type="text"
                  autoFocus
                  placeholder="Type to filter..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full h-[32px] bg-white border border-[#E5E7EB] rounded-[6px] pl-8 pr-2 text-[12px] text-[#111827] outline-none focus:border-[#073318]"
                  onClick={(e) => e.stopPropagation()}
                />
              </div>
            </div>
          )}

          <div className="max-h-[220px] overflow-y-auto w-full py-1 custom-scrollbar">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((opt, idx) => {
                const optKey = getOptionKey ? getOptionKey(opt) : idx;
                const optLabel = getOptionLabel ? getOptionLabel(opt) : String(opt);
                const isSelected =
                  value &&
                  opt &&
                  (getOptionKey ? getOptionKey(value) === optKey : value === opt);

                return (
                  <div
                    key={optKey}
                    onClick={() => {
                      onChange(opt);
                      setIsOpen(false);
                      setSearchTerm("");
                    }}
                    className={`px-3.5 py-2.5 text-[13px] cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-[#073318]/5 text-[#073318] font-bold"
                        : "text-[#374151] hover:bg-gray-50 font-medium"
                    }`}
                  >
                    {renderOption ? renderOption(opt, isSelected) : optLabel}
                  </div>
                );
              })
            ) : (
              <div className="px-4 py-3 text-[13px] text-gray-400 text-center font-medium">
                {emptyMessage}
              </div>
            )}
          </div>

          {footerLabel && onFooterClick && (
            <div className="p-2.5 bg-gray-50 border-t border-[#F3F4F6] sticky bottom-0 z-10 w-full">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsOpen(false);
                  setSearchTerm("");
                  onFooterClick();
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#073318] text-white rounded-[10px] text-[13px] font-bold hover:bg-[#052611] transition-all shadow-sm cursor-pointer active:scale-[0.99]"
              >
                <Plus size={16} strokeWidth={2.5} />
                <span>{footerLabel.replace(/^\+\s*/, "")}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {error && <p className="text-[12px] text-red-500 mt-0.5">{error}</p>}
    </div>
  );
};

const AddAsset = ({ initialData = null, isEdit = false, onBack, onSuccess }) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);

  // Form Fields
  const [assetType, setAssetType] = useState(
    isEdit ? initialData?.assetType || "Tangible" : initialData?.assetType || ""
  );
  const [assetName, setAssetName] = useState(initialData?.assetName || "");
  const [costCentreId, setCostCentreId] = useState(
    initialData?.costCentreId
      ? String(initialData.costCentreId)
      : initialData?.costCentre?.id
      ? String(initialData.costCentre.id)
      : ""
  );
  const [selectedDepartment, setSelectedDepartment] = useState(
    initialData?.department || null
  );
  const [selectedOwner, setSelectedOwner] = useState(initialData?.owner || null);
  const [make, setMake] = useState(initialData?.make || "");
  const [model, setModel] = useState(initialData?.model || "");
  const [selectedUom, setSelectedUom] = useState(initialData?.uom || null);
  const [selectedHsn, setSelectedHsn] = useState(
    initialData?.hsnMaster
      ? { ...initialData.hsnMaster, code: initialData.hsnCode }
      : initialData?.hsnCode
      ? { code: initialData.hsnCode, taxRate: initialData.taxRate }
      : null
  );
  const [taxRate, setTaxRate] = useState(
    initialData?.taxRate !== undefined && initialData?.taxRate !== null
      ? initialData.taxRate
      : ""
  );
  const [description, setDescription] = useState(initialData?.description || "");

  // Options
  const [costCentreOptions, setCostCentreOptions] = useState([]);
  const [employeeOptions, setEmployeeOptions] = useState([]);
  const [departmentOptions, setDepartmentOptions] = useState([]);
  const [uomOptions, setUomOptions] = useState([]);
  const [hsnOptions, setHsnOptions] = useState([]);

  // Errors
  const [errors, setErrors] = useState({});

  const isIntangible = assetType === "Intangible";

  const filteredHsnOptions = useMemo(() => {
    const targetType = isIntangible ? "SAC" : "HSN";
    return hsnOptions.filter(
      (h) => String(h.type || "HSN").toUpperCase() === targetType
    );
  }, [hsnOptions, isIntangible]);

  const filteredOwners = useMemo(() => {
    if (!selectedDepartment) return [];
    return employeeOptions.filter((emp) => matchesVertical(emp, selectedDepartment));
  }, [employeeOptions, selectedDepartment]);

  const saveDraft = useCallback(() => {
    const draftPayload = {
      mode: isEdit ? "edit" : "add",
      assetId: initialData?.id || null,
      assetType,
      assetName,
      costCentreId,
      departmentId: selectedDepartment?.id || null,
      ownerId: selectedOwner?.id || null,
      make,
      model,
      uomId: selectedUom?.id || null,
      hsnMasterId: selectedHsn?.id || "",
      hsnCode: selectedHsn?.code || "",
      taxRate,
      description,
    };
    sessionStorage.setItem(ASSET_DRAFT_KEY, JSON.stringify(draftPayload));
  }, [
    isEdit,
    initialData?.id,
    assetType,
    assetName,
    costCentreId,
    selectedDepartment,
    selectedOwner,
    make,
    model,
    selectedUom,
    selectedHsn,
    taxRate,
    description,
  ]);

  const initialDataRef = useRef(initialData);
  initialDataRef.current = initialData;

  useEffect(() => {
    let isCancelled = false;
    const seedInitial = initialDataRef.current;

    const fetchDropdowns = async () => {
      setInitialLoading(true);
      try {
        const [empRes, deptRes, ccRes, uomRes, hsnRes] = await Promise.all([
          assetService.getEmployeesDropdown(),
          assetService.getDepartmentsDropdown(),
          assetService.getCostCentresDropdown(),
          assetService.getUomsDropdown(),
          assetService.getHsnDropdown(),
        ]);

        if (isCancelled) return;

        const emps = Array.isArray(empRes) ? empRes : [];
        let depts = Array.isArray(deptRes) ? deptRes : [];
        let ccs = Array.isArray(ccRes) ? ccRes : [];
        let uoms = Array.isArray(uomRes) ? uomRes : [];
        const hsns = Array.isArray(hsnRes) ? hsnRes : [];

        // Keep initial relations selectable in Edit mode if previously inactivated
        if (seedInitial?.department && !depts.some((d) => d.id === seedInitial.department.id)) {
          depts = [...depts, seedInitial.department];
        }
        if (seedInitial?.costCentre && !ccs.some((c) => c.id === seedInitial.costCentre.id)) {
          ccs = [...ccs, seedInitial.costCentre];
        }
        if (seedInitial?.uom && !uoms.some((u) => u.id === seedInitial.uom.id)) {
          uoms = [...uoms, seedInitial.uom];
        }

        setEmployeeOptions(emps);
        setDepartmentOptions(depts);
        setCostCentreOptions(ccs);
        setUomOptions(uoms);
        setHsnOptions(hsns);

        const urlParams = new URLSearchParams(window.location.search);
        const restoreParam = urlParams.get("restore") === "true";
        const newCostCentreId =
          urlParams.get("newCostCentreId") ||
          (restoreParam ? sessionStorage.getItem("newly_created_cost_centre_id") : null);
        const newHsnId =
          urlParams.get("newHsnId") ||
          (restoreParam ? sessionStorage.getItem("newly_created_hsn_id") : null);
        const newHsnCode =
          urlParams.get("newHsnCode") ||
          (restoreParam ? sessionStorage.getItem("newly_created_hsn_code") : null);
        const newHsnType = urlParams.get("newHsnType");
        const newHsnTaxRate =
          urlParams.get("newHsnTaxRate") ||
          (restoreParam ? sessionStorage.getItem("newly_created_hsn_tax_rate") : null);

        const shouldRestore =
          restoreParam || !!newCostCentreId || !!newHsnId || !!newHsnCode;

        let restoredFromDraft = false;

        if (shouldRestore) {
          const draftStr = sessionStorage.getItem(ASSET_DRAFT_KEY);
          if (draftStr) {
            try {
              const draft = JSON.parse(draftStr);
              const draftMatchesMode = draft.mode === (isEdit ? "edit" : "add");
              const draftMatchesId =
                !isEdit || String(draft.assetId) === String(seedInitial?.id);

              if (draftMatchesMode && draftMatchesId) {
                restoredFromDraft = true;
                let restoredType = draft.assetType ?? "";

                // If HSN Master returned a newly created SAC record while Asset Type was unset
                if (!restoredType && String(newHsnType || "").toUpperCase() === "SAC") {
                  restoredType = "Intangible";
                }

                setAssetType(restoredType);
                setAssetName(draft.assetName || "");
                setMake(draft.make || "");
                setModel(draft.model || "");
                setDescription(draft.description || "");

                const foundDept = draft.departmentId
                  ? depts.find((d) => String(d.id) === String(draft.departmentId)) || null
                  : null;
                setSelectedDepartment(foundDept);

                const foundOwner =
                  draft.ownerId && foundDept
                    ? emps.find(
                        (e) =>
                          String(e.id) === String(draft.ownerId) &&
                          matchesVertical(e, foundDept)
                      ) || null
                    : null;
                setSelectedOwner(foundOwner);

                const foundUom = draft.uomId
                  ? uoms.find((u) => String(u.id) === String(draft.uomId)) || null
                  : null;
                setSelectedUom(foundUom);

                if (newCostCentreId) {
                  setCostCentreId(String(newCostCentreId));
                } else {
                  setCostCentreId(draft.costCentreId ? String(draft.costCentreId) : "");
                }

                if (newHsnId || newHsnCode) {
                  const matchedHsn =
                    hsns.find(
                      (h) =>
                        (newHsnId && String(h.id) === String(newHsnId)) ||
                        (newHsnCode && h.code === newHsnCode)
                    ) ||
                    (newHsnCode
                      ? {
                          id: newHsnId || undefined,
                          code: newHsnCode,
                          type: newHsnType || (restoredType === "Intangible" ? "SAC" : "HSN"),
                          taxRate:
                            newHsnTaxRate !== null && newHsnTaxRate !== ""
                              ? Number(newHsnTaxRate)
                              : 0,
                        }
                      : null);

                  if (matchedHsn) {
                    const expected =
                      restoredType === "Intangible" ? "SAC" : "HSN";
                    if (!matchedHsn.type || matchedHsn.type.toUpperCase() === expected) {
                      setSelectedHsn(matchedHsn);
                      setTaxRate(
                        matchedHsn.taxRate !== undefined && matchedHsn.taxRate !== null
                          ? matchedHsn.taxRate
                          : ""
                      );
                    } else {
                      setSelectedHsn(null);
                      setTaxRate("");
                    }
                  }
                } else if (draft.hsnMasterId || draft.hsnCode) {
                  const matchedDraftHsn = hsns.find(
                    (h) =>
                      (draft.hsnMasterId && String(h.id) === String(draft.hsnMasterId)) ||
                      (draft.hsnCode && h.code === draft.hsnCode)
                  );
                  if (matchedDraftHsn) {
                    setSelectedHsn(matchedDraftHsn);
                    setTaxRate(matchedDraftHsn.taxRate);
                  } else if (draft.hsnCode) {
                    setSelectedHsn({
                      id: draft.hsnMasterId || undefined,
                      code: draft.hsnCode,
                      taxRate: draft.taxRate,
                    });
                    setTaxRate(draft.taxRate ?? "");
                  }
                } else {
                  setSelectedHsn(null);
                  setTaxRate(draft.taxRate ?? "");
                }
              }
            } catch (parseErr) {
              console.error("Failed to parse Asset Master draft:", parseErr);
            }
          } else {
            // Even without draft object, apply newly created IDs if present
            if (newCostCentreId) {
              setCostCentreId(String(newCostCentreId));
            }
            if (newHsnId || newHsnCode) {
              const matchedHsn = hsns.find(
                (h) =>
                  (newHsnId && String(h.id) === String(newHsnId)) ||
                  (newHsnCode && h.code === newHsnCode)
              );
              if (matchedHsn) {
                setSelectedHsn(matchedHsn);
                setTaxRate(matchedHsn.taxRate);
              }
            }
          }

          clearTransientStorage();
          const remainingParams = new URLSearchParams(window.location.search);
          [
            "restore",
            "newCostCentreId",
            "newHsnId",
            "newHsnCode",
            "newHsnType",
            "newHsnTaxRate",
          ].forEach((k) => remainingParams.delete(k));
          const qs = remainingParams.toString();
          window.history.replaceState(
            null,
            "",
            window.location.pathname + (qs ? `?${qs}` : "")
          );
        } else {
          clearTransientStorage();
        }

        // Standard Edit initialization when not restoring from a redirect draft
        if (!restoredFromDraft && seedInitial) {
          setAssetType(seedInitial.assetType || "Tangible");
          setAssetName(seedInitial.assetName || "");
          setCostCentreId(
            seedInitial.costCentreId
              ? String(seedInitial.costCentreId)
              : seedInitial.costCentre?.id
              ? String(seedInitial.costCentre.id)
              : ""
          );
          if (seedInitial.ownerId) {
            const foundOwner = emps.find((e) => e.id === seedInitial.ownerId);
            setSelectedOwner(foundOwner || seedInitial.owner || null);
          }
          if (seedInitial.departmentId) {
            const foundDept = depts.find((d) => d.id === seedInitial.departmentId);
            setSelectedDepartment(foundDept || seedInitial.department || null);
          }
          if (seedInitial.uomId) {
            const foundUom = uoms.find((u) => u.id === seedInitial.uomId);
            setSelectedUom(foundUom || seedInitial.uom || null);
          }
          if (seedInitial.hsnCode || seedInitial.hsnMasterId) {
            const foundHsn = hsns.find(
              (h) =>
                (seedInitial.hsnMasterId && h.id === seedInitial.hsnMasterId) ||
                h.code === seedInitial.hsnCode
            );
            if (foundHsn) {
              setSelectedHsn(foundHsn);
              setTaxRate(foundHsn.taxRate);
            }
          }
        }
      } catch (err) {
        console.error("Error loading dropdown data:", err);
        toast.error("Failed to load options for dropdowns");
      } finally {
        if (!isCancelled) setInitialLoading(false);
      }
    };

    fetchDropdowns();
    return () => {
      isCancelled = true;
    };
  }, [initialData?.id, isEdit]);

  const handleAssetTypeChange = (val) => {
    const prevType = assetType;
    setAssetType(val);
    setErrors((prev) => ({ ...prev, assetType: "", hsn: "" }));

    const targetCodeType = val === "Intangible" ? "SAC" : "HSN";
    const switchedBetweenModes =
      (prevType === "Tangible" && val === "Intangible") ||
      (prevType === "Intangible" && val === "Tangible") ||
      (!prevType && val === "Intangible");
    const mismatchCurrent =
      selectedHsn?.type && selectedHsn.type.toUpperCase() !== targetCodeType;

    if (switchedBetweenModes || mismatchCurrent) {
      setSelectedHsn(null);
      setTaxRate("");
    }
  };

  const handleCostCentreChange = useCallback((idVal) => {
    setCostCentreId(idVal ? String(idVal) : "");
    setErrors((prev) => (prev.costCentre ? { ...prev, costCentre: "" } : prev));
  }, []);

  const handleVerticalChange = (deptObj) => {
    setSelectedDepartment(deptObj);
    setErrors((prev) => ({ ...prev, department: "" }));
    if (selectedOwner && deptObj && matchesVertical(selectedOwner, deptObj)) {
      return;
    }
    setSelectedOwner(null);
  };

  // Handle HSN/SAC Selection and auto-fetching Tax %
  const handleHsnSelect = async (hsnItem) => {
    setSelectedHsn(hsnItem);
    setErrors((prev) => ({ ...prev, hsn: "" }));

    if (hsnItem?.taxRate !== undefined && hsnItem?.taxRate !== null) {
      setTaxRate(hsnItem.taxRate);
    } else if (hsnItem?.code) {
      try {
        const res = await assetService.getTaxByHsn(hsnItem.code);
        setTaxRate(res?.taxRate !== undefined ? res.taxRate : 0);
      } catch (e) {
        console.error("Failed to fetch tax by HSN/SAC", e);
        setTaxRate(0);
      }
    }
  };

  const handleNavigateToAddHsn = () => {
    saveDraft();
    const currentPath = window.location.pathname;
    const searchParams = new URLSearchParams(window.location.search);
    searchParams.set("restore", "true");
    const returnUrl = `${currentPath}?${searchParams.toString()}`;
    const codeType = isIntangible ? "SAC" : "HSN";
    navigate(
      `${getPortalBasePath(currentPath)}/masters/hsn-master/add?type=${codeType}&returnTo=${encodeURIComponent(returnUrl)}`
    );
  };

  const validate = () => {
    const errs = {};
    if (!assetType) errs.assetType = "Asset Type is required";
    if (!assetName.trim()) errs.assetName = "Asset Name is required";
    if (!costCentreId) errs.costCentre = "Cost Centre is required";
    if (!selectedDepartment?.id) errs.department = "Vertical is required";
    if (!selectedOwner?.id) errs.owner = "Owner is required";
    if (!selectedUom?.id) errs.uom = "UOM is required";
    if (!selectedHsn?.code) {
      errs.hsn = isIntangible ? "SAC Code is required" : "HSN Code is required";
    }
    if (!make.trim()) {
      errs.make = "Make is required";
    } else if (!/^[a-zA-Z\s]+$/.test(make.trim())) {
      errs.make = "Make must only contain text format (letters only)";
    }
    if (!model.trim()) errs.model = "Model is required";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) {
      toast.error("Please fill all required fields");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        assetType,
        assetName: assetName.trim(),
        costCentreId: Number(costCentreId),
        ownerId: Number(selectedOwner.id),
        departmentId: Number(selectedDepartment.id),
        make: make.trim(),
        model: model.trim(),
        uomId: Number(selectedUom.id),
        hsnCode: selectedHsn.code,
        hsnMasterId: selectedHsn.id || undefined,
        taxRate: taxRate !== "" ? Number(taxRate) : 0,
        description: description.trim() || undefined,
      };

      if (isEdit && initialData?.id) {
        await assetService.updateAsset(initialData.id, payload);
        toast.success("Asset updated successfully");
      } else {
        await assetService.createAsset(payload);
        toast.success("Asset created successfully");
      }

      clearTransientStorage();
      if (onSuccess) onSuccess();
      else if (onBack) onBack();
    } catch (err) {
      console.error("Save asset error:", err);
      toast.error(err.response?.data?.message || "Failed to save asset");
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    clearTransientStorage();
    if (onBack) onBack();
  };

  return (
    <div className="flex flex-col w-full animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-[20px] md:text-[24px] font-bold text-[#111827] tracking-tight">
          {isEdit ? "Edit Asset" : "Add New Asset"}
        </h2>
        <button
          type="button"
          onClick={handleCancel}
          className="flex items-center gap-2 px-4 h-[40px] border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#374151] hover:bg-gray-50 transition-colors bg-white shadow-sm"
        >
          <ArrowLeft size={16} />
          Back
        </button>
      </div>

      {/* Main Card */}
      <div className="bg-white border border-[#E5E7EB] rounded-[20px] shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-6 md:p-8">
        {initialLoading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3">
            <div className="w-10 h-10 border-4 border-[#073318]/10 border-t-[#073318] rounded-full animate-spin"></div>
            <span className="text-gray-400 font-medium text-[14px]">Loading options...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
              {/* 1. Asset Type * (Very First Top-Left Field) */}
              <DropdownSelect
                label="Asset Type"
                required
                searchable={false}
                options={ASSET_TYPES}
                value={assetType}
                onChange={handleAssetTypeChange}
                placeholder="Select Asset Type"
                error={errors.assetType}
              />

              {/* 2. Asset Name * */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] font-semibold text-[#374151]">
                  Asset Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Enter Asset name"
                  value={assetName}
                  onChange={(e) => {
                    setAssetName(e.target.value);
                    if (errors.assetName) setErrors((prev) => ({ ...prev, assetName: "" }));
                  }}
                  className={`w-full h-[44px] px-3.5 border rounded-[10px] text-[14px] text-[#111827] placeholder:text-gray-400 outline-none transition-all ${
                    errors.assetName
                      ? "border-red-500 ring-1 ring-red-500/20"
                      : "border-[#E5E7EB] focus:border-[#073318] focus:ring-2 focus:ring-[#073318]/10 hover:border-gray-300"
                  }`}
                />
                {errors.assetName && (
                  <p className="text-[12px] text-red-500 mt-0.5">{errors.assetName}</p>
                )}
              </div>

              {/* 3. Cost Centre * */}
              <CostCentreSelect
                value={costCentreId}
                onChange={handleCostCentreChange}
                costCentres={costCentreOptions}
                label="Cost Centre"
                required={true}
                placeholder="Select Cost Centre"
                onSaveDraft={saveDraft}
                error={errors.costCentre}
                containerClassName="flex flex-col gap-1.5 relative w-full"
                labelClassName="text-[13px] font-semibold text-[#374151]"
                inputClassName="h-[44px] px-3.5 pr-12 rounded-[10px] hover:border-gray-300"
              />

              {/* 4. Vertical * */}
              <DropdownSelect
                label="Vertical"
                required
                options={departmentOptions}
                value={selectedDepartment}
                onChange={handleVerticalChange}
                getOptionLabel={(opt) =>
                  opt?.departmentName ? opt.departmentName : typeof opt === "string" ? opt : ""
                }
                getOptionKey={(opt) => opt?.id}
                placeholder="Select Vertical"
                error={errors.department}
              />

              {/* 5. Owner * (Auto-filtered by selected Vertical) */}
              <DropdownSelect
                label="Owner"
                required
                disabled={!selectedDepartment}
                options={filteredOwners}
                value={selectedOwner}
                onChange={(opt) => {
                  setSelectedOwner(opt);
                  setErrors((prev) => ({ ...prev, owner: "" }));
                }}
                getOptionLabel={(opt) =>
                  opt
                    ? opt.employeeCode
                      ? `${opt.name} (${opt.employeeCode})`
                      : opt.name
                    : ""
                }
                getOptionKey={(opt) => opt?.id}
                placeholder={
                  !selectedDepartment
                    ? "Select Vertical first"
                    : filteredOwners.length === 0
                    ? "No owners found for selected Vertical"
                    : "Select Owner"
                }
                emptyMessage="No employees found in selected Vertical"
                error={errors.owner}
              />

              {/* 6. Make * */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] font-semibold text-[#374151]">
                  Make <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Enter Make / Brand"
                  value={make}
                  onChange={(e) => {
                    const textOnly = e.target.value.replace(/[^a-zA-Z\s]/g, "");
                    setMake(textOnly);
                    if (errors.make) setErrors((prev) => ({ ...prev, make: "" }));
                  }}
                  onKeyDown={(e) => {
                    if (/^[0-9]$/.test(e.key)) {
                      e.preventDefault();
                    }
                  }}
                  className={`w-full h-[44px] px-3.5 border rounded-[10px] text-[14px] text-[#111827] placeholder:text-gray-400 outline-none transition-all ${
                    errors.make
                      ? "border-red-500 ring-1 ring-red-500/20"
                      : "border-[#E5E7EB] focus:border-[#073318] focus:ring-2 focus:ring-[#073318]/10 hover:border-gray-300"
                  }`}
                />
                {errors.make && (
                  <p className="text-[12px] text-red-500 mt-0.5">{errors.make}</p>
                )}
              </div>

              {/* 7. Model * */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] font-semibold text-[#374151]">
                  Model <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Enter Model"
                  value={model}
                  onChange={(e) => {
                    setModel(e.target.value);
                    if (errors.model) setErrors((prev) => ({ ...prev, model: "" }));
                  }}
                  className={`w-full h-[44px] px-3.5 border rounded-[10px] text-[14px] text-[#111827] placeholder:text-gray-400 outline-none transition-all ${
                    errors.model
                      ? "border-red-500 ring-1 ring-red-500/20"
                      : "border-[#E5E7EB] focus:border-[#073318] focus:ring-2 focus:ring-[#073318]/10 hover:border-gray-300"
                  }`}
                />
                {errors.model && (
                  <p className="text-[12px] text-red-500 mt-0.5">{errors.model}</p>
                )}
              </div>

              {/* 8. UOM * */}
              <DropdownSelect
                label="UOM"
                required
                options={uomOptions}
                value={selectedUom}
                onChange={(opt) => {
                  setSelectedUom(opt);
                  setErrors((prev) => ({ ...prev, uom: "" }));
                }}
                getOptionLabel={(opt) =>
                  opt ? `${opt.gst_uom} - ${opt.unit_name}` : ""
                }
                getOptionKey={(opt) => opt?.id}
                placeholder="Select UOM"
                error={errors.uom}
              />

              {/* 9. Dynamic HSN Code * / SAC Code * */}
              <DropdownSelect
                label={isIntangible ? "SAC Code" : "HSN Code"}
                required
                options={filteredHsnOptions}
                value={selectedHsn}
                onChange={handleHsnSelect}
                getOptionLabel={(opt) =>
                  opt?.code ? opt.code : typeof opt === "string" ? opt : ""
                }
                getOptionKey={(opt) => opt?.id || opt?.code}
                renderOption={(opt, isSelected) => (
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-[13px] ${
                          isSelected ? "text-[#073318] font-bold" : "text-[#111827] font-bold"
                        }`}
                      >
                        {opt.code}
                      </span>
                      {opt.taxRate !== undefined && opt.taxRate !== null && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-[#073318]">
                          Tax: {opt.taxRate}%
                        </span>
                      )}
                    </div>
                    {opt.description && (
                      <span className="text-[11px] text-gray-400 truncate">
                        {opt.description}
                      </span>
                    )}
                  </div>
                )}
                placeholder={isIntangible ? "Select SAC Code" : "Select HSN Code"}
                emptyMessage={
                  isIntangible ? "No SAC codes found" : "No HSN codes found"
                }
                footerLabel={isIntangible ? "Add New SAC Code" : "Add New HSN Code"}
                onFooterClick={handleNavigateToAddHsn}
                error={errors.hsn}
              />

              {/* 10. Tax % */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] font-semibold text-[#374151]">
                  Tax %
                </label>
                <input
                  type="text"
                  readOnly
                  disabled
                  placeholder="Tax will be auto fetched"
                  value={taxRate !== "" ? `${taxRate}%` : ""}
                  className="w-full h-[44px] px-3.5 border border-[#E5E7EB] rounded-[10px] text-[14px] text-[#4B5563] bg-gray-50 cursor-not-allowed outline-none placeholder:text-gray-400 font-medium"
                />
              </div>

              {/* 11. Description (Full Width) */}
              <div className="col-span-1 md:col-span-2 flex flex-col gap-1.5">
                <label className="text-[13px] font-semibold text-[#374151]">
                  Description
                </label>
                <textarea
                  rows={4}
                  placeholder="Enter asset description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3.5 border border-[#E5E7EB] rounded-[10px] text-[14px] text-[#111827] placeholder:text-gray-400 outline-none transition-all focus:border-[#073318] focus:ring-2 focus:ring-[#073318]/10 hover:border-gray-300 resize-none font-normal"
                ></textarea>
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#F3F4F6]">
              <button
                type="button"
                onClick={handleCancel}
                disabled={loading}
                className="px-6 h-[44px] border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#374151] hover:bg-gray-50 transition-colors bg-white shadow-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex items-center justify-center px-8 h-[44px] bg-[#073318] hover:bg-[#04200f] text-white rounded-[10px] text-[14px] font-bold shadow-md transition-all active:scale-[0.98] disabled:opacity-50"
              >
                {loading ? (
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
                    <span>Saving...</span>
                  </div>
                ) : (
                  <span>{isEdit ? "Update Asset" : "Save Asset"}</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default AddAsset;

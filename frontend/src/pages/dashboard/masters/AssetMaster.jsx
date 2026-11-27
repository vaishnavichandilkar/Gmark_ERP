import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import {
  Search,
  Download,
  Upload,
  Plus,
  Filter,
  MoreVertical,
  X,
  FileText,
  FileSpreadsheet,
  Eye,
  UserCheck,
  Edit3,
  ArrowLeft,
  ArrowRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronsUpDown,
  CheckCircle2,
  RefreshCw,
  Trash2
} from "lucide-react";
import toast from "react-hot-toast";
import assetService from "../../../services/assetService";
import ScrollableTable from "../../../components/common/ScrollableTable";
import CustomSelect from "../../../components/common/CustomSelect";
import ImportModal from "./components/ImportModal";
import AddAsset from "./components/AddAsset";
import ViewAsset from "./components/ViewAsset";
import FilterDropdown from "./components/FilterDropdown";
import { getPortalBasePath } from "../../../utils/user";

const defaultFilters = {
  assetType: "",
  costCentreId: "",
  departmentId: "",
  status: ""
};

const AssetMaster = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();

  // View state: 'list' | 'add' | 'edit' | 'view'
  const [currentView, setCurrentView] = useState({ type: "list", data: null });

  // Data & loading
  const [tableData, setTableData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [totalItems, setTotalItems] = useState(0);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [filterInputs, setFilterInputs] = useState(defaultFilters);
  const [appliedFilters, setAppliedFilters] = useState(defaultFilters);
  const [costCentreOptions, setCostCentreOptions] = useState([]);
  const [departmentOptions, setDepartmentOptions] = useState([]);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState(null);

  const isFilterApplied = Object.values(appliedFilters).some((v) => v !== "");

  // Update User Modal state
  const [showUpdateUserModal, setShowUpdateUserModal] = useState(false);
  const [assetForUserUpdate, setAssetForUserUpdate] = useState(null);
  const [employeeList, setEmployeeList] = useState([]);
  const [selectedNewOwnerId, setSelectedNewOwnerId] = useState("");
  const [updateUserLoading, setUpdateUserLoading] = useState(false);

  // Column search filters
  const [columnFilters, setColumnFilters] = useState({
    assetType: "",
    assetName: "",
    costCentre: "",
    owner: "",
    department: "",
    make: "",
    model: "",
    uom: "",
    hsnCode: "",
    taxRate: "",
    status: ""
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);

  const exportRef = useRef(null);
  const dropdownRef = useRef(null);

  // Sync view mode with URL
  useEffect(() => {
    if (location.pathname.endsWith("/add")) {
      setCurrentView((prev) => (prev.type === "add" ? prev : { type: "add", data: null }));
    } else if (location.pathname.includes("/view/")) {
      const asset = tableData.find((a) => String(a.id) === String(id));
      if (asset) {
        setCurrentView((prev) =>
          prev.type === "view" && String(prev.data?.id) === String(asset.id)
            ? prev
            : { type: "view", data: asset }
        );
      } else if (id) {
        assetService
          .getAssetById(id)
          .then((res) => {
            if (res) setCurrentView({ type: "view", data: res });
          })
          .catch((err) => {
            console.error("Failed to load asset by id", err);
          });
      }
    } else if (location.pathname.includes("/edit/")) {
      const asset = tableData.find((a) => String(a.id) === String(id));
      if (asset) {
        setCurrentView((prev) =>
          prev.type === "edit" && String(prev.data?.id) === String(asset.id)
            ? prev
            : { type: "edit", data: asset }
        );
      } else if (id) {
        assetService
          .getAssetById(id)
          .then((res) => {
            if (res) setCurrentView({ type: "edit", data: res });
          })
          .catch((err) => {
            console.error("Failed to load asset by id", err);
          });
      }
    } else {
      setCurrentView((prev) => (prev.type === "list" ? prev : { type: "list", data: null }));
    }
  }, [location.pathname, tableData, id]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (exportRef.current && !exportRef.current.contains(event.target)) {
        setIsExportOpen(false);
      }
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setActiveDropdown(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Fetch Assets
  const fetchAssets = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page: currentPage,
        limit: itemsPerPage,
        search: searchQuery || undefined,
        assetType: appliedFilters.assetType || undefined,
        costCentreId: appliedFilters.costCentreId || undefined,
        departmentId: appliedFilters.departmentId || undefined,
        status: appliedFilters.status || undefined,
      };
      const response = await assetService.getAssets(params);
      setTableData(response.assets || []);
      setTotalItems(response.total || 0);
    } catch (error) {
      console.error("Error fetching assets:", error);
      toast.error("Failed to load asset records");
    } finally {
      setLoading(false);
    }
  }, [currentPage, itemsPerPage, searchQuery, appliedFilters]);

  useEffect(() => {
    fetchAssets();
  }, [fetchAssets]);

  useEffect(() => {
    Promise.all([
      assetService.getCostCentresDropdown(),
      assetService.getDepartmentsDropdown(),
    ])
      .then(([ccRes, deptRes]) => {
        setCostCentreOptions(Array.isArray(ccRes) ? ccRes : []);
        setDepartmentOptions(Array.isArray(deptRes) ? deptRes : []);
      })
      .catch((err) => console.error("Failed to fetch filter options:", err));
  }, []);

  // Client-side filtering across relation fields (Asset Type, Cost Centre, Owner, Vertical, UOM, Tax)
  const filteredTableData = useMemo(() => {
    let data = tableData || [];

    Object.keys(columnFilters).forEach((key) => {
      const val = columnFilters[key].toLowerCase().trim();
      if (val) {
        data = data.filter((row) => {
          let fieldVal = "";
          if (key === "assetType") fieldVal = row.assetType || "Tangible";
          else if (key === "assetName") fieldVal = row.assetName || "";
          else if (key === "costCentre") {
            fieldVal = row.costCentre
              ? `${row.costCentre.prefix || ""} ${row.costCentre.costCentreName || ""}`.trim()
              : "";
          } else if (key === "owner") {
            fieldVal = row.owner
              ? `${row.owner.name || ""} ${row.owner.employeeCode || ""}`.trim()
              : "";
          } else if (key === "department") fieldVal = row.department?.departmentName || "";
          else if (key === "make") fieldVal = row.make || "";
          else if (key === "model") fieldVal = row.model || "";
          else if (key === "uom") fieldVal = row.uom?.gst_uom || row.uom?.unit_name || "";
          else if (key === "hsnCode") fieldVal = row.hsnCode || "";
          else if (key === "taxRate") fieldVal = row.taxRate !== null && row.taxRate !== undefined ? `${row.taxRate}` : "";
          else if (key === "status") {
            const st = (row.status || "").toLowerCase();
            return st.includes(val);
          }
          return fieldVal.toLowerCase().includes(val);
        });
      }
    });

    return data;
  }, [tableData, columnFilters]);

  // Actions
  const handleToggleStatus = async (assetId, currentStatus) => {
    setLoading(true);
    try {
      const newStatus = currentStatus === "ACTIVE" ? "INACTIVE" : "ACTIVE";
      await assetService.toggleStatus(assetId, newStatus);
      toast.success(`Asset marked as ${newStatus.toLowerCase()}`);
      fetchAssets();
    } catch (err) {
      console.error("Error toggling status:", err);
      toast.error(err.response?.data?.message || "Failed to update status");
    } finally {
      setLoading(false);
      setActiveDropdown(null);
    }
  };

  const handleDelete = async (assetId, assetName) => {
    const confirmDelete = window.confirm(`Are you sure you want to delete "${assetName}"?`);
    if (!confirmDelete) return;

    setLoading(true);
    try {
      await assetService.deleteAsset(assetId);
      toast.success("Asset deleted successfully");
      fetchAssets();
    } catch (err) {
      console.error("Error deleting asset:", err);
      toast.error(err.response?.data?.message || "Failed to delete asset");
    } finally {
      setLoading(false);
      setActiveDropdown(null);
    }
  };

  const handleRefresh = () => {
    fetchAssets();
    toast.success("Data refreshed successfully");
  };

  const handleOpenUpdateUser = async (asset) => {
    setAssetForUserUpdate(asset);
    setSelectedNewOwnerId(asset.ownerId || asset.owner?.id || "");
    setShowUpdateUserModal(true);
    if (employeeList.length === 0) {
      try {
        const res = await assetService.getEmployeesDropdown();
        setEmployeeList(Array.isArray(res) ? res : []);
      } catch (e) {
        console.error("Failed to load employees for modal:", e);
      }
    }
  };

  const handleSaveNewOwner = async () => {
    if (!assetForUserUpdate) return;
    setUpdateUserLoading(true);
    try {
      await assetService.updateAsset(assetForUserUpdate.id, {
        ownerId: selectedNewOwnerId ? Number(selectedNewOwnerId) : undefined,
      });
      toast.success("User updated successfully");
      setShowUpdateUserModal(false);
      setAssetForUserUpdate(null);
      fetchAssets();
    } catch (err) {
      console.error("Failed to update user:", err);
      toast.error(err.response?.data?.message || "Failed to update user");
    } finally {
      setUpdateUserLoading(false);
    }
  };

  // Filter drawer handlers
  const handleApplyFilter = () => {
    setAppliedFilters(filterInputs);
    setIsFilterOpen(false);
    setCurrentPage(1);
  };

  const handleClearFilter = () => {
    setFilterInputs(defaultFilters);
    setAppliedFilters(defaultFilters);
    setCurrentPage(1);
  };

  // Export handlers
  const handleExportPDF = async () => {
    setIsExportOpen(false);
    if (totalItems === 0) {
      toast.error("No data available to export");
      return;
    }
    try {
      const response = await assetService.exportAssets({
        format: "pdf",
        search: searchQuery || undefined,
        status: appliedFilters.status || undefined,
        assetType: appliedFilters.assetType || undefined,
        costCentreId: appliedFilters.costCentreId || undefined,
        departmentId: appliedFilters.departmentId || undefined,
      });
      const url = window.URL.createObjectURL(new Blob([response.data], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `asset_master_export_${Date.now()}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      toast.success("PDF Exported Successfully");
    } catch (e) {
      console.error("Export PDF failed:", e);
      toast.error("Failed to export PDF");
    }
  };

  const handleExportExcel = async () => {
    setIsExportOpen(false);
    if (totalItems === 0) {
      toast.error("No data available to export");
      return;
    }
    try {
      const response = await assetService.exportAssets({
        format: "xlsx",
        search: searchQuery || undefined,
        status: appliedFilters.status || undefined,
        assetType: appliedFilters.assetType || undefined,
        costCentreId: appliedFilters.costCentreId || undefined,
        departmentId: appliedFilters.departmentId || undefined,
      });
      const url = window.URL.createObjectURL(
        new Blob([response.data], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        })
      );
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `asset_master_export_${Date.now()}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      toast.success("Excel Exported Successfully");
    } catch (e) {
      console.error("Export Excel failed:", e);
      toast.error("Failed to export Excel");
    }
  };

  const handleImportExcel = async (file) => {
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await assetService.importAssets(formData);
      fetchAssets();
      return res;
    } catch (err) {
      console.error("Import error:", err);
      throw err;
    }
  };

  // Pagination calculation
  const totalPages = Math.ceil(totalItems / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, totalItems);

  const handlePageChange = (page) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  };

  const getVisiblePages = () => {
    const maxVisible = 4;
    let startPage = Math.max(1, currentPage - 1);
    let endPage = startPage + maxVisible - 1;

    if (endPage > totalPages) {
      endPage = totalPages;
      startPage = Math.max(1, endPage - maxVisible + 1);
    }

    const pages = [];
    for (let i = startPage; i <= endPage; i++) {
      if (i >= 1 && i <= totalPages) {
        pages.push(i);
      }
    }
    return pages;
  };

  // Render View Mode
  if (currentView.type === "view") {
    const basePath = getPortalBasePath(location.pathname);
    return (
      <ViewAsset
        initialData={currentView.data}
        onBack={() => {
          navigate(`${basePath}/masters/asset-master`);
          setCurrentView({ type: "list", data: null });
        }}
        onEdit={(asset) => {
          navigate(`${basePath}/masters/asset-master/edit/${asset.id}`);
          setCurrentView({ type: "edit", data: asset });
        }}
      />
    );
  }

  // Render Add / Edit View
  if (currentView.type === "add" || currentView.type === "edit") {
    const basePath = getPortalBasePath(location.pathname);
    return (
      <AddAsset
        initialData={currentView.data}
        isEdit={currentView.type === "edit"}
        onBack={() => {
          navigate(`${basePath}/masters/asset-master`);
          setCurrentView({ type: "list", data: null });
        }}
        onSuccess={() => {
          navigate(`${basePath}/masters/asset-master`);
          setCurrentView({ type: "list", data: null });
          fetchAssets();
        }}
      />
    );
  }

  // Render List View
  return (
    <div className="flex flex-col relative w-full h-full animate-in fade-in duration-200">
      {/* Top Header */}
      <div className="flex flex-row items-center justify-between gap-4 mb-6">
        <h2 className="text-[20px] md:text-[24px] font-bold text-[#111827] tracking-tight">
          Asset Master
        </h2>

        <button
          onClick={() => {
            navigate("add");
            setCurrentView({ type: "add", data: null });
          }}
          className="flex flex-row items-center justify-center gap-2 bg-[#073318] hover:bg-[#04200f] text-white px-6 h-[44px] rounded-[10px] text-[15px] font-bold transition-all shadow-sm active:scale-[0.98] shrink-0 whitespace-nowrap"
        >
          <Plus size={18} />
          <span>Add Asset</span>
        </button>
      </div>

      {/* Main Container */}
      <div
        className={`master-table-container bg-white shadow-[0_4px_20px_rgba(0,0,0,0.03)] border border-[#E5E7EB] mb-8 rounded-[20px] overflow-hidden ${
          activeDropdown ? "!overflow-visible" : ""
        }`}
      >
        {/* Desktop Action Bar */}
        <div className="hidden md:flex items-center justify-between p-6 border-b border-[#F3F4F6] bg-white gap-4 rounded-t-[20px]">
          {/* Left Toolbar */}
          <div className="flex items-center gap-3 flex-1">
            <div className="relative flex-1 max-w-[320px]">
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 font-bold"
                size={18}
              />
              <input
                type="text"
                placeholder="Search by anything"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full h-[42px] bg-white border border-[#E5E7EB] rounded-[10px] pl-10 pr-10 text-[14px] text-[#111827] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm"
              />
              {searchQuery && (
                <button
                  onClick={() => {
                    setSearchQuery("");
                    setCurrentPage(1);
                  }}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <button
              onClick={() => (isFilterApplied ? handleClearFilter() : setIsFilterOpen(true))}
              className={`flex items-center gap-2 px-4 h-[42px] border rounded-[10px] text-[14px] font-bold transition-all shadow-sm ${
                isFilterApplied
                  ? "bg-red-50 border-red-200 text-red-600 hover:bg-red-100"
                  : isFilterOpen
                  ? "bg-emerald-50 border-emerald-200 text-[#073318]"
                  : "bg-white border-[#E5E7EB] text-[#4B5563] hover:bg-gray-50"
              }`}
            >
              <Filter
                size={18}
                className={
                  isFilterApplied
                    ? "text-red-500"
                    : isFilterOpen
                    ? "text-[#073318]"
                    : "text-gray-400"
                }
              />
              {isFilterApplied ? "Clear" : "Filter"}
            </button>

            <button
              className="flex-shrink-0 flex items-center justify-center w-[42px] h-[42px] border border-[#E5E7EB] text-[#4B5563] rounded-[10px] hover:bg-gray-50 transition-colors bg-white shadow-sm"
              title="Refresh Data"
              onClick={handleRefresh}
            >
              <RefreshCw size={18} className="text-gray-400" />
            </button>
          </div>

          {/* Right Toolbar: Import & Export */}
          <div className="flex items-center gap-3" ref={exportRef}>
            <button
              onClick={() => setIsImportModalOpen(true)}
              className="flex items-center gap-2 px-4 h-[42px] border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#4B5563] hover:bg-gray-50 transition-all duration-200 bg-white shadow-sm"
            >
              <Download size={18} className="text-gray-400" />
              Import
            </button>

            <div className="relative">
              <button
                onClick={() => setIsExportOpen(!isExportOpen)}
                className={`flex items-center gap-2 px-4 h-[42px] border rounded-[10px] text-[14px] font-bold transition-all ${
                  isExportOpen
                    ? "border-[#073318] text-[#073318]"
                    : "border-[#E5E7EB] text-[#4B5563] hover:bg-gray-50"
                }`}
              >
                <Upload size={18} />
                Export
              </button>

              {isExportOpen && (
                <div className="absolute top-full right-0 mt-2 w-[160px] bg-white border border-gray-100 rounded-[12px] shadow-xl z-50 py-2 animate-in fade-in slide-in-from-top-2 duration-200">
                  <button
                    onClick={handleExportPDF}
                    className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-gray-50 text-[14px] font-bold text-gray-700"
                  >
                    <FileText size={18} className="text-red-500" /> PDF
                  </button>
                  <button
                    onClick={handleExportExcel}
                    className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-gray-50 text-[14px] font-bold text-gray-700"
                  >
                    <FileSpreadsheet size={18} className="text-green-600" /> Excel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Toolbar */}
        <div className="md:hidden py-3 px-4 border-b border-[#F3F4F6] rounded-t-[20px]">
          <div className="flex items-center gap-2 h-[40px]">
            <div className={`relative h-full transition-all duration-300 flex items-center ${isSearchExpanded ? "flex-1" : "w-[42px]"}`}>
              {!isSearchExpanded ? (
                <button
                  onClick={() => setIsSearchExpanded(true)}
                  className="w-full h-full flex items-center justify-center text-gray-500"
                >
                  <Search size={22} />
                </button>
              ) : (
                <div className="relative w-full h-full flex items-center animate-in slide-in-from-right-4 duration-300">
                  <Search className="absolute left-3 text-gray-400" size={18} />
                  <input
                    type="text"
                    autoFocus
                    placeholder="Search..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="w-full h-full bg-white border border-[#E5E7EB] rounded-[10px] pl-10 pr-10 text-[14px] outline-none shadow-sm"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => {
                        setSearchQuery("");
                        setCurrentPage(1);
                      }}
                      className="absolute right-3 text-gray-400"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              )}
            </div>

            {!isSearchExpanded ? (
              <div className="flex items-center gap-1 ml-auto">
                <button onClick={handleRefresh} className="w-10 h-10 flex items-center justify-center text-gray-500">
                  <RefreshCw size={20} />
                </button>
                <button onClick={() => setIsImportModalOpen(true)} className="w-10 h-10 flex items-center justify-center text-gray-500">
                  <Download size={20} />
                </button>
                <button onClick={() => setIsExportOpen(!isExportOpen)} className="w-10 h-10 flex items-center justify-center text-gray-500">
                  <Upload size={20} />
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  setIsSearchExpanded(false);
                  setSearchQuery("");
                }}
                className="text-[14px] font-bold text-[#073318] px-2"
              >
                Cancel
              </button>
            )}
          </div>
        </div>

        {/* Data Table */}
        <ScrollableTable className="master-table-wrapper min-h-[300px]">
          <table className="master-table min-w-[1550px]">
            <thead>
              <tr className="bg-[#073318] text-white">
                <th className="border-r border-white/10 text-center w-16">SR</th>
                <th className="border-r border-white/10 px-4 py-3 text-left">
                  <div className="flex items-center gap-2 font-bold text-[13px] tracking-wide whitespace-nowrap">
                    ASSET TYPE <ChevronsUpDown size={14} className="opacity-70" />
                  </div>
                </th>
                <th className="border-r border-white/10 px-4 py-3 text-left">
                  <div className="flex items-center gap-2 font-bold text-[13px] tracking-wide whitespace-nowrap">
                    ASSET NAME <ChevronsUpDown size={14} className="opacity-70" />
                  </div>
                </th>
                <th className="border-r border-white/10 px-4 py-3 text-left">
                  <div className="flex items-center gap-2 font-bold text-[13px] tracking-wide whitespace-nowrap">
                    COST CENTRE <ChevronsUpDown size={14} className="opacity-70" />
                  </div>
                </th>
                <th className="border-r border-white/10 px-4 py-3 text-left">
                  <div className="flex items-center gap-2 font-bold text-[13px] tracking-wide whitespace-nowrap">
                    OWNER <ChevronsUpDown size={14} className="opacity-70" />
                  </div>
                </th>
                <th className="border-r border-white/10 px-4 py-3 text-left">
                  <div className="flex items-center gap-2 font-bold text-[13px] tracking-wide whitespace-nowrap">
                    VERTICAL <ChevronsUpDown size={14} className="opacity-70" />
                  </div>
                </th>
                <th className="border-r border-white/10 px-4 py-3 text-left">
                  <div className="flex items-center gap-2 font-bold text-[13px] tracking-wide whitespace-nowrap">
                    MAKE <ChevronsUpDown size={14} className="opacity-70" />
                  </div>
                </th>
                <th className="border-r border-white/10 px-4 py-3 text-left">
                  <div className="flex items-center gap-2 font-bold text-[13px] tracking-wide whitespace-nowrap">
                    MODEL <ChevronsUpDown size={14} className="opacity-70" />
                  </div>
                </th>
                <th className="border-r border-white/10 px-4 py-3 text-left">
                  <div className="flex items-center gap-2 font-bold text-[13px] tracking-wide whitespace-nowrap">
                    UOM <ChevronsUpDown size={14} className="opacity-70" />
                  </div>
                </th>
                <th className="border-r border-white/10 px-4 py-3 text-left">
                  <div className="flex items-center gap-2 font-bold text-[13px] tracking-wide whitespace-nowrap">
                    HSN/SAC CODE <ChevronsUpDown size={14} className="opacity-70" />
                  </div>
                </th>
                <th className="border-r border-white/10 px-4 py-3 text-left">
                  <div className="flex items-center gap-2 font-bold text-[13px] tracking-wide whitespace-nowrap">
                    TAX % <ChevronsUpDown size={14} className="opacity-70" />
                  </div>
                </th>
                <th className="border-r border-white/10 px-4 py-3 text-left">
                  <div className="flex items-center gap-2 font-bold text-[13px] tracking-wide whitespace-nowrap">
                    STATUS <ChevronsUpDown size={14} className="opacity-70" />
                  </div>
                </th>
                <th className="px-4 py-3 text-center font-bold text-[13px] tracking-wide">
                  ACTION
                </th>
              </tr>

              {/* Inline Column Search Filter Row */}
              <tr className="bg-[#0b543f]">
                <th className="px-2 py-2 border-r border-white/10 text-center"></th>
                {[
                  { key: "assetType", placeholder: "Type" },
                  { key: "assetName", placeholder: "Asset Name" },
                  { key: "costCentre", placeholder: "Cost Centre" },
                  { key: "owner", placeholder: "Owner" },
                  { key: "department", placeholder: "Vertical" },
                  { key: "make", placeholder: "Make" },
                  { key: "model", placeholder: "Model" },
                  { key: "uom", placeholder: "UOM" },
                  { key: "hsnCode", placeholder: "HSN/SAC Code" },
                  { key: "taxRate", placeholder: "Tax" },
                  { key: "status", placeholder: "Status" },
                  { key: "actions", noSearch: true },
                ].map((col, i) => (
                  <th key={i} className="px-2 py-2 border-r border-white/10 whitespace-nowrap align-middle">
                    {!col.noSearch && (
                      <input
                        type="text"
                        placeholder={`Search ${col.placeholder}...`}
                        value={columnFilters[col.key] || ""}
                        onChange={(e) =>
                          setColumnFilters((prev) => ({ ...prev, [col.key]: e.target.value }))
                        }
                        className="w-full min-w-[85px] px-2 py-1 text-[12px] bg-white/10 text-white placeholder-white/40 border border-white/20 rounded focus:outline-none focus:bg-white/20 focus:border-white/50 transition-all font-medium"
                      />
                    )}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="text-[14px] text-[#111827]">
              {loading ? (
                <tr>
                  <td colSpan="13" className="px-6 py-20 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-10 h-10 border-4 border-[#073318]/10 border-t-[#073318] rounded-full animate-spin"></div>
                      <span className="text-gray-400 font-medium">Loading assets...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredTableData.length > 0 ? (
                filteredTableData.map((row, index) => (
                  <tr key={row.id} className="hover:bg-[#F9FAFB] transition-colors border-b border-[#F3F4F6]">
                    <td className="text-center font-bold text-[#6B7280] border-r border-[#F3F4F6]">
                      {startIndex + index + 1}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[#4B5563] border-r border-[#F3F4F6] whitespace-nowrap">
                      {row.assetType || "Tangible"}
                    </td>
                    <td className="px-4 py-3.5 font-bold text-[#111827] border-r border-[#F3F4F6]">
                      {row.assetName}
                    </td>
                    <td className="px-4 py-3.5 border-r border-[#F3F4F6] whitespace-nowrap">
                      {row.costCentre ? (
                        <div className="flex items-center gap-2">
                          {row.costCentre.prefix && (
                            <span className="px-2 py-0.5 bg-gray-100 text-[#073318] rounded font-mono font-bold text-[11px]">
                              {row.costCentre.prefix}
                            </span>
                          )}
                          <span className="text-[#374151] font-medium text-[13px]">
                            {row.costCentre.costCentreName}
                          </span>
                        </div>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-bold text-[#111827] border-r border-[#F3F4F6]">
                      {row.owner ? (
                        <span>
                          {row.owner.name}
                          {row.owner.employeeCode ? (
                            <span className="text-gray-400 font-medium text-[12px] ml-1">
                              ({row.owner.employeeCode})
                            </span>
                          ) : null}
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-4 py-3.5 border-r border-[#F3F4F6]">
                      <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-md font-bold text-[11px]">
                        {row.department?.departmentName || "-"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-[#4B5563] border-r border-[#F3F4F6]">
                      {row.make || "-"}
                    </td>
                    <td className="px-4 py-3.5 text-[#4B5563] border-r border-[#F3F4F6]">
                      {row.model || "-"}
                    </td>
                    <td className="px-4 py-3.5 font-bold text-[#073318] border-r border-[#F3F4F6] text-center uppercase">
                      {row.uom?.gst_uom || row.uom?.unit_name || "-"}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[#374151] border-r border-[#F3F4F6]">
                      {row.hsnCode || "-"}
                    </td>
                    <td className="px-4 py-3.5 text-[#6B7280] border-r border-[#F3F4F6]">
                      {row.taxRate}%
                    </td>
                    <td className="px-4 py-3.5 border-r border-[#F3F4F6]">
                      <div
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[13px] font-bold ${
                          row.status === "ACTIVE"
                            ? "bg-[#ECFDF5] text-[#059669]"
                            : "bg-[#FEF2F2] text-[#DC2626]"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            row.status === "ACTIVE" ? "bg-[#059669]" : "bg-[#DC2626]"
                          }`}
                        ></span>
                        {row.status === "ACTIVE" ? "Active" : "Inactive"}
                      </div>
                    </td>
                    <td
                      className={`px-4 py-3.5 text-center relative ${
                        activeDropdown === row.id ? "z-[100]" : ""
                      }`}
                      ref={activeDropdown === row.id ? dropdownRef : null}
                    >
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveDropdown(activeDropdown === row.id ? null : row.id);
                        }}
                        className={`p-2 rounded-lg transition-all ${
                          activeDropdown === row.id
                            ? "bg-gray-100 text-[#111827]"
                            : "text-gray-400 hover:bg-gray-100 hover:text-[#111827]"
                        }`}
                      >
                        <MoreVertical size={18} />
                      </button>

                      {activeDropdown === row.id && (
                        <div
                          className={`absolute right-[80%] w-max min-w-[200px] bg-white border border-gray-100 rounded-[14px] shadow-[0_10px_40px_rgba(0,0,0,0.12)] z-[110] py-2 animate-in fade-in zoom-in-95 duration-150 text-left ${
                            index >= filteredTableData.length - 2 && filteredTableData.length > 2
                              ? "bottom-0 mb-2"
                              : "top-0 mt-2"
                          }`}
                        >
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`view/${row.id}`);
                              setCurrentView({ type: "view", data: row });
                              setActiveDropdown(null);
                            }}
                            className="w-full px-5 py-3 flex items-center gap-3 text-[14px] text-gray-700 hover:bg-[#F9FAFB] hover:text-[#073318] transition-colors whitespace-nowrap font-bold"
                          >
                            <Eye size={18} className="text-gray-400" />
                            View and Edit
                          </button>

                          <div className="h-[1px] bg-[#F3F4F6] mx-2 my-1" />

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenUpdateUser(row);
                              setActiveDropdown(null);
                            }}
                            className="w-full px-5 py-3 flex items-center gap-3 text-[14px] text-emerald-800 hover:bg-emerald-50 transition-colors whitespace-nowrap font-bold"
                          >
                            <UserCheck size={18} className="text-emerald-700" />
                            Update User
                          </button>

                          <div className="h-[1px] bg-[#F3F4F6] mx-2 my-1" />

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleStatus(row.id, row.status);
                            }}
                            className="w-full px-5 py-3 flex items-center gap-3 text-[14px] text-gray-700 hover:bg-[#F9FAFB] hover:text-[#073318] transition-colors whitespace-nowrap font-bold"
                          >
                            <CheckCircle2
                              size={18}
                              className={row.status === "ACTIVE" ? "text-gray-400" : "text-[#073318]"}
                            />
                            {row.status === "ACTIVE" ? "Inactive" : "Active"}
                          </button>

                          <div className="h-[1px] bg-[#F3F4F6] mx-2 my-1" />

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(row.id, row.assetName);
                              setActiveDropdown(null);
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
                ))
              ) : (
                <tr>
                  <td colSpan="13" className="px-6 py-20 text-center text-gray-400">
                    <div className="flex flex-col items-center gap-2">
                      <span className="font-semibold text-[15px] text-gray-600">No assets found</span>
                      <span className="text-[13px] text-gray-400">Click &quot;+ Add Asset&quot; to create your first asset record.</span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ScrollableTable>

        {/* Footer / Pagination */}
        <div className="flex flex-row items-center justify-between px-4 sm:px-6 py-4 border-t border-[#F3F4F6] bg-white gap-4 w-full">
          <div className="flex items-center gap-2 text-[13px] text-[#6B7280] font-medium">
            <span className="hidden sm:inline">Show</span>
            <CustomSelect
              value={itemsPerPage}
              onChange={(val) => {
                setItemsPerPage(val);
                setCurrentPage(1);
              }}
              options={[5, 10, 15, 20, 50]}
              menuPlacement="top"
            />
            <span className="hidden sm:inline">per page</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[#6B7280] text-[13px] font-medium whitespace-nowrap">
              {totalItems > 0 ? `${startIndex + 1}–${endIndex} of ${totalItems}` : "0–0 of 0"}
            </span>

            <div className="flex items-center gap-1">
              <button
                onClick={() => handlePageChange(1)}
                disabled={currentPage === 1}
                title="First Page"
                className="w-8 h-8 flex items-center justify-center text-[#6B7280] hover:bg-gray-50 hover:text-[#111827] disabled:opacity-30 disabled:cursor-not-allowed transition-all rounded-lg"
              >
                <ChevronsLeft size={16} />
              </button>
              <button
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
                title="Previous Page"
                className="w-8 h-8 flex items-center justify-center text-[#6B7280] hover:bg-gray-50 hover:text-[#111827] disabled:opacity-30 disabled:cursor-not-allowed transition-all rounded-lg"
              >
                <ArrowLeft size={16} />
              </button>

              <div className="hidden md:flex items-center gap-1.5 px-1">
                {getVisiblePages().map((page, index) => (
                  <button
                    key={index}
                    onClick={() => typeof page === "number" && handlePageChange(page)}
                    className={`min-w-[32px] h-[32px] rounded-[8px] flex items-center justify-center transition-all text-[13px] font-bold ${
                      currentPage === page
                        ? "bg-[#073318] text-white shadow-md"
                        : "text-[#6B7280] hover:bg-gray-50 hover:text-[#111827]"
                    }`}
                  >
                    {page}
                  </button>
                ))}
              </div>

              <button
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage === totalPages || totalPages === 0}
                title="Next Page"
                className="w-8 h-8 flex items-center justify-center text-[#6B7280] hover:bg-gray-50 hover:text-[#111827] disabled:opacity-30 disabled:cursor-not-allowed transition-all rounded-lg"
              >
                <ArrowRight size={16} />
              </button>
              <button
                onClick={() => handlePageChange(totalPages)}
                disabled={currentPage === totalPages || totalPages === 0}
                title="Last Page"
                className="w-8 h-8 flex items-center justify-center text-[#6B7280] hover:bg-gray-50 hover:text-[#111827] disabled:opacity-30 disabled:cursor-not-allowed transition-all rounded-lg"
              >
                <ChevronsRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Update User Modal */}
      {showUpdateUserModal && assetForUserUpdate && (
        <div className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-gray-100 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-emerald-50 text-emerald-800 rounded-xl">
                  <UserCheck size={22} className="text-emerald-700" />
                </div>
                <div>
                  <h3 className="text-[16px] font-bold text-gray-900">Update User</h3>
                  <p className="text-[12px] text-gray-500 font-medium truncate max-w-[240px]">
                    Assign user for {assetForUserUpdate.assetName}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowUpdateUserModal(false);
                  setAssetForUserUpdate(null);
                }}
                className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex flex-col gap-4 py-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] font-semibold text-gray-700">
                  Select User / Owner
                </label>
                <select
                  value={selectedNewOwnerId}
                  onChange={(e) => setSelectedNewOwnerId(e.target.value)}
                  className="w-full h-[44px] px-3 border border-[#E5E7EB] rounded-[10px] text-[14px] text-gray-900 bg-white outline-none focus:border-[#073318] focus:ring-2 focus:ring-[#073318]/10 font-medium"
                >
                  <option value="">-- Select User --</option>
                  {employeeList.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} {emp.employeeCode ? `(${emp.employeeCode})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 mt-4">
              <button
                type="button"
                onClick={() => {
                  setShowUpdateUserModal(false);
                  setAssetForUserUpdate(null);
                }}
                className="px-4 py-2 border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-xl text-[13px] font-bold transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveNewOwner}
                disabled={updateUserLoading}
                className="px-5 py-2 bg-[#073318] hover:bg-[#04200f] text-white rounded-xl text-[13px] font-bold shadow-md transition-all disabled:opacity-50 flex items-center gap-2"
              >
                {updateUserLoading ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>Updating...</span>
                  </>
                ) : (
                  <span>Update User</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter Sidebar Overlay */}
      {isFilterOpen && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/20 backdrop-blur-[2px] transition-all duration-300 ease-in-out"
          onClick={() => setIsFilterOpen(false)}
        />
      )}

      {/* Filter Sidebar Offcanvas */}
      <div
        className={`fixed top-0 right-0 h-full w-screen sm:w-[440px] bg-white shadow-2xl z-[70] transform transition-all duration-300 ease-in-out flex flex-col ${
          isFilterOpen
            ? "translate-x-0 opacity-100"
            : "translate-x-full opacity-0 pointer-events-none"
        }`}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#04200f] bg-emerald-900">
          <h2 className="text-[20px] font-bold text-white tracking-tight">Apply Filters</h2>
          <button
            onClick={() => setIsFilterOpen(false)}
            className="w-8 h-8 flex items-center justify-center text-emerald-100 hover:text-white rounded-full transition-all"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 px-5 sm:px-8 py-6 sm:py-8 overflow-y-auto space-y-6 pb-32">
          <FilterDropdown
            label="Asset Type"
            name="assetType"
            value={filterInputs.assetType}
            onChange={(e) => setFilterInputs({ ...filterInputs, assetType: e.target.value })}
            options={[
              { label: "All", value: "" },
              { label: "Tangible", value: "Tangible" },
              { label: "Intangible", value: "Intangible" },
            ]}
          />

          <FilterDropdown
            label="Cost Centre"
            name="costCentreId"
            value={filterInputs.costCentreId}
            onChange={(e) => setFilterInputs({ ...filterInputs, costCentreId: e.target.value })}
            options={[
              { label: "All", value: "" },
              ...costCentreOptions.map((cc) => ({
                label: cc.prefix ? `${cc.prefix} - ${cc.costCentreName}` : cc.costCentreName,
                value: String(cc.id),
              })),
            ]}
          />

          <FilterDropdown
            label="Vertical"
            name="departmentId"
            value={filterInputs.departmentId}
            onChange={(e) => setFilterInputs({ ...filterInputs, departmentId: e.target.value })}
            options={[
              { label: "All", value: "" },
              ...departmentOptions.map((d) => ({
                label: d.departmentName,
                value: String(d.id),
              })),
            ]}
          />

          <FilterDropdown
            label="Status"
            name="status"
            value={filterInputs.status}
            onChange={(e) => setFilterInputs({ ...filterInputs, status: e.target.value })}
            options={[
              { label: "All", value: "" },
              { label: "Active", value: "ACTIVE" },
              { label: "Inactive", value: "INACTIVE" },
            ]}
          />
        </div>

        <div className="px-8 py-6 border-t border-[#E5E7EB] flex items-center gap-4 bg-white">
          <button
            onClick={handleClearFilter}
            className="flex-1 h-[48px] border border-[#E5E7EB] rounded-[10px] text-[15px] font-bold text-[#4B5563] hover:bg-gray-50 hover:text-[#111827] transition-all bg-white"
          >
            Clear Filter
          </button>
          <button
            onClick={handleApplyFilter}
            className="flex-1 h-[48px] bg-[#073318] text-white rounded-[10px] text-[15px] font-bold hover:bg-[#04200f] transition-all shadow-md"
          >
            Apply Filter
          </button>
        </div>
      </div>

      {/* Import Modal */}
      <ImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={handleImportExcel}
        onDownloadSample={async () => {
          const res = await assetService.downloadSample();
          const url = window.URL.createObjectURL(new Blob([res.data]));
          const link = document.createElement("a");
          link.href = url;
          link.setAttribute("download", "Asset_Master_Sample.xlsx");
          document.body.appendChild(link);
          link.click();
          link.parentNode.removeChild(link);
        }}
        sampleFileName="Asset_Master_Sample.xlsx"
        sampleHeaders={[
          "Asset Type*",
          "Asset Name*",
          "Cost Centre Prefix*",
          "Owner Employee Code*",
          "Vertical Prefix*",
          "Make*",
          "Model*",
          "GST UOM*",
          "HSN/SAC Code*",
          "Tax %",
          "Description",
        ]}
      />
    </div>
  );
};

export default AssetMaster;

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Loader2,
  Save,
  ShieldCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import accessControlService from '../../../services/accessControlService';
import EmployeeSelectorBar from '../components/EmployeeSelectorBar';
import QuickCreateEmployeeModal from '../components/QuickCreateEmployeeModal';
import PermissionMatrixTable from '../components/PermissionMatrixTable';
import { usePermission } from '../../../hooks/usePermission';
import { getPortalBasePath } from '../../../utils/user';

const flattenModuleNodes = (nodes) => {
  const result = [];
  const walk = (items) => {
    for (const item of items) {
      result.push(item);
      if (item.children && item.children.length > 0) {
        walk(item.children);
      }
    }
  };
  walk(nodes || []);
  return result;
};

const buildEmptyPermissionMap = (nodes) => {
  const flat = flattenModuleNodes(nodes);
  const map = {};
  for (const mod of flat) {
    map[mod.id] = {
      canAdd: false,
      canEdit: false,
      canDelete: false,
      canView: false,
      canPrint: false,
      canImport: false,
      canExport: false,
    };
  }
  return map;
};

const arePermissionMapsEqual = (a, b, allModules) => {
  const keys = ['canAdd', 'canEdit', 'canDelete', 'canView', 'canPrint', 'canImport', 'canExport'];
  for (const mod of allModules) {
    const rowA = a[mod.id] || {};
    const rowB = b[mod.id] || {};
    for (const k of keys) {
      if (Boolean(rowA[k]) !== Boolean(rowB[k])) {
        return false;
      }
    }
  }
  return true;
};

const UnsavedChangesModal = ({ isOpen, onKeepEditing, onDiscard, message }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px] animate-in fade-in duration-200 font-outfit">
      <div className="bg-white w-full max-w-[400px] rounded-[20px] shadow-[0_20px_60px_rgba(0,0,0,0.2)] p-7 animate-in zoom-in-95 duration-200 border border-gray-100">
        <div className="flex items-start mb-7">
          <div className="w-[42px] h-[42px] rounded-full bg-amber-50 flex items-center justify-center shrink-0 ring-[6px] ring-amber-50/60 mt-0.5">
            <AlertTriangle className="w-5 h-5 text-amber-600" strokeWidth={2.5} />
          </div>
          <div className="ml-4">
            <h3 className="text-[18px] font-bold text-[#111827] mb-1">
              Unsaved Permission Changes
            </h3>
            <p className="text-[14px] text-[#6B7280] leading-relaxed font-medium">
              {message ||
                'You have unsaved permission changes in the matrix. Are you sure you want to discard them?'}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={onKeepEditing}
            className="flex-1 h-[44px] bg-white hover:bg-gray-50 border border-[#E5E7EB] text-[#374151] font-bold rounded-[10px] text-[14px] transition-colors cursor-pointer"
          >
            Keep Editing
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="flex-1 h-[44px] bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold rounded-[10px] text-[14px] transition-colors shadow-sm cursor-pointer"
          >
            Discard Changes
          </button>
        </div>
      </div>
    </div>
  );
};

const ManageAccessPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = getPortalBasePath(location.pathname);
  const [searchParams, setSearchParams] = useSearchParams();
  const { refreshPermissions } = usePermission();
  const matrixCardRef = useRef(null);

  const initialEmpIdParam = searchParams.get('employeeId');

  // Catalog & Selector state
  const [modulesTree, setModulesTree] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(true);

  // Selected Employee & Matrix state
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(null);
  const [selectedEmployeeMeta, setSelectedEmployeeMeta] = useState(null);
  const [permissionMap, setPermissionMap] = useState({});
  const [savedPermissionMap, setSavedPermissionMap] = useState({});
  const [matrixLoading, setMatrixLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState('');

  // Quick Create Employee Modal
  const [isAddEmployeeOpen, setIsAddEmployeeOpen] = useState(false);

  // Dirty-form Confirm Modal
  const [pendingAction, setPendingAction] = useState(null);

  const flatModules = useMemo(() => flattenModuleNodes(modulesTree), [modulesTree]);

  const selectedEmployee = useMemo(
    () => employees.find((e) => String(e.id) === String(selectedEmployeeId)) || null,
    [employees, selectedEmployeeId],
  );

  const isDirty = useMemo(() => {
    if (flatModules.length === 0) return false;
    return !arePermissionMapsEqual(permissionMap, savedPermissionMap, flatModules);
  }, [permissionMap, savedPermissionMap, flatModules]);

  // Load permissions for chosen employee
  const loadEmployeePermissions = useCallback(
    async (empId, baseTree = modulesTree) => {
      if (!empId) {
        const empty = buildEmptyPermissionMap(baseTree);
        setSelectedEmployeeId(null);
        setSelectedEmployeeMeta(null);
        setPermissionMap(empty);
        setSavedPermissionMap(empty);
        return;
      }

      setMatrixLoading(true);
      setValidationError('');
      try {
        const res = await accessControlService.getEmployeePermissions(empId);
        const tree = res?.modulesTree?.length ? res.modulesTree : baseTree;
        if (res?.modulesTree?.length) {
          setModulesTree(res.modulesTree);
        }

        const loadedMap = buildEmptyPermissionMap(tree);
        if (Array.isArray(res?.permissions)) {
          for (const item of res.permissions) {
            loadedMap[item.moduleId] = {
              canAdd: Boolean(item.canAdd),
              canEdit: Boolean(item.canEdit),
              canDelete: Boolean(item.canDelete),
              canView: Boolean(item.canView),
              canPrint: Boolean(item.canPrint),
              canImport: Boolean(item.canImport),
              canExport: Boolean(item.canExport),
            };
          }
        }

        setSelectedEmployeeId(Number(empId));
        setSelectedEmployeeMeta(res);
        setPermissionMap(loadedMap);
        setSavedPermissionMap(loadedMap);
      } catch (err) {
        console.error('Failed to load employee permissions:', err);
        toast.error(err?.response?.data?.message || 'Failed to load employee permissions');
      } finally {
        setMatrixLoading(false);
      }
    },
    [modulesTree],
  );

  // Initial load: modules tree & active employees (+ optional query param pre-selection)
  useEffect(() => {
    let active = true;
    const init = async () => {
      setEmployeesLoading(true);
      try {
        const [treeRes, empRes] = await Promise.all([
          accessControlService.getModulesTree(),
          accessControlService.getEmployees('ACTIVE'),
        ]);
        if (!active) return;

        setModulesTree(treeRes);
        setEmployees(empRes);

        if (initialEmpIdParam) {
          await loadEmployeePermissions(initialEmpIdParam, treeRes);
        } else {
          const empty = buildEmptyPermissionMap(treeRes);
          setPermissionMap(empty);
          setSavedPermissionMap(empty);
        }
      } catch (err) {
        console.error('Failed to load Manage Access data:', err);
        toast.error(err?.response?.data?.message || 'Failed to load modules and employees');
      } finally {
        if (active) setEmployeesLoading(false);
      }
    };

    init();
    return () => {
      active = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectEmployeeFromDropdown = (emp) => {
    const nextId = emp ? emp.id : null;
    if (String(nextId) === String(selectedEmployeeId)) return;

    const applySelection = () => {
      if (nextId) {
        setSearchParams({ employeeId: String(nextId) }, { replace: true });
      } else {
        setSearchParams({}, { replace: true });
      }
      loadEmployeePermissions(nextId);
    };

    if (isDirty) {
      setPendingAction({
        type: 'CUSTOM',
        execute: applySelection,
        message:
          'Switching employees will discard your unsaved permission changes. Continue?',
      });
      return;
    }

    applySelection();
  };

  const handleBackClick = () => {
    if (isDirty) {
      setPendingAction({
        type: 'NAVIGATE_BACK',
        message:
          'You have unsaved permission changes. Discard edits and return to the User directory?',
      });
      return;
    }

    navigate(`${basePath}/settings/user`);
  };

  const handleConfirmDiscard = () => {
    const action = pendingAction;
    setPendingAction(null);
    if (!action) return;

    if (action.type === 'NAVIGATE_BACK') {
      navigate(`${basePath}/settings/user`);
    } else if (action.type === 'CUSTOM' && action.execute) {
      action.execute();
    }
  };

  const handleSavePermissions = async () => {
    if (!selectedEmployeeId) {
      setValidationError('Please select an employee before saving permissions.');
      toast.error('Please select an employee before saving permissions.');
      matrixCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    setSaving(true);
    setValidationError('');
    try {
      const payload = flatModules.map((mod) => {
        const flags = permissionMap[mod.id] || {};
        return {
          moduleId: mod.id,
          canAdd: Boolean(flags.canAdd),
          canEdit: Boolean(flags.canEdit),
          canDelete: Boolean(flags.canDelete),
          canView: Boolean(flags.canView),
          canPrint: Boolean(flags.canPrint),
          canImport: Boolean(flags.canImport),
          canExport: Boolean(flags.canExport),
        };
      });

      const res = await accessControlService.saveEmployeePermissions(
        selectedEmployeeId,
        payload,
      );

      const updatedMap = buildEmptyPermissionMap(modulesTree);
      if (Array.isArray(res?.permissions)) {
        for (const item of res.permissions) {
          updatedMap[item.moduleId] = {
            canAdd: Boolean(item.canAdd),
            canEdit: Boolean(item.canEdit),
            canDelete: Boolean(item.canDelete),
            canView: Boolean(item.canView),
            canPrint: Boolean(item.canPrint),
            canImport: Boolean(item.canImport),
            canExport: Boolean(item.canExport),
          };
        }
      }

      setSelectedEmployeeMeta(res);
      setPermissionMap(updatedMap);
      setSavedPermissionMap(updatedMap);

      toast.success(
        `Permissions saved and access activated for ${selectedEmployee?.name || 'employee'}`,
      );

      const [freshEmployees] = await Promise.all([
        accessControlService.getEmployees('ACTIVE'),
        refreshPermissions(),
      ]);
      setEmployees(freshEmployees);
    } catch (err) {
      console.error('Failed to save permissions:', err);
      toast.error(err?.response?.data?.message || 'Failed to save permissions');
    } finally {
      setSaving(false);
    }
  };

  const handleEmployeeQuickCreated = async (createdEmp) => {
    try {
      const updatedList = await accessControlService.getEmployees('ACTIVE');
      setEmployees(updatedList);
    } catch {
      setEmployees((prev) => [createdEmp, ...prev]);
    }
    if (createdEmp?.id) {
      setSearchParams({ employeeId: String(createdEmp.id) }, { replace: true });
      await loadEmployeePermissions(createdEmp.id);
    }
  };

  return (
    <div className="flex flex-col gap-6 font-['Plus_Jakarta_Sans']">
      {/* Main Card: Manage Access Permission Matrix */}
      <div
        ref={matrixCardRef}
        className="bg-white border border-[#E5E7EB] rounded-[20px] shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-5 sm:p-6 md:p-7"
      >
        {/* Card Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-50 rounded-xl text-[#073318]">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h2 className="text-[18px] font-bold text-[#111827] tracking-tight">
                Manage Access
              </h2>
              <p className="text-[13px] text-[#6B7280] font-medium">
                Select an employee to configure granular module &amp; report action permissions
              </p>
            </div>
          </div>

          {isDirty && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[12px] font-bold self-start sm:self-auto">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              Unsaved Changes
            </span>
          )}
        </div>

        {/* Validation Alert if Save clicked with no employee */}
        {validationError && (
          <div className="mb-4 flex items-center gap-2.5 px-4 py-3 rounded-[12px] bg-[#FEF2F2] border border-red-200 text-[#DC2626] text-[13px] font-bold animate-in fade-in duration-150">
            <AlertCircle size={17} className="shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {/* Employee Selector Bar */}
        <EmployeeSelectorBar
          employees={employees}
          selectedEmployeeId={selectedEmployeeId}
          onSelectEmployee={handleSelectEmployeeFromDropdown}
          onOpenAddEmployee={() => setIsAddEmployeeOpen(true)}
          loading={employeesLoading}
          error={validationError}
          selectedProfileMeta={selectedEmployeeMeta}
        />

        {/* Granular Permission Matrix Tree-Table */}
        <PermissionMatrixTable
          modulesTree={modulesTree}
          permissionMap={permissionMap}
          onChangePermissions={(updated) => {
            setPermissionMap(updated);
            if (validationError && selectedEmployeeId) setValidationError('');
          }}
          loading={matrixLoading}
        />

        {/* Footer Actions: Back & Save */}
        <div className="mt-6 pt-5 border-t border-[#F3F4F6] flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
          <div className="flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={handleBackClick}
              disabled={saving}
              className="h-[44px] px-6 border border-[#E5E7EB] bg-white hover:bg-gray-50 text-[#374151] rounded-[10px] text-[14px] font-bold flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            >
              <ArrowLeft size={16} />
              Back
            </button>

            <button
              type="button"
              onClick={handleSavePermissions}
              disabled={saving || matrixLoading}
              className="h-[44px] px-7 bg-[#073318] hover:bg-[#052611] text-white rounded-[10px] text-[14px] font-bold flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.99] disabled:opacity-50 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save size={16} />
                  <span>Save</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Quick Create Employee Modal */}
      <QuickCreateEmployeeModal
        isOpen={isAddEmployeeOpen}
        onClose={() => setIsAddEmployeeOpen(false)}
        onSuccess={handleEmployeeQuickCreated}
      />

      {/* Dirty-Form Discard Confirmation Modal */}
      <UnsavedChangesModal
        isOpen={Boolean(pendingAction)}
        onKeepEditing={() => setPendingAction(null)}
        onDiscard={handleConfirmDiscard}
        message={pendingAction?.message}
      />
    </div>
  );
};

export default ManageAccessPage;

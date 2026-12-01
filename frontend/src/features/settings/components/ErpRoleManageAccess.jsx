import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import accessControlService from '../../../services/accessControlService';
import PermissionMatrixTable from './PermissionMatrixTable';
import QuickCreateEmployeeModal from './QuickCreateEmployeeModal';
import { usePermission } from '../../../hooks/usePermission';

const flattenModuleNodes = (nodes) => {
  const result = [];
  const walk = (items) => {
    for (const item of items || []) {
      result.push(item);
      if (item.children?.length) walk(item.children);
    }
  };
  walk(nodes);
  return result;
};

const buildEmptyPermissionMap = (nodes) => {
  const map = {};
  for (const mod of flattenModuleNodes(nodes)) {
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

const ErpRoleManageAccess = ({ initialEmployeeId = null }) => {
  const { refreshPermissions } = usePermission();

  const [mode, setMode] = useState('list'); // 'list' | 'create' | 'edit' | 'view'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [roles, setRoles] = useState([]);
  const [modulesTree, setModulesTree] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Active role form state
  const [editingRoleKey, setEditingRoleKey] = useState(null);
  const [previousRoleName, setPreviousRoleName] = useState('');
  const [roleName, setRoleName] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState([]);
  const [empSearch, setEmpSearch] = useState('');
  const [empDropdownOpen, setEmpDropdownOpen] = useState(false);
  const [permissionMap, setPermissionMap] = useState({});
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [rolesRes, empRes] = await Promise.all([
        accessControlService.listRoles(),
        accessControlService.getEmployees('ALL'),
      ]);
      setRoles(Array.isArray(rolesRes?.roles) ? rolesRes.roles : []);
      setModulesTree(Array.isArray(rolesRes?.modulesTree) ? rolesRes.modulesTree : []);
      setEmployees(Array.isArray(empRes) ? empRes : []);
    } catch (err) {
      console.error('Failed to load roles & employees:', err);
      toast.error(err?.response?.data?.message || 'Failed to load software roles');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateForm = useCallback(
    (preselectEmpId = null) => {
      setMode('create');
      setEditingRoleKey(null);
      setPreviousRoleName('');
      setRoleName('');
      setIsActive(true);
      setSelectedEmployeeIds(preselectEmpId ? [Number(preselectEmpId)] : []);
      setEmpSearch('');
      setEmpDropdownOpen(false);
      setPermissionMap(buildEmptyPermissionMap(modulesTree));
    },
    [modulesTree],
  );

  const openRole = useCallback(
    async (roleKey, targetMode) => {
      setLoading(true);
      try {
        const res = await accessControlService.getRole(roleKey);
        const tree = res?.modulesTree?.length ? res.modulesTree : modulesTree;
        if (tree.length) setModulesTree(tree);
        const nextMap = buildEmptyPermissionMap(tree);
        for (const item of res?.permissions || []) {
          nextMap[item.moduleId] = {
            canAdd: Boolean(item.canAdd),
            canEdit: Boolean(item.canEdit),
            canDelete: Boolean(item.canDelete),
            canView: Boolean(item.canView),
            canPrint: Boolean(item.canPrint),
            canImport: Boolean(item.canImport),
            canExport: Boolean(item.canExport),
          };
        }
        setEditingRoleKey(res.roleKey);
        setPreviousRoleName(res.name || '');
        setRoleName(res.name || '');
        setIsActive(res.isActive !== false);
        setSelectedEmployeeIds(
          Array.isArray(res.employees) ? res.employees.map((e) => Number(e.id)) : [],
        );
        setPermissionMap(nextMap);
        setEmpSearch('');
        setEmpDropdownOpen(false);
        setMode(targetMode);
      } catch (err) {
        toast.error(err?.response?.data?.message || 'Failed to open role details');
      } finally {
        setLoading(false);
      }
    },
    [modulesTree],
  );

  // Respect ?employeeId= deep link from ERP User directory
  useEffect(() => {
    if (!initialEmployeeId || loading) return;
    const empIdNum = Number(initialEmployeeId);
    if (!empIdNum) return;
    const matchingRole = roles.find((r) =>
      (r.employees || []).some((e) => Number(e.id) === empIdNum),
    );
    if (matchingRole) {
      openRole(matchingRole.roleKey, 'edit');
    } else if (modulesTree.length > 0 && mode === 'list') {
      openCreateForm(empIdNum);
    }
  }, [initialEmployeeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredRoles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (r) =>
        (r.name || '').toLowerCase().includes(q) ||
        (r.employees || []).some((e) => (e.name || '').toLowerCase().includes(q)),
    );
  }, [roles, searchQuery]);

  const availableEmployees = useMemo(() => {
    const chosen = new Set(selectedEmployeeIds.map(Number));
    const q = empSearch.trim().toLowerCase();
    return employees.filter((emp) => {
      if (chosen.has(Number(emp.id))) return false;
      if (!q) return true;
      return (
        (emp.name || '').toLowerCase().includes(q) ||
        (emp.employeeCode || '').toLowerCase().includes(q) ||
        (emp.designation || '').toLowerCase().includes(q)
      );
    });
  }, [employees, selectedEmployeeIds, empSearch]);

  const assignedEmployeeList = useMemo(() => {
    const map = new Map(employees.map((e) => [Number(e.id), e]));
    return selectedEmployeeIds.map((eid) => map.get(Number(eid))).filter(Boolean);
  }, [employees, selectedEmployeeIds]);

  const handleSaveRole = async (e) => {
    e?.preventDefault();
    const trimmed = roleName.trim();
    if (!trimmed) {
      toast.error('Please enter a Software Role Name');
      return;
    }

    const flat = flattenModuleNodes(modulesTree);
    const permissions = flat.map((mod) => {
      const flags = permissionMap[mod.id] || {};
      return {
        moduleId: mod.id,
        moduleKey: mod.moduleKey,
        canAdd: Boolean(flags.canAdd),
        canEdit: Boolean(flags.canEdit),
        canDelete: Boolean(flags.canDelete),
        canView: Boolean(flags.canView),
        canPrint: Boolean(flags.canPrint),
        canImport: Boolean(flags.canImport),
        canExport: Boolean(flags.canExport),
      };
    });

    setSaving(true);
    try {
      const payload = {
        name: trimmed,
        previousName: previousRoleName || undefined,
        isActive,
        permissions,
        employeeIds: selectedEmployeeIds.map(Number),
      };
      if (editingRoleKey) {
        await accessControlService.updateRole(editingRoleKey, payload);
      } else {
        await accessControlService.createRole(payload);
      }
      await Promise.all([loadData(), refreshPermissions()]);
      toast.success('Software role and ERP permissions saved');
      setMode('list');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save software role');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRole = async () => {
    if (!deleteTarget) return;
    try {
      await accessControlService.deleteRole(deleteTarget.roleKey);
      toast.success(`Role "${deleteTarget.name}" removed`);
      setDeleteTarget(null);
      await Promise.all([loadData(), refreshPermissions()]);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete role');
    }
  };

  const handleEmployeeQuickCreated = async (createdEmp) => {
    try {
      const list = await accessControlService.getEmployees('ALL');
      setEmployees(list);
    } catch {
      setEmployees((prev) => [createdEmp, ...prev]);
    }
    if (createdEmp?.id) {
      setSelectedEmployeeIds((prev) =>
        prev.includes(Number(createdEmp.id)) ? prev : [...prev, Number(createdEmp.id)],
      );
    }
  };

  if (mode !== 'list') {
    const isView = mode === 'view';
    return (
      <div className="flex flex-col gap-5 font-['Plus_Jakarta_Sans']">
        <form
          onSubmit={handleSaveRole}
          className="bg-white border border-[#E5E7EB] rounded-[20px] shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-5 sm:p-6 md:p-7"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 mb-6 border-b border-[#F3F4F6]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMode('list')}
                className="p-2 rounded-[10px] border border-[#E5E7EB] hover:bg-gray-50 text-[#374151] transition-colors cursor-pointer"
                title="Back to Software Roles"
              >
                <ArrowLeft size={18} />
              </button>
              <div>
                <h2 className="text-[19px] font-bold text-[#111827] tracking-tight">
                  {isView
                    ? `Role Details: ${roleName}`
                    : editingRoleKey
                      ? 'Edit Software Role'
                      : 'Add Software Role'}
                </h2>
                <p className="text-[13px] text-[#6B7280] font-medium">
                  Configure software role permissions (ERP) and assign employees
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-200">
                <input
                  type="checkbox"
                  checked={isActive}
                  disabled={isView}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="sr-only peer"
                />
                <span className="text-[13px] font-bold text-[#374151]">
                  {isActive ? 'Active' : 'Inactive'}
                </span>
                <span
                  className={`w-9 h-5 rounded-full transition-colors relative ${
                    isActive ? 'bg-[#073318]' : 'bg-gray-300'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                      isActive ? 'translate-x-4' : ''
                    }`}
                  />
                </span>
              </label>

              {isView ? (
                <button
                  type="button"
                  onClick={() => setMode('edit')}
                  className="h-[42px] px-5 bg-[#073318] hover:bg-[#052611] text-white rounded-[10px] text-[13px] font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Pencil size={15} />
                  <span>Edit Role</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={saving}
                  className="h-[42px] px-6 bg-[#073318] hover:bg-[#052611] text-white rounded-[10px] text-[13px] font-bold flex items-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                  <span>{saving ? 'Saving...' : 'Save Role'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div>
              <label className="block text-[13px] font-bold text-[#374151] mb-2">
                Software Role Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                disabled={isView}
                placeholder="e.g., Purchase Manager, Accounts Executive"
                className="w-full h-[44px] px-4 rounded-[12px] border border-[#E5E7EB] text-[14px] font-semibold text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#073318]/20 focus:border-[#073318] disabled:bg-gray-50"
              />
            </div>

            <div className="relative">
              <div className="flex items-center justify-between mb-2">
                <label className="text-[13px] font-bold text-[#374151]">
                  Assign Employee (Optional)
                </label>
                {!isView && (
                  <button
                    type="button"
                    onClick={() => setIsQuickAddOpen(true)}
                    className="text-[12px] font-bold text-[#073318] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <UserPlus size={13} />
                    New Employee
                  </button>
                )}
              </div>

              {!isView && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setEmpDropdownOpen((o) => !o)}
                    className="w-full h-[44px] px-4 rounded-[12px] border border-[#E5E7EB] bg-white text-left text-[13px] font-medium text-[#6B7280] flex items-center justify-between cursor-pointer hover:border-[#073318]/40"
                  >
                    <span>
                      {assignedEmployeeList.length > 0
                        ? `${assignedEmployeeList.length} employee(s) selected`
                        : 'Select employee(s) to assign this role...'}
                    </span>
                    <Plus size={16} className="text-[#073318]" />
                  </button>

                  {empDropdownOpen && (
                    <div className="absolute z-30 mt-1.5 w-full bg-white border border-[#E5E7EB] rounded-[14px] shadow-xl overflow-hidden">
                      <div className="p-2.5 border-b border-gray-100 flex items-center gap-2">
                        <Search size={14} className="text-gray-400" />
                        <input
                          type="text"
                          value={empSearch}
                          onChange={(e) => setEmpSearch(e.target.value)}
                          placeholder="Search employees..."
                          className="w-full text-[13px] focus:outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => setEmpDropdownOpen(false)}
                          className="text-gray-400 hover:text-gray-700"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <div className="max-h-56 overflow-y-auto divide-y divide-gray-50">
                        {availableEmployees.length === 0 ? (
                          <p className="p-4 text-center text-[12px] text-gray-400">
                            No remaining employees found
                          </p>
                        ) : (
                          availableEmployees.map((emp) => (
                            <button
                              key={emp.id}
                              type="button"
                              onClick={() => {
                                setSelectedEmployeeIds((prev) => [...prev, Number(emp.id)]);
                              }}
                              className="w-full px-3.5 py-2.5 text-left hover:bg-emerald-50/50 flex items-center justify-between transition-colors cursor-pointer"
                            >
                              <div>
                                <p className="text-[13px] font-bold text-[#111827]">{emp.name}</p>
                                <p className="text-[11px] text-[#6B7280]">
                                  {emp.employeeCode} · {emp.designation || 'Staff'}
                                </p>
                              </div>
                              <Plus size={15} className="text-[#073318]" />
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {assignedEmployeeList.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2.5">
                  {assignedEmployeeList.map((emp) => (
                    <span
                      key={emp.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-[#073318] border border-emerald-200 text-[12px] font-semibold"
                    >
                      <span>{emp.name}</span>
                      {!isView && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedEmployeeIds((prev) =>
                              prev.filter((eid) => Number(eid) !== Number(emp.id)),
                            )
                          }
                          className="hover:text-red-600 cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className={isView ? 'pointer-events-none opacity-85' : ''}>
            <PermissionMatrixTable
              modulesTree={modulesTree}
              permissionMap={permissionMap}
              onChangePermissions={setPermissionMap}
              loading={loading}
            />
          </div>
        </form>

        <QuickCreateEmployeeModal
          isOpen={isQuickAddOpen}
          onClose={() => setIsQuickAddOpen(false)}
          onSuccess={handleEmployeeQuickCreated}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 font-['Plus_Jakarta_Sans']">
      <div className="bg-white border border-[#E5E7EB] rounded-[20px] shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-50 rounded-xl text-[#073318]">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h2 className="text-[18px] font-bold text-[#111827] tracking-tight">
                Manage Access
              </h2>
              <p className="text-[13px] text-[#6B7280] font-medium">
                Configure Software Roles, module permissions (ERP), and assigned employees
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9CA3AF]"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search software roles or users..."
                className="h-[42px] pl-9 pr-4 w-64 rounded-[10px] border border-[#E5E7EB] text-[13px] font-medium focus:outline-none focus:border-[#073318]"
              />
            </div>

            <button
              type="button"
              onClick={() => openCreateForm(null)}
              className="h-[42px] px-5 bg-[#073318] hover:bg-[#052611] text-white rounded-[10px] text-[13px] font-bold flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <Plus size={16} />
              <span>Add Software Role</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-[14px] border border-[#E5E7EB]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[12px] font-bold text-[#6B7280] uppercase tracking-wider">
                <th className="py-3.5 px-4 w-16">No.</th>
                <th className="py-3.5 px-4">Software Role Name</th>
                <th className="py-3.5 px-4 text-center">Total Users</th>
                <th className="py-3.5 px-4">Assigned Users</th>
                <th className="py-3.5 px-4 text-center">Status</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6] text-[13.5px]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#6B7280]">
                    <Loader2 size={20} className="inline animate-spin mr-2 text-[#073318]" />
                    Loading software roles...
                  </td>
                </tr>
              ) : filteredRoles.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-14 text-center text-[#6B7280]">
                    <div className="flex flex-col items-center gap-2">
                      <Users size={28} className="text-gray-300" />
                      <p className="font-semibold text-[#374151]">No software roles configured yet</p>
                      <p className="text-[12px]">Click &quot;Add Software Role&quot; to create a role and assign ERP permissions.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRoles.map((role, index) => (
                  <tr key={role.roleKey} className="hover:bg-gray-50/70 transition-colors">
                    <td className="py-3.5 px-4 text-[#6B7280] font-semibold">{index + 1}</td>
                    <td className="py-3.5 px-4 font-bold text-[#111827]">{role.name}</td>
                    <td className="py-3.5 px-4 text-center">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#073318] font-bold text-[12px]">
                        {role.totalUsers ?? role.employees?.length ?? 0}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-[12.5px] text-[#4B5563]">
                      {role.employees?.length
                        ? role.employees.map((e) => e.name).join(', ')
                        : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      {role.isActive ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[12px] font-bold">
                          <CheckCircle2 size={13} /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gray-100 text-gray-600 text-[12px] font-bold">
                          <XCircle size={13} /> Inactive
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openRole(role.roleKey, 'view')}
                          className="p-2 rounded-lg hover:bg-gray-100 text-gray-600 hover:text-[#073318] cursor-pointer"
                          title="View Role"
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openRole(role.roleKey, 'edit')}
                          className="p-2 rounded-lg hover:bg-emerald-50 text-gray-600 hover:text-[#073318] cursor-pointer"
                          title="Edit Role"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(role)}
                          className="p-2 rounded-lg hover:bg-red-50 text-gray-600 hover:text-red-600 cursor-pointer"
                          title="Delete Role"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {deleteTarget && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px]">
          <div className="bg-white rounded-[20px] p-6 max-w-sm w-full shadow-2xl border border-gray-100">
            <h3 className="text-[17px] font-bold text-[#111827] mb-2">Delete Software Role</h3>
            <p className="text-[13px] text-[#6B7280] mb-5">
              Remove role &quot;{deleteTarget.name}&quot;? Assigned employees will revert to default Staff designation.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="flex-1 h-[40px] border border-[#E5E7EB] rounded-[10px] text-[13px] font-bold text-[#374151] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteRole}
                className="flex-1 h-[40px] bg-red-600 hover:bg-red-700 text-white rounded-[10px] text-[13px] font-bold cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ErpRoleManageAccess;

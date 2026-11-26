import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FolderTree,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Search,
  X,
} from 'lucide-react';
import ScrollableTable from '../../../components/common/ScrollableTable';

const ACTION_COLUMNS = [
  { key: 'canAdd', label: 'Add' },
  { key: 'canEdit', label: 'Edit' },
  { key: 'canDelete', label: 'Delete' },
  { key: 'canView', label: 'View' },
  { key: 'canPrint', label: 'Print' },
  { key: 'canImport', label: 'Import' },
  { key: 'canExport', label: 'Export' },
];

const ACTION_KEYS = ACTION_COLUMNS.map((c) => c.key);

const DEFAULT_EXPANDED_KEYS = new Set([
  'REPORT',
  'REPORT_PURCHASE',
  'REPORT_SALES',
  'REPORT_FINANCIAL',
  'SETTINGS',
]);

const MatrixCheckbox = ({
  checked,
  indeterminate = false,
  onChange,
  ariaLabel,
  disabled = false,
}) => {
  const inputRef = useRef(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = Boolean(indeterminate);
    }
  }, [indeterminate]);

  return (
    <label
      className={`inline-flex items-center justify-center relative select-none ${
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
      }`}
    >
      <input
        ref={inputRef}
        type="checkbox"
        checked={Boolean(checked)}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-checked={indeterminate ? 'mixed' : Boolean(checked)}
        onChange={(e) => onChange && onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        className={`w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-offset-1 peer-focus-visible:ring-[#073318] ${
          indeterminate
            ? 'bg-[#073318]/85 border-[#073318] text-white shadow-xs'
            : checked
              ? 'bg-[#073318] border-[#073318] text-white shadow-xs'
              : 'bg-white border-[#D1D5DB] hover:border-[#073318] text-transparent'
        }`}
      >
        {indeterminate ? (
          <Minus size={12} strokeWidth={3} />
        ) : checked ? (
          <Check size={12} strokeWidth={3} />
        ) : null}
      </span>
    </label>
  );
};

const MatrixHeaderCheckbox = ({ checked, indeterminate, onChange, ariaLabel }) => {
  const inputRef = useRef(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = Boolean(indeterminate);
    }
  }, [indeterminate]);

  return (
    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
      <input
        ref={inputRef}
        type="checkbox"
        checked={Boolean(checked)}
        aria-label={ariaLabel}
        aria-checked={indeterminate ? 'mixed' : Boolean(checked)}
        onChange={(e) => onChange && onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        className={`w-[17px] h-[17px] rounded-[4px] border flex items-center justify-center transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-white/60 ${
          indeterminate
            ? 'bg-[#A3E635] border-[#A3E635] text-[#073318]'
            : checked
              ? 'bg-[#A3E635] border-[#A3E635] text-[#073318]'
              : 'bg-white/10 border-white/50 hover:border-white text-transparent'
        }`}
      >
        {indeterminate ? (
          <Minus size={11} strokeWidth={3.5} />
        ) : checked ? (
          <Check size={11} strokeWidth={3.5} />
        ) : null}
      </span>
      <span>SELECT ALL</span>
    </label>
  );
};

const PermissionMatrixTable = ({
  modulesTree = [],
  permissionMap = {},
  onChangePermissions,
  loading = false,
}) => {
  const [expandedIds, setExpandedIds] = useState({});
  const [moduleSearch, setModuleSearch] = useState('');

  // Collect all module nodes, parent->allDescendants, parent->leafDescendants
  const { allNodes, childrenByParentId, leafDescendantsByParentId, parentNodesBottomUp } =
    useMemo(() => {
      const flat = [];
      const childMap = new Map();
      const leafMap = new Map();
      const parents = [];

      const collectDescendants = (list) => {
        let allIds = [];
        let leafIds = [];
        for (const item of list) {
          allIds.push(item.id);
          if (item.children && item.children.length > 0) {
            const sub = collectDescendants(item.children);
            allIds = allIds.concat(sub.allIds);
            leafIds = leafIds.concat(sub.leafIds);
          } else {
            leafIds.push(item.id);
          }
        }
        return { allIds, leafIds };
      };

      const walk = (nodes) => {
        for (const node of nodes) {
          flat.push(node);
          if (node.children && node.children.length > 0) {
            parents.push(node);
            const { allIds, leafIds } = collectDescendants(node.children);
            childMap.set(node.id, allIds);
            leafMap.set(node.id, leafIds);
            walk(node.children);
          }
        }
      };

      walk(modulesTree);
      return {
        allNodes: flat,
        childrenByParentId: childMap,
        leafDescendantsByParentId: leafMap,
        parentNodesBottomUp: [...parents].reverse(),
      };
    }, [modulesTree]);

  const isNodeExpanded = (node) => {
    if (node.id in expandedIds) return expandedIds[node.id];
    return DEFAULT_EXPANDED_KEYS.has(node.moduleKey);
  };

  const toggleExpand = (node) => {
    const currentlyExpanded = isNodeExpanded(node);
    setExpandedIds((prev) => ({ ...prev, [node.id]: !currentlyExpanded }));
  };

  const isAllExpanded =
    parentNodesBottomUp.length > 0 &&
    parentNodesBottomUp.every((p) => isNodeExpanded(p));

  const toggleExpandAll = () => {
    const next = {};
    const targetVal = !isAllExpanded;
    for (const p of parentNodesBottomUp) next[p.id] = targetVal;
    setExpandedIds(next);
  };

  const getNodeFlags = (moduleId) => {
    return (
      permissionMap[moduleId] || {
        canAdd: false,
        canEdit: false,
        canDelete: false,
        canView: false,
        canPrint: false,
        canImport: false,
        canExport: false,
      }
    );
  };

  const applySmartRuleToFlags = (currentFlags, field, nextValue) => {
    const updated = { ...currentFlags, [field]: nextValue };
    if (field === 'canView' && !nextValue) {
      for (const k of ACTION_KEYS) {
        updated[k] = false;
      }
    } else if (field !== 'canView' && nextValue) {
      updated.canView = true;
    }
    return updated;
  };

  // Compute checkbox state using leaf descendants for hierarchical accuracy
  const getActionCellState = (node, actionKey) => {
    const leafIds = leafDescendantsByParentId.get(node.id);
    if (!leafIds || leafIds.length === 0) {
      const flags = getNodeFlags(node.id);
      return { checked: Boolean(flags[actionKey]), indeterminate: false };
    }

    const totalTrue = leafIds.filter((id) =>
      Boolean(getNodeFlags(id)[actionKey]),
    ).length;

    if (totalTrue === 0) return { checked: false, indeterminate: false };
    if (totalTrue === leafIds.length)
      return { checked: true, indeterminate: false };
    return { checked: false, indeterminate: true };
  };

  const getRowSelectAllState = (node) => {
    const leafIds = leafDescendantsByParentId.get(node.id);
    const targetIds = leafIds && leafIds.length > 0 ? leafIds : [node.id];

    let checkedCount = 0;
    const totalChecks = targetIds.length * ACTION_KEYS.length;

    for (const id of targetIds) {
      const flags = getNodeFlags(id);
      for (const k of ACTION_KEYS) {
        if (flags[k]) checkedCount++;
      }
    }

    if (checkedCount === 0) return { checked: false, indeterminate: false };
    if (checkedCount === totalChecks) return { checked: true, indeterminate: false };
    return { checked: false, indeterminate: true };
  };

  const masterSelectAllState = useMemo(() => {
    if (allNodes.length === 0) return { checked: false, indeterminate: false };
    const leafNodes = allNodes.filter((n) => !childrenByParentId.has(n.id));
    const target = leafNodes.length > 0 ? leafNodes : allNodes;

    let checkedCount = 0;
    const totalChecks = target.length * ACTION_KEYS.length;

    for (const node of target) {
      const flags = permissionMap[node.id] || {};
      for (const k of ACTION_KEYS) {
        if (flags[k]) checkedCount++;
      }
    }

    if (checkedCount === 0) return { checked: false, indeterminate: false };
    if (checkedCount === totalChecks) return { checked: true, indeterminate: false };
    return { checked: false, indeterminate: true };
  }, [allNodes, childrenByParentId, permissionMap]);

  const handleToggleMasterSelectAll = (nextChecked) => {
    const updatedMap = { ...permissionMap };
    for (const node of allNodes) {
      const nextRow = {};
      for (const k of ACTION_KEYS) {
        nextRow[k] = nextChecked;
      }
      updatedMap[node.id] = nextRow;
    }
    onChangePermissions(updatedMap);
  };

  const syncParentDerivedFlags = (draftMap, parentNode) => {
    const directChildIds = (parentNode.children || []).map((c) => c.id);
    if (directChildIds.length === 0) return;

    const synced = {};
    for (const k of ACTION_KEYS) {
      synced[k] = directChildIds.some((cid) => Boolean(draftMap[cid]?.[k]));
    }
    draftMap[parentNode.id] = synced;
  };

  const handleToggleCell = (node, actionKey, nextChecked) => {
    const updatedMap = { ...permissionMap };
    const descendantIds = childrenByParentId.get(node.id);

    if (descendantIds && descendantIds.length > 0) {
      for (const id of [node.id, ...descendantIds]) {
        updatedMap[id] = applySmartRuleToFlags(
          getNodeFlags(id),
          actionKey,
          nextChecked,
        );
      }
    } else {
      updatedMap[node.id] = applySmartRuleToFlags(
        getNodeFlags(node.id),
        actionKey,
        nextChecked,
      );
    }

    // Bottom-up sync ensures depth 2 -> depth 1 -> depth 0 parents rollup cleanly
    for (const pNode of parentNodesBottomUp) {
      syncParentDerivedFlags(updatedMap, pNode);
    }

    onChangePermissions(updatedMap);
  };

  const handleToggleRowSelectAll = (node, nextChecked) => {
    const updatedMap = { ...permissionMap };
    const descendantIds = childrenByParentId.get(node.id);
    const targetIds =
      descendantIds && descendantIds.length > 0
        ? [node.id, ...descendantIds]
        : [node.id];

    for (const id of targetIds) {
      const nextRow = {};
      for (const k of ACTION_KEYS) {
        nextRow[k] = nextChecked;
      }
      updatedMap[id] = nextRow;
    }

    for (const pNode of parentNodesBottomUp) {
      syncParentDerivedFlags(updatedMap, pNode);
    }

    onChangePermissions(updatedMap);
  };

  // Build visible flattened tree rows tracking ancestor continuity lines
  const visibleRows = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    const rows = [];

    const matchesOrHasMatchingDescendant = (node) => {
      if (!q) return true;
      if (node.moduleName.toLowerCase().includes(q)) return true;
      if (node.children && node.children.length > 0) {
        return node.children.some((c) => matchesOrHasMatchingDescendant(c));
      }
      return false;
    };

    const appendVisible = (nodes, depth = 0, ancestorGuides = []) => {
      const filtered = nodes.filter((n) => matchesOrHasMatchingDescendant(n));
      filtered.forEach((node, idx) => {
        const isLast = idx === filtered.length - 1;
        const hasChildren = Boolean(node.children && node.children.length > 0);
        const expanded = q
          ? true
          : node.id in expandedIds
            ? expandedIds[node.id]
            : DEFAULT_EXPANDED_KEYS.has(node.moduleKey);

        rows.push({
          node,
          depth,
          hasChildren,
          isExpanded: expanded,
          isLast,
          ancestorGuides,
        });

        if (hasChildren && expanded) {
          appendVisible(node.children, depth + 1, [...ancestorGuides, !isLast]);
        }
      });
    };

    appendVisible(modulesTree, 0, []);
    return rows;
  }, [modulesTree, expandedIds, moduleSearch]);

  return (
    <div className="mt-5 flex flex-col gap-3">
      {/* Matrix Controls Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="relative w-full sm:w-[280px]">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              placeholder="Filter modules or reports..."
              value={moduleSearch}
              onChange={(e) => setModuleSearch(e.target.value)}
              className="w-full h-[38px] bg-[#F9FAFB] border border-[#E5E7EB] rounded-[10px] pl-9 pr-8 text-[13px] font-medium text-[#111827] placeholder:text-gray-400 outline-none focus:bg-white focus:border-[#073318] transition-all"
            />
            {moduleSearch && (
              <button
                type="button"
                onClick={() => setModuleSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={toggleExpandAll}
            className="flex items-center gap-2 px-4 h-[38px] border border-[#E5E7EB] rounded-[10px] text-[13px] font-bold text-[#4B5563] hover:bg-gray-50 transition-all bg-white cursor-pointer"
          >
            {isAllExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            {isAllExpanded ? 'Collapse All' : 'Expand All'}
          </button>
        </div>
      </div>

      {/* Permission Matrix Table */}
      <div className="border border-[#E5E7EB] rounded-[16px] overflow-hidden bg-white shadow-xs">
        <ScrollableTable className="max-h-[480px] overflow-auto custom-scrollbar">
          <table className="master-table min-w-[940px] w-full">
            <thead className="sticky top-0 z-20">
              <tr className="bg-[#064E3B] text-white">
                <th className="min-w-[320px] px-4 text-left border-r border-white/10">
                  <div className="flex items-center gap-2">
                    <FolderTree size={14} className="text-[#A3E635]" />
                    <span>MODULES NAMES (HIERARCHY)</span>
                  </div>
                </th>
                <th className="w-[120px] text-center border-r border-white/10">
                  <div className="flex items-center justify-center">
                    <MatrixHeaderCheckbox
                      checked={masterSelectAllState.checked}
                      indeterminate={masterSelectAllState.indeterminate}
                      onChange={handleToggleMasterSelectAll}
                      ariaLabel="Select all permissions for all modules"
                    />
                  </div>
                </th>
                {ACTION_COLUMNS.map((col) => (
                  <th
                    key={col.key}
                    className="w-[88px] text-center border-r border-white/10 last:border-r-0"
                  >
                    <div className="text-center w-full">{col.label.toUpperCase()}</div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-[#F3F4F6]">
              {loading ? (
                Array.from({ length: 7 }).map((_, idx) => (
                  <tr key={`skeleton-${idx}`} className="animate-pulse">
                    <td className="px-4 py-3 border-r border-[#F3F4F6]">
                      <div className="h-4 w-48 bg-gray-200 rounded" />
                    </td>
                    {Array.from({ length: 8 }).map((__, cIdx) => (
                      <td
                        key={`skel-cell-${cIdx}`}
                        className="px-3 py-3 text-center border-r border-[#F3F4F6] last:border-r-0"
                      >
                        <div className="w-4 h-4 bg-gray-200 rounded mx-auto" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : visibleRows.length > 0 ? (
                visibleRows.map(
                  ({ node, depth, hasChildren, isExpanded, isLast, ancestorGuides }) => {
                    const rowSelectAll = getRowSelectAllState(node);
                    const rowBg =
                      depth === 0
                        ? hasChildren
                          ? 'bg-[#F4F7F5] hover:bg-emerald-50/60'
                          : 'bg-white hover:bg-[#F9FAFB]'
                        : depth === 1
                          ? hasChildren
                            ? 'bg-[#F8FAF8] hover:bg-emerald-50/40'
                            : 'bg-white hover:bg-[#F9FAFB]'
                          : 'bg-[#FCFDFC] hover:bg-emerald-50/30';

                    return (
                      <tr key={node.id} className={`transition-colors ${rowBg}`}>
                        {/* Hierarchy Module Name Cell (uses inner wrapper to avoid global.css !important td padding override) */}
                        <td className="border-r border-[#F3F4F6] relative">
                          <div className="flex items-stretch min-h-[30px] pl-2 pr-2">
                            {/* Visual Tree Guide Rails for each ancestor level */}
                            {depth > 0 && (
                              <div className="flex items-stretch shrink-0 select-none">
                                {ancestorGuides.slice(1).map((showLine, levelIdx) => (
                                  <div
                                    key={levelIdx}
                                    className="w-[24px] relative shrink-0"
                                  >
                                    {showLine && (
                                      <span className="absolute left-[11px] -top-2 -bottom-2 w-[1.5px] bg-[#073318]/20" />
                                    )}
                                  </div>
                                ))}

                                {/* Current Level Elbow / T-Connector */}
                                <div className="w-[26px] relative shrink-0">
                                  {/* Vertical connector part */}
                                  <span
                                    className={`absolute left-[11px] -top-2 w-[1.5px] bg-[#073318]/25 ${
                                      isLast ? 'bottom-1/2' : '-bottom-2'
                                    }`}
                                  />
                                  {/* Horizontal arm to child node */}
                                  <span className="absolute left-[11px] top-1/2 w-[13px] h-[1.5px] bg-[#073318]/25" />
                                </div>
                              </div>
                            )}

                            {/* Expand / Collapse Icon + Label + Badge */}
                            <div className="flex items-center gap-2 py-0.5 min-w-0 flex-1">
                              {hasChildren ? (
                                <button
                                  type="button"
                                  onClick={() => toggleExpand(node)}
                                  aria-label={
                                    isExpanded
                                      ? `Collapse ${node.moduleName}`
                                      : `Expand ${node.moduleName}`
                                  }
                                  className={`w-[22px] h-[22px] flex items-center justify-center rounded-[6px] border transition-colors shrink-0 cursor-pointer ${
                                    isExpanded
                                      ? 'bg-[#073318] border-[#073318] text-white shadow-2xs'
                                      : 'bg-white border-[#073318]/30 text-[#073318] hover:bg-[#073318] hover:text-white'
                                  }`}
                                >
                                  {isExpanded ? (
                                    <Minus size={12} strokeWidth={3} />
                                  ) : (
                                    <Plus size={12} strokeWidth={3} />
                                  )}
                                </button>
                              ) : (
                                <span
                                  className={`w-[22px] h-[22px] flex items-center justify-center shrink-0`}
                                >
                                  <span
                                    className={`rounded-full ${
                                      depth >= 2
                                        ? 'w-1.5 h-1.5 bg-[#059669]'
                                        : depth === 1
                                          ? 'w-2 h-2 bg-[#073318]/45'
                                          : 'w-2 h-2 bg-[#073318]/60'
                                    }`}
                                  />
                                </span>
                              )}

                              <span
                                onClick={() => hasChildren && toggleExpand(node)}
                                className={`truncate ${
                                  depth === 0 && hasChildren
                                    ? 'text-[13px] font-bold text-[#073318] cursor-pointer select-none'
                                    : depth > 0 && hasChildren
                                      ? 'text-[12.5px] font-bold text-[#111827] cursor-pointer select-none'
                                      : depth >= 2
                                        ? 'text-[12px] font-medium text-[#4B5563]'
                                        : 'text-[12.5px] font-semibold text-[#1F2937]'
                                }`}
                              >
                                {node.moduleName}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Row Select All Cell */}
                        <td className="border-r border-[#F3F4F6] text-center bg-[#F8FAF0]/40">
                          <div className="flex items-center justify-center">
                            <MatrixCheckbox
                              checked={rowSelectAll.checked}
                              indeterminate={rowSelectAll.indeterminate}
                              onChange={(checked) =>
                                handleToggleRowSelectAll(node, checked)
                              }
                              ariaLabel={`Select all permissions for ${node.moduleName}`}
                            />
                          </div>
                        </td>

                        {/* 7 Granular Action Checkboxes */}
                        {ACTION_COLUMNS.map((col) => {
                          const cellState = getActionCellState(node, col.key);
                          return (
                            <td
                              key={`${node.id}-${col.key}`}
                              className="border-r border-[#F3F4F6] last:border-r-0 text-center"
                            >
                              <div className="flex items-center justify-center">
                                <MatrixCheckbox
                                  checked={cellState.checked}
                                  indeterminate={cellState.indeterminate}
                                  onChange={(checked) =>
                                    handleToggleCell(node, col.key, checked)
                                  }
                                  ariaLabel={`${col.label} permission for ${node.moduleName}`}
                                />
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  },
                )
              ) : (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-gray-400">
                    No modules match &quot;{moduleSearch}&quot;
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ScrollableTable>
      </div>
    </div>
  );
};

export default PermissionMatrixTable;

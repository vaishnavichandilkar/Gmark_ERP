export const normalizeVerticalValue = (val) =>
    String(val || '').trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Checks whether an employee belongs to the given Vertical record
 * by matching normalized departmentName, prefix, or ID.
 */
export const doesEmployeeMatchVertical = (emp, vertical) => {
    if (!emp || !vertical) return false;
    const empDept = normalizeVerticalValue(emp.department);
    if (!empDept) return false;

    const targetName = normalizeVerticalValue(vertical.departmentName);
    const targetPrefix = normalizeVerticalValue(vertical.prefix);
    const targetId = String(vertical.id);

    return (
        empDept === targetName ||
        empDept === targetId ||
        (Boolean(targetPrefix) && empDept === targetPrefix)
    );
};

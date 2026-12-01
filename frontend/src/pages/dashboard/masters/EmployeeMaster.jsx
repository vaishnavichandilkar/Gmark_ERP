import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  RefreshCw,
  Upload,
  Download,
  ArrowLeft,
  ArrowRight,
  Eye,
  Edit3,
  Trash2,
  MoreVertical,
  UserCheck,
  X,
  FileText,
  FileSpreadsheet,
  ChevronsUpDown,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import toast from 'react-hot-toast';
import axiosInstance from '../../../services/axiosInstance';
import { API_BASE_URL } from '../../../config/api.config';
import ScrollableTable from '../../../components/common/ScrollableTable';
import CustomSelect from '../../../components/common/CustomSelect';
import * as XLSX from 'xlsx';
import ImportModal from './components/ImportModal';
import { getPortalBasePath } from '../../../utils/user';
import { useProductEntitlements } from '../../../hooks/useProductEntitlements';
import CmmsWorkspaceHost from '../cmms/CmmsWorkspaceHost';

const DEPARTMENTS = [
  'IT',
  'HR',
  'Sales',
  'Accounts',
  'Operations',
  'Quality',
  'Production',
  'Administration',
  'Maintenance',
  'Purchasing'
];

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];
const GENDERS = ['Male', 'Female', 'Other'];
const EMPLOYMENT_TYPES = ['On-roll', 'Contractual'];
const PAYMENT_MODES = ['Cash', 'Net Banking', 'Debit/Credit', 'Cheque', 'UPI'];
const SHIFT_TIMINGS = [
  'General Shift (9 AM - 6 PM)',
  'Morning Shift (6 AM - 3 PM)',
  'Evening Shift (2 PM - 11 PM)',
  'Night Shift (9 PM - 6 AM)'
];

const INITIAL_FORM = {
  name: '',
  address: '',
  mobileNo: '',
  department: '',
  personalEmail: '',
  companyEmail: '',
  shiftTiming: '',
  dateOfJoining: new Date().toISOString().split('T')[0],
  dob: '1995-01-01',
  bloodGroup: 'O+',
  designation: '',
  gender: 'Male',
  employmentType: 'On-roll',
  reportingToId: '',
  salaryAmount: '',
  paymentMode: 'Net Banking',

  // Emergency Contact
  emergencyName: '',
  emergencyMobile: '',

  // Documents
  aadhaarNo: '',
  aadhaarDocUrl: '',
  panNo: '',
  panDocUrl: '',
  esicNo: '',
  esicDocUrl: '',
  uanNo: '',
  uanDocUrl: '',

  // Bank Details
  bankName: '',
  accountNumber: '',
  ifscCode: '',
  branch: '',
};

const isAtLeast18YearsApart = (dobVal, dojVal) => {
  if (!dobVal || !dojVal) return true;
  const dob = new Date(dobVal);
  const doj = new Date(dojVal);
  if (Number.isNaN(dob.getTime()) || Number.isNaN(doj.getTime())) return true;
  let age = doj.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = doj.getUTCMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && doj.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= 18;
};

const ERP_MISSING_LABEL_MAP = {
  'Address': 'address',
  'Personal Email': 'personalEmail',
  'Company Email': 'companyEmail',
  'Official Email': 'companyEmail',
  'Mobile Number (10 digits)': 'mobileNo',
  'Salary Amount': 'salaryAmount',
  'Blood Group': 'bloodGroup',
  'Gender': 'gender',
  'Employment Type': 'employmentType',
  'Payment Mode': 'paymentMode',
  'Date of Birth': 'dob',
  'Date of Birth (18+ at joining)': 'dob',
  'Date of Joining': 'dateOfJoining',
  'Emergency Contact Name': 'emergencyName',
  'Emergency Contact Mobile': 'emergencyMobile',
  'Aadhaar Number': 'aadhaarNo',
  'PAN Number': 'panNo',
  'Bank Name': 'bankName',
  'Account Number': 'accountNumber',
  'IFSC Code': 'ifscCode',
  'Bank Branch': 'branch',
};

const EmployeeMaster = () => {
  const entitlements = useProductEntitlements();
  const isCmmsActive = entitlements.cmmsEnabled || entitlements.iotEnabled;

  if (!entitlements.erpEnabled && isCmmsActive) {
    return <CmmsWorkspaceHost initialPath="/master/employee" />;
  }

  return <ErpEmployeeMasterView isCmmsActive={isCmmsActive} />;
};

const ErpEmployeeMasterView = ({ isCmmsActive }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const [searchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState('GRID'); // 'GRID', 'ADD', 'EDIT', 'VIEW'
  const [employees, setEmployees] = useState([]);
  const [reportingList, setReportingList] = useState([]);
  const [deptOptions, setDeptOptions] = useState([]);
  const [shiftOptions, setShiftOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [nextCode, setNextCode] = useState('');
  const [selectedEmp, setSelectedEmp] = useState(null);
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [empForUser, setEmpForUser] = useState(null);
  const [userCreationSuccess, setUserCreationSuccess] = useState(null);
  const [addUserLoading, setAddUserLoading] = useState(false);

  const handleOpenAddUserModal = (emp) => {
    setEmpForUser(emp);
    setUserCreationSuccess(null);
    setShowAddUserModal(true);
  };

  const handleCreateUserAccount = async () => {
    if (!empForUser) return;
    try {
      setAddUserLoading(true);
      const res = await axiosInstance.post(`/masters/employee-master/${empForUser.id}/create-user`);
      setUserCreationSuccess(res.data);
      toast.success(res.data?.message || `User account created for ${empForUser.name}`);
      fetchEmployees();
    } catch (err) {
      console.error('Failed to create user account:', err);
      toast.error(err.response?.data?.message || 'Failed to create user account');
    } finally {
      setAddUserLoading(false);
    }
  };

  const currentUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch (e) {
      return {};
    }
  }, []);

  const defaultAdminLabel = useMemo(() => {
    const fn = [currentUser.first_name, currentUser.last_name].filter(Boolean).join(' ');
    const cn = currentUser.company_name || currentUser.companyName || currentUser.shopDetail?.company_name;
    const directName = currentUser.name || currentUser.fullName;
    const un = currentUser.username || currentUser.email?.split('@')[0];
    return directName || fn || cn || un || 'vaishnavi chandilkar';
  }, [currentUser]);

  // Column Filters
  const [columnFilters, setColumnFilters] = useState({
    code: '',
    name: '',
    department: '',
    designation: '',
    reportingTo: '',
    mobileNo: '',
    panNo: '',
    bankName: '',
    accountNumber: '',
    status: '',
  });
  const [showPendingOnly, setShowPendingOnly] = useState('all'); // 'all' | 'erp' | 'cmms'

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Form State
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [actionLoading, setActionLoading] = useState(false);

  const verticalOptions = useMemo(() => {
    const fromApi = Array.isArray(deptOptions)
      ? deptOptions.map(d => (typeof d === 'string' ? d : (d.departmentName || d.name || ''))).filter(Boolean)
      : [];
    if (formData?.department && !fromApi.includes(formData.department)) {
      return [...fromApi, formData.department];
    }
    return fromApi;
  }, [deptOptions, formData?.department]);

  const formattedShiftOptions = useMemo(() => {
    const fromApi = Array.isArray(shiftOptions)
      ? shiftOptions.map(s => {
          if (typeof s === 'string') return s;
          const name = s.shiftName || s.name || '';
          const times = [s.startTime, s.endTime].filter(Boolean).join(' - ');
          return times ? `${name} (${times})` : name;
        }).filter(Boolean)
      : [];
    if (formData?.shiftTiming && !fromApi.includes(formData.shiftTiming)) {
      return [...fromApi, formData.shiftTiming];
    }
    return fromApi;
  }, [shiftOptions, formData?.shiftTiming]);

  // File Upload State
  const [files, setFiles] = useState({
    aadhaarDoc: null,
    panDoc: null,
    esicDoc: null,
    uanDoc: null,
  });

  const exportRef = useRef(null);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setActiveDropdown(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      const res = await axiosInstance.get('/masters/employee-master', {
        params: { search: searchQuery, status: 'ALL' }
      });
      const empList = Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.data) ? res.data.data : (Array.isArray(res) ? res : []));
      setEmployees(empList);
    } catch (err) {
      console.error('Failed to fetch employees:', err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to load employee list';
      toast.error(errMsg);
      setEmployees([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchReportingList = async () => {
    try {
      const res = await axiosInstance.get('/masters/employee-master/reporting-list');
      const rList = Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.data) ? res.data.data : (Array.isArray(res) ? res : []));
      setReportingList(rList);
    } catch (err) {
      console.error('Failed to fetch reporting list:', err);
      setReportingList([]);
    }
  };

  const fetchDepartmentOptions = async () => {
    try {
      const res = await axiosInstance.get('/masters/department-master');
      const list = Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.data) ? res.data.data : (Array.isArray(res) ? res : []));
      setDeptOptions(list);
    } catch (err) {
      console.error('Failed to fetch department options:', err);
      setDeptOptions([]);
    }
  };

  const fetchShiftOptions = async () => {
    try {
      const res = await axiosInstance.get('/masters/shift-master');
      const list = Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.data) ? res.data.data : (Array.isArray(res) ? res : []));
      setShiftOptions(list);
    } catch (err) {
      console.error('Failed to fetch shift options:', err);
      setShiftOptions([]);
    }
  };

  const fetchNextCode = async () => {
    try {
      const res = await axiosInstance.get('/masters/employee-master/next-code');
      setNextCode(res.data?.employeeCode || res?.employeeCode || 'EMP-0001');
    } catch (err) {
      console.error('Failed to fetch next code:', err);
    }
  };

  useEffect(() => {
    fetchEmployees();
    fetchReportingList();
    fetchDepartmentOptions();
    fetchShiftOptions();
  }, []);

  const erpPendingEmployees = useMemo(
    () => (Array.isArray(employees) ? employees.filter((e) => e.erpProfileComplete === false) : []),
    [employees]
  );

  const cmmsPendingEmployees = useMemo(
    () => (isCmmsActive && Array.isArray(employees) ? employees.filter((e) => e.cmmsProfileComplete === false) : []),
    [employees, isCmmsActive]
  );

  const hasAnyPending = erpPendingEmployees.length > 0 || cmmsPendingEmployees.length > 0;
  const showProfileCol = isCmmsActive || hasAnyPending;

  const missingFieldKeys = useMemo(() => {
    const keys = new Set();
    if (!selectedEmp) return keys;
    (selectedEmp.missingErpFields || []).forEach((label) => {
      if (ERP_MISSING_LABEL_MAP[label]) keys.add(ERP_MISSING_LABEL_MAP[label]);
    });
    if (isCmmsActive) {
      (selectedEmp.missingCmmsFields || []).forEach((label) => {
        if (ERP_MISSING_LABEL_MAP[label]) keys.add(ERP_MISSING_LABEL_MAP[label]);
      });
    }
    return keys;
  }, [selectedEmp, isCmmsActive]);

  const isFieldPending = (fieldName) => viewMode === 'EDIT' && missingFieldKeys.has(fieldName);
  const pendingBorderCls = (fieldName) =>
    isFieldPending(fieldName) ? 'border-amber-400 bg-amber-50/40' : 'border-[#E5E7EB]';

  // Filtered & Paginated Table Data
  const filteredEmployees = useMemo(() => {
    let list = Array.isArray(employees) ? employees : [];

    if (showPendingOnly === 'erp') {
      list = list.filter((emp) => emp.erpProfileComplete === false);
    } else if (showPendingOnly === 'cmms') {
      list = list.filter((emp) => emp.cmmsProfileComplete === false);
    }

    Object.keys(columnFilters).forEach(key => {
      const val = columnFilters[key].toLowerCase().trim();
      if (val) {
        list = list.filter(emp => {
          let fieldVal = '';
          if (key === 'code') fieldVal = emp.employeeCode || '';
          else if (key === 'name') fieldVal = emp.name || '';
          else if (key === 'department') fieldVal = emp.department || '';
          else if (key === 'designation') fieldVal = emp.designation || '';
          else if (key === 'reportingTo') fieldVal = emp.reportingToName || '';
          else if (key === 'mobileNo') fieldVal = emp.mobileNo || '';
          else if (key === 'panNo') fieldVal = emp.panNo || '';
          else if (key === 'bankName') fieldVal = emp.bankName || '';
          else if (key === 'accountNumber') fieldVal = emp.accountNumber || '';
          else if (key === 'status') fieldVal = emp.status === 'INACTIVE' ? 'Inactive' : 'Active';
          return fieldVal.toLowerCase().includes(val);
        });
      }
    });

    return list;
  }, [employees, columnFilters, showPendingOnly]);

  const totalItems = filteredEmployees.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, totalItems);
  const currentData = filteredEmployees.slice(startIndex, endIndex);

  const handlePageChange = (page) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  };

  const handleRefresh = () => {
    fetchEmployees();
    toast.success('Data refreshed successfully');
  };

  const initializedPathRef = useRef('');

  const hydrateFormFromEmployee = (emp) => ({
    ...emp,
    dateOfJoining: emp.dateOfJoining ? new Date(emp.dateOfJoining).toISOString().split('T')[0] : '',
    dob: emp.dob ? new Date(emp.dob).toISOString().split('T')[0] : '',
    salaryAmount: emp.salaryAmount === 0 && emp.erpProfileComplete === false ? '' : (emp.salaryAmount ?? ''),
    reportingToId: emp.reportingToId || '',
  });

  useEffect(() => {
    const pathname = location.pathname;
    if (pathname.endsWith('/add')) {
      const defaultVert = searchParams.get('defaultVertical') || '';
      setViewMode('ADD');
      if (initializedPathRef.current !== pathname) {
        initializedPathRef.current = pathname;
        fetchNextCode();
        fetchReportingList();
        fetchDepartmentOptions();
        setFormData({ ...INITIAL_FORM, department: defaultVert });
        setFiles({ aadhaarDoc: null, panDoc: null, esicDoc: null, uanDoc: null });
        setSelectedEmp(null);
      }
    } else if (pathname.includes('/edit/') && id) {
      setViewMode('EDIT');
      const emp = employees.find((e) => String(e.id) === String(id));
      if (emp && initializedPathRef.current !== pathname) {
        initializedPathRef.current = pathname;
        setSelectedEmp(emp);
        setFormData(hydrateFormFromEmployee(emp));
      }
    } else if (pathname.includes('/view/') && id) {
      setViewMode('VIEW');
      const emp = employees.find((e) => String(e.id) === String(id));
      if (emp && initializedPathRef.current !== pathname) {
        initializedPathRef.current = pathname;
        setSelectedEmp(emp);
        setFormData(hydrateFormFromEmployee(emp));
      }
    } else {
      initializedPathRef.current = pathname;
      setViewMode('GRID');
      setSelectedEmp(null);
    }
  }, [location.pathname, id, employees, searchParams]);

  const handleOpenAdd = () => {
    fetchNextCode();
    fetchReportingList();
    fetchDepartmentOptions();
    const defaultVert = searchParams.get('defaultVertical') || '';
    setFormData({ ...INITIAL_FORM, department: defaultVert });
    setFiles({ aadhaarDoc: null, panDoc: null, esicDoc: null, uanDoc: null });
    setSelectedEmp(null);
    const returnTo = searchParams.get('returnTo') || searchParams.get('redirect');
    const returnParam = returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : '';
    navigate(`${getPortalBasePath(location.pathname)}/masters/employee-master/add${returnParam}`);
    setViewMode('ADD');
  };

  const handleOpenEdit = (emp, openDirectEdit = false) => {
    fetchReportingList();
    fetchDepartmentOptions();
    setSelectedEmp(emp);
    setFormData(hydrateFormFromEmployee(emp));
    setFiles({ aadhaarDoc: null, panDoc: null, esicDoc: null, uanDoc: null });
    navigate(`${getPortalBasePath(location.pathname)}/masters/employee-master/${openDirectEdit ? 'edit' : 'view'}/${emp.id}`);
  };

  const handleBack = () => {
    const returnTo = searchParams.get('returnTo') || searchParams.get('redirect');
    if (returnTo) {
      navigate(returnTo, { replace: true });
      return;
    }
    navigate(`${getPortalBasePath(location.pathname)}/masters/employee-master`);
    setViewMode('GRID');
  };

  const handleFileChange = (e, fieldName) => {
    const file = e.target.files[0];
    if (file) {
      setFiles(prev => ({ ...prev, [fieldName]: file }));
      toast.success(`${file.name} selected`);
    }
  };

  const handleClearFile = (fieldName, urlField) => {
    setFiles(prev => ({ ...prev, [fieldName]: null }));
    setFormData(prev => ({ ...prev, [urlField]: '' }));
  };

  const handleSaveEmployee = async (e) => {
    e.preventDefault();

    if (!formData.name?.trim()) return toast.error('Employee Name is required');
    if (!formData.address?.trim()) return toast.error('Address is required');
    if (!formData.mobileNo?.trim()) return toast.error('Mobile Number is required');
    if (!formData.department) return toast.error('Department is required');
    if (!formData.personalEmail?.trim()) return toast.error('Personal Email is required');
    if (!formData.dateOfJoining) return toast.error('Date of Joining is required');
    if (!formData.dob) return toast.error('Date of Birth is required');
    if (!formData.designation?.trim()) return toast.error('Designation is required');
    if (!formData.salaryAmount || Number(formData.salaryAmount) <= 0) {
      return toast.error('Salary Amount (> 0) is required');
    }

    if (formData.companyEmail?.trim() && formData.companyEmail.trim().toLowerCase() === formData.personalEmail.trim().toLowerCase()) {
      return toast.error('Company / Official Email must be different from Personal Email');
    }

    if (isCmmsActive) {
      if (!formData.companyEmail?.trim()) {
        return toast.error('Official / Company Email is required when CMMS is enabled');
      }
      if (!/^[6-9]\d{9}$/.test(formData.mobileNo.trim())) {
        return toast.error('Mobile Number must be a valid 10-digit Indian mobile number starting with 6-9 for CMMS');
      }
      if (!isAtLeast18YearsApart(formData.dob, formData.dateOfJoining)) {
        return toast.error('Employee must be at least 18 years old on the Date of Joining');
      }
    }

    if (!formData.emergencyName?.trim() || !formData.emergencyMobile?.trim()) {
      return toast.error('Emergency Contact Name & Mobile are required');
    }
    if (!formData.aadhaarNo?.trim()) return toast.error('Aadhaar Number is required');
    if (!formData.panNo?.trim()) return toast.error('PAN Number is required');
    if (!formData.bankName?.trim() || !formData.accountNumber?.trim() || !formData.ifscCode?.trim() || !formData.branch?.trim()) {
      return toast.error('All Bank Details (Bank Name, Account No, IFSC, Branch) are required');
    }

    try {
      setActionLoading(true);

      const EXCLUDED_FIELDS = [
        'id',
        'employeeCode',
        'userId',
        'status',
        'createdAt',
        'updatedAt',
        'reportingToName',
        'hasUserAccount',
        'reportingTo',
        'erpProfileComplete',
        'missingErpFields',
        'cmmsProfileComplete',
        'missingCmmsFields',
        'cmmsEmployeeId',
        'cmmsSyncedAt',
      ];

      const postData = new FormData();
      Object.keys(formData).forEach(key => {
        if (!EXCLUDED_FIELDS.includes(key) && formData[key] !== null && formData[key] !== undefined) {
          postData.append(key, formData[key]);
        }
      });

      if (files.aadhaarDoc) postData.append('aadhaarDoc', files.aadhaarDoc);
      if (files.panDoc) postData.append('panDoc', files.panDoc);
      if (files.esicDoc) postData.append('esicDoc', files.esicDoc);
      if (files.uanDoc) postData.append('uanDoc', files.uanDoc);

      const returnTo = searchParams.get('returnTo') || searchParams.get('redirect');

      if (viewMode === 'EDIT' && selectedEmp) {
        await axiosInstance.patch(`/masters/employee-master/${selectedEmp.id}`, postData);
        toast.success('Employee updated successfully');
        if (returnTo) {
          navigate(returnTo, { replace: true });
          return;
        }
      } else {
        const res = await axiosInstance.post('/masters/employee-master', postData);
        const createdEmp = res.data?.data || res.data || res;
        toast.success(`Employee created successfully! Form Code: ${createdEmp?.employeeCode || ''}`);

        const newId = createdEmp?.id;
        const newDept = createdEmp?.department || formData.department || '';
        if (returnTo) {
          if (newId) sessionStorage.setItem('newly_created_employee_id', String(newId));
          if (newDept) sessionStorage.setItem('newly_created_employee_vertical', String(newDept));
          const sep = returnTo.includes('?') ? '&' : '?';
          const redirectTarget = newId
            ? `${returnTo}${sep}newOwnerId=${newId}${newDept ? `&newOwnerVertical=${encodeURIComponent(newDept)}` : ''}`
            : returnTo;
          navigate(redirectTarget, { replace: true });
          return;
        }
      }

      navigate(`${getPortalBasePath(location.pathname)}/masters/employee-master`);
      setViewMode('GRID');
      fetchEmployees();
    } catch (err) {
      console.error('Failed to save employee:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to save employee record');
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleEmployeeStatus = async (emp) => {
    const nextStatus = emp.status === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE';
    try {
      setActionLoading(true);
      await axiosInstance.patch(`/masters/employee-master/${emp.id}/status`, {
        status: nextStatus
      });
      setEmployees(prev =>
        prev.map(item => (item.id === emp.id ? { ...item, status: nextStatus } : item))
      );
      toast.success(
        `Employee "${emp.name}" marked as ${nextStatus === 'ACTIVE' ? 'Active' : 'Inactive'}`
      );
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update employee status');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteEmployee = async (id, name) => {
    if (!window.confirm(`Are you sure you want to deactivate employee "${name}"?`)) return;

    try {
      setActionLoading(true);
      await axiosInstance.delete(`/masters/employee-master/${id}`);
      toast.success('Employee deactivated successfully');
      fetchEmployees();
    } catch (err) {
      toast.error('Failed to deactivate employee');
    } finally {
      setActionLoading(false);
    }
  };

  const handleExportExcel = () => {
    if (filteredEmployees.length === 0) return toast.error('No employee records to export');
    
    const exportData = filteredEmployees.map((emp, index) => ({
      'SR NO': index + 1,
      'EMPLOYEE CODE': emp.employeeCode,
      'EMPLOYEE NAME': emp.name,
      'DEPARTMENT': emp.department,
      'DESIGNATION': emp.designation,
      'REPORTING TO': emp.reportingToName || 'N/A',
      'CONTACT NO': emp.mobileNo,
      'PAN NO': emp.panNo,
      'BANK NAME': emp.bankName,
      'ACCOUNT NUMBER': emp.accountNumber,
      'IFSC CODE': emp.ifscCode,
      'BRANCH': emp.branch,
      'EMPLOYMENT TYPE': emp.employmentType,
      'SALARY (INR)': emp.salaryAmount,
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Employee Master');
    XLSX.writeFile(workbook, `Employee_Master_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast.success('Excel Exported Successfully');
  };

  return (
    <div className="flex flex-col relative w-full h-full font-['Plus_Jakarta_Sans'] text-[#111827]">
      {viewMode === 'GRID' ? (
        <>
          {/* Top Title & Header Action */}
          <div className="flex flex-row items-center justify-between gap-4 mb-4 md:mb-6">
            <h2 className="text-[20px] md:text-[24px] font-bold text-[#111827] tracking-tight">
              Employee Master
            </h2>

            <button
              onClick={handleOpenAdd}
              className="flex flex-row items-center justify-center gap-2 bg-[#073318] hover:bg-[#04200f] text-white px-6 h-[44px] rounded-[10px] text-[15px] font-bold transition-all shadow-sm active:scale-[0.98] shrink-0 whitespace-nowrap"
            >
              <Plus size={18} />
              Add Employee
            </button>
          </div>

          {hasAnyPending && (
            <div className="mb-4 rounded-[14px] border border-amber-200 bg-amber-50 px-5 py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3 shadow-sm">
              <div className="flex items-start gap-2.5 text-[13px] text-amber-900">
                <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Cross-Module Required Fields Pending: </span>
                  {erpPendingEmployees.length > 0 && (
                    <span>
                      <strong>{erpPendingEmployees.length}</strong> employee{erpPendingEmployees.length > 1 ? 's' : ''} synced from CMMS need ERP details.{' '}
                    </span>
                  )}
                  {cmmsPendingEmployees.length > 0 && (
                    <span>
                      <strong>{cmmsPendingEmployees.length}</strong> employee{cmmsPendingEmployees.length > 1 ? 's' : ''} need CMMS required details.
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {erpPendingEmployees.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowPendingOnly((prev) => (prev === 'erp' ? 'all' : 'erp'));
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-[8px] text-[12px] font-bold border transition-colors ${
                      showPendingOnly === 'erp'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-white text-amber-800 border-amber-300 hover:bg-amber-100'
                    }`}
                  >
                    {showPendingOnly === 'erp' ? 'Showing ERP Pending' : `ERP Pending (${erpPendingEmployees.length})`}
                  </button>
                )}
                {cmmsPendingEmployees.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowPendingOnly((prev) => (prev === 'cmms' ? 'all' : 'cmms'));
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-[8px] text-[12px] font-bold border transition-colors ${
                      showPendingOnly === 'cmms'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-white text-amber-800 border-amber-300 hover:bg-amber-100'
                    }`}
                  >
                    {showPendingOnly === 'cmms' ? 'Showing CMMS Pending' : `CMMS Pending (${cmmsPendingEmployees.length})`}
                  </button>
                )}
                {(erpPendingEmployees[0] || cmmsPendingEmployees[0]) && (
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(erpPendingEmployees[0] || cmmsPendingEmployees[0], true)}
                    className="px-3.5 py-1.5 rounded-[8px] text-[12px] font-bold bg-amber-600 hover:bg-amber-700 text-white transition-colors"
                  >
                    Complete Next Employee
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Master Table Container */}
          <div className={`master-table-container bg-white shadow-[0_4px_20px_rgba(0,0,0,0.03)] border border-[#E5E7EB] mb-8 rounded-[20px] min-h-[350px] ${activeDropdown ? "!overflow-visible" : "overflow-hidden"}`}>
            
            {/* Action Bar */}
            <div className="flex items-center justify-between p-6 border-b border-[#F3F4F6] bg-white gap-4 rounded-t-[20px]">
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
                    className="w-full h-[42px] bg-white border border-[#E5E7EB] rounded-[10px] pl-10 pr-10 text-[14px] text-[#111827] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm font-medium"
                  />
                  {searchQuery && (
                    <button 
                      onClick={() => { setSearchQuery(""); setCurrentPage(1); }} 
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>

                <button
                  className="flex-shrink-0 flex items-center justify-center w-[42px] h-[42px] border border-[#E5E7EB] text-[#4B5563] rounded-[10px] hover:bg-gray-50 transition-colors bg-white shadow-sm"
                  title="Refresh Data"
                  onClick={handleRefresh}
                >
                  <RefreshCw size={18} className={loading ? "animate-spin text-gray-400" : "text-gray-400"} />
                </button>
              </div>

              {/* Import & Export Controls */}
              <div className="flex items-center gap-3" ref={exportRef}>
                <button
                  onClick={() => setIsImportModalOpen(true)}
                  className="flex items-center gap-2 px-4 h-[42px] border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#4B5563] hover:bg-gray-50 transition-all duration-200 bg-white shadow-sm"
                >
                  <Download size={18} />
                  Import
                </button>

                <div className="relative">
                  <button 
                    onClick={() => setIsExportOpen(!isExportOpen)} 
                    className={`flex items-center gap-2 px-4 h-[42px] border rounded-[10px] text-[14px] font-bold transition-all ${
                      isExportOpen ? "border-[#073318] text-[#073318]" : "border-[#E5E7EB] text-[#4B5563] hover:bg-gray-50"
                    }`}
                  >
                    <Upload size={18} />
                    Export
                  </button>
                  {isExportOpen && (
                    <div className="absolute top-full right-0 mt-2 w-[160px] bg-white border border-gray-100 rounded-[12px] shadow-xl z-50 py-2 animate-in fade-in duration-200">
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

            {/* Scrollable Table */}
            <ScrollableTable className="master-table-wrapper min-h-[300px]">
              <table className="master-table min-w-[1300px]">
                <thead>
                  <tr>
                    <th className="border-r border-white/10 text-center w-16">SR</th>
                    <th className="border-r border-white/10 w-28">
                      <div className="flex items-center gap-2">
                        CODE <ChevronsUpDown size={14} className="opacity-70" />
                      </div>
                    </th>
                    <th className="border-r border-white/10">
                      <div className="flex items-center gap-2">
                        EMPLOYEE NAME <ChevronsUpDown size={14} className="opacity-70" />
                      </div>
                    </th>
                    <th className="border-r border-white/10">
                      <div className="flex items-center gap-2">
                        VERTICAL <ChevronsUpDown size={14} className="opacity-70" />
                      </div>
                    </th>
                    <th className="border-r border-white/10">
                      <div className="flex items-center gap-2">
                        DESIGNATION <ChevronsUpDown size={14} className="opacity-70" />
                      </div>
                    </th>
                    <th className="border-r border-white/10">
                      <div className="flex items-center gap-2">
                        REPORTING TO <ChevronsUpDown size={14} className="opacity-70" />
                      </div>
                    </th>
                    <th className="border-r border-white/10">
                      <div className="flex items-center gap-2">
                        CONTACT NO. <ChevronsUpDown size={14} className="opacity-70" />
                      </div>
                    </th>
                    <th className="border-r border-white/10">
                      <div className="flex items-center gap-2">
                        PAN NO. <ChevronsUpDown size={14} className="opacity-70" />
                      </div>
                    </th>
                    <th className="border-r border-white/10">
                      <div className="flex items-center gap-2">
                        BANK NAME <ChevronsUpDown size={14} className="opacity-70" />
                      </div>
                    </th>
                    <th className="border-r border-white/10">
                      <div className="flex items-center gap-2">
                        A/C NUMBER <ChevronsUpDown size={14} className="opacity-70" />
                      </div>
                    </th>
                    <th className="border-r border-white/10">
                      <div className="flex items-center gap-2">
                        STATUS <ChevronsUpDown size={14} className="opacity-70" />
                      </div>
                    </th>
                    {showProfileCol && (
                      <th className="border-r border-white/10">
                        <div className="flex items-center gap-2">
                          PROFILE
                        </div>
                      </th>
                    )}
                    <th className="text-center w-24">
                      ACTION
                    </th>
                  </tr>

                  {/* Header Row 2: Search Filters */}
                  <tr className="bg-[#0b543f]">
                    <th className="px-2 py-2 border-r border-white/10 text-center"></th>
                    <th className="px-2 py-2 border-r border-white/10">
                      <input
                        type="text"
                        placeholder="Code..."
                        value={columnFilters.code}
                        onChange={(e) => setColumnFilters(prev => ({ ...prev, code: e.target.value }))}
                        className="w-full min-w-[70px] px-2 py-1 text-[12px] bg-white/10 text-white placeholder-white/40 border border-white/20 rounded focus:outline-none focus:bg-white/20 focus:border-white/50 transition-all font-medium"
                      />
                    </th>
                    <th className="px-2 py-2 border-r border-white/10">
                      <input
                        type="text"
                        placeholder="Name..."
                        value={columnFilters.name}
                        onChange={(e) => setColumnFilters(prev => ({ ...prev, name: e.target.value }))}
                        className="w-full min-w-[100px] px-2 py-1 text-[12px] bg-white/10 text-white placeholder-white/40 border border-white/20 rounded focus:outline-none focus:bg-white/20 focus:border-white/50 transition-all font-medium"
                      />
                    </th>
                    <th className="px-2 py-2 border-r border-white/10">
                      <input
                        type="text"
                        placeholder="Vertical..."
                        value={columnFilters.department}
                        onChange={(e) => setColumnFilters(prev => ({ ...prev, department: e.target.value }))}
                        className="w-full min-w-[70px] px-2 py-1 text-[12px] bg-white/10 text-white placeholder-white/40 border border-white/20 rounded focus:outline-none focus:bg-white/20 focus:border-white/50 transition-all font-medium"
                      />
                    </th>
                    <th className="px-2 py-2 border-r border-white/10">
                      <input
                        type="text"
                        placeholder="Designation..."
                        value={columnFilters.designation}
                        onChange={(e) => setColumnFilters(prev => ({ ...prev, designation: e.target.value }))}
                        className="w-full min-w-[90px] px-2 py-1 text-[12px] bg-white/10 text-white placeholder-white/40 border border-white/20 rounded focus:outline-none focus:bg-white/20 focus:border-white/50 transition-all font-medium"
                      />
                    </th>
                    <th className="px-2 py-2 border-r border-white/10">
                      <input
                        type="text"
                        placeholder="Manager..."
                        value={columnFilters.reportingTo}
                        onChange={(e) => setColumnFilters(prev => ({ ...prev, reportingTo: e.target.value }))}
                        className="w-full min-w-[90px] px-2 py-1 text-[12px] bg-white/10 text-white placeholder-white/40 border border-white/20 rounded focus:outline-none focus:bg-white/20 focus:border-white/50 transition-all font-medium"
                      />
                    </th>
                    <th className="px-2 py-2 border-r border-white/10">
                      <input
                        type="text"
                        placeholder="Mobile..."
                        value={columnFilters.mobileNo}
                        onChange={(e) => setColumnFilters(prev => ({ ...prev, mobileNo: e.target.value }))}
                        className="w-full min-w-[85px] px-2 py-1 text-[12px] bg-white/10 text-white placeholder-white/40 border border-white/20 rounded focus:outline-none focus:bg-white/20 focus:border-white/50 transition-all font-medium"
                      />
                    </th>
                    <th className="px-2 py-2 border-r border-white/10">
                      <input
                        type="text"
                        placeholder="PAN..."
                        value={columnFilters.panNo}
                        onChange={(e) => setColumnFilters(prev => ({ ...prev, panNo: e.target.value }))}
                        className="w-full min-w-[80px] px-2 py-1 text-[12px] bg-white/10 text-white placeholder-white/40 border border-white/20 rounded focus:outline-none focus:bg-white/20 focus:border-white/50 transition-all font-medium"
                      />
                    </th>
                    <th className="px-2 py-2 border-r border-white/10">
                      <input
                        type="text"
                        placeholder="Bank..."
                        value={columnFilters.bankName}
                        onChange={(e) => setColumnFilters(prev => ({ ...prev, bankName: e.target.value }))}
                        className="w-full min-w-[85px] px-2 py-1 text-[12px] bg-white/10 text-white placeholder-white/40 border border-white/20 rounded focus:outline-none focus:bg-white/20 focus:border-white/50 transition-all font-medium"
                      />
                    </th>
                    <th className="px-2 py-2 border-r border-white/10">
                      <input
                        type="text"
                        placeholder="A/C No..."
                        value={columnFilters.accountNumber}
                        onChange={(e) => setColumnFilters(prev => ({ ...prev, accountNumber: e.target.value }))}
                        className="w-full min-w-[90px] px-2 py-1 text-[12px] bg-white/10 text-white placeholder-white/40 border border-white/20 rounded focus:outline-none focus:bg-white/20 focus:border-white/50 transition-all font-medium"
                      />
                    </th>
                    <th className="px-2 py-2 border-r border-white/10">
                      <input
                        type="text"
                        placeholder="Status..."
                        value={columnFilters.status}
                        onChange={(e) => setColumnFilters(prev => ({ ...prev, status: e.target.value }))}
                        className="w-full min-w-[85px] px-2 py-1 text-[12px] bg-white/10 text-white placeholder-white/40 border border-white/20 rounded focus:outline-none focus:bg-white/20 focus:border-white/50 transition-all font-medium"
                      />
                    </th>
                    {showProfileCol && (
                      <th className="px-2 py-2 border-r border-white/10">
                        <select
                          value={showPendingOnly}
                          onChange={(e) => {
                            setShowPendingOnly(e.target.value);
                            setCurrentPage(1);
                          }}
                          className="w-full min-w-[95px] px-2 py-1 text-[12px] bg-[#073318] text-white border border-white/20 rounded focus:outline-none focus:border-white/50 font-medium"
                        >
                          <option value="all">All</option>
                          <option value="erp">ERP Pending</option>
                          {isCmmsActive && <option value="cmms">CMMS Pending</option>}
                        </select>
                      </th>
                    )}
                    <th className="px-2 py-2 text-center"></th>
                  </tr>
                </thead>

                <tbody className="text-[14px] text-[#111827]">
                  {loading ? (
                    <tr>
                      <td colSpan={showProfileCol ? 13 : 12} className="px-6 py-16 text-center">
                        <div className="flex flex-col items-center gap-3">
                          <div className="w-8 h-8 border-4 border-[#073318]/10 border-t-[#073318] rounded-full animate-spin"></div>
                          <span className="text-gray-400 font-medium">Loading employees...</span>
                        </div>
                      </td>
                    </tr>
                  ) : currentData.length > 0 ? (
                    currentData.map((emp, index) => (
                      <tr key={emp.id} className="hover:bg-[#F9FAFB] transition-colors">
                        <td className="text-center font-bold text-[#6B7280] border-r border-[#F3F4F6]">
                          {startIndex + index + 1}
                        </td>
                        <td className="font-bold text-[#073318] border-r border-[#F3F4F6]">
                          {emp.employeeCode}
                        </td>
                        <td className="font-bold text-[#111827] border-r border-[#F3F4F6]">
                          {emp.name}
                        </td>
                        <td className="border-r border-[#F3F4F6]">
                          <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-md font-bold text-[11px]">
                            {emp.department}
                          </span>
                        </td>
                        <td className="font-semibold text-[#111827] border-r border-[#F3F4F6]">
                          {emp.designation}
                        </td>
                        <td className="text-[#4B5563] border-r border-[#F3F4F6]">
                          {emp.reportingToName || 'N/A'}
                        </td>
                        <td className="font-medium text-[#111827] border-r border-[#F3F4F6]">
                          {emp.mobileNo}
                        </td>
                        <td className="font-mono text-[#374151] border-r border-[#F3F4F6]">
                          {emp.panNo}
                        </td>
                        <td className="text-[#111827] border-r border-[#F3F4F6]">
                          {emp.bankName}
                        </td>
                        <td className="font-mono text-[#374151] border-r border-[#F3F4F6]">
                          {emp.accountNumber}
                        </td>
                        <td className="border-r border-[#F3F4F6]">
                          <div
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[13px] font-bold ${
                              emp.status !== 'INACTIVE'
                                ? 'bg-[#ECFDF5] text-[#059669]'
                                : 'bg-[#FEF2F2] text-[#DC2626]'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                emp.status !== 'INACTIVE' ? 'bg-[#059669]' : 'bg-[#DC2626]'
                              }`}
                            ></span>
                            {emp.status !== 'INACTIVE' ? 'Active' : 'Inactive'}
                          </div>
                        </td>
                        {showProfileCol && (
                          <td className="border-r border-[#F3F4F6]">
                            {emp.erpProfileComplete === false ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenEdit(emp, true);
                                }}
                                title={`Missing ERP fields: ${(emp.missingErpFields || []).join(', ')}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-bold bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-200 transition-colors cursor-pointer"
                              >
                                <AlertTriangle size={12} />
                                ERP Pending
                              </button>
                            ) : isCmmsActive && emp.cmmsProfileComplete === false ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenEdit(emp, true);
                                }}
                                title={`Missing CMMS fields: ${(emp.missingCmmsFields || []).join(', ')}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-bold bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-200 transition-colors cursor-pointer"
                              >
                                <AlertTriangle size={12} />
                                CMMS Pending
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-bold bg-emerald-50 text-emerald-700">
                                <CheckCircle2 size={12} />
                                Complete
                              </span>
                            )}
                          </td>
                        )}
                        <td 
                          className={`text-center relative ${activeDropdown === emp.id ? "z-[100]" : ""}`}
                          ref={activeDropdown === emp.id ? dropdownRef : null}
                        >
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveDropdown(activeDropdown === emp.id ? null : emp.id);
                            }}
                            className={`p-2 rounded-lg transition-all ${
                              activeDropdown === emp.id
                                ? 'bg-gray-100 text-[#111827]'
                                : 'text-gray-400 hover:bg-gray-100 hover:text-[#111827]'
                            }`}
                          >
                            <MoreVertical size={20} />
                          </button>

                          {activeDropdown === emp.id && (
                            <div
                              className={`absolute right-4 w-max min-w-[170px] bg-white border border-gray-100 rounded-[14px] shadow-[0_10px_40px_rgba(0,0,0,0.15)] z-[110] py-2 animate-in fade-in zoom-in-95 duration-200 text-left ${
                                (index > 0 && (currentData.length <= 2 || index >= currentData.length - 2))
                                  ? "bottom-0 mb-2"
                                  : "top-0 mt-2"
                              }`}
                            >
                              {(emp.erpProfileComplete === false || (isCmmsActive && emp.cmmsProfileComplete === false)) && (
                                <>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenEdit(emp, true);
                                      setActiveDropdown(null);
                                    }}
                                    className="w-full px-5 py-3 flex items-center gap-3 text-[14px] text-amber-700 hover:bg-amber-50 transition-colors whitespace-nowrap font-bold"
                                  >
                                    <AlertTriangle size={18} className="text-amber-600" />
                                    Complete Pending Fields
                                  </button>
                                  <div className="h-[1px] bg-[#F3F4F6] mx-2 my-1" />
                                </>
                              )}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenEdit(emp);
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
                                  handleToggleEmployeeStatus(emp);
                                  setActiveDropdown(null);
                                }}
                                className="w-full px-5 py-3 flex items-center gap-3 text-[14px] text-gray-700 hover:bg-[#F9FAFB] hover:text-[#073318] transition-colors whitespace-nowrap font-bold"
                              >
                                <CheckCircle2 size={18} className={emp.status !== 'INACTIVE' ? 'text-gray-400' : 'text-[#073318]'} />
                                {emp.status !== 'INACTIVE' ? 'Inactive' : 'Active'}
                              </button>

                              <div className="h-[1px] bg-[#F3F4F6] mx-2 my-1" />

                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenAddUserModal(emp);
                                  setActiveDropdown(null);
                                }}
                                className="w-full px-5 py-3 flex items-center gap-3 text-[14px] text-emerald-800 hover:bg-emerald-50 transition-colors whitespace-nowrap font-bold"
                              >
                                <UserCheck size={18} className="text-emerald-700" />
                                {emp.hasUserAccount ? 'Update User' : 'Add User'}
                              </button>

                              <div className="h-[1px] bg-[#F3F4F6] mx-2 my-1" />

                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteEmployee(emp.id, emp.name);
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
                      <td colSpan="12" className="px-6 py-16 text-center text-gray-400 font-medium">
                        No employees found matching your criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </ScrollableTable>

            {/* Pagination Toolbar */}
            <div className="flex flex-row items-center justify-between px-4 sm:px-6 py-4 border-t border-[#F3F4F6] bg-white gap-4 w-full">
              <div className="flex items-center gap-2 text-[13px] text-[#6B7280] font-medium">
                <span>Show</span>
                <CustomSelect 
                  value={itemsPerPage}
                  onChange={(val) => {
                    setItemsPerPage(val);
                    setCurrentPage(1);
                  }}
                  options={[5, 10, 15, 20, 50]}
                  menuPlacement="top"
                />
                <span>per page</span>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-[#6B7280] text-[13px] font-medium whitespace-nowrap">
                  {totalItems > 0 ? `${startIndex + 1}–${endIndex} of ${totalItems}` : `0-0 of 0`}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handlePageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                    className="w-8 h-8 flex items-center justify-center text-[#6B7280] hover:bg-gray-50 hover:text-[#111827] disabled:opacity-30 disabled:cursor-not-allowed transition-all rounded-lg"
                  >
                    <ArrowLeft size={16} />
                  </button>
                  <button
                    onClick={() => handlePageChange(currentPage + 1)}
                    disabled={currentPage === totalPages || totalPages === 0}
                    className="w-8 h-8 flex items-center justify-center text-[#6B7280] hover:bg-gray-50 hover:text-[#111827] disabled:opacity-30 disabled:cursor-not-allowed transition-all rounded-lg"
                  >
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : (
        /* Form View */
        <div className="flex flex-col w-full animate-in fade-in duration-300">
          <div className="bg-white rounded-[12px] border border-[#E5E7EB] shadow-sm flex flex-col w-full relative">
            <div className="flex border-b border-[#E5E7EB] px-6 py-4 items-center justify-between bg-white rounded-t-[12px]">
              <div className="flex items-center gap-3">
                <h2 className="text-[18px] md:text-[20px] font-bold text-[#111827]">
                  {viewMode === 'ADD' && 'Add Employee'}
                  {viewMode === 'EDIT' && `Edit Employee: ${formData.name}`}
                  {viewMode === 'VIEW' && `Employee Details: ${formData.name}`}
                </h2>

                <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 rounded-md text-[12px] font-mono font-extrabold">
                  {viewMode === 'ADD' ? (nextCode || 'EMP-AUTO') : formData.employeeCode}
                </span>
              </div>

              <div className="flex items-center gap-3">
                {viewMode === 'VIEW' && (
                  <button
                    type="button"
                    onClick={() => setViewMode('EDIT')}
                    className="flex items-center justify-center h-[40px] px-6 bg-[#073318] hover:bg-[#04200f] text-white rounded-[10px] text-[14px] font-bold transition-all shadow-sm active:scale-95"
                  >
                    Edit Employee
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleBack}
                  className="flex items-center justify-center h-[40px] px-6 border border-[#E5E7EB] text-[#4B5563] rounded-[8px] text-[14px] font-bold hover:bg-gray-50 transition-all bg-white shadow-sm active:scale-95"
                >
                  <ArrowLeft size={16} className="mr-2" />
                  Back
                </button>
              </div>
            </div>

            <div className="p-6 md:p-8">
              {selectedEmp &&
                (selectedEmp.erpProfileComplete === false ||
                  (isCmmsActive && selectedEmp.cmmsProfileComplete === false)) && (
                  <div className="mb-6 p-4 rounded-[12px] border border-amber-300 bg-amber-50 flex items-start gap-3">
                    <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                    <div className="text-[13px] text-amber-900 space-y-1">
                      <p className="font-bold">Complete Required Employee Fields</p>
                      {selectedEmp.erpProfileComplete === false &&
                        Array.isArray(selectedEmp.missingErpFields) &&
                        selectedEmp.missingErpFields.length > 0 && (
                          <p>
                            <span className="font-semibold">Missing ERP fields: </span>
                            {selectedEmp.missingErpFields.join(', ')}
                          </p>
                        )}
                      {isCmmsActive &&
                        selectedEmp.cmmsProfileComplete === false &&
                        Array.isArray(selectedEmp.missingCmmsFields) &&
                        selectedEmp.missingCmmsFields.length > 0 && (
                          <p>
                            <span className="font-semibold">Missing CMMS fields: </span>
                            {selectedEmp.missingCmmsFields.join(', ')}
                          </p>
                        )}
                    </div>
                  </div>
                )}

              <form onSubmit={handleSaveEmployee} className="flex flex-col gap-8">
                {/* Section A */}
                <div className="flex flex-col gap-4">
                  <h3 className="text-[14px] font-bold text-[#073318] uppercase tracking-wider pb-2 border-b border-[#E5E7EB] flex items-center gap-2">
                    <UserCheck size={18} className="text-[#15803D]" />
                    Section A: Employee Personal &amp; Professional Details
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Full Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        disabled={viewMode === 'VIEW'}
                        placeholder="Enter full employee name"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        className="w-full h-[42px] px-4 bg-white border border-[#E5E7EB] rounded-[10px] text-[14px] font-medium text-[#111827] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm disabled:bg-gray-50"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Physical Address <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        disabled={viewMode === 'VIEW'}
                        placeholder="Enter complete physical address"
                        value={formData.address}
                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                        className={`w-full h-[42px] px-4 bg-white border ${pendingBorderCls('address')} rounded-[10px] text-[14px] font-medium text-[#111827] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm disabled:bg-gray-50`}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Mobile No <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        disabled={viewMode === 'VIEW'}
                        placeholder="Enter 10-digit mobile number"
                        value={formData.mobileNo}
                        onChange={(e) => setFormData({ ...formData, mobileNo: e.target.value })}
                        className={`w-full h-[42px] px-4 bg-white border ${pendingBorderCls('mobileNo')} rounded-[10px] text-[14px] font-medium text-[#111827] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm disabled:bg-gray-50`}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Vertical <span className="text-red-500">*</span>
                      </label>
                      <select
                        required
                        disabled={viewMode === 'VIEW'}
                        value={formData.department}
                        onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                        className="w-full h-[42px] px-4 bg-white border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#111827] outline-none focus:border-[#073318] transition-all shadow-sm disabled:bg-gray-50"
                      >
                        <option value="">-- Select Vertical --</option>
                        {verticalOptions.map((vName) => (
                          <option key={vName} value={vName}>
                            {vName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Personal Email <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        disabled={viewMode === 'VIEW'}
                        placeholder="Enter personal email address"
                        value={formData.personalEmail}
                        onChange={(e) => setFormData({ ...formData, personalEmail: e.target.value })}
                        className={`w-full h-[42px] px-4 bg-white border ${pendingBorderCls('personalEmail')} rounded-[10px] text-[14px] font-medium text-[#111827] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm disabled:bg-gray-50`}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Company Email{' '}
                        {isCmmsActive ? (
                          <span className="text-red-500">*</span>
                        ) : (
                          <span className="text-gray-400 font-normal ml-1">(Optional)</span>
                        )}
                      </label>
                      <input
                        type="email"
                        required={isCmmsActive}
                        disabled={viewMode === 'VIEW'}
                        placeholder="e.g. employee@company.com"
                        value={formData.companyEmail}
                        onChange={(e) => setFormData({ ...formData, companyEmail: e.target.value })}
                        className={`w-full h-[42px] px-4 bg-white border ${pendingBorderCls('companyEmail')} rounded-[10px] text-[14px] font-medium text-[#111827] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm disabled:bg-gray-50`}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">Shift Timing</label>
                      <select
                        disabled={viewMode === 'VIEW'}
                        value={formData.shiftTiming}
                        onChange={(e) => setFormData({ ...formData, shiftTiming: e.target.value })}
                        className="w-full h-[42px] px-4 bg-white border border-[#E5E7EB] rounded-[10px] text-[14px] font-medium text-[#111827] outline-none focus:border-[#073318] transition-all shadow-sm disabled:bg-gray-50"
                      >
                        <option value="">Select Shift Timing</option>
                        {formattedShiftOptions.map(shift => (
                          <option key={shift} value={shift}>{shift}</option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Date of Joining <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="date"
                        required
                        disabled={viewMode === 'VIEW'}
                        value={formData.dateOfJoining}
                        onChange={(e) => setFormData({ ...formData, dateOfJoining: e.target.value })}
                        className="w-full h-[42px] px-4 bg-white border border-[#E5E7EB] rounded-[10px] text-[14px] font-medium text-[#111827] outline-none focus:border-[#073318] transition-all shadow-sm disabled:bg-gray-50"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Date of Birth (DOB) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="date"
                        required
                        disabled={viewMode === 'VIEW'}
                        value={formData.dob}
                        onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                        className={`w-full h-[42px] px-4 bg-white border ${pendingBorderCls('dob')} rounded-[10px] text-[14px] font-medium text-[#111827] outline-none focus:border-[#073318] transition-all shadow-sm disabled:bg-gray-50`}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Blood Group <span className="text-red-500">*</span>
                      </label>
                      <select
                        required
                        disabled={viewMode === 'VIEW'}
                        value={formData.bloodGroup}
                        onChange={(e) => setFormData({ ...formData, bloodGroup: e.target.value })}
                        className="w-full h-[42px] px-4 bg-white border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#111827] outline-none focus:border-[#073318] transition-all shadow-sm disabled:bg-gray-50"
                      >
                        {BLOOD_GROUPS.map(bg => (
                          <option key={bg} value={bg}>{bg}</option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Designation <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        disabled={viewMode === 'VIEW'}
                        placeholder="Enter designation (e.g. Senior Software Engineer)"
                        value={formData.designation}
                        onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                        className="w-full h-[42px] px-4 bg-white border border-[#E5E7EB] rounded-[10px] text-[14px] font-medium text-[#111827] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm disabled:bg-gray-50"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Gender <span className="text-red-500">*</span>
                      </label>
                      <select
                        required
                        disabled={viewMode === 'VIEW'}
                        value={formData.gender}
                        onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                        className="w-full h-[42px] px-4 bg-white border border-[#E5E7EB] rounded-[10px] text-[14px] font-medium text-[#111827] outline-none focus:border-[#073318] transition-all shadow-sm disabled:bg-gray-50"
                      >
                        {GENDERS.map(g => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Employment Type <span className="text-red-500">*</span>
                      </label>
                      <select
                        required
                        disabled={viewMode === 'VIEW'}
                        value={formData.employmentType}
                        onChange={(e) => setFormData({ ...formData, employmentType: e.target.value })}
                        className="w-full h-[42px] px-4 bg-white border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#111827] outline-none focus:border-[#073318] transition-all shadow-sm disabled:bg-gray-50"
                      >
                        {EMPLOYMENT_TYPES.map(type => (
                          <option key={type} value={type}>{type}</option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Reporting To{' '}
                        {isCmmsActive ? (
                          <span className="text-gray-400 font-normal ml-1">(Optional)</span>
                        ) : (
                          <span className="text-red-500">*</span>
                        )}
                      </label>
                      <select
                        disabled={viewMode === 'VIEW'}
                        value={formData.reportingToId || ''}
                        onChange={(e) => setFormData({ ...formData, reportingToId: e.target.value })}
                        className="w-full h-[42px] px-4 bg-white border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#111827] outline-none focus:border-[#073318] transition-all shadow-sm disabled:bg-gray-50"
                      >
                        {reportingList.length > 0 ? (
                          reportingList.map((emp, index) => (
                            <option key={emp.id ?? `admin-${index}`} value={emp.id ?? ''}>
                              {emp.name}{emp.designation ? ` (${emp.designation})` : ''}
                            </option>
                          ))
                        ) : (
                          <option value="">{defaultAdminLabel}</option>
                        )}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Salary Amount (INR) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        required
                        min={0}
                        disabled={viewMode === 'VIEW'}
                        placeholder="Enter whole number monthly salary"
                        value={formData.salaryAmount}
                        onChange={(e) => setFormData({ ...formData, salaryAmount: e.target.value })}
                        className={`w-full h-[42px] px-4 bg-white border ${pendingBorderCls('salaryAmount')} rounded-[10px] text-[14px] font-mono font-bold text-[#111827] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm disabled:bg-gray-50`}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Payment Mode <span className="text-red-500">*</span>
                      </label>
                      <select
                        required
                        disabled={viewMode === 'VIEW'}
                        value={formData.paymentMode}
                        onChange={(e) => setFormData({ ...formData, paymentMode: e.target.value })}
                        className="w-full h-[42px] px-4 bg-white border border-[#E5E7EB] rounded-[10px] text-[14px] font-bold text-[#111827] outline-none focus:border-[#073318] transition-all shadow-sm disabled:bg-gray-50"
                      >
                        {PAYMENT_MODES.map(mode => (
                          <option key={mode} value={mode}>{mode}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Section B */}
                <div className="flex flex-col gap-4">
                  <h3 className="text-[14px] font-bold text-[#073318] uppercase tracking-wider pb-2 border-b border-[#E5E7EB] flex items-center gap-2">
                    Section B: Emergency Contact
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Emergency Contact Person Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        disabled={viewMode === 'VIEW'}
                        placeholder="Enter contact person name"
                        value={formData.emergencyName}
                        onChange={(e) => setFormData({ ...formData, emergencyName: e.target.value })}
                        className={`w-full h-[42px] px-4 bg-white border ${pendingBorderCls('emergencyName')} rounded-[10px] text-[14px] font-medium text-[#111827] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm disabled:bg-gray-50`}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Emergency Contact Mobile No <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        disabled={viewMode === 'VIEW'}
                        placeholder="Enter emergency mobile number"
                        value={formData.emergencyMobile}
                        onChange={(e) => setFormData({ ...formData, emergencyMobile: e.target.value })}
                        className={`w-full h-[42px] px-4 bg-white border ${pendingBorderCls('emergencyMobile')} rounded-[10px] text-[14px] font-medium text-[#111827] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm disabled:bg-gray-50`}
                      />
                    </div>
                  </div>
                </div>

                {/* Section C */}
                <div className="flex flex-col gap-4">
                  <h3 className="text-[14px] font-bold text-[#073318] uppercase tracking-wider pb-2 border-b border-[#E5E7EB] flex items-center gap-2">
                    Section C: Verification Documents Management
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5">
                    {/* Aadhaar */}
                    <div className="bg-[#F9FAFB] p-4 rounded-[12px] border border-[#E5E7EB] flex flex-col gap-3">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Aadhaar No <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        disabled={viewMode === 'VIEW'}
                        placeholder="Enter 12-digit Aadhaar Number"
                        value={formData.aadhaarNo}
                        onChange={(e) => setFormData({ ...formData, aadhaarNo: e.target.value })}
                        className={`w-full h-[42px] px-4 bg-white border ${pendingBorderCls('aadhaarNo')} rounded-[10px] text-[14px] font-mono outline-none focus:border-[#073318] shadow-sm`}
                      />

                      <div className="flex items-center gap-2 pt-1">
                        {viewMode !== 'VIEW' && (
                          <label className="px-4 py-2 bg-[#073318] text-white rounded-[8px] font-bold text-[13px] cursor-pointer hover:bg-[#04200f] transition-colors flex items-center gap-1.5 shadow-sm">
                            <Upload size={14} /> Choose File
                            <input
                              type="file"
                              className="hidden"
                              onChange={(e) => handleFileChange(e, 'aadhaarDoc')}
                            />
                          </label>
                        )}

                        {files.aadhaarDoc ? (
                          <span className="text-[12px] text-emerald-700 font-bold truncate">{files.aadhaarDoc.name}</span>
                        ) : formData.aadhaarDocUrl ? (
                          <span className="text-[12px] text-emerald-700 font-bold">Document Uploaded</span>
                        ) : (
                          <span className="text-[12px] text-gray-400">No file chosen</span>
                        )}

                        {(formData.aadhaarDocUrl || files.aadhaarDoc) && (
                          <div className="flex items-center gap-1 ml-auto">
                            <button
                              type="button"
                              onClick={() => window.open(formData.aadhaarDocUrl, '_blank')}
                              className="px-3 py-1 bg-slate-200 text-slate-800 rounded font-bold text-[12px] hover:bg-slate-300"
                            >
                              View
                            </button>
                            {viewMode !== 'VIEW' && (
                              <button
                                type="button"
                                onClick={() => handleClearFile('aadhaarDoc', 'aadhaarDocUrl')}
                                className="px-3 py-1 bg-rose-100 text-rose-700 rounded font-bold text-[12px] hover:bg-rose-200"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* PAN */}
                    <div className="bg-[#F9FAFB] p-4 rounded-[12px] border border-[#E5E7EB] flex flex-col gap-3">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        PAN No <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        disabled={viewMode === 'VIEW'}
                        placeholder="Enter 10-digit PAN Number"
                        value={formData.panNo}
                        onChange={(e) => setFormData({ ...formData, panNo: e.target.value.toUpperCase() })}
                        className={`w-full h-[42px] px-4 bg-white border ${pendingBorderCls('panNo')} rounded-[10px] text-[14px] font-mono outline-none focus:border-[#073318] shadow-sm uppercase`}
                      />

                      <div className="flex items-center gap-2 pt-1">
                        {viewMode !== 'VIEW' && (
                          <label className="px-4 py-2 bg-[#073318] text-white rounded-[8px] font-bold text-[13px] cursor-pointer hover:bg-[#04200f] transition-colors flex items-center gap-1.5 shadow-sm">
                            <Upload size={14} /> Choose File
                            <input
                              type="file"
                              className="hidden"
                              onChange={(e) => handleFileChange(e, 'panDoc')}
                            />
                          </label>
                        )}

                        {files.panDoc ? (
                          <span className="text-[12px] text-emerald-700 font-bold truncate">{files.panDoc.name}</span>
                        ) : formData.panDocUrl ? (
                          <span className="text-[12px] text-emerald-700 font-bold">Document Uploaded</span>
                        ) : (
                          <span className="text-[12px] text-gray-400">No file chosen</span>
                        )}

                        {(formData.panDocUrl || files.panDoc) && (
                          <div className="flex items-center gap-1 ml-auto">
                            <button
                              type="button"
                              onClick={() => window.open(formData.panDocUrl, '_blank')}
                              className="px-3 py-1 bg-slate-200 text-slate-800 rounded font-bold text-[12px] hover:bg-slate-300"
                            >
                              View
                            </button>
                            {viewMode !== 'VIEW' && (
                              <button
                                type="button"
                                onClick={() => handleClearFile('panDoc', 'panDocUrl')}
                                className="px-3 py-1 bg-rose-100 text-rose-700 rounded font-bold text-[12px] hover:bg-rose-200"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* ESIC */}
                    <div className="bg-[#F9FAFB] p-4 rounded-[12px] border border-[#E5E7EB] flex flex-col gap-3">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        ESIC Number <span className="text-gray-400 font-normal ml-1">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        disabled={viewMode === 'VIEW'}
                        placeholder="Enter ESIC registration number"
                        value={formData.esicNo}
                        onChange={(e) => setFormData({ ...formData, esicNo: e.target.value })}
                        className="w-full h-[42px] px-4 bg-white border border-[#E5E7EB] rounded-[10px] text-[14px] font-mono outline-none focus:border-[#073318] shadow-sm"
                      />

                      <div className="flex items-center gap-2 pt-1">
                        {viewMode !== 'VIEW' && (
                          <label className="px-4 py-2 bg-[#073318] text-white rounded-[8px] font-bold text-[13px] cursor-pointer hover:bg-[#04200f] transition-colors flex items-center gap-1.5 shadow-sm">
                            <Upload size={14} /> Choose File
                            <input
                              type="file"
                              className="hidden"
                              onChange={(e) => handleFileChange(e, 'esicDoc')}
                            />
                          </label>
                        )}

                        {files.esicDoc ? (
                          <span className="text-[12px] text-emerald-700 font-bold truncate">{files.esicDoc.name}</span>
                        ) : formData.esicDocUrl ? (
                          <span className="text-[12px] text-emerald-700 font-bold">Document Uploaded</span>
                        ) : (
                          <span className="text-[12px] text-gray-400">No file chosen</span>
                        )}

                        {(formData.esicDocUrl || files.esicDoc) && (
                          <div className="flex items-center gap-1 ml-auto">
                            <button
                              type="button"
                              onClick={() => window.open(formData.esicDocUrl, '_blank')}
                              className="px-3 py-1 bg-slate-200 text-slate-800 rounded font-bold text-[12px] hover:bg-slate-300"
                            >
                              View
                            </button>
                            {viewMode !== 'VIEW' && (
                              <button
                                type="button"
                                onClick={() => handleClearFile('esicDoc', 'esicDocUrl')}
                                className="px-3 py-1 bg-rose-100 text-rose-700 rounded font-bold text-[12px] hover:bg-rose-200"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* UAN */}
                    <div className="bg-[#F9FAFB] p-4 rounded-[12px] border border-[#E5E7EB] flex flex-col gap-3">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        UAN Number <span className="text-gray-400 font-normal ml-1">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        disabled={viewMode === 'VIEW'}
                        placeholder="Enter UAN PF number"
                        value={formData.uanNo}
                        onChange={(e) => setFormData({ ...formData, uanNo: e.target.value })}
                        className="w-full h-[42px] px-4 bg-white border border-[#E5E7EB] rounded-[10px] text-[14px] font-mono outline-none focus:border-[#073318] shadow-sm"
                      />

                      <div className="flex items-center gap-2 pt-1">
                        {viewMode !== 'VIEW' && (
                          <label className="px-4 py-2 bg-[#073318] text-white rounded-[8px] font-bold text-[13px] cursor-pointer hover:bg-[#04200f] transition-colors flex items-center gap-1.5 shadow-sm">
                            <Upload size={14} /> Choose File
                            <input
                              type="file"
                              className="hidden"
                              onChange={(e) => handleFileChange(e, 'uanDoc')}
                            />
                          </label>
                        )}

                        {files.uanDoc ? (
                          <span className="text-[12px] text-emerald-700 font-bold truncate">{files.uanDoc.name}</span>
                        ) : formData.uanDocUrl ? (
                          <span className="text-[12px] text-emerald-700 font-bold">Document Uploaded</span>
                        ) : (
                          <span className="text-[12px] text-gray-400">No file chosen</span>
                        )}

                        {(formData.uanDocUrl || files.uanDoc) && (
                          <div className="flex items-center gap-1 ml-auto">
                            <button
                              type="button"
                              onClick={() => window.open(formData.uanDocUrl, '_blank')}
                              className="px-3 py-1 bg-slate-200 text-slate-800 rounded font-bold text-[12px] hover:bg-slate-300"
                            >
                              View
                            </button>
                            {viewMode !== 'VIEW' && (
                              <button
                                type="button"
                                onClick={() => handleClearFile('uanDoc', 'uanDocUrl')}
                                className="px-3 py-1 bg-rose-100 text-rose-700 rounded font-bold text-[12px] hover:bg-rose-200"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section D */}
                <div className="flex flex-col gap-4">
                  <h3 className="text-[14px] font-bold text-[#073318] uppercase tracking-wider pb-2 border-b border-[#E5E7EB] flex items-center gap-2">
                    Section D: Bank Details
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Bank Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        disabled={viewMode === 'VIEW'}
                        placeholder="Enter bank name"
                        value={formData.bankName}
                        onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                        className={`w-full h-[42px] px-4 bg-white border ${pendingBorderCls('bankName')} rounded-[10px] text-[14px] font-medium text-[#111827] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm disabled:bg-gray-50`}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        A/C Number <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        disabled={viewMode === 'VIEW'}
                        placeholder="Enter bank account number"
                        value={formData.accountNumber}
                        onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
                        className={`w-full h-[42px] px-4 bg-white border ${pendingBorderCls('accountNumber')} rounded-[10px] text-[14px] font-mono font-bold text-[#111827] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm disabled:bg-gray-50`}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        IFSC Code <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        disabled={viewMode === 'VIEW'}
                        placeholder="e.g. HDFC0001234"
                        value={formData.ifscCode}
                        onChange={(e) => setFormData({ ...formData, ifscCode: e.target.value.toUpperCase() })}
                        className={`w-full h-[42px] px-4 bg-white border ${pendingBorderCls('ifscCode')} rounded-[10px] text-[14px] font-mono font-bold text-[#111827] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm disabled:bg-gray-50 uppercase`}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold text-[#4B5563]">
                        Branch <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        disabled={viewMode === 'VIEW'}
                        placeholder="Enter bank branch name"
                        value={formData.branch}
                        onChange={(e) => setFormData({ ...formData, branch: e.target.value })}
                        className={`w-full h-[42px] px-4 bg-white border ${pendingBorderCls('branch')} rounded-[10px] text-[14px] font-medium text-[#111827] outline-none focus:border-[#073318] transition-all placeholder:text-gray-400 shadow-sm disabled:bg-gray-50`}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-6 border-t border-[#E5E7EB] mt-4">
                  <button
                    type="button"
                    onClick={handleBack}
                    className="px-6 h-[40px] border border-[#E5E7EB] text-[#4B5563] rounded-[8px] text-[14px] font-bold hover:bg-gray-50 transition-all bg-white shadow-sm"
                  >
                    {viewMode === 'VIEW' ? 'Close' : 'Cancel'}
                  </button>

                  {viewMode !== 'VIEW' && (
                    <button
                      type="submit"
                      disabled={actionLoading}
                      className="px-8 h-[40px] bg-[#073318] hover:bg-[#04200f] text-white rounded-[8px] text-[14px] font-bold transition-all shadow-sm active:scale-95"
                    >
                      {actionLoading ? 'Saving...' : (viewMode === 'EDIT' ? 'Update Employee' : 'Save Employee')}
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Import Modal */}
      {isImportModalOpen && (
        <ImportModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          sampleFileName="Employee_Master_Sample.xlsx"
          sampleHeaders={[
            'Full Name', 'Address', 'Mobile No', 'Department', 'Personal Email', 
            'Company Email', 'Date of Joining (YYYY-MM-DD)', 'Date of Birth (YYYY-MM-DD)', 
            'Blood Group', 'Designation', 'Gender', 'Employment Type', 'Salary Amount', 
            'Payment Mode', 'Emergency Name', 'Emergency Mobile', 'Aadhaar No', 'PAN No',
            'Bank Name', 'Account Number', 'IFSC Code', 'Branch'
          ]}
          onImport={async (file) => {
            try {
              const reader = new FileReader();
              reader.onload = async (e) => {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const sheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[sheetName];
                const json = XLSX.utils.sheet_to_json(worksheet);

                let count = 0;
                for (const row of json) {
                  const name = row['Full Name'] || row['name'];
                  if (name) {
                    const formDataObj = new FormData();
                    formDataObj.append('name', String(name).trim());
                    formDataObj.append('address', row['Address'] || 'N/A');
                    formDataObj.append('mobileNo', String(row['Mobile No'] || '0000000000'));
                    formDataObj.append('department', row['Department'] || 'General');
                    formDataObj.append('personalEmail', row['Personal Email'] || 'employee@gmark.com');
                    if (row['Company Email']) formDataObj.append('companyEmail', row['Company Email']);
                    formDataObj.append('dateOfJoining', row['Date of Joining (YYYY-MM-DD)'] || new Date().toISOString().split('T')[0]);
                    formDataObj.append('dob', row['Date of Birth (YYYY-MM-DD)'] || '1995-01-01');
                    formDataObj.append('bloodGroup', row['Blood Group'] || 'O+');
                    formDataObj.append('designation', row['Designation'] || 'Staff');
                    formDataObj.append('gender', row['Gender'] || 'Male');
                    formDataObj.append('employmentType', row['Employment Type'] || 'On-roll');
                    formDataObj.append('salaryAmount', row['Salary Amount'] || 0);
                    formDataObj.append('paymentMode', row['Payment Mode'] || 'Net Banking');
                    formDataObj.append('emergencyName', row['Emergency Name'] || 'Contact');
                    formDataObj.append('emergencyMobile', String(row['Emergency Mobile'] || '0000000000'));
                    formDataObj.append('aadhaarNo', String(row['Aadhaar No'] || '000000000000'));
                    formDataObj.append('panNo', String(row['PAN No'] || 'ABCDE1234F'));
                    formDataObj.append('bankName', row['Bank Name'] || 'Bank');
                    formDataObj.append('accountNumber', String(row['Account Number'] || '0000000000'));
                    formDataObj.append('ifscCode', row['IFSC Code'] || 'IFSC0001');
                    formDataObj.append('branch', row['Branch'] || 'Main');

                    await axiosInstance.post('/masters/employee-master', formDataObj, {
                      headers: {
                        'Content-Type': 'multipart/form-data',
                      }
                    });
                    count++;
                  }
                }
                toast.success(`Successfully imported ${count} Employees`);
                fetchEmployees();
                setIsImportModalOpen(false);
              };
              reader.readAsArrayBuffer(file);
            } catch (err) {
              console.error('Import failed:', err);
              toast.error('Failed to import Employees');
            }
          }}
        />
      )}

      {/* Add User Access Modal */}
      {showAddUserModal && empForUser && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-gray-100 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-emerald-100 text-emerald-800 rounded-xl">
                  <UserCheck size={24} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900">Add User Access</h3>
                  <p className="text-xs text-gray-500 font-medium">Create system login for employee</p>
                </div>
              </div>
              <button 
                onClick={() => { setShowAddUserModal(false); setEmpForUser(null); setUserCreationSuccess(null); }}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg"
              >
                <X size={20} />
              </button>
            </div>

            {!userCreationSuccess ? (
              <div className="flex flex-col gap-4">
                <p className="text-xs text-gray-600 leading-relaxed">
                  Generating a user account will allow <strong className="text-gray-900 font-bold">{empForUser.name}</strong> to log into the system with full module access.
                </p>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col gap-2.5 text-xs font-medium">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-500">Employee Code / Username:</span>
                    <span className="font-mono font-bold text-gray-900 bg-white px-2.5 py-1 rounded border border-gray-200">{empForUser.employeeCode}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-gray-500">Default Password:</span>
                    <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200">password</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-gray-500">Access Level:</span>
                    <span className="font-bold text-slate-800 bg-slate-200/70 px-2 py-0.5 rounded text-[11px]">Full Access (Can see all)</span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    onClick={() => { setShowAddUserModal(false); setEmpForUser(null); }}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-xs transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleCreateUserAccount}
                    disabled={addUserLoading}
                    className="px-5 py-2 bg-[#073318] hover:bg-[#04200f] text-white rounded-xl font-bold text-xs transition-colors shadow-md flex items-center gap-2"
                  >
                    {addUserLoading ? (
                      <>
                        <RefreshCw size={14} className="animate-spin" />
                        Creating...
                      </>
                    ) : (
                      'Create User Account'
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs">
                    <UserCheck size={16} />
                    <span>User Account Ready!</span>
                  </div>
                  <p className="text-[12px] text-emerald-700 font-medium">
                    Employee can now log in using the credentials below:
                  </p>
                  <div className="mt-1 bg-white p-3 rounded-lg border border-emerald-200 flex flex-col gap-1.5 text-xs">
                    <div><span className="text-gray-500 font-medium">Username:</span> <strong className="font-mono text-gray-900">{userCreationSuccess.username}</strong></div>
                    <div><span className="text-gray-500 font-medium">Password:</span> <strong className="font-mono text-emerald-700">password</strong></div>
                    <div><span className="text-gray-500 font-medium">Permissions:</span> <span className="text-slate-700 font-bold">Full Access (All Modules)</span></div>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    onClick={() => { setShowAddUserModal(false); setEmpForUser(null); setUserCreationSuccess(null); }}
                    className="px-5 py-2 bg-[#073318] hover:bg-[#04200f] text-white rounded-xl font-bold text-xs shadow-sm"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default EmployeeMaster;

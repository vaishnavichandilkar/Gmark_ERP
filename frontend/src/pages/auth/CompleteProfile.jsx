import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthLayout from '../../layout/auth/AuthLayout';
import { CheckCircle2, Building2, User, Phone, Mail, MapPin, FileText, ChevronDown, Loader2 } from 'lucide-react';
import { completeProfileApi, getProfileApi } from '../../services/authService';
import { getPincodeInfoApi } from '../../services/onboardingService';
import { getRoleHomePath } from '../../utils/user';
import toast from 'react-hot-toast';

const CustomInput = ({
  label,
  type = 'text',
  value,
  onChange,
  onBlur,
  placeholder,
  name,
  select,
  children,
  className = '',
  prefix,
  suffix,
  error,
  optional,
  ...rest
}) => {
  return (
    <div className={`flex flex-col w-full ${className}`}>
      {label && (
        <label className="text-[14px] text-[#374151] mb-1.5 font-['Plus_Jakarta_Sans'] font-semibold block">
          {label} {optional ? <span className="text-[#9CA3AF] font-normal">(Optional)</span> : <span className="text-red-500">*</span>}
        </label>
      )}
      <div className="relative w-full flex items-center">
        {select ? (
          <>
            <select
              name={name}
              value={value}
              onChange={onChange}
              onBlur={onBlur}
              className={`w-full h-[50px] px-[16px] text-[15px] border ${error ? 'border-red-500 focus:ring-red-500/20' : 'border-[#D1D5DB] focus:border-[#073318] focus:ring-[#073318]'
                } rounded-[10px] outline-none bg-[#FFFFFF] font-['Plus_Jakarta_Sans'] appearance-none transition-all duration-200 focus:ring-2 ${!value ? 'text-[#6B7280]' : 'text-[#111827]'
                }`}
              {...rest}
            >
              {children}
            </select>
            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-[#6B7280]">
              <ChevronDown size={18} />
            </div>
          </>
        ) : (
          <div className={`relative flex items-center w-full h-[50px] border ${error ? 'border-red-500 ring-1 ring-red-500/20' : 'border-[#D1D5DB] focus-within:border-[#073318] focus-within:ring-2 focus-within:ring-[#073318]/20'
            } rounded-[10px] bg-[#FFFFFF] transition-all duration-200 overflow-hidden`}>
            {prefix && (
              <div className="pl-3.5 pr-2 flex items-center h-full text-[#6B7280] shrink-0">
                {prefix}
              </div>
            )}
            <input
              type={type}
              name={name}
              value={value}
              onChange={onChange}
              onBlur={onBlur}
              placeholder={placeholder}
              className={`flex-1 w-full h-full font-['Plus_Jakarta_Sans'] placeholder:text-[#9CA3AF] text-[#111827] outline-none bg-transparent ${prefix ? 'px-2' : 'px-4'
                } ${suffix ? 'pr-10' : ''} text-[15px] ${rest.readOnly ? 'bg-gray-100 cursor-not-allowed opacity-80' : ''}`}
              {...rest}
            />
            {suffix && (
              <div className="absolute right-3 flex items-center text-[#6B7280]">
                {suffix}
              </div>
            )}
          </div>
        )}
      </div>
      {error && (
        <div className="mt-1.5 text-red-500 text-[12px] font-medium animate-in fade-in slide-in-from-top-1 duration-200">
          {error}
        </div>
      )}
    </div>
  );
};

const CompleteProfile = () => {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    shopName: '',
    address: '',
    village: '',
    pinCode: '',
    district: '',
    state: '',
    gstNumber: '',
    panNumber: '',
  });

  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [postalOptions, setPostalOptions] = useState([]);

  // Fetch initial Admin user details
  useEffect(() => {
    const fetchUser = async () => {
      try {
        const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
        let profile = storedUser;

        try {
          const fresh = await getProfileApi();
          if (fresh) profile = { ...profile, ...fresh };
        } catch (e) {
          console.warn('Could not fetch remote profile:', e);
        }

        // If profile is already completed, redirect to reports
        if (profile.isProfileCompleted) {
          navigate(getRoleHomePath(), { replace: true });
          return;
        }

        const fullName = profile.name || [profile.firstName, profile.lastName].filter(Boolean).join(' ');

        setFormData(prev => ({
          ...prev,
          name: fullName || '',
          phone: profile.phone || '',
          email: profile.email || '',
          shopName: profile.shopDetail?.shopName || '',
          address: profile.shopDetail?.address && profile.shopDetail?.address !== 'Registered Address' ? profile.shopDetail.address : '',
          village: profile.shopDetail?.village || '',
          pinCode: profile.shopDetail?.pinCode && profile.shopDetail?.pinCode !== '000000' ? profile.shopDetail.pinCode : '',
          district: profile.shopDetail?.district && profile.shopDetail?.district !== 'Default District' ? profile.shopDetail.district : '',
          state: profile.shopDetail?.state && profile.shopDetail?.state !== 'Default State' ? profile.shopDetail.state : '',
          gstNumber: profile.gstNumber || '',
        }));
      } catch (err) {
        console.error('Error fetching admin data:', err);
      } finally {
        setInitialLoading(false);
      }
    };

    fetchUser();
  }, [navigate]);

  // Handle Input Changes
  const handleChange = (e) => {
    const { name, value } = e.target;
    let newValue = value;

    if (name === 'gstNumber') {
      newValue = value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
      // Auto-extract PAN from GST if valid length
      if (newValue.length >= 12) {
        const extractedPan = newValue.substring(2, 12);
        setFormData(prev => ({ ...prev, gstNumber: newValue, panNumber: extractedPan }));
        if (fieldErrors[name]) setFieldErrors(prev => ({ ...prev, [name]: '', panNumber: '' }));
        return;
      }
    }

    if (name === 'panNumber') {
      newValue = value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    }

    if (name === 'pinCode') {
      newValue = value.replace(/\D/g, '').slice(0, 6);
      if (newValue.length === 6) {
        lookupPincode(newValue);
      }
    }

    setFormData(prev => ({ ...prev, [name]: newValue }));
    if (fieldErrors[name]) {
      setFieldErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  // Pincode auto-lookup
  const lookupPincode = async (pincode) => {
    try {
      setPincodeLoading(true);
      const data = await getPincodeInfoApi(pincode);
      if (data && data.success && data.data) {
        const info = data.data;
        setFormData(prev => ({
          ...prev,
          state: info.state || prev.state,
          district: info.district || prev.district,
        }));
        if (Array.isArray(info.areas) && info.areas.length > 0) {
          setPostalOptions(info.areas);
        }
      }
    } catch (err) {
      console.warn('Pincode lookup error:', err);
    } finally {
      setPincodeLoading(false);
    }
  };

  // Form Validation
  const validateForm = () => {
    const errors = {};
    if (!formData.name.trim()) errors.name = 'Full Name is required.';
    if (!formData.phone.trim()) {
      errors.phone = 'Phone number is required.';
    } else if (!/^[6-9]\d{9}$/.test(formData.phone.trim())) {
      errors.phone = 'Enter a valid 10-digit mobile number.';
    }

    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errors.email = 'Enter a valid email address.';
    }

    if (!formData.shopName.trim()) {
      errors.shopName = 'Business or Shop name is required.';
    }

    if (!formData.address.trim()) {
      errors.address = 'Business address is required.';
    }

    if (!formData.pinCode.trim()) {
      errors.pinCode = 'Pincode is required.';
    } else if (formData.pinCode.trim().length !== 6) {
      errors.pinCode = 'Pincode must be 6 digits.';
    }

    if (!formData.district.trim()) errors.district = 'District is required.';
    if (!formData.state.trim()) errors.state = 'State is required.';

    if (formData.gstNumber && formData.gstNumber.trim().length !== 15) {
      errors.gstNumber = 'GST Number must be exactly 15 characters.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Handle Form Submission
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) {
      toast.error('Please complete all required fields correctly.');
      return;
    }

    try {
      setLoading(true);
      const res = await completeProfileApi(formData);

      toast.success('Profile completed successfully! Welcome to Gmark ERP.');

      // Update local storage user session
      const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
      const updatedUser = {
        ...currentUser,
        ...(res?.user || {}),
        isProfileCompleted: true,
      };
      localStorage.setItem('user', JSON.stringify(updatedUser));

      // Redirect directly to the ERP Dashboard
      navigate(getRoleHomePath(), { replace: true });
    } catch (err) {
      console.error('Failed to complete profile:', err);
      const msg = err.response?.data?.message || 'Failed to save profile. Please check your inputs.';
      toast.error(typeof msg === 'string' ? msg : JSON.stringify(msg));
    } finally {
      setLoading(false);
    }
  };

  if (initialLoading) {
    return (
      <AuthLayout hideRightPanel>
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
          <Loader2 className="w-10 h-10 animate-spin text-[#073318]" />
          <p className="text-sm font-semibold text-[#6B7280]">Loading your account details...</p>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout hideRightPanel>
      <div className="w-full max-w-2xl mx-auto py-4 px-2 sm:px-6 font-['Plus_Jakarta_Sans']">
        {/* Header Section */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#073318]/10 text-[#073318] mb-4">
            <Building2 className="w-7 h-7" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#073318] tracking-tight">
            Complete Your Profile
          </h1>
          <p className="text-sm sm:text-base text-[#4B5563] mt-2 max-w-lg mx-auto">
            Welcome to Gmark ERP! Please complete your business information to get started.
          </p>
        </div>

        {/* Profile Completion Form Card */}
        <div className="bg-white rounded-2xl border border-[#E5E7EB] shadow-xl p-6 sm:p-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Section 1: Administrator Details */}
            <div>
              <div className="flex items-center gap-2 pb-2 mb-4 border-b border-[#E5E7EB]">
                <User className="w-5 h-5 text-[#15803D]" />
                <h2 className="text-base font-bold text-[#111827] uppercase tracking-wide">
                  Admin Information
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <CustomInput
                  label="Full Name"
                  name="name"
                  placeholder="e.g. Ramesh Patil"
                  value={formData.name}
                  onChange={handleChange}
                  error={fieldErrors.name}
                  prefix={<User size={18} />}
                />

                <CustomInput
                  label="Mobile Phone"
                  name="phone"
                  placeholder="e.g. 9876543210"
                  value={formData.phone}
                  onChange={handleChange}
                  error={fieldErrors.phone}
                  prefix={<Phone size={18} />}
                />

                <CustomInput
                  label="Email Address"
                  name="email"
                  type="email"
                  placeholder="e.g. ramesh@company.com"
                  value={formData.email}
                  onChange={handleChange}
                  error={fieldErrors.email}
                  prefix={<Mail size={18} />}
                  className="sm:col-span-2"
                />
              </div>
            </div>

            {/* Section 2: Business & Shop Details */}
            <div>
              <div className="flex items-center gap-2 pb-2 mb-4 border-b border-[#E5E7EB]">
                <Building2 className="w-5 h-5 text-[#15803D]" />
                <h2 className="text-base font-bold text-[#111827] uppercase tracking-wide">
                  Business / Shop Details
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <CustomInput
                  label="Shop / Business Name"
                  name="shopName"
                  placeholder="e.g. WeighPro Systems & Services"
                  value={formData.shopName}
                  onChange={handleChange}
                  error={fieldErrors.shopName}
                  className="sm:col-span-2"
                />

                <CustomInput
                  label="Registered Address"
                  name="address"
                  placeholder="Building, street, landmark..."
                  value={formData.address}
                  onChange={handleChange}
                  error={fieldErrors.address}
                  prefix={<MapPin size={18} />}
                  className="sm:col-span-2"
                />

                <CustomInput
                  label="PIN Code"
                  name="pinCode"
                  placeholder="e.g. 411001"
                  value={formData.pinCode}
                  onChange={handleChange}
                  error={fieldErrors.pinCode}
                  suffix={pincodeLoading ? <Loader2 size={18} className="animate-spin text-[#073318]" /> : null}
                />

                <CustomInput
                  label="District / City"
                  name="district"
                  placeholder="e.g. Pune"
                  value={formData.district}
                  onChange={handleChange}
                  error={fieldErrors.district}
                />

                <CustomInput
                  label="State"
                  name="state"
                  placeholder="e.g. Maharashtra"
                  value={formData.state}
                  onChange={handleChange}
                  error={fieldErrors.state}
                />

                <CustomInput
                  label="Area / Village"
                  name="village"
                  placeholder="e.g. Shivaji Nagar"
                  value={formData.village}
                  onChange={handleChange}
                  error={fieldErrors.village}
                  optional
                />
              </div>
            </div>

            {/* Section 3: Tax Identification (Optional / Pre-fill) */}
            <div>
              <div className="flex items-center gap-2 pb-2 mb-4 border-b border-[#E5E7EB]">
                <FileText className="w-5 h-5 text-[#15803D]" />
                <h2 className="text-base font-bold text-[#111827] uppercase tracking-wide">
                  Tax Details (Optional)
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <CustomInput
                  label="GSTIN Number"
                  name="gstNumber"
                  placeholder="e.g. 27AAAAA0000A1Z5"
                  value={formData.gstNumber}
                  onChange={handleChange}
                  error={fieldErrors.gstNumber}
                  optional
                />

                <CustomInput
                  label="PAN Number"
                  name="panNumber"
                  placeholder="e.g. AAAAA0000A"
                  value={formData.panNumber}
                  onChange={handleChange}
                  error={fieldErrors.panNumber}
                  optional
                />
              </div>
            </div>

            {/* Submit & Continue Button */}
            <div className="pt-4 border-t border-[#E5E7EB]">
              <button
                type="submit"
                disabled={loading}
                className="w-full h-[52px] bg-[#073318] hover:bg-[#0b4d24] text-white rounded-xl text-base font-bold transition-all duration-200 shadow-lg hover:shadow-xl flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Saving Profile...</span>
                  </>
                ) : (
                  <>
                    <span>Submit & Continue</span>
                    <CheckCircle2 size={19} />
                  </>
                )}
              </button>
              <p className="text-center text-xs text-[#6B7280] mt-3">
                By submitting, your organization profile will be verified and configured in Gmark ERP.
              </p>
            </div>
          </form>
        </div>
      </div>
    </AuthLayout>
  );
};

export default CompleteProfile;

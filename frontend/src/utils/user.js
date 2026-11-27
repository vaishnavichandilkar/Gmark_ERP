export const getSafeUser = () => {
  try {
    const item = localStorage.getItem('user');
    if (!item || item === 'undefined') return {};
    return JSON.parse(item) || {};
  } catch (e) {
    console.error('Failed to parse user from localStorage', e);
    return {};
  }
};

export const getPortalBasePath = (pathname = '') => {
  const path = pathname || (typeof window !== 'undefined' ? window.location.pathname : '');
  if (path.startsWith('/admin')) return '/admin';
  if (path.startsWith('/seller')) return '/seller';
  const role = (getSafeUser().role || '').toString().toUpperCase();
  return role === 'ADMIN' ? '/admin' : '/seller';
};

export const getRoleHomePath = (roleValue) => {
  const role = (roleValue || getSafeUser().role || '').toString().toUpperCase();
  if (role === 'SUPERADMIN') return '/superadmin/dashboard';
  if (role === 'ADMIN') return '/admin/reports';
  if (role === 'SELLER' || role === 'USER' || role === 'OPERATOR') return '/seller/reports';
  return '/';
};

export const getPortalPath = (path, pathname = '') => {
  const base = getPortalBasePath(pathname);
  const raw = String(path || '');
  if (raw.startsWith('/admin/') || raw === '/admin') {
    return raw.replace(/^\/admin/, base);
  }
  if (raw.startsWith('/seller/') || raw === '/seller') {
    return raw.replace(/^\/seller/, base);
  }
  return raw.startsWith('/') ? `${base}${raw}` : `${base}/${raw}`;
};

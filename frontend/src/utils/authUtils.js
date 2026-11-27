import { getProfileApi } from '../services/authService';

export const handleLoginSuccess = async (response, navigate) => {
    if (response.accessToken) {
        localStorage.setItem('token', response.accessToken);
    }

    if (response.refreshToken) {
        localStorage.setItem('refreshToken', response.refreshToken);
    }

    let userRole = response.user?.role;
    if (!userRole && response.accessToken) {
        try {
            const { jwtDecode } = await import('jwt-decode');
            const decoded = jwtDecode(response.accessToken);
            userRole = decoded.role || decoded.userRole;
        } catch (e) {
            console.error("Failed to decode token", e);
        }
    }

    if (response.user) {
        localStorage.setItem('user', JSON.stringify(response.user));

        const dbLanguage = response.user.selectedLanguage || response.user.selected_language;
        if (dbLanguage) {
            localStorage.setItem('selectedLanguage', dbLanguage);
            localStorage.setItem('i18nextLng', dbLanguage);
            localStorage.setItem('languageConfirmed', 'true');

            import('../i18n').then(module => {
                module.default.changeLanguage(dbLanguage);
            });
        }
    }

    if (userRole === 'SUPERADMIN' || userRole === 'superadmin') {
        navigate('/superadmin/dashboard', { replace: true });
        return;
    }

    if (userRole === 'SELLER' || userRole === 'seller' || userRole === 'ADMIN' || userRole === 'admin') {
        try {
            const freshProfile = await getProfileApi();
            const status = freshProfile.approvalStatus;
            const isFirst = freshProfile.isFirstApprovalLogin;
            const isOnboarded = (freshProfile.isFirstTimeOnboardingComplete === true || freshProfile.onboarded === true || !!freshProfile.onboarded_at);

            const updatedUser = { 
                ...response.user, 
                approvalStatus: status, 
                isFirstApprovalLogin: isFirst,
                isOnboarded: isOnboarded 
            };
            localStorage.setItem('user', JSON.stringify(updatedUser));

            // If user has not completed onboarding form yet, navigate to step 1 (Personal details)
            if (!isOnboarded) {
                navigate('/signup?step=1', { replace: true });
                return;
            }

            if (status === 'APPROVED') {
                const targetPath = (userRole || '').toUpperCase() === 'ADMIN' ? '/admin/reports' : '/seller/reports';
                if (isFirst) {
                    navigate('/application-status', {
                        state: { status, isFirstApprovalLogin: true },
                        replace: true
                    });
                } else {
                    navigate(targetPath, { replace: true });
                }
                return;
            }

            navigate('/application-status', {
                state: {
                    status,
                    rejectionReason: freshProfile.rejectionReason,
                    isFirstApprovalLogin: isFirst
                },
                replace: true
            });
            return;

        } catch (err) {
            console.error("Failed to fetch DB status during login", err);
            const fallbackOnboarded = (response.user?.isFirstTimeOnboardingComplete === true || response.user?.isOnboarded === true);
            if (!fallbackOnboarded) {
                navigate('/signup?step=1', { replace: true });
                return;
            }
            navigate('/application-status', { replace: true });
            return;
        }
    }

    // Default route for standard users / operators
    const normalizedRole = (userRole || '').toUpperCase();
    if (normalizedRole === 'USER' || normalizedRole === 'OPERATOR') {
        navigate('/seller/reports', { replace: true });
        return;
    }
    navigate('/success', { state: { mode: 'login' } });
};

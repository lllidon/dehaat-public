import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, clearTokens, hasRefreshToken, setTokens } from '../lib/api';
import { completeCoreMemberLogin, startCoreMemberLogin } from '../lib/core-sso';

const AuthContext = createContext(null);
const BASE_PATH = new URL(import.meta.env.BASE_URL, window.location.origin).pathname.replace(/\/$/, '');
const SSO_CALLBACK_PATH = BASE_PATH + '/sso/callback';

function persistSelectedBusiness(business, fallbackBusinessCode = '') {
  const businessCode = business?.code || business?.businessCode || fallbackBusinessCode;
  const businessName = business?.name;
  try {
    if (businessCode) {
      const normalizedCode = String(businessCode).trim().toUpperCase();
      window.localStorage.setItem('business.selectedOrganizationCode', normalizedCode);
      window.localStorage.setItem('business.selectedBusinessIdentifier', normalizedCode);
    }
    if (businessName) {
      window.localStorage.setItem('business.selectedBusinessName', String(businessName).trim());
    }
  } catch {
    // Authentication remains available when browser storage is disabled.
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [business, setBusiness] = useState(null);
  const [loading, setLoading] = useState(true);
  // The SSO authorization code is single-use. Share one exchange promise across
  // React StrictMode's development-only effect replay to prevent double redemption.
  const ssoCallbackPromise = useRef(null);

  const acceptSession = useCallback(async (session, fallbackBusinessCode = '') => {
    setTokens(session);
    const actor = await api.get('/auth/me');
    setUser(actor);
    setBusiness(session.business || null);

    // Keep only the selected organization identity, never credentials or tokens.
    persistSelectedBusiness(session.business, fallbackBusinessCode);
    return actor;
  }, []);

  useEffect(() => {
    let active = true;
    async function restore() {
      if (window.location.pathname === SSO_CALLBACK_PATH) {
        try {
          if (!ssoCallbackPromise.current) {
            ssoCallbackPromise.current = (async () => {
              const { memberAccessToken, organizationCode } = await completeCoreMemberLogin();
              const session = await api.post('/auth/sso-session', { memberAccessToken, organizationCode }, { auth: false });
              return { session, organizationCode };
            })();
          }
          const { session, organizationCode } = await ssoCallbackPromise.current;
          if (active) {
            await acceptSession(session, organizationCode);
            window.history.replaceState({}, '', BASE_PATH + '/');
          }
        } catch (error) {
          clearTokens();
          if (active) {
            setUser(null);
            setBusiness(null);
            window.sessionStorage.setItem('dehaat.sso.error', error instanceof Error ? error.message : 'ورود یکپارچه ناموفق بود.');
            window.history.replaceState({}, '', BASE_PATH + '/login');
          }
        } finally { if (active) setLoading(false); }
        return;
      }
      if (!hasRefreshToken()) {
        setLoading(false);
        return;
      }
      try {
        const session = await api.refresh();
        const actor = await api.get('/auth/me');
        if (active) {
          setUser(actor);
          setBusiness(session.business || null);
          persistSelectedBusiness(session.business);
        }
      } catch {
        clearTokens();
        if (active) {
          setUser(null);
          setBusiness(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    restore();
    return () => { active = false; };
  }, []);

  const lookupBusiness = useCallback(async (identifier) => {
    return api.post('/auth/business-lookup', { identifier: identifier.trim() }, { auth: false });
  }, []);

  const login = useCallback(async ({ mode, businessId, businessCode, username, password }) => {
    let session;
    if (mode === 'core') {
      if (!businessCode?.trim()) throw new Error('کد سازمان یا کسب‌وکار را وارد کنید.');
      await startCoreMemberLogin(businessCode); return;
    } else {
      session = await api.post('/auth/login', { ...(businessId ? { businessId } : {}), username: username.trim(), password }, { auth: false });
    }
    await acceptSession(session);
    return session;
  }, [acceptSession]);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout', {});
    } catch {
      // The local session is cleared even when the network is unavailable.
    }
    clearTokens();
    setUser(null);
    setBusiness(null);
  }, []);

  const can = useCallback((permission) => {
    if (!user) return false;
    return user.permissions?.includes('*') || user.permissions?.includes(permission) || false;
  }, [user]);

  const value = useMemo(() => ({
    user, business, loading, login, lookupBusiness, logout, can, setUser,
  }), [user, business, loading, login, lookupBusiness, logout, can]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
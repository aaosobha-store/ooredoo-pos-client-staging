import React, { useState, useEffect } from 'react';
import api, { getAccessToken, setAccessToken, bindOperatorTab, changeOperator, operatorChanged, operatorVersionKey, publishOperatorChange, refreshAccessToken, selectStoreForTab } from '../api/axios';

import { AuthContext } from './authState';

const errInfo = (error, fallback) => ({
  message: error.response?.data?.message || fallback,
  code: error.response?.data?.code || error.response?.data?.error?.code || null,
});

const normalizeUser = (u) => {
  if (!u) return null;
  return {
    ...u,
    fullName:  u.fullName  || u.full_name  || '',
    full_name: u.full_name || u.fullName   || '',
    storeId:   u.storeId   ?? u.store_id   ?? null,
    store_id:  u.store_id  ?? u.storeId    ?? null,
    storeName: u.storeName || u.store_name || null,
  };
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Validate session against the backend on app load (auto-refreshes via HttpOnly cookie if needed)
  useEffect(() => {
    const onShow = event => { if (event.persisted) window.location.reload(); };
    window.addEventListener('pageshow', onShow);
    bindOperatorTab();
    let active = true;
    const onStorage = event => {
      if (event.storageArea !== localStorage ||
          (event.key !== operatorVersionKey && event.key !== null) || !operatorChanged()) return;
      active = false;
      changeOperator();
      setUser(null);
      setIsLoading(false);
    };
    window.addEventListener('storage', onStorage);
    async function verifySession() {
      try {
        if (localStorage.getItem('pos_signed_out')) return;
        let token = getAccessToken();
        if (!token) {
          // Try silent restore from the HttpOnly refreshToken cookie
          token = await refreshAccessToken();
        }
        if (!token) {
          setIsLoading(false);
          return;
        }
        const response = await api.get('/auth/me').catch(error => {
          if (!['STORE_ACCESS_DENIED', 'OPEN_REGISTER_OTHER_STORE'].includes(error.response?.data?.code)) throw error;
          selectStoreForTab(null);
          return api.get('/auth/me');
        });
        if (active && !operatorChanged()) setUser(normalizeUser(response.data.data));
      } catch {
        if (!active || operatorChanged()) return;
        setAccessToken(null);
        localStorage.removeItem('refreshToken');
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    }

    verifySession();
    return () => {
      active = false;
      window.removeEventListener('pageshow', onShow);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Save only the short-lived access token (refresh token lives safely in the HttpOnly cookie)
  const persistSession = ({ accessToken, user: userData }) => {
    publishOperatorChange();
    localStorage.removeItem('pos_signed_out');
    setAccessToken(accessToken);
    localStorage.removeItem('refreshToken');
    const normalized = normalizeUser(userData);
    setUser(normalized);
    api.get('/auth/me').then(result => setUser(normalizeUser(result.data.data))).catch(() => {});
    return normalized;
  };

  const login = async (username, password) => {
    try {
      const response = await api.post('/auth/login', { username, password });
      const data = response.data.data;

      if (data.mfaRequired) {
        return {
          success: true,
          mfaRequired: true,
          challengeToken: data.challengeToken,
          maskedPhone: data.maskedPhone,
          stage: data.stage,
          needSms: data.needSms,
          needTotp: data.needTotp,
          totpSetup: data.totpSetup || null,
        };
      }

      const normalized = persistSession(data);
      return { success: true, mfaRequired: false, user: normalized };
    } catch (error) {
      return { success: false, ...errInfo(error, 'Login failed') };
    }
  };

  const verifyTotp = async (challengeToken, code) => {
    try {
      const response = await api.post('/auth/mfa/totp/verify', { challengeToken, code });
      const data = response.data.data;
      const normalized = persistSession(data);
      return { success: true, user: normalized };
    } catch (error) {
      return { success: false, ...errInfo(error, 'Verification failed') };
    }
  };

  const completeLogin = (session) => {
    const normalized = persistSession(session);
    return { success: true, user: normalized };
  };

  const logout = async () => {
    if (operatorChanged()) {
      setUser(null);
      return;
    }
    const logoutToken = getAccessToken();
    const attempt = publishOperatorChange();
    localStorage.setItem('pos_signed_out', '1');
    try {
      await api.post('/auth/logout', {}, { timeout: 8000, headers: { Authorization: `Bearer ${logoutToken}` } });
    } catch {
      console.warn('Server logout unavailable. Local session cleared.');
    } finally {
      if (localStorage.getItem(operatorVersionKey) === attempt) {
        setAccessToken(null);
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('user');
        setUser(null);
      }
    }
  };

  const value = {
    user,
    isAuthenticated: !!user,
    isAdmin: user?.role === 'admin',
    isCashier: user?.role === 'cashier',
    login,
    verifyTotp,
    completeLogin,
    logout,
    switchStore: async storeId => {
      if (storeId === null && user?.isSuperuser) {
        selectStoreForTab(null);
        window.location.assign('/admin/dashboard');
        return;
      }
      const response = await api.get('/auth/me', { headers: { 'X-Store-Id': storeId } });
      selectStoreForTab(response.data.data.storeId);
      window.location.assign(response.data.data.role === 'admin' ? '/admin/dashboard' : '/pos');
    },
    isLoading,
  };

  return (
    <AuthContext.Provider value={value}>
      {!isLoading && <React.Fragment key={user?.id ?? 'guest'}>{children}</React.Fragment>}
    </AuthContext.Provider>
  );
};

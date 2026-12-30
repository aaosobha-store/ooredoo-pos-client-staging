import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

// Create a base instance pointing to your Node.js server.
// `withCredentials: true` sends & receives the HttpOnly refreshToken cookie automatically.
const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Single-flight refresh lock: prevents concurrent 401 responses from triggering
// duplicate /auth/refresh calls (which would otherwise look like token reuse).
let refreshPromise = null;
let epoch = 0;
let accessToken = null;
export const getAccessToken = () => accessToken;
export function setAccessToken(value) {
  accessToken = value || null;
  localStorage.removeItem('accessToken');
}
let refreshAbort;

export const operatorVersionKey = 'pos_operator_version';
const version = () => localStorage.getItem(operatorVersionKey);
const storeSelectionKey = 'pos_store_selection';
export function selectStoreForTab(storeId) {
  if (storeId == null) sessionStorage.removeItem(storeSelectionKey);
  else sessionStorage.setItem(storeSelectionKey, JSON.stringify({ operator: version(), storeId }));
}

function selectedStoreForOperator() {
  try {
    const selected = JSON.parse(sessionStorage.getItem(storeSelectionKey));
    return selected?.operator === version() ? selected.storeId : null;
  } catch {
    return null;
  }
}
let tabVersion = typeof localStorage === 'undefined' ? null : version();
export function bindOperatorTab() {
  tabVersion = version();
}

export function publishOperatorChange() {
  changeOperator();
  tabVersion = crypto.randomUUID();
  localStorage.setItem(operatorVersionKey, tabVersion);
  return tabVersion;
}

export function operatorChanged() {
  return tabVersion !== version();
}

const isSessionCall = url => /\/auth\/(login|logout|mfa\/)/.test(url || '');
const canRefresh = () => !operatorChanged() && !localStorage.getItem('pos_signed_out');

export function changeOperator() {
  epoch++;
  setAccessToken(null);
  refreshAbort?.abort();
  refreshPromise = null;
  localStorage.removeItem('pos_recent_numbers');
}

const stale = () => new axios.CanceledError('Operator changed');

const refreshAccessToken = async () => {
  if (!canRefresh()) throw stale();
  if (!refreshPromise) {
    const started = epoch;
    refreshAbort = new AbortController();
    refreshPromise = axios
      .post(`${API_URL}/auth/refresh`, {}, { withCredentials: true, signal: refreshAbort.signal, timeout: 15000 })
      .then((res) => {
        if (started !== epoch || !canRefresh()) throw stale();
        const newAccessToken = res.data?.data?.accessToken;
        if (!newAccessToken) throw new Error('Refresh response missing accessToken');
        setAccessToken(newAccessToken);
        localStorage.removeItem('refreshToken'); // clean up any legacy key
        return newAccessToken;
      })
      .finally(() => {
        if (started === epoch) refreshPromise = null;
      });
  }
  return refreshPromise;
};

// ─── REQUEST INTERCEPTOR ────────────────────────────────────────────────
api.interceptors.request.use(
  (config) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const err = new Error('You are offline. Please check your connection.');
      err.code = 'OFFLINE';
      return Promise.reject(err);
    }

    const sessionCall = isSessionCall(config.url);
    if (!sessionCall && !canRefresh()) throw stale();
    config.operatorEpoch ??= epoch;
    config.operatorVersion = version();
    if (config.operatorEpoch !== epoch) throw stale();
    const token = getAccessToken();
    if (token && (!operatorChanged() || !sessionCall)) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    const storeId = !sessionCall && selectedStoreForOperator();
    if (storeId && config.headers['X-Store-Id'] === undefined) config.headers['X-Store-Id'] = storeId;
    return config;
  },
  (error) => Promise.reject(error)
);

// ─── RESPONSE INTERCEPTOR ───────────────────────────────────────────────
api.interceptors.response.use(
  (response) => {
    if (response.config.operatorEpoch !== epoch || response.config.operatorVersion !== version()) throw stale();
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    if (originalRequest && (originalRequest.operatorEpoch !== epoch || originalRequest.operatorVersion !== version())) throw stale();

    // Login / refresh / MFA / logout calls never carry a refreshable expired session.
    const isAuthCall = /\/auth\/(login|refresh|logout|mfa\/)/.test(originalRequest?.url || '');

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isAuthCall) {
      originalRequest._retry = true;

      try {
        const newAccessToken = await refreshAccessToken();
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        if (originalRequest.operatorEpoch !== epoch || !canRefresh()) throw stale();
        publishOperatorChange();
        localStorage.setItem('pos_signed_out', '1');
        setAccessToken(null);
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('user');
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export { refreshAccessToken };
export default api;

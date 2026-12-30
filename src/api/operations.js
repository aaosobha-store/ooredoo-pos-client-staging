import { useSyncExternalStore } from 'react';
import api, { getAccessToken } from './axios';

// Only the opaque operation UUID is shared. Keep customer and sale data out of browser storage.
const slot = (kind, shift) => `pos:pending:${kind}:${shift}`;
export function pendingKey(kind, shift) {
  const name = slot(kind, shift);
  return localStorage.getItem(name) || sessionStorage.getItem(name);
}

const updated = 'pos:operation-changed';
function subscribe(notify) {
  window.addEventListener('storage', notify);
  window.addEventListener(updated, notify);
  return () => {
    window.removeEventListener('storage', notify);
    window.removeEventListener(updated, notify);
  };
}

export function usePendingKey(kind, shift) {
  return useSyncExternalStore(subscribe, () => shift == null ? null : pendingKey(kind, shift));
}

function setPending(name, key) {
  if (key) localStorage.setItem(name, key);
  else localStorage.removeItem(name);
  sessionStorage.removeItem(name); // Adopt references from terminals updated in place.
  window.dispatchEvent(new Event(updated));
}

function withOperationLock(name, work) {
  if (!navigator.locks) {
    throw new Error('Checkout requires a browser with Web Locks on a secure connection.');
  }
  return navigator.locks.request(name, { ifAvailable: true }, lock => {
    if (!lock) throw new Error('This operation is already in progress in another tab.');
    return work();
  });
}

export async function submitOnce(kind, shift, body, options = {}) {
  const { expectedKey = pendingKey(kind, shift), onStart } = options;
  const name = slot(kind, shift);
  return withOperationLock(name, async () => {
    const previous = pendingKey(kind, shift);
    if (previous !== expectedKey || (!previous && body == null)) {
      throw new Error('The operation changed in another tab. Check the original result.');
    }
    const key = previous || crypto.randomUUID();
    setPending(name, key);
    try {
      if (previous) {
        const { data } = await api.get('/sales/operations/' + key, { timeout: 15000 });
        if (data.kind !== kind) throw new Error('Check the operation with a supervisor.');
        setPending(name, null);
        return data.result;
      }
      onStart?.(key);
      const path = kind === 'batch' ? '/sales/batch' : '/sales/proxy/nbservice';
      const { data, status } = await api.post(path, body, {
        headers: { 'Idempotency-Key': key }, timeout: 45000,
      });
      setPending(name, null);
      return kind === 'batch' ? data.data : { data, status };
    } catch (error) {
      const status = error.response?.status;
      const code = error.response?.data?.code;
      // Provider responses can carry their own HTTP errors after dispatch.
      const rejected = kind === 'ussd' ? code === 'OOREDOO_LINE_BUSY' :
        status >= 400 && status < 500 && status !== 408 && !code?.startsWith('OPERATION_');
      if (!previous && rejected) setPending(name, null);
      throw error;
    }
  });
}

export async function acknowledgeReview(kind, shift, expectedKey) {
  const name = slot(kind, shift);
  return withOperationLock(name, () => {
    if (!expectedKey || pendingKey(kind, shift) !== expectedKey) {
      throw new Error('The operation changed in another tab. Check the original result.');
    }
    setPending(name, null);
  });
}

// Keep the same ticket after timeouts, reloads and ambiguous failures. The server
// checks the payload fingerprint before replaying or committing a retry.
export async function moneyPost(path, body) {
  const routes = [
    [/^\/sales\/debt$/, 'debt'], [/^\/sales\/debt-repayment$/, 'debt-repayment'],
    [/^\/finances\/expenses$/, 'expense'], [/^\/advances$/, 'advance'],
    [/^\/advances\/staff\/advance$/, 'advance'],
    [/^\/advances\/repayment$/, 'advance-repayment'], [/^\/card-payments$/, 'card-payment'],
    [/^\/suppliers\/\d+\/payments$/, 'supplier-payment'], [/^\/advances\/salary\/payments$/, 'salary-payment'],
  ];
  const kind = routes.find(([pattern]) => pattern.test(path))?.[1];
  if (!kind) throw new Error('Unsupported money operation.');
  // JWT subject is used only for browser-storage namespacing, never authorization.
  const encoded = getAccessToken()?.split('.')[1];
  if (!encoded) throw new Error('Please sign in again.');
  const subject = JSON.parse(atob(encoded.replaceAll('-', '+').replaceAll('_', '/'))).sub;
  const name = slot(kind, `${subject}:${path}`);
  return withOperationLock(name, async () => {
    const previous = localStorage.getItem(name);
    const key = previous || crypto.randomUUID();
    setPending(name, key);
    try {
      if (previous) {
        try {
          const { data } = await api.get('/sales/operations/' + key);
          if (data.kind !== kind) throw new Error('Ask a supervisor to review this operation.');
          setPending(name, null);
          return { data: { data: data.result } };
        } catch (error) {
          if (error.response?.data?.code !== 'OPERATION_MISSING') throw error;
        }
      }
      const response = await api.post(path, body, { headers: { 'Idempotency-Key': key } });
      setPending(name, null);
      return response;
    } catch (error) {
      const status = error.response?.status;
      const code = error.response?.data?.code;
      if (!previous && status >= 400 && status < 500 && ![408, 429].includes(status) && !code?.startsWith('OPERATION_')) {
        setPending(name, null);
      }
      throw error;
    }
  });
}

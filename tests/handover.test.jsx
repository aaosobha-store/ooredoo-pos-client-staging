import { vi, it, expect, afterEach, beforeEach } from 'vitest';
import axios from 'axios';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { useAuth } from '../src/hooks/useAuth';
import { ProtectedRoute } from '../src/components/ProtectedRoute';
import api, { refreshAccessToken, changeOperator, bindOperatorTab, operatorVersionKey } from '../src/api/axios';
import { acknowledgeReview, pendingKey, submitOnce } from '../src/api/operations';

beforeEach(bindOperatorTab);

const originalAdapter = api.defaults.adapter;
afterEach(() => { api.defaults.adapter = originalAdapter; });

function Terminal() {
  const { user, logout, completeLogin } = useAuth();
  const go = useNavigate();
  return <>
    <button onClick={() => go(-1)}>Back</button>
    <Routes>
      <Route element={<ProtectedRoute requireCashier />}>
        <Route path="/pos" element={<button onClick={logout}>{user?.username}</button>} />
      </Route>
      <Route path="/login" element={<button onClick={() => {
        completeLogin({ accessToken: 'second', user: { id: 2, username: 'Two', role: 'cashier' } });
        go('/pos');
      }}>Sign in</button>} />
    </Routes>
  </>;
}
const app = () => <MemoryRouter initialEntries={['/pos','/pos']}><AuthProvider><Terminal /></AuthProvider></MemoryRouter>;

it('logout, back and reload isolate the second operator even after a late response', async () => {
  localStorage.setItem('accessToken', 'first');
  localStorage.setItem('pos_recent_numbers', '["fixture"]');
  const deferred = Promise.withResolvers();
  api.defaults.adapter = async config => {
    if (config.url === '/slow') return deferred.promise.then(() => ({ data: 'private', config }));
    const first = config.headers.Authorization === 'Bearer first';
    return { config, data: { data: { role: 'cashier', username: first ? 'One' : 'Two', id: first ? 1 : 2 } } };
  };
  const first = render(app());
  const button = await screen.findByText('One');
  const delayed = api.get('/slow');
  await Promise.resolve();
  fireEvent.click(button);
  await screen.findByText('Sign in');
  expect(localStorage.getItem('pos_recent_numbers')).toBeNull();
  fireEvent.click(screen.getByText('Back'));
  expect(screen.queryByText('One')).toBeNull();
  fireEvent.click(await screen.findByText('Sign in'));
  await screen.findByText('Two');
  deferred.resolve();
  await expect(delayed).rejects.toMatchObject({ code: 'ERR_CANCELED' });
  first.unmount();
  render(app());
  await screen.findByText('Two');
  expect(screen.queryByText('One')).toBeNull();
});

it('shares one refresh and discards a late refresh at logout', async () => {
  const pending = Promise.withResolvers();
  const post = vi.spyOn(axios, 'post').mockReturnValue(pending.promise);
  const both = Promise.allSettled([refreshAccessToken(), refreshAccessToken()]);
  expect(post).toHaveBeenCalledOnce();
  changeOperator();
  localStorage.setItem('accessToken','second');
  pending.resolve({ data: { data: { accessToken: 'stale' } } });
  expect((await both).every(r => r.status === 'rejected')).toBe(true);
  expect(localStorage.getItem('accessToken')).toBe('second');
});

it.each(['ussd','batch'])('checks status after uncertain %s without re-submitting', async kind => {
  vi.spyOn(api,'post').mockRejectedValue(new Error('Timeout'));
  vi.spyOn(api,'get').mockResolvedValue({ data: { kind, result: { id: 71 } } });
  await expect(submitOnce(kind, 21, { amount: 50 })).rejects.toThrow('Timeout');
  const key = api.post.mock.calls[0][2].headers['Idempotency-Key'];
  expect(await submitOnce(kind, 21, null)).toEqual({ id: 71 });
  expect(api.get.mock.calls[0][0]).toBe('/sales/operations/' + key);
  expect(api.post).toHaveBeenCalledOnce();
});

it('retries simultaneous 401s with a single successful refresh', async () => {
  const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: { data: { accessToken: 'renewed' } } });
  api.defaults.adapter = async config => {
    if (!config._retry) throw Object.assign(new Error('Expired'), { config, response: { status: 401 } });
    return { data: config.headers.Authorization, config };
  };
  const results = await Promise.all([api.get('/one'), api.get('/two')]);
  expect(results.map(r => r.data)).toEqual(['Bearer renewed', 'Bearer renewed']);
  expect(post).toHaveBeenCalledOnce();
});

it('clears the old operator view and rejects the refresh when another tab signs in', async () => {
  localStorage.setItem('accessToken', 'first');
  api.defaults.adapter = async config => ({
    config, data: { data: { id: 1, username: 'One', role: 'cashier' } },
  });
  render(app());
  await screen.findByText('One');
  const deferred = Promise.withResolvers();
  vi.spyOn(axios, 'post').mockReturnValue(deferred.promise);
  const refresh = refreshAccessToken();
  const rejected = expect(refresh).rejects.toMatchObject({ code: 'ERR_CANCELED' });
  localStorage.setItem(operatorVersionKey, 'other-tab');
  localStorage.setItem('accessToken', 'second');
  await expect(api.get('/slow')).rejects.toMatchObject({ code: 'ERR_CANCELED' });
  act(() => window.dispatchEvent(new StorageEvent('storage', {
    key: operatorVersionKey, newValue: 'other-tab', storageArea: localStorage,
  })));
  await screen.findByText('Sign in');
  expect(screen.queryByText('One')).toBeNull();
  deferred.resolve({ data: { data: { accessToken: 'stale' } } });
  await rejected;
  expect(localStorage.getItem('accessToken')).toBe('second');
});

it('keeps the pending reference after tab storage is cleared and excludes concurrent submits', async () => {
  const deferred = Promise.withResolvers();
  const post = vi.spyOn(api, 'post').mockReturnValue(deferred.promise);
  const first = submitOnce('batch', 22, { amount: 50 });
  const rejected = expect(first).rejects.toThrow('Timeout');
  const key = post.mock.calls[0][2].headers['Idempotency-Key'];
  await expect(submitOnce('batch', 22, { amount: 50 })).rejects.toThrow('another tab');
  await expect(acknowledgeReview('batch', 22, key)).rejects.toThrow('another tab');
  deferred.reject(new Error('Timeout'));
  await rejected;
  sessionStorage.clear();
  expect(pendingKey('batch', 22)).toBe(key);
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { kind: 'batch', result: { id: 71 } } });
  await expect(submitOnce('batch', 22, null)).resolves.toEqual({ id: 71 });
  expect(get.mock.calls[0][0]).toBe('/sales/operations/' + key);
  expect(post).toHaveBeenCalledOnce();
  expect(pendingKey('batch', 22)).toBeNull();
});

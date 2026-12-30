import { setAccessToken } from '../src/api/axios';
import { afterEach, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import App from '../src/App';
import api from '../src/api/axios';
import { translations } from '../src/utils/translations';

const ok = data => ({ data: { data }, status: 200 });

function visit(path, role, pending = {}, identity = {}) {
  window.history.replaceState({}, '', path);
  setAccessToken( 'synthetic-token');
  const fixtures = {
    '/auth/me': { id: 44, full_name: 'Fixture operator', role, ...identity },
    '/sessions?status=open': [{ id: 8, opening_cash: 100 }],
    '/sessions/8/totals': { sales_cash: 330 },
    '/card-payments/me': { total: 247 },
    '/customers/pop-reminders': { customers: [] },
    '/settings/loyalty': {},
    '/customer-validation/alerts': {},
  };
  vi.spyOn(api, 'get').mockImplementation(path =>
    pending[path] ?? Promise.resolve(ok(fixtures[path] ?? [])));
  render(<App />);
}

afterEach(() => window.history.replaceState({}, '', '/'));

it('loads independent requests together but waits for the catalog and totals before opening checkout', async () => {
  const products = Promise.withResolvers();
  const totals = Promise.withResolvers();
  visit('/pos', 'cashier', { '/products': products.promise, '/sessions/8/totals': totals.promise });
  const sell = translations.en['pos.sell_accessory'];
  await waitFor(() => expect(api.get).toHaveBeenCalledWith('/sessions/8/totals'));
  expect(api.get).not.toHaveBeenCalledWith('/card-payments/me');
  expect(api.get).toHaveBeenCalledWith('/products');
  expect(api.get).toHaveBeenCalledWith('/sessions/8/totals');
  expect(screen.queryByText(sell)).toBeNull();
  await act(async () => products.resolve(ok([])));
  expect(screen.queryByText(sell)).toBeNull();
  await act(async () => totals.resolve(ok({ sales_cash: 330 })));
  expect((await screen.findAllByText(sell)).length).toBeGreaterThan(0);
});

it('preserves the cashier guard when a deferred admin report is opened directly', async () => {
  visit('/admin/reports/range', 'cashier');
  await waitFor(() => expect(window.location.pathname).toBe('/pos'));
  await screen.findAllByText(translations.en['pos.sell_accessory']);
  expect(screen.queryByRole('heading', { name: translations.en['range.title'] })).toBeNull();
  expect(api.get).not.toHaveBeenCalledWith('/users');
});

it('loads the requested report on a direct Head Office navigation', async () => {
  visit('/admin/reports/range', 'admin', {}, { isSuperuser: true });
  await screen.findByRole('heading', { name: translations.en['range.title'] }, { timeout: 4000 });
  expect(window.location.pathname).toBe('/admin/reports/range');
  expect(api.get).not.toHaveBeenCalledWith('/sessions?status=open');
});

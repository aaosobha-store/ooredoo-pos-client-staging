import { getAccessToken, setAccessToken } from '../src/api/axios';
import { expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../src/context/authState';
import { LanguageProvider } from '../src/context/LanguageProvider';
import { useLanguage } from '../src/context/LanguageContext';
import { renderBarcode } from '../src/utils/barcodePrint';
import { ReceiptContent } from '../src/components/ReceiptModal';
import UssdTerminalModal from '../src/components/UssdTerminalModal';
import Dashboard from '../src/pages/cashier/POSDashboard';
import Expenses from '../src/pages/admin/AdminExpenses';
import Cash from '../src/pages/admin/CashManagement';
import Daily from '../src/pages/admin/DailyReports';
import Range from '../src/pages/admin/DateRangeReports';
import Trends from '../src/pages/admin/MonthlyTrends';
import Mine from '../src/pages/cashier/CashierDateRangeReport';
import api from '../src/api/axios';
import { translations } from '../src/utils/translations';

vi.mock('../src/pages/cashier/TransactionLedger', () => ({ default: () => null }));
vi.mock('../src/components/AccessorySaleModal', () => ({
  default: ({ onCheckoutWithItem }) => (
    <button onClick={() => onCheckoutWithItem({ type: 'accessory', product_id: 14 })}>Sell cable</button>
  ),
}));

const date = '2026-12-26';
const response = data => ({ data: { data }, status: 200 });
function LanguageSwitch() {
  const { setLanguage } = useLanguage();
  return <button onClick={() => setLanguage('ar')}>العربية</button>;
}
function mount(component) {
  return render(<MemoryRouter><LanguageProvider>
    <AuthContext.Provider value={{ user: { id: 44, role: 'cashier' }, isAuthenticated: true }}>
      <LanguageSwitch />{component}
    </AuthContext.Provider>
  </LanguageProvider></MemoryRouter>);
}

beforeEach(() => {
  const fixtures = {
    '/sessions?status=open': [{ id: 8, opening_cash: 100 }],
    '/sessions/8/totals': { sales_cash: 330, card_total: 247 },
    '/card-payments/me': { total: 247 },
    '/customers/pop-reminders': { customers: [] },
    '/finances/expenses': [{ id: 3, amount: 80, description: 'Paper', expense_date: date, created_at: date }],
    '/finances/registers': [{ id: 1, name: 'Test store' }],
    '/finances/pool': { balance: 780, bonus: 9, points: 11 },
    '/reports/monthly': [], '/reports': [], '/reports/stats': null,
    '/reports/cashiers/ranking': { items: [] }, '/finances/manual-ledger': { items: [], totals: { recharges: 0, rewards: 0, count: 0 } },
  };
  vi.spyOn(api, 'get').mockImplementation(async path => response(path in fixtures ? fixtures[path] :
    ['/reports/preview', '/reports/range', '/reports/top', '/finances/reconciliation/today'].includes(path) ? null : []));
  vi.spyOn(api, 'post').mockResolvedValue(response({ id: 5, type: 'accessory', description: 'Cable', amount: 200, created_at: date }));
});

it('opens the expense reversal warning and the register list', async () => {
  mount(<Expenses />);
  fireEvent.click(await screen.findByRole('button', { name: 'Void' }));
  expect(screen.getByText(/automatically return the cash/)).toBeTruthy();
  expect(api.get).toHaveBeenCalledWith('/finances/registers');
});

it('loads the cash overview and opens the pool activity form', async () => {
  mount(<Cash />);
  fireEvent.click(await screen.findByText(translations.en['finance.add_recharge'] || 'Log Activity'));
  expect(document.querySelector('form')).toBeTruthy();
});

it.each([Daily, Range, Trends, Mine].map(Page => [Page.name, Page]))('renders %s and switches language', async (_, Page) => {
  mount(<Page />);
  const headings = await screen.findAllByRole('heading', { level: 1 });
  const en = headings[0].textContent;
  fireEvent.click(screen.getByText('العربية'));
  await waitFor(() => expect(document.documentElement.lang).toBe('ar'));
  expect(document.documentElement.dir).toBe('rtl');
  expect(screen.getAllByRole('heading', { level: 1 })[0].textContent).not.toBe(en);
});

it('renders the scoped card total and closes the shift without signing out', async () => {
  localStorage.setItem('pos_recent_numbers', '["synthetic"]');
  setAccessToken( 'current');
  mount(<Dashboard />);
  await screen.findByText(/247/);
  fireEvent.click(screen.getByText(translations.en['pos.end_shift_btn']));
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '183' } });
  fireEvent.click(screen.getByText(translations.en['pos.confirm_close']));
  await screen.findByText(translations.en['pos.ready_to_start']);
  expect(api.post).toHaveBeenCalledWith('/sessions/8/close', { closing_cash: 183 });
  expect(localStorage.getItem('pos_recent_numbers')).toBeNull();
  expect(getAccessToken()).toBe('current');
});

it('checks out once and opens one receipt', async () => {
  mount(<Dashboard />);
  fireEvent.click((await screen.findAllByText(translations.en['pos.sell_accessory']))[0]);
  fireEvent.click(await screen.findByText('Sell cable'));
  await waitFor(() => expect(api.post).toHaveBeenCalledOnce());
  expect(api.post.mock.calls[0][0]).toBe('/sales/batch');
  expect(api.post.mock.calls[0][2].headers['Idempotency-Key']).toBeTruthy();
  await screen.findByText(/Cable/);
  const print = vi.spyOn(window, 'print').mockImplementation(() => {});
  fireEvent.click(screen.getByText(translations.en['receipt.print']));
  expect(print).toHaveBeenCalledOnce();
  expect(screen.queryByText('Sell cable')).toBeNull();
});

it('respects the print field list on receipt and reprint', () => {
  const transaction = { id: 7, amount: 75, created_at: date, customer_name: 'Sample Buyer', customer_phone: '0000000000' };
  const content = show => <ReceiptContent transaction={transaction} t={key => key}
    settings={{ show_customer_name: show, show_customer_phone: show }} />;
  const { rerender, container } = render(content(true));
  expect(container.textContent).toContain('Sample Buyer');
  for (let i = 0; i < 2; i++) {
    rerender(content(false));
    expect(container.textContent).not.toContain('Sample Buyer');
    expect(container.textContent).not.toContain('0000000000');
  }
});

it('encodes a synthetic product as a printable SVG barcode', () => {
  const label = renderBarcode('TEST001', 'CODE128');
  expect(label.svg).toContain('<rect');
  expect(label.modules).toBeGreaterThan(0);
});

it('shows an uncertain checkout and retrieves the receipt without a second POST', async () => {
  api.post.mockRejectedValueOnce(new Error('Response lost'));
  const get = api.get.getMockImplementation();
  api.get.mockImplementation(path => path.startsWith('/sales/operations/')
    ? Promise.resolve({ data: { kind: 'batch', result: { id: 8, amount: 75, description: 'Recovered cable', created_at: date } } })
    : get(path));
  mount(<Dashboard />);
  fireEvent.click((await screen.findAllByText(translations.en['pos.sell_accessory']))[0]);
  fireEvent.click(await screen.findByText('Sell cable'));
  fireEvent.click(await screen.findByText('Check result'));
  await screen.findByText(/Recovered cable/);
  expect(api.post).toHaveBeenCalledOnce();
});

it('offers manual reconciliation after a reload with unknown telecom status', async () => {
  sessionStorage.setItem('pos:pending:ussd:8', crypto.randomUUID());
  mount(<UssdTerminalModal serviceCode="TEST" posSessionId={8} onClose={() => {}} />);
  expect(await screen.findByText(/Confirmation pending/)).toBeTruthy();
  expect(api.post).not.toHaveBeenCalled();
});

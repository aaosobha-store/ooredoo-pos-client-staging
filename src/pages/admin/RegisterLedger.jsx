import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useLanguage } from '../../context/LanguageContext';
import { useState, useEffect, useCallback } from 'react';
import api from '../../api/axios';
import DateRangePicker from '../../components/DateRangePicker';
import {
  Landmark, Plus, RefreshCw, AlertCircle, CheckCircle2, X, Ban, FilterX,
  ChevronLeft, ChevronRight, ArrowDownToLine, ArrowUpFromLine, Wallet,
  ShieldAlert, ArrowRightLeft, ArrowDownRight, ArrowUpRight
} from 'lucide-react';

const PAGE_SIZE = 10;
const EMPTY_FILTERS = { store_id: '', user_id: '', from: '', to: '', status1: 'all', status2: 'all' };
const AMOUNT_RE = /^\d+(\.\d{1,2})?$/;

const inputCls = 'w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-white';
const labelCls = 'block text-[10px] font-black text-gray-500 mb-1.5 uppercase tracking-wider';

const formatDZD = (n) =>
  new Intl.NumberFormat('fr-DZ', {
    style: 'currency', currency: 'DZD', minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(Number(n) || 0);

const formatDateTime = (s) =>
  s
    ? new Date(s).toLocaleString('en-GB', { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    : '—';

export function SummaryCards({ summary, stores = [], selectedStoreId, onViewBalances }) {
  const { t } = useLanguage();
  const targetStores = selectedStoreId
    ? stores.filter(s => String(s.id) === String(selectedStoreId))
    : stores;

  const realRemaining = targetStores.reduce((acc, s) => acc + Number(s.balance || 0), 0);

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-200 border-l-4 border-l-emerald-500 relative overflow-hidden">
        <ArrowDownToLine size={80} className="absolute -right-4 -bottom-4 text-emerald-50 opacity-50 pointer-events-none" />
        <div className="relative z-10">
          <p className="text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <ArrowDownToLine size={14} className="text-emerald-500"/> Total Collected (In)
          </p>
          <p className="text-3xl font-black text-emerald-700" data-testid="collected">{formatDZD(summary.collected)}</p>
        </div>
      </div>
      
      <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-200 border-l-4 border-l-amber-500 relative overflow-hidden">
        <ArrowUpFromLine size={80} className="absolute -right-4 -bottom-4 text-amber-50 opacity-50 pointer-events-none" />
        <div className="relative z-10">
          <p className="text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <ArrowUpFromLine size={14} className="text-amber-500"/> Total Taken (Out)
          </p>
          <p className="text-3xl font-black text-amber-600" data-testid="taken">{formatDZD(summary.taken)}</p>
        </div>
      </div>
      
      <button 
        type="button"
        onClick={onViewBalances}
        className="w-full text-start bg-white p-5 rounded-3xl shadow-sm border border-gray-200 border-l-4 border-l-sky-500 relative overflow-hidden transition-all hover:bg-sky-50 hover:shadow-md active:scale-95 group"
      >
        <Wallet size={80} className="absolute -right-4 -bottom-4 text-sky-50 opacity-50 pointer-events-none group-hover:scale-110 transition-transform duration-300" />
        <div className="relative z-10">
          <div className="flex justify-between items-start">
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1.5">
              <Wallet size={14} className="text-sky-500"/> Still in Register
            </p>
            <span className="text-[9px] font-black text-sky-500 uppercase tracking-wider bg-sky-100 px-2 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity">
              {t('rledger.view_stores')}
            </span>
          </div>
          <p className={`text-3xl font-black ${realRemaining < 0 ? 'text-red-600' : 'text-sky-700'}`} data-testid="remaining">
            {formatDZD(realRemaining)}
          </p>
        </div>
      </button>
    </div>
  );
}

// ─── Table ───────────────────────────────────────────────────────────────────
export function LedgerTable({ items, offset, loading, onVoid }) {
  const { t } = useLanguage();
  const th = 'px-2.5 py-3 text-[10px] font-black text-gray-500 uppercase tracking-wider';

  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-gray-200">
      <div className="overflow-x-auto">
        <table className="w-full table-auto divide-y divide-gray-100 text-sm text-start sticky-table min-w-[700px]">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              <th className={`${th} text-start`}>#</th>
              <th className={`${th} text-start`}>{t('rledger.store_user')}</th>
              <th className={`${th} text-start`}>{t('rledger.entry_details')}</th>
              <th className={`${th} text-end`}>{t('rledger.net_amount')}</th>
              <th className={`${th} text-end`}>SIM</th>
              <th className={`${th} text-end`}>Storm</th>
              <th className={`${th} text-end`}>{t('layout.products')}</th>
              <th className={`${th} text-center`}>{t('inv.type')}</th>
              <th className={`${th} text-end`}>{t('daily.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr><td colSpan="9" className="px-4 py-16 text-center"><RefreshCw className="inline animate-spin text-blue-600" size={32} /></td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan="9" className="px-4 py-16 text-center text-gray-500 font-medium text-base">{t('rledger.no_entries')}</td></tr>
            ) : (
              items.map((r, i) => {
                const isIn = r.direction === 'in';
                const manual = r.source === 'manual';
                const repaidDebt = manual ? 0 : Number(r.debt_repayments_amount || 0);
                const deducted = manual
                  ? 0
                  : Number(r.debts_amount || 0) +
                    Number(r.expenses_amount || 0) +
                    Number(r.advances_amount || 0) +
                    Number(r.card_amount || 0);
                const isMuted = r.is_voided;
                const moneyFmt = (v) => (manual ? '—' : formatDZD(v));

                return (
                  <tr key={r.id} className={`transition-colors ${isMuted ? 'bg-gray-50/50 opacity-60' : 'hover:bg-blue-50/30'}`} data-testid="ledger-row">
                    <td className="px-2.5 py-3 text-xs font-bold text-gray-400">{offset + i + 1}</td>
                    <td className="px-2.5 py-3">
                      <div className="font-bold text-gray-900 mb-0.5">{r.store_name}</div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">{r.user_name}</div>
                    </td>
                    <td className="px-2.5 py-3 max-w-[260px]">
                      <div className="font-medium text-gray-800 text-sm mb-1">{r.description}</div>
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                        {formatDateTime(r.created_at)}
                        {manual && <span className="bg-gray-200 text-gray-600 px-1.5 py-0.5 rounded">{t('rledger.manual')}</span>}
                      </div>
                      {repaidDebt > 0.005 && (
                        <div className="text-[10px] font-bold text-emerald-700 bg-emerald-50 inline-block px-2 py-0.5 rounded mt-1 mr-1.5 border border-emerald-200">
                          + {formatDZD(repaidDebt)} debt repaid in cash
                        </div>
                      )}
                      {deducted > 0.005 && (
                        <div className="text-[10px] font-bold text-amber-600 bg-amber-50 inline-block px-2 py-0.5 rounded mt-1 border border-amber-100">
                          - {formatDZD(deducted)} deducted (Debt: {formatDZD(r.debts_amount)}, Exp: {formatDZD(r.expenses_amount)}, Adv: {formatDZD(r.advances_amount)}, Card: {formatDZD(r.card_amount)})
                        </div>
                      )}
                      {r.is_voided && r.void_reason && (
                        <div className="text-[10px] font-bold text-red-600 bg-red-50 inline-block px-2 py-0.5 rounded mt-1 border border-red-100">
                          Voided by {r.voided_by_name || 'Admin'}: {r.void_reason}
                        </div>
                      )}
                    </td>
                    <td className={`px-2.5 py-3 text-end font-black text-base ${isMuted ? 'text-gray-400 line-through' : (isIn ? (Number(r.total_amount) < 0 ? 'text-red-600' : 'text-emerald-600') : 'text-amber-600')}`}>
                      {isIn ? '+' : '−'}{formatDZD(r.total_amount)}
                    </td>
                    <td className="px-2.5 py-3 text-end whitespace-nowrap font-medium text-gray-600">{moneyFmt(r.sim_amount)}</td>
                    <td className="px-2.5 py-3 text-end whitespace-nowrap font-medium text-gray-600">{moneyFmt(r.storm_amount)}</td>
                    <td className="px-2.5 py-3 text-end whitespace-nowrap font-medium text-gray-600">{moneyFmt(r.product_amount)}</td>
                    <td className="px-2.5 py-3 text-center whitespace-nowrap space-y-1">
                      <div>
                        {r.is_voided 
                          ? <span className="inline-flex items-center gap-1 rounded-full bg-gray-200 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-gray-600"><Ban size={10}/> {t('ledger.void')}</span>
                          : <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-blue-700 border border-blue-200"><CheckCircle2 size={10}/> {t('visits.status_active')}</span>}
                      </div>
                      <div>
                        {isIn
                          ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-emerald-700 border border-emerald-200"><ArrowDownRight size={10}/> {t('inv.in')}</span>
                          : <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-amber-700 border border-amber-200"><ArrowUpRight size={10}/> {t('inv.out')}</span>}
                      </div>
                    </td>
                    <td className="px-2.5 py-3 text-end whitespace-nowrap">
                      {!r.is_voided && (
                        <button
                          onClick={() => onVoid(r)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors shadow-sm"
                        >
                          <Ban size={14} /> Void
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Manual entry modal ──────────────────────────────────────────────────────
export function ManualEntryModal({ stores, defaultStoreId, onClose, onSaved }) {
  const { t } = useLanguage();
  const [direction, setDirection] = useState('in');
  const [storeId, setStoreId] = useState(defaultStoreId || (stores[0] ? String(stores[0].id) : ''));
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const store = stores.find((s) => String(s.id) === String(storeId));
  const available = store ? Number(store.balance) : 0;

  const submit = async (e) => {
    e.preventDefault();
    const raw = String(amount).trim();
    if (!storeId) { setError(t('rledger.select_store_err')); return; }
    if (!AMOUNT_RE.test(raw) || Number(raw) <= 0) { setError(t('rledger.positive_amount_err')); return; }
    if (direction === 'out' && Number(raw) > available) {
      setError(`Insufficient funds. Only ${formatDZD(available)} is available in this register.`);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await api.post('/register-ledger/manual', {
        store_id: Number(storeId),
        direction,
        amount: Number(raw),
        description: description.trim() || undefined,
      });
      onSaved(res.data?.message || 'Entry recorded successfully.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to record entry.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 text-start">
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 p-6">
          <h3 className="flex items-center gap-2 text-xl font-black text-gray-900"><ArrowRightLeft size={20} className="text-blue-600" /> {t('rledger.manual_entry')}</h3>
          <button onClick={() => !saving && onClose()} className="text-gray-400 hover:text-gray-900 bg-white p-1.5 rounded-full shadow-sm border border-gray-200 transition-colors"><X size={20} /></button>
        </div>

        <form onSubmit={submit} className="space-y-6 p-8">
          {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700 flex items-center gap-2"><AlertCircle size={18}/> {error}</div>}

          <div className="grid grid-cols-2 gap-3 bg-gray-50/50 p-2 rounded-2xl border border-gray-200">
            <button
              type="button" onClick={() => setDirection('in')}
              className={`flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-3 text-sm font-bold transition-all ${
                direction === 'in' ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-sm' : 'border-transparent text-gray-500 hover:bg-white hover:border-gray-200'
              }`}
            >
              <ArrowDownToLine size={18} /> Add Money
            </button>
            <button
              type="button" onClick={() => setDirection('out')}
              className={`flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-3 text-sm font-bold transition-all ${
                direction === 'out' ? 'border-amber-500 bg-amber-50 text-amber-800 shadow-sm' : 'border-transparent text-gray-500 hover:bg-white hover:border-gray-200'
              }`}
            >
              <ArrowUpFromLine size={18} /> Take Money
            </button>
          </div>

          <div>
            <label className={labelCls}>{t('rledger.target_store_req')}</label>
            <select value={storeId} onChange={(e) => setStoreId(e.target.value)} className={inputCls}>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            {store && (
              <div className="mt-2 flex items-center justify-between bg-sky-50 border border-sky-100 p-3 rounded-xl">
                <span className="text-[10px] font-black uppercase text-sky-600 tracking-wider">{t('rledger.current_balance')}</span>
                <span className="text-sm font-black text-sky-900">{formatDZD(available)}</span>
              </div>
            )}
          </div>

          <div>
            <label className={labelCls}>{t('common.amount_dzd_req')}</label>
            <input
              type="number" min="0" step="0.01" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)}
              className={`${inputCls} font-black text-lg ${direction === 'in' ? 'text-emerald-700 focus:border-emerald-500 focus:ring-emerald-500' : 'text-amber-700 focus:border-amber-500 focus:ring-amber-500'}`}
              placeholder="0.00"
            />
          </div>

          <div>
            <label className={labelCls}>{t('receipt.description')} <span className="normal-case font-medium text-gray-400">{t('modal.optional')}</span></label>
            <input
              type="text" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)}
              placeholder={direction === 'in' ? 'e.g. Float added by owner' : 'e.g. Cash collected by owner'}
              className={inputCls}
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-gray-100 pt-4 mt-2">
            <button type="button" onClick={onClose} disabled={saving} className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 shadow-sm transition-colors">{t('common.cancel')}</button>
            <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-8 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50 shadow-sm transition-all active:scale-95">
              {saving ? <RefreshCw size={16} className="animate-spin" /> : <CheckCircle2 size={18} />} 
              {saving ? 'Saving...' : 'Confirm Entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Void modal ──────────────────────────────────────────────────────────────
export function VoidModal({ entry, onClose, onVoided }) {
  const { t } = useLanguage();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) { setError(t('validation.void_reason_required')); return; }
    setSaving(true);
    setError('');
    try {
      await api.post(`/register-ledger/${entry.id}/void`, { reason: reason.trim() });
      onVoided('Entry successfully voided.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to void the entry.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 text-start">
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between border-b border-gray-100 bg-red-50 p-6">
          <h3 className="flex items-center gap-2 text-xl font-black text-red-900"><ShieldAlert size={20} className="text-red-600" /> {t('rledger.void_entry')}</h3>
          <button onClick={() => !saving && onClose()} className="text-red-400 hover:text-red-800 bg-white border border-red-200 p-1.5 rounded-full shadow-sm transition-colors"><X size={20} /></button>
        </div>

        <form onSubmit={submit} className="space-y-6 p-8">
          {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700 flex items-center gap-2"><AlertCircle size={18}/> {error}</div>}

          <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 space-y-2">
            <div className="font-bold text-gray-900 text-sm">{entry.description}</div>
            <div className="flex items-center justify-between border-t border-gray-200 pt-2 mt-2">
              <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">{entry.store_name} · {entry.direction === 'in' ? 'IN' : 'OUT'}</span>
              <span className="font-black text-gray-900">{formatDZD(entry.total_amount)}</span>
            </div>
          </div>
          
          <p className="text-xs text-gray-500 font-medium leading-relaxed bg-amber-50 p-3 rounded-xl border border-amber-100 text-amber-900">
            A voided entry stays in the history for audit purposes but no longer affects the cash totals.
            {entry.direction === 'in' && ' If part of this money was already taken, void the withdrawal first.'}
          </p>

          <div>
            <label className={labelCls}>{t('rledger.reason_voiding')}</label>
            <textarea
              rows={3} maxLength={500} autoFocus value={reason} onChange={(e) => setReason(e.target.value)}
              placeholder={t('rledger.void_placeholder')}
              className={`${inputCls} resize-none focus:border-red-500 focus:ring-red-500`}
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-gray-100 pt-4 mt-2">
            <button type="button" onClick={onClose} disabled={saving} className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 shadow-sm transition-colors">{t('common.cancel')}</button>
            <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-8 py-3 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50 shadow-sm transition-all active:scale-95">
              {saving ? <RefreshCw size={16} className="animate-spin" /> : <Ban size={18} />} 
              {saving ? 'Voiding...' : 'Confirm Void'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Store Balances Modal ────────────────────────────────────────────────────
export function StoreBalancesModal({ stores, onClose }) {
  const { t } = useLanguage();
  const total = stores.reduce((acc, s) => acc + Number(s.balance || 0), 0);
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 text-start">
      <div className="w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between border-b border-gray-100 bg-sky-50 p-6">
          <h3 className="flex items-center gap-2 text-xl font-black text-sky-900">
            <Wallet size={20} className="text-sky-600" /> Register Balances
          </h3>
          <button onClick={onClose} className="text-sky-400 hover:text-sky-900 bg-white border border-sky-200 p-1.5 rounded-full shadow-sm transition-colors"><X size={20} /></button>
        </div>
        <div className="p-6">
          <div className="space-y-3 mb-6 max-h-[40vh] overflow-y-auto custom-scrollbar pr-2">
            {stores.length === 0 ? (
              <p className="text-sm text-gray-500 font-medium text-center py-4">{t('rledger.no_stores')}</p>
            ) : (
              stores.map(s => (
                <div key={s.id} className="flex justify-between items-center bg-gray-50/80 p-4 rounded-2xl border border-gray-100">
                  <span className="font-bold text-gray-700">{s.name}</span>
                  <span className={`font-black text-lg ${Number(s.balance) < 0 ? 'text-red-600' : 'text-sky-700'}`}>
                    {formatDZD(s.balance)}
                  </span>
                </div>
              ))
            )}
          </div>
          <div className="flex justify-between items-center bg-sky-50 p-5 rounded-2xl border border-sky-100 shadow-inner">
            <span className="text-[10px] font-black uppercase text-sky-600 tracking-wider">{t('rledger.total_all')}</span>
            <span className={`text-2xl font-black ${total < 0 ? 'text-red-600' : 'text-sky-700'}`}>{formatDZD(total)}</span>
          </div>
          <div className="mt-6">
            <button onClick={onClose} className="w-full px-6 py-3.5 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 shadow-sm transition-colors">
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────────
export default function RegisterLedger() {
  const { t } = useLanguage();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(0);
  const [data, setData] = useState({ items: [], total: 0, summary: { collected: 0, taken: 0, remaining: 0 } });
  const [options, setOptions] = useState({ stores: [], users: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showManual, setShowManual] = useState(false);
  const [showBalancesModal, setShowBalancesModal] = useState(false);
  const [voidTarget, setVoidTarget] = useState(null);

  const invalidRange = Boolean(filters.from && filters.to && filters.from > filters.to);
  const hasFilters = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS);

  const fetchOptions = useCallback(async () => {
    try {
      const r = await api.get('/register-ledger/filters');
      setOptions(r.data.data || { stores: [], users: [] });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load filters.');
    }
  }, []);

  const fetchLedger = useCallback(async () => {
    if (invalidRange) return;
    setLoading(true);
    setError('');
    try {
      const params = { limit: PAGE_SIZE, offset: page * PAGE_SIZE };
      Object.entries(filters).forEach(([k, v]) => { if (v && v !== 'all') params[k] = v; });
      if (params.from) params.from = `${params.from}T00:00:00`;
      if (params.to) params.to = `${params.to}T23:59:59`;
      const r = await api.get('/register-ledger', { params });
      setData(r.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load ledger.');
    } finally {
      setLoading(false);
    }
  }, [filters, page, invalidRange]);

  useEffect(() => scheduleLoad(fetchLedger), [fetchLedger]);
  useEffect(() => scheduleLoad(fetchOptions), [fetchOptions]);

  const setFilter = (key, value) => { setFilters((f) => ({ ...f, [key]: value })); setPage(0); };
  const clearFilters = () => { setFilters(EMPTY_FILTERS); setPage(0); };

  const flash = (msg) => { setSuccess(msg); setTimeout(() => setSuccess(''), 4000); };
  const afterChange = (msg) => {
    setShowManual(false);
    setVoidTarget(null);
    flash(msg);
    fetchLedger();
    fetchOptions();
  };

  const from = data.total === 0 ? 0 : page * PAGE_SIZE + 1;
  const to = Math.min((page + 1) * PAGE_SIZE, data.total);
  const hasNext = (page + 1) * PAGE_SIZE < data.total;

  return (
    <div className="space-y-6 pb-12 text-start relative">
      
      {/* HEADER */}
      <div className="flex flex-col gap-4 border-b border-gray-200 pb-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black tracking-tight text-gray-900">
            <Landmark className="text-blue-600" /> Physical Cash Ledger
          </h1>
          <p className="text-sm text-gray-500 font-medium mt-1">{t('rledger.subtitle')}</p>
        </div>
        <div className="flex items-center gap-3 w-full md:w-auto">
          <button
            onClick={() => { fetchLedger(); fetchOptions(); }}
            className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 shadow-sm transition-all active:scale-95"
          >
            <RefreshCw size={16} /> Refresh
          </button>
          <button
            onClick={() => setShowManual(true)}
            disabled={options.stores.length === 0}
            className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50 shadow-sm transition-all active:scale-95"
          >
            <Plus size={18} /> Add / Take Money
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700 animate-in fade-in">
          <AlertCircle size={18} className="shrink-0" /><span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-bold text-green-700 animate-in fade-in">
          <CheckCircle2 size={18} className="shrink-0" /><span>{success}</span>
        </div>
      )}

      {/* KPI WIDGETS */}
      <SummaryCards 
        summary={data.summary} 
        stores={options.stores} 
        selectedStoreId={filters.store_id}
        onViewBalances={() => setShowBalancesModal(true)}
      />
      <p className="-mt-3 text-[10px] font-bold text-gray-400 uppercase tracking-wider pl-2">
        Note: "Collected" and "Taken" respect filters. "Still in Register" is always the true current balance.
      </p>

      {/* FILTER CONSOLE */}
      <div className="rounded-2xl bg-white p-5 shadow-sm border border-gray-200 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className={labelCls}>{t('rledger.store_location')}</label>
            <select value={filters.store_id} onChange={(e) => setFilter('store_id', e.target.value)} className={inputCls}>
              <option value="">{t('trends.all_stores')}</option>
              {options.stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>{t('rledger.cashier_user')}</label>
            <select value={filters.user_id} onChange={(e) => setFilter('user_id', e.target.value)} className={inputCls}>
              <option value="">{t('audit.all_users')}</option>
              {options.users.map((u) => <option key={u.id} value={u.id}>{u.full_name} ({u.role})</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>{t('rledger.entry_status')}</label>
            <select value={filters.status1} onChange={(e) => setFilter('status1', e.target.value)} className={inputCls}>
              <option value="all">{t('rledger.all_statuses')}</option>
              <option value="active">{t('visits.status_active')}</option>
              <option value="void">{t('ledger.voided')}</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>{t('rledger.flow_direction')}</label>
            <select value={filters.status2} onChange={(e) => setFilter('status2', e.target.value)} className={inputCls}>
              <option value="all">{t('rledger.all_flow')}</option>
              <option value="in">{t('rledger.in_collected')}</option>
              <option value="out">{t('rledger.out_taken')}</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pt-4 border-t border-gray-100">
          <div className="w-full md:w-auto">
            <DateRangePicker
              allowEmpty
              range={{ from: filters.from, to: filters.to }}
              onRangeChange={(r) => { setFilters((f) => ({ ...f, ...r })); setPage(0); }}
            />
          </div>
          {hasFilters && (
            <button onClick={clearFilters} className="inline-flex items-center justify-center gap-1.5 text-sm font-bold text-gray-500 hover:text-red-600 transition-colors bg-gray-50 hover:bg-red-50 px-4 py-2 rounded-xl">
              <FilterX size={16} /> Clear Filters
            </button>
          )}
        </div>
      </div>

      {/* TABLE */}
      <LedgerTable items={data.items} offset={page * PAGE_SIZE} loading={loading} onVoid={setVoidTarget} />

      {/* PAGINATION */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
        <span className="text-sm font-bold text-gray-500 bg-white px-4 py-2 rounded-xl border border-gray-200 shadow-sm">
          {data.total === 0 ? 'No entries' : `Showing ${from}–${to} of ${data.total}`}
        </span>
        <div className="flex gap-2 w-full sm:w-auto">
          <button
            onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0 || loading}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40 transition-colors shadow-sm"
          >
            <ChevronLeft size={16} /> Previous
          </button>
          <button
            onClick={() => setPage((p) => p + 1)} disabled={!hasNext || loading}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40 transition-colors shadow-sm"
          >
            Next <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* MODALS */}
      {showManual && (
        <ManualEntryModal
          stores={options.stores}
          defaultStoreId={filters.store_id}
          onClose={() => setShowManual(false)}
          onSaved={afterChange}
        />
      )}
      {voidTarget && (
        <VoidModal entry={voidTarget} onClose={() => setVoidTarget(null)} onVoided={afterChange} />
      )}
      {showBalancesModal && (
        <StoreBalancesModal 
          stores={options.stores} 
          onClose={() => setShowBalancesModal(false)} 
        />
      )}
    </div>
  );
}

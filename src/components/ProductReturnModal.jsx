import { useState, useEffect, useCallback, useRef } from 'react';
import {
  X, Search, Undo2, CheckCircle2, AlertCircle, RefreshCw,
  Smartphone, Package, Calendar, User, Hash,
} from 'lucide-react';
import api from '../api/axios';
import { useLanguage } from '../context/LanguageContext';

const formatDZD = (n) =>
  new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 2 })
    .format(Number(n) || 0);

const formatDateTime = (s) =>
  s ? new Date(s).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }) : '—';

const REASON_PRESETS = [
  'Defective / Malfunctioning',
  'Damaged out of box',
  'Wrong item purchased',
  'Customer changed mind',
];

const newIdemKey = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `pos-ret-${crypto.randomUUID()}`;
  }
  return `pos-ret-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

export default function ProductReturnModal({ sessionId = null, onClose, onComplete }) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [days, setDays] = useState(30);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedSale, setSelectedSale] = useState(null);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdReturn, setCreatedReturn] = useState(null);
  const returnAttempt = useRef(null);

  const fetchSales = useCallback(async (qStr, dWindow) => {
    setLoading(true);
    setError('');
    try {
      const params = { days: dWindow };
      if (qStr.trim()) params.q = qStr.trim();
      const res = await api.get('/inventory/returnable-sales', { params });
      setSales(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load returnable sales.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchSales(query, days);
    }, 280);
    return () => clearTimeout(timer);
  }, [query, days, fetchSales]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedSale) return;
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 3) {
      setError(t('ret.reason_min_err'));
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      if (returnAttempt.current?.saleId !== selectedSale.id) {
        returnAttempt.current = { saleId: selectedSale.id, key: newIdemKey() };
      }
      const payload = {
        idempotency_key: returnAttempt.current.key,
        accessory_sale_id: selectedSale.id,
        ...(selectedSale.serial_id ? { serial_id: selectedSale.serial_id } : {}),
        ...(sessionId ? { refund_session_id: sessionId } : {}),
        reason: trimmedReason,
      };
      const res = await api.post('/inventory/customer-returns', payload);
      setCreatedReturn(res.data?.data || { return_number: 'CRT' });
      if (onComplete) onComplete();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to register product return.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 text-start">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Sticky Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-rose-600 text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <Undo2 size={20} />
            <div>
              <h3 className="font-black text-base sm:text-lg leading-tight">
                {t('pos.return_product', 'Return Product')}
              </h3>
              <p className="text-[11px] text-rose-100 font-medium">
                {t('pos.return_subtitle', 'Search by IMEI / Serial, Ticket #, or recent store sale (including walk-ins)')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/15 transition-colors"
            aria-label={t('receipt.close')}
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-bold text-red-700 flex items-center gap-2">
              <AlertCircle size={18} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {createdReturn ? (
            <div className="py-6 text-center space-y-4">
              <div className="mx-auto w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 size={32} />
              </div>
              <div>
                <h4 className="text-xl font-black text-gray-900">{t('ret.logged_success')}</h4>
                <p className="text-sm text-gray-600 mt-1">
                  Return <span className="font-mono font-black text-rose-700">{createdReturn.return_number}</span> is now{' '}
                  <span className="font-bold text-amber-700">{t('ret.pending_inspection')}</span> in Stock Management.
                </p>
                <p className="text-xs text-gray-500 mt-2">
                  The sale has been removed from profit &amp; commissions. Once the admin inspects it as{' '}
                  <b>{t('inv.restock')}</b>, <b>{t('inv.repair')}</b>, or <b>{t('inv.adj_damage')}</b>, inventory will update accordingly.
                </p>
              </div>
              <div className="pt-2 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setCreatedReturn(null);
                    setSelectedSale(null);
                    setReason('');
                    fetchSales(query, days);
                  }}
                  className="px-4 py-2.5 rounded-xl border border-gray-300 text-sm font-bold text-gray-700 hover:bg-gray-50"
                >
                  {t('ret.return_another_item')}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-xl bg-gray-900 hover:bg-black text-white text-sm font-bold"
                >
                  Done
                </button>
              </div>
            </div>
          ) : selectedSale ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-xl border-2 border-rose-200 bg-rose-50/50 p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 rounded-md bg-gray-900 text-white px-2 py-0.5 font-mono text-[11px] font-black">
                        <Hash size={11} />{selectedSale.id}
                      </span>
                      <span className="font-black text-gray-900 text-base">{selectedSale.product_name}</span>
                    </div>
                    <div className="text-xs text-gray-600 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1">
                        <Calendar size={12} /> {formatDateTime(selectedSale.sold_at)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <User size={12} /> {selectedSale.customer_name || 'Walk-in (No Customer)'}
                        {selectedSale.customer_phone ? ` (${selectedSale.customer_phone})` : ''}
                      </span>
                    </div>
                    {(selectedSale.imei_1 || selectedSale.serial_number) && (
                      <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-indigo-100 text-indigo-800 px-2.5 py-0.5 font-mono text-xs font-bold">
                        <Smartphone size={12} />
                        {selectedSale.imei_1 || selectedSale.serial_number}
                      </div>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-lg font-black text-rose-700">{formatDZD(selectedSale.price)}</div>
                    <button
                      type="button"
                      onClick={() => { setSelectedSale(null); setError(''); }}
                      className="text-xs font-bold text-gray-500 hover:text-gray-900 underline mt-1"
                    >
                      {t('ret.change_sale')}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-gray-500 mb-2">
                  {t('ret.quick_reason')}
                </label>
                <div className="flex flex-wrap gap-2">
                  {REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setReason(preset)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        reason === preset
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-gray-500 mb-1.5">
                  {t('ret.return_reason_req')}
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={t('ret.explain_placeholder')}
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm font-medium focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
                />
              </div>

              <div className="sticky bottom-0 z-10 -mx-5 px-5 py-3 mt-4 bg-white/95 backdrop-blur-sm border-t border-gray-100 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => { setSelectedSale(null); setError(''); }}
                  disabled={submitting}
                  className="sm:w-1/3 py-3 rounded-xl border border-gray-300 font-bold text-sm text-gray-700 hover:bg-gray-50"
                >
                  {t('common.back')}
                </button>
                <button
                  type="submit"
                  disabled={submitting || reason.trim().length < 3}
                  className="sm:flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md"
                >
                  {submitting ? <RefreshCw size={18} className="animate-spin" /> : <Undo2 size={18} />}
                  {submitting ? 'Logging Return...' : `Confirm Return (${formatDZD(selectedSale.price)})`}
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* Search & Timeframe Controls */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search size={17} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('ret.search_placeholder')}
                    className="w-full rounded-xl border border-gray-300 ps-10 pe-3.5 py-2.5 text-sm font-medium focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
                  />
                </div>
                <div className="flex bg-gray-100 p-1 rounded-xl shrink-0">
                  {[7, 30, 90].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDays(d)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        days === d ? 'bg-white text-rose-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      {d}d
                    </button>
                  ))}
                </div>
              </div>

              {/* Matching Store Sales */}
              {loading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-sm font-semibold text-gray-500">
                  <RefreshCw size={18} className="animate-spin text-rose-600" /> Searching store sales...
                </div>
              ) : sales.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Package size={32} className="mx-auto text-gray-300" />
                  <p className="text-sm font-bold text-gray-600">{t('ret.no_matching_sales')}</p>
                  <p className="text-xs text-gray-400">
                    Try expanding the date window (90d), scanning the IMEI, or typing the Ticket # from the receipt.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {sales.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => { setSelectedSale(s); setError(''); }}
                      className="w-full text-start rounded-xl border border-gray-200 hover:border-rose-400 hover:bg-rose-50/40 p-3.5 transition-all flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-0.5 rounded bg-gray-100 text-gray-700 px-1.5 py-0.5 font-mono text-[11px] font-black">
                            #{s.id}
                          </span>
                          <span className="font-bold text-gray-900 text-sm truncate">{s.product_name}</span>
                          {(s.imei_1 || s.serial_number) && (
                            <span className="rounded bg-indigo-50 text-indigo-700 px-1.5 py-0.5 font-mono text-[10px] font-bold">
                              {s.imei_1 || s.serial_number}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-gray-500 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                          <span>{formatDateTime(s.sold_at)}</span>
                          <span>•</span>
                          <span className={s.customer_name ? 'font-semibold text-gray-700' : 'italic text-gray-400'}>
                            {s.customer_name ? `${s.customer_name}${s.customer_phone ? ` (${s.customer_phone})` : ''}` : 'Walk-in'}
                          </span>
                          <span>•</span>
                          <span>By {s.cashier_name}</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-black text-gray-900 text-sm">{formatDZD(s.price)}</div>
                        <div className="text-[10px] font-bold text-rose-600 mt-0.5">{t('ret.select_arrow')}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

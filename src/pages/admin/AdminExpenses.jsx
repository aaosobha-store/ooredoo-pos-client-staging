import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Receipt, Building2, Tag, Filter, Plus, EyeOff,
  RefreshCw, X, AlertTriangle, AlertCircle, CheckCircle2, ChevronLeft, ChevronRight,
  Ban, FilterX, DollarSign, PieChart
} from 'lucide-react';
import api from '../../api/axios';
import DateRangePicker from '../../components/DateRangePicker';
import RegisterExpenseModal from '../../components/RegisterExpenseModal.jsx';

import { useLanguage } from '../../context/LanguageContext';
// ─── Helpers ────────────────────────────────────────────────────────────────

const formatDZD = (n) =>
  new Intl.NumberFormat('fr-DZ', {
    style: 'currency',
    currency: 'DZD',
    maximumFractionDigits: 2,
  }).format(n || 0);

const formatDateShort = (s) =>
  s ? new Date(s).toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: '2-digit' }) : '—';

const formatDateTime = (s) =>
  s
    ? new Date(s).toLocaleString('en-GB', {
        year: 'numeric', month: 'short', day: '2-digit',
        hour: '2-digit', minute: '2-digit',
      })
    : '—';

const CATEGORY_OPTIONS = [
  { value: 'all',       label: 'All categories' },
  { value: 'utility',   label: 'Utility' },
  { value: 'inventory', label: 'Inventory' },
  { value: 'other',     label: 'Other' },
];

const VOIDED_OPTIONS = [
  { value: 'false', label: 'Active Only' },
  { value: 'true',  label: 'Voided Only' },
  { value: 'all',   label: 'All Expenses' },
];

const PAGE_SIZE = 50;

const CATEGORY_BADGE = {
  utility:   'bg-blue-50 text-blue-700 border-blue-200',
  inventory: 'bg-purple-50 text-purple-700 border-purple-200',
  other:     'bg-gray-100 text-gray-600 border-gray-200',
};

const inputCls = 'w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition-shadow bg-white';
const labelCls = 'block text-[10px] font-black text-gray-500 mb-1.5 uppercase tracking-wider';

// ─── Page ───────────────────────────────────────────────────────────────────

export default function AdminExpenses() {
  const { t } = useLanguage();
  // Filter state
  const [filters, setFilters] = useState({
    store_id: 'all',
    category: 'all',
    from:     '',
    to:       '',
    voided:   'false',
  });

  // Data state
  const [stores, setStores]       = useState([]);
  const [expenses, setExpenses]   = useState([]);
  const [offset, setOffset]       = useState(0);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState('');
  const [success, setSuccess]     = useState('');
  
  const [showFilters, setShowFilters] = useState(false);

  // Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState(null);   // expense row to void
  const [voidReason, setVoidReason] = useState('');
  const [voidSubmitting, setVoidSubmitting] = useState(false);

  // ─── Fetch stores once for the filter dropdown ────────────────────────────
  useEffect(() => {
    api.get('/finances/registers')
      .then((r) => setStores(r.data.data || []))
      .catch(() => setStores([]));
  }, []);

  // ─── Fetch expenses whenever filters or pagination changes ────────────────
  const fetchExpenses = useCallback(async () => {
    if (filters.from && filters.to && filters.from > filters.to) return;
    setLoading(true);
    setError('');
    try {
      const params = {
        limit:  PAGE_SIZE,
        offset,
      };
      if (filters.store_id && filters.store_id !== 'all') params.store_id = filters.store_id;
      if (filters.category && filters.category !== 'all') params.category = filters.category;
      if (filters.from)     params.from     = `${filters.from}T00:00:00`;
      if (filters.to)       params.to       = `${filters.to}T23:59:59`;
      if (filters.voided)   params.voided   = filters.voided;

      const r = await api.get('/finances/expenses', { params });
      setExpenses(r.data.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load expenses.');
      setExpenses([]);
    } finally {
      setLoading(false);
    }
  }, [filters, offset]);

  useEffect(() => scheduleLoad(fetchExpenses), [fetchExpenses]);

  // Reset pagination whenever a filter changes.
  const updateFilter = (patch) => {
    setOffset(0);
    setFilters((f) => ({ ...f, ...patch }));
  };

  const clearFilters = () => {
    setOffset(0);
    setFilters({ store_id: 'all', category: 'all', from: '', to: '', voided: 'false' });
  };
  
  const hasFiltersActive = filters.store_id !== 'all' || filters.category !== 'all' || filters.from !== '' || filters.voided !== 'false';

  // ─── Create flow ──────────────────────────────────────────────────────────
  const handleCreated = () => {
    setCreateOpen(false);
    setSuccess(t('expense.recorded_success'));
    setOffset(0);
    fetchExpenses();
    setTimeout(() => setSuccess(''), 4000);
  };

  // ─── Void flow ────────────────────────────────────────────────────────────
  const openVoid = (row) => {
    setVoidTarget(row);
    setVoidReason('');
  };

  const closeVoid = () => {
    setVoidTarget(null);
    setVoidReason('');
  };

  const submitVoid = async (e) => {
    e.preventDefault();
    const reason = voidReason.trim();
    if (reason.length < 1 || reason.length > 500) {
      setError(t('expense.void_len_err'));
      return;
    }
    setVoidSubmitting(true);
    setError('');
    try {
      await api.post(`/finances/expenses/${voidTarget.id}/void`, { reason });
      closeVoid();
      setSuccess(`Expense #${voidTarget.id} voided successfully.`);
      fetchExpenses();
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to void expense.');
    } finally {
      setVoidSubmitting(false);
    }
  };

  // ─── Aggregates (current page) ────────────────────────────────────────────
  const aggregates = useMemo(() => {
    let active = 0;
    let voided = 0;
    expenses.forEach((e) => {
      if (e.is_voided) voided += Number(e.amount || 0);
      else active += Number(e.amount || 0);
    });
    return { active, voided, totalCount: expenses.length };
  }, [expenses]);

  const hasNextPage = expenses.length === PAGE_SIZE;
  const hasPrevPage = offset > 0;

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 pb-12 text-start relative animate-in fade-in slide-in-from-bottom-4 duration-300">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-gray-200 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2 tracking-tight">
            <Receipt className="text-red-600" /> Store Expenses
          </h1>
          <p className="text-sm text-gray-500 font-medium mt-1">{t('expense.audit_subtitle')}</p>
        </div>
        <div className="flex items-center gap-3 w-full md:w-auto">
          <button
            onClick={() => setCreateOpen(true)}
            className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-red-700 transition-all active:scale-95"
          >
            <Plus size={18} /> Record Expense
          </button>
        </div>
      </div>

      {/* Status banners */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700 flex items-center gap-2">
          <AlertCircle size={18} className="flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-bold text-green-700 flex items-center gap-2">
          <CheckCircle2 size={18} className="flex-shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* KPI DASHBOARD */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-200 border-l-4 border-l-red-500 relative overflow-hidden">
          <DollarSign size={80} className="absolute -right-4 -bottom-4 text-red-50 opacity-50 pointer-events-none" />
          <div className="relative z-10">
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1">{t('expense.active_page')}</p>
            <p className="text-3xl font-black text-red-700">{formatDZD(aggregates.active)}</p>
          </div>
        </div>
        
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-200 border-l-4 border-l-gray-400 relative overflow-hidden">
          <Ban size={80} className="absolute -right-4 -bottom-4 text-gray-100 opacity-50 pointer-events-none" />
          <div className="relative z-10">
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1">{t('expense.voided_page')}</p>
            <p className="text-3xl font-black text-gray-400">{formatDZD(aggregates.voided)}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-200 border-l-4 border-l-blue-500 relative overflow-hidden">
          <PieChart size={80} className="absolute -right-4 -bottom-4 text-blue-50 opacity-50 pointer-events-none" />
          <div className="relative z-10">
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1">{t('expense.total_page_entries')}</p>
            <p className="text-3xl font-black text-gray-900">{aggregates.totalCount}</p>
          </div>
        </div>
      </div>

      {/* ─── Filters ────────────────────────────────────────────────────── */}
      <section className="bg-white rounded-3xl shadow-sm border border-gray-200 p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-black text-gray-800 uppercase tracking-wider flex items-center gap-2">
            <Filter size={16} className="text-gray-400" /> Filter Ledger
          </h3>
          <button onClick={() => setShowFilters(!showFilters)} className="text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors">
            {showFilters ? 'Hide Advanced Filters' : 'Show Advanced Filters'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}><Building2 size={12} className="inline mr-1 text-gray-400"/> {t('inv.store')}</label>
            <select
              value={filters.store_id}
              onChange={(e) => updateFilter({ store_id: e.target.value })}
              className={inputCls}
            >
              <option value="all">{t('trends.all_stores')}</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}><Tag size={12} className="inline mr-1 text-gray-400"/> {t('expense.category')}</label>
            <select
              value={filters.category}
              onChange={(e) => updateFilter({ category: e.target.value })}
              className={inputCls}
            >
              {CATEGORY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}><EyeOff size={12} className="inline mr-1 text-gray-400"/> {t('common.status')}</label>
            <select
              value={filters.voided}
              onChange={(e) => updateFilter({ voided: e.target.value })}
              className={inputCls}
            >
              {VOIDED_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
        </div>

        {showFilters && (
          <div className="mt-4 pt-4 border-t border-gray-100 flex flex-col md:flex-row items-end justify-between gap-4 animate-in slide-in-from-top-2">
            <div className="w-full md:w-auto">
              <label className={labelCls}>{t('common.date_range')}</label>
              <DateRangePicker
                allowEmpty
                range={{ from: filters.from, to: filters.to }}
                onRangeChange={(r) => updateFilter(r)}
              />
            </div>
            {hasFiltersActive && (
              <button
                onClick={clearFilters}
                className="w-full md:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gray-50 hover:bg-red-50 text-gray-600 hover:text-red-600 text-sm font-bold transition-colors"
              >
                <FilterX size={16} /> Clear Filters
              </button>
            )}
          </div>
        )}
      </section>

      {/* ─── Table ─────────────────────────────────────────────────────── */}
      <section className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/80">
          <h3 className="font-black text-gray-900">{t('expense.ledger_title')}</h3>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-100 whitespace-nowrap text-start">
            <thead className="bg-gray-50/50">
              <tr>
                <Th>{t('inv.date')}</Th>
                <Th>{t('expense.store_cashier')}</Th>
                <Th>{t('expense.category')}</Th>
                <Th>{t('receipt.description')}</Th>
                <Th align="right">{t('inv.amount')}</Th>
                <Th align="center">{t('common.status')}</Th>
                <Th align="right">{t('daily.actions')}</Th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan="7" className="px-4 py-16 text-center">
                    <RefreshCw className="inline animate-spin text-red-600 mx-auto" size={32} />
                  </td>
                </tr>
              ) : expenses.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-4 py-16 text-center text-sm font-medium text-gray-500">
                    {t('expense.no_match')}
                  </td>
                </tr>
              ) : (
                expenses.map((e) => (
                  <tr
                    key={e.id}
                    className={`transition-colors ${e.is_voided ? 'bg-gray-50/40 opacity-70 hover:opacity-100' : 'hover:bg-red-50/30'}`}
                  >
                    <td className="px-6 py-4">
                      <div className="text-sm font-bold text-gray-900">{formatDateShort(e.expense_date)}</div>
                      <div className="text-[10px] font-medium text-gray-500 tracking-wider uppercase mt-1">
                        Log: {formatDateShort(e.created_at)}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm font-bold text-gray-900">{e.store_name || `#${e.store_id}`}</div>
                      <div className="text-[10px] font-black text-gray-500 uppercase tracking-wider mt-1 flex items-center gap-1">
                        By {e.cashier_name || (e.session_id ? `Session #${e.session_id}` : 'Admin')}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider border ${CATEGORY_BADGE[e.category] || CATEGORY_BADGE.other}`}>
                        {e.category}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm font-medium text-gray-700 max-w-md truncate" title={e.description}>
                      {e.description || '—'}
                    </td>
                    <td className={`px-6 py-4 text-right font-black text-base ${e.is_voided ? 'text-gray-400 line-through' : 'text-red-600'}`}>
                      {formatDZD(e.amount)}
                    </td>
                    <td className="px-6 py-4 text-center">
                      {e.is_voided ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-gray-200 border border-gray-300 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-gray-600" title={e.void_reason || ''}>
                          <Ban size={10} /> Voided
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-700">
                          <CheckCircle2 size={10} /> Active
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {e.is_voided ? (
                        <div className="text-[10px] font-black uppercase tracking-wider text-gray-400" title={`Voided ${formatDateTime(e.voided_at)}`}>
                          Voided by {e.voided_by || 'Admin'}
                        </div>
                      ) : (
                        <button
                          onClick={() => openVoid(e)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-red-50 hover:bg-red-600 hover:text-white rounded-xl text-red-600 text-xs font-bold transition-colors shadow-sm"
                        >
                          <Ban size={14} /> Void
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-col sm:flex-row items-center justify-between px-6 py-4 border-t border-gray-100 bg-gray-50/50 gap-4">
          <div className="text-sm font-bold text-gray-500 bg-white px-4 py-2 rounded-xl shadow-sm border border-gray-200">
            Showing rows {expenses.length === 0 ? 0 : offset + 1} – {offset + expenses.length}
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            <button
              onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
              disabled={!hasPrevPage || loading}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 shadow-sm hover:bg-gray-50 disabled:opacity-50 transition-colors"
            >
              <ChevronLeft size={16} /> Prev
            </button>
            <button
              onClick={() => setOffset((o) => o + PAGE_SIZE)}
              disabled={!hasNextPage || loading}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 shadow-sm hover:bg-gray-50 disabled:opacity-50 transition-colors"
            >
              Next <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </section>

      {/* ─── Create modal ─────────────────────────────────────────────── */}
      {createOpen && (
        <RegisterExpenseModal
          mode="admin"
          onClose={() => setCreateOpen(false)}
          onComplete={handleCreated}
        />
      )}

      {/* ─── Void modal ───────────────────────────────────────────────── */}
      {voidTarget && (
        <VoidExpenseModal
          expense={voidTarget}
          reason={voidReason}
          onReasonChange={setVoidReason}
          onClose={closeVoid}
          onSubmit={submitVoid}
          submitting={voidSubmitting}
        />
      )}
    </div>
  );
}

// ─── Subcomponents ──────────────────────────────────────────────────────────

function Th({ children, align = 'left' }) {
  return (
    <th
      className={`px-6 py-4 text-${align} text-[10px] font-black text-gray-500 uppercase tracking-wider`}
    >
      {children}
    </th>
  );
}

function VoidExpenseModal({ expense, reason, onReasonChange, onClose, onSubmit, submitting }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-start">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between p-6 border-b border-gray-100 bg-red-50">
          <h3 className="font-black text-xl text-red-900 flex items-center gap-2">
            <Ban size={22} className="text-red-600" /> Void Expense
          </h3>
          <button onClick={onClose} className="text-red-400 hover:text-red-900 bg-white p-1.5 rounded-full border border-red-200 shadow-sm transition-colors">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={onSubmit} className="p-8 space-y-6">
          <div className="rounded-2xl bg-gray-50 border border-gray-200 p-5 text-sm space-y-3 shadow-sm">
            <div className="flex justify-between items-center text-gray-600">
              <span className="text-[10px] font-black uppercase tracking-wider">Target Store</span>
              <span className="font-bold text-gray-900">{expense.store_name || `#${expense.store_id}`}</span>
            </div>
            <div className="flex justify-between items-center text-gray-600">
              <span className="text-[10px] font-black uppercase tracking-wider">Date</span>
              <span className="font-bold text-gray-900">{formatDateShort(expense.expense_date)}</span>
            </div>
            <div className="flex justify-between items-center text-gray-600">
              <span className="text-[10px] font-black uppercase tracking-wider">Category</span>
              <span className="font-bold text-gray-900 capitalize">{expense.category}</span>
            </div>
            <div className="flex justify-between items-center text-gray-600 border-t border-gray-200 pt-3">
              <span className="text-[10px] font-black uppercase tracking-wider">Total Amount</span>
              <span className="font-black text-red-600 text-lg">{formatDZD(expense.amount)}</span>
            </div>
            <div className="text-gray-600 pt-1">
              <div className="text-[10px] font-black uppercase tracking-wider mb-1">Description</div>
              <div className="font-medium text-gray-900 bg-white p-2 rounded-lg border border-gray-200">{expense.description}</div>
            </div>
          </div>
          
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs font-bold text-amber-800 leading-relaxed shadow-sm">
            <AlertTriangle size={16} className="inline mr-1 text-amber-600 mb-0.5" />
            Voiding an expense will automatically return the cash ({formatDZD(expense.amount)}) to the store's physical register balance.
          </div>

          <div>
            <label className={labelCls}>
              Reason for Voiding *
            </label>
            <textarea
              required
              value={reason}
              onChange={(e) => onReasonChange(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Provide an explanation for the audit trail..."
              className={`${inputCls} resize-none focus:border-red-500 focus:ring-red-500`}
            />
            <div className="text-[10px] font-bold text-gray-400 text-right mt-1">{reason.length} / 500</div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 shadow-sm transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || reason.trim().length < 1}
              className="inline-flex items-center justify-center gap-2 px-8 py-3 text-sm font-bold text-white bg-red-600 rounded-xl hover:bg-red-700 disabled:opacity-50 shadow-sm transition-all active:scale-95"
            >
              {submitting ? <RefreshCw size={16} className="animate-spin" /> : <Ban size={18} />}
              {submitting ? 'Voiding…' : 'Confirm Void'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

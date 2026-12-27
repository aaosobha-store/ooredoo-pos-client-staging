import { Fragment, useState, useEffect } from 'react';
import api from '../api/axios';
import { useLanguage } from '../context/LanguageContext';
import {
  Search, RefreshCw, Bell, ChevronLeft, ChevronRight, UsersRound, AlertTriangle, Footprints,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import CustomerCorrectionForm from './CustomerCorrectionForm';
import { notifyCorrectionsChanged } from '../hooks/useCorrectionAlerts';
import CustomerVisitTrackerModal, {
  RetentionStatusBadge,
} from './CustomerVisitTrackerModal';

const PAGE_SIZE = 25;

const formatDZD = (n) =>
  new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 0 }).format(
    n || 0
  );

const formatDate = (s) =>
  s
    ? new Date(s).toLocaleDateString('en-GB', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
      })
    : '—';

const looksLikePhone = (p) => /\d{6,}/.test(p || '');

export default function CustomerBrowser({ onSelect }) {
  const { t } = useLanguage();
  const [q, setQ] = useState('');
  const [retentionFilter, setRetentionFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name');
  const [searchParams, setSearchParams] = useSearchParams();
  const needsOnly = searchParams.get('correction') === '1';
  const setNeedsOnly = (enabled) => {
    const next = new URLSearchParams(searchParams);
    if (enabled) next.set('correction', '1');
    else next.delete('correction');
    setSearchParams(next, { replace: true });
  };
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [visitModalCustomer, setVisitModalCustomer] = useState(null);

  const fetchRows = async () => {
    setLoading(true);
    setError('');
    try {
      const params = { sort: sortBy, limit: PAGE_SIZE + 1, offset };
      if (q.trim()) params.q = q.trim();
      if (retentionFilter !== 'all') params.retention = retentionFilter;
      if (needsOnly) params.validation = 'invalid';

      const r = await api.get('/customers', { params });
      setRows(r.data.data || []);
    } catch (err) {
      setError(err.response?.data?.message || t('crm.load_failed'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(
      async () => {
        if (!cancelled) await fetchRows();
      },
      q ? 400 : 0
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, retentionFilter, sortBy, needsOnly, offset]);

  const handleCorrectionSent = (id) => {
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, pending_corrections: (r.pending_corrections || 0) + 1 } : r))
    );
    notifyCorrectionsChanged();
  };

  const visible = rows.filter((r) => looksLikePhone(r.phone_number));
  const paginatedRows = visible.slice(0, PAGE_SIZE);
  const hasNext = visible.length > PAGE_SIZE;
  const page = Math.floor(offset / PAGE_SIZE) + 1;
  const th = 'py-3 px-4 text-[10px] font-bold text-gray-400 uppercase tracking-widest';

  return (
    <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden text-start">
      <div className="p-5 border-b border-gray-100 bg-gray-50/70 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <UsersRound size={20} className="text-red-600" /> {t('crm.my_customers')} ({visible.length})
          </h2>
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
            <label className="flex items-center gap-2 text-sm font-bold text-amber-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={needsOnly}
                onChange={(e) => {
                  setNeedsOnly(e.target.checked);
                  setOffset(0);
                }}
                className="h-4 w-4 rounded border-gray-300 text-amber-600 focus:ring-amber-500"
              />
              <AlertTriangle size={14} /> {t('crm.needs_correction_only')}
            </label>
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setOffset(0);
              }}
              className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-bold text-gray-700 bg-white outline-none focus:border-red-500"
            >
              <option value="name">{t('visits.sort_name', 'Sort: Name (A-Z)')}</option>
              <option value="visits">{t('visits.sort_visits', 'Sort: Most Visits')}</option>
              <option value="recent_visit">{t('visits.sort_recent', 'Sort: Latest Visit')}</option>
              <option value="at_risk">{t('visits.sort_overdue', 'Sort: Most Overdue')}</option>
              <option value="spent">{t('visits.sort_spent', 'Sort: Highest Spend')}</option>
            </select>
            <div className="relative">
              <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={q}
                placeholder={t('crm.search_name_phone')}
                onChange={(e) => {
                  setQ(e.target.value);
                  setOffset(0);
                }}
                className="w-full sm:w-64 rounded-lg border border-gray-200 ps-9 pe-3 py-2 text-sm font-medium text-gray-900 outline-none focus:border-red-500"
              />
            </div>
          </div>
        </div>

        {/* Visit & Retention Segment Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'all', label: t('common.all', 'All') },
            { key: 'visited_today', label: t('visits.status_today', 'Visited Today') },
            { key: 'active', label: t('visits.filter_active', 'Active (≤15d)') },
            { key: 'regular', label: t('visits.filter_regular', 'Regular (16-30d)') },
            { key: 'at_risk', label: t('visits.filter_at_risk', 'Slipping (31-60d)') },
            { key: 'dormant', label: t('visits.filter_dormant', 'Dormant (60d+)') },
          ].map((seg) => (
            <button
              key={seg.key}
              type="button"
              onClick={() => {
                setRetentionFilter(seg.key);
                setOffset(0);
              }}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                retentionFilter === seg.key
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'
              }`}
            >
              {seg.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="m-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm font-bold text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-start table-auto sticky-table min-w-[640px]">
          <thead>
            <tr className="border-b border-gray-100">
              <th className={`${th} text-center w-12`}>#</th>
              <th className={`${th} text-start`}>{t('modal.name')}</th>
              <th className={`${th} text-start`}>{t('modal.phone')}</th>
              <th className={`${th} text-center`}>{t('visits.col_visits', 'Visits')}</th>
              <th className={`${th} text-start`}>{t('visits.last_visit', 'Last Visit')}</th>
              <th className={`${th} text-end`}>{t('visits.avg_basket', 'Avg / Visit')}</th>
              <th className={`${th} text-end`}>{t('crm.available_points')}</th>
              <th className={`${th} text-end`}>{t('crm.total_spent')}</th>
              <th className="py-3 px-4"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {loading ? (
              <tr>
                <td colSpan={9} className="py-10 text-center">
                  <RefreshCw size={22} className="inline animate-spin text-red-600" />
                </td>
              </tr>
            ) : paginatedRows.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-10 text-center text-sm italic font-medium text-gray-500">
                  {t('crm.no_records')}
                </td>
              </tr>
            ) : (
              paginatedRows.map((c, index) => {
                const needsCorrection = c.validation_status === 'invalid';
                return (
                  <Fragment key={c.id}>
                    <tr
                      onClick={() => onSelect?.(c.phone_number)}
                      className={`cursor-pointer transition-colors ${
                        needsCorrection
                          ? 'bg-amber-50/60 hover:bg-amber-50'
                          : 'hover:bg-gray-50/70'
                      }`}
                    >
                      <td className="py-3 px-4 text-center text-xs font-black text-gray-400">
                        {offset + index + 1}
                      </td>
                      <td className="py-3 px-4 font-bold text-gray-900">
                        {c.first_name} {c.last_name}
                        {c.is_pop && (
                          <span className="ms-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black uppercase text-amber-700">
                            <Bell size={10} /> POP
                          </span>
                        )}
                        {needsCorrection && (
                          <span className="ms-2 inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-black uppercase text-red-700">
                            <AlertTriangle size={10} /> {t('crm.needs_correction')}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-gray-600">{c.phone_number}</td>
                      <td className="py-3 px-4 text-center">
                        <span className="font-black text-gray-900">{c.visit_count || 0}</span>
                        {c.visits_this_month > 0 && (
                          <span className="ms-1 text-[10px] font-bold text-emerald-600">
                            (+{c.visits_this_month})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-col items-start gap-0.5">
                          <RetentionStatusBadge
                            status={c.retention_status}
                            daysSince={c.days_since_last_visit}
                            t={t}
                          />
                          <span className="text-[11px] text-gray-400">
                            {formatDate(c.last_visit_at)}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-end font-bold text-gray-700">
                        {formatDZD(c.avg_spend_per_visit || 0)}
                      </td>
                      <td className="py-3 px-4 text-end font-black text-indigo-700">
                        {Math.floor(c.available_points || 0)}
                      </td>
                      <td className="py-3 px-4 text-end font-black text-gray-900 whitespace-nowrap">
                        {formatDZD(c.total_spent)}
                      </td>
                      <td
                        className="py-3 px-4 text-end"
                        onClick={(e) => {
                          e.stopPropagation();
                          setVisitModalCustomer(c);
                        }}
                      >
                        <button
                          type="button"
                          title={t('visits.view_360', '360° Visit Timeline')}
                          className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors inline-flex items-center gap-1 text-xs font-bold"
                        >
                          <Footprints size={15} />
                        </button>
                      </td>
                    </tr>
                    {needsCorrection && (
                      <tr className="bg-amber-50/60">
                        <td colSpan={9} className="px-4 pb-4 pt-0">
                          <CustomerCorrectionForm
                            customer={c}
                            onSent={() => handleCorrectionSent(c.id)}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between p-4 border-t border-gray-100 bg-gray-50/50">
        <button
          onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
          disabled={offset === 0 || loading}
          className="flex items-center gap-1 px-3 py-1.5 text-sm font-bold text-gray-700 bg-white border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50"
        >
          <ChevronLeft size={16} className="rtl:rotate-180" /> {t('common.previous')}
        </button>
        <span className="text-xs font-bold text-gray-500">
          {t('common.page')} {page}
        </span>
        <button
          onClick={() => setOffset(offset + PAGE_SIZE)}
          disabled={!hasNext || loading}
          className="flex items-center gap-1 px-3 py-1.5 text-sm font-bold text-gray-700 bg-white border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50"
        >
          {t('common.next')} <ChevronRight size={16} className="rtl:rotate-180" />
        </button>
      </div>

      {visitModalCustomer && (
        <CustomerVisitTrackerModal
          customerId={visitModalCustomer.id}
          initialCustomer={visitModalCustomer}
          onClose={() => setVisitModalCustomer(null)}
          onUpdatedStats={() => fetchRows()}
        />
      )}
    </div>
  );
}

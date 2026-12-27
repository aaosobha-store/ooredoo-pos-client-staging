import { scheduleLoad } from '../hooks/scheduleLoad';
import { useEffectEvent, useState, useEffect } from 'react';
import api from '../api/axios';
import { useLanguage } from '../context/LanguageContext';
import {
  X, RefreshCw, Calendar, Clock, User, Smartphone, Zap,
  CreditCard, AlertTriangle, CheckCircle2,
  Store, Footprints, PlusCircle, DollarSign,
} from 'lucide-react';

const formatDZD = (n) =>
  new Intl.NumberFormat('fr-DZ', {
    style: 'currency',
    currency: 'DZD',
    maximumFractionDigits: 0,
  }).format(n || 0);

const formatDate = (s) =>
  s
    ? new Date(s).toLocaleDateString('en-GB', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
      })
    : '—';

const formatTime = (s) =>
  s
    ? new Date(s).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

/**
 * Color-coded Retention Status Badge for tables, cards, and POS banners.
 */
export function RetentionStatusBadge({ status, daysSince, t }) {
  const tr = t || ((_, fb) => fb);
  const configs = {
    visited_today: {
      label: tr('visits.status_today', 'Visited Today'),
      cls: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      dot: 'bg-emerald-500 animate-pulse',
    },
    active: {
      label: tr('visits.status_active', 'Active'),
      cls: 'bg-green-50 text-green-700 border-green-200',
      dot: 'bg-green-500',
    },
    regular: {
      label: tr('visits.status_regular', 'Regular'),
      cls: 'bg-blue-50 text-blue-700 border-blue-200',
      dot: 'bg-blue-500',
    },
    at_risk: {
      label: tr('visits.status_at_risk', 'Slipping (30d+)'),
      cls: 'bg-amber-100 text-amber-800 border-amber-300',
      dot: 'bg-amber-500',
    },
    dormant: {
      label: tr('visits.status_dormant', 'Dormant (60d+)'),
      cls: 'bg-rose-100 text-rose-800 border-rose-300',
      dot: 'bg-rose-500',
    },
    new: {
      label: tr('visits.status_new', 'New Client'),
      cls: 'bg-gray-100 text-gray-600 border-gray-200',
      dot: 'bg-gray-400',
    },
  };

  const cfg = configs[status] || configs.new;
  const daysText =
    daysSince === 0
      ? tr('visits.today', 'Today')
      : daysSince !== null && daysSince !== undefined
      ? `${daysSince}${tr('visits.days_ago_short', 'd ago')}`
      : '';

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${cfg.cls}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
      <span>{cfg.label}</span>
      {daysText && status !== 'visited_today' && (
        <span className="opacity-75 font-mono">· {daysText}</span>
      )}
    </span>
  );
}

/**
 * Compact Live Visit Intelligence Banner embedded inside POS Dashboard & Sale Modals
 * whenever a customer is looked up.
 */
export function LivePosVisitBanner({ customer, onUpdatedCustomer }) {
  const { t } = useLanguage();
  const [showTimelineModal, setShowTimelineModal] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkedInMsg, setCheckedInMsg] = useState('');

  if (!customer) return null;
  const s = customer.stats || customer;

  const visitCount = Number(s.visit_count || 0);
  const daysSince = s.days_since_last_visit;
  const avgSpend = Number(s.avg_spend_per_visit || 0);
  const cadence = s.avg_days_between_visits;
  const lastStore = s.last_store_name || s.preferred_store_name;
  const usualStorm = Number(s.usual_storm_amount || 0);
  const outstandingDebt = Number(s.outstanding_debt || 0);
  const retentionStatus = s.retention_status || 'new';

  const nextVisitNumber = daysSince === 0 ? Math.max(1, visitCount) : visitCount + 1;

  const handleQuickCheckIn = async (e) => {
    e.stopPropagation();
    setCheckingIn(true);
    setCheckedInMsg('');
    try {
      const res = await api.post(`/customers/${customer.id}/check-in`, {
        purpose: 'inquiry',
        note: 'POS Walk-in Check-in',
      });
      setCheckedInMsg(t('visits.checkin_logged', 'Visit logged!'));
      if (onUpdatedCustomer && res.data?.data?.stats) {
        onUpdatedCustomer({ ...customer, stats: res.data.data.stats });
      }
      setTimeout(() => setCheckedInMsg(''), 3000);
    } catch {
      /* ignore */
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    <>
      <div className="rounded-xl border border-emerald-300 bg-white/90 p-3 shadow-sm space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 font-black text-emerald-900 bg-emerald-100 px-2.5 py-0.5 rounded-full text-[11px]">
              <Footprints size={12} /> {t('visits.visit_num', 'Visit')} #{nextVisitNumber}
            </span>
            <RetentionStatusBadge status={retentionStatus} daysSince={daysSince} t={t} />
            {s.visits_this_month > 0 && (
              <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">
                {s.visits_this_month} {t('visits.this_month', 'this month')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {checkedInMsg ? (
              <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                <CheckCircle2 size={12} /> {checkedInMsg}
              </span>
            ) : (
              <button
                type="button"
                onClick={handleQuickCheckIn}
                disabled={checkingIn}
                title={t('visits.log_walkin_hint', 'Log a walk-in visit without purchase')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 font-bold text-[11px] transition-colors"
              >
                <PlusCircle size={12} className="text-emerald-600" />
                {t('visits.log_checkin_short', 'Log Walk-in')}
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowTimelineModal(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition-colors shadow-sm"
            >
              <Clock size={12} /> {t('visits.view_360', '360° Visits')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1.5 border-t border-gray-100 text-[11px]">
          <div>
            <span className="text-gray-400 block">{t('visits.last_visit', 'Last Visit')}</span>
            <span className="font-bold text-gray-800">
              {daysSince === null || daysSince === undefined
                ? t('visits.first_time', 'First visit!')
                : daysSince === 0
                ? t('visits.today', 'Today')
                : `${daysSince} ${t('visits.days_ago', 'days ago')}`}
            </span>
          </div>
          <div>
            <span className="text-gray-400 block">{t('visits.usual_store', 'Store')}</span>
            <span className="font-bold text-gray-800 truncate block">
              {lastStore || '—'}
            </span>
          </div>
          <div>
            <span className="text-gray-400 block">{t('visits.avg_basket', 'Avg / Visit')}</span>
            <span className="font-bold text-gray-900">{formatDZD(avgSpend)}</span>
          </div>
          <div>
            <span className="text-gray-400 block">
              {usualStorm > 0
                ? t('visits.usual_storm', 'Usual Storm')
                : t('visits.cadence', 'Visit Frequency')}
            </span>
            <span className="font-bold text-orange-700">
              {usualStorm > 0
                ? `~${formatDZD(usualStorm)}`
                : cadence
                ? `${t('visits.every', 'Every')} ~${cadence}d`
                : '—'}
            </span>
          </div>
        </div>

        {outstandingDebt > 0 && (
          <div className="flex items-center justify-between bg-red-50 border border-red-200 text-red-800 px-2.5 py-1.5 rounded-lg font-bold text-[11px]">
            <span className="flex items-center gap-1">
              <AlertTriangle size={13} className="text-red-600" />
              {t('visits.has_unpaid_debt', 'Unpaid Client Debt')}:
            </span>
            <span className="font-black">{formatDZD(outstandingDebt)}</span>
          </div>
        )}
      </div>

      {showTimelineModal && (
        <CustomerVisitTrackerModal
          customerId={customer.id}
          initialCustomer={customer}
          onClose={() => setShowTimelineModal(false)}
          onUpdatedStats={(newStats) => {
            if (onUpdatedCustomer) onUpdatedCustomer({ ...customer, stats: newStats });
          }}
        />
      )}
    </>
  );
}

/**
 * Full 360° Customer Visit Tracker & Timeline Modal
 */
export default function CustomerVisitTrackerModal({
  customerId,
  initialCustomer = null,
  onClose,
  onUpdatedStats,
}) {
  const { t } = useLanguage();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [purpose, setPurpose] = useState('inquiry');
  const [note, setNote] = useState('');
  const [submittingCheckIn, setSubmittingCheckIn] = useState(false);
  const [checkInSuccess, setCheckInSuccess] = useState('');

  const fetchVisits = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/customers/${customerId}/visits`);
      setData(res.data.data);
      if (onUpdatedStats && res.data.data?.summary) {
        onUpdatedStats(res.data.data.summary);
      }
    } catch (err) {
      setError(err.response?.data?.message || t('common.action_failed'));
    } finally {
      setLoading(false);
    }
  };

  const onFetchVisits = useEffectEvent(fetchVisits);
  useEffect(() => customerId ? scheduleLoad(() => onFetchVisits()) : undefined, [customerId]);

  const handleLogCheckIn = async (e) => {
    e.preventDefault();
    setSubmittingCheckIn(true);
    setCheckInSuccess('');
    setError('');
    try {
      await api.post(`/customers/${customerId}/check-in`, {
        purpose,
        note: note.trim() || null,
      });
      setNote('');
      setCheckInSuccess(t('visits.checkin_logged', 'Walk-in visit recorded!'));
      setTimeout(() => setCheckInSuccess(''), 3000);
      await fetchVisits();
    } catch (err) {
      setError(err.response?.data?.message || t('common.action_failed'));
    } finally {
      setSubmittingCheckIn(false);
    }
  };

  const cust = data?.customer || initialCustomer || {};
  const summary = data?.summary || initialCustomer?.stats || {};
  const visits = data?.visits || [];

  const getItemIcon = (type) => {
    switch (type) {
      case 'sim':
        return <Smartphone size={14} className="text-red-600" />;
      case 'storm':
        return <Zap size={14} className="text-orange-500" />;
      case 'accessory':
        return <CreditCard size={14} className="text-blue-600" />;
      case 'debt_repayment':
        return <DollarSign size={14} className="text-emerald-600" />;
      default:
        return <Footprints size={14} className="text-purple-600" />;
    }
  };

  const favCategoryLabel =
    summary.favorite_category === 'sim'
      ? 'SIM Cards'
      : summary.favorite_category === 'storm'
      ? 'Storm / Recharges'
      : summary.favorite_category === 'accessory'
      ? 'Phones & Products'
      : '—';

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-start"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="bg-gray-900 text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-2xl font-black tracking-tight flex items-center gap-2">
                <Footprints className="text-red-500" size={24} />
                {cust.first_name} {cust.last_name}
              </h2>
              <RetentionStatusBadge
                status={summary.retention_status}
                daysSince={summary.days_since_last_visit}
                t={t}
              />
              {summary.tier && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-white/10 text-white border border-white/20">
                  {summary.tier}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-gray-300 mt-2 font-mono">
              <span>{cust.phone_number}</span>
              {cust.profession && <span>· {cust.profession}</span>}
              {cust.address && <span>· {cust.address}</span>}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="self-end sm:self-center p-2 rounded-full bg-white/10 hover:bg-white/20 text-gray-200 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6 bg-gray-50/40 custom-scrollbar">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm font-bold text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-16 flex justify-center">
              <RefreshCw size={28} className="animate-spin text-red-600" />
            </div>
          ) : (
            <>
              {/* 360° Visit Intelligence Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
                  <div className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
                    {t('visits.total_visits', 'Total Visits')}
                  </div>
                  <div className="text-2xl font-black text-gray-900 mt-1">
                    {summary.visit_count || 0}
                  </div>
                  <div className="text-[11px] font-bold text-emerald-600 mt-0.5">
                    {summary.visits_this_month || 0} {t('visits.this_month', 'this month')}
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
                  <div className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
                    {t('visits.last_visit', 'Last Visit')}
                  </div>
                  <div className="text-lg font-black text-gray-900 mt-1">
                    {summary.days_since_last_visit === null ||
                    summary.days_since_last_visit === undefined
                      ? '—'
                      : summary.days_since_last_visit === 0
                      ? t('visits.today', 'Today')
                      : `${summary.days_since_last_visit}d ago`}
                  </div>
                  <div className="text-[11px] text-gray-500 font-medium truncate mt-0.5">
                    {formatDate(summary.last_visit_at)}
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
                  <div className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
                    {t('visits.cadence', 'Visit Frequency')}
                  </div>
                  <div className="text-lg font-black text-indigo-700 mt-1">
                    {summary.avg_days_between_visits
                      ? `~${summary.avg_days_between_visits} ${t('visits.days', 'days')}`
                      : '—'}
                  </div>
                  <div className="text-[11px] text-gray-500 font-medium truncate mt-0.5">
                    {summary.first_visit_at
                      ? `Since ${formatDate(summary.first_visit_at)}`
                      : '1st visit'}
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
                  <div className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
                    {t('visits.avg_basket', 'Avg / Visit')}
                  </div>
                  <div className="text-lg font-black text-blue-700 mt-1">
                    {formatDZD(summary.avg_spend_per_visit || 0)}
                  </div>
                  <div className="text-[11px] text-gray-500 font-medium truncate mt-0.5">
                    Tot: {formatDZD(summary.total_spent || 0)}
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
                  <div className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
                    {t('visits.usual_store', 'Usual Store')}
                  </div>
                  <div className="text-sm font-black text-gray-900 mt-1 truncate">
                    {summary.preferred_store_name || '—'}
                  </div>
                  <div className="text-[11px] text-gray-500 font-medium truncate mt-0.5">
                    {summary.last_cashier_name ? `Last: ${summary.last_cashier_name}` : '—'}
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
                  <div className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
                    {t('visits.preference', 'Top Habit')}
                  </div>
                  <div className="text-sm font-black text-orange-700 mt-1 truncate">
                    {favCategoryLabel}
                  </div>
                  <div className="text-[11px] text-gray-500 font-medium truncate mt-0.5">
                    {summary.usual_storm_amount > 0
                      ? `Storm ~${formatDZD(summary.usual_storm_amount)}`
                      : `${summary.referrals_count || 0} referrals`}
                  </div>
                </div>
              </div>

              {/* Log Non-Purchase Walk-in / Inquiry Form */}
              <form
                onSubmit={handleLogCheckIn}
                className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
              >
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-gray-700 shrink-0">
                  <PlusCircle size={16} className="text-red-600" />
                  {t('visits.log_walkin_title', 'Log Walk-In / Inquiry')}:
                </div>
                <select
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="rounded-xl border border-gray-300 px-3 py-2 text-xs font-bold text-gray-800 outline-none focus:border-red-500 bg-gray-50"
                >
                  <option value="inquiry">{t('visits.purpose_inquiry', 'General Inquiry')}</option>
                  <option value="price_quote">
                    {t('visits.purpose_quote', 'Phone / Accessory Price Quote')}
                  </option>
                  <option value="pop_check">
                    {t('visits.purpose_pop', 'POP Cycle / Renewal Check')}
                  </option>
                  <option value="device_support">
                    {t('visits.purpose_support', 'Device / Warranty Support')}
                  </option>
                  <option value="follow_up">{t('visits.purpose_followup', 'Follow-Up Visit')}</option>
                </select>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t(
                    'visits.checkin_note_placeholder',
                    'Optional note (e.g. Asked about Redmi Note 13, coming back tomorrow)...'
                  )}
                  className="flex-1 rounded-xl border border-gray-300 px-3 py-2 text-xs font-medium text-gray-900 outline-none focus:border-red-500"
                />
                <button
                  type="submit"
                  disabled={submittingCheckIn}
                  className="px-4 py-2 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-bold transition-colors disabled:opacity-50 shrink-0"
                >
                  {submittingCheckIn
                    ? t('common.saving', 'Saving...')
                    : t('visits.record_visit_btn', 'Record Visit')}
                </button>
              </form>

              {checkInSuccess && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-bold text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 size={16} /> {checkInSuccess}
                </div>
              )}

              {/* Chronological Visit Timeline */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black uppercase tracking-wider text-gray-700 flex items-center gap-2">
                    <Calendar size={16} className="text-red-600" />
                    {t('visits.timeline_title', 'Chronological Store Visit Timeline')} ({visits.length})
                  </h3>
                </div>

                {visits.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center text-sm text-gray-500 font-medium">
                    {t('visits.no_visits_yet', 'No store visits recorded for this customer yet.')}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {visits.map((v) => (
                      <div
                        key={v.visit_date}
                        className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden"
                      >
                        <div className="bg-gray-50 px-4 py-3 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="px-2.5 py-1 rounded-lg bg-gray-900 text-white text-xs font-black">
                              {t('visits.visit_num', 'Visit')} #{v.visit_number}
                            </span>
                            <span className="font-bold text-sm text-gray-900">
                              {formatDate(v.started_at)}
                            </span>
                            <span className="text-xs text-gray-500 font-mono">
                              {formatTime(v.started_at)}
                              {formatTime(v.ended_at) !== formatTime(v.started_at)
                                ? ` – ${formatTime(v.ended_at)}`
                                : ''}
                            </span>
                            {v.store_name && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold">
                                <Store size={11} /> {v.store_name}
                              </span>
                            )}
                            {v.cashier_name && (
                              <span className="inline-flex items-center gap-1 text-xs text-gray-500 font-medium">
                                <User size={12} /> {v.cashier_name}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3">
                            {v.points_earned > 0 && (
                              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                +{Math.floor(v.points_earned)} {t('ledger.pts')}
                              </span>
                            )}
                            {v.points_redeemed > 0 && (
                              <span className="text-xs font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                                -{Math.floor(v.points_redeemed)} {t('ledger.pts')}
                              </span>
                            )}
                            <span className="text-base font-black text-gray-900">
                              {v.is_checkin_only
                                ? t('visits.walkin_only', 'Walk-In / Inquiry')
                                : formatDZD(v.total_spent)}
                            </span>
                          </div>
                        </div>

                        <ul className="divide-y divide-gray-100">
                          {v.items.map((it, idx) => (
                            <li
                              key={`${it.type}-${it.id}-${idx}`}
                              className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-gray-50/60"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="p-1.5 rounded-lg bg-gray-100 shrink-0">
                                  {getItemIcon(it.type)}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold text-gray-900 truncate">{it.label}</div>
                                  <div className="text-[11px] text-gray-500">
                                    {it.detail} · {formatTime(it.occurred_at)}
                                  </div>
                                </div>
                              </div>
                              <div className="font-bold text-gray-900 shrink-0">
                                {it.type === 'checkin' ? (
                                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                                    {it.detail}
                                  </span>
                                ) : (
                                  formatDZD(it.amount)
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

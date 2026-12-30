import { moneyPost } from '../api/operations';
import { useState, useEffect } from 'react';
import api from '../api/axios';
import { useLanguage } from '../context/LanguageContext';
import { interpolate, localeFor } from '../utils/i18n';
import {
  X, RefreshCw, Plus, Wallet, Ban, CheckCircle2,
  ArrowDownCircle, ArrowUpCircle, ChevronLeft, ChevronRight,
  AlertTriangle, Banknote, TrendingUp, CalendarX, HandCoins, History, SlidersHorizontal, ShieldCheck
} from 'lucide-react';  

const PAGE_SIZE = 50;
const AMOUNT_MIN = 0.01;
const AMOUNT_MAX = 9999999999.99;
const AMOUNT_RE = /^\d+(\.\d{1,2})?$/;
const NOTE_MAX = 500;

const pad = (n) => String(n).padStart(2, '0');
const getCurrentMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

const formatDZD = (n) =>
  new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD' }).format(Number(n) || 0);

const formatTimestamp = (iso, locale) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString(locale, {
      year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return iso;
  }
};

export default function CashierAdvancePanel({ sessionId: propSessionId = null, refreshKey = 0, onChange }) {
  const { t, language } = useLanguage();
  const locale = localeFor(language);
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth());
  const isCurrentMonth = selectedMonth === getCurrentMonth();

  const [detectedSessionId, setDetectedSessionId] = useState(null);
  const activeSessionId = propSessionId ?? detectedSessionId;

  const [data, setData] = useState({ outstanding_balance: 0, items: [] });
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [internalRefresh, setInternalRefresh] = useState(0);
  const [payroll, setPayroll] = useState(null);
  const [loadedPayroll, setLoadedPayroll] = useState(null);
  const payrollLoading = loadedPayroll?.month !== selectedMonth ||
    loadedPayroll?.refreshKey !== refreshKey || loadedPayroll?.revision !== internalRefresh;

  const [showModal, setShowModal] = useState(false);
  const [formAmount, setFormAmount] = useState('');
  const [formNote, setFormNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [rowToVoid, setRowToVoid] = useState(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidSubmitting, setVoidSubmitting] = useState(false);
  const [voidError, setVoidError] = useState('');

  // Auto-detect open session when rendered as a standalone page
  useEffect(() => {
    if (propSessionId !== null) return;
    let cancelled = false;
    api.get('/sessions?status=open')
      .then((res) => {
        if (!cancelled) {
          const openSess = res.data?.data?.[0];
          setDetectedSessionId(openSess ? openSess.id : null);
        }
      })
      .catch(() => {
        if (!cancelled) setDetectedSessionId(null);
      });
    return () => { cancelled = true; };
  }, [propSessionId, internalRefresh]);

  useEffect(() => {
    let cancelled = false;
    async function loadAdvances() {
      setLoading(true);
      setError('');
      try {
        const offset = page * PAGE_SIZE;
        const res = await api.get('/advances/me', {
          params: { month: selectedMonth, limit: PAGE_SIZE, offset },
        });
        if (cancelled) return;
        const payload = res.data?.data || { outstanding_balance: 0, items: [] };
        setData({
          outstanding_balance: Number(payload.outstanding_balance) || 0,
          items: Array.isArray(payload.items) ? payload.items : [],
        });
        setHasMore((payload.items?.length || 0) === PAGE_SIZE);
      } catch (err) {
        if (!cancelled) setError(err.response?.data?.message || t('common.action_failed'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadAdvances();
    return () => { cancelled = true; };
  }, [selectedMonth, page, refreshKey, internalRefresh, t]);

  useEffect(() => {
    let cancelled = false;
    api.get('/advances/salary/me', { params: { month: selectedMonth } })
      .then((res) => { if (!cancelled) setPayroll(res.data?.data || null); })
      .catch(() => { if (!cancelled) setPayroll(null); })
      .finally(() => { if (!cancelled) setLoadedPayroll({ month: selectedMonth, refreshKey, revision: internalRefresh }); });
    return () => { cancelled = true; };
  }, [selectedMonth, refreshKey, internalRefresh]);

  const refreshPanel = () => setInternalRefresh((n) => n + 1);

  const openModal = () => {
    setFormAmount(''); setFormNote(''); setFormError(''); setShowModal(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setShowModal(false);
  };

  const handleSubmitAdvance = async (e) => {
    e.preventDefault();
    setFormError('');

    const raw = String(formAmount).trim();
    if (!raw || !AMOUNT_RE.test(raw)) {
      setFormError(t('validation.amount_positive_decimals'));
      return;
    }
    const amount = Number(raw);
    if (!Number.isFinite(amount) || amount < AMOUNT_MIN || amount > AMOUNT_MAX) {
      setFormError(interpolate(t('validation.amount_between'), { min: formatDZD(AMOUNT_MIN), max: formatDZD(AMOUNT_MAX) }));
      return;
    }
    const noteTrim = formNote.trim();
    if (noteTrim.length > NOTE_MAX) {
      setFormError(interpolate(t('validation.note_max'), { max: NOTE_MAX }));
      return;
    }

    try {
      setSubmitting(true);
      await moneyPost('/advances', { amount, ...(noteTrim ? { note: noteTrim } : {}) });
      setShowModal(false);
      if (page !== 0) setPage(0); else refreshPanel();
      onChange?.();
    } catch (err) {
      setFormError(err.response?.data?.message || t('common.action_failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const canVoidRow = (row) =>
    !row.is_voided && row.direction === 'advance' && activeSessionId != null && row.session_id === activeSessionId;

  const openVoidModal = (row) => {
    setRowToVoid(row); setVoidReason(''); setVoidError('');
  };

  const closeVoidModal = () => {
    if (voidSubmitting) return;
    setRowToVoid(null);
  };

  const submitVoid = async (e) => {
    e.preventDefault();
    setVoidError('');
    const trimmed = voidReason.trim();
    if (trimmed.length < 1 || trimmed.length > 500) {
      setVoidError(t('validation.reason_length'));
      return;
    }

    try {
      setVoidSubmitting(true);
      await api.post(`/advances/${rowToVoid.id}/void`, { reason: trimmed });
      setRowToVoid(null);
      refreshPanel();
      onChange?.();
    } catch (err) {
      setVoidError(err.response?.data?.message || t('common.action_failed'));
    } finally {
      setVoidSubmitting(false);
    }
  };

  const totalCommissionsAndBonuses = payroll
    ? (Number(payroll.sim_commission) || 0) +
      (Number(payroll.accessory_commission) || 0) +
      (Number(payroll.app_commission) || 0) +
      (Number(payroll.new_client_commission) || 0) +
      (Number(payroll.daily_storm_bonus) || 0) +
      (Number(payroll.looks_bonus) || 0) +
      (Number(payroll.hours_bonus) || 0) +
      (Number(payroll.storm_bonus) || 0) +
      (Number(payroll.manual_bonus) || 0) +
      (Number(payroll.payment_extra) || 0)
    : 0;

  const totalPenalties = payroll
    ? (Number(payroll.absence_penalty) || 0) + (Number(payroll.manual_penalty) || 0)
    : 0;

  const activeAdjustments = Array.isArray(payroll?.adjustments)
    ? payroll.adjustments
    : [];

  return (
    <div className="space-y-6 text-start pb-10">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Wallet className="text-red-600" /> {t('advances.my_salary_page_nav')}
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">{t('advances.my_salary_page_sub')}</p>
        </div>
        <div className="flex items-center gap-3">
          <div>
            <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-0.5">
              {t('payroll.month')}
            </label>
            <input
              type="month"
              value={selectedMonth}
              max={getCurrentMonth()}
              onChange={(e) => {
                if (e.target.value) {
                  setSelectedMonth(e.target.value);
                  setPage(0);
                }
              }}
              className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-gray-800 focus:border-red-500 focus:ring-red-500"
            />
          </div>
          <button
            onClick={refreshPanel}
            className="mt-4 inline-flex items-center gap-2 rounded-md bg-white px-3 py-2 text-sm font-semibold text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50"
          >
            <RefreshCw size={14} /> {t('common.refresh')}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Top KPI Cards */}
      {payroll && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl bg-white border border-gray-200 p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500">{t('payroll.total_salary')}</span>
              <Banknote size={18} className="text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-gray-900">{formatDZD(payroll.total_salary)}</div>
            <div className="mt-1 text-xs text-gray-500">
              {t('advances.base_salary')}: <span className="font-semibold text-gray-800">{formatDZD(payroll.base_salary)}</span>
            </div>
            {payroll.insurance_enabled && Number(payroll.insurance_amount) > 0 && (
                    <div className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-indigo-50/70 border border-indigo-100">
                      <span className="text-indigo-900 font-semibold flex items-center gap-1.5 text-xs sm:text-sm">
                        <ShieldCheck size={16} className="text-indigo-600 shrink-0" />
                        <span>{t('payroll.th_insurance')}</span>
                        <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 uppercase">
                          {t('payroll.not_taken_by_cashier')}
                        </span>
                      </span>
                      <span className="font-bold text-indigo-700">{formatDZD(payroll.insurance_amount)}</span>
                    </div>
                  )}
          </div>

          <div className="rounded-xl bg-white border border-gray-200 p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500">{t('advances.comms_and_bonuses')}</span>
              <TrendingUp size={18} className="text-blue-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-emerald-700">+{formatDZD(totalCommissionsAndBonuses)}</div>
            <div className="mt-1 text-xs text-gray-500">
              {interpolate(t('payroll.sim_units'), { count: payroll.sim_units })} · {interpolate(t('payroll.acc_sold'), { count: payroll.accessory_units })}
            </div>
          </div>

          <div className="rounded-xl bg-white border border-gray-200 p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500">{t('payroll.penalties_absences')}</span>
              <CalendarX size={18} className="text-red-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-red-600">
              {totalPenalties > 0 ? `-${formatDZD(totalPenalties)}` : formatDZD(0)}
            </div>
            <div className="mt-1 text-xs text-gray-500">
              {interpolate(t('payroll.absent_days_short'), { days: payroll.absence_days || 0 })}
            </div>
          </div>

          <div className="rounded-xl bg-white border border-gray-200 p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500">{t('advances.still_to_receive')}</span>
              <HandCoins size={18} className="text-purple-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-gray-900">
              {formatDZD(payroll.suggested_cash)}
            </div>
            <div className="mt-1 text-xs text-gray-500">
              {t('advances.paid_to_me')}: <span className="font-semibold text-green-700">{formatDZD(payroll.amount_paid)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Main Two-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Detailed Salary Breakdown, Adjustments & Payments (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Salary Breakdown Card */}
          <div className="bg-white rounded-xl shadow-sm ring-1 ring-gray-200 overflow-hidden">
            <div className="bg-gray-50 px-5 py-3.5 border-b border-gray-200 flex items-center justify-between">
              <h3 className="font-bold text-gray-900 flex items-center gap-2">
                <Banknote size={18} className="text-emerald-600" /> {t('advances.my_salary')} · {selectedMonth}
              </h3>
              {payroll && payroll.remaining_salary <= 0 && payroll.total_salary > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-bold text-green-800">
                  <CheckCircle2 size={13} /> {t('payroll.paid_badge')}
                </span>
              )}
            </div>

            {payrollLoading ? (
              <div className="p-8 flex justify-center"><RefreshCw className="animate-spin text-gray-400" /></div>
            ) : !payroll ? (
              <div className="p-6 text-sm text-gray-500 text-center">{t('common.no_data')}</div>
            ) : (
              <div className="p-5 space-y-4">
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between py-1 border-b border-gray-100">
                    <span className="text-gray-600 font-medium">{t('advances.base_salary')}</span>
                    <span className="font-bold text-gray-900">{formatDZD(payroll.base_salary)}</span>
                  </div>

                  <div className="flex justify-between py-1 border-b border-gray-100">
                    <span className="text-gray-600">{interpolate(t('advances.sim_commission'), { count: payroll.sim_units })}</span>
                    <span className="font-semibold text-emerald-700">+{formatDZD(payroll.sim_commission)}</span>
                  </div>

                  <div className="flex justify-between py-1 border-b border-gray-100">
                    <span className="text-gray-600">{interpolate(t('advances.accessory_commission'), { count: payroll.accessory_units })}</span>
                    <span className="font-semibold text-emerald-700">+{formatDZD(payroll.accessory_commission)}</span>
                  </div>

                  <div className="flex justify-between py-1 border-b border-gray-100">
                    <span className="text-gray-600">
                      {interpolate(t('advances.app_commission'), { count: payroll.app_installs })}
                      {!payroll.app_commission_enabled && (
                        <span className="ms-1 text-xs text-gray-400">({t('payroll.not_counted')})</span>
                      )}
                    </span>
                    <span className={payroll.app_commission_enabled ? 'font-semibold text-emerald-700' : 'text-gray-400 line-through'}>
                      +{formatDZD(payroll.app_commission_enabled ? payroll.app_commission : payroll.app_commission_earned)}
                    </span>
                  </div>

                  <div className="flex justify-between py-1 border-b border-gray-100">
                    <span className="text-gray-600">{t('payroll.th_looks')}</span>
                    <span className={payroll.looks_bonus_enabled ? 'font-semibold text-emerald-700' : 'text-gray-400'}>
                      +{formatDZD(payroll.looks_bonus)}
                    </span>
                  </div>

                  <div className="flex justify-between py-1 border-b border-gray-100">
                    <span className="text-gray-600">
                      {t('payroll.new_client_comm', 'New CRM Clients Added')} ({payroll.new_clients_count || 0} valid{payroll.new_clients_invalid_count > 0 ? ` · ${payroll.new_clients_invalid_count} invalid deducted (−${formatDZD(payroll.new_client_commission_deducted)})` : ''} × {formatDZD(payroll.new_client_commission_rate || 25)})
                      {payroll.new_client_commission_enabled === false && (
                        <span className="ms-1 text-xs text-gray-400">({t('payroll.not_counted')})</span>
                      )}
                    </span>
                    <span className={payroll.new_client_commission_enabled !== false ? 'font-semibold text-emerald-700' : 'text-gray-400 line-through'}>
                      +{formatDZD(payroll.new_client_commission_enabled !== false ? payroll.new_client_commission : payroll.new_client_commission_earned)}
                    </span>
                  </div>

                  <div className="flex justify-between py-1 border-b border-gray-100">
                    <span className="text-gray-600">
                      {t('payroll.daily_storm_bonus', 'Daily Storm > 25,000 DA Bonus')} ({payroll.daily_storm_days || 0}d × {formatDZD(payroll.daily_storm_bonus_rate || 100)})
                      {payroll.daily_storm_bonus_enabled === false && (
                        <span className="ms-1 text-xs text-gray-400">({t('payroll.not_counted')})</span>
                      )}
                    </span>
                    <span className={payroll.daily_storm_bonus_enabled !== false ? 'font-semibold text-emerald-700' : 'text-gray-400 line-through'}>
                      +{formatDZD(payroll.daily_storm_bonus_enabled !== false ? payroll.daily_storm_bonus : payroll.daily_storm_bonus_earned)}
                    </span>
                  </div>

                  <div className="flex justify-between py-1 border-b border-gray-100">
                    <span className="text-gray-600">
                      {t('payroll.punctuality_bonus', 'Clock-In Punctuality')} ({payroll.on_time_work_days || 0}d worked on-time · In {payroll.work_start_time || '08:00'} ±{payroll.punctuality_grace_minutes || 15}m{payroll.off_days_counted > 0 ? ` · ${payroll.off_days_counted}d off (0 DA)` : ''})
                    </span>
                    <span className={payroll.hours_bonus_enabled !== false ? 'font-semibold text-emerald-700' : 'text-gray-400'}>
                      +{formatDZD(payroll.hours_bonus)}
                    </span>
                  </div>

                  <div className="flex justify-between py-1 border-b border-gray-100">
                    <span className="text-gray-600">
                      {t('payroll.bonus_top_storm')}
                      <span className="ms-1 text-xs text-gray-400">
                        ({interpolate(t('payroll.storm_total_title'), { amount: formatDZD(payroll.storm_total) })})
                      </span>
                    </span>
                    <span className={payroll.is_top_storm ? 'font-semibold text-emerald-700' : 'text-gray-400'}>
                      +{formatDZD(payroll.storm_bonus)}
                    </span>
                  </div>

                  {Number(payroll.manual_bonus) > 0 && (
                    <div className="flex justify-between py-1 border-b border-gray-100">
                      <span className="text-gray-600">{t('payroll.admin_bonus')}</span>
                      <span className="font-semibold text-emerald-700">+{formatDZD(payroll.manual_bonus)}</span>
                    </div>
                  )}

                  {Number(payroll.payment_extra) > 0 && (
                    <div className="flex justify-between py-1 border-b border-gray-100">
                      <span className="text-gray-600">{t('payroll.extra_added')}</span>
                      <span className="font-semibold text-emerald-700">+{formatDZD(payroll.payment_extra)}</span>
                    </div>
                  )}

                  {(Number(payroll.absence_days) > 0 || Number(payroll.absence_penalty) > 0) && (
                    <div className="flex justify-between py-1 border-b border-gray-100 text-red-600">
                      <span>{interpolate(t('payroll.absence_deduction_line'), { days: payroll.absence_days })}{payroll.auto_absence_days > 0 ? ` (${payroll.auto_absence_days}d auto >2h late/no-show)` : ''}</span>
                      <span className="font-semibold">-{formatDZD(payroll.absence_penalty)}</span>
                    </div>
                  )}

                  {Number(payroll.manual_penalty) > 0 && (
                    <div className="flex justify-between py-1 border-b border-gray-100 text-red-600">
                      <span>{t('payroll.admin_penalty')}</span>
                      <span className="font-semibold">-{formatDZD(payroll.manual_penalty)}</span>
                    </div>
                  )}
                </div>

                {/* Totals Summary Box */}
                <div className="rounded-lg bg-gray-50 p-4 border border-gray-200 space-y-2 text-sm">
                  <div className="flex justify-between font-bold text-gray-900 text-base">
                    <span>{t('payroll.total_salary')}</span>
                    <span>{formatDZD(payroll.total_salary)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>{t('advances.paid_to_me')}</span>
                    <span className="font-bold text-green-700">{formatDZD(payroll.amount_paid)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>{t('advances.advance_deducted')}</span>
                    <span className="font-semibold text-orange-700">{formatDZD(payroll.advance_deducted)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>{t('payroll.advance_of_month')}</span>
                    <span className="font-semibold text-purple-700">{formatDZD(payroll.outstanding_advance)}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-gray-200 font-extrabold text-gray-900 text-base">
                    <span>{t('advances.still_to_receive')}</span>
                    <span className={payroll.suggested_cash > 0 ? 'text-red-600' : 'text-green-700'}>
                      {formatDZD(payroll.suggested_cash)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Admin Adjustments & Absences Card */}
          <div className="bg-white rounded-xl shadow-sm ring-1 ring-gray-200 overflow-hidden">
            <div className="bg-gray-50 px-5 py-3.5 border-b border-gray-200">
              <h3 className="font-bold text-gray-900 flex items-center gap-2 text-sm">
                <SlidersHorizontal size={16} className="text-red-600" /> {t('payroll.recorded_adjustments')} ({selectedMonth})
              </h3>
            </div>
            <div className="p-4">
              {activeAdjustments.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-4">{t('common.no_data')}</p>
              ) : (
                <div className="space-y-2">
                  {activeAdjustments.map((adj) => (
                    <div
                      key={adj.id}
                      className={`flex items-center justify-between rounded-lg border p-3 text-sm ${
                        adj.is_voided ? 'bg-red-50/40 border-red-100 opacity-60' : 'bg-white border-gray-100'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className={`font-semibold ${adj.is_voided ? 'line-through text-gray-400' : 'text-gray-900'}`}>
                          {adj.kind === 'absence'
                            ? `${t('payroll.kind_absence')} (${adj.days}d${adj.absence_date ? ` · ${adj.absence_date}` : ''})`
                            : adj.kind === 'bonus'
                            ? t('payroll.kind_bonus')
                            : t('payroll.kind_penalty')}
                          {adj.note && <span className="font-normal text-gray-600"> — {adj.note}</span>}
                        </div>
                        <div className="text-xs text-gray-400 mt-0.5">
                          {formatTimestamp(adj.created_at, locale)}
                          {adj.is_voided && (
                            <span className="ms-2 inline-flex rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700 uppercase">
                              {t('advances.voided')}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`font-bold shrink-0 ms-3 ${
                          adj.is_voided
                            ? 'line-through text-gray-400'
                            : adj.kind === 'bonus'
                            ? 'text-emerald-700'
                            : 'text-red-600'
                        }`}
                      >
                        {adj.kind === 'bonus' ? `+${formatDZD(adj.amount)}` : `-${formatDZD(adj.amount)}`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Salary Payments Received Card */}
          <div className="bg-white rounded-xl shadow-sm ring-1 ring-gray-200 overflow-hidden">
            <div className="bg-gray-50 px-5 py-3.5 border-b border-gray-200">
              <h3 className="font-bold text-gray-900 flex items-center gap-2 text-sm">
                <History size={16} className="text-green-600" /> {t('advances.payments_received')} ({selectedMonth})
              </h3>
            </div>
            <div className="p-4">
              {!payroll?.payments || payroll.payments.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-4">{t('payroll.no_payments')}</p>
              ) : (
                <div className="space-y-2">
                  {payroll.payments.map((p) => (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between rounded-lg border p-3 text-sm ${
                        p.is_voided ? 'bg-red-50/50 border-red-100 opacity-75' : 'bg-white border-gray-100'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className={`font-semibold ${p.is_voided ? 'text-gray-500 line-through' : 'text-gray-900'}`}>
                          {formatDZD(p.amount)}
                          {Number(p.extra_amount) > 0 && (
                            <span className="text-xs text-emerald-700 font-semibold ms-1">
                              (+{formatDZD(p.extra_amount)} {t('payroll.admin_extra_short')})
                            </span>
                          )}
                          {Number(p.advance_deducted) > 0 && (
                            <span className="text-xs text-orange-700 font-normal ms-1">
                              {interpolate(t('advances.advance_deducted_inline'), { amount: formatDZD(p.advance_deducted) })}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">
                          {formatTimestamp(p.created_at, locale)}
                          {p.note && <span> — {p.note}</span>}
                          {p.is_voided && (
                            <span className="ms-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-100 text-red-700 uppercase">
                              {t('advances.voided')}
                            </span>
                          )}
                        </p>
                      </div>
                      <span className="inline-flex rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-bold text-green-800">
                        {p.is_voided ? t('advances.voided') : t('payroll.paid_badge')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Monthly Advances Ledger (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-xl shadow-sm ring-1 ring-gray-200 overflow-hidden">
            <div className="px-5 py-5 border-b border-gray-100 bg-gradient-to-br from-purple-50 to-white">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                {t('advances.outstanding')} · {selectedMonth}
              </p>
              <p className="text-3xl font-extrabold text-gray-900">
                {formatDZD(data.outstanding_balance)}
              </p>
              <button
                onClick={openModal}
                disabled={activeSessionId == null || !isCurrentMonth}
                className="mt-3 inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-purple-600 rounded-md hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus size={16} /> {t('advances.record_btn')}
              </button>
              {activeSessionId == null && isCurrentMonth && (
                <p className="mt-2 text-xs text-amber-700">
                  {t('advances.open_session_required_hint')}
                </p>
              )}
            </div>

            <div className="p-3 max-h-[500px] overflow-y-auto">
              {loading ? (
                <div className="flex justify-center py-8"><RefreshCw className="animate-spin text-gray-400" /></div>
              ) : data.items.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-8">{t('advances.no_history')}</p>
              ) : (
                <div className="space-y-2">
                  {data.items.map((row) => {
                    const isAdvance = row.direction === 'advance';
                    return (
                      <div
                        key={row.id}
                        className={`flex items-center justify-between p-3 rounded-lg border ${
                          row.is_voided
                            ? 'bg-red-50/50 border-red-100 opacity-75'
                            : 'bg-white border-gray-100 hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`p-2 rounded-full ${
                              row.is_voided ? 'bg-red-100' : isAdvance ? 'bg-purple-100' : 'bg-green-100'
                            }`}
                          >
                            {row.is_voided ? (
                              <Ban size={16} className="text-red-500" />
                            ) : isAdvance ? (
                              <ArrowDownCircle size={16} className="text-purple-600" />
                            ) : (
                              <ArrowUpCircle size={16} className="text-green-600" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className={`text-sm font-medium ${row.is_voided ? 'text-gray-500 line-through' : 'text-gray-900'}`}>
                              {isAdvance ? t('advances.advance') : t('advances.repayment')}
                              {row.note && <span className="text-gray-500 font-normal"> — {row.note}</span>}
                            </p>
                            <p className="text-xs text-gray-400">
                              {formatTimestamp(row.created_at, locale)}
                              {row.is_voided && (
                                <span className="mx-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-100 text-red-700 uppercase tracking-wider">
                                  {t('advances.voided')}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span
                            className={`font-semibold tabular-nums ${
                              row.is_voided ? 'text-gray-400 line-through' : isAdvance ? 'text-purple-700' : 'text-green-700'
                            }`}
                          >
                            {isAdvance ? '+' : '-'}{formatDZD(row.amount)}
                          </span>
                          {canVoidRow(row) && (
                            <button
                              onClick={() => openVoidModal(row)}
                              className="text-xs font-medium text-red-600 hover:text-red-800 bg-red-50 px-2 py-1 rounded"
                            >
                              {t('ledger.void')}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {(page > 0 || hasMore) && (
              <div className="px-4 py-2 border-t border-gray-100 flex items-center justify-between text-xs text-gray-600">
                <button
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0 || loading}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-gray-200 disabled:opacity-40 hover:bg-gray-50"
                >
                  <ChevronLeft size={14} className="rtl:rotate-180" /> {t('advances.prev')}
                </button>
                <span>{t('advances.page')} {page + 1}</span>
                <button
                  onClick={() => setPage((p) => p + 1)}
                  disabled={!hasMore || loading}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-gray-200 disabled:opacity-40 hover:bg-gray-50"
                >
                  {t('advances.next')} <ChevronRight size={14} className="rtl:rotate-180" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Record Advance Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="flex justify-between items-center p-4 border-b border-gray-100 bg-gray-50">
              <h3 className="font-bold text-lg text-gray-900 flex items-center gap-2">
                <Wallet size={20} className="text-purple-600" /> {t('advances.record_btn')}
              </h3>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
            </div>
            {formError && (
              <div className="mx-4 mt-3 rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-700">{formError}</div>
            )}
            <form onSubmit={handleSubmitAdvance} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t('advances.amount_dzd')} <span className="text-red-500">*</span>
                </label>
                <input
                  type="number" step="0.01" min={AMOUNT_MIN} max={AMOUNT_MAX} required
                  value={formAmount} onChange={(e) => setFormAmount(e.target.value)}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                  placeholder="0.00" autoFocus
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t('advances.note_optional')}
                </label>
                <textarea
                  rows={3} maxLength={NOTE_MAX}
                  value={formNote} onChange={(e) => setFormNote(e.target.value)}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                  placeholder={t('advances.placeholder_note')}
                />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button" onClick={closeModal} disabled={submitting}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit" disabled={submitting}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-purple-600 rounded-md hover:bg-purple-700 disabled:opacity-50"
                >
                  <CheckCircle2 size={16} /> {submitting ? t('common.recording') : t('common.confirm')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Void Advance Modal */}
      {rowToVoid && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center p-4 border-b border-gray-100 bg-red-50/50">
              <h3 className="font-bold text-lg text-red-700 flex items-center gap-2">
                <AlertTriangle size={20} /> {t('ledger.void_transaction_title')}
              </h3>
              <button onClick={closeVoidModal} className="text-gray-400 hover:text-gray-600 bg-white rounded-full p-1"><X size={20} /></button>
            </div>
            {voidError && (
              <div className="mx-4 mt-4 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700 font-medium">{voidError}</div>
            )}
            <form onSubmit={submitVoid} className="p-6 space-y-4">
              <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 text-sm">
                <span className="text-gray-500 mx-2">{t('advances.amount_to_void')}</span>
                <span className="font-bold text-gray-900">{formatDZD(rowToVoid.amount)}</span>
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">
                  {t('advances.reason_void')} <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3} maxLength={500} required
                  value={voidReason} onChange={(e) => setVoidReason(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500 resize-none"
                  placeholder={t('advances.reason_placeholder')} autoFocus
                />
                <div className="flex justify-between mt-1 text-xs">
                  <span className="text-red-500 font-medium">{t('advances.required')}</span>
                  <span className="text-gray-500">{voidReason.length}/500</span>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button" onClick={closeVoidModal} disabled={voidSubmitting}
                  className="px-4 py-2 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit" disabled={voidSubmitting || !voidReason.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:bg-red-400 transition-colors"
                >
                  {voidSubmitting ? (
                    <><RefreshCw size={16} className="animate-spin" /> {t('advances.voiding')}</>
                  ) : (
                    <><Ban size={16} /> {t('advances.confirm_void')}</>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

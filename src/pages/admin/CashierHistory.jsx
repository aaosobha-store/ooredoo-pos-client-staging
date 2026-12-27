import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useState, useEffect, useCallback } from 'react';
import api from '../../api/axios';
import {
  User, RefreshCw, Calendar, AlertCircle, CheckCircle2,
  AlertTriangle, Building2, TrendingUp, Wallet,
  Clock, Package, UsersRound, ShieldAlert, PlusCircle,
  Pencil, X, CalendarCheck,
} from 'lucide-react';
import { notifyCorrectionsChanged } from '../../hooks/useCorrectionAlerts';

import { useLanguage } from '../../context/LanguageContext';
const formatDZD = (n) =>
  new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 2 })
    .format(Number(n) || 0);

const formatDateShort = (s) =>
  s ? new Date(`${String(s).slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', {
    weekday: 'short', year: 'numeric', month: 'short', day: '2-digit',
  }) : '—';

const formatDateTime = (s) =>
  s ? new Date(s).toLocaleString('en-GB', {
    year: 'numeric', month: 'short', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  }) : '—';

const pad = (n) => String(n).padStart(2, '0');
const currentMonthStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const WEEKDAYS = [
  { value: '5', label: 'Fri' },
  { value: '6', label: 'Sat' },
  { value: '0', label: 'Sun' },
  { value: '1', label: 'Mon' },
  { value: '2', label: 'Tue' },
  { value: '3', label: 'Wed' },
  { value: '4', label: 'Thu' },
];

const parseDaysOffList = (raw) =>
  String(raw || '')
    .split(',')
    .map((x) => x.trim())
    .filter((x) => /^[0-6]$/.test(x));

const formatDaysOffLabels = (raw) => {
  const list = parseDaysOffList(raw);
  if (list.length === 0) return 'None';
  return WEEKDAYS.filter((w) => list.includes(w.value)).map((w) => w.label).join(', ');
};

const TODAY_STATUS_META = {
  working_on_time: {
    label: 'Working Now · On Time (+35 DA)',
    cls: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    dot: 'bg-emerald-500 animate-pulse',
  },
  working_late: {
    label: 'Working Now · Late (<2h · 0 DA)',
    cls: 'bg-amber-100 text-amber-800 border-amber-300',
    dot: 'bg-amber-500 animate-pulse',
  },
  working_absent_late: {
    label: 'Working Now · >2h Late (Auto-Absent)',
    cls: 'bg-red-100 text-red-800 border-red-300',
    dot: 'bg-red-600 animate-pulse',
  },
  clocked_out_on_time: {
    label: 'Shift Done · Was On Time (+35 DA)',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
  },
  clocked_out_late: {
    label: 'Shift Done · Was Late (<2h)',
    cls: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500',
  },
  clocked_out_absent_late: {
    label: 'Shift Done · >2h Late (Auto-Absent)',
    cls: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-600',
  },
  day_off: {
    label: 'Scheduled Day Off (0 DA · No Penalty)',
    cls: 'bg-slate-100 text-slate-700 border-slate-300',
    dot: 'bg-slate-400',
  },
  auto_absent: {
    label: 'Auto-Absent (>2h No Clock-In)',
    cls: 'bg-red-100 text-red-800 border-red-300',
    dot: 'bg-red-600',
  },
  awaiting_clock_in: {
    label: 'Awaiting Clock-In',
    cls: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-500',
  },
};

const CALENDAR_STATUS_BADGE = {
  on_time: {
    label: 'Worked On Time (+35 DA)',
    cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  late_under_2h: {
    label: 'Worked Late (<2h · 0 DA)',
    cls: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  auto_absent_late: {
    label: 'Clocked In >2h Late (Auto-Absent)',
    cls: 'bg-red-100 text-red-800 border-red-200',
  },
  auto_absent_noshow: {
    label: 'No Clock-In >2h (Auto-Absent)',
    cls: 'bg-red-100 text-red-800 border-red-200',
  },
  manual_absent: {
    label: 'Manual Absence Recorded',
    cls: 'bg-red-100 text-red-800 border-red-200',
  },
  day_off_rest: {
    label: 'Day Off (No Work · 0 DA)',
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  bonus_day_off: {
    label: 'Bonus Day Off (Excused · 0 DA)',
    cls: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  },
  scheduled_day_off: {
    label: 'Upcoming Day Off',
    cls: 'bg-slate-50 text-slate-500 border-slate-200',
  },
  awaiting_clock_in: {
    label: 'Awaiting Clock-In Today',
    cls: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  upcoming: {
    label: 'Upcoming Workday',
    cls: 'bg-gray-50 text-gray-400 border-gray-200',
  },
};

export default function CashierHistory() {
  const { t } = useLanguage();
  const [month, setMonth] = useState(currentMonthStr());
  const [selectedId, setSelectedId] = useState('');
  const [activeTab, setActiveTab] = useState('presence'); // 'presence' | 'salary' | 'work' | 'requests' | 'customers'

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Quick Modals for Admin
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({
    work_start_time: '08:00',
    days_off: [],
    effective_from: `${currentMonthStr()}-01`,
  });
  const [savingSchedule, setSavingSchedule] = useState(false);

  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [adjustForm, setAdjustForm] = useState({
    kind: 'bonus',
    amount: '',
    days: '1',
    absence_date: todayStr(),
    note: '',
  });
  const [savingAdjust, setSavingAdjust] = useState(false);

  const [showBaseModal, setShowBaseModal] = useState(false);
  const [baseForm, setBaseForm] = useState({ base_salary: '', effective_from: todayStr() });
  const [savingBase, setSavingBase] = useState(false);

  const [invalidCustomerModal, setInvalidCustomerModal] = useState(null);
  const [invalidNote, setInvalidNote] = useState('');
  const [submittingInvalid, setSubmittingInvalid] = useState(false);

  const [adminReqNote, setAdminReqNote] = useState({});
  const [resolvingReqId, setResolvingReqId] = useState(null);

  const flash = (msg) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(''), 4500);
  };

  const fetch360 = useCallback(async (overrideCashierId = null) => {
    setLoading(true);
    setError('');
    try {
      const cid = overrideCashierId !== null ? overrideCashierId : selectedId;
      const params = { month };
      if (cid) params.cashier_id = cid;
      const r = await api.get('/advances/cashier-360', { params });
      const payload = r.data?.data || null;
      setData(payload);
      if (payload?.selected_cashier_id && !cid) {
        setSelectedId(String(payload.selected_cashier_id));
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load Cashier 360° tracker.');
    } finally {
      setLoading(false);
    }
  }, [month, selectedId]);

  useEffect(() => scheduleLoad(fetch360), [fetch360]);

  const overviewList = data?.cashiers_overview || [];
  const detail = data?.detail || null;
  const cashier = detail?.cashier || null;
  const payroll = cashier?.payroll || null;
  const calendar = detail?.attendance_calendar || [];
  const sessions = detail?.sessions || [];
  const voids = detail?.voided_transactions || [];
  const productRequests = detail?.product_requests || [];
  const customersCreated = detail?.customers_created || [];
  const advances = detail?.advances || [];
  const adjustments = detail?.adjustments || [];

  const openScheduleEditor = () => {
    if (!cashier) return;
    setScheduleForm({
      work_start_time: cashier.work_start_time || '08:00',
      days_off: parseDaysOffList(cashier.days_off),
      effective_from: cashier.schedule_effective_from || `${month}-01`,
    });
    setShowScheduleModal(true);
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    if (!cashier) return;
    setSavingSchedule(true);
    setError('');
    try {
      await api.put('/advances/salary/schedule', {
        cashier_id: cashier.cashier_id,
        work_start_time: scheduleForm.work_start_time,
        days_off: scheduleForm.days_off.join(','),
        effective_from: scheduleForm.effective_from || `${month}-01`,
      });
      setShowScheduleModal(false);
      flash('Work schedule & days off updated.');
      await fetch360(cashier.cashier_id);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update schedule.');
    } finally {
      setSavingSchedule(false);
    }
  };

  const openAdjustEditor = (defaultKind = 'bonus', defaultDate = null) => {
    setAdjustForm({
      kind: defaultKind,
      amount: defaultKind === 'day_off' ? '0' : '',
      days: '1',
      absence_date: defaultDate || todayStr(),
      note: defaultKind === 'day_off' ? 'Bonus / Excused Day Off' : '',
    });
    setShowAdjustModal(true);
  };

  const handleSaveAdjustment = async (e) => {
    e.preventDefault();
    if (!cashier) return;
    setSavingAdjust(true);
    setError('');
    try {
      await api.post('/advances/salary/adjustments', {
        cashier_id: cashier.cashier_id,
        month,
        kind: adjustForm.kind,
        amount: adjustForm.kind === 'day_off' ? 0 : (adjustForm.amount ? Number(adjustForm.amount) : undefined),
        days: (adjustForm.kind === 'absence' || adjustForm.kind === 'day_off') ? Number(adjustForm.days || 1) : undefined,
        absence_date: (adjustForm.kind === 'absence' || adjustForm.kind === 'day_off') ? adjustForm.absence_date : undefined,
        note: adjustForm.note.trim() || undefined,
      });
      setShowAdjustModal(false);
      flash('Salary adjustment recorded.');
      await fetch360(cashier.cashier_id);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to record adjustment.');
    } finally {
      setSavingAdjust(false);
    }
  };

  const openBaseEditor = () => {
    if (!cashier) return;
    setBaseForm({
      base_salary: String(payroll?.base_salary || 0),
      effective_from: `${month}-01`,
    });
    setShowBaseModal(true);
  };

  const handleSaveBase = async (e) => {
    e.preventDefault();
    if (!cashier) return;
    setSavingBase(true);
    setError('');
    try {
      await api.put('/advances/salary/base', {
        cashier_id: cashier.cashier_id,
        base_salary: Number(baseForm.base_salary || 0),
        effective_from: baseForm.effective_from || `${month}-01`,
      });
      setShowBaseModal(false);
      flash('Base salary updated.');
      await fetch360(cashier.cashier_id);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update base salary.');
    } finally {
      setSavingBase(false);
    }
  };

  const handleResolveProductRequest = async (id, status) => {
    setResolvingReqId(id);
    try {
      await api.put(`/advances/product-requests/${id}/resolve`, {
        status,
        admin_note: adminReqNote[id] ? String(adminReqNote[id]).trim() : undefined,
      });
      notifyCorrectionsChanged();
      flash(`Product request marked as ${status}.`);
      await fetch360(cashier?.cashier_id);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update product request.');
    } finally {
      setResolvingReqId(null);
    }
  };

  const handleValidateCustomer = async (customerId, status, note = undefined) => {
    try {
      await api.put(`/customer-validation/${customerId}`, {
        status,
        note: note ? String(note).trim() : undefined,
      });
      notifyCorrectionsChanged();
      flash(`Customer #${customerId} marked ${status}.`);
      await fetch360(cashier?.cashier_id);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update customer validation.');
    }
  };

  const submitInvalidCustomerModal = async (e) => {
    e.preventDefault();
    if (!invalidCustomerModal || !invalidNote.trim()) return;
    setSubmittingInvalid(true);
    try {
      await handleValidateCustomer(invalidCustomerModal.id, 'invalid', invalidNote.trim());
      setInvalidCustomerModal(null);
      setInvalidNote('');
    } finally {
      setSubmittingInvalid(false);
    }
  };

  // Calendar counts
  const calStats = calendar.reduce(
    (acc, d) => {
      if (d.status === 'on_time') acc.onTime += 1;
      else if (d.status === 'late_under_2h') acc.lateUnder2h += 1;
      else if (d.status === 'auto_absent_late' || d.status === 'auto_absent_noshow') acc.autoAbsent += 1;
      else if (d.status === 'manual_absent') acc.manualAbsent += 1;
      else if (d.status === 'day_off_rest' || d.status === 'bonus_day_off') acc.daysOffRest += 1;
      return acc;
    },
    { onTime: 0, lateUnder2h: 0, autoAbsent: 0, manualAbsent: 0, daysOffRest: 0 }
  );

  return (
    <div className="space-y-6 pb-12 w-full max-w-full overflow-x-hidden">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2">
            <User className="text-red-600" /> Cashier 360° Command Center
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Track presence &amp; clock-in punctuality, automatic &gt;2h absences, days off, live salary, sessions, product requests, and CRM clients.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-gray-500 mb-1">
              {t('ch360.tracking_month')}
            </label>
            <input
              type="month"
              value={month}
              max={currentMonthStr()}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              className="rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm font-bold text-gray-900 shadow-sm focus:border-red-600 outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => fetch360()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50 shadow-sm"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin text-red-600' : ''} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700 flex items-center gap-2">
          <AlertCircle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-700 flex items-center gap-2">
          <CheckCircle2 size={18} className="shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* ─── 1. ALL CASHIERS LIVE STATUS CARDS ─────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {overviewList.map((c) => {
          const isSelected = String(c.cashier_id) === String(selectedId || data?.selected_cashier_id);
          const meta = TODAY_STATUS_META[c.today?.status] || TODAY_STATUS_META.awaiting_clock_in;
          return (
            <button
              key={c.cashier_id}
              type="button"
              onClick={() => {
                setSelectedId(String(c.cashier_id));
                fetch360(c.cashier_id);
              }}
              className={`text-start rounded-2xl p-4 border transition-all shadow-sm ${
                isSelected
                  ? 'bg-white border-red-600 ring-2 ring-red-600/20'
                  : 'bg-white border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-11 h-11 rounded-full flex items-center justify-center font-black text-base shrink-0 ${
                    isSelected ? 'bg-red-600 text-white' : 'bg-gray-100 text-gray-700'
                  }`}>
                    {c.cashier_name?.charAt(0)?.toUpperCase() || 'C'}
                  </div>
                  <div className="min-w-0">
                    <div className="font-black text-gray-900 truncate">{c.cashier_name}</div>
                    <div className="text-xs text-gray-500 flex items-center gap-1.5 truncate">
                      <Building2 size={12} /> {c.store_name || 'Main Store'} · In {c.work_start_time || '08:00'}
                    </div>
                  </div>
                </div>

                {c.month_work?.pending_product_requests > 0 && (
                  <span className="shrink-0 rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-black text-purple-800 border border-purple-200">
                    {c.month_work.pending_product_requests} Req
                  </span>
                )}
              </div>

              {/* Today Live Presence Pill */}
              <div className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-bold mb-3 ${meta.cls}`}>
                <span className="flex items-center gap-2 truncate">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.dot}`} />
                  <span className="truncate">{meta.label}</span>
                </span>
                {c.today?.first_clock_in_time && (
                  <span className="font-mono font-black shrink-0">
                    In {c.today.first_clock_in_time}
                  </span>
                )}
              </div>

              {/* Mini KPI Grid */}
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-100 text-xs">
                <div>
                  <div className="text-[10px] font-bold uppercase text-gray-400">{t('ch360.ontime_off')}</div>
                  <div className="font-black text-emerald-700">
                    {c.payroll?.on_time_work_days || 0}d
                    <span className="text-gray-400 font-semibold"> / {c.payroll?.off_days_counted || 0}d off</span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-gray-400">{t('ch360.absences')}</div>
                  <div className={`font-black ${(c.payroll?.absence_days || 0) > 0 ? 'text-red-600' : 'text-gray-700'}`}>
                    {c.payroll?.absence_days || 0}d
                    {c.payroll?.auto_absence_days > 0 ? ` (${c.payroll.auto_absence_days} auto)` : ''}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-bold uppercase text-gray-400">{t('ch360.net_salary')}</div>
                  <div className="font-black text-gray-900">{formatDZD(c.payroll?.total_salary)}</div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* ─── 2. SELECTED CASHIER 360° WORKSPACE ────────────────────────────── */}
      {loading && !cashier ? (
        <div className="py-20 text-center">
          <RefreshCw className="animate-spin text-red-600 mx-auto mb-2" size={32} />
          <p className="text-sm text-gray-500 font-medium">{t('ch360.loading')}</p>
        </div>
      ) : !cashier ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-12 text-center text-gray-500">
          {t('ch360.no_active_cashier')}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Cashier Identity & Quick Actions Bar */}
          <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl font-black text-gray-900">{cashier.cashier_name}</h2>
                <span className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-bold text-gray-700">
                  <Clock size={12} className="inline mr-1 text-blue-600" />
                  Clock-In: {cashier.work_start_time || '08:00'} (±{payroll?.punctuality_grace_minutes || 15}m = +{payroll?.punctuality_daily_rate || 35} DA · &gt;2h late/no-show = Auto-Absence −{formatDZD(payroll?.absence_day_penalty_rate || 0)})
                </span>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                  Days Off: {formatDaysOffLabels(cashier.days_off)} (0 DA · No Penalty)
                </span>
              </div>
              <p className="text-xs text-gray-500 font-medium">
                Store: <b>{cashier.store_name || 'Main Store'}</b> · Today Sales: <b>{formatDZD(cashier.today?.today_sales || 0)}</b> · Month Sales: <b>{formatDZD(cashier.month_work?.total_revenue || 0)}</b>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openScheduleEditor}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 px-3.5 py-2 text-xs font-black transition-colors"
              >
                <Clock size={14} /> Schedule &amp; Days Off
              </button>
              <button
                type="button"
                onClick={openBaseEditor}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 px-3.5 py-2 text-xs font-black transition-colors"
              >
                <Pencil size={14} /> Base Salary ({formatDZD(payroll?.base_salary)})
              </button>
              <button
                type="button"
                onClick={() => openAdjustEditor('bonus')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-black shadow-sm transition-colors"
              >
                <PlusCircle size={14} /> Bonus / Penalty / Absence
              </button>
            </div>
          </div>

          {/* 5 Navigation Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
            {[
              {
                id: 'presence',
                label: '1. Presence & Attendance',
                icon: CalendarCheck,
                badge: calStats.autoAbsent > 0 ? `${calStats.autoAbsent} Auto-Absent` : `${calStats.onTime}d On-Time`,
                badgeCls: calStats.autoAbsent > 0 ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700',
              },
              {
                id: 'salary',
                label: '2. Live Salary & Advances',
                icon: Wallet,
                badge: formatDZD(payroll?.remaining_salary),
                badgeCls: 'bg-blue-100 text-blue-800',
              },
              {
                id: 'work',
                label: '3. Work, Sessions & Voids',
                icon: TrendingUp,
                badge: `${sessions.length} shifts`,
                badgeCls: 'bg-gray-100 text-gray-700',
              },
              {
                id: 'requests',
                label: '4. Product Requests',
                icon: Package,
                badge: productRequests.filter((r) => r.status === 'pending').length || productRequests.length,
                badgeCls: productRequests.some((r) => r.status === 'pending')
                  ? 'bg-purple-600 text-white'
                  : 'bg-gray-100 text-gray-600',
              },
              {
                id: 'customers',
                label: '5. Created Customers',
                icon: UsersRound,
                badge: customersCreated.length,
                badgeCls: 'bg-teal-100 text-teal-800',
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all ${
                    active
                      ? 'bg-gray-900 text-white shadow-sm'
                      : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
                  }`}
                >
                  <Icon size={16} />
                  <span>{tab.label}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    active ? 'bg-white/20 text-white' : tab.badgeCls
                  }`}>
                    {tab.badge}
                  </span>
                </button>
              );
            })}
          </div>

          {/* ─── TAB 1: PRESENCE & ATTENDANCE CALENDAR ─────────────────────── */}
          {activeTab === 'presence' && (
            <div className="space-y-5">
              {/* Attendance Summary KPIs */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="bg-white rounded-2xl border border-emerald-200 p-4">
                  <div className="text-[10px] font-black uppercase text-emerald-700">Worked On Time (±{payroll?.punctuality_grace_minutes || 15}m)</div>
                  <div className="text-2xl font-black text-emerald-700 mt-1">{calStats.onTime} days</div>
                  <div className="text-xs font-bold text-emerald-600 mt-0.5">+{formatDZD(payroll?.punctuality_bonus || 0)} earned</div>
                </div>

                <div className="bg-white rounded-2xl border border-amber-200 p-4">
                  <div className="text-[10px] font-black uppercase text-amber-700">Worked Late (&le; 2h)</div>
                  <div className="text-2xl font-black text-amber-700 mt-1">{calStats.lateUnder2h} days</div>
                  <div className="text-xs font-bold text-gray-500 mt-0.5">0 DA bonus · 0 DA penalty</div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="text-[10px] font-black uppercase text-slate-600">{t('ch360.days_off_rested')}</div>
                  <div className="text-2xl font-black text-slate-700 mt-1">{calStats.daysOffRest} days</div>
                  <div className="text-xs font-bold text-slate-500 mt-0.5">0 DA bonus · No penalty</div>
                </div>

                <div className="bg-white rounded-2xl border border-red-200 p-4">
                  <div className="text-[10px] font-black uppercase text-red-700">Auto-Absent (&gt;2h / No-Show)</div>
                  <div className="text-2xl font-black text-red-600 mt-1">{payroll?.auto_absence_days || 0} days</div>
                  <div className="text-xs font-bold text-red-600 mt-0.5">−{formatDZD(payroll?.auto_absence_penalty || 0)} auto-deducted</div>
                </div>

                <div className="bg-white rounded-2xl border border-red-200 p-4">
                  <div className="text-[10px] font-black uppercase text-red-700">{t('ch360.total_absence_penalty')}</div>
                  <div className="text-2xl font-black text-red-600 mt-1">{payroll?.absence_days || 0} days</div>
                  <div className="text-xs font-bold text-red-600 mt-0.5">−{formatDZD(payroll?.absence_penalty || 0)} total deducted</div>
                </div>
              </div>

              {/* Daily Attendance Table */}
              <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-black text-gray-900 flex items-center gap-2">
                    <Calendar size={18} className="text-red-600" /> Daily Presence &amp; Punctuality Log ({month})
                  </h3>
                  <span className="text-xs font-semibold text-gray-500">
                    Rule: Clock-in within ±{payroll?.punctuality_grace_minutes || 15}m = +{payroll?.punctuality_daily_rate || 35} DA · No clock-in within 2h on workday = Auto-Absence (−{formatDZD(payroll?.absence_day_penalty_rate || 0)})
                  </span>
                </div>

                <div className="w-full overflow-x-auto">
                  <table className="w-full table-auto divide-y divide-gray-100 text-xs sm:text-sm sticky-table min-w-[760px]">
                    <thead className="bg-gray-50/70">
                      <tr>
                        <th className="px-3 py-3 text-start text-[10px] font-black uppercase text-gray-500">{t('inv.date')}</th>
                        <th className="px-3 py-3 text-start text-[10px] font-black uppercase text-gray-500">{t('ch360.schedule')}</th>
                        <th className="px-3 py-3 text-center text-[10px] font-black uppercase text-gray-500">{t('ch360.clock_in')}</th>
                        <th className="px-3 py-3 text-center text-[10px] font-black uppercase text-gray-500">{t('ch360.clock_out')}</th>
                        <th className="px-3 py-3 text-start text-[10px] font-black uppercase text-gray-500">{t('common.status')}</th>
                        <th className="px-3 py-3 text-right text-[10px] font-black uppercase text-emerald-700">{t('ch360.bonus_35')}</th>
                        <th className="px-3 py-3 text-right text-[10px] font-black uppercase text-red-700">{t('ch360.absence_penalty')}</th>
                        <th className="px-3 py-3 text-right text-[10px] font-black uppercase text-gray-500">{t('ch360.day_sales')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 bg-white">
                      {calendar.map((d) => {
                        const badge = CALENDAR_STATUS_BADGE[d.status] || CALENDAR_STATUS_BADGE.upcoming;
                        return (
                          <tr key={d.date} className="hover:bg-gray-50/80 transition-colors">
                            <td className="px-3 py-2.5 font-bold text-gray-900 whitespace-nowrap">
                              {formatDateShort(d.date)}
                            </td>
                            <td className="px-3 py-2.5">
                              {d.has_bonus_day_off ? (
                                <span className="inline-flex rounded-md bg-indigo-100 px-2 py-0.5 text-[10px] font-black uppercase text-indigo-800">
                                  {t('ch360.bonus_day_off')}
                                </span>
                              ) : d.is_day_off ? (
                                <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-black uppercase text-slate-700">
                                  {t('ch360.scheduled_day_off')}
                                </span>
                              ) : (
                                <span className="text-xs font-semibold text-gray-600">
                                  Workday ({cashier.work_start_time || '08:00'})
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono font-bold">
                              {d.first_clock_in ? (
                                <span>
                                  {d.first_clock_in}
                                  {d.diff_minutes !== null && (
                                    <span className={`ml-1 text-[10px] ${
                                      Math.abs(d.diff_minutes) <= (payroll?.punctuality_grace_minutes || 15)
                                        ? 'text-emerald-600'
                                        : d.diff_minutes > 120
                                        ? 'text-red-600'
                                        : 'text-amber-600'
                                    }`}>
                                      ({d.diff_minutes > 0 ? `+${d.diff_minutes}m` : `${d.diff_minutes}m`})
                                    </span>
                                  )}
                                </span>
                              ) : (
                                <span className="text-gray-400">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono text-gray-600">
                              {d.last_clock_out || '—'}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={`inline-flex rounded-lg border px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}>
                                  {badge.label}
                                </span>
                                {!d.first_clock_in && !d.is_day_off && !d.has_bonus_day_off && (
                                  <button
                                    type="button"
                                    onClick={() => openAdjustEditor('day_off', d.date)}
                                    className="px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10px] font-bold"
                                  >
                                    + Grant Day Off
                                  </button>
                                )}
                              </div>
                              {d.bonus_day_off_note && (
                                <div className="text-[11px] text-indigo-700 mt-0.5">Note: {d.bonus_day_off_note}</div>
                              )}
                              {d.manual_absence_note && (
                                <div className="text-[11px] text-red-600 mt-0.5">Note: {d.manual_absence_note}</div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold">
                              {d.punctuality_bonus_da > 0 ? (
                                <span className="text-emerald-600">+{formatDZD(d.punctuality_bonus_da)}</span>
                              ) : (
                                <span className="text-gray-400">0 DA</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold">
                              {d.absence_penalty_da > 0 ? (
                                <span className="text-red-600">−{formatDZD(d.absence_penalty_da)}</span>
                              ) : (
                                <span className="text-gray-400">0 DA</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold text-gray-900">
                              {d.day_revenue > 0 ? formatDZD(d.day_revenue) : <span className="text-gray-400">—</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ─── TAB 2: SALARY, COMMISSIONS & ADVANCES ─────────────────────── */}
          {activeTab === 'salary' && payroll && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 bg-gray-900 text-white flex items-center justify-between">
                  <h3 className="font-black text-base flex items-center gap-2">
                    <Wallet size={18} className="text-emerald-400" /> Complete Salary Calculation ({month})
                  </h3>
                  <span className="text-sm font-black text-emerald-400">
                    Net: {formatDZD(payroll.total_salary)}
                  </span>
                </div>
                <div className="p-6 space-y-2.5 text-sm">
                  <div className="flex justify-between py-1.5 border-b border-gray-100">
                    <span className="text-gray-600 font-semibold">{t('ch360.base_salary')}</span>
                    <span className="font-black text-gray-900">{formatDZD(payroll.base_salary)}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-gray-100">
                    <span className="text-gray-600">SIM Cards Sold ({payroll.sim_units} × {formatDZD(payroll.sim_commission_rate)})</span>
                    <span className="font-bold text-emerald-700">+{formatDZD(payroll.sim_commission)}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-gray-100">
                    <span className="text-gray-600">My Ooredoo App Installs ({payroll.app_installs} × {formatDZD(payroll.app_commission_rate)})</span>
                    <span className="font-bold text-emerald-700">+{formatDZD(payroll.app_commission)}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-gray-100">
                    <span className="text-gray-600">
                      New CRM Clients ({payroll.new_clients_count} valid
                      {payroll.new_clients_invalid_count > 0 ? `, −${payroll.new_clients_invalid_count} invalid` : ''} × {formatDZD(payroll.new_client_commission_rate)})
                    </span>
                    <span className="font-bold text-emerald-700">+{formatDZD(payroll.new_client_commission)}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-gray-100">
                    <span className="text-gray-600">
                      Daily Storm &gt; {formatDZD(payroll.daily_storm_threshold)} ({payroll.daily_storm_days}d × {formatDZD(payroll.daily_storm_bonus_rate)})
                    </span>
                    <span className="font-bold text-emerald-700">+{formatDZD(payroll.daily_storm_bonus)}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-gray-100">
                    <span className="text-gray-600">
                      Clock-In Punctuality ({payroll.on_time_work_days}d worked on time × {formatDZD(payroll.punctuality_daily_rate)} · {payroll.off_days_counted}d off = 0 DA)
                    </span>
                    <span className="font-bold text-emerald-700">+{formatDZD(payroll.punctuality_bonus)}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-gray-100">
                    <span className="text-gray-600">Accessories Commission ({payroll.accessory_units} units)</span>
                    <span className="font-bold text-emerald-700">+{formatDZD(payroll.accessory_commission)}</span>
                  </div>
                  {payroll.storm_bonus > 0 && (
                    <div className="flex justify-between py-1.5 border-b border-gray-100">
                      <span className="text-gray-600">{t('ch360.top_storm_bonus')}</span>
                      <span className="font-bold text-emerald-700">+{formatDZD(payroll.storm_bonus)}</span>
                    </div>
                  )}
                  {payroll.manual_bonus > 0 && (
                    <div className="flex justify-between py-1.5 border-b border-gray-100">
                      <span className="text-gray-600">{t('ch360.manual_bonuses')}</span>
                      <span className="font-bold text-emerald-700">+{formatDZD(payroll.manual_bonus)}</span>
                    </div>
                  )}
                  <div className="flex justify-between py-1.5 border-b border-gray-100 text-red-600">
                    <span>
                      Absence Deductions ({payroll.absence_days}d total: {payroll.auto_absence_days || 0}d auto &gt;2h + {payroll.manual_absence_days || 0}d manual)
                    </span>
                    <span className="font-bold">−{formatDZD(payroll.absence_penalty)}</span>
                  </div>
                  {payroll.manual_penalty > 0 && (
                    <div className="flex justify-between py-1.5 border-b border-gray-100 text-red-600">
                      <span>{t('ch360.manual_penalties')}</span>
                      <span className="font-bold">−{formatDZD(payroll.manual_penalty)}</span>
                    </div>
                  )}

                  <div className="rounded-2xl bg-gray-50 border border-gray-200 p-4 mt-4 space-y-2">
                    <div className="flex justify-between font-black text-base text-gray-900">
                      <span>{t('ch360.net_salary_earned')}</span>
                      <span>{formatDZD(payroll.total_salary)}</span>
                    </div>
                    <div className="flex justify-between text-xs font-bold text-orange-700">
                      <span>Outstanding Advances ({month})</span>
                      <span>{formatDZD(payroll.outstanding_advance)}</span>
                    </div>
                    <div className="flex justify-between text-xs font-bold text-emerald-700">
                      <span>Salary Already Paid ({month})</span>
                      <span>{formatDZD(payroll.amount_paid)}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-gray-200 font-black text-base text-red-600">
                      <span>{t('ch360.remaining_to_pay')}</span>
                      <span>{formatDZD(payroll.remaining_salary)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 space-y-6">
                {/* Advances List */}
                <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
                  <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-100 font-black text-sm text-gray-900">
                    Cashier Advances ({advances.length})
                  </div>
                  <div className="p-4 space-y-2 max-h-64 overflow-y-auto">
                    {advances.length === 0 ? (
                      <div className="text-xs text-gray-400 text-center py-4">{t('ch360.no_advances')}</div>
                    ) : (
                      advances.map((a) => (
                        <div key={a.id} className="flex items-center justify-between rounded-xl border border-gray-100 p-3 text-xs">
                          <div>
                            <div className={`font-bold ${a.is_voided ? 'line-through text-gray-400' : 'text-gray-900'}`}>
                              {a.direction === 'repayment' ? 'Repayment' : 'Advance'} {a.note ? `— ${a.note}` : ''}
                            </div>
                            <div className="text-[10px] text-gray-400">{formatDateTime(a.created_at)}</div>
                          </div>
                          <span className={`font-black ${a.is_voided ? 'line-through text-gray-400' : a.direction === 'repayment' ? 'text-emerald-600' : 'text-orange-600'}`}>
                            {formatDZD(a.amount)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Recorded Adjustments */}
                <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
                  <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-100 font-black text-sm text-gray-900">
                    Manual Bonuses, Penalties &amp; Absences ({adjustments.length})
                  </div>
                  <div className="p-4 space-y-2 max-h-64 overflow-y-auto">
                    {adjustments.length === 0 ? (
                      <div className="text-xs text-gray-400 text-center py-4">{t('ch360.no_modifiers')}</div>
                    ) : (
                      adjustments.map((adj) => (
                        <div key={adj.id} className="flex items-center justify-between rounded-xl border border-gray-100 p-3 text-xs">
                          <div>
                            <div className={`font-bold uppercase ${adj.is_voided ? 'line-through text-gray-400' : 'text-gray-900'}`}>
                              {adj.kind} {adj.absence_date ? `(${adj.absence_date})` : ''} {adj.note ? `— ${adj.note}` : ''}
                            </div>
                            <div className="text-[10px] text-gray-400">{formatDateTime(adj.created_at)}</div>
                          </div>
                          <span className={`font-black ${adj.is_voided ? 'line-through text-gray-400' : adj.kind === 'bonus' ? 'text-emerald-600' : adj.kind === 'day_off' ? 'text-indigo-700' : 'text-red-600'}`}>
                            {adj.kind === 'bonus' ? `+${formatDZD(adj.amount)}` : adj.kind === 'day_off' ? '0 DA (Excused)' : `−${formatDZD(adj.amount)}`}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ─── TAB 3: WORK, SESSIONS & VOIDS ─────────────────────────────── */}
          {activeTab === 'work' && (
            <div className="space-y-6">
              <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 font-black text-gray-900">
                  POS Shifts &amp; Work Output ({sessions.length})
                </div>
                <div className="w-full overflow-x-auto">
                  <table className="w-full table-auto divide-y divide-gray-100 text-xs sm:text-sm sticky-table min-w-[760px]">
                    <thead className="bg-gray-50/70">
                      <tr>
                        <th className="px-3 py-3 text-start text-[10px] font-black uppercase text-gray-500">{t('inv.date')}</th>
                        <th className="px-3 py-3 text-center text-[10px] font-black uppercase text-gray-500">{t('ch360.clock_in_out')}</th>
                        <th className="px-3 py-3 text-center text-[10px] font-black uppercase text-gray-500">{t('common.status')}</th>
                        <th className="px-3 py-3 text-right text-[10px] font-black uppercase text-gray-500">{t('ch360.sims_app')}</th>
                        <th className="px-3 py-3 text-right text-[10px] font-black uppercase text-gray-500">Storm</th>
                        <th className="px-3 py-3 text-right text-[10px] font-black uppercase text-gray-500">{t('layout.products')}</th>
                        <th className="px-3 py-3 text-right text-[10px] font-black uppercase text-gray-500">{t('ch360.total_sales')}</th>
                        <th className="px-3 py-3 text-right text-[10px] font-black uppercase text-emerald-700">{t('ch360.daily_commission')}</th>
                        <th className="px-3 py-3 text-right text-[10px] font-black uppercase text-gray-500">{t('reports.debts')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 bg-white">
                      {sessions.length === 0 ? (
                        <tr>
                          <td colSpan="9" className="px-4 py-10 text-center text-gray-400">
                            No sessions recorded in {month}.
                          </td>
                        </tr>
                      ) : (
                        sessions.map((s) => {
                          const commParts = [];
                          if (Number(s.sim_commission) > 0) commParts.push(`SIM ${formatDZD(s.sim_commission)}`);
                          if (Number(s.app_commission) > 0) commParts.push(`App ${formatDZD(s.app_commission)}`);
                          if (Number(s.accessory_commission) > 0) commParts.push(`Prod ${formatDZD(s.accessory_commission)}`);
                          if (Number(s.new_client_commission) > 0) commParts.push(`Clients ${formatDZD(s.new_client_commission)}`);
                          if (Number(s.daily_storm_bonus) > 0) commParts.push(`Storm >25k ${formatDZD(s.daily_storm_bonus)}`);
                          if (Number(s.punctuality_bonus) > 0) commParts.push(`On-Time ${formatDZD(s.punctuality_bonus)}`);
                          return (
                            <tr key={s.session_id} className="hover:bg-gray-50">
                              <td className="px-3 py-2.5 font-bold text-gray-900">
                                <div>{formatDateShort(s.session_date)}</div>
                                {s.shift_mode && s.shift_mode !== 'regular' && (
                                  <span className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                    s.shift_mode === 'cover' ? 'bg-amber-100 text-amber-800' : 'bg-indigo-100 text-indigo-800'
                                  }`}>
                                    {s.shift_mode === 'cover' ? 'Cover' : 'Swap'}{s.covered_cashier_name ? `: ${s.covered_cashier_name}` : ''}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-center font-mono text-xs font-bold text-gray-700">
                                {s.clock_in_time || '—'} → {s.status === 'open' ? 'Open' : (s.clock_out_time || '—')}
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                  s.status === 'open' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
                                }`}>
                                  {s.status}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-right font-bold text-gray-800">
                                {s.sim_units} ({s.app_installs} app)
                              </td>
                              <td className="px-3 py-2.5 text-right font-semibold text-gray-800">{formatDZD(s.storm_revenue)}</td>
                              <td className="px-3 py-2.5 text-right font-semibold text-gray-800">
                                {s.accessory_units} ({formatDZD(s.accessory_revenue)})
                              </td>
                              <td className="px-3 py-2.5 text-right font-black text-gray-900">{formatDZD(s.total_revenue)}</td>
                              <td className="px-3 py-2.5 text-right">
                                <div className="font-black text-emerald-700">+{formatDZD(s.daily_commission || 0)}</div>
                                {commParts.length > 0 && (
                                  <div className="text-[10px] font-semibold text-gray-400">
                                    {commParts.join(' · ')}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-right font-bold text-red-600">{formatDZD(s.debt_total)}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    {sessions.length > 0 && (
                      <tfoot className="bg-gray-50 border-t-2 border-gray-200 font-black text-xs">
                        <tr>
                          <td colSpan="3" className="px-3 py-3 text-start uppercase text-gray-500">
                            Total ({sessions.length} shifts)
                          </td>
                          <td className="px-3 py-3 text-right text-gray-800">
                            {sessions.reduce((sum, s) => sum + (Number(s.sim_units) || 0), 0)} ({sessions.reduce((sum, s) => sum + (Number(s.app_installs) || 0), 0)} app)
                          </td>
                          <td className="px-3 py-3 text-right text-gray-800">
                            {formatDZD(sessions.reduce((sum, s) => sum + (Number(s.storm_revenue) || 0), 0))}
                          </td>
                          <td className="px-3 py-3 text-right text-gray-800">
                            {sessions.reduce((sum, s) => sum + (Number(s.accessory_units) || 0), 0)} ({formatDZD(sessions.reduce((sum, s) => sum + (Number(s.accessory_revenue) || 0), 0))})
                          </td>
                          <td className="px-3 py-3 text-right text-gray-900">
                            {formatDZD(sessions.reduce((sum, s) => sum + (Number(s.total_revenue) || 0), 0))}
                          </td>
                          <td className="px-3 py-3 text-right text-emerald-700">
                            +{formatDZD(sessions.reduce((sum, s) => sum + (Number(s.daily_commission) || 0), 0))}
                          </td>
                          <td className="px-3 py-3 text-right text-red-600">
                            {formatDZD(sessions.reduce((sum, s) => sum + (Number(s.debt_total) || 0), 0))}
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>

              {/* Voided Transactions */}
              <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 bg-red-50 border-b border-red-100 font-black text-red-900 flex items-center gap-2">
                  <AlertTriangle size={18} className="text-red-600" /> Voided Transactions ({voids.length})
                </div>
                <div className="w-full overflow-x-auto">
                  <table className="w-full table-auto divide-y divide-gray-100 text-xs sm:text-sm sticky-table min-w-[760px]">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-3 py-2.5 text-start text-[10px] font-black uppercase text-gray-500">{t('reports.when')}</th>
                        <th className="px-3 py-2.5 text-start text-[10px] font-black uppercase text-gray-500">{t('inv.type')}</th>
                        <th className="px-3 py-2.5 text-start text-[10px] font-black uppercase text-gray-500">{t('common.details')}</th>
                        <th className="px-3 py-2.5 text-right text-[10px] font-black uppercase text-gray-500">{t('inv.amount')}</th>
                        <th className="px-3 py-2.5 text-start text-[10px] font-black uppercase text-gray-500">{t('ch360.void_reason')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 bg-white">
                      {voids.length === 0 ? (
                        <tr>
                          <td colSpan="5" className="px-4 py-8 text-center text-gray-400">
                            Zero voided transactions for this cashier in {month}.
                          </td>
                        </tr>
                      ) : (
                        voids.map((v) => (
                          <tr key={`${v.type}-${v.id}`}>
                            <td className="px-3 py-2.5 text-xs text-gray-500">{formatDateTime(v.voided_at)}</td>
                            <td className="px-3 py-2.5 uppercase font-black text-xs text-red-700">{v.type}</td>
                            <td className="px-3 py-2.5 font-semibold text-gray-900">{v.detail}</td>
                            <td className="px-3 py-2.5 text-right font-bold text-red-600 line-through">{formatDZD(v.amount)}</td>
                            <td className="px-3 py-2.5 text-gray-600 italic">{v.void_reason || '—'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ─── TAB 4: PRODUCT REQUESTS FROM THIS CASHIER ─────────────────── */}
          {activeTab === 'requests' && (
            <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="px-6 py-4 bg-purple-900 text-white flex items-center justify-between">
                <h3 className="font-black text-base flex items-center gap-2">
                  <Package size={18} className="text-purple-300" /> Product &amp; Stock Requests by {cashier.cashier_name}
                </h3>
                <span className="text-xs font-bold text-purple-200">
                  {productRequests.length} request(s)
                </span>
              </div>

              {productRequests.length === 0 ? (
                <div className="p-12 text-center text-gray-400 text-sm">
                  {t('ch360.no_requests')}
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {productRequests.map((pr) => {
                    const busy = resolvingReqId === pr.id;
                    return (
                      <div key={pr.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-gray-50">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-black text-base text-gray-900">
                              {pr.product_name} <span className="text-purple-700">× {pr.quantity || 1}</span>
                            </span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                              pr.urgency === 'urgent'
                                ? 'bg-red-100 text-red-700'
                                : pr.urgency === 'high'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-gray-100 text-gray-600'
                            }`}>
                              {pr.urgency}
                            </span>
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              pr.status === 'delivered'
                                ? 'bg-emerald-100 text-emerald-700'
                                : pr.status === 'approved'
                                ? 'bg-blue-100 text-blue-700'
                                : pr.status === 'rejected'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}>
                              {pr.status}
                            </span>
                          </div>
                          <div className="text-xs text-gray-500">
                            Requested on {formatDateTime(pr.created_at)}
                            {pr.customer_name || pr.customer_phone
                              ? ` · Client: ${pr.customer_name || ''} ${pr.customer_phone ? `(${pr.customer_phone})` : ''}`
                              : ''}
                          </div>
                          {pr.note && (
                            <div className="text-xs font-semibold text-gray-700 bg-gray-100 rounded-lg px-3 py-1.5 inline-block">
                              Cashier Note: "{pr.note}"
                            </div>
                          )}
                          {pr.admin_note && (
                            <div className="text-xs font-bold text-purple-800">
                              Admin Reply: {pr.admin_note}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            placeholder={t('ch360.note_placeholder')}
                            value={adminReqNote[pr.id] ?? ''}
                            onChange={(e) => setAdminReqNote((p) => ({ ...p, [pr.id]: e.target.value }))}
                            className="rounded-xl border border-gray-300 px-3 py-1.5 text-xs outline-none focus:border-purple-600"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleResolveProductRequest(pr.id, 'approved')}
                            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleResolveProductRequest(pr.id, 'delivered')}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                          >
                            Delivered
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleResolveProductRequest(pr.id, 'rejected')}
                            className="px-3 py-1.5 rounded-xl bg-red-100 hover:bg-red-200 disabled:opacity-50 text-red-700 text-xs font-bold"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ─── TAB 5: CREATED CRM CUSTOMERS ──────────────────────────────── */}
          {activeTab === 'customers' && (
            <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
                <h3 className="font-black text-gray-900 flex items-center gap-2">
                  <UsersRound size={18} className="text-teal-600" /> Customers Registered by {cashier.cashier_name} ({month})
                </h3>
                <span className="text-xs font-bold text-gray-500">
                  Valid: {payroll?.new_clients_count || 0} · Invalid Deducted: {payroll?.new_clients_invalid_count || 0}
                </span>
              </div>

              <div className="w-full overflow-x-auto">
                <table className="w-full table-auto divide-y divide-gray-100 text-xs sm:text-sm sticky-table min-w-[760px]">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-3 text-start text-[10px] font-black uppercase text-gray-500">{t('debt.customer')}</th>
                      <th className="px-3 py-3 text-start text-[10px] font-black uppercase text-gray-500">{t('inv.phone')}</th>
                      <th className="px-3 py-3 text-start text-[10px] font-black uppercase text-gray-500">{t('ch360.address_profession')}</th>
                      <th className="px-3 py-3 text-start text-[10px] font-black uppercase text-gray-500">{t('common.status')}</th>
                      <th className="px-3 py-3 text-end text-[10px] font-black uppercase text-gray-500">{t('ch360.validation_action')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {customersCreated.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="px-4 py-10 text-center text-gray-400">
                          No new customers created by this cashier in {month}.
                        </td>
                      </tr>
                    ) : (
                      customersCreated.map((c) => (
                        <tr key={c.id} className="hover:bg-gray-50">
                          <td className="px-3 py-2.5 font-bold text-gray-900">
                            {c.first_name} {c.last_name}
                            <div className="text-[10px] text-gray-400">{formatDateTime(c.created_at)}</div>
                          </td>
                          <td className="px-3 py-2.5 font-mono font-bold text-blue-700">{c.phone_number}</td>
                          <td className="px-3 py-2.5 text-gray-600">
                            {c.address || '—'} {c.profession ? `· ${c.profession}` : ''}
                            {c.review_note && (
                              <div className="text-[11px] text-red-600 font-semibold mt-0.5">
                                Reason: {c.review_note}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            {c.validation_status === 'valid' ? (
                              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-emerald-800">
                                Valid (+{c.commission_amount} DA)
                              </span>
                            ) : c.validation_status === 'invalid' ? (
                              <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-red-800">
                                Not Valid (−{c.commission_amount} DA)
                              </span>
                            ) : (
                              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-800">
                                Unreviewed (+{c.commission_amount} DA)
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-end">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleValidateCustomer(c.id, 'valid')}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                              >
                                Valid
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setInvalidCustomerModal(c);
                                  setInvalidNote(c.review_note || '');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                              >
                                Not Valid
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── MODAL: SCHEDULE & DAYS OFF ────────────────────────────────────── */}
      {showScheduleModal && cashier && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-sm text-start">
          <form onSubmit={handleSaveSchedule} className="bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl w-full max-w-md max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 bg-gray-900 text-white">
              <h3 className="font-black text-base flex items-center gap-2">
                <Clock size={18} className="text-blue-400" /> Schedule &amp; Days Off — {cashier.cashier_name}
              </h3>
              <button type="button" onClick={() => setShowScheduleModal(false)} className="text-gray-400 hover:text-white">
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                  Clock-In Time (±15m = +35 DA · &gt;2h late = Auto-Absent)
                </label>
                <input
                  type="time"
                  required
                  value={scheduleForm.work_start_time}
                  onChange={(e) => setScheduleForm((f) => ({ ...f, work_start_time: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                  Weekly Days Off (No Penalty &amp; No 35 DA When Not Worked)
                </label>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                  {WEEKDAYS.map((d) => {
                    const active = scheduleForm.days_off.includes(d.value);
                    return (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() =>
                          setScheduleForm((f) => ({
                            ...f,
                            days_off: active ? f.days_off.filter((x) => x !== d.value) : [...f.days_off, d.value],
                          }))
                        }
                        className={`py-2 rounded-xl text-xs font-black border ${
                          active ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-gray-50 text-gray-600 border-gray-200'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                  Effective From Date
                </label>
                <input
                  type="date"
                  value={scheduleForm.effective_from}
                  onChange={(e) => setScheduleForm((f) => ({ ...f, effective_from: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm font-bold"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowScheduleModal(false)} className="px-4 py-2 rounded-xl border border-gray-300 text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={savingSchedule} className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-black">
                  {savingSchedule ? 'Saving...' : 'Save Schedule'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ─── MODAL: BONUS / PENALTY / MANUAL ABSENCE ───────────────────────── */}
      {showAdjustModal && cashier && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-sm text-start">
          <form onSubmit={handleSaveAdjustment} className="bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl w-full max-w-md max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 bg-gray-900 text-white">
              <h3 className="font-black text-base">{t('ch360.record_modifier')}</h3>
              <button type="button" onClick={() => setShowAdjustModal(false)} className="text-gray-400 hover:text-white">
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'bonus', label: 'Bonus (+)' },
                  { id: 'penalty', label: 'Penalty (−)' },
                  { id: 'absence', label: 'Absence (−)' },
                  { id: 'day_off', label: 'Bonus Day Off (0 DA)' },
                ].map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => setAdjustForm((f) => ({ ...f, kind: k.id, amount: k.id === 'day_off' ? '0' : f.amount }))}
                    className={`py-2 px-2 rounded-xl text-[11px] font-black uppercase border ${
                      adjustForm.kind === k.id ? 'bg-gray-900 text-white border-gray-900' : 'bg-gray-50 text-gray-600 border-gray-200'
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>

              {(adjustForm.kind === 'absence' || adjustForm.kind === 'day_off') && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                      {adjustForm.kind === 'day_off' ? 'Day Off Date' : 'Absence Date'}
                    </label>
                    <input
                      type="date"
                      value={adjustForm.absence_date}
                      onChange={(e) => setAdjustForm((f) => ({ ...f, absence_date: e.target.value }))}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">{t('common.days')}</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={adjustForm.days}
                      onChange={(e) => setAdjustForm((f) => ({ ...f, days: e.target.value }))}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs font-bold"
                    />
                  </div>
                </div>
              )}

              {adjustForm.kind === 'day_off' ? (
                <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3 text-xs font-semibold text-indigo-800">
                  This grants the cashier an excused day off on the selected date: they will <b>not</b> receive the 35 DA clock-in bonus and will <b>not</b> be penalized as absent (0 DA deduction).
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                    Amount (DZD) {adjustForm.kind === 'absence' ? '(Leave blank for default daily penalty)' : '*'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required={adjustForm.kind !== 'absence'}
                    value={adjustForm.amount}
                    onChange={(e) => setAdjustForm((f) => ({ ...f, amount: e.target.value }))}
                    placeholder="0.00"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm font-black"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">{t('common.note_reason')}</label>
                <input
                  type="text"
                  value={adjustForm.note}
                  onChange={(e) => setAdjustForm((f) => ({ ...f, note: e.target.value }))}
                  placeholder={t('ch360.reason_placeholder')}
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs font-medium"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdjustModal(false)} className="px-4 py-2 rounded-xl border border-gray-300 text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={savingAdjust} className="px-5 py-2 rounded-xl bg-red-600 text-white text-xs font-black">
                  {savingAdjust ? 'Saving...' : 'Save Adjustment'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ─── MODAL: BASE SALARY ────────────────────────────────────────────── */}
      {showBaseModal && cashier && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-sm text-start">
          <form onSubmit={handleSaveBase} className="bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl w-full max-w-sm max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 bg-gray-900 text-white">
              <h3 className="font-black text-base">{t('ch360.update_base_salary')}</h3>
              <button type="button" onClick={() => setShowBaseModal(false)} className="text-gray-400 hover:text-white">
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">{t('ch360.new_base_salary')}</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={baseForm.base_salary}
                  onChange={(e) => setBaseForm((f) => ({ ...f, base_salary: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-base font-black"
                />
              </div>
              <div>
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">{t('ch360.effective_from')}</label>
                <input
                  type="date"
                  value={baseForm.effective_from}
                  onChange={(e) => setBaseForm((f) => ({ ...f, effective_from: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs font-bold"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowBaseModal(false)} className="px-4 py-2 rounded-xl border border-gray-300 text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={savingBase} className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-black">
                  {savingBase ? 'Saving...' : 'Save Base Salary'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ─── MODAL: MARK CUSTOMER NOT VALID WITH NOTE ──────────────────────── */}
      {invalidCustomerModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-sm text-start">
          <form onSubmit={submitInvalidCustomerModal} className="bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl w-full max-w-md max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 bg-red-50 border-b border-red-100">
              <h3 className="font-black text-red-900 flex items-center gap-2">
                <ShieldAlert size={18} className="text-red-600" /> Mark Customer Not Valid
              </h3>
              <button type="button" onClick={() => setInvalidCustomerModal(null)} className="text-red-400 hover:text-red-700">
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="text-xs text-gray-600">
                Marking <b>{invalidCustomerModal.first_name} {invalidCustomerModal.last_name}</b> ({invalidCustomerModal.phone_number}) as Not Valid deducts <b>−{invalidCustomerModal.commission_amount} DA</b> and sends your explanation note to the cashier.
              </div>
              <textarea
                rows={3}
                required
                value={invalidNote}
                onChange={(e) => setInvalidNote(e.target.value)}
                placeholder={t('ch360.invalid_cust_placeholder')}
                className="w-full rounded-xl border border-gray-300 p-3 text-xs font-medium outline-none focus:border-red-600"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setInvalidCustomerModal(null)} className="px-4 py-2 rounded-xl border border-gray-300 text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={submittingInvalid} className="px-5 py-2 rounded-xl bg-red-600 text-white text-xs font-black">
                  {submittingInvalid ? 'Sending...' : 'Send Note & Deduct'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

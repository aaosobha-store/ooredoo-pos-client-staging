import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useState, useEffect, useCallback, useRef } from 'react';
import api from '../../api/axios';
import { useLanguage } from '../../context/LanguageContext';
import {
  RefreshCw, AlertCircle, CheckCircle2, X, Settings, Pencil,
  Banknote, Smartphone, Store, User, UserPlus, UserX, ShieldCheck,
  Zap, Clock, CalendarX, TrendingUp, Users
} from 'lucide-react';

const fill = (str, vars = {}) => String(str).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));

const formatDZD = (n) =>
  new Intl.NumberFormat('fr-DZ', {
    style: 'currency', currency: 'DZD', minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(Number(n) || 0);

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

const pad = (n) => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const firstOfMonthStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`; };
const AMOUNT_RE = /^\d+(\.\d{1,2})?$/;

const inputCls = 'w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-white';
const labelCls = 'block text-[10px] font-black text-gray-500 mb-1.5 uppercase tracking-wider';

// Sleek Toggle Switch Component
function Switch({ checked, onChange, disabled, activeColor = 'bg-blue-500' }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 shadow-inner ${checked ? activeColor : 'bg-gray-200'}`}
    >
      <span className={`absolute top-1 start-1 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-5 rtl:-translate-x-5' : ''}`} />
    </button>
  );
}

export default function PayrollSettings() {
  const { t } = useLanguage();
  const tRef = useRef(t);
  useEffect(() => { tRef.current = t; }, [t]);
  const [cashiers, setCashiers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [amounts, setAmounts] = useState({
    sim_commission: '50',
    app_install_commission: '25',
    new_client_commission: '25',
    daily_storm_threshold: '25000',
    daily_storm_bonus: '100',
    punctuality_daily_bonus: '35',
    punctuality_grace_minutes: '15',
    looks_bonus: '0',
    top_storm_bonus: '1000',
    absence_day_penalty: '0',
    insurance_amount: '0',
  });
  const [effectiveFrom, setEffectiveFrom] = useState(firstOfMonthStr);
  const [syncSimOffers, setSyncSimOffers] = useState(false);
  const [commissionSaving, setCommissionSaving] = useState(false);
  const setAmount = (key) => (e) => setAmounts((a) => ({ ...a, [key]: e.target.value }));

  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({ base_salary: '', effective_from: '' });
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const [scheduleTarget, setScheduleTarget] = useState(null);
  const [scheduleForm, setScheduleForm] = useState({ work_start_time: '08:00', days_off: [], effective_from: firstOfMonthStr() });
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [scheduleError, setScheduleError] = useState('');

  const [togglingId, setTogglingId] = useState(null);

  const [addForm, setAddForm] = useState({ full_name: '', phone: '', base_salary: '' });
  const [addSaving, setAddSaving] = useState(false);

  const flash = (msg) => { setSuccess(msg); setTimeout(() => setSuccess(''), 4000); };

  const fetchCashiers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await api.get('/advances/salary');
      setCashiers(r.data.data?.items || []);
    } catch (err) {
      setError(err.response?.data?.message || tRef.current('payroll.err_load_cashiers'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => scheduleLoad(fetchCashiers), [fetchCashiers]);

  useEffect(() => {
    api.get('/advances/settings')
      .then((r) => {
        const d = r.data.data || {};
        setAmounts({
          sim_commission: String(d.sim_commission ?? 50),
          app_install_commission: String(d.app_install_commission ?? 25),
          new_client_commission: String(d.new_client_commission ?? 25),
          daily_storm_threshold: String(d.daily_storm_threshold ?? 25000),
          daily_storm_bonus: String(d.daily_storm_bonus ?? 100),
          punctuality_daily_bonus: String(d.punctuality_daily_bonus ?? 35),
          punctuality_grace_minutes: String(d.punctuality_grace_minutes ?? 15),
          looks_bonus: String(d.looks_bonus ?? 0),
          top_storm_bonus: String(d.top_storm_bonus ?? 1000),
          absence_day_penalty: String(d.absence_day_penalty ?? 0),
          insurance_amount: String(d.insurance_amount ?? 0),
        });
        if (d.effective_from) setEffectiveFrom(String(d.effective_from).slice(0, 10));
      })
      .catch(() => {});
  }, []);

  const saveCommission = async () => {
    const payload = {
      sync_all_sim_offers: syncSimOffers,
      effective_from: effectiveFrom || firstOfMonthStr(),
    };
    for (const [key, value] of Object.entries(amounts)) {
      const raw = String(value).trim();
      if (!AMOUNT_RE.test(raw)) { setError(t('payroll.err_valid_amounts_all', 'All amounts must be valid positive numbers.')); return; }
      payload[key] = Number(raw);
    }
    setCommissionSaving(true);
    setError('');
    try {
      const res = await api.put('/advances/settings', payload);
      const saved = res.data?.data || {};
      if (saved.effective_from) {
        setEffectiveFrom(String(saved.effective_from).slice(0, 10));
      }
      setSyncSimOffers(false);
      flash(`Global settings saved (Effective from: ${saved.effective_from || effectiveFrom}).`);
      fetchCashiers();
    } catch (err) {
      setError(err.response?.data?.message || t('payroll.err_save_settings'));
    } finally {
      setCommissionSaving(false);
    }
  };

  const openEdit = (r) => {
    setEditTarget(r);
    setEditForm({ base_salary: r.base_salary ? String(r.base_salary) : '', effective_from: todayStr() });
    setEditError('');
  };

  const submitEdit = async (e) => {
    e.preventDefault();
    const raw = String(editForm.base_salary).trim();
    if (!AMOUNT_RE.test(raw)) { setEditError(t('payroll.err_valid_amount_short')); return; }
    setEditSaving(true);
    setEditError('');
    try {
      await api.put('/advances/salary/base', {
        ...(editTarget.kind === 'staff' ? { staff_id: editTarget.staff_id } : { cashier_id: editTarget.cashier_id }),
        base_salary: Number(raw),
        effective_from: editForm.effective_from || undefined,
      });
      flash(fill(t('payroll.base_set'), { name: editTarget.cashier_name, amount: formatDZD(Number(raw)) }));
      setEditTarget(null);
      fetchCashiers();
    } catch (err) {
      setEditError(err.response?.data?.message || t('payroll.err_save_base'));
    } finally {
      setEditSaving(false);
    }
  };

  const openSchedule = (r) => {
    setScheduleTarget(r);
    setScheduleForm({
      work_start_time: r.work_start_time || '08:00',
      days_off: parseDaysOffList(r.days_off),
      effective_from: r.schedule_effective_from || firstOfMonthStr(),
    });
    setScheduleError('');
  };

  const toggleDayOff = (dayVal) => {
    setScheduleForm((f) => {
      const exists = f.days_off.includes(dayVal);
      return {
        ...f,
        days_off: exists ? f.days_off.filter((d) => d !== dayVal) : [...f.days_off, dayVal],
      };
    });
  };

  const submitSchedule = async (e) => {
    e.preventDefault();
    setScheduleSaving(true);
    setScheduleError('');
    try {
      const daysOffStr = scheduleForm.days_off.join(',');
      await api.put('/advances/salary/schedule', {
        cashier_id: scheduleTarget.cashier_id,
        work_start_time: scheduleForm.work_start_time,
        days_off: daysOffStr,
        effective_from: scheduleForm.effective_from || firstOfMonthStr(),
      });
      flash(`${scheduleTarget.cashier_name}: clock-in set to ${scheduleForm.work_start_time} (Days off: ${formatDaysOffLabels(daysOffStr)}).`);
      setScheduleTarget(null);
      fetchCashiers();
    } catch (err) {
      setScheduleError(err.response?.data?.message || t('common.action_failed'));
    } finally {
      setScheduleSaving(false);
    }
  };

  const submitAddStaff = async (e) => {
    e.preventDefault();
    const name = addForm.full_name.trim();
    const base = String(addForm.base_salary).trim();
    if (!name) { setError(t('payroll.err_staff_name')); return; }
    if (base && !AMOUNT_RE.test(base)) { setError(t('payroll.err_valid_base')); return; }
    setAddSaving(true);
    setError('');
    try {
      await api.post('/advances/staff', {
        full_name: name,
        phone: addForm.phone.trim() || undefined,
        base_salary: base ? Number(base) : undefined,
      });
      flash(fill(t('payroll.staff_added'), { name }));
      setAddForm({ full_name: '', phone: '', base_salary: '' });
      fetchCashiers();
    } catch (err) {
      setError(err.response?.data?.message || t('payroll.err_add_staff'));
    } finally {
      setAddSaving(false);
    }
  };

  const removeStaff = async (r) => {
    if (!window.confirm(fill(t('payroll.confirm_remove_staff'), { name: r.cashier_name }))) return;
    setError('');
    try {
      await api.patch(`/advances/staff/${r.staff_id}`, { is_active: false });
      flash(fill(t('payroll.staff_removed'), { name: r.cashier_name }));
      fetchCashiers();
    } catch (err) {
      setError(err.response?.data?.message || t('payroll.err_remove_staff'));
    }
  };

  const toggleApp = async (r, enabled) => {
    setTogglingId(r.cashier_id);
    setError('');
    try {
      await api.patch('/advances/salary/app-commission', { cashier_id: r.cashier_id, enabled });
      await fetchCashiers();
    } catch (err) {
      setError(err.response?.data?.message || t('payroll.err_update'));
    } finally {
      setTogglingId(null);
    }
  };

  const toggleBonus = async (r, flag, enabled) => {
    const key = `${flag}:${r.person_key}`;
    setTogglingId(key);
    setError('');
    try {
      await api.patch('/advances/salary/bonus', {
        ...(r.kind === 'staff' ? { staff_id: r.staff_id } : { cashier_id: r.cashier_id }),
        flag,
        enabled,
      });
      await fetchCashiers();
    } catch (err) {
      setError(err.response?.data?.message || t('payroll.err_update'));
    } finally {
      setTogglingId(null);
    }
  };

  const th = 'px-2.5 py-3 text-[10px] font-black text-gray-500 uppercase tracking-wider text-start';

  return (
    <div className="space-y-6 pb-12 text-start relative animate-in fade-in slide-in-from-bottom-4 duration-300">
      
      {/* HEADER */}
      <div className="flex flex-col gap-4 border-b border-gray-200 pb-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black tracking-tight text-gray-900">
            <Settings className="text-blue-600" /> {t('payroll.commission_settings', 'Payroll & Commission Settings')}
          </h1>
          <p className="text-sm text-gray-500 font-medium mt-1">{t('payroll.settings_subtitle')}</p>
        </div>
        <button
          onClick={fetchCashiers}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 shadow-sm transition-all active:scale-95"
        >
          <RefreshCw size={16} /> Refresh
        </button>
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

      {/* GLOBAL SETTINGS DASHBOARD */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="bg-gray-900 p-6 flex items-center justify-between">
          <h3 className="font-black text-lg text-white flex items-center gap-2">
            <TrendingUp className="text-emerald-400" size={20} /> Global Rates & Daily Cashier Rules
          </h3>
        </div>
        <div className="p-6 md:p-8 space-y-8">
          
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
            {/* Core 5 Cashier Rules */}
            <div>
              <label className={labelCls}>
                <Smartphone size={14} className="inline mr-1 text-red-500" /> {t('payroll.lbl_sim_commission', 'SIM Commission (per SIM)')}
              </label>
              <input type="number" min="0" step="0.01" value={amounts.sim_commission} onChange={setAmount('sim_commission')} className={`${inputCls} font-bold text-emerald-700`} placeholder="50.00" />
              <label className="mt-2 inline-flex items-center gap-2 text-[11px] font-bold text-gray-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={syncSimOffers}
                  onChange={(e) => setSyncSimOffers(e.target.checked)}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                Apply {amounts.sim_commission || 50} DA to all SIM offers
              </label>
            </div>

            <div>
              <label className={labelCls}>
                <Smartphone size={14} className="inline mr-1 text-blue-500" /> {t('payroll.lbl_app_commission', 'My Ooredoo App Install (DZD)')}
              </label>
              <input type="number" min="0" step="0.01" value={amounts.app_install_commission} onChange={setAmount('app_install_commission')} className={`${inputCls} font-bold text-emerald-700`} placeholder="25.00" />
            </div>

            <div>
              <label className={labelCls}>
                <Users size={14} className="inline mr-1 text-teal-500" /> {t('payroll.lbl_new_client_comm', 'New Client Added (DZD)')}
              </label>
              <input type="number" min="0" step="0.01" value={amounts.new_client_commission} onChange={setAmount('new_client_commission')} className={`${inputCls} font-bold text-emerald-700`} placeholder="25.00" />
            </div>

            <div>
              <label className={labelCls}>
                <Zap size={14} className="inline mr-1 text-orange-500" /> {t('payroll.lbl_daily_storm_bonus', 'Daily Storm Bonus (DZD)')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <input type="number" min="0" step="0.01" value={amounts.daily_storm_bonus} onChange={setAmount('daily_storm_bonus')} className={`${inputCls} font-bold text-emerald-700`} placeholder="100" title={t('payroll.bonus_dzd')} />
                  <span className="text-[9px] font-bold text-gray-400 uppercase">{t('payroll.bonus_dzd')}</span>
                </div>
                <div>
                  <input type="number" min="0" step="100" value={amounts.daily_storm_threshold} onChange={setAmount('daily_storm_threshold')} className={`${inputCls} font-bold text-orange-700`} placeholder="25000" title={t('payroll.daily_target_dzd')} />
                  <span className="text-[9px] font-bold text-gray-400 uppercase">If Storm &gt; (DZD)</span>
                </div>
              </div>
            </div>

            {/* Work Schedule Punctuality & Monthly Bonuses */}
            <div>
              <label className={labelCls}>
                <Clock size={14} className="inline mr-1 text-emerald-600" /> {t('payroll.lbl_punctuality_bonus', 'Work Schedule Punctuality')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <input type="number" min="0" step="0.01" value={amounts.punctuality_daily_bonus} onChange={setAmount('punctuality_daily_bonus')} className={`${inputCls} font-bold text-emerald-700`} placeholder="35" />
                  <span className="text-[9px] font-bold text-gray-400 uppercase">{t('payroll.daily_bonus_dzd')}</span>
                </div>
                <div>
                  <input type="number" min="0" max="120" step="1" value={amounts.punctuality_grace_minutes} onChange={setAmount('punctuality_grace_minutes')} className={`${inputCls} font-bold text-gray-700`} placeholder="15" />
                  <span className="text-[9px] font-bold text-gray-400 uppercase">{t('payroll.grace_min')}</span>
                </div>
              </div>
            </div>

            <div>
              <label className={labelCls}>{t('payroll.lbl_looks', 'Appearance Bonus (Monthly)')}</label>
              <input type="number" min="0" step="0.01" value={amounts.looks_bonus} onChange={setAmount('looks_bonus')} className={`${inputCls} font-bold text-emerald-700`} placeholder="0.00" />
            </div>

            <div>
              <label className={labelCls}>{t('payroll.lbl_storm', 'Top Monthly Storm Bonus')}</label>
              <input type="number" min="0" step="0.01" value={amounts.top_storm_bonus} onChange={setAmount('top_storm_bonus')} className={`${inputCls} font-bold text-emerald-700`} placeholder="1000.00" />
            </div>

            {/* Deductions & Fixed */}
            <div>
              <label className={labelCls}><CalendarX size={14} className="inline mr-1 text-red-400" /> {t('payroll.lbl_absence_penalty', 'Absence Penalty (per day)')}</label>
              <input type="number" min="0" step="0.01" value={amounts.absence_day_penalty} onChange={setAmount('absence_day_penalty')} className={`${inputCls} font-bold text-red-700 focus:border-red-500 bg-red-50/30`} placeholder="0.00" />
            </div>
            <div>
              <label className={labelCls}><ShieldCheck size={14} className="inline mr-1 text-indigo-400" /> {t('payroll.lbl_insurance_amount', 'Insurance Amount')}</label>
              <input type="number" min="0" step="0.01" value={amounts.insurance_amount} onChange={setAmount('insurance_amount')} className={`${inputCls} font-bold text-indigo-700 focus:border-indigo-500 bg-indigo-50/30`} placeholder="0.00" />
            </div>
            <div>
              <label className={labelCls}><Clock size={14} className="inline mr-1 text-blue-600" /> {t('payroll.effective_from', 'Effective From (Month / Date)')}</label>
              <input
                type="date"
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
                className={`${inputCls} font-bold text-blue-800 bg-blue-50/40 border-blue-200`}
              />
              <span className="text-[9px] font-bold text-blue-600 uppercase">{t('payroll.effective_hint')}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-t border-gray-100 pt-6">
            <div className="text-[11px] text-gray-500 font-medium space-y-1">
              <p>• <b>{t('payroll.sim_50')}</b>, <b>{t('payroll.app_25')}</b>, <b>{t('payroll.new_crm_25')}</b>, and <b>Daily Storm &gt; 25,000 DA (100 DA)</b> apply automatically.</p>
              <p>• <b>Clock-In Punctuality ({amounts.punctuality_daily_bonus || 35} DA/day)</b> is awarded only on days worked when a cashier clocks in within ±{amounts.punctuality_grace_minutes || 15} min of their set clock-in time. Scheduled Days Off are not penalized and do not add 35 DA unless worked on time. Workdays with no clock-in within 2 hours of start time automatically deduct the Absence Penalty.</p>
            </div>
            <button
              onClick={saveCommission} disabled={commissionSaving}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-gray-900 px-8 py-3 text-sm font-bold text-white hover:bg-black disabled:opacity-50 transition-all shadow-sm active:scale-95"
            >
              {commissionSaving ? <RefreshCw size={16} className="animate-spin" /> : <CheckCircle2 size={18} />} 
              {commissionSaving ? t('common.saving') : t('common.save', 'Save Global Rules')}
            </button>
          </div>
        </div>
      </div>

      {/* ADD STAFF MEMBER */}
      <form onSubmit={submitAddStaff} className="bg-white rounded-3xl shadow-sm border border-gray-200 p-6 flex flex-col xl:flex-row gap-6 items-start xl:items-center">
        <div className="xl:w-1/3 shrink-0">
          <h3 className="font-black text-gray-900 flex items-center gap-2 mb-1">
            <UserPlus size={20} className="text-blue-600" /> {t('payroll.add_staff_title', 'Register Non-Cashier Staff')}
          </h3>
          <p className="text-xs text-gray-500 font-medium">
            {t('payroll.add_staff_desc', 'Add cleaners, managers, or back-office staff who do not use the POS but receive a salary.')}
          </p>
        </div>
        
        <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
          <div>
            <label className={labelCls}>{t('payroll.full_name')} *</label>
            <input type="text" required maxLength={100} value={addForm.full_name} onChange={(e) => setAddForm((f) => ({ ...f, full_name: e.target.value }))} className={inputCls} placeholder={t('payroll.name_example')} />
          </div>
          <div>
            <label className={labelCls}>{t('payroll.phone_optional')}</label>
            <input type="text" maxLength={30} value={addForm.phone} onChange={(e) => setAddForm((f) => ({ ...f, phone: e.target.value }))} className={inputCls} placeholder={t('common.optional')} />
          </div>
          <div>
            <label className={labelCls}>{t('payroll.base_salary_dzd', 'Base Salary (DZD)')}</label>
            <input type="number" min="0" step="0.01" value={addForm.base_salary} onChange={(e) => setAddForm((f) => ({ ...f, base_salary: e.target.value }))} className={`${inputCls} font-bold`} placeholder="0.00" />
          </div>
        </div>
        
        <div className="w-full xl:w-auto mt-2 xl:mt-0 pt-4 xl:pt-0 shrink-0">
          <button type="submit" disabled={addSaving} className="w-full xl:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50 transition-all shadow-sm">
            <UserPlus size={18} /> {addSaving ? t('payroll.adding', 'Adding...') : t('common.add', 'Add Staff')}
          </button>
        </div>
      </form>

      {/* INDIVIDUAL EMPLOYEE SETTINGS TABLE */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="bg-gray-50/80 px-6 py-5 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-black text-gray-900">{t('payroll.schedules_toggles')}</h3>
          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{cashiers.length} Profiles</span>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full table-auto divide-y divide-gray-100 text-sm sticky-table min-w-[640px]">
            <thead className="bg-white">
              <tr>
                <th className={th}>{t('common.name')}</th>
                <th className={`${th} text-right`}>{t('advances.base_salary')}</th>
                <th className={`${th} text-center`}>{t('payroll.work_schedule', 'Work Hours')}</th>
                <th className={`${th} text-center`}>{t('payroll.th_app', 'App (25 DA)')}</th>
                <th className={`${th} text-center`}>{t('payroll.th_new_client', 'New Client (25 DA)')}</th>
                <th className={`${th} text-center`}>{t('payroll.th_daily_storm', 'Storm >25k (100 DA)')}</th>
                <th className={`${th} text-center`}>{t('payroll.th_hours', 'Punctuality (35 DA/d)')}</th>
                <th className={`${th} text-center`}>{t('payroll.th_looks', 'Looks')}</th>
                <th className={`${th} text-center`}>{t('payroll.th_insurance', 'Insurance')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {loading ? (
                <tr><td colSpan="9" className="px-4 py-16 text-center"><RefreshCw className="inline animate-spin text-blue-600 mx-auto mb-2" size={28} /> {t('common.loading')}</td></tr>
              ) : cashiers.length === 0 ? (
                <tr><td colSpan="9" className="px-4 py-16 text-center text-gray-500 font-medium">{t('payroll.no_people', 'No employees found.')}</td></tr>
              ) : (
                cashiers.map((r) => (
                  <tr key={r.person_key} className="hover:bg-blue-50/30 transition-colors">
                    
                    {/* Identity */}
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center shrink-0 shadow-inner border border-gray-200">
                          <User size={18} className="text-gray-500" />
                        </div>
                        <div>
                          <div className="font-bold text-gray-900 flex items-center gap-2 mb-0.5">
                            {r.cashier_name}
                            {r.kind === 'staff' && <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-blue-700">{t('payroll.staff_badge', 'Staff')}</span>}
                          </div>
                          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                            {r.kind === 'staff' ? t('payroll.no_sessions', 'Back Office') : <><Store size={12} className="text-gray-400"/> {r.store_name || '—'}</>}
                          </div>
                        </div>
                      </div>
                    </td>
                    
                    {/* Base Salary */}
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <div className="font-black text-gray-900 text-base">{formatDZD(r.base_salary)}</div>
                      <button
                        onClick={() => openEdit(r)}
                        className="mt-1 inline-flex items-center gap-1 rounded bg-gray-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-600 hover:bg-gray-200 transition-colors"
                        title={t('payroll.edit_base_title', 'Edit Base Salary')}
                      >
                        <Pencil size={12} /> {t('common.edit')}
                      </button>
                    </td>
                    
                    {/* Features & Toggles */}
                    {r.kind === 'staff' ? (
                      <td colSpan="7" className="px-6 py-4 whitespace-nowrap text-end">
                        <button
                          onClick={() => removeStaff(r)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-50 px-4 py-2.5 text-xs font-bold text-red-600 hover:bg-red-600 hover:text-white transition-colors shadow-sm"
                        >
                          <UserX size={16} /> {t('payroll.remove_from_payroll', 'Remove Staff')}
                        </button>
                      </td>
                    ) : (
                      <>
                        {/* Work Schedule */}
                        <td className="px-2.5 py-3 text-center">
                          <div className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-gray-800 bg-gray-100 px-2.5 py-1 rounded-lg border border-gray-200">
                            <Clock size={12} className="text-blue-600" />
                            In: {r.work_start_time || '08:00'}
                          </div>
                          <div className="mt-1 text-[10px] font-bold text-emerald-700">
                            Off: {formatDaysOffLabels(r.days_off)}
                          </div>
                          <div>
                            <button
                              type="button"
                              onClick={() => openSchedule(r)}
                              className="mt-1 inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-700 hover:bg-blue-100 transition-colors"
                            >
                              <Pencil size={10} /> Schedule &amp; Off Days
                            </button>
                          </div>
                        </td>

                        <td className="px-2.5 py-3 text-center">
                          <Switch
                            checked={r.app_commission_enabled !== false}
                            disabled={togglingId === r.cashier_id}
                            onChange={(checked) => toggleApp(r, checked)}
                            activeColor="bg-emerald-500"
                          />
                        </td>
                        <td className="px-2.5 py-3 text-center">
                          <Switch
                            checked={r.new_client_commission_enabled !== false}
                            disabled={togglingId === `new_client:${r.person_key}`}
                            onChange={(checked) => toggleBonus(r, 'new_client', checked)}
                            activeColor="bg-emerald-500"
                          />
                        </td>
                        <td className="px-2.5 py-3 text-center">
                          <Switch
                            checked={r.daily_storm_bonus_enabled !== false}
                            disabled={togglingId === `daily_storm:${r.person_key}`}
                            onChange={(checked) => toggleBonus(r, 'daily_storm', checked)}
                            activeColor="bg-emerald-500"
                          />
                        </td>
                        <td className="px-2.5 py-3 text-center">
                          <Switch
                            checked={r.hours_bonus_enabled !== false}
                            disabled={togglingId === `hours:${r.person_key}`}
                            onChange={(checked) => toggleBonus(r, 'hours', checked)}
                            activeColor="bg-emerald-500"
                          />
                        </td>
                        <td className="px-2.5 py-3 text-center">
                          <Switch
                            checked={r.looks_bonus_enabled === true}
                            disabled={togglingId === `looks:${r.person_key}`}
                            onChange={(checked) => toggleBonus(r, 'looks', checked)}
                            activeColor="bg-emerald-500"
                          />
                        </td>
                        <td className="px-2.5 py-3 text-center">
                          <Switch
                            checked={r.insurance_enabled === true}
                            disabled={togglingId === `insurance:${r.person_key}`}
                            onChange={(checked) => toggleBonus(r, 'insurance', checked)}
                            activeColor="bg-indigo-500"
                          />
                        </td>
                      </>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* EDIT BASE SALARY MODAL */}
      {editTarget && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 text-start">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 p-6">
              <h3 className="font-black text-lg text-gray-900 flex items-center gap-2">
                <Banknote className="text-blue-600" size={20} /> {t('advances.base_salary', 'Update Base Salary')}
              </h3>
              <button onClick={() => !editSaving && setEditTarget(null)} className="text-gray-400 hover:text-gray-900 bg-white border border-gray-200 p-1.5 rounded-full shadow-sm transition-colors"><X size={20} /></button>
            </div>
            <form onSubmit={submitEdit} className="p-8 space-y-6">
              
              <div className="rounded-2xl bg-gray-50 border border-gray-200 p-4 text-center">
                <div className="text-[10px] font-black uppercase tracking-wider text-gray-400 mb-1">
                  {editTarget.kind === 'staff' ? t('payroll.staff_member', 'Staff') : t('payroll.cashier', 'Cashier')}
                </div>
                <div className="font-bold text-gray-900 text-lg">{editTarget.cashier_name}</div>
                <div className="text-xs text-gray-500 mt-1">{fill(t('payroll.current_amount', 'Current: {amount}'), { amount: formatDZD(editTarget.base_salary) })}</div>
              </div>

              {editError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-700">{editError}</div>
              )}
              
              <div>
                <label className={labelCls}>{t('payroll.new_base_salary', 'New Base Salary (DZD)')} *</label>
                <input
                  type="number" required min="0" step="0.01" autoFocus value={editForm.base_salary}
                  onChange={(e) => setEditForm((f) => ({ ...f, base_salary: e.target.value }))}
                  className={`${inputCls} font-black text-lg text-gray-900`}
                />
              </div>
              
              <div>
                <label className={labelCls}>{t('payroll.effective_from', 'Effective From Date')}</label>
                <input
                  type="date" value={editForm.effective_from}
                  onChange={(e) => setEditForm((f) => ({ ...f, effective_from: e.target.value }))}
                  className={inputCls}
                />
                <p className="mt-2 text-[10px] font-bold text-gray-400 uppercase tracking-wider leading-snug">
                  {t('payroll.effective_hint', 'Leave as today to apply immediately.')}
                </p>
              </div>
              
              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button type="button" onClick={() => setEditTarget(null)} disabled={editSaving}
                  className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 shadow-sm transition-colors">
                  {t('common.cancel')}
                </button>
                <button type="submit" disabled={editSaving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-8 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50 shadow-sm transition-all active:scale-95">
                  {editSaving ? <RefreshCw size={16} className="animate-spin" /> : <CheckCircle2 size={18} />} 
                  {editSaving ? t('common.saving') : t('common.save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT WORK SCHEDULE MODAL */}
      {scheduleTarget && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 text-start">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 p-6">
              <h3 className="font-black text-lg text-gray-900 flex items-center gap-2">
                <Clock className="text-blue-600" size={20} /> {t('payroll.work_schedule', 'Clock-In & Days Off')}
              </h3>
              <button onClick={() => !scheduleSaving && setScheduleTarget(null)} className="text-gray-400 hover:text-gray-900 bg-white border border-gray-200 p-1.5 rounded-full shadow-sm transition-colors"><X size={20} /></button>
            </div>
            <form onSubmit={submitSchedule} className="p-8 space-y-6">
              <div className="rounded-2xl bg-blue-50/70 border border-blue-200 p-4 text-center">
                <div className="font-bold text-gray-900 text-lg">{scheduleTarget.cashier_name}</div>
                <div className="text-xs text-blue-800 mt-1 font-medium">
                  Earns +{amounts.punctuality_daily_bonus || 35} DA/day when clocking in within ±{amounts.punctuality_grace_minutes || 15} min of start time. If not clocked in within 2 hours on a workday, the absence penalty is deducted automatically. Selected Days Off have 0 penalty and 0 bonus when not worked.
                </div>
              </div>

              {scheduleError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-700">{scheduleError}</div>
              )}

              <div>
                <label className={labelCls}>Clock-In Time (±{amounts.punctuality_grace_minutes || 15} min) *</label>
                <input
                  type="time"
                  required
                  value={scheduleForm.work_start_time}
                  onChange={(e) => setScheduleForm((f) => ({ ...f, work_start_time: e.target.value }))}
                  className={`${inputCls} font-mono font-bold`}
                />
              </div>

              <div>
                <label className={labelCls}>{t('payroll.days_off_hint')}</label>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 mt-1">
                  {WEEKDAYS.map((day) => {
                    const active = scheduleForm.days_off.includes(day.value);
                    return (
                      <button
                        key={day.value}
                        type="button"
                        onClick={() => toggleDayOff(day.value)}
                        className={`py-2 px-2 rounded-xl text-xs font-black uppercase border transition-all ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                        }`}
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[11px] text-gray-500 font-medium">
                  Selected days off: <b>{scheduleForm.days_off.length > 0 ? WEEKDAYS.filter((w) => scheduleForm.days_off.includes(w.value)).map((w) => w.label).join(', ') : 'None (works all week)'}</b>
                </p>
              </div>

              <div>
                <label className={labelCls}>{t('payroll.effective_from', 'Effective From Date')}</label>
                <input
                  type="date"
                  value={scheduleForm.effective_from}
                  onChange={(e) => setScheduleForm((f) => ({ ...f, effective_from: e.target.value }))}
                  className={inputCls}
                />
                <p className="mt-1.5 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  {t('payroll.applies_forward_hint')}
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button type="button" onClick={() => setScheduleTarget(null)} disabled={scheduleSaving}
                  className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 shadow-sm transition-colors">
                  {t('common.cancel')}
                </button>
                <button type="submit" disabled={scheduleSaving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-8 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50 shadow-sm transition-all active:scale-95">
                  {scheduleSaving ? <RefreshCw size={16} className="animate-spin" /> : <CheckCircle2 size={18} />}
                  {scheduleSaving ? t('common.saving') : t('common.save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

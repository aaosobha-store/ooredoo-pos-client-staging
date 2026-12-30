import { moneyPost } from '../../api/operations';
import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import api from '../../api/axios';
import { useLanguage } from '../../context/LanguageContext';
import {
  RefreshCw, ShieldCheck, AlertCircle, CheckCircle2, X, Banknote,
  Store, User, HandCoins, Ban, AlertTriangle, History, ArrowUpCircle,
  SlidersHorizontal, CalendarX, PlusCircle, MinusCircle, Wallet
} from 'lucide-react';

const fill = (str, vars = {}) => String(str).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));

const formatDZD = (n) =>
  new Intl.NumberFormat('fr-DZ', {
    style: 'currency', currency: 'DZD', minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(Number(n) || 0);

const formatDateTime = (s) =>
  s
    ? new Date(s).toLocaleString('en-GB', {
        year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit',
      })
    : '—';

const pad = (n) => String(n).padStart(2, '0');
const currentMonth = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const AMOUNT_RE = /^\d+(\.\d{1,2})?$/;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const inputCls = 'w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-white';
const labelCls = 'block text-[10px] font-black text-gray-500 mb-1.5 uppercase tracking-wider';

export default function PayrollSection({ refreshKey = 0, onChanged }) {
  const { t } = useLanguage();
  const tRef = useRef(t);
  useEffect(() => { tRef.current = t; }, [t]);
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState({ items: [], payments: [], adjustments: [], settings: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [payTarget, setPayTarget] = useState(null);
  const [voidTarget, setVoidTarget] = useState(null);
  const [advanceTarget, setAdvanceTarget] = useState(null);
  const [adjustTarget, setAdjustTarget] = useState(null);

  const flash = (msg) => { setSuccess(msg); setTimeout(() => setSuccess(''), 5000); };

  const fetchPayroll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await api.get('/advances/salary', { params: { month } });
      const d = r.data.data || {};
      setData({
        items: d.items || [],
        payments: d.payments || [],
        adjustments: d.adjustments || [],
        settings: d.settings || {},
      });
    } catch (err) {
      setError(err.response?.data?.message || tRef.current('payroll.err_load_salaries'));
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => scheduleLoad(fetchPayroll), [fetchPayroll, refreshKey]);

  const afterChange = () => { fetchPayroll(); onChanged?.(); };

  const totals = useMemo(() => {
    const items = data.items || [];
    return {
      total: items.reduce((s, r) => s + (r.total_salary || 0), 0),
      insurance: items.reduce((s, r) => s + (r.insurance_amount || 0), 0),
      paid: items.reduce((s, r) => s + (r.amount_paid || 0) + (r.advance_deducted || 0), 0),
      remaining: items.reduce((s, r) => s + (r.remaining_salary || 0), 0),
    };
  }, [data]);

  const th = 'px-2.5 py-3 text-[10px] font-black text-gray-500 uppercase tracking-wider text-start';

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300 relative">
      
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">
          <AlertCircle size={18} className="shrink-0" /><span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-bold text-green-700">
          <CheckCircle2 size={18} className="shrink-0" /><span>{success}</span>
        </div>
      )}

      {/* HEADER & DATE SELECTOR */}
      <div className="flex flex-col md:flex-row items-start md:items-end justify-between gap-4">
        <div>
          <label className={labelCls}>{t('payroll.month', 'Select Payroll Month')}</label>
          <input
            type="month" value={month} max={currentMonth()}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-bold focus:border-blue-500 focus:ring-1 focus:ring-blue-500 bg-white shadow-sm"
          />
        </div>
        <div className="w-full md:w-auto">
          <button onClick={fetchPayroll} className="w-full md:w-auto flex items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 shadow-sm hover:bg-gray-50 transition-all active:scale-95">
            <RefreshCw size={16} /> Refresh Payroll
          </button>
        </div>
      </div>

      {/* KPI DASHBOARD */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Kpi label={t('payroll.total_payroll', 'Total Payroll')} value={formatDZD(totals.total)} icon={Banknote} color="text-blue-600" bg="bg-blue-50" border="border-blue-200" />
        <Kpi label={t('payroll.total_insurance', 'Insurance Pool')} value={formatDZD(totals.insurance)} icon={ShieldCheck} color="text-indigo-600" bg="bg-indigo-50" border="border-indigo-200" />
        <Kpi label={t('payroll.already_paid', 'Total Paid Out')} value={formatDZD(totals.paid)} icon={CheckCircle2} color="text-emerald-600" bg="bg-emerald-50" border="border-emerald-200" />
        <Kpi label={t('payroll.still_to_pay', 'Balance Remaining')} value={formatDZD(totals.remaining)} icon={Wallet} color="text-red-600" bg="bg-red-50" border="border-red-200" />
      </div>

      {/* MASTER SALARY TABLE */}
      <div className="overflow-hidden rounded-3xl bg-white shadow-sm border border-gray-200">
        <div className="bg-gray-50/80 px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-black text-gray-900">{t('payroll.salary_ledger')}</h3>
        </div>
        <div className="w-full overflow-x-auto">
          <table className="w-full divide-y divide-gray-100 text-xs sm:text-sm text-start table-auto sticky-table min-w-[740px]">
            <thead className="bg-white border-b border-gray-100">
              <tr>
                <th className={th}>{t('common.name', 'Employee')}</th>
                <th className={`${th} text-right`}>{t('advances.base_salary', 'Base')}</th>
                <th className={`${th} text-right text-emerald-700 bg-emerald-50/50`}>{t('payroll.sim_commission', 'Commissions & Bonuses')}</th>
                <th className={`${th} text-right text-red-700 bg-red-50/50`}>{t('payroll.penalties_absences', 'Deductions')}</th>
                <th className={`${th} text-right font-black`}>{t('payroll.total_salary', 'Net Pay')}</th>
                <th className={`${th} text-right text-orange-700 bg-orange-50/50`}>{t('payroll.advance_this_month', 'Advances')}</th>
                <th className={`${th} text-right text-emerald-700 bg-emerald-50/50`}>{t('payroll.already_paid', 'Paid')}</th>
                <th className={`${th} text-right font-black`}>{t('payroll.left_to_pay', 'Balance')}</th>
                <th className={`${th} text-end`}>{t('common.actions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {loading ? (
                <tr><td colSpan="9" className="px-4 py-16 text-center"><RefreshCw className="inline animate-spin text-blue-600 mx-auto mb-2" size={32} /></td></tr>
              ) : data.items.length === 0 ? (
                <tr><td colSpan="9" className="px-4 py-16 text-center text-gray-500 font-medium">{t('payroll.no_data_month')}</td></tr>
              ) : (
                data.items.map((r) => {
                  const adminAdded = round2((r.manual_bonus || 0) + (r.payment_extra || 0));
                  const totalBonus = round2((r.looks_bonus || 0) + (r.hours_bonus || 0) + (r.daily_storm_bonus || 0) + (r.storm_bonus || 0) + adminAdded);
                  const totalComm = round2((r.sim_commission || 0) + (r.accessory_commission || 0) + (r.app_commission || 0) + (r.new_client_commission || 0));
                  const totalAdditions = round2(totalBonus + totalComm);
                  const totalPen = round2((r.absence_penalty || 0) + (r.manual_penalty || 0));
                  
                  return (
                    <tr key={r.person_key} className="hover:bg-blue-50/30 transition-colors">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-full bg-gray-100 border border-gray-200 shadow-inner flex items-center justify-center shrink-0">
                            <User size={18} className="text-gray-500" />
                          </div>
                          <div>
                            <div className="font-bold text-gray-900 flex items-center gap-2 mb-0.5">
                              {r.cashier_name}
                              {r.kind === 'staff' && <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-blue-700">{t('payroll.staff_badge')}</span>}
                            </div>
                            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                              {r.kind === 'staff' ? 'Back Office' : <><Store size={12} className="text-gray-400"/> {r.store_name || '—'}</>}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-2.5 py-3 text-right font-bold text-gray-900">{formatDZD(r.base_salary)}</td>
                      
                      <td className="px-2.5 py-3 text-right bg-emerald-50/10">
                        {r.kind === 'staff' ? (
                          <span className="text-xs font-medium text-gray-400">—</span>
                        ) : (
                          <>
                            <div className="font-bold text-emerald-600">+{formatDZD(totalAdditions)}</div>
                            <div className="text-[9px] font-black uppercase text-gray-400 tracking-wider mt-0.5">
                              {totalBonus > 0 ? `${formatDZD(totalBonus)} Bonus` : ''} 
                              {totalBonus > 0 && totalComm > 0 ? ' · ' : ''}
                              {totalComm > 0 ? `${formatDZD(totalComm)} Comm.` : ''}
                            </div>
                            <div className="text-[10px] font-semibold text-gray-500 mt-1 flex flex-wrap justify-end gap-1 max-w-[240px] ms-auto">
                              {r.sim_units > 0 && <span className="bg-red-50 text-red-700 px-1.5 py-0.5 rounded">SIM: {r.sim_units} (+{formatDZD(r.sim_commission)})</span>}
                              {r.app_installs > 0 && <span className="bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded">App: {r.app_installs} (+{formatDZD(r.app_commission)})</span>}
                              {(r.new_clients_count > 0 || r.new_clients_invalid_count > 0) && (
                                <span className="bg-teal-50 text-teal-700 px-1.5 py-0.5 rounded">
                                  Clients: {r.new_clients_count}{r.new_clients_invalid_count > 0 ? ` (−${r.new_clients_invalid_count} invalid)` : ''} (+{formatDZD(r.new_client_commission)})
                                </span>
                              )}
                              {r.daily_storm_days > 0 && <span className="bg-orange-50 text-orange-700 px-1.5 py-0.5 rounded">Storm&gt;25k: {r.daily_storm_days}d (+{formatDZD(r.daily_storm_bonus)})</span>}
                              {r.punctual_days > 0 && <span className="bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded">On-Time: {r.punctual_days}d (+{formatDZD(r.punctuality_bonus)})</span>}
                              {r.off_days_counted > 0 && <span className="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">Days Off: {r.off_days_counted}d (0 DA)</span>}
                            </div>
                          </>
                        )}
                      </td>
                      
                      <td className="px-2.5 py-3 text-right bg-red-50/10">
                        {totalPen > 0 ? (
                          <>
                            <span className="font-bold text-red-600">-{formatDZD(totalPen)}</span>
                            <div className="text-[9px] font-black uppercase text-gray-400 tracking-wider mt-0.5">
                              {r.absence_days > 0 ? `${r.absence_days}d Absent${r.auto_absence_days > 0 ? ` (${r.auto_absence_days} auto >2h)` : ''}` : 'Penalty'}
                            </div>
                          </>
                        ) : (
                          <span className="text-xs font-medium text-gray-400">—</span>
                        )}
                      </td>
                      
                      <td className="px-2.5 py-3 text-right">
                        <div className="font-black text-gray-900 text-lg">{formatDZD(r.total_salary)}</div>
                        {r.insurance_enabled && r.insurance_amount > 0 && (
                          <div className="inline-flex items-center gap-1 rounded bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 text-[9px] font-bold text-indigo-700 mt-1">
                            <ShieldCheck size={10} /> Ins. Held
                          </div>
                        )}
                      </td>
                      
                      <td className="px-2.5 py-3 text-right bg-orange-50/10">
                        <span className={`font-bold ${r.outstanding_advance > 0 ? 'text-orange-600' : 'text-gray-400'}`}>
                          {formatDZD(r.outstanding_advance)}
                        </span>
                      </td>
                      
                      <td className="px-2.5 py-3 text-right bg-emerald-50/10">
                        <div className="font-bold text-emerald-600">{formatDZD(r.amount_paid)}</div>
                        {r.advance_deducted > 0 && (
                          <div className="text-[9px] font-black uppercase text-gray-400 tracking-wider mt-0.5">
                            +{formatDZD(r.advance_deducted)} Adv. Recov.
                          </div>
                        )}
                      </td>
                      
                      <td className="px-2.5 py-3 text-right">
                        <span className={`font-black text-lg ${r.remaining_salary > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                          {formatDZD(r.remaining_salary)}
                        </span>
                      </td>
                      
                      <td className="px-3 py-3 text-end">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setAdjustTarget(r)}
                            className="p-2 rounded-lg bg-gray-100 text-gray-600 hover:text-blue-700 hover:bg-blue-50 transition-colors"
                            title={t('payroll.manage_adjustments_title', 'Adjustments')}
                          >
                            <SlidersHorizontal size={18} />
                          </button>
                          {r.kind === 'staff' && (
                            <button
                              onClick={() => setAdvanceTarget(r)}
                              className="p-2 rounded-lg bg-orange-50 text-orange-600 hover:text-white hover:bg-orange-600 transition-colors"
                              title={t('advances.advance', 'Give Advance')}
                            >
                              <ArrowUpCircle size={18} />
                            </button>
                          )}
                          <button
                            onClick={() => setPayTarget(r)}
                            disabled={r.remaining_salary <= 0}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white font-bold text-xs hover:bg-blue-700 disabled:opacity-40 shadow-sm transition-all active:scale-95"
                          >
                            <HandCoins size={14} /> Pay
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 pl-4 mt-2">
        *Insurance deductions are securely held and managed internally for accounting.
      </p>

      {/* PAYMENT HISTORY TABLE */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden mt-8">
        <div className="bg-gray-50/80 px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-black text-gray-900 flex items-center gap-2"><History size={18} className="text-gray-400"/> {fill(t('payroll.payments_of', 'Payment Ledger - {month}'), { month })}</h3>
        </div>
        <div className="w-full overflow-x-auto">
          <table className="w-full divide-y divide-gray-100 text-xs sm:text-sm text-start table-auto sticky-table min-w-[740px]">
            <thead className="bg-white border-b border-gray-100">
              <tr>
                <th className={th}>{t('payroll.when', 'Date')}</th>
                <th className={th}>{t('common.name', 'Employee')}</th>
                <th className={`${th} text-right`}>{t('payroll.cash_paid', 'Cash Disbursed')}</th>
                <th className={`${th} text-right`}>{t('advances.advance_deducted', 'Adv. Deducted')}</th>
                <th className={th}>{t('payroll.note', 'Notes')}</th>
                <th className={th}>{t('payroll.by', 'Admin')}</th>
                <th className={`${th} text-center`}>{t('common.status', 'Status')}</th>
                <th className={th}></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {data.payments.length === 0 ? (
                <tr><td colSpan="8" className="px-4 py-12 text-center text-gray-500 font-medium">{t('payroll.no_payments', 'No payments recorded this month.')}</td></tr>
              ) : (
                data.payments.map((p) => (
                  <tr key={p.id} className={`transition-colors ${p.is_voided ? 'bg-red-50/30' : 'hover:bg-blue-50/30'}`}>
                    <td className="px-2.5 py-3 text-xs font-bold text-gray-500">{formatDateTime(p.created_at)}</td>
                    <td className="px-2.5 py-3">
                      <span className="font-bold text-gray-900">{p.cashier_name}</span>
                      {p.kind === 'staff' && <span className="ml-2 rounded-md bg-blue-100 px-2 py-0.5 text-[9px] font-black uppercase text-blue-700">{t('payroll.staff_badge')}</span>}
                    </td>
                    <td className={`px-2.5 py-3 text-right font-black text-base ${p.is_voided ? 'text-gray-400 line-through' : 'text-gray-900'}`}>
                      {formatDZD(p.amount)}
                      <div className="text-[9px] font-bold uppercase tracking-wider text-gray-400 mt-1">
                        {p.paid_from_register ? `Via ${p.store_name || 'Register'}` : 'External Fund'}
                      </div>
                      {p.insurance_amount > 0 && !p.is_voided && (
                        <div className="text-[10px] font-black text-indigo-500 uppercase tracking-wider mt-0.5">
                          + {formatDZD(p.insurance_amount)} Ins. Outflow
                        </div>
                      )}
                    </td>
                    <td className={`px-2.5 py-3 text-right font-bold ${p.is_voided ? 'text-gray-400 line-through' : 'text-gray-600'}`}>
                      {formatDZD(p.advance_deducted)}
                    </td>
                    <td className="px-2.5 py-3 text-gray-600 text-sm font-medium truncate max-w-[200px]">{p.note || '—'}</td>
                    <td className="px-2.5 py-3 text-gray-600 text-sm font-medium">{p.paid_by_name || '—'}</td>
                    <td className="px-2.5 py-3 text-center">
                      {p.is_voided ? (
                        <span className="inline-flex rounded-full bg-gray-200 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-gray-600 shadow-sm" title={p.void_reason || ''}><Ban size={10} className="mr-1"/> {t('ledger.void')}</span>
                      ) : (
                        <span className="inline-flex rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-emerald-700 shadow-sm"><CheckCircle2 size={10} className="mr-1"/> {t('inv.paid')}</span>
                      )}
                    </td>
                    <td className="px-2.5 py-3 text-right">
                      {!p.is_voided && (
                        <button
                          onClick={() => setVoidTarget(p)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-600 hover:text-white transition-colors shadow-sm"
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
      </div>

      {/* MODALS */}
      {payTarget && (
        <RecordPaymentModal
          target={payTarget}
          month={month}
          onClose={() => setPayTarget(null)}
          onDone={(msg) => { setPayTarget(null); flash(msg); afterChange(); }}
        />
      )}
      {adjustTarget && (
        <AdjustmentsModal
          target={adjustTarget}
          month={month}
          defaultAbsencePenalty={Number(data.settings?.absence_day_penalty) || 0}
          onClose={() => setAdjustTarget(null)}
          onDone={(msg) => { setAdjustTarget(null); if (msg) flash(msg); afterChange(); }}
        />
      )}
      {advanceTarget && (
        <StaffAdvanceModal
          target={advanceTarget}
          month={month}
          onClose={() => setAdvanceTarget(null)}
          onDone={(msg) => { setAdvanceTarget(null); flash(msg); afterChange(); }}
        />
      )}
      {voidTarget && (
        <VoidPaymentModal
          payment={voidTarget}
          onClose={() => setVoidTarget(null)}
          onDone={() => { setVoidTarget(null); flash(t('payroll.payment_voided')); afterChange(); }}
        />
      )}
    </div>
  );
}

function Kpi({ label, value, icon: Icon, color, bg, border }) {
  return (
    <div className={`p-5 rounded-3xl shadow-sm border ${border} ${bg} relative overflow-hidden flex items-center justify-between`}>
      <Icon size={80} className={`absolute -right-4 -bottom-4 opacity-10 ${color} pointer-events-none`} />
      <div className="relative z-10 w-full">
        <p className="text-[10px] font-black uppercase tracking-wider text-gray-500 mb-1">{label}</p>
        <p className={`text-3xl font-black ${color} tracking-tight truncate`}>{value}</p>
      </div>
    </div>
  );
}

// Ensure Modals match the design language
function RecordPaymentModal({ target, month, onClose, onDone }) {
  const { t } = useLanguage();
  const [extraAmount, setExtraAmount] = useState('');
  const extraNum = useMemo(() => {
    const v = Number(extraAmount);
    return Number.isFinite(v) && v > 0 ? round2(v) : 0;
  }, [extraAmount]);

  const effectiveRemaining = round2((target.remaining_salary || 0) + extraNum);
  const effectiveDeductible = round2(Math.min(Math.max(target.outstanding_advance || 0, 0), effectiveRemaining));
  const canDeduct = effectiveDeductible > 0;

  const [deduct, setDeduct] = useState(target.advance_deductible > 0);
  const maxCash = round2(Math.max(effectiveRemaining - (deduct ? effectiveDeductible : 0), 0));
  const [amount, setAmount] = useState(String(maxCash));
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [registerBalance, setRegisterBalance] = useState(null);
  const isStaff = target.kind === 'staff';
  const [fromRegister, setFromRegister] = useState(true);
  
  const insuranceDue = round2(target.insurance_remaining || 0);
  const [includeInsurance, setIncludeInsurance] = useState(insuranceDue > 0);
  const totalRegisterOutflow = round2((Number(amount) || 0) + (includeInsurance ? insuranceDue : 0));

  const [stores, setStores] = useState([]);
  const [storeId, setStoreId] = useState('');

  useEffect(() => {
    if (!isStaff) return;
    api.get('/stores')
      .then((r) => {
        const d = r.data?.data;
        const list = Array.isArray(d) ? d : (d?.items || []);
        setStores(list.filter((st) => st.is_active !== false));
      })
      .catch(() => setError(t('payroll.err_load_registers')));
  }, [isStaff, t]);

  const handleExtraChange = (val) => {
    setExtraAmount(val);
    const ex = Number(val);
    const validEx = Number.isFinite(ex) && ex > 0 ? round2(ex) : 0;
    const effRem = round2((target.remaining_salary || 0) + validEx);
    const effDed = deduct ? round2(Math.min(Math.max(target.outstanding_advance || 0, 0), effRem)) : 0;
    setAmount(String(round2(Math.max(effRem - effDed, 0))));
    setError('');
    setRegisterBalance(null);
  };

  const toggleDeduct = (checked) => {
    setDeduct(checked);
    const effDed = checked ? effectiveDeductible : 0;
    setAmount(String(round2(Math.max(effectiveRemaining - effDed, 0))));
    setError('');
    setRegisterBalance(null);
  };

  const submit = async (e) => {
    e.preventDefault();
    const raw = String(amount).trim();
    if (!AMOUNT_RE.test(raw) || Number(raw) < 0.01) { setError(t('payroll.err_valid_amount', 'Valid amount required.')); return; }
    if (extraAmount && (!AMOUNT_RE.test(String(extraAmount).trim()) || Number(extraAmount) < 0)) {
      setError(t('payroll.err_valid_amount', 'Valid extra amount required.'));
      return;
    }
    if (Number(raw) > maxCash + 0.001) { setError(`Cannot pay more than remaining balance: ${formatDZD(maxCash)}`); return; }
    if (isStaff && fromRegister && !storeId) { setError(t('payroll.select_register_err')); return; }

    setSubmitting(true); setError(''); setRegisterBalance(null);
    try {
      const r = await moneyPost('/advances/salary/payments', {
        ...(isStaff ? { staff_id: target.staff_id } : { cashier_id: target.cashier_id }),
        month,
        amount: Number(raw),
        extra_amount: extraNum > 0 ? extraNum : undefined,
        deduct_advance: deduct,
        include_insurance: includeInsurance,
        pay_from_register: fromRegister,
        store_id: isStaff && fromRegister ? Number(storeId) : undefined,
        note: note.trim() || undefined,
      });
      const d = r.data.data;
      onDone(`Payment of ${formatDZD(d.amount)} processed successfully.`);
    } catch (err) {
      const body = err.response?.data || {};
      if (body.code === 'INSUFFICIENT_REGISTER_CASH') {
        setRegisterBalance(Number(body.current_balance) || 0);
        setError(t('payroll.insufficient_cash_err'));
      } else {
        setError(body.message || 'Payment failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 text-start">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200 my-8 flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 p-6 sticky top-0 z-10 shrink-0">
          <h3 className="font-black text-xl text-gray-900 flex items-center gap-2">
            <HandCoins className="text-blue-600" size={24} /> Disburse Payment
          </h3>
          <button onClick={() => !submitting && onClose()} className="text-gray-400 hover:text-gray-900 bg-white border border-gray-200 p-1.5 rounded-full shadow-sm transition-colors"><X size={20} /></button>
        </div>

        <form onSubmit={submit} className="p-8 space-y-6 overflow-y-auto flex-1 custom-scrollbar">
          
          {/* Header Card */}
          <div className="rounded-2xl bg-gray-50 p-5 border border-gray-200">
            <div className="font-black text-xl text-gray-900">{target.cashier_name}</div>
            <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mt-0.5">Payroll Month: {month}</div>
            
            <div className="mt-4 pt-4 border-t border-gray-200 space-y-2">
              <div className="flex justify-between items-center text-sm font-bold text-gray-700"><span>{t('payroll.net_pay_base')}</span> <span>{formatDZD(target.total_salary)}</span></div>
              {extraNum > 0 && <div className="flex justify-between items-center text-sm font-bold text-emerald-600"><span>{t('payroll.extra_admin_bonus')}</span> <span>+{formatDZD(extraNum)}</span></div>}
              <div className="flex justify-between items-center text-sm font-bold text-gray-500"><span>{t('payroll.already_paid')}</span> <span>-{formatDZD(target.amount_paid + target.advance_deducted)}</span></div>
              <div className="flex justify-between items-center text-lg font-black text-red-600 pt-2 border-t border-gray-200 border-dashed"><span>{t('payroll.remaining_balance')}</span> <span>{formatDZD(effectiveRemaining)}</span></div>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700 flex items-start gap-3">
              <AlertCircle size={20} className="shrink-0 mt-0.5" />
              <div>
                {error}
                {registerBalance !== null && <div className="mt-1 font-black text-red-900 text-xs bg-red-100/50 p-1 rounded">Register Float: {formatDZD(registerBalance)}</div>}
              </div>
            </div>
          )}

          {/* Admin Bonus */}
          <div>
            <label className={labelCls}>{t('payroll.add_extra_bonus')}</label>
            <input type="number" min="0" step="0.01" value={extraAmount} onChange={(e) => handleExtraChange(e.target.value)} className={inputCls} placeholder="0.00" />
          </div>

          {/* Toggles */}
          <div className="space-y-3 pt-2">
            {canDeduct && (
              <label className="flex items-center justify-between p-4 rounded-xl border border-orange-200 bg-orange-50 cursor-pointer">
                <div>
                  <span className="block text-sm font-bold text-orange-900">{t('payroll.deduct_advance')}</span>
                  <span className="block text-xs font-medium text-orange-700">Recovers {formatDZD(effectiveDeductible)} from payout.</span>
                </div>
                <input type="checkbox" checked={deduct} onChange={(e) => toggleDeduct(e.target.checked)} className="w-5 h-5 rounded border-orange-300 text-orange-600 focus:ring-orange-500" />
              </label>
            )}

            {insuranceDue > 0 && (
              <label className="flex items-center justify-between p-4 rounded-xl border border-indigo-200 bg-indigo-50 cursor-pointer">
                <div>
                  <span className="block text-sm font-bold text-indigo-900">{t('payroll.process_insurance')}</span>
                  <span className="block text-xs font-medium text-indigo-700">Withdraws {formatDZD(insuranceDue)} alongside payment.</span>
                </div>
                <input type="checkbox" checked={includeInsurance} onChange={(e) => { setIncludeInsurance(e.target.checked); setError(''); setRegisterBalance(null); }} className="w-5 h-5 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500" />
              </label>
            )}

            <label className="flex items-center justify-between p-4 rounded-xl border border-gray-200 bg-gray-50 cursor-pointer">
              <div>
                <span className="block text-sm font-bold text-gray-900">{t('payroll.withdraw_register')}</span>
                <span className="block text-xs font-medium text-gray-500">{t('payroll.deduct_drawer_hint')}</span>
              </div>
              <input type="checkbox" checked={fromRegister} onChange={(e) => { setFromRegister(e.target.checked); setError(''); setRegisterBalance(null); }} className="w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
            </label>
          </div>

          {isStaff && fromRegister && (
            <div>
              <label className={labelCls}>{t('payroll.source_register')}</label>
              <select required value={storeId} onChange={(e) => { setStoreId(e.target.value); setRegisterBalance(null); setError(''); }} className={inputCls}>
                <option value="">{t('common.choose_store')}</option>
                {stores.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
              </select>
            </div>
          )}

          <div className="bg-blue-50 border border-blue-200 p-5 rounded-2xl">
            <label className="block text-xs font-black text-blue-700 uppercase tracking-wider mb-2">{t('payroll.final_disbursed')}</label>
            <input
              type="number" required min="0.01" max={maxCash || undefined} step="0.01" autoFocus
              value={amount} onChange={(e) => { setAmount(e.target.value); setRegisterBalance(null); }}
              className="w-full rounded-xl border-2 border-blue-300 px-4 py-3 text-2xl font-black text-blue-900 outline-none focus:border-blue-600"
            />
            <p className="mt-2 text-[10px] font-bold text-blue-500 uppercase tracking-wider">Max Cash Allowed: {formatDZD(maxCash)}</p>
          </div>

          {fromRegister && includeInsurance && insuranceDue > 0 && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-xs font-bold space-y-1.5 shadow-sm">
              <div className="flex justify-between text-indigo-900"><span>{t('payroll.employee_payout')}</span> <span>{formatDZD(Number(amount) || 0)}</span></div>
              <div className="flex justify-between text-indigo-700"><span>{t('payroll.insurance_escrow')}</span> <span>+{formatDZD(insuranceDue)}</span></div>
              <div className="flex justify-between pt-2 mt-1 border-t border-indigo-200 text-sm font-black text-indigo-950">
                <span>{t('payroll.total_drawer_drop')}</span> <span>{formatDZD(totalRegisterOutflow)}</span>
              </div>
            </div>
          )}

          <div>
            <label className={labelCls}>{t('common.notes_optional')}</label>
            <input type="text" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder={t('payroll.ref_placeholder')} />
          </div>

          <div className="flex justify-end gap-3 pt-6 pb-2 sticky bottom-0 bg-white border-t border-gray-100">
            <button type="button" onClick={onClose} disabled={submitting} className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 shadow-sm transition-colors">{t('common.cancel')}</button>
            <button type="submit" disabled={submitting} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-8 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50 shadow-sm transition-all active:scale-95 w-full sm:w-auto">
              {submitting ? <RefreshCw size={18} className="animate-spin" /> : <CheckCircle2 size={18} />} 
              {submitting ? 'Processing...' : 'Disburse Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AdjustmentsModal({ target, month, defaultAbsencePenalty, onClose, onDone }) {
  const { t } = useLanguage();
  const isStaff = target.kind === 'staff';
  const [kind, setKind] = useState('absence');
  const [days, setDays] = useState('1');
  const [absenceDate, setAbsenceDate] = useState(todayStr());
  const [amount, setAmount] = useState(defaultAbsencePenalty > 0 ? String(defaultAbsencePenalty) : '');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleKindChange = (newKind) => {
    setKind(newKind);
    setError('');
    if (newKind === 'absence') {
      const d = Number(days) || 1;
      setAmount(defaultAbsencePenalty > 0 ? String(round2(d * defaultAbsencePenalty)) : '');
    } else if (newKind === 'day_off') {
      setAmount('0');
    } else {
      setAmount('');
    }
  };

  const handleDaysChange = (val) => {
    setDays(val);
    const d = Number(val);
    if (Number.isFinite(d) && d > 0 && defaultAbsencePenalty > 0) {
      setAmount(String(round2(d * defaultAbsencePenalty)));
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const rawAmount = String(amount).trim();
    if (kind !== 'day_off' && (!AMOUNT_RE.test(rawAmount) || Number(rawAmount) < 0.01)) { setError(t('validation.valid_amount_required')); return; }
    setSubmitting(true); setError('');
    try {
      await api.post('/advances/salary/adjustments', {
        ...(isStaff ? { staff_id: target.staff_id } : { cashier_id: target.cashier_id }),
        month,
        kind,
        days: (kind === 'absence' || kind === 'day_off') ? Number(days) : undefined,
        absence_date: (kind === 'absence' || kind === 'day_off') ? absenceDate : undefined,
        amount: kind === 'day_off' ? 0 : Number(rawAmount),
        note: note.trim() || (kind === 'day_off' ? 'Bonus / Excused Day Off' : undefined),
      });
      onDone('Adjustment logged successfully.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to log adjustment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVoidAdjustment = async (adj) => {
    const reason = window.prompt("Reason for voiding adjustment:");
    if (!reason || !reason.trim()) return;
    setSubmitting(true); setError('');
    try {
      await api.post(`/advances/salary/adjustments/${adj.id}/void`, { reason: reason.trim() });
      onDone('Adjustment voided.');
    } catch (err) {
      setError(err.response?.data?.message || 'Void failed.');
      setSubmitting(false);
    }
  };

  const existing = Array.isArray(target.adjustments) ? target.adjustments : [];

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 text-start">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 p-6 sticky top-0">
          <h3 className="font-black text-xl text-gray-900 flex items-center gap-2">
            <SlidersHorizontal className="text-blue-600" size={24} /> Modifiers & Penalties
          </h3>
          <button onClick={() => !submitting && onClose()} className="text-gray-400 hover:text-gray-900 bg-white border border-gray-200 p-1.5 rounded-full shadow-sm"><X size={20} /></button>
        </div>

        <div className="p-8 overflow-y-auto space-y-6">
          <div className="rounded-2xl bg-gray-50 border border-gray-200 p-5">
            <div className="text-[10px] font-black uppercase text-gray-500 tracking-wider mb-1">{month}</div>
            <div className="font-black text-lg text-gray-900 mb-2">{target.cashier_name}</div>
            <div className="text-sm font-bold text-blue-700 bg-blue-50 inline-block px-3 py-1 rounded-lg border border-blue-200">Current Net Pay: {formatDZD(target.total_salary)}</div>
          </div>

          {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">{error}</div>}

          <form onSubmit={submit} className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-gray-50 p-2 rounded-2xl border border-gray-200">
              <button type="button" onClick={() => handleKindChange('absence')} className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 py-3 text-xs font-bold transition-all ${kind === 'absence' ? 'border-red-500 bg-red-50 text-red-800 shadow-sm' : 'border-transparent text-gray-500 hover:bg-white'}`}>
                <CalendarX size={18} /> Absence
              </button>
              <button type="button" onClick={() => handleKindChange('day_off')} className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 py-3 text-xs font-bold transition-all ${kind === 'day_off' ? 'border-indigo-500 bg-indigo-50 text-indigo-800 shadow-sm' : 'border-transparent text-gray-500 hover:bg-white'}`}>
                <CalendarX size={18} /> Bonus Day Off
              </button>
              <button type="button" onClick={() => handleKindChange('bonus')} className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 py-3 text-xs font-bold transition-all ${kind === 'bonus' ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-sm' : 'border-transparent text-gray-500 hover:bg-white'}`}>
                <PlusCircle size={18} /> Bonus
              </button>
              <button type="button" onClick={() => handleKindChange('penalty')} className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 py-3 text-xs font-bold transition-all ${kind === 'penalty' ? 'border-orange-500 bg-orange-50 text-orange-800 shadow-sm' : 'border-transparent text-gray-500 hover:bg-white'}`}>
                <MinusCircle size={18} /> Penalty
              </button>
            </div>

            {(kind === 'absence' || kind === 'day_off') && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>{kind === 'day_off' ? 'Days Off *' : 'Days Absent *'}</label>
                  <input type="number" required min="0.5" max="31" step="0.5" value={days} onChange={(e) => handleDaysChange(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>{t('inv.date')}</label>
                  <input type="date" value={absenceDate} onChange={(e) => setAbsenceDate(e.target.value)} className={inputCls} />
                </div>
              </div>
            )}

            {kind === 'day_off' ? (
              <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3.5 text-xs font-semibold text-indigo-800">
                Grants an excused Bonus Day Off on this date: the cashier receives <b>0 DA</b> clock-in bonus and <b>0 DA</b> absence penalty.
              </div>
            ) : (
              <div>
                <label className={labelCls}>{t('payroll.modifier_amount')}</label>
                <input type="number" required min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputCls} font-black text-lg ${kind === 'bonus' ? 'text-emerald-700' : 'text-red-700'}`} placeholder="0.00" />
              </div>
            )}

            <div>
              <label className={labelCls}>{t('common.notes_optional')}</label>
              <input type="text" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder={t('common.explanation_placeholder')} />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button type="submit" disabled={submitting} className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-bold text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-all active:scale-95 shadow-sm">
                <CheckCircle2 size={18} /> {submitting ? 'Applying...' : 'Apply Modifier'}
              </button>
            </div>
          </form>

          {existing.length > 0 && (
            <div className="pt-6 border-t border-gray-100">
              <h4 className="text-[10px] font-black uppercase tracking-wider text-gray-400 mb-3">{t('payroll.applied_modifiers')}</h4>
              <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar pr-2">
                {existing.map((adj) => (
                  <div key={adj.id} className={`flex items-center justify-between rounded-xl border p-3 text-sm shadow-sm ${adj.is_voided ? 'bg-gray-50/50 opacity-60 border-gray-200' : 'bg-white border-gray-200'}`}>
                    <div>
                      <span className={`font-black ${adj.is_voided ? 'line-through text-gray-400' : adj.kind === 'bonus' ? 'text-emerald-600' : adj.kind === 'day_off' ? 'text-indigo-700' : 'text-red-600'}`}>
                        {adj.kind === 'bonus' ? `+${formatDZD(adj.amount)}` : adj.kind === 'day_off' ? '0 DA (Excused)' : `-${formatDZD(adj.amount)}`}
                      </span>
                      <span className="ml-2 text-gray-800 font-bold text-xs uppercase tracking-wider">
                        {adj.kind === 'absence' ? `Absence (${adj.days}d)` : adj.kind === 'day_off' ? `Bonus Day Off (${adj.absence_date || ''})` : adj.kind}
                      </span>
                      {adj.note && <div className="text-[10px] font-medium text-gray-500 mt-1">{adj.note}</div>}
                    </div>
                    {!adj.is_voided && (
                      <button type="button" onClick={() => handleVoidAdjustment(adj)} className="p-2 text-red-500 hover:text-white hover:bg-red-500 rounded-lg transition-colors" title={t('payroll.void_modifier')}>
                        <Ban size={16} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StaffAdvanceModal({ target, month, onClose, onDone }) {
  const { t } = useLanguage();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    const raw = String(amount).trim();
    if (!AMOUNT_RE.test(raw) || Number(raw) < 0.01) { setError(t('validation.valid_amount_required')); return; }
    setSubmitting(true); setError('');
    try {
      await moneyPost('/advances/staff/advance', {
        staff_id: target.staff_id, amount: Number(raw), month, note: note.trim() || undefined,
      });
      onDone(`Advance of ${formatDZD(Number(raw))} logged for ${target.cashier_name}.`);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to log advance.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 text-start">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 p-6">
          <h3 className="font-black text-xl text-gray-900 flex items-center gap-2">
            <ArrowUpCircle className="text-orange-600" size={24} /> Log Staff Advance
          </h3>
          <button onClick={() => !submitting && onClose()} className="text-gray-400 hover:text-gray-900 bg-white border border-gray-200 p-1.5 rounded-full shadow-sm"><X size={20} /></button>
        </div>
        <form onSubmit={submit} className="p-8 space-y-6">
          <div className="rounded-2xl bg-orange-50 p-4 border border-orange-200 text-center">
            <div className="font-bold text-orange-900 text-lg">{target.cashier_name}</div>
            <div className="text-[10px] font-black uppercase text-orange-700/60 tracking-wider mt-1">Deductible in {month}</div>
          </div>
          {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-700">{error}</div>}
          
          <div>
            <label className={labelCls}>{t('common.amount_dzd_req')}</label>
            <input type="number" required min="0.01" step="0.01" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputCls} font-black text-lg text-orange-700 focus:border-orange-500`} placeholder="0.00" />
          </div>
          
          <div>
            <label className={labelCls}>{t('common.notes_optional')}</label>
            <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className={`${inputCls} resize-none`} placeholder={t('payroll.advance_reason_placeholder')} />
          </div>
          
          <div className="flex justify-end pt-2">
            <button type="submit" disabled={submitting} className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-bold text-white bg-orange-600 rounded-xl hover:bg-orange-700 disabled:opacity-50 transition-all active:scale-95 shadow-sm">
              <CheckCircle2 size={18} /> {submitting ? 'Saving...' : 'Log Advance'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function VoidPaymentModal({ payment, onClose, onDone }) {
  const { t } = useLanguage();
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 1 || trimmed.length > 500) { setError(t('validation.void_reason_required')); return; }
    setSubmitting(true); setError('');
    try {
      await api.post(`/advances/salary/payments/${payment.id}/void`, { reason: trimmed });
      onDone();
    } catch (err) {
      setError(err.response?.data?.message || 'Void failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 text-start">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between border-b border-gray-100 bg-red-50 p-6">
          <h3 className="font-black text-xl text-red-900 flex items-center gap-2"><AlertTriangle size={20} className="text-red-600"/> {t('payroll.void_payment')}</h3>
          <button onClick={() => !submitting && onClose()} className="text-red-400 hover:text-red-900 bg-white border border-red-200 p-1.5 rounded-full shadow-sm"><X size={20} /></button>
        </div>
        
        <form onSubmit={submit} className="p-8 space-y-6">
          <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200 space-y-2">
            <div className="flex justify-between items-center"><span className="text-[10px] font-black uppercase text-gray-500 tracking-wider">{t('payroll.employee')}</span> <span className="font-bold text-gray-900 text-sm">{payment.cashier_name}</span></div>
            <div className="flex justify-between items-center"><span className="text-[10px] font-black uppercase text-gray-500 tracking-wider">{t('payroll.cash_paid')}</span> <span className="font-black text-gray-900">{formatDZD(payment.amount)}</span></div>
            {payment.advance_deducted > 0 && <div className="flex justify-between items-center"><span className="text-[10px] font-black uppercase text-gray-500 tracking-wider">{t('payroll.advance_ded_short')}</span> <span className="font-bold text-orange-600">{formatDZD(payment.advance_deducted)}</span></div>}
          </div>
          
          <p className="text-xs font-bold text-gray-500 leading-relaxed bg-amber-50 p-3 rounded-xl border border-amber-100 text-amber-900">
            {payment.paid_from_register ? 'This will restore the cash to the register.' : 'This void does not affect physical registers.'}
            {payment.advance_deducted > 0 && ' Deducted advances will be owed again.'}
          </p>

          {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-700">{error}</div>}
          
          <div>
            <label className={labelCls}>{t('common.reason_voiding_req')}</label>
            <textarea
              rows={3} maxLength={500} required autoFocus value={reason} onChange={(e) => setReason(e.target.value)}
              className={`${inputCls} resize-none focus:border-red-500 focus:ring-red-500`}
              placeholder={t('common.provide_reason')}
            />
          </div>
          
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} disabled={submitting} className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 shadow-sm transition-colors">{t('common.cancel')}</button>
            <button type="submit" disabled={submitting || !reason.trim()} className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-bold text-white bg-red-600 rounded-xl hover:bg-red-700 disabled:opacity-50 transition-all active:scale-95 shadow-sm">
              <Ban size={16} /> {submitting ? 'Voiding...' : 'Confirm Void'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

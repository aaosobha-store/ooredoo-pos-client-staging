import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useEffectEvent, useState, useEffect } from 'react';
import api from '../../api/axios';
import { useLanguage } from '../../context/LanguageContext';
import { 
  Wallet, Coins, Gift, Building2, PlusCircle, RefreshCw, X, 
  CheckCircle2, ArrowRightLeft, ShieldCheck, AlertTriangle, 
  FileEdit, Landmark, TrendingUp, TrendingDown, Activity
} from 'lucide-react';
import ManualLedgerHistory from './ManualLedgerHistory';

const inputCls = 'w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-white';
const labelCls = 'block text-[10px] font-black text-gray-500 mb-1.5 uppercase tracking-wider';

export default function CashManagement() {
  const { t } = useLanguage();
  const [globalPool, setGlobalPool] = useState({ balance: 0, bonus: 0, points: 0 });
  const [auditData, setAuditData] = useState(null);
  
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  
  const [activeModal, setActiveModal] = useState(null); // 'pool' or 'convert'
  const [formData, setFormData] = useState({ amount: '', actionType: 'RECHARGE', note: '' });
  const [ledgerRange, setLedgerRange] = useState(() => {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    return { from: `${today.slice(0, 7)}-01`, to: today };
  });
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pageError, setPageError] = useState('');
  const [pageSuccess, setPageSuccess] = useState('');


  const flashMessage = (type, msg) => {
    if (type === 'error') {
      setPageError(msg);
      setTimeout(() => setPageError(''), 5000);
    } else {
      setPageSuccess(msg);
      setTimeout(() => setPageSuccess(''), 5000);
    }
  };

  const fetchFinancials = async () => {
    try {
      setIsLoading(true);
      const [poolRes, auditRes] = await Promise.all([
        api.get('/finances/pool').catch(() => ({ data: { data: { balance: 0, bonus: 0, points: 0 } } })),
        api.get('/finances/reconciliation/today').catch(() => ({ data: { data: null } }))
      ]);
      setGlobalPool(poolRes.data.data);
      setAuditData(auditRes.data.data);
    } catch (err) { console.error(err); } 
    finally { setIsLoading(false); }
  };

  const onFetchFinancials = useEffectEvent(fetchFinancials);
  useEffect(() => scheduleLoad(() => onFetchFinancials()), []);
  const handleSyncOoredoo = async () => {
    setIsSyncing(true);
    setPageError('');
    setPageSuccess('');
    try {
      await api.post('/finances/pool/sync');
      flashMessage('success', 'Ooredoo balances synced successfully.');
      fetchFinancials();
    } catch (err) { 
      flashMessage('error', err.response?.data?.message || t('common.action_failed')); 
    } 
    finally { setIsSyncing(false); }
  };

  const executeConvert = async () => {
    setIsConverting(true);
    setPageError('');
    setPageSuccess('');
    try {
      const res = await api.post('/finances/pool/convert/ussd');
      flashMessage('success', `Success! ${res.data.data.pointsConverted} points were converted into ${res.data.data.dzdAdded} DZD.`);
      setActiveModal(null);
      fetchFinancials();
    } catch (err) { 
      flashMessage('error', err.response?.data?.message || t('common.action_failed'));
      setActiveModal(null);
    } 
    finally { setIsConverting(false); }
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setPageError('');
    setPageSuccess('');
    try {
      if (activeModal === 'pool') {
        await api.put('/finances/pool', {
          amount: Number(formData.amount), actionType: formData.actionType, note: formData.note
        });
      }
      flashMessage('success', 'Manual activity recorded successfully.');
      setActiveModal(null);
      fetchFinancials();
    } catch (err) { 
      flashMessage('error', err.response?.data?.message || t('common.action_failed')); 
    } 
    finally { setIsSubmitting(false); }
  };

  const formatDZD = (amount) => new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 2 }).format(amount || 0);

  if (isLoading) return <div className="p-12 flex justify-center"><RefreshCw className="animate-spin text-blue-600" size={32} /></div>;

  return (
    <div className="space-y-6 relative pb-12 text-start">
      
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2 tracking-tight">
            <Landmark className="text-blue-600" /> {t('finance.true_balances', 'Financial Overview')}
          </h1>
          <p className="text-sm text-gray-500 font-medium mt-1">{t('cash.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button onClick={handleSyncOoredoo} disabled={isSyncing} className="flex-1 sm:flex-none flex items-center justify-center gap-2 text-sm font-bold text-gray-700 bg-white border border-gray-300 px-4 py-2.5 rounded-xl hover:bg-gray-50 shadow-sm transition-colors disabled:opacity-50">
            <RefreshCw size={16} className={isSyncing ? "animate-spin text-blue-600" : ""} /> {isSyncing ? t('common.loading') : t('finance.sync_ooredoo', 'Sync Ooredoo')}
          </button>
          <button onClick={() => setActiveModal('convert')} disabled={isConverting} className="flex-1 sm:flex-none flex items-center justify-center gap-2 text-sm font-bold text-purple-700 bg-purple-50 border border-purple-200 px-4 py-2.5 rounded-xl hover:bg-purple-100 shadow-sm transition-colors disabled:opacity-50">
            <ArrowRightLeft size={16} className={isConverting ? "animate-pulse" : ""} /> {isConverting ? t('common.loading') : t('finance.convert_ussd', 'Convert *582#')}
          </button>
          <button onClick={() => { setFormData({ amount: '', actionType: 'RECHARGE', note: '' }); setActiveModal('pool'); }} className="flex-1 sm:flex-none flex items-center justify-center gap-2 text-sm font-bold text-white bg-blue-600 px-5 py-2.5 rounded-xl hover:bg-blue-700 shadow-sm transition-all active:scale-95">
            <PlusCircle size={16} /> {t('finance.add_recharge', 'Log Activity')}
          </button>
        </div>
      </div>

      {/* FEEDBACK BANNERS */}
      {pageError && (
        <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-sm font-bold flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <AlertTriangle size={18} /> {pageError}
        </div>
      )}
      {pageSuccess && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 text-sm font-bold flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 size={18} /> {pageSuccess}
        </div>
      )}

      {/* KPI DASHBOARD */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-200 border-l-4 border-l-blue-500 relative overflow-hidden">
          <Building2 size={80} className="absolute -right-4 -bottom-4 text-blue-50 opacity-50 pointer-events-none" />
          <div className="relative z-10">
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1.5"><Wallet size={14} className="text-blue-500"/> {t('finance.main_balance')}</p>
            <p className="text-3xl font-black text-gray-900">{formatDZD(globalPool.balance)}</p>
          </div>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-200 border-l-4 border-l-orange-500 relative overflow-hidden">
          <Gift size={80} className="absolute -right-4 -bottom-4 text-orange-50 opacity-50 pointer-events-none" />
          <div className="relative z-10">
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1.5"><Gift size={14} className="text-orange-500"/> {t('finance.bonus_balance')}</p>
            <p className="text-3xl font-black text-gray-900">{formatDZD(globalPool.bonus)}</p>
          </div>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-200 border-l-4 border-l-purple-500 relative overflow-hidden">
          <Coins size={80} className="absolute -right-4 -bottom-4 text-purple-50 opacity-50 pointer-events-none" />
          <div className="relative z-10">
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1.5"><Coins size={14} className="text-purple-500"/> {t('finance.loyalty_points')}</p>
            <p className="text-3xl font-black text-gray-900">{globalPool.points}</p>
          </div>
        </div>
      </div>

      {/* RECONCILIATION AUDIT */}
      {!auditData ? (
        <div className="bg-red-50 text-red-700 p-4 rounded-xl border border-red-200 text-sm font-bold flex items-center gap-2 animate-in fade-in">
          <AlertTriangle size={18} /> {t('common.action_failed', 'Failed to load reconciliation data.')}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 animate-in slide-in-from-bottom-4 duration-300">
          
          {/* Daily Manual Ledger Summaries */}
          <div className="xl:col-span-1 space-y-4">
            <div className="bg-white border border-gray-200 p-5 rounded-3xl shadow-sm">
              <h4 className="text-[10px] font-black text-gray-500 uppercase tracking-wider mb-4 flex items-center gap-1.5 border-b border-gray-100 pb-2">
                <FileEdit size={14} className="text-gray-400"/> Daily Manual Activity
              </h4>
              <div className="space-y-3">
                <div className="flex justify-between items-center bg-gray-50/50 p-3 rounded-xl border border-gray-100">
                  <span className="text-xs font-bold text-gray-700">{t('finance.total_recharges')}</span>
                  <span className="font-black text-blue-700">{auditData.activity.manual_recharges > 0 ? '+' : ''}{formatDZD(auditData.activity.manual_recharges)}</span>
                </div>
                <div className="flex justify-between items-center bg-gray-50/50 p-3 rounded-xl border border-gray-100">
                  <span className="text-xs font-bold text-gray-700">{t('finance.total_rewards')}</span>
                  <span className="font-black text-purple-700">{auditData.activity.manual_rewards > 0 ? '+' : ''}{auditData.activity.manual_rewards} pts</span>
                </div>
                {auditData.activity.manual_adjustments_balance !== 0 && (
                  <div className="flex justify-between items-center bg-gray-50/50 p-3 rounded-xl border border-gray-100">
                    <span className="text-xs font-bold text-gray-700">{t('finance.total_adjustments_bal')}</span>
                    <span className={`font-black ${auditData.activity.manual_adjustments_balance > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                      {auditData.activity.manual_adjustments_balance > 0 ? '+' : ''}{formatDZD(auditData.activity.manual_adjustments_balance)}
                    </span>
                  </div>
                )}
                {auditData.activity.manual_adjustments_points !== 0 && (
                  <div className="flex justify-between items-center bg-gray-50/50 p-3 rounded-xl border border-gray-100">
                    <span className="text-xs font-bold text-gray-700">{t('finance.total_adjustments_pts')}</span>
                    <span className={`font-black ${auditData.activity.manual_adjustments_points > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                      {auditData.activity.manual_adjustments_points > 0 ? '+' : ''}{auditData.activity.manual_adjustments_points} pts
                    </span>
                  </div>
                )}
              </div>
              <p className="text-[10px] text-gray-400 mt-4 font-bold leading-tight">
                {t('finance.not_fake_hint', 'These values represent manual entries to correct the audit trail.')}
              </p>
            </div>
          </div>

          {/* Core Reconciliation Engine */}
          <div className="xl:col-span-2 bg-gray-900 rounded-3xl shadow-xl border border-gray-800 overflow-hidden flex flex-col">
            <div className="bg-gray-950 px-6 py-4 flex items-center justify-between border-b border-gray-800">
              <h3 className="text-white font-black flex items-center gap-2"><ShieldCheck size={20} className="text-emerald-400"/> {t('finance.reconciliation_audit')}</h3>
              <span className="text-[10px] font-bold uppercase tracking-widest text-gray-500 bg-gray-900 px-3 py-1 rounded-full border border-gray-800">{t('cash.started_0600')}</span>
            </div>
            
            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-8 flex-1">
              
              {/* Points Audit */}
              <div className="space-y-4">
                <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-800 pb-2">{t('finance.points_calculator')}</h4>
                <div className="space-y-2.5 text-sm font-medium text-gray-300">
                  <div className="flex justify-between"><span>{t('finance.opening_points')}</span> <span className="font-mono text-white">{auditData.opening.points}</span></div>
                  <div className="flex justify-between text-emerald-400"><span>+ {t('finance.collected_sims')}</span> <span className="font-mono">+{auditData.activity.sim_points_earned}</span></div>
                  <div className="flex justify-between text-blue-400"><span>{t('finance.manual_rewards_deductions')}</span> <span className="font-mono">{auditData.activity.manual_rewards > 0 ? '+' : ''}{auditData.activity.manual_rewards}</span></div>
                  <div className="flex justify-between text-orange-400"><span>{t('finance.total_adjustments_pts')}</span> <span className="font-mono">{auditData.activity.manual_adjustments_points > 0 ? '+' : ''}{auditData.activity.manual_adjustments_points}</span></div>
                  <div className="flex justify-between text-red-400"><span>- {t('finance.converted_ussd')}</span> <span className="font-mono">-{auditData.activity.points_converted}</span></div>
                </div>
                
                <div className="pt-4 border-t border-gray-800 grid grid-cols-2 gap-3">
                  <div className="bg-gray-800/50 p-3 rounded-xl text-center border border-gray-700/50">
                    <div className="text-[9px] uppercase font-black tracking-wider text-gray-400 mb-1">{t('finance.expected_result')}</div>
                    <div className="text-xl font-black text-white">{auditData.audit.points.expected}</div>
                  </div>
                  <div className={`p-3 rounded-xl text-center border ${auditData.audit.points.discrepancy === 0 ? 'bg-emerald-900/20 border-emerald-500/30' : 'bg-red-900/20 border-red-500/30'}`}>
                    <div className="text-[9px] uppercase font-black tracking-wider text-gray-400 mb-1">{t('finance.discrepancy')}</div>
                    <div className={`text-xl font-black ${auditData.audit.points.discrepancy === 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      {auditData.audit.points.discrepancy}
                    </div>
                  </div>
                </div>
              </div>

              {/* Solde Audit */}
              <div className="space-y-4">
                <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-800 pb-2">{t('finance.solde_calculator')}</h4>
                <div className="space-y-2.5 text-sm font-medium text-gray-300">
                  <div className="flex justify-between"><span>{t('finance.opening_solde')}</span> <span className="font-mono text-white">{formatDZD(auditData.opening.solde_total)}</span></div>
                  <div className="flex justify-between text-blue-400"><span>{t('finance.manual_recharges_deductions')}</span> <span className="font-mono">{auditData.activity.manual_recharges > 0 ? '+' : ''}{formatDZD(auditData.activity.manual_recharges)}</span></div>
                  <div className="flex justify-between text-orange-400"><span>{t('finance.total_adjustments_bal')}</span> <span className="font-mono">{auditData.activity.manual_adjustments_balance > 0 ? '+' : ''}{formatDZD(auditData.activity.manual_adjustments_balance)}</span></div>
                  <div className="flex justify-between text-emerald-400"><span>+ {t('finance.solde_from_ussd')}</span> <span className="font-mono">+{formatDZD(auditData.activity.dzd_converted)}</span></div>
                  <div className="flex justify-between text-red-400"><span>- {t('finance.buying_price_sims')}</span> <span className="font-mono">-{formatDZD(auditData.activity.sim_buying_cost)}</span></div>
                  <div className="flex justify-between text-red-400"><span>- {t('finance.storm_sold')}</span> <span className="font-mono">-{formatDZD(auditData.activity.storm_sold)}</span></div>
                </div>
                
                <div className="pt-4 border-t border-gray-800 grid grid-cols-2 gap-3">
                  <div className="bg-gray-800/50 p-3 rounded-xl text-center border border-gray-700/50">
                    <div className="text-[9px] uppercase font-black tracking-wider text-gray-400 mb-1">{t('finance.expected_result')}</div>
                    <div className="text-xl font-black text-white">{formatDZD(auditData.audit.balance.expected)}</div>
                  </div>
                  <div className={`p-3 rounded-xl text-center border ${Math.abs(auditData.audit.balance.discrepancy) < 1 ? 'bg-emerald-900/20 border-emerald-500/30' : 'bg-red-900/20 border-red-500/30'}`}>
                    <div className="text-[9px] uppercase font-black tracking-wider text-gray-400 mb-1">{t('finance.discrepancy')}</div>
                    <div className={`text-xl font-black flex items-center justify-center gap-1 ${Math.abs(auditData.audit.balance.discrepancy) < 1 ? 'text-emerald-400' : 'text-red-400'}`}>
                      {Math.abs(auditData.audit.balance.discrepancy) >= 1 && <AlertTriangle size={16}/>}
                      {formatDZD(auditData.audit.balance.discrepancy)}
                    </div>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      <ManualLedgerHistory range={ledgerRange} onRangeChange={setLedgerRange} />

      {/* CONVERT *582# MODAL */}
      {activeModal === 'convert' && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-start">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center p-6 border-b border-purple-100 bg-purple-50">
              <h3 className="font-black text-xl text-purple-900 flex items-center gap-2">
                <ArrowRightLeft size={22} className="text-purple-600"/> {t('finance.convert_ussd', 'Convert *582#')}
              </h3>
              <button onClick={() => setActiveModal(null)} className="text-gray-400 hover:text-gray-900 bg-white border border-gray-200 p-1.5 rounded-full shadow-sm transition-colors"><X size={20} /></button>
            </div>
            <div className="p-8 space-y-6">
              <div className="bg-purple-50/50 p-5 rounded-2xl border border-purple-100">
                <p className="text-sm font-black text-gray-900 mb-2">{t('cash.confirm_ussd')}</p>
                <p className="text-xs font-medium text-gray-600 leading-relaxed">
                  This will trigger the <span className="font-mono bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded">*582#</span> command directly on the Ooredoo server. It will instantly convert available loyalty points into main DZD balance.
                </p>
              </div>
              
              <div className="flex justify-end gap-3 pt-2 border-t border-gray-100 mt-2">
                <button type="button" onClick={() => setActiveModal(null)} className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 shadow-sm transition-colors">{t('common.cancel')}</button>
                <button onClick={executeConvert} disabled={isConverting} className="px-8 py-3 text-sm font-bold text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50 transition-all active:scale-95 shadow-sm flex items-center gap-2">
                  {isConverting ? <RefreshCw size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                  {isConverting ? t('common.loading') : t('common.confirm', 'Confirm')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LOG MANUAL ACTIVITY MODAL */}
      {activeModal === 'pool' && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-start">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center p-6 border-b border-gray-100 bg-gray-50">
              <h3 className="font-black text-xl text-gray-900 flex items-center gap-2"><Activity size={22} className="text-blue-600"/> {t('finance.record_manual_activity', 'Log Activity')}</h3>
              <button onClick={() => setActiveModal(null)} className="text-gray-400 hover:text-gray-900 bg-white border border-gray-200 p-1.5 rounded-full shadow-sm transition-colors"><X size={20} /></button>
            </div>
            <form onSubmit={handleUpdateSubmit} className="p-8 space-y-6">
              <div>
                <label className={labelCls}>{t('finance.action_type', 'Action Type')}</label>
                <select value={formData.actionType} onChange={(e) => setFormData({...formData, actionType: e.target.value, amount: ''})} className={`${inputCls} bg-white`}>
                  <option value="RECHARGE">{t('finance.manual_recharge', 'Manual Recharge (Add DZD)')}</option>
                  <option value="REWARD">{t('finance.ooredoo_gift', 'Ooredoo Gift (Add Points)')}</option>
                  <option value="ADJUST_BALANCE">{t('finance.manual_adj_balance', 'Correction / Adjustment (DZD)')}</option>
                  <option value="ADJUST_POINTS">{t('finance.manual_adj_points', 'Correction / Adjustment (Points)')}</option>
                </select>
                <p className="text-[10px] text-gray-500 font-bold mt-2 leading-snug">
                  {t('finance.securely_logged_hint', 'This action will instantly reflect in the daily audit ledger.')}
                </p>
              </div>
              
              <div>
                <label className={labelCls}>{t('advances.amount_dzd', 'Amount')}</label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center pl-4 rtl:pr-4">
                    {formData.actionType === 'ADJUST_POINTS' ? <TrendingDown size={18} className="text-red-400"/> : <TrendingUp size={18} className="text-emerald-500"/>}
                  </div>
                  <input 
                    required 
                    type="number" 
                    step="0.01" 
                    min={formData.actionType === 'ADJUST_POINTS' ? undefined : "0.01"}
                    max={formData.actionType === 'ADJUST_POINTS' ? "-1" : undefined}
                    value={formData.amount} 
                    onChange={(e) => setFormData({...formData, amount: e.target.value})} 
                    className={`${inputCls} pl-11 rtl:pr-11 font-black text-lg ${formData.actionType === 'ADJUST_POINTS' ? 'text-red-700' : 'text-gray-900'}`} 
                    placeholder={formData.actionType === 'ADJUST_POINTS' ? "e.g. -500" : "e.g. 1500"} 
                  />
                </div>
              </div>
              
              <div>
                <label className={labelCls}>{t('advances.note_optional', 'Note (Optional)')}</label>
                <input type="text" value={formData.note} onChange={(e) => setFormData({...formData, note: e.target.value})} className={inputCls} placeholder={t('cash.note_placeholder')} />
              </div>
              
              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 mt-2">
                <button type="button" onClick={() => setActiveModal(null)} className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 shadow-sm transition-colors">{t('common.cancel')}</button>
                <button type="submit" disabled={isSubmitting} className="px-8 py-3 text-sm font-bold text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-all active:scale-95 shadow-sm flex items-center gap-2">
                  {isSubmitting ? <RefreshCw size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                  {isSubmitting ? t('common.loading') : t('common.confirm')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

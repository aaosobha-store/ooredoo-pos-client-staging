import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useEffectEvent, useState, useEffect } from 'react';
import api from '../../api/axios';
import { useLanguage } from '../../context/LanguageContext';
import { 
  Wallet, Coins, Gift, Building2, PlusCircle, RefreshCw, X, 
  CheckCircle2, AlertTriangle,
  Landmark, Activity, TrendingUp, TrendingDown
} from 'lucide-react';
import ManualLedgerHistory from './ManualLedgerHistory';

const inputCls = 'w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-white';
const labelCls = 'block text-[10px] font-black text-gray-500 mb-1.5 uppercase tracking-wider';

export default function CashManagement() {
  const { t } = useLanguage();
  const [globalPool, setGlobalPool] = useState({ balance: 0, bonus: 0, points: 0 });
  
  const [isLoading, setIsLoading] = useState(true);
  
  const [activeModal, setActiveModal] = useState(null);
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
      const poolRes = await api.get('/finances/pool');
      setGlobalPool(poolRes.data.data);
    } catch (err) { console.error(err); } 
    finally { setIsLoading(false); }
  };

  const onFetchFinancials = useEffectEvent(fetchFinancials);
  useEffect(() => scheduleLoad(() => onFetchFinancials()), []);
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
          <p className="text-sm text-gray-500 font-medium mt-1">Historical shared pool. Select a store for current Ahla balances and reconciliation.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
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

      <ManualLedgerHistory range={ledgerRange} onRangeChange={setLedgerRange} />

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

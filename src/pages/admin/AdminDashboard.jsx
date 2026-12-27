import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useEffectEvent, useState, useEffect } from 'react';
import api from '../../api/axios';
import { useLanguage } from '../../context/LanguageContext';
import { 
  Store, User, DollarSign, Activity, CreditCard, Smartphone, 
  History, X, Building2, Gift, Coins, HandCoins, RefreshCw 
} from 'lucide-react';

import TransactionLedger from '../cashier/TransactionLedger';

export default function AdminDashboard() {
  const { t } = useLanguage();
  
  const [sessions, setSessions] = useState([]);
  const [pool, setPool] = useState({ balance: 0, bonus: 0, points: 0 });
  const [advancesTotal, setAdvancesTotal] = useState(0);
  
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  
  // State to track which cashier's ledger is currently open in the modal
  const [ledgerSession, setLedgerSession] = useState(null);

  const fetchDashboardData = async () => {
    try {
      const [sessRes, poolRes, advRes] = await Promise.allSettled([
        api.get('/sessions/live'),
        api.get('/finances/pool'),
        api.get('/advances') // Gets all cashiers' advances
      ]);

      if (sessRes.status === 'fulfilled') {
        setSessions(sessRes.value.data.data);
      }
      if (poolRes.status === 'fulfilled') {
        setPool(poolRes.value.data.data);
      }
      if (advRes.status === 'fulfilled') {
        const total = advRes.value.data.data.reduce((sum, c) => sum + (Number(c.outstanding_balance) || 0), 0);
        setAdvancesTotal(total);
      }
      setError('');
    } catch (err) {
      console.error('Failed to fetch dashboard data', err);
      setError(t('common.action_failed'));
    } finally {
      setIsLoading(false);
    }
  };

  const refreshDashboard = useEffectEvent(fetchDashboardData);
  useEffect(() => {
    const cancel = scheduleLoad(() => refreshDashboard());
    const interval = setInterval(() => refreshDashboard(), 10000);
    return () => { cancel(); clearInterval(interval); };
  }, []);

  const formatDZD = (amount) => {
    return new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 2 }).format(amount || 0);
  };

  if (isLoading && sessions.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center">
        <RefreshCw className="h-8 w-8 animate-spin text-red-600" />
      </div>
    );
  }

  return (
    <div className="space-y-8 text-start pb-12">
      
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight">{t('admin.mission_control', 'Mission Control')}</h1>
          <p className="text-sm text-gray-500 font-medium">{t('admin.dashboard_subtitle', 'Live overview of operations, cash, and capital.')}</p>
        </div>
        <button 
          onClick={() => { setIsLoading(true); fetchDashboardData(); }} 
          className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-bold text-gray-700 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50"
        >
          <RefreshCw size={16} className={isLoading ? "animate-spin" : ""} />
          {t('admin.refresh_now')}
        </button>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700 border border-red-200 font-semibold">
          {error}
        </div>
      )}

      {/* TOP METRICS (Pool & Advances) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 border-l-4 border-l-blue-500">
          <div className="flex items-center gap-2 mb-1">
            <Building2 size={16} className="text-blue-500" />
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">{t('finance.main_balance')}</p>
          </div>
          <p className="text-2xl font-black text-gray-900">{formatDZD(pool.balance)}</p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 border-l-4 border-l-orange-500">
          <div className="flex items-center gap-2 mb-1">
            <Gift size={16} className="text-orange-500" />
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">{t('finance.bonus_balance')}</p>
          </div>
          <p className="text-2xl font-black text-gray-900">{formatDZD(pool.bonus)}</p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 border-l-4 border-l-purple-500">
          <div className="flex items-center gap-2 mb-1">
            <Coins size={16} className="text-purple-500" />
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">{t('finance.loyalty_points')}</p>
          </div>
          <p className="text-2xl font-black text-gray-900">{pool.points}</p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 border-l-4 border-l-red-500 relative overflow-hidden">
          <div className="absolute -right-4 -bottom-4 opacity-5">
            <HandCoins size={80} />
          </div>
          <div className="flex items-center gap-2 mb-1 relative z-10">
            <HandCoins size={16} className="text-red-500" />
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">{t('admin.floating_advances', 'Floating Advances')}</p>
          </div>
          <p className="text-2xl font-black text-red-600 relative z-10">{formatDZD(advancesTotal)}</p>
        </div>
      </div>

      {/* LIVE SESSIONS GRID */}
      <div>
        <h2 className="text-lg font-bold text-gray-900 mb-4">{t('admin.live_overview')}</h2>
        
        {sessions.length === 0 && !isLoading && !error ? (
          <div className="rounded-2xl border-2 border-dashed border-gray-300 p-12 text-center bg-gray-50">
            <Store className="mx-auto h-12 w-12 text-gray-400" />
            <h3 className="mt-2 text-sm font-bold text-gray-900">{t('admin.no_active_sessions')}</h3>
            <p className="mt-1 text-sm text-gray-500 font-medium">{t('admin.no_open_shift')}</p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {sessions.map((session) => (
              <div key={session.session_id} className="flex flex-col justify-between overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-gray-200 hover:shadow-md hover:ring-red-200 transition-all">
                
                <div>
                  <div className="border-b border-gray-100 bg-gray-50/80 p-5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm font-bold text-gray-900">
                        <Store size={18} className="text-red-600" />
                        {session.store_name}
                      </div>
                      <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-700 ring-1 ring-inset ring-emerald-600/20 animate-pulse">
                        Live
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-2 text-sm font-medium text-gray-600">
                      <User size={16} className="text-gray-400" />
                      {session.cashier_name}
                    </div>
                  </div>

                  <div className="p-5 space-y-5 text-start">
                    <div className="bg-green-50 p-4 rounded-xl border border-green-100">
                      <p className="text-[10px] font-black text-green-700 uppercase tracking-wider mb-1">{t('admin.expected_register_cash')}</p>
                      <p className="text-3xl font-black text-green-700 flex items-center gap-1.5">
                        <DollarSign size={24} className="opacity-50" />
                        {formatDZD(session.expected_register_cash)}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-y-4 gap-x-3">
                      <div>
                        <p className="text-xs text-gray-500 flex items-center gap-1.5 font-bold"><Smartphone size={14} className="text-gray-400"/> {t('admin.sim_sales')}</p>
                        <p className="font-black text-gray-900 text-sm mt-0.5">{formatDZD(session.sim_total_selling_price)}</p>
                        <p className="text-[10px] font-semibold text-gray-400">{session.sim_units_sold} {t('admin.units')}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 flex items-center gap-1.5 font-bold"><Activity size={14} className="text-gray-400"/> {t('admin.storm')}</p>
                        <p className="font-black text-gray-900 text-sm mt-0.5">{formatDZD(session.storm_total)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 flex items-center gap-1.5 font-bold"><CreditCard size={14} className="text-gray-400"/> {t('admin.accessories')}</p>
                        <p className="font-black text-gray-900 text-sm mt-0.5">{formatDZD(session.accessories_total)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-red-600 flex items-center gap-1.5 font-bold">{t('admin.debts')}</p>
                        <p className="font-black text-gray-900 text-sm mt-0.5">{formatDZD(session.debt_total)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-indigo-600 flex items-center gap-1.5 font-bold">{t('expense.card_today')}</p>
                        <p className="font-black text-gray-900 text-sm mt-0.5">{formatDZD(session.card_total)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-amber-600 flex items-center gap-1.5 font-bold">{t('expense.expenses_today')}</p>
                        <p className="font-black text-gray-900 text-sm mt-0.5">{formatDZD(session.expense_total)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-emerald-600 flex items-center gap-1.5 font-bold">{t('debt.repay_title', 'Debt Repaid')}</p>
                        <p className="font-black text-emerald-700 text-sm mt-0.5">+{formatDZD(session.debt_repayment_total)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-purple-600 flex items-center gap-1.5 font-bold">{t('advances.advance', 'Advances')}</p>
                        <p className="font-black text-gray-900 text-sm mt-0.5">{formatDZD(session.advance_total)}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-5 pt-0">
                  <button 
                    onClick={() => setLedgerSession(session)} 
                    className="w-full flex items-center justify-center gap-2 bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white font-bold py-3 rounded-xl transition-all shadow-sm"
                  >
                    <History size={18} /> {t('admin.view_ledger')}
                  </button>
                </div>

              </div>
            ))}
          </div>
        )}
      </div>

      {/* LIVE LEDGER MODAL FOR ADMIN */}
      {ledgerSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-start">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[92dvh] flex flex-col animate-in zoom-in-95 duration-200">
            
            <div className="flex items-center justify-between p-5 border-b border-gray-100 bg-gray-50 rounded-t-2xl">
              <div>
                <h3 className="font-black text-xl text-gray-900">{t('admin.live_ledger_for')} {ledgerSession.cashier_name}</h3>
                <p className="text-sm font-bold text-gray-500 mt-1"><Store size={14} className="inline mr-1 text-red-500"/> {ledgerSession.store_name}</p>
              </div>
              <button 
                onClick={() => setLedgerSession(null)} 
                className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-200 rounded-full transition-colors bg-white shadow-sm border border-gray-200"
              >
                <X size={24} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 bg-gray-100/50 custom-scrollbar rounded-b-2xl">
              <TransactionLedger sessionId={ledgerSession.session_id} onVoidSuccess={fetchDashboardData} />
            </div>

          </div>
        </div>
      )}

    </div>
  );
}

import { useState, useEffect, useMemo } from 'react';
import api from '../../api/axios';
import DateRangePicker from '../../components/DateRangePicker';
import { History, RefreshCw, Coins, Gift, AlertCircle, FileEdit } from 'lucide-react';

import { useLanguage } from '../../context/LanguageContext';
const formatDZD = (n) =>
  new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 2 }).format(n || 0);

const formatDateTime = (s) =>
  s
    ? new Date(s).toLocaleString('en-GB', { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    : '—';

export default function ManualLedgerHistory({ range, onRangeChange }) {
  const { t } = useLanguage();
  const [data, setData] = useState({ items: [], totals: { recharges: 0, rewards: 0, count: 0 }, truncated: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [type, setType] = useState('ALL'); // ALL | RECHARGE | REWARD

  const invalidRange = !range.from || !range.to || range.from > range.to;

  useEffect(() => {
    if (invalidRange) return undefined;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const r = await api.get('/finances/manual-ledger', { params: { from: range.from, to: range.to } });
        if (!cancelled) setData(r.data.data);
      } catch (err) {
        if (!cancelled) setError(err.response?.data?.message || 'Failed to load the manual ledger history.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [range.from, range.to, invalidRange]);

  const items = useMemo(
    () => (type === 'ALL' ? data.items : data.items.filter((i) => i.type === type)),
    [data, type]
  );

  const th = "px-4 py-4 text-[10px] font-black text-gray-500 uppercase tracking-wider text-start whitespace-nowrap";

  return (
    <div className="bg-white rounded-3xl shadow-xl border border-gray-200 overflow-hidden mt-8 text-start animate-in slide-in-from-bottom-4 duration-300">
      
      {/* HEADER */}
      <div className="bg-gray-900 px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-gray-800">
        <h3 className="text-white font-black text-lg flex items-center gap-2">
          <History size={20} className="text-blue-400" /> Manual Side-Ledger
        </h3>
        <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400 bg-gray-800 px-3 py-1 rounded-full border border-gray-700">
          {t('mledger.recharges_hint')}
        </span>
      </div>

      <div className="p-6 md:p-8 space-y-6">
        
        {/* DATE & FILTERS */}
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-6 bg-gray-50/50 p-2 rounded-2xl border border-gray-100">
          <div className="w-full xl:w-auto px-2 pt-2 xl:p-0">
            <DateRangePicker range={range} onRangeChange={onRangeChange} />
          </div>
          
          <div className="flex bg-gray-200/50 p-1.5 rounded-xl w-full xl:w-auto shrink-0">
            {[['ALL', 'All Entries'], ['RECHARGE', 'Recharges'], ['REWARD', 'Rewards']].map(([key, label]) => (
              <button
                key={key}
                onClick={() => setType(key)}
                className={`flex-1 xl:flex-none px-6 py-2 text-xs font-bold rounded-lg transition-all ${
                  type === key 
                    ? 'bg-white text-gray-900 shadow-sm ring-1 ring-gray-200' 
                    : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700 flex items-center gap-2 animate-in fade-in">
            <AlertCircle size={18} /> {error}
          </div>
        )}

        {/* TOTALS DASHBOARD */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-blue-50/50 border border-blue-100 rounded-2xl p-5 shadow-sm">
            <div className="text-[10px] uppercase font-black tracking-wider text-blue-500 mb-1">{t('mledger.total_recharges')}</div>
            <div className="text-2xl font-black text-blue-700">
              {data.totals.recharges > 0 ? '+' : ''}{formatDZD(data.totals.recharges)}
            </div>
          </div>
          <div className="bg-purple-50/50 border border-purple-100 rounded-2xl p-5 shadow-sm">
            <div className="text-[10px] uppercase font-black tracking-wider text-purple-500 mb-1">{t('mledger.total_rewards')}</div>
            <div className="text-2xl font-black text-purple-700">
              {data.totals.rewards > 0 ? '+' : ''}{data.totals.rewards} pts
            </div>
          </div>
          <div className="bg-gray-50/80 border border-gray-200 rounded-2xl p-5 shadow-sm">
            <div className="text-[10px] uppercase font-black tracking-wider text-gray-500 mb-1">{t('mledger.entries_period')}</div>
            <div className="text-2xl font-black text-gray-900">{data.totals.count}</div>
          </div>
        </div>

        {/* LEDGER TABLE */}
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100 text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className={th}>{t('inv.date')}</th>
                  <th className={th}>{t('inv.type')}</th>
                  <th className={`${th} text-right`}>{t('inv.amount')}</th>
                  <th className={th}>{t('crm.note')}</th>
                  <th className={th}>{t('mledger.added_by')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {loading ? (
                  <tr><td colSpan="5" className="px-4 py-12 text-center"><RefreshCw className="inline animate-spin text-blue-600" size={28} /></td></tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="px-4 py-12 text-center text-sm font-medium text-gray-500">
                      <FileEdit size={24} className="mx-auto mb-3 text-gray-300" /> 
                      {t('mledger.no_entries')}
                    </td>
                  </tr>
                ) : (
                  items.map((i) => (
                    <tr key={i.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="px-4 py-4 whitespace-nowrap text-xs font-bold text-gray-500">
                        {formatDateTime(i.created_at)}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        {i.type === 'RECHARGE' ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-100 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-blue-700">
                            <Coins size={12} /> Recharge
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-50 border border-purple-100 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-purple-700">
                            <Gift size={12} /> Reward
                          </span>
                        )}
                      </td>
                      <td className={`px-4 py-4 whitespace-nowrap text-right font-black text-base ${
                        i.type === 'RECHARGE' ? (i.amount < 0 ? 'text-red-600' : 'text-blue-700') : 'text-purple-700'
                      }`}>
                        {i.type === 'RECHARGE'
                          ? `${i.amount > 0 ? '+' : ''}${formatDZD(i.amount)}`
                          : `${i.amount > 0 ? '+' : ''}${i.amount} pts`}
                      </td>
                      <td className="px-4 py-4 text-gray-600 text-sm font-medium">{i.note || '—'}</td>
                      <td className="px-4 py-4 whitespace-nowrap text-gray-600 text-sm font-medium">{i.added_by || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {data.truncated && (
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600 bg-amber-50 p-3 rounded-xl border border-amber-100 inline-block">
            Showing the latest 1000 entries. Totals include all {data.totals.count} entries.
          </p>
        )}
      </div>
    </div>
  );
}

import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../../api/axios';
import { SingleDatePicker } from '../../components/DateRangePicker';
import { useLanguage } from '../../context/LanguageContext';
import {
  FileText, Eye, X, RefreshCw, AlertTriangle,
  CheckCircle2, Building2, Wallet, TrendingUp, AlertCircle, Lock,
  Smartphone, Zap, CreditCard, Receipt, Coins, Download, ChevronDown, Award, Layers, Users
} from 'lucide-react';

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatDZD = (amount) => new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 2 }).format(amount || 0);
const formatNumber = (n) => new Intl.NumberFormat('fr-DZ').format(Number(n) || 0);

const formatDateLong = (dateString) => new Date(dateString).toLocaleDateString('en-GB', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
const formatDateShort = (dateString) => new Date(dateString).toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: '2-digit' });
const formatTime = (ts) => (ts ? new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '—');

const EMPTY_LIST = [];

export default function DailyReports() {
  const { t } = useLanguage();
  const today = todayStr();

  const [selectedDate, setSelectedDate] = useState(today);
  const [preview, setPreview]           = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [reports, setReports]           = useState([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [generating, setGenerating]     = useState(false);
  const [error, setError]               = useState('');
  const [success, setSuccess]           = useState('');

  const [openReport, setOpenReport] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadPreview = useCallback(async (date) => {
    setPreviewLoading(true); setError('');
    try {
      const r = await api.get('/reports/preview', { params: { date } });
      setPreview(r.data.data);
    } catch (err) {
      setPreview(null); setError(err.response?.data?.message || t('common.action_failed'));
    } finally {
      setPreviewLoading(false);
    }
  }, [t]);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    try {
      const r = await api.get('/reports', { params: { limit: 100 } });
      setReports(r.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setReportsLoading(false);
    }
  }, []);

  useEffect(() => scheduleLoad(loadReports), [loadReports]);
  useEffect(() => selectedDate ? scheduleLoad(() => loadPreview(selectedDate)) : undefined, [selectedDate, loadPreview]);

  const handleGenerate = async () => {
    if (!preview?.can_generate) return;

    const summary = preview.stores_summary
      .filter((s) => !s.already_generated && s.sessions_included > 0)
      .map((s) => `• ${s.store_name}: ${s.sessions_included} session(s), revenue ${formatDZD(s.total_revenue)}`)
      .join('\n');

    if (!window.confirm(`Generate end-of-day report(s) for ${selectedDate}?\n\n${summary}\n\nThis is permanent.`)) {
      return;
    }

    setGenerating(true); setError(''); setSuccess('');
    try {
      const r = await api.post('/reports/generate', { date: selectedDate });
      const generatedCount = r.data.data.generated.length;
      setSuccess(`Generated ${generatedCount} report(s) for ${selectedDate}.`);
      await Promise.all([loadPreview(selectedDate), loadReports()]);
      setTimeout(() => setSuccess(''), 5000);
    } catch (err) {
      if (err.response?.data?.code === 'OPEN_SESSIONS_BLOCKING') {
        const force = window.confirm(`${err.response.data.message}\n\nForce-close those sessions now and continue?`);
        if (force) {
          try {
            const r = await api.post('/reports/generate', { date: selectedDate, force_close_open_sessions: true });
            setSuccess(`Generated ${r.data.data.generated.length} report(s) for ${selectedDate} (force-closed open sessions).`);
            await Promise.all([loadPreview(selectedDate), loadReports()]);
            setTimeout(() => setSuccess(''), 5000);
          } catch (err2) { setError(err2.response?.data?.message || t('common.action_failed')); }
        }
      } else {
        setError(err.response?.data?.message || t('common.action_failed'));
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadCsv = async (report) => {
    try {
      const r = await api.get(`/reports/${report.id}/export.csv`, { responseType: 'blob' });
      const filename = `report_${report.report_date}_${(report.store_name || 'store').replace(/\W+/g, '-')}.csv`;
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    } catch (err) {
      if (err.response?.data instanceof Blob) {
        const text = await err.response.data.text();
        try { const json = JSON.parse(text); setError(`Backend Error: ${json.message}`); } catch { setError('Server crashed.'); }
      } else { setError(err.response?.data?.message || 'Failed to download CSV.'); }
    }
  };

  const openDetail = async (report) => {
    setDetailLoading(true); setOpenReport({ ...report, snapshot: null }); 
    try {
      const r = await api.get(`/reports/${report.id}`);
      setOpenReport(r.data.data);
    } catch (err) { console.error(err); setOpenReport(null); } 
    finally { setDetailLoading(false); }
  };

  return (
    <div className="space-y-6 pb-12 text-start">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <FileText className="text-red-600" /> {t('daily.title')}
          </h1>
          <p className="text-sm text-gray-500 mt-1">{t('daily.subtitle')}</p>
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex items-start gap-3 shadow-sm"><AlertCircle size={20} className="mt-0.5 flex-shrink-0" /><span>{error}</span></div>}
      {success && <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700 flex items-start gap-3 shadow-sm"><CheckCircle2 size={20} className="mt-0.5 flex-shrink-0" /><span>{success}</span></div>}

      <section className="bg-white rounded-2xl shadow-sm ring-1 ring-gray-200 p-6 space-y-6 relative overflow-hidden">
        <div className="absolute top-0 end-0 w-64 h-64 bg-red-50 rounded-full blur-3xl -me-32 -mt-32 opacity-50 pointer-events-none"></div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 relative z-10">
          <SingleDatePicker
            label={t('daily.report_date')}
            value={selectedDate}
            onChange={setSelectedDate}
            hint={selectedDate ? (selectedDate === today ? t('daily.target_today') : `${t('daily.target_history')} ${formatDateShort(selectedDate)}.`) : undefined}
          />

          <button onClick={handleGenerate} disabled={generating || previewLoading || !preview?.can_generate} className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all">
            {generating ? <RefreshCw size={18} className="animate-spin" /> : <Lock size={18} />}
            {generating ? t('common.loading') : t('daily.generate_btn')}
          </button>
        </div>

        <div className="relative z-10 border-t border-gray-100 pt-6">
          {previewLoading ? (
            <div className="flex flex-col items-center justify-center py-10 space-y-3"><RefreshCw className="animate-spin text-red-600" size={24} /></div>
          ) : preview ? (
            <PreviewPanel preview={preview} t={t} />
          ) : null}
        </div>
      </section>

      <section className="space-y-4 pt-4">
        <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
          <FileText size={20} className="text-gray-400" /> {t('daily.archive')}
        </h2>

        <div className="bg-white rounded-2xl shadow-sm ring-1 ring-gray-200 overflow-x-auto custom-scrollbar">
          <table className="w-full table-auto divide-y divide-gray-200 sticky-table min-w-[700px]">
            <thead className="bg-gray-50/80 backdrop-blur-sm">
              <tr>
                <th className="px-5 py-3.5 text-start text-xs font-semibold text-gray-500 uppercase tracking-wider">{t('daily.date')}</th>
                <th className="px-5 py-3.5 text-start text-xs font-semibold text-gray-500 uppercase tracking-wider">{t('daily.store')}</th>
                <th className="px-5 py-3.5 text-end text-xs font-semibold text-gray-500 uppercase tracking-wider">{t('daily.sim_units')}</th>
                <th className="px-5 py-3.5 text-end text-xs font-semibold text-gray-500 uppercase tracking-wider">{t('daily.revenue')}</th>
                <th className="px-5 py-3.5 text-end text-xs font-semibold text-indigo-500 uppercase tracking-wider">{t('daily.loyalty_disc')}</th>
                <th className="px-5 py-3.5 text-end text-xs font-semibold text-gray-500 uppercase tracking-wider">{t('daily.profit')}</th>
                <th className="px-5 py-3.5 text-end text-xs font-semibold text-gray-500 uppercase tracking-wider">{t('daily.margin')}</th>
                <th className="px-5 py-3.5 text-end text-xs font-semibold text-gray-500 uppercase tracking-wider">{t('daily.debts')}</th>
                <th className="px-5 py-3.5 text-start text-xs font-semibold text-gray-500 uppercase tracking-wider">{t('daily.generated_by')}</th>
                <th className="px-5 py-3.5 text-end text-xs font-semibold text-gray-500 uppercase tracking-wider">{t('daily.actions')}</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {reportsLoading ? (
                <tr><td colSpan="10" className="px-5 py-12 text-center"><RefreshCw className="inline animate-spin text-red-600" size={24} /></td></tr>
              ) : reports.length === 0 ? (
                <tr><td colSpan="10" className="px-5 py-12 text-center text-gray-500 font-medium">{t('daily.no_reports')}</td></tr>
              ) : (
                reports.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50/80 transition-colors group">
                    <td className="px-5 py-4 whitespace-nowrap text-sm font-semibold text-gray-900 text-start">{formatDateShort(r.report_date)}</td>
                    <td className="px-5 py-4 whitespace-nowrap text-sm text-gray-700 flex items-center gap-1.5"><Building2 size={14} className="text-gray-400"/> {r.store_name}</td>
                    <td className="px-5 py-4 whitespace-nowrap text-sm text-end text-gray-600 font-medium">{r.total_sim_units}</td>
                    <td className="px-5 py-4 whitespace-nowrap text-sm text-end font-bold text-gray-900">{formatDZD(r.total_revenue)}</td>
                    <td className="px-5 py-4 whitespace-nowrap text-sm text-end font-medium text-indigo-600 bg-indigo-50/10">−{formatDZD(r.loyalty_discount_dzd || 0)}</td>
                    <td className={`px-5 py-4 whitespace-nowrap text-sm text-end font-bold ${r.gross_profit >= 0 ? 'text-green-600' : 'text-red-600'}`}>{formatDZD(r.gross_profit)}</td>
                    <td className="px-5 py-4 whitespace-nowrap text-sm text-end font-medium text-gray-500"><span className="bg-gray-100 px-2 py-0.5 rounded-full">{r.margin_pct.toFixed(1)}%</span></td>
                    <td className="px-5 py-4 whitespace-nowrap text-sm text-end font-medium text-red-600">{formatDZD(r.total_debts)}</td>
                    <td className="px-5 py-4 whitespace-nowrap text-sm text-gray-500 text-start">
                      <div className="flex items-center gap-1.5">
                        <div className="w-5 h-5 rounded-full bg-gray-200 flex items-center justify-center text-[10px] font-bold text-gray-600">{r.generated_by.charAt(0).toUpperCase()}</div>
                        @{r.generated_by}
                      </div>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap text-end">
                      <div className="inline-flex items-center gap-2">
                        <button onClick={() => handleDownloadCsv(r)} className="inline-flex items-center justify-center p-2 text-gray-400 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"><Download size={18} /></button>
                        <button onClick={() => openDetail(r)} className="inline-flex items-center justify-center p-2 text-red-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"><Eye size={18} /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {openReport && <DetailModal report={openReport} loading={detailLoading} onClose={() => setOpenReport(null)} t={t} />}
    </div>
  );
}

function PreviewPanel({ preview, t }) {
  // Aggregate across ALL stores for the day so KPI tiles do not drop to 0 after generating a store's report.
  const totals = preview.stores_summary.reduce(
    (acc, s) => {
      acc.revenue += Number(s.total_revenue) || 0;
      acc.profit += Number(s.gross_profit) || 0;
      acc.sim += Number(s.total_sim_units) || 0;
      acc.loyaltyDisc += Number(s.loyalty_discount_dzd) || 0;
      return acc;
    },
    { revenue: 0, profit: 0, sim: 0, loyaltyDisc: 0 }
  );
  // Ooredoo gifts ([REWARD], manual + automatic) of the day are part of the day's profit.
  const gifts = preview.manual_rewards || 0;
  const projectedProfit = totals.profit + gifts;

  return (
    <div className="space-y-5">
      {preview.blocking_open_sessions > 0 && (
        <div className="rounded-xl bg-orange-50 border border-orange-200 p-4 flex items-start gap-3 text-sm text-orange-900 shadow-sm">
          <AlertTriangle size={20} className="mt-0.5 flex-shrink-0 text-orange-600" />
          <div>
            <div className="font-bold text-orange-800 text-base">{preview.blocking_open_sessions} {t('daily.open_sessions_warning')}</div>
            <p className="mt-1 opacity-90">{t('daily.open_sessions_hint')}</p>
            <ul className="mt-2 space-y-1">
              {preview.open_sessions.map((s) => (
                <li key={s.session_id} className="flex items-center gap-2 font-medium"><span className="w-1.5 h-1.5 rounded-full bg-orange-500" />{s.cashier_name} <span className="opacity-75 font-normal">({s.store_name})</span></li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        <KpiTile icon={<Receipt size={18} />} label={t('daily.closed_sessions')} value={preview.closed_sessions} />
        <KpiTile icon={<Smartphone size={18} />} label={t('daily.sim_units')} value={totals.sim} />
        <KpiTile
          icon={<TrendingUp size={18} />}
          label={t('daily.projected_revenue')}
          value={formatDZD(totals.revenue)}
          sub={totals.loyaltyDisc > 0 ? `−${formatDZD(totals.loyaltyDisc)} loyalty disc.` : undefined}
        />
        <KpiTile icon={<Coins size={18} />} label={t('daily.ooredoo_gifts', 'Ooredoo gifts')} value={formatDZD(gifts)} color={gifts >= 0 ? 'green' : 'red'} />
        <KpiTile
          icon={<Coins size={18} />}
          label={t('daily.projected_profit')}
          value={formatDZD(projectedProfit)}
          color={projectedProfit >= 0 ? 'green' : 'red'}
          sub={totals.loyaltyDisc > 0 ? 'Net of loyalty discounts' : undefined}
        />
      </div>

      {preview.stores_summary.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-8 text-sm font-medium text-gray-500 text-center">{t('daily.no_closed_sessions')}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          {preview.stores_summary.map((s) => <StorePreviewCard key={s.store_id} store={s} t={t} />)}
        </div>
      )}
    </div>
  );
}

function KpiTile({ icon, label, value, sub, color = 'gray' }) {
  const colors = { gray: 'text-gray-900 bg-gray-50 border-gray-200', green: 'text-green-700 bg-green-50 border-green-200', red: 'text-red-700 bg-red-50 border-red-200' };
  return (
    <div className={`rounded-xl border p-4 transition-shadow hover:shadow-sm ${colors[color]}`}>
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-500 opacity-80 mb-2">{icon} {label}</div>
      <div className="text-xl sm:text-2xl font-black tracking-tight text-start">{value}</div>
      {sub && <div className="text-[11px] font-semibold text-gray-500 mt-1">{sub}</div>}
    </div>
  );
}

function StorePreviewCard({ store, t }) {
  return (
    <div className={`rounded-xl border p-5 transition-all text-start ${store.already_generated ? 'bg-gray-50/80 border-gray-200 opacity-80' : 'bg-white border-gray-200 shadow-sm hover:shadow-md'}`}>
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100">
        <div className="font-bold text-gray-900 flex items-center gap-2 text-lg"><Building2 size={18} className={store.already_generated ? 'text-gray-400' : 'text-red-500'} /> {store.store_name}</div>
        {store.already_generated ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-200 px-2.5 py-1 text-xs font-bold text-gray-600"><Lock size={12} /> {t('daily.generated')}</span>
        ) : store.sessions_included === 0 ? (
          <span className="inline-flex rounded-full bg-orange-100 px-2.5 py-1 text-xs font-bold text-orange-800">{t('daily.no_closed_sessions')}</span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800"><CheckCircle2 size={12} /> {t('daily.ready')}</span>
        )}
      </div>
      
      {store.sessions_included > 0 && (
        <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
          <div className="flex justify-between items-center bg-gray-50 rounded-lg p-2"><span className="text-gray-500 font-medium">{t('daily.sessions')}</span><span className="font-bold text-gray-900">{store.sessions_included}</span></div>
          <div className="flex justify-between items-center bg-gray-50 rounded-lg p-2"><span className="text-gray-500 font-medium">{t('daily.sim_units')}</span><span className="font-bold text-gray-900">{store.total_sim_units}</span></div>
          <div className="flex justify-between items-center bg-gray-50 rounded-lg p-2"><span className="text-gray-500 font-medium">{t('inv.revenue')}</span><span className="font-bold text-gray-900">{formatDZD(store.total_revenue)}</span></div>
          <div className="flex justify-between items-center bg-gray-50 rounded-lg p-2"><span className="text-gray-500 font-medium">{t('daily.profit')}</span><span className={`font-black ${store.gross_profit >= 0 ? 'text-green-600' : 'text-red-600'}`}>{formatDZD(store.gross_profit)}</span></div>
          <div className="col-span-2 flex justify-between items-center bg-indigo-50/50 rounded-lg p-2 border border-indigo-100/50 mt-1"><span className="text-indigo-600 font-bold text-xs uppercase flex items-center gap-1"><Award size={12}/> {t('daily.loyalty_disc')}</span><span className="font-bold text-indigo-700">−{formatDZD(store.loyalty_discount_dzd || 0)}</span></div>
        </div>
      )}
    </div>
  );
}

function DetailModal({ report, loading, onClose, t }) {
  const snapshot = report?.snapshot || {};
  const sessions = snapshot.sessions || [];

  const simCost = Number(report.sim_real_price ?? report.total_real_price) || 0;
  const prodCost =
    report.accessories_real_price !== undefined
      ? Number(report.accessories_real_price) || 0
      : sessions.reduce((acc, s) => acc + (Number(s.accessories_total_real_price) || 0), 0);
  const totalCogs = report.total_cogs !== undefined ? Number(report.total_cogs) || 0 : simCost + prodCost;

  const sessionsExpectedCash = sessions.reduce(
    (acc, s) => acc + (Number(s.expected_register_cash) || 0),
    0
  );
  const rawRegisterCash = Number(snapshot.register?.cash_amount ?? snapshot.register_cash?.cash_amount) || 0;
  const expectedRegisterCash = rawRegisterCash > 0 ? rawRegisterCash : sessionsExpectedCash;
  const ledgerBalance = snapshot.register?.ledger_balance;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/60 backdrop-blur-sm p-4 sm:p-6 transition-opacity text-start">
      <div className="bg-gray-50 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden ring-1 ring-white/10">
        <div className="flex items-center justify-between p-5 border-b border-gray-200 bg-white z-10 shrink-0">
          <div>
            <h3 className="font-black text-xl text-gray-900 flex items-center gap-2.5 tracking-tight"><div className="p-2 bg-red-100 text-red-600 rounded-lg"><FileText size={20} /></div>{report.store_name} — {formatDateLong(report.report_date)}</h3>
            <p className="text-sm text-gray-500 font-medium mt-1.5 flex items-center gap-1.5"><Lock size={14} className="text-gray-400" />Snapshot captured by @{report.generated_by} on {formatDateShort(report.created_at)} at {formatTime(report.created_at)}</p>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors"><X size={24} /></button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 custom-scrollbar space-y-8">
          {loading ? (
            <div className="flex flex-col justify-center items-center py-20 space-y-4"><RefreshCw className="animate-spin text-red-600" size={32} /></div>
          ) : (
            <>
              <div>
                <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3 px-1">{t('daily.fin_summary')}</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <Kpi
                    label={t('daily.total_revenue')}
                    value={formatDZD(report.total_revenue)}
                    sub={report.loyalty_discount_dzd > 0 ? `Net: ${formatDZD(report.net_revenue ?? (report.total_revenue - report.loyalty_discount_dzd))}` : undefined}
                    icon={<TrendingUp size={16}/>}
                  />
                  <Kpi
                    label={t('daily.total_cogs')}
                    value={formatDZD(totalCogs)}
                    sub={`SIM ${formatDZD(simCost)} · Prod ${formatDZD(prodCost)}`}
                    icon={<Coins size={16}/>}
                  />
                  <Kpi
                    label={t('daily.gross_profit')}
                    value={formatDZD(report.gross_profit)}
                    color={report.gross_profit >= 0 ? 'green' : 'red'}
                    sub={`${(report.margin_pct ?? 0).toFixed(1)}% margin · +${formatNumber(report.total_points || 0)} pts`}
                    icon={<Wallet size={16}/>}
                  />
                  <Kpi label={t('daily.cashier_comms')} value={formatDZD(report.total_commissions)} icon={<Award size={16}/>} />
                  <Kpi
                    label={t('daily.loyalty_disc')}
                    value={`−${formatDZD(report.loyalty_discount_dzd || 0)}`}
                    sub={report.gross_profit_before_loyalty !== undefined ? `Pre-disc profit: ${formatDZD(report.gross_profit_before_loyalty)}` : undefined}
                    color="red"
                    icon={<Award size={16}/>}
                  />
                  <Kpi label={t('daily.loyalty_rev')}  value={formatDZD(report.loyalty_driven_revenue || 0)} color="green" icon={<Award size={16}/>}/>
                  <Kpi label={t('daily.accessories')}   value={formatDZD(report.total_accessories)} sub={`Cost ${formatDZD(prodCost)}`} icon={<CreditCard size={16}/>}/>
                  <Kpi label={t('daily.debts_issued')}  value={formatDZD(report.total_debts)} color="red" icon={<AlertCircle size={16}/>}/>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-gray-200 p-5 bg-white shadow-sm">
                  <div className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-4 flex items-center gap-1.5"><Wallet size={16} className="text-blue-500" /> {t('daily.global_pool')}</div>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="bg-gray-50 rounded-xl p-3"><div className="text-xs font-medium text-gray-500 mb-1">{t('common.balance')}</div><div className="font-bold text-gray-900">{formatDZD(snapshot.global_pool?.available_balance)}</div></div>
                    <div className="bg-gray-50 rounded-xl p-3"><div className="text-xs font-medium text-gray-500 mb-1">{t('common.bonus')}</div><div className="font-bold text-gray-900">{formatDZD(snapshot.global_pool?.available_bonus)}</div></div>
                    <div className="bg-gray-50 rounded-xl p-3"><div className="text-xs font-medium text-gray-500 mb-1">{t('crm.points')}</div><div className="font-bold text-gray-900">{(snapshot.global_pool?.available_points || 0).toLocaleString()}</div></div>
                  </div>
                </div>
                
                <div className="rounded-2xl border border-gray-200 p-5 bg-white shadow-sm flex flex-col justify-center">
                  <div className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2 flex items-center gap-1.5"><Building2 size={16} className="text-emerald-500" /> {t('daily.expected_cash')}</div>
                  <div className="text-3xl font-black text-gray-900 tracking-tight">{formatDZD(expectedRegisterCash)}</div>
                  {ledgerBalance !== undefined && (
                    <div className="text-xs font-semibold text-gray-500 mt-1.5">
                      Register Ledger Balance at Generation: <span className="text-emerald-700 font-bold">{formatDZD(ledgerBalance)}</span>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3 px-1 flex items-center justify-between"><span>{t('daily.session_breakdowns')} ({sessions.length})</span></h4>
                <div className="space-y-3">
                  {sessions.map((s) => <SessionCard key={s.session_id} session={s} t={t} />)}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, sub, color = 'gray', icon }) {
  const colors = { gray: 'text-gray-900', green: 'text-green-600', red: 'text-red-600' };
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm hover:shadow-md transition-shadow">
      <div className="text-xs font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1.5 mb-2">{icon && <span className="text-gray-400">{icon}</span>}{label}</div>
      <div className={`text-xl font-black tracking-tight ${colors[color]}`}>{value}</div>
      {sub && <div className="text-xs font-medium text-gray-500 mt-1 bg-gray-50 inline-block px-2 py-0.5 rounded-md w-max max-w-full truncate" title={sub}>{sub}</div>}
    </div>
  );
}

function SessionCard({ session, t }) {
  const [expanded, setExpanded] = useState(false);
  const [viewMode, setViewMode] = useState('category'); // 'category' | 'receipt'
  const sim = session.sim_sales || EMPTY_LIST;
  const storm = session.storm_entries || EMPTY_LIST;
  const acc = session.accessory_sales || EMPTY_LIST;
  const debts = session.debts || [];
  const voidedCount = sim.filter((x) => x.is_voided).length + storm.filter((x) => x.is_voided).length + acc.filter((x) => x.is_voided).length + debts.filter((x) => x.is_voided).length;

  // Group sales by transactional receipt bucket (customer + timestamp to the second)
  const groupedReceipts = useMemo(() => {
    const map = new Map();
    const addLine = (row, type, label, rawAmount, ts) => {
      const d = ts ? new Date(ts) : null;
      const bucketKey = d && !Number.isNaN(d.getTime())
        ? `${row.customer_id || row.customer_phone || 'walkin'}_${Math.floor(d.getTime() / 1000)}`
        : `${type}_${row.id}`;
      if (!map.has(bucketKey)) {
        map.set(bucketKey, {
          key: bucketKey,
          time: ts,
          customer_name: row.customer_name || null,
          customer_phone: row.customer_phone || null,
          customer_id: row.customer_id || null,
          items: [],
          total_amount: 0,
          points_redeemed: 0,
          all_voided: true,
        });
      }
      const g = map.get(bucketKey);
      const amt = Number(rawAmount) || 0;
      const ptsRed = Number(row.loyalty_redeemed_snapshot) || 0;
      g.items.push({
        id: `${type}-${row.id}`,
        type,
        label,
        amount: amt,
        points_redeemed: ptsRed,
        is_voided: Boolean(row.is_voided),
        void_reason: row.void_reason || '',
      });
      if (!row.is_voided) {
        g.total_amount += amt;
        g.points_redeemed += ptsRed;
        g.all_voided = false;
      }
    };

    sim.forEach((x) => addLine(x, 'SIM', x.offer_name_snapshot || 'SIM Card', x.selling_price_snapshot, x.sold_at));
    storm.forEach((x) => addLine(x, 'Storm', x.note || 'Storm / Bundle', x.amount, x.entered_at));
    acc.forEach((x) => addLine(x, 'Product', `${x.product_name_snapshot || 'Product'}${x.category_name_snapshot ? ` (${x.category_name_snapshot})` : ''}`, x.price_snapshot, x.sold_at));

    return Array.from(map.values()).sort((a, b) => new Date(a.time || 0) - new Date(b.time || 0));
  }, [sim, storm, acc]);

  const multiItemReceiptCount = groupedReceipts.filter((r) => r.items.length > 1).length;

  return (
    <div className={`border transition-all duration-200 rounded-xl overflow-hidden ${expanded ? 'border-red-200 shadow-md ring-1 ring-red-100' : 'border-gray-200 bg-white shadow-sm hover:border-gray-300'}`}>
      <button onClick={() => setExpanded(!expanded)} className={`w-full flex flex-col sm:flex-row sm:items-center justify-between p-4 text-start transition-colors ${expanded ? 'bg-red-50/30' : 'hover:bg-gray-50'}`}>
        <div className="flex items-center gap-3 mb-3 sm:mb-0">
          <div className={`p-2 rounded-full flex items-center justify-center transition-transform duration-300 ${expanded ? 'bg-red-100 text-red-600 rotate-180' : 'bg-gray-100 text-gray-500'}`}><ChevronDown size={18} /></div>
          <div><div className="font-bold text-gray-900 text-base">{session.cashier_name}</div><div className="text-xs font-medium text-gray-500 flex items-center gap-1"><Building2 size={12}/> {session.store_name}</div></div>
        </div>
        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <SmallStat label={t('inv.receipts')} value={`${groupedReceipts.length}`} />
          <SmallStat label={t('daily.sim_units')} value={`${session.sim_units_sold}`} />
          <SmallStat label={t('inv.revenue')} value={formatDZD(session.sim_total_selling_price + session.storm_total + session.accessories_total)} />
          <SmallStat label={t('daily.cash_exp_short')} value={formatDZD(session.expected_register_cash)} />
          {voidedCount > 0 && <div className="bg-red-50 border border-red-100 px-3 py-1 rounded-lg text-end"><div className="text-[10px] font-bold uppercase text-red-400 tracking-wider">{t('daily.voids')}</div><div className="font-bold text-red-600 text-sm">{voidedCount} items</div></div>}
        </div>
      </button>

      <div className={`transition-all duration-300 ease-in-out origin-top ${expanded ? 'block opacity-100' : 'hidden opacity-0'}`}>
        <div className="border-t border-gray-100 bg-gray-50 p-5 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
            <KvRow label={t('daily.opening_cash')} value={formatDZD(session.opening_cash)} />
            <KvRow label={t('daily.sim_revenue')} value={formatDZD(session.sim_total_selling_price)} sub={`Cost ${formatDZD(session.sim_total_real_price)}`} />
            <KvRow label={t('daily.storm_revenue')} value={formatDZD(session.storm_total)} />
            <KvRow label={t('daily.accessories')} value={formatDZD(session.accessories_total)} sub={`Cost ${formatDZD(session.accessories_total_real_price || 0)}`} />
            <KvRow label={t('daily.debts_issued')} value={formatDZD(session.debt_total)} color="red" />
            <KvRow
              label={t('daily.commissions')}
              value={formatDZD(session.total_cashier_benefit)}
              sub={session.app_installs > 0 ? `Includes ${session.app_installs} App install(s)` : undefined}
              color="green"
            />
            <KvRow label={t('daily.points_generated')} value={(session.sim_total_points || 0).toLocaleString()} />
            <div className="bg-gray-50 p-2 rounded-lg -m-2"><KvRow label={t('daily.expected_cash')} value={formatDZD(session.expected_register_cash)} color="green" /></div>
          </div>

          {(sim.length > 0 || storm.length > 0 || acc.length > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-gray-200/80 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('category')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${viewMode === 'category' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                >
                  {t('daily.by_category', 'By Category')}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('receipt')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${viewMode === 'receipt' ? 'bg-white text-red-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                >
                  <Layers size={13} />
                  {t('daily.by_receipt', 'By Customer Receipt')} ({groupedReceipts.length})
                  {multiItemReceiptCount > 0 && (
                    <span className="bg-red-100 text-red-700 px-1.5 py-0.2 rounded-full text-[10px]">
                      {multiItemReceiptCount} multi-item
                    </span>
                  )}
                </button>
              </div>
            </div>
          )}

          {viewMode === 'receipt' ? (
            <div className="space-y-3">
              {groupedReceipts.map((rcp, idx) => (
                <div key={rcp.key} className={`bg-white rounded-xl border p-4 shadow-sm ${rcp.items.length > 1 ? 'border-indigo-200 ring-1 ring-indigo-50' : 'border-gray-200'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black bg-gray-100 text-gray-700 px-2 py-0.5 rounded-md">Receipt #{idx + 1}</span>
                      {rcp.items.length > 1 && (
                        <span className="text-[11px] font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full border border-indigo-200">
                          {rcp.items.length} items bundled
                        </span>
                      )}
                      {(rcp.customer_name || rcp.customer_phone) && (
                        <span className="text-xs font-semibold text-gray-600 flex items-center gap-1">
                          <Users size={12} className="text-gray-400" />
                          {rcp.customer_name || 'Client'} {rcp.customer_phone ? `(${rcp.customer_phone})` : ''}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-mono text-gray-400">{formatTime(rcp.time)}</span>
                      <span className="text-sm font-black text-gray-900">{formatDZD(rcp.total_amount)}</span>
                    </div>
                  </div>
                  <div className="divide-y divide-gray-50 text-sm">
                    {rcp.items.map((it) => (
                      <div key={it.id} className={`py-1.5 flex items-center justify-between gap-2 ${it.is_voided ? 'line-through opacity-50' : ''}`}>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${it.type === 'SIM' ? 'bg-red-50 text-red-700' : it.type === 'Storm' ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700'}`}>
                            {it.type}
                          </span>
                          <span className="font-medium text-gray-800">{it.label}</span>
                          {it.points_redeemed > 0 && (
                            <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                              −{it.points_redeemed} pts
                            </span>
                          )}
                        </div>
                        <span className="font-bold text-gray-900">{formatDZD(it.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {debts.length > 0 && <LineItemList icon={<AlertCircle size={16} />} title={t('daily.debts_issued')} items={debts} columns={['description', 'amount']} headers={[t('crm.item_description'), t('crm.amount_dzd')]} t={t} />}
            </div>
          ) : (
            <div className="space-y-4">
              {sim.length > 0   && <LineItemList icon={<Smartphone size={16} />} title={t('crm.sim_history')} items={sim} columns={['serial_number_snapshot', 'offer_name_snapshot', 'selling_price_snapshot']} headers={[t('crm.serial'), t('crm.offer'), t('crm.amount_paid')]} t={t} />}
              {storm.length > 0 && <LineItemList icon={<Zap size={16} />}        title={t('crm.storm_history')} items={storm} columns={['note', 'amount']} headers={[t('crm.note'), t('crm.amount_paid')]} t={t} />}
              {acc.length > 0   && <LineItemList icon={<CreditCard size={16} />} title={t('crm.accessories')} items={acc} columns={['product_name_snapshot', 'category_name_snapshot', 'price_snapshot']} headers={[t('crm.product'), t('crm.category'), t('crm.amount_paid')]} t={t} />}
              {debts.length > 0 && <LineItemList icon={<AlertCircle size={16} />} title={t('daily.debts_issued')} items={debts} columns={['description', 'amount']} headers={[t('crm.item_description'), t('crm.amount_dzd')]} t={t} />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SmallStat({ label, value }) {
  return (
    <div className="text-start sm:text-end">
      <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">{label}</div>
      <div className="font-bold text-gray-900 text-sm">{value}</div>
    </div>
  );
}

function KvRow({ label, value, sub, color = 'gray' }) {
  const colors = { gray: 'text-gray-900', green: 'text-green-600', red: 'text-red-600' };
  return (
    <div>
      <div className="text-xs font-semibold text-gray-500 mb-0.5">{label}</div>
      <div className={`font-bold ${colors[color]}`}>{value}</div>
      {sub && <div className="text-[10px] font-medium text-gray-400 mt-0.5">{sub}</div>}
    </div>
  );
}

function LineItemList({ icon, title, items, columns, headers, t }) {
  const isMoneyCol = (key) => /price|amount|snapshot/.test(key) && !/serial|name|category/.test(key);
  const renderCell = (item, key) => {
    const val = item[key];
    if (val == null) return '—';
    if (isMoneyCol(key) && typeof val === 'number') return formatDZD(val);
    if (key === 'amount' || key === 'price_snapshot' || key === 'selling_price_snapshot') return formatDZD(val);
    return String(val);
  };
  return (
    <div>
      <div className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2 flex items-center gap-1.5">
        <span className="text-gray-400">{icon}</span> {title} <span className="bg-gray-200 text-gray-600 px-1.5 py-0.5 rounded-md mx-1">{items.length}</span>
      </div>
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full table-auto text-sm text-start sticky-table min-w-[700px]">
            <thead className="bg-gray-50/80 border-b border-gray-100">
              <tr>
                {headers.map((h, i) => <th key={i} className={`px-4 py-2.5 text-start text-xs font-semibold text-gray-500 ${i === headers.length - 1 ? 'text-end' : ''}`}>{h}</th>)}
                <th className="px-4 py-2.5 text-end text-xs font-semibold text-gray-500">{t('common.time')}</th>
                <th className="px-4 py-2.5 text-center text-xs font-semibold text-gray-500">{t('common.status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((item) => (
                <tr key={item.id} className={`transition-colors hover:bg-gray-50/50 ${item.is_voided ? 'bg-red-50/30' : ''}`}>
                  {columns.map((col, i) => (
                    <td key={i} className={`px-4 py-3 ${i === columns.length - 1 ? 'text-end font-bold text-gray-900' : 'text-gray-700 font-medium'} ${item.is_voided ? 'line-through opacity-60' : ''}`}>
                      {renderCell(item, col)}
                    </td>
                  ))}
                  <td className="px-4 py-3 text-end text-gray-500 font-mono text-xs">{formatTime(item.sold_at || item.entered_at)}</td>
                  <td className="px-4 py-3 text-center">
                    {item.is_voided ? <span className="inline-flex rounded-md bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700 ring-1 ring-inset ring-red-600/20">{t('ledger.voided')}</span> : <span className="inline-flex rounded-md bg-green-50 px-2 py-0.5 text-xs font-bold text-green-700 ring-1 ring-inset ring-green-600/20">OK</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

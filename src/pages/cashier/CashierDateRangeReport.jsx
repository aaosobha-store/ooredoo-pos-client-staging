import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useEffectEvent, useState, useEffect, useMemo, useCallback } from 'react';
import api from '../../api/axios';
import DateRangePicker from '../../components/DateRangePicker';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../context/LanguageContext';
import {
  Calendar, RefreshCw, AlertCircle, CheckCircle2,
  TrendingUp, Smartphone, Zap, CreditCard, Receipt,
  AlertTriangle, ArrowUpCircle,
  FileText, Award, Layers, Footprints
} from 'lucide-react';
import { AlertCircle as RxAlertCircle, Filter as RxFilter, Medal as RxMedal, RefreshCw as RxRefreshCw, Trophy as RxTrophy } from 'lucide-react';

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatDZD = (amount) =>
  new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 2 }).format(amount || 0);

const formatNumber = (n) => new Intl.NumberFormat('fr-DZ').format(n || 0);

const formatDateTime = (ts) =>
  ts ? new Date(ts).toLocaleString('en-GB', { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

export default function CashierDateRangeReport() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const tf = t;

  const [report, setReport]   = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  // The cashier picks the single day to review. Defaults to today.
  const [day, setDay] = useState(todayStr());

  const fetchReport = useCallback(async () => {
    if (!day) return;
    setLoading(true); setError(''); setReport(null);
    try {
      const r = await api.get('/reports/range', { params: { from: day, to: day } });
      setReport(r.data.data);
    } catch (err) {
      setError(err.response?.data?.message || t('reports.failed_to_load'));
    } finally {
      setLoading(false);
    }
  }, [day, t]);

  // Load automatically on mount and whenever a different day is picked.
  const onFetchReport = useEffectEvent(fetchReport);
  useEffect(() => scheduleLoad(() => onFetchReport()), [day]);

  return (
    <div className="space-y-6 text-start">
      <div className="flex items-center justify-between border-b border-gray-200 pb-4">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <FileText className="text-red-600" /> {tf('reports.my_day_reports', 'My day reports')}
        </h1>
      </div>

      <RxCard>
        <div className="flex flex-col sm:flex-row sm:items-end gap-4">
          <div className="flex-1">
            <RxField label={tf('reports.select_day', 'Day')}>
              <RxTextInput
                type="date"
                value={day}
                max={todayStr()}
                onChange={(e) => e.target.value && setDay(e.target.value)}
              />
            </RxField>
          </div>
          <RxPrimaryButton onClick={fetchReport} loading={loading} icon={Calendar} disabled={!day}>
            {tf('common.refresh', 'Refresh')}
          </RxPrimaryButton>
        </div>
      </RxCard>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex items-start gap-2">
          <AlertCircle size={18} className="mt-0.5 flex-shrink-0" /><span>{error}</span>
        </div>
      )}

      {loading && !report && (
        <div className="flex justify-center py-12"><RefreshCw className="animate-spin text-red-600" size={28} /></div>
      )}

      {report && <ReportBody report={report} cashierId={user?.id} t={t} />}

      <RxCashierRanking />
    </div>
  );
}

function ReportBody({ report, cashierId, t }) {
  const totals = report.totals || {};
  const basketMetrics = report.basket_metrics || {};
  const customerTraffic = report.customer_traffic || {};
  const myCashierRow = useMemo(() => (report.per_cashier || []).find((r) => r.cashier_id === cashierId) || null, [report.per_cashier, cashierId]);
  const myDebts = useMemo(() => (report.debts || []), [report.debts]);
  const myAdvanceRow = useMemo(() => (report.advances || []).find((a) => a.cashier_id === cashierId) || null, [report.advances, cashierId]);
  const expensesByCategory = report.expenses_by_category || { utility: 0, inventory: 0, other: 0 };

  const isEmpty = !myCashierRow && myDebts.length === 0 && !myAdvanceRow && (totals.register_expense_total || 0) === 0;

  return (
    <div className="space-y-6 text-start">
      {typeof report.elapsed_ms === 'number' && (
        <p className="text-xs text-gray-400">{t('reports.generated_in')} {report.elapsed_ms} ms</p>
      )}

      {isEmpty ? (
        <div className="rounded-md border border-gray-200 bg-white p-10 text-center text-gray-500">{t('reports.no_activity')}</div>
      ) : (
        <>
          <TotalsSection
            totals={totals}
            basketMetrics={basketMetrics}
            customerTraffic={customerTraffic}
            expensesByCategory={expensesByCategory}
            t={t}
          />
          {myDebts.length > 0 && <DebtsTable debts={myDebts} t={t} />}
        </>
      )}
    </div>
  );
}

function TotalsSection({ totals, basketMetrics, customerTraffic, expensesByCategory, t }) {
  const totalCommissions = totals.total_commissions ?? ((totals.sim_total_commission || 0) + (totals.accessories_total_commission || 0));

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2"><TrendingUp size={20} className="text-gray-600" /> {t('reports.totals')}</h2>

      <div className="rounded-2xl border border-indigo-100 p-5 bg-gradient-to-br from-indigo-50 to-purple-50 shadow-sm mb-4">
        <div className="text-sm font-bold uppercase tracking-wider text-indigo-800 mb-4 flex items-center gap-1.5"><Award size={18} /> {t('reports.loyalty_roi')}</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Kpi label={t('reports.discounts_given')} value={`− ${formatDZD(totals.loyalty_discount_dzd)}`} sub={`${formatNumber(totals.loyalty_points_redeemed || 0)} ${t('ledger.pts', 'pts')}`} color="red" />
          <Kpi label={t('reports.loyalty_revenue', 'Loyalty Revenue')} value={formatDZD(totals.loyalty_driven_revenue || 0)} color="green" />
          <Kpi label={t('reports.net_impact', 'Net Impact')} value={formatDZD((totals.loyalty_driven_revenue || 0) - (totals.loyalty_discount_dzd || 0))} color="blue" />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <Kpi icon={<Smartphone size={18} />} label={t('reports.sim_units')} value={formatNumber(totals.sim_units_sold)} />
        <Kpi icon={<TrendingUp size={18} />} label={t('reports.sim_revenue')} value={formatDZD(totals.sim_total_selling_price)} sub={`${t('reports.cost')} ${formatDZD(totals.sim_total_real_price)}`} />
        <Kpi
          icon={<CheckCircle2 size={18} />}
          label={t('reports.my_commissions')}
          value={formatDZD(totalCommissions)}
          color="green"
          sub={`SIM/App ${formatDZD(totals.sim_total_commission)} + Acc ${formatDZD(totals.accessories_total_commission)}${totals.app_installs > 0 ? ` (${totals.app_installs} apps)` : ''}`}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <Kpi icon={<Zap size={18} />} label={t('reports.storm_bundle')} value={formatDZD(totals.storm_total)} />
        <Kpi icon={<CreditCard size={18} />} label={t('reports.accessories')} value={formatDZD(totals.accessories_total_selling)} sub={`${t('reports.cost')} ${formatDZD(totals.accessories_total_real)}`} />
        <Kpi icon={<AlertTriangle size={18} />} label={t('reports.debts')} value={formatDZD(totals.debt_total)} color="red" />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Kpi
          icon={<Layers size={18} />}
          label={t('range.customer_receipts', 'Receipts')}
          value={formatNumber(basketMetrics.total_receipts || 0)}
          sub={basketMetrics.multi_item_receipts > 0 ? `${basketMetrics.multi_item_receipts} multi-item basket(s)` : `${formatNumber(basketMetrics.total_items || 0)} items`}
        />
        <Kpi
          icon={<Footprints size={18} />}
          label={t('range.total_store_visits', 'Client Visits')}
          value={formatNumber(customerTraffic.total_visits || 0)}
          color="blue"
          sub={`${formatNumber(customerTraffic.new_customers_registered || 0)} new registered`}
        />
        <Kpi icon={<ArrowUpCircle size={18} />} label={t('reports.advances_taken')} value={formatDZD(totals.cashier_advance_total)} />
        <Kpi icon={<Receipt size={18} />} label={t('reports.register_expenses')} value={formatDZD(totals.register_expense_total)} color="red" sub={`Util ${formatDZD(expensesByCategory.utility)} • Inv ${formatDZD(expensesByCategory.inventory)} • Other ${formatDZD(expensesByCategory.other)}`} />
      </div>
    </section>
  );
}

function DebtsTable({ debts, t }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2"><AlertTriangle size={20} className="text-red-600" /> {t('reports.my_debts')} ({debts.length})</h2>
      <div className="bg-white rounded-xl shadow-sm ring-1 ring-gray-200 overflow-x-auto">
        <table className="w-full table-auto divide-y divide-gray-200 sticky-table min-w-[640px]">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-start text-xs font-medium text-gray-500 uppercase tracking-wider">{t('reports.when')}</th>
              <th className="px-4 py-3 text-start text-xs font-medium text-gray-500 uppercase tracking-wider">{t('reports.customer')}</th>
              <th className="px-4 py-3 text-start text-xs font-medium text-gray-500 uppercase tracking-wider">{t('reports.phone')}</th>
              <th className="px-4 py-3 text-start text-xs font-medium text-gray-500 uppercase tracking-wider">{t('reports.profession')}</th>
              <th className="px-4 py-3 text-start text-xs font-medium text-gray-500 uppercase tracking-wider">{t('reports.description')}</th>
              <th className="px-4 py-3 text-end text-xs font-medium text-gray-500 uppercase tracking-wider">{t('reports.amount')}</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {debts.map((d) => (
              <tr key={d.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{formatDateTime(d.created_at)}</td>
                <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{d.customer?.full_name || '—'}</td>
                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700 font-mono">{d.customer?.phone_number || '—'}</td>
                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{d.customer?.profession || '—'}</td>
                <td className="px-4 py-3 text-sm text-gray-700">{d.description || '—'}</td>
                <td className="px-4 py-3 whitespace-nowrap text-sm text-end font-semibold text-red-600">{formatDZD(d.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Kpi({ icon, label, value, sub, color = 'gray' }) {
  const colors = { gray: 'text-gray-900', green: 'text-green-600', red: 'text-red-600', blue: 'text-blue-600' };
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3 text-start">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gray-500">{icon} {label}</div>
      <div className={`mt-1 text-xl font-bold ${colors[color]}`}>{value}</div>
      {sub && <div className="text-xs text-gray-500 mt-0.5">{sub}</div>}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// Backend-linked sections (added)
// ═════════════════════════════════════════════════════════════════════════════


// ─── Formatters ──────────────────────────────────────────────────────────────

const rxPad = (n) => String(n).padStart(2, '0');

const rxToDateStr = (d) => `${d.getFullYear()}-${rxPad(d.getMonth() + 1)}-${rxPad(d.getDate())}`;

const rxTodayStr = () => rxToDateStr(new Date());

const rxMonthStartStr = () => `${rxTodayStr().slice(0, 7)}-01`;

const RxPageHeader = ({ icon: Icon, title, subtitle, right }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div className="flex items-center gap-3">
      {Icon && (
        <div className="h-11 w-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center ring-1 ring-red-100">
          <Icon size={22} />
        </div>
      )}
      <div>
        <h1 className="text-xl font-bold text-gray-900">{title}</h1>
        {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
      </div>
    </div>
    {right}
  </div>
);

const RxCard = ({ title, icon: Icon, right, children, className = '' }) => (
  <section className={`bg-white rounded-2xl shadow-sm ring-1 ring-gray-200 ${className}`}>
    {(title || right) && (
      <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-gray-100">
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
          {Icon && <Icon size={15} className="text-red-500" />} {title}
        </h2>
        {right}
      </div>
    )}
    <div className="p-5">{children}</div>
  </section>
);

const RxErrorBanner = ({ message }) =>
  message ? (
    <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 flex items-start gap-2 shadow-sm">
      <RxAlertCircle size={18} className="mt-0.5 flex-shrink-0 text-red-600" />
      <span className="font-medium">{message}</span>
    </div>
  ) : null;

const RxSpinner = () => (
  <div className="flex items-center justify-center py-20"><RxRefreshCw className="animate-spin text-red-600" size={32} /></div>
);

const RxEmpty = ({ children }) => <div className="py-10 text-center text-sm text-gray-400">{children}</div>;

// ─── Form controls ───────────────────────────────────────────────────────────

const rxInputCls =
  'block w-full rounded-xl border-0 py-2.5 px-4 text-gray-900 ring-1 ring-inset ring-gray-200 focus:ring-2 focus:ring-inset focus:ring-red-600 sm:text-sm sm:leading-6 transition-all bg-white';

const RxField = ({ label, children }) => (
  <label className="block">
    <span className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-1.5">{label}</span>
    {children}
  </label>
);

const RxTextInput = (props) => <input {...props} className={`${rxInputCls} ${props.className || ''}`} />;

const RxSelect = ({ children, ...props }) => <select {...props} className={`${rxInputCls} ${props.className || ''}`}>{children}</select>;

const RxPrimaryButton = ({ loading, icon: Icon, children, className = '', ...props }) => (
  <button
    {...props}
    disabled={props.disabled || loading}
    className={`inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all ${className}`}
  >
    {loading ? <RxRefreshCw size={16} className="animate-spin" /> : Icon ? <Icon size={16} /> : null}
    {children}
  </button>
);

const RxDateRangeBar = ({ from, to, setFrom, setTo, onSubmit, loading, submitLabel, children }) => {
  const { t } = useLanguage();
  const invalid = !from || !to || to < from;
  return (
    <RxCard>
      <div className="flex flex-col md:flex-row md:items-end gap-4">
        <DateRangePicker
          hideWarning
          className="flex-1"
          range={{ from, to }}
          onRangeChange={(r) => { setFrom(r.from); setTo(r.to); }}
          labels={{ from: t('range.date_from', 'From'), to: t('range.date_to', 'To') }}
        />
        {children}
        <RxPrimaryButton onClick={onSubmit} loading={loading} icon={RxFilter} disabled={invalid}>
          {submitLabel || t('range.generate_btn', 'Generate')}
        </RxPrimaryButton>
      </div>
      {to && from && to < from && (
        <p className="mt-3 text-sm font-medium text-amber-700">{t('reports.error_invalid_range', 'The end date must be on or after the start date.')}</p>
      )}
    </RxCard>
  );
};

// ─── Tables ──────────────────────────────────────────────────────────────────

const rxErrMsg = (err, fallback) => err?.response?.data?.message || err?.message || fallback;

const rxUnwrap = (r) => r.data?.data;

const rxReportsApi = {
  /** GET /api/reports/cashiers/ranking */
  cashierRanking: (params) => api.get('/reports/cashiers/ranking', { params }).then(rxUnwrap),
};

const rxCleanParams = (obj) =>
  Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== '' && v !== null && v !== undefined));

const RX_FINANCES_PATHS = {
  registers: '/finances/registers',
};

const rxFinancesApi = {
  getRegisters: () => api.get(RX_FINANCES_PATHS.registers).then((r) => r.data?.data || []),
};

const RX_DEFAULT_METRIC = { product: 'count', sim: 'count', storm: 'amount', app_installation: 'count' };

const RX_WORK_TYPES = ['sim', 'product', 'storm', 'app_installation'];

const RX_MEDAL = ['text-amber-500', 'text-gray-400', 'text-orange-600'];

const RxChartRow = ({ label, sub, children }) => (
  <div className="flex items-center gap-3 py-1.5">
    <div className="w-28 sm:w-44 shrink-0 min-w-0">{label}{sub && <div className="truncate text-[11px] text-gray-400">{sub}</div>}</div>
    <div className="relative h-6 flex-1 rounded bg-gray-50">{children}</div>
  </div>
);

const RxRankChart = ({ rows, barColor = 'bg-red-500' }) => {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <div>
      {rows.map((r) => (
        <RxChartRow key={r.id} sub={r.sub}
          label={
            <span className={`flex items-center gap-1.5 text-sm font-semibold text-gray-800 ${r.inactive ? 'opacity-60' : ''}`}>
              {r.rank <= 3 ? <RxMedal size={16} className={RX_MEDAL[r.rank - 1]} /> : <span className="w-4 text-center text-xs text-gray-400">{r.rank}</span>}
              <span className="truncate">{r.name}</span>
            </span>
          }>
          <div className={`h-full rounded transition-all ${r.value < 0 ? 'bg-gray-400' : r.rank === 1 ? 'bg-amber-500' : barColor}`}
            style={{ width: `${(Math.abs(r.value) / max) * 100}%` }} title={`#${r.rank} ${r.name}`} />
          {r.chips && <span className="absolute inset-y-0 end-1 hidden md:flex items-center rounded bg-white/70 px-1 text-[10px] font-semibold text-gray-500">{r.chips}</span>}
        </RxChartRow>
      ))}
    </div>
  );
};

function RxCashierRanking() {
  const { t } = useLanguage();
  const [from, setFrom] = useState(rxMonthStartStr());
  const [to, setTo] = useState(rxTodayStr());
  const [by, setBy] = useState('sim');
  const [metric, setMetric] = useState('');
  const [order, setOrder] = useState('desc');
  const [storeId, setStoreId] = useState('');
  const [limit, setLimit] = useState('');
  const [stores, setStores] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const labels = {
    sim: 'SIM', product: t('stats.products', 'Products'), storm: 'Storm', app_installation: t('stats.app_install', 'App installations'),
  };
  const metricLabels = { count: t('rank.count', 'Count'), amount: t('rank.amount', 'Amount'), profit: t('rank.profit', 'Profit') };

  useEffect(() => { rxFinancesApi.getRegisters().then(setStores).catch(() => setStores([])); }, []);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      setData(await rxReportsApi.cashierRanking(rxCleanParams({ from, to, by, metric, order, store_id: storeId, limit })));
    } catch (err) {
      setError(rxErrMsg(err, t('common.action_failed', 'Action failed.')));
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [from, to, by, metric, order, storeId, limit, t]);

  const onLoad = useEffectEvent(load);
  useEffect(() => scheduleLoad(() => onLoad()), [by, metric, order]);

  const items = data ? data.items.filter((c) => c.is_active !== false) : [];

  return (
    <div className="space-y-6">
      <RxPageHeader icon={RxTrophy} title={t('rank.title', 'Cashier ranking')} subtitle={t('rank.subtitle', 'Sort cashiers by the work they do')} />

      <RxDateRangeBar from={from} to={to} setFrom={setFrom} setTo={setTo} onSubmit={load} loading={loading}>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 flex-[2]">
          <RxField label={t('rank.work_type', 'Work type')}>
            <RxSelect value={by} onChange={(e) => { setBy(e.target.value); setMetric(''); }}>
              {RX_WORK_TYPES.map((w) => <option key={w} value={w}>{labels[w]}</option>)}
            </RxSelect>
          </RxField>
          <RxField label={t('rank.metric', 'Metric')}>
            <RxSelect value={metric} onChange={(e) => setMetric(e.target.value)}>
              <option value="">{t('rank.default', 'Default')} ({metricLabels[RX_DEFAULT_METRIC[by]]})</option>
              {Object.entries(metricLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </RxSelect>
          </RxField>
          <RxField label={t('rank.order', 'Order')}>
            <RxSelect value={order} onChange={(e) => setOrder(e.target.value)}>
              <option value="desc">{t('rank.best_first', 'Best first')}</option>
              <option value="asc">{t('rank.worst_first', 'Worst first')}</option>
            </RxSelect>
          </RxField>
          <RxField label={t('stats.store', 'Store')}>
            <RxSelect value={storeId} onChange={(e) => setStoreId(e.target.value)}>
              <option value="">{t('stats.all_stores', 'All stores')}</option>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </RxSelect>
          </RxField>
          <RxField label={t('rank.limit', 'Limit')}>
            <RxTextInput type="number" min="1" max="500" placeholder="∞" value={limit} onChange={(e) => setLimit(e.target.value)} />
          </RxField>
        </div>
      </RxDateRangeBar>

      <RxErrorBanner message={error} />
      {loading && <RxSpinner />}

      {!loading && data && (
        items.length === 0 ? (
          <RxCard><RxEmpty>{t('common.no_data', 'No data for this period.')}</RxEmpty></RxCard>
        ) : (
          <RxCard title={`${labels[data.by]} · ${metricLabels[data.metric]}`} icon={RxTrophy}
              right={<span className="text-xs text-gray-500">{items.length} {t('stats.cashier', 'cashier')}(s)</span>}>
              <RxRankChart
                rows={items.map((c, i) => ({
                  id: c.cashier_id, name: c.cashier_full_name, sub: c.store_name, value: c.sorted_by.value, rank: i + 1,
                  chips: RX_WORK_TYPES.map((w) => `${labels[w].slice(0, 3)} #${c.ranks[w]}`).join(' · '),
                }))} />
          </RxCard>
        )
      )}
    </div>
  );
}

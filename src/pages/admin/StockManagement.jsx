import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../../api/axios';
import { useLanguage } from '../../context/LanguageContext';
import { 
  Boxes, AlertTriangle, ScrollText, Smartphone, SlidersHorizontal, 
  Undo2, ShieldCheck, Pencil, ArrowDownRight, ArrowUpRight, 
  Search, RefreshCw, AlertCircle, CheckCircle2, History, X, Building2
} from 'lucide-react';
import { money, apiError, newKey } from '../../utils/inventoryUi';
import ProductSearchSelect from '../../components/Productsearchselect';
import { useAuth } from '../../hooks/useAuth';
import StockDocuments from './StockDocuments';

const input = 'w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow';
const th = 'p-4 text-[10px] font-black text-gray-500 uppercase tracking-wider text-start';
const TABS = [
  ['stock', Boxes, 'Stock Overview'], 
  ['alerts', AlertTriangle, 'Low Stock'], 
  ['movements', ScrollText, 'Ledger'], 
  ['devices', Smartphone, 'Device Tracker'], 
  ['adjust', SlidersHorizontal, 'Adjustments'], 
  ['returns', Undo2, 'Returns'], 
  ['supplier_returns', Undo2, 'Supplier returns'],
  ['transfers', ArrowUpRight, 'Stock transfers'],
  ['reconcile', ShieldCheck, 'Reconciliation']
];

export default function StockManagement() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [selection, chooseTab] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [searchParams] = useSearchParams();

  const product = searchParams.get('product');
  const tab = selection?.product === product ? selection?.tab ?? 'stock' : 'stock';
  const setTab = (next) => chooseTab({ product, tab: next });

  const fail = (err) => { setMsg(''); setError(apiError(err, t('common.action_failed'))); };
  const ok = (m) => { setError(''); setMsg(m); };

  return (
    <div className="space-y-6 pb-12 text-start">
      
      {/* HEADER & TABS */}
      <div className="border-b border-gray-200 pb-6">
        <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2 tracking-tight mb-5">
          <Boxes className="text-indigo-600" /> {t('inv.stock_management', 'Stock Management')}
        </h1>
        
        {/* Modern Pill Navigation */}
        <div className="flex overflow-x-auto custom-scrollbar pb-2">
          <div className="flex bg-gray-100/80 p-1.5 rounded-2xl gap-1">
            {TABS.filter(([id]) => !user?.storeId || !['devices', 'adjust', 'reconcile'].includes(id)).map(([id, Icon, fallback]) => (
              <button 
                key={id} 
                onClick={() => { setTab(id); setError(''); setMsg(''); }} 
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${
                  tab === id 
                    ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-gray-200/50' 
                    : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/50'
                }`}
              >
                <Icon size={16} className={tab === id ? "text-indigo-600" : "text-gray-400"} /> 
                {t(`inv.tab_${id}`, fallback)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* FEEDBACK MESSAGES */}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-sm font-bold flex items-center gap-2 animate-in fade-in">
          <AlertCircle size={18} /> {error}
        </div>
      )}
      {msg && (
        <div className="rounded-xl bg-green-50 border border-green-200 text-green-800 px-4 py-3 text-sm font-bold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 size={18} /> {msg}
        </div>
      )}

      {/* TAB CONTENT */}
      <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
        {tab === 'stock' && <StockTab t={t} fail={fail} scoped={!!user?.storeId} />}
        {tab === 'alerts' && <AlertsTab t={t} fail={fail} />}
        {tab === 'movements' && <MovementsTab t={t} fail={fail} />}
        {tab === 'devices' && <DevicesTab t={t} fail={fail} ok={ok} />}
        {tab === 'adjust' && <AdjustTab t={t} fail={fail} ok={ok} />}
        {tab === 'returns' && <ReturnsTab t={t} fail={fail} ok={ok} />}
        {tab === 'supplier_returns' && <StockDocuments key="supplier-returns" transfer={false} />}
        {tab === 'transfers' && <StockDocuments key="transfers" transfer />}
        {tab === 'reconcile' && <ReconcileTab t={t} fail={fail} ok={ok} />}
      </div>
    </div>
  );
}

const Card = ({ children }) => (
  <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">{children}</div>
);

// ─────────────────────────────────────────────────────────────────────────────
// 1. STOCK OVERVIEW
// ─────────────────────────────────────────────────────────────────────────────
function StockTab({ t, fail, scoped }) {
  const [data, setData] = useState({ items: [] });
  const [val, setVal] = useState(null);
  const [search, setSearch] = useState('');
  const [history, setHistory] = useState(null);
  const [params, setParams] = useSearchParams();
  const onlyProduct = Number(params.get('product')) || null;
  
  useEffect(() => {
    const id = setTimeout(() => {
      api.get('/inventory/stock', { params: { search: search || undefined, product_id: onlyProduct || undefined } })
        .then((r) => setData(r.data.data)).catch(fail);
    }, 300);
    return () => clearTimeout(id);
  }, [search, onlyProduct]); // eslint-disable-line
  
  useEffect(() => {
    if (onlyProduct && !scoped) api.get(`/inventory/products/${onlyProduct}/history`).then((r) => setHistory(r.data.data)).catch(fail);
  }, [onlyProduct, scoped]); // eslint-disable-line
  
  useEffect(() => { 
    api.get('/inventory/valuation').then((r) => setVal(r.data.data)).catch(fail); 
  }, []); // eslint-disable-line
  
  const showHistory = (id) => api.get(`/inventory/products/${id}/history`).then((r) => setHistory(r.data.data)).catch(fail);

  return (
    <div className="space-y-6">
      {/* VALUATION KPIs */}
      {val && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-2">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 border-l-4 border-l-indigo-500">
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">{t('inv.stock_value', 'Total Stock Value')}</div>
            <div className="text-3xl font-black text-indigo-700">{money(val.total_value)}</div>
          </div>
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 border-l-4 border-l-blue-500">
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">{t('inv.units_on_hand', 'Units On Hand')}</div>
            <div className="text-3xl font-black text-gray-900">{val.total_units.toLocaleString()}</div>
          </div>
          <div className="bg-gray-50/80 rounded-2xl shadow-sm border border-gray-200 p-5 flex flex-col justify-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">{t('inv.costing_policy', 'Active Costing Policy')}</div>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-gray-700 flex items-center gap-1.5"><CheckCircle2 size={14} className="text-emerald-500"/> {t('inv.cost_wac', 'Weighted Average Cost (WAC)')}</span>
              <span className="text-xs font-bold text-gray-700 flex items-center gap-1.5"><CheckCircle2 size={14} className="text-emerald-500"/> {t('inv.cost_specific', 'Specific Identification (IMEI)')}</span>
            </div>
          </div>
        </div>
      )}

      {/* SEARCH & FILTERS */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full md:w-96">
          <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center pl-4 rtl:pr-4">
            <Search size={18} className="text-gray-400" />
          </div>
          <input className={`${input} pl-10 rtl:pr-10 bg-white`} placeholder={t('inv.search_stock', 'Search inventory by name, SKU...')} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {onlyProduct && (
          <button onClick={() => { setParams({}); setHistory(null); }} className="px-4 py-2.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-sm font-bold flex items-center gap-2 transition-colors hover:bg-indigo-100">
            <X size={16} /> {t('inv.show_all_products', 'Clear Filter')}
          </button>
        )}
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap sticky-table min-w-[720px]">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {['SKU', t('common.name'), t('inv.on_hand'), t('inv.reserved'), t('inv.available'), t('inv.on_order'), t('inv.avg_cost'), t('inv.stock_value')].map((h, i) => <th key={i} className={th}>{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.items.length === 0 ? (
                <tr><td colSpan="8" className="p-8 text-center text-gray-500 font-medium">{t('stockmgmt.no_match')}</td></tr>
              ) : (
                data.items.map((p) => (
                  <tr key={p.id} onClick={scoped ? undefined : () => showHistory(p.id)} className={`hover:bg-blue-50/50 transition-colors group ${scoped ? '' : 'cursor-pointer'}`}>
                    <td className="p-4 font-mono text-[11px] text-gray-500">{p.sku}</td>
                    <td className="p-4 font-bold text-gray-900">{p.name}{p.track_serial ? ' 📱' : ''}</td>
                    <td className="p-4 font-medium">{p.on_hand}</td>
                    <td className="p-4 text-amber-600 font-medium">{p.reserved > 0 ? p.reserved : '—'}</td>
                    <td className="p-4 font-black text-indigo-700">{p.available}</td>
                    <td className="p-4 text-gray-400 font-medium">{p.on_order > 0 ? p.on_order : '—'}</td>
                    <td className="p-4 text-gray-600">{p.track_serial ? '—' : money(p.avg_cost)}</td>
                    <td className="p-4 font-black text-gray-900">{money(p.stock_value)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* HISTORY MODAL / PANEL */}
      {history && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white w-full max-w-2xl h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
            <div className="p-6 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
              <div>
                <h3 className="font-black text-xl text-gray-900">{history.product.name}</h3>
                <span className="font-mono text-xs font-bold text-gray-500 bg-gray-200 px-2 py-0.5 rounded mt-1 inline-block">{history.product.sku}</span>
              </div>
              <div className="flex items-center gap-2">
                <Link to={`/admin/products?edit=${history.product.id}`} className="p-2 text-blue-600 hover:bg-blue-100 rounded-lg transition-colors" title={t('inv.edit_product')}>
                  <Pencil size={18} />
                </Link>
                <button onClick={() => { setHistory(null); if (onlyProduct) setParams({}); }} className="p-2 text-gray-400 hover:text-gray-900 hover:bg-gray-200 rounded-full transition-colors">
                  <X size={20}/>
                </button>
              </div>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1 space-y-8">
              
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-xl">
                  <p className="text-[10px] font-black uppercase text-emerald-800 tracking-wider mb-1">{t('inv.revenue', 'Revenue Generated')}</p>
                  <p className="text-xl font-black text-emerald-700">{money(history.sales_summary.revenue)}</p>
                  <p className="text-xs font-medium text-emerald-600 mt-1">{history.sales_summary.units_sold} {t('inv.units_sold', 'Units Sold')}</p>
                </div>
                <div className="bg-blue-50 border border-blue-100 p-4 rounded-xl">
                  <p className="text-[10px] font-black uppercase text-blue-800 tracking-wider mb-1">{t('inv.gross_margin', 'Gross Margin')}</p>
                  <p className="text-xl font-black text-blue-700">{money(history.sales_summary.gross_margin)}</p>
                  <p className="text-xs font-medium text-blue-600 mt-1">COGS: {money(history.sales_summary.cogs)}</p>
                </div>
              </div>
              
              {history.sales_summary.legacy_units_without_cost > 0 && (
                <div className="bg-amber-50 text-amber-700 p-3 rounded-lg text-xs font-medium border border-amber-200 flex gap-2">
                  <AlertTriangle size={16} /> Includes {history.sales_summary.legacy_units_without_cost} legacy sales with no cost data.
                </div>
              )}

              <div>
                <h4 className="text-sm font-black text-gray-900 uppercase tracking-wider mb-3 flex items-center gap-2"><Building2 size={16} className="text-indigo-500"/> {t('inv.stock_by_store', 'Stock By Location')}</h4>
                <div className="bg-white border border-gray-200 rounded-xl overflow-hidden divide-y divide-gray-100">
                  {history.stock_by_store.length === 0 ? <div className="p-4 text-sm text-gray-500 text-center">{t('stockmgmt.no_stock')}</div> : null}
                  {history.stock_by_store.map((s, i) => (
                    <div key={i} className="flex justify-between items-center p-4 bg-gray-50/50">
                      <span className="font-bold text-gray-700">{s.store_name}</span>
                      <span className="font-black text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full text-sm">{s.quantity}</span>
                    </div>
                  ))}
                </div>
              </div>

              {history.serial_status_counts.length > 0 && (
                <div>
                  <h4 className="text-sm font-black text-gray-900 uppercase tracking-wider mb-3 flex items-center gap-2"><Smartphone size={16} className="text-blue-500"/> {t('inv.devices_by_status', 'Device Status')}</h4>
                  <div className="flex flex-wrap gap-2">
                    {history.serial_status_counts.map((c, i) => (
                      <span key={i} className="px-3 py-1.5 rounded-lg bg-gray-100 border border-gray-200 text-xs font-bold text-gray-700">
                        {c.status}: <span className="text-indigo-600">{c.count}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h4 className="text-sm font-black text-gray-900 uppercase tracking-wider mb-3 flex items-center gap-2"><History size={16} className="text-orange-500"/> {t('inv.purchases', 'Purchase History')}</h4>
                <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-sm sticky-table min-w-[720px]">
                    <thead className="bg-gray-50">
                      <tr>{[t('inv.date'), t('inv.supplier'), t('inv.received'), t('inv.landed_cost')].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {history.purchases.length === 0 ? <tr><td colSpan="4" className="p-4 text-center text-gray-500">{t('stockmgmt.no_purchases')}</td></tr> : null}
                      {history.purchases.map((p, i) => (
                        <tr key={i}>
                          <td className="p-3 text-xs text-gray-500 whitespace-nowrap">{String(p.purchase_date).slice(0, 10)}</td>
                          <td className="p-3 font-bold text-gray-800">{p.supplier_name}</td>
                          <td className="p-3 font-medium">{p.quantity_received}/{p.quantity_ordered}</td>
                          <td className="p-3 font-black text-gray-900">{money(p.unit_landed_cost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. ALERTS TAB
// ─────────────────────────────────────────────────────────────────────────────
function AlertsTab({ t, fail }) {
  const [rows, setRows] = useState([]);
  useEffect(() => { api.get('/inventory/alerts').then((r) => setRows(r.data.data)).catch(fail); }, []); // eslint-disable-line
  
  const getAlertStyle = (level) => {
    if (level === 'out_of_stock') return 'bg-red-100 text-red-700 border-red-200';
    if (level === 'below_minimum') return 'bg-amber-100 text-amber-700 border-amber-200';
    return 'bg-blue-100 text-blue-700 border-blue-200';
  };

  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-sm whitespace-nowrap sticky-table min-w-[720px]">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>{['SKU', t('common.name'), t('inv.on_hand'), t('inv.min_stock'), t('inv.on_order'), 'Status'].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.length === 0 ? <tr><td colSpan="6" className="p-8 text-center text-gray-500 font-medium">{t('stockmgmt.no_alerts')}</td></tr> : null}
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                <td className="p-4 font-mono text-[11px] text-gray-500">{r.sku}</td>
                <td className="p-4 font-bold text-gray-900">{r.name}</td>
                <td className={`p-4 font-black ${r.on_hand === 0 ? 'text-red-600' : 'text-amber-600'}`}>{r.on_hand}</td>
                <td className="p-4 text-gray-500 font-medium">{r.min_stock ?? '—'}</td>
                <td className="p-4 text-gray-500 font-medium">{r.on_order > 0 ? r.on_order : '—'}</td>
                <td className="p-4">
                  <span className={`px-2.5 py-1 text-[10px] font-black uppercase tracking-wider rounded-full border ${getAlertStyle(r.level)}`}>
                    {t(`inv.level_${r.level}`, r.level.replace(/_/g, ' '))}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. MOVEMENTS (LEDGER) TAB
// ─────────────────────────────────────────────────────────────────────────────
function MovementsTab({ t, fail }) {
  const [rows, setRows] = useState([]);
  const [type, setType] = useState('');
  useEffect(() => { 
    api.get('/inventory/movements', { params: { movement_type: type || undefined, limit: 100 } })
      .then((r) => setRows(r.data.data.items)).catch(fail); 
  }, [type]); // eslint-disable-line
  
  const types = ['opening_balance', 'purchase_receipt', 'sale', 'sale_reversal', 'customer_return', 'supplier_return', 'transfer_in', 'transfer_out', 'adjustment_in', 'adjustment_out', 'damage'];
  
  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200 flex items-center gap-3">
        <label className="text-sm font-bold text-gray-700 whitespace-nowrap">{t('stockmgmt.filter_type')}</label>
        <select className={`${input} max-w-xs`} value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">{t('common.all', 'All Movements')}</option>
          {types.map((x) => <option key={x} value={x}>{x.replace(/_/g, ' ')}</option>)}
        </select>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap sticky-table min-w-[720px]">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>{[t('inv.date'), t('inv.product'), t('inv.type'), 'Delta', t('inv.unit_cost'), t('inv.reference'), t('inv.reason')].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.length === 0 ? <tr><td colSpan="7" className="p-8 text-center text-gray-500 font-medium">{t('stockmgmt.no_movements')}</td></tr> : null}
              {rows.map((m) => {
                const isOut = m.quantity_out > 0;
                const qty = isOut ? m.quantity_out : m.quantity_in;
                return (
                  <tr key={m.id} className="hover:bg-gray-50 transition-colors">
                    <td className="p-4 text-xs font-medium text-gray-500">{new Date(m.movement_date).toLocaleString()}</td>
                    <td className="p-4">
                      <div className="font-bold text-gray-900">{m.product_name}</div>
                      {m.imei_1 ? <div className="font-mono text-[10px] text-indigo-500 font-bold mt-0.5">{m.imei_1}</div> : null}
                    </td>
                    <td className="p-4 text-xs font-bold text-gray-600 uppercase">{m.movement_type.replace(/_/g, ' ')}</td>
                    <td className="p-4">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-black ${isOut ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>
                        {isOut ? <ArrowDownRight size={14}/> : <ArrowUpRight size={14}/>} {qty}
                      </span>
                    </td>
                    <td className="p-4 text-gray-600 font-medium">{m.unit_cost ? money(m.unit_cost) : '—'}</td>
                    <td className="p-4 text-xs text-gray-500 font-mono">{m.reference_type} #{m.reference_id}</td>
                    <td className="p-4 text-xs text-gray-500 truncate max-w-[200px]" title={m.reason}>{m.reason || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. DEVICE TRACKER (IMEI) TAB
// ─────────────────────────────────────────────────────────────────────────────
function DevicesTab({ t, fail, ok }) {
  const [code, setCode] = useState('');
  const [d, setD] = useState(null);
  const [isSearching, setIsSearching] = useState(false);

  const lookup = async (e) => { 
    e?.preventDefault(); 
    if (!code.trim()) return;
    setIsSearching(true);
    try { 
      const res = await api.get('/inventory/serials/lookup', { params: { code } });
      setD(res.data.data); 
    } catch (err) { 
      setD(null); 
      fail(err); 
    } finally {
      setIsSearching(false);
    }
  };

  const change = async (to) => {
    const reason = window.prompt(t('inv.reason', 'Reason for status change:')); 
    if (!reason) return;
    try { 
      await api.post(`/inventory/serials/${d.id}/status`, { to, reason, idempotency_key: newKey() }); 
      ok(t('inv.saved')); 
      await lookup(); 
    } catch (err) { fail(err); }
  };

  const next = { in_stock: ['reserved', 'damaged'], reserved: ['in_stock'], repair: ['in_stock', 'damaged'], damaged: ['repair'] }[d?.status] || [];
  
  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <form onSubmit={lookup} className="flex gap-3 bg-white p-4 rounded-2xl shadow-sm border border-gray-200">
        <div className="relative flex-1">
          <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center pl-4 rtl:pr-4">
            <Smartphone size={20} className="text-gray-400" />
          </div>
          <input className={`${input} pl-11 rtl:pr-11 font-mono text-lg py-3`} placeholder={t('inv.scan_imei', 'Scan or enter IMEI / S/N...')} value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
        </div>
        <button disabled={isSearching} className="bg-blue-600 hover:bg-blue-700 text-white px-8 rounded-xl font-bold transition-all disabled:opacity-50 flex items-center gap-2">
          {isSearching ? <RefreshCw size={18} className="animate-spin" /> : <Search size={18} />} {t('inv.search', 'Search')}
        </button>
      </form>

      {d && (
        <div className="bg-white rounded-2xl shadow-lg border border-gray-200 overflow-hidden animate-in slide-in-from-bottom-4">
          {/* Header */}
          <div className="bg-gray-900 p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <div className="font-black text-2xl text-white mb-2">{d.product_name}</div>
              <div className="font-mono text-sm text-gray-400 flex flex-wrap gap-4">
                <span><b className="text-gray-300">{t('stockmgmt.imei1')}</b> {d.imei_1 || '—'}</span>
                <span><b className="text-gray-300">{t('stockmgmt.imei2')}</b> {d.imei_2 || '—'}</span>
                <span><b className="text-gray-300">S/N:</b> {d.serial_number || '—'}</span>
              </div>
            </div>
            <span className="px-4 py-1.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-black text-sm uppercase tracking-widest shadow-sm">
              {d.status.replace(/_/g, ' ')}
            </span>
          </div>

          <div className="p-6 space-y-8">
            {/* Context Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                <p className="text-[10px] font-black uppercase text-gray-500 tracking-wider mb-2">{t('stockmgmt.sourcing')}</p>
                <p className="font-bold text-gray-900 text-sm">{d.supplier_name || '—'}</p>
                <p className="text-xs text-gray-500 mt-1">{d.purchase_number} · {d.supplier_invoice_number || 'No invoice'}</p>
                <p className="text-sm font-bold text-gray-900 mt-3">{t('inv.unit_cost', 'Cost')}: {money(d.unit_cost)}</p>
              </div>
              
              <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                <p className="text-[10px] font-black uppercase text-gray-500 tracking-wider mb-2">{t('stockmgmt.location_warranty')}</p>
                <p className="font-bold text-gray-900 text-sm mb-2">{t('inv.store', 'Store')}: <span className="text-indigo-600">{d.store_name}</span></p>
                <p className="text-xs text-gray-600 font-medium">{t('inv.warranty', 'Warranty')}: <span className="font-bold text-gray-900">{d.warranty_status}</span></p>
                {d.warranty_end_date && (
                  <p className="text-[10px] text-gray-500 mt-1">({String(d.warranty_start_date).slice(0, 10)} → {String(d.warranty_end_date).slice(0, 10)})</p>
                )}
              </div>

              <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 flex flex-col justify-center gap-2">
                <p className="text-[10px] font-black uppercase text-gray-500 tracking-wider mb-1">{t('daily.actions')}</p>
                {next.length === 0 ? <p className="text-xs text-gray-400 italic">{t('stockmgmt.no_transitions')}</p> : null}
                <div className="flex flex-wrap gap-2">
                  {next.map((n) => (
                    <button key={n} onClick={() => change(n)} className="w-full px-3 py-2 bg-white rounded-lg border border-gray-300 shadow-sm font-bold text-xs text-gray-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition-colors uppercase">
                      Mark as {n.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Sales History */}
            {d.sales.length > 0 && (
              <div>
                <h4 className="text-sm font-black text-gray-900 uppercase tracking-wider mb-3 border-b border-gray-100 pb-2">{t('stockmgmt.sales_records')}</h4>
                <div className="space-y-2">
                  {d.sales.map((s) => (
                    <div key={s.id} className="flex justify-between items-center p-3 rounded-lg bg-emerald-50 border border-emerald-100">
                      <div>
                        <div className="font-bold text-emerald-900 text-sm">Sale #{s.id} <span className="text-emerald-700 font-normal ml-2">{new Date(s.sold_at).toLocaleString()}</span></div>
                        {s.customer_name && <div className="text-xs text-emerald-800 mt-0.5">{s.customer_name} {s.customer_phone || ''}</div>}
                      </div>
                      <div className="text-end">
                        <div className="font-black text-lg text-emerald-700">{money(s.sale_price)}</div>
                        <div className="text-[10px] font-bold uppercase tracking-wider space-x-2 mt-0.5">
                          {s.is_voided && <span className="text-red-600 bg-red-100 px-1.5 rounded">{t('ledger.voided')}</span>}
                          {s.returned_at && <span className="text-amber-600 bg-amber-100 px-1.5 rounded">{t('stockmgmt.returned')}</span>}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Lifecycle Timeline */}
            <div>
              <h4 className="text-sm font-black text-gray-900 uppercase tracking-wider mb-3 border-b border-gray-100 pb-2">{t('stockmgmt.device_timeline')}</h4>
              <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
                <table className="w-full text-sm sticky-table min-w-[720px]">
                  <tbody className="divide-y divide-gray-100">
                    {d.movements.map((m, i) => (
                      <tr key={m.id} className={i % 2 === 0 ? 'bg-gray-50/50' : 'bg-white'}>
                        <td className="p-3 text-xs text-gray-500 font-medium whitespace-nowrap w-40">{new Date(m.movement_date).toLocaleString()}</td>
                        <td className="p-3 font-bold text-gray-800 uppercase text-xs tracking-wider">{m.movement_type.replace(/_/g, ' ')}</td>
                        <td className="p-3 text-xs text-gray-600">{m.reason || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. ADJUSTMENTS TAB
// ─────────────────────────────────────────────────────────────────────────────
function AdjustTab({ t, fail, ok }) {
  const [products, setProducts] = useState([]);
  const [list, setList] = useState([]);
  const [f, setF] = useState({ adjustment_type: 'count', reason: '', product_id: '', counted_quantity: '', code: '' });
  const [key, setKey] = useState(newKey());
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(() => api.get('/inventory/adjustments').then((r) => setList(r.data.data)).catch(fail), []); // eslint-disable-line
  useEffect(() => { api.get('/products').then((r) => setProducts(r.data.data)).catch(fail); load(); }, [load]); // eslint-disable-line
  
  const prod = products.find((p) => p.id === Number(f.product_id));
  
  const submit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const item = prod?.track_serial ? { serial_code: f.code } : { product_id: Number(f.product_id), counted_quantity: Number(f.counted_quantity) };
      await api.post('/inventory/adjustments', { idempotency_key: key, adjustment_type: f.adjustment_type, reason: f.reason, items: [item] });
      setKey(newKey()); 
      setF({ ...f, counted_quantity: '', code: '' }); 
      ok(t('inv.saved', 'Adjustment saved successfully.')); 
      load();
    } catch (err) { 
      fail(err); 
    } finally {
      setSubmitting(false);
    }
  };
  
  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <h3 className="text-sm font-black text-gray-900 uppercase tracking-wider border-b border-gray-100 pb-3 mb-5">{t('stockmgmt.post_adjustment')}</h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-1.5">{t('inv.type', 'Type')}</label>
            <select className={`${input} bg-white`} value={f.adjustment_type} onChange={(e) => setF({ ...f, adjustment_type: e.target.value })}>
              {['count', 'correction', 'damage', 'found', 'loss'].map((x) => <option key={x} value={x}>{t(`inv.adj_${x}`, x.toUpperCase())}</option>)}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-1.5">{t('inv.product', 'Product')}</label>
            <ProductSearchSelect
              required
              showStock
              products={products}
              value={f.product_id}
              onChange={(id) => setF({ ...f, product_id: id })}
              getLabel={(p) => `${p.name}${p.track_serial ? ' 📱' : ` (Stock: ${p.stock_quantity})`}`}
              inputClass={`${input} bg-white`}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-1.5">
              {prod?.track_serial ? 'IMEI / S/N' : t('inv.counted_qty', 'Counted Qty')}
            </label>
            {prod?.track_serial ? (
              <input required className={`${input} font-mono bg-gray-50`} placeholder={t('inv.scan_imei')} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
            ) : (
              <input required type="number" min="0" className={`${input} font-black`} placeholder="e.g. 15" value={f.counted_quantity} onChange={(e) => setF({ ...f, counted_quantity: e.target.value })} disabled={!f.product_id} />
            )}
          </div>
          <div className="lg:col-span-3">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-1.5">{t('inv.reason', 'Reason')}</label>
            <input required minLength={3} className={input} placeholder={t('stockmgmt.correction_reason_placeholder')} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
          </div>
          <div className="flex items-end h-full">
            <button disabled={submitting} className="w-full bg-blue-600 text-white px-5 py-2.5 rounded-xl font-bold text-sm hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-sm">
              {submitting ? 'Posting...' : t('inv.post_adjustment', 'Post Adjustment')}
            </button>
          </div>
        </div>
      </form>

      <Card>
        <div className="bg-gray-50 p-4 border-b border-gray-100">
          <h3 className="text-sm font-black text-gray-700 uppercase tracking-wider">{t('stockmgmt.adjustment_history')}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap sticky-table min-w-[720px]">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>{['#', t('inv.type'), t('inv.reason'), t('inv.items'), t('inv.by'), t('inv.date')].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {list.length === 0 ? <tr><td colSpan="6" className="p-8 text-center text-gray-500 font-medium">{t('stockmgmt.no_adjustments')}</td></tr> : null}
              {list.map((a) => (
                <tr key={a.id} className="hover:bg-gray-50 transition-colors">
                  <td className="p-4 font-bold text-gray-900 text-xs">{a.adjustment_number}</td>
                  <td className="p-4 text-xs font-black uppercase text-indigo-700 tracking-wider">{a.adjustment_type}</td>
                  <td className="p-4 text-gray-600 truncate max-w-[200px]" title={a.reason}>{a.reason}</td>
                  <td className="p-4 font-bold text-gray-900">{a.item_count}</td>
                  <td className="p-4 text-sm font-medium text-gray-600">{a.created_by_name}</td>
                  <td className="p-4 text-xs text-gray-500">{new Date(a.posted_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. RETURNS TAB
// ─────────────────────────────────────────────────────────────────────────────
function ReturnsTab({ t, fail, ok }) {
  const [rows, setRows] = useState([]);
  const load = useCallback(() => api.get('/inventory/customer-returns').then((r) => setRows(r.data.data)).catch(fail), []); // eslint-disable-line
  useEffect(() => { load(); }, [load]);
  
  const inspect = async (id, disposition) => {
    const notes = window.prompt(t('inv.inspection_notes', 'Inspection Notes:')) || '';
    try { 
      await api.post(`/inventory/customer-returns/${id}/inspect`, { disposition, notes }); 
      ok(t('inv.saved', 'Return inspected and processed.')); 
      load(); 
    } catch (err) { fail(err); }
  };
  
  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-sm whitespace-nowrap sticky-table min-w-[720px]">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>{['#', t('inv.product'), 'IMEI / S/N', t('inv.reason'), t('common.status', 'Status'), 'Actions'].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.length === 0 ? <tr><td colSpan="6" className="p-8 text-center text-gray-500 font-medium">{t('stockmgmt.no_pending_returns')}</td></tr> : null}
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                <td className="p-4 font-bold text-gray-900 text-xs">{r.return_number}</td>
                <td className="p-4 font-bold text-gray-800">{r.product_name}{r.quantity > 1 ? ` ×${r.quantity}` : ''}</td>
                <td className="p-4 font-mono text-[11px] text-indigo-600 font-bold">{r.imei_1 || r.serial_number || '—'}</td>
                <td className="p-4 text-gray-600 text-sm truncate max-w-[200px]" title={r.reason}>{r.reason}</td>
                <td className="p-4">
                  <span className={`px-2.5 py-1 text-[10px] font-black uppercase tracking-wider rounded-full border ${r.status === 'inspected' ? 'bg-gray-100 text-gray-600 border-gray-200' : 'bg-amber-100 text-amber-700 border-amber-200'}`}>
                    {r.status === 'inspected' ? r.disposition : t('inv.pending_inspection', 'Pending')}
                  </span>
                </td>
                <td className="p-4 space-x-2 flex">
                  {r.status === 'pending_inspection' ? (
                    <>
                      <button onClick={() => inspect(r.id, 'restock')} className="px-3 py-1.5 rounded-lg bg-green-50 text-green-700 hover:bg-green-100 border border-green-200 text-xs font-bold transition-colors">{t('inv.restock', 'Restock')}</button>
                      {r.serial_id && <button onClick={() => inspect(r.id, 'repair')} className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 text-xs font-bold transition-colors">{t('inv.repair', 'Repair')}</button>}
                      <button onClick={() => inspect(r.id, 'damaged')} className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 text-xs font-bold transition-colors">{t('inv.damaged', 'Damaged')}</button>
                    </>
                  ) : <span className="text-xs text-gray-400 font-medium">{t('stockmgmt.processed')}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. RECONCILE TAB
// ─────────────────────────────────────────────────────────────────────────────
function ReconcileTab({ t, fail, ok }) {
  const [res, setRes] = useState(null);
  const [loading, setLoading] = useState(false);
  
  const run = async () => {
    setLoading(true);
    try {
      const r = await api.get('/inventory/reconcile');
      setRes(r.data.data);
    } catch(err) { fail(err); } finally { setLoading(false); }
  };
  
  const rebuild = async () => {
    if (!window.confirm(t('inv.rebuild_confirm', 'Are you sure you want to rebuild inventory totals?'))) return;
    setLoading(true);
    try { 
      const r = await api.post('/inventory/reconcile/rebuild', { confirm: true }); 
      setRes(r.data.data); 
      ok(t('inv.saved', 'Rebuilt successfully.')); 
    } catch (err) { fail(err); } finally { setLoading(false); }
  };
  
  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h3 className="font-black text-lg text-gray-900">{t('stockmgmt.db_reconciliation')}</h3>
          <p className="text-sm text-gray-500 font-medium mt-1">{t('stockmgmt.reconcile_desc')}</p>
        </div>
        <div className="flex gap-3">
          {res && !res.ok && (
            <button onClick={rebuild} disabled={loading} className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-5 py-2.5 rounded-xl font-bold text-sm transition-colors shadow-sm disabled:opacity-50">
              {t('inv.rebuild', 'Rebuild Now')}
            </button>
          )}
          <button onClick={run} disabled={loading} className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl font-bold text-sm transition-all active:scale-95 shadow-sm disabled:opacity-50 flex items-center gap-2">
            {loading && <RefreshCw size={16} className="animate-spin" />}
            {t('inv.run_check', 'Run Audit Check')}
          </button>
        </div>
      </div>
      
      {res && (
        res.ok ? (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-8 text-center flex flex-col items-center gap-3 animate-in fade-in zoom-in-95">
            <ShieldCheck size={48} className="text-emerald-500" />
            <div>
              <h3 className="text-xl font-black text-emerald-800">{t('inv.reconciled_ok', 'All Systems Optimal')}</h3>
              <p className="text-emerald-600 font-medium mt-1">{t('stockmgmt.no_discrepancies')}</p>
            </div>
          </div>
        ) : (
          <Card>
            <div className="bg-red-50 p-4 border-b border-red-100">
              <h3 className="text-sm font-black text-red-800 uppercase tracking-wider flex items-center gap-2">
                <AlertTriangle size={18} /> Discrepancies Found ({res.problems.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm sticky-table min-w-[720px]">
                <tbody className="divide-y divide-gray-100">
                  {res.problems.map((p, i) => (
                    <tr key={i} className="hover:bg-red-50/30 transition-colors">
                      <td className="p-4 font-bold text-gray-900 whitespace-nowrap">{p.check}</td>
                      <td className="p-4 text-gray-600 whitespace-nowrap">Product {p.product_id} {p.store_id ? `· Store ${p.store_id}` : ''}</td>
                      <td className="p-4 font-mono text-[11px] text-gray-500 break-all">{JSON.stringify(p)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      )}
    </div>
  );
}

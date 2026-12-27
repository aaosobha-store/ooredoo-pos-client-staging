import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../../api/axios';
import { useLanguage } from '../../context/LanguageContext';
import { 
  ClipboardList, Plus, Trash2, PackageCheck, X, 
  ShoppingCart, AlertTriangle, Banknote,
  Clock, FileText, RefreshCw, ArrowLeft
} from 'lucide-react';
import { money, apiError, newKey, parseDeviceLines } from '../../utils/inventoryUi';
import ProductSearchSelect from '../../components/Productsearchselect';
import { useAuth } from '../../hooks/useAuth';

const input = 'w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow';
const label = 'block text-xs font-bold text-gray-500 mb-1.5 uppercase tracking-wider';
const EMPTY_LINE = { product_id: '', quantity: 1, unit_purchase_price: '', discount_amount: '', tax_rate: '', tax_recoverable: true };

const STATUS_STYLE = { 
  draft: 'bg-gray-100 text-gray-700 border-gray-200', 
  ordered: 'bg-blue-100 text-blue-700 border-blue-200', 
  partially_received: 'bg-amber-100 text-amber-700 border-amber-200 animate-pulse', 
  received: 'bg-emerald-100 text-emerald-700 border-emerald-200', 
  cancelled: 'bg-red-100 text-red-700 border-red-200' 
};

export default function Purchases() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const storeId = user?.storeId;
  const [rows, setRows] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [stores, setStores] = useState([]);
  const [form, setForm] = useState(null);
  const [detail, setDetail] = useState(null);
  const [receiving, setReceiving] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, s, pr, storeResponse] = await Promise.all([
        api.get('/purchases'), api.get('/purchases/options'), api.get('/products'), api.get('/stores'),
      ]);
      setRows(p.data.data.items); 
      setSuppliers(s.data.data); 
      setProducts(pr.data.data.filter((x) => x.is_active));
      setStores(storeResponse.data.data);
    } catch(e) {
      setError(apiError(e, t('common.action_failed')));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => scheduleLoad(load), [load]);

  const open = async (id) => { 
    setBusy(true); setError(''); setReceiving(null); 
    try {
      const r = await api.get(`/purchases/${id}`); 
      setDetail(r.data.data); 
    } catch (e) {
      setError(apiError(e, t('common.action_failed')));
    } finally {
      setBusy(false);
    }
  };

  const estimate = useMemo(() => {
    if (!form) return 0;
    const lines = form.items.reduce((s, l) => {
      const net = (Number(l.quantity) || 0) * (Number(l.unit_purchase_price) || 0) - (Number(l.discount_amount) || 0);
      return s + net + net * (Number(l.tax_rate) || 0) / 100;
    }, 0);
    return lines + (Number(form.additional_costs) || 0);
  }, [form]);

  const stats = useMemo(() => {
    return {
      activeOrders: rows.filter(r => ['draft', 'ordered', 'partially_received'].includes(r.status)).length,
      pendingReceipt: rows.filter(r => ['ordered', 'partially_received'].includes(r.status)).length,
      totalDue: rows.reduce((acc, r) => acc + (Number(r.amount_due) || 0), 0)
    };
  }, [rows]);

  const submit = async (confirm) => {
    if (!form.store_id) { setError(t('inv.receiving_store_required', 'Select a receiving store.')); return; }
    if (!form.supplier_id) { setError(t('inv.supplier_required', 'Please select a supplier.')); return; }
    if (form.items.some(i => !i.product_id)) { setError(t('inv.product_required', 'Please select a product for all lines.')); return; }
    
    setBusy(true); setError('');
    try {
      const body = {
        supplier_id: Number(form.supplier_id), supplier_invoice_number: form.supplier_invoice_number || undefined,
        store_id: Number(form.store_id),
        purchase_date: form.purchase_date || undefined, additional_costs: form.additional_costs || 0,
        additional_cost_allocation: form.additional_cost_allocation, notes: form.notes || undefined,
        status: confirm ? 'ordered' : 'draft', idempotency_key: form.key,
        items: form.items.map((l) => ({
          product_id: Number(l.product_id), quantity: Number(l.quantity), unit_purchase_price: l.unit_purchase_price,
          discount_amount: l.discount_amount || 0, ...(l.tax_rate !== '' ? { tax_rate: l.tax_rate } : {}), tax_recoverable: l.tax_recoverable,
        })),
      };
      const r = await api.post('/purchases', body);
      setForm(null); await load(); setDetail(r.data.data);
    } catch (err) { setError(apiError(err, t('common.action_failed'))); } finally { setBusy(false); }
  };

  const act = async (path, body) => {
    setBusy(true); setError('');
    try { 
      await api.post(`/purchases/${detail.id}/${path}`, body || {}); 
      await load(); 
      await open(detail.id); 
    } catch (err) { setError(apiError(err, t('common.action_failed'))); } finally { setBusy(false); }
  };

  const startReceive = () => setReceiving({
    key: newKey(),
    lines: Object.fromEntries(detail.items.filter((i) => i.quantity_remaining > 0).map((i) => [i.id, { qty: i.quantity_remaining, devices: '' }])),
  });

  const doReceive = async () => {
    setBusy(true); setError('');
    try {
      const items = detail.items.filter((i) => receiving.lines[i.id] && Number(receiving.lines[i.id].qty) > 0).map((i) => ({
        purchase_item_id: i.id, quantity: Number(receiving.lines[i.id].qty),
        ...(i.track_serial ? { serials: parseDeviceLines(receiving.lines[i.id].devices) } : {}),
      }));
      await api.post(`/purchases/${detail.id}/receive`, { idempotency_key: receiving.key, items });
      setReceiving(null); await load(); await open(detail.id);
    } catch (err) { setError(apiError(err, t('common.action_failed'))); } finally { setBusy(false); }
  };

  const setLine = (i, patch) => setForm({ ...form, items: form.items.map((l, k) => (k === i ? { ...l, ...patch } : l)) });

  // ---------------------------------------------------------------------------
  // MAIN RENDER
  // ---------------------------------------------------------------------------
  if (loading && rows.length === 0) {
    return <div className="p-12 flex justify-center"><RefreshCw className="animate-spin text-blue-600" size={32} /></div>;
  }

  return (
    <div className="space-y-6 pb-12 text-start relative">
      
      {/* HEADER */}
      {!form && !detail && (
        <>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-gray-200 pb-4 gap-4">
            <div>
              <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2 tracking-tight">
                <ClipboardList className="text-blue-600" /> {t('inv.purchases', 'Purchases & Orders')}
              </h1>
              <p className="text-sm text-gray-500 font-medium mt-1">{t('purchases.subtitle')}</p>
            </div>
            <button 
              onClick={() => { setDetail(null); setForm({ key: newKey(), store_id: storeId ?? '', supplier_id: '', supplier_invoice_number: '', purchase_date: '', additional_costs: '', additional_cost_allocation: 'by_value', notes: '', items: [{ ...EMPTY_LINE }] }); }}
              className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-bold text-sm transition-all active:scale-95 shadow-sm w-full sm:w-auto"
            >
              <Plus size={18} /> {t('inv.new_purchase', 'Create Purchase Order')}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200">
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('purchases.active_orders')}</p>
              <p className="mt-1 text-2xl font-black text-blue-600 flex items-center gap-2">
                <ShoppingCart size={20} className="opacity-70" /> {stats.activeOrders}
              </p>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200">
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('purchases.pending_receipts')}</p>
              <p className="mt-1 text-2xl font-black text-amber-600 flex items-center gap-2">
                <Clock size={20} className="opacity-70" /> {stats.pendingReceipt}
              </p>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200">
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('purchases.total_balance_due')}</p>
              <p className="mt-1 text-2xl font-black text-red-600 flex items-center gap-2">
                <Banknote size={20} className="opacity-70" /> {money(stats.totalDue)}
              </p>
            </div>
          </div>
        </>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-sm font-bold flex items-center gap-2 animate-in fade-in">
          <AlertTriangle size={18} /> {error}
        </div>
      )}

      {/* CREATE PURCHASE FORM */}
      {form && (
        <div className="bg-white rounded-3xl shadow-xl border border-gray-200 overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-300">
          <div className="bg-gray-50/80 border-b border-gray-100 p-6 flex justify-between items-center sticky top-0 z-10">
            <div>
              <h2 className="text-xl font-black text-gray-900 flex items-center gap-2"><FileText className="text-blue-600"/> {t('purchases.new_po')}</h2>
              <p className="text-xs text-gray-500 font-medium mt-1">{t('purchases.draft_subtitle')}</p>
            </div>
            <button onClick={() => setForm(null)} className="p-2 bg-white rounded-full text-gray-400 hover:text-gray-900 shadow-sm border border-gray-200 transition-colors"><X size={20}/></button>
          </div>

          <div className="p-6 space-y-8">
            <div>
              <h3 className="text-sm font-black text-gray-800 uppercase tracking-widest border-b border-gray-100 pb-2 mb-4">{t('purchases.supplier_invoice_info')}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                <div>
                  <label className={label}>{t('inv.supplier', 'Supplier')} *</label>
                  <select required className={`${input} bg-white`} value={form.supplier_id} onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}>
                    <option value="">— {t('common.choose')} —</option>
                    {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <label className={label}>{t('inv.receiving_store', 'Receiving store')}
                  <select required className={input} value={form.store_id} disabled={!!storeId}
                    onChange={e => setForm({ ...form, store_id: e.target.value })}>
                    <option value="">{t('layout.active_store')}</option>
                    {stores.filter(store => !storeId || store.id === storeId).map(store => <option key={store.id} value={store.id}>{store.name}</option>)}
                  </select>
                </label>
                <div><label className={label}>{t('inv.supplier_invoice', 'Invoice #')}</label><input className={input} value={form.supplier_invoice_number} onChange={(e) => setForm({ ...form, supplier_invoice_number: e.target.value })} placeholder={t('purchases.inv_placeholder')} /></div>
                <div><label className={label}>{t('inv.date', 'Order Date')}</label><input type="date" className={input} value={form.purchase_date} onChange={(e) => setForm({ ...form, purchase_date: e.target.value })} /></div>
                <div><label className={label}>{t('inv.additional_costs', 'Shipping / Extra Costs')}</label><input type="number" step="0.01" min="0" className={input} value={form.additional_costs} onChange={(e) => setForm({ ...form, additional_costs: e.target.value })} placeholder="0.00" /></div>
                <div>
                  <label className={label}>{t('inv.allocation_rule', 'Cost Allocation')}</label>
                  <select className={`${input} bg-white`} value={form.additional_cost_allocation} onChange={(e) => setForm({ ...form, additional_cost_allocation: e.target.value })}>
                    <option value="by_value">{t('inv.by_value', 'By Value (Price)')}</option>
                    <option value="by_quantity">{t('inv.by_quantity', 'By Quantity')}</option>
                  </select>
                </div>
                <div className="lg:col-span-3"><label className={label}>{t('inv.notes', 'Notes')}</label><input className={input} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder={t('purchases.notes_placeholder')} /></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between items-end border-b border-gray-100 pb-2 mb-4">
                <h3 className="text-sm font-black text-gray-800 uppercase tracking-widest">{t('purchases.order_items')}</h3>
                <button type="button" onClick={() => setForm({ ...form, items: [...form.items, { ...EMPTY_LINE }] })} className="text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors"><Plus size={14} /> {t('inv.add_line', 'Add Line')}</button>
              </div>
              
              <div className="overflow-x-auto border border-gray-200 rounded-xl">
                <table className="w-full text-sm whitespace-nowrap sticky-table min-w-[720px]">
                  <thead className="bg-gray-50">
                    <tr className="text-[10px] font-black uppercase text-gray-500 text-start">
                      <th className="p-3 text-start">{t('inv.product', 'Product')}</th>
                      <th className="p-3 w-24 text-start">{t('inv.qty', 'Qty')}</th>
                      <th className="p-3 w-32 text-start">{t('inv.unit_price', 'Unit Price')}</th>
                      <th className="p-3 w-28 text-start">{t('inv.discount', 'Discount')}</th>
                      <th className="p-3 w-24 text-start">{t('inv.tax_pct', 'Tax %')}</th>
                      <th className="p-3 text-center" title={t('purchases.tax_recoverable')}>T.R.</th>
                      <th className="p-3 text-center w-12"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {form.items.map((l, i) => (
                    <tr key={i} className="hover:bg-gray-50/50">
                      <td className="p-2 min-w-[16rem]">
                        <ProductSearchSelect
                          products={products}
                          value={l.product_id}
                          onChange={(id, p) => setLine(i, { product_id: id, tax_rate: p ? p.tax_rate : '' })}
                          getLabel={(p) => `${p.sku ? `${p.sku} · ` : ''}${p.name}${p.track_serial ? ' 📱' : ''}`}
                          inputClass={`${input} py-2`}
                        />
                      </td>
                      <td className="p-2"><input type="number" min="1" className={`${input} py-2 font-bold`} value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} /></td>
                      <td className="p-2"><input type="number" step="0.01" min="0" className={`${input} py-2 font-bold text-gray-900`} value={l.unit_purchase_price} onChange={(e) => setLine(i, { unit_purchase_price: e.target.value })} /></td>
                      <td className="p-2"><input type="number" step="0.01" min="0" className={`${input} py-2`} value={l.discount_amount} onChange={(e) => setLine(i, { discount_amount: e.target.value })} /></td>
                      <td className="p-2"><input type="number" step="0.01" min="0" max="100" className={`${input} py-2`} value={l.tax_rate} onChange={(e) => setLine(i, { tax_rate: e.target.value })} /></td>
                      <td className="p-2 text-center"><input type="checkbox" checked={l.tax_recoverable} onChange={(e) => setLine(i, { tax_recoverable: e.target.checked })} className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" /></td>
                      <td className="p-2 text-center">
                        <button type="button" disabled={form.items.length === 1} onClick={() => setForm({ ...form, items: form.items.filter((_, k) => k !== i) })} className="p-1.5 text-red-500 hover:bg-red-50 rounded-md disabled:opacity-30 transition-colors"><Trash2 size={16} /></button>
                      </td>
                    </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between border-t border-gray-100 pt-6 gap-4">
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 w-full sm:w-auto">
                <div className="text-[10px] font-black uppercase tracking-wider text-gray-500">{t('inv.estimated_total', 'Estimated Total')}</div>
                <div className="text-2xl font-black text-gray-900">{money(estimate)}</div>
                <div className="text-[10px] text-gray-400 mt-1">{t('inv.server_recalculates', 'Server will recalculate exactly on save.')}</div>
              </div>
              <div className="flex gap-3 w-full sm:w-auto">
                <button onClick={() => setForm(null)} className="flex-1 sm:flex-none px-6 py-3 text-sm font-bold bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors shadow-sm">{t('common.cancel')}</button>
                <button disabled={busy} onClick={() => submit(false)} className="flex-1 sm:flex-none px-6 py-3 text-sm font-bold bg-gray-700 hover:bg-gray-800 text-white rounded-xl disabled:opacity-50 transition-colors shadow-sm">{t('inv.save_draft', 'Save Draft')}</button>
                <button disabled={busy} onClick={() => submit(true)} className="flex-1 sm:flex-none px-6 py-3 text-sm font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50 transition-all active:scale-95 shadow-sm">{t('inv.save_confirm', 'Place Order')}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PURCHASE DETAIL / RECEIVING VIEW */}
      {detail && (
        <div className="bg-white rounded-3xl shadow-xl border border-gray-200 overflow-hidden animate-in fade-in slide-in-from-right-4 duration-300">
          
          {/* Document Header */}
          <div className="bg-gray-900 p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <button onClick={() => { setDetail(null); setReceiving(null); }} className="text-gray-400 hover:text-white flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider mb-4 transition-colors"><ArrowLeft size={14}/> {t('common.back_to_list')}</button>
              <div className="flex items-center gap-3">
                <h2 className="text-2xl font-black text-white">{detail.purchase_number}</h2>
                <span className={`px-3 py-1 text-[10px] font-black uppercase rounded-full border ${STATUS_STYLE[detail.status]}`}>{t(`inv.status_${detail.status}`, detail.status.replace(/_/g, ' '))}</span>
              </div>
              <p className="text-gray-400 text-sm mt-1">{detail.store_name} · {detail.supplier_name} {detail.supplier_invoice_number ? `· Invoice: ${detail.supplier_invoice_number}` : ''} · {String(detail.purchase_date).slice(0, 10)}</p>
            </div>
            
            <div className="flex flex-wrap gap-2">
              {detail.status === 'draft' && <button disabled={busy} onClick={() => act('confirm')} className="bg-blue-600 hover:bg-blue-500 text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-sm transition-colors">{t('inv.confirm_order', 'Confirm Order')}</button>}
              {['draft', 'ordered'].includes(detail.status) && detail.receipts.length === 0 && <button disabled={busy} onClick={() => { const reason = window.prompt(t('inv.cancel_reason', 'Reason for cancellation:')); if (reason) act('cancel', { reason }); }} className="bg-red-500/20 text-red-300 hover:bg-red-500 hover:text-white border border-red-500/30 px-5 py-2.5 rounded-xl font-bold text-sm transition-colors">{t('inv.cancel_purchase', 'Cancel Order')}</button>}
              {['ordered', 'partially_received'].includes(detail.status) && !receiving && <button onClick={startReceive} className="bg-emerald-500 hover:bg-emerald-400 text-white px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 shadow-sm transition-colors"><PackageCheck size={18} /> {t('inv.receive_goods', 'Receive Goods')}</button>}
            </div>
          </div>

          {/* Receiving Panel */}
          {receiving && (
            <div className="bg-emerald-50 border-b border-emerald-200 p-6 animate-in slide-in-from-top-4">
              <div className="flex items-center gap-2 mb-6">
                <PackageCheck size={24} className="text-emerald-600" />
                <h3 className="font-black text-xl text-emerald-900">{t('inv.receive_goods', 'Receive Goods')}</h3>
              </div>
              
              <div className="space-y-4">
                {detail.items.filter((i) => i.quantity_remaining > 0).map((i) => (
                  <div key={i.id} className="bg-white p-4 rounded-xl border border-emerald-100 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-4 items-start">
                    <div className="md:col-span-1">
                      <div className="font-bold text-sm text-gray-900">{i.product_name}</div>
                      <div className="text-xs text-gray-500 mt-1">{t('inv.remaining', 'Remaining to receive')}: <span className="font-black text-amber-600">{i.quantity_remaining}</span></div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase text-gray-500 mb-1">{t('purchases.qty_to_receive')}</label>
                      <input type="number" min="0" max={i.quantity_remaining} className={`${input} font-black text-lg text-emerald-700`} value={receiving.lines[i.id].qty} onChange={(e) => setReceiving({ ...receiving, lines: { ...receiving.lines, [i.id]: { ...receiving.lines[i.id], qty: e.target.value } } })} />
                    </div>
                    {i.track_serial && (
                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-black uppercase text-gray-500 mb-1">{t('purchases.scan_imei_lines')}</label>
                        <textarea rows={Math.min(8, Math.max(3, Number(receiving.lines[i.id].qty) || 3))} className={`${input} font-mono text-xs`} placeholder="123456789012345&#10;987654321098765" value={receiving.lines[i.id].devices} onChange={(e) => setReceiving({ ...receiving, lines: { ...receiving.lines, [i.id]: { ...receiving.lines[i.id], devices: e.target.value } } })} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
              
              <div className="flex justify-end gap-3 mt-6">
                <button onClick={() => setReceiving(null)} className="px-6 py-2.5 text-sm font-bold bg-white border border-gray-300 rounded-xl hover:bg-gray-50 text-gray-700">{t('common.cancel')}</button>
                <button disabled={busy} onClick={doReceive} className="px-6 py-2.5 text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl disabled:opacity-50 transition-all active:scale-95 shadow-sm flex items-center gap-2">
                  {busy && <RefreshCw size={16} className="animate-spin" />}
                  {t('inv.confirm_receipt', 'Confirm Receipt')}
                </button>
              </div>
            </div>
          )}

          <div className="p-6">
            <div className="overflow-x-auto border border-gray-200 rounded-xl mb-6">
              <table className="w-full text-sm whitespace-nowrap sticky-table min-w-[720px]">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr className="text-[10px] font-black uppercase text-gray-500 tracking-wider">
                    {[t('inv.product'), t('inv.ordered'), t('inv.received'), t('inv.remaining'), t('inv.unit_price'), t('inv.landed_cost'), t('inv.line_total')].map((h, i) => <th key={i} className="text-start p-4">{h}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {detail.items.map((i) => (
                  <tr key={i.id} className="hover:bg-gray-50">
                    <td className="p-4 font-bold text-gray-900">{i.product_name}{i.track_serial ? ' 📱' : ''}</td>
                    <td className="p-4 font-medium">{i.quantity_ordered}</td>
                    <td className="p-4 font-black text-emerald-600">{i.quantity_received}</td>
                    <td className="p-4 font-black text-amber-600">{i.quantity_remaining > 0 ? i.quantity_remaining : '—'}</td>
                    <td className="p-4 text-gray-600">{money(i.unit_purchase_price)}</td>
                    <td className="p-4 font-bold text-indigo-700 bg-indigo-50/30">{money(i.unit_landed_cost)}</td>
                    <td className="p-4 font-bold text-gray-900">{money(i.line_total)}</td>
                  </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col md:flex-row justify-between items-start gap-6">
              <div className="w-full md:w-1/2">
                {detail.receipts.length > 0 && (
                  <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                    <h4 className="text-xs font-black uppercase tracking-wider text-gray-500 mb-2">{t('inv.receipts', 'Goods Receipts Log')}</h4>
                    <div className="space-y-1.5">
                      {detail.receipts.map((r) => (
                        <div key={r.receipt_number} className="text-sm font-medium text-gray-700 flex justify-between">
                          <span className="font-mono text-xs">{r.receipt_number}</span>
                          <span className="text-emerald-700 font-bold">+{r.quantity} units</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {detail.notes && (
                  <div className="mt-4 text-sm text-gray-600 bg-amber-50 p-4 rounded-xl border border-amber-100">
                    <b>{t('common.note_colon')}</b> {detail.notes}
                  </div>
                )}
              </div>

              <div className="w-full md:w-80 bg-gray-50 p-5 rounded-2xl border border-gray-200 space-y-2 text-sm">
                <div className="flex justify-between text-gray-600"><span>{t('inv.subtotal')}</span> <span className="font-medium">{money(detail.subtotal)}</span></div>
                <div className="flex justify-between text-gray-600"><span>{t('inv.discount')}</span> <span className="font-medium">−{money(detail.discount_total)}</span></div>
                <div className="flex justify-between text-gray-600"><span>{t('inv.tax')}</span> <span className="font-medium">+{money(detail.tax_total)}</span></div>
                <div className="flex justify-between text-gray-600"><span>{t('inv.additional_costs')}</span> <span className="font-medium">+{money(detail.additional_costs)}</span></div>
                <div className="border-t border-gray-200 my-2 pt-2"></div>
                <div className="flex justify-between text-lg font-black text-gray-900"><span>{t('inv.grand_total')}</span> <span>{money(detail.grand_total)}</span></div>
                <div className="flex justify-between text-emerald-600 font-bold"><span>{t('inv.paid', 'Paid')}</span> <span>{money(detail.amount_paid)}</span></div>
                <div className="flex justify-between text-red-600 font-black pt-2 border-t border-red-100 mt-2"><span>{t('inv.balance_due')}</span> <span>{money(detail.amount_due)}</span></div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DEFAULT LIST VIEW */}
      {!form && !detail && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm whitespace-nowrap sticky-table min-w-[720px]">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr className="text-[10px] font-black uppercase text-gray-500 tracking-wider">
                  {[t('inv.number', 'PO #'), t('inv.supplier', 'Supplier'), t('inv.supplier_invoice', 'Invoice Ref'), t('inv.date', 'Date'), t('common.status', 'Status'), t('inv.received', 'Progress'), t('inv.grand_total', 'Total'), t('inv.balance_due', 'Due')].map((h, i) => <th key={i} className="p-4 text-start">{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.length === 0 ? (
                  <tr><td colSpan="8" className="p-8 text-center text-gray-500 font-medium">{t('purchases.none_found')}</td></tr>
                ) : (
                  rows.map((r) => {
                    const pct = r.qty_ordered > 0 ? Math.min((r.qty_received / r.qty_ordered) * 100, 100) : 0;
                    return (
                      <tr key={r.id} onClick={() => open(r.id)} className="hover:bg-blue-50/50 cursor-pointer transition-colors group">
                        <td className="p-4 font-bold text-gray-900">{r.purchase_number}</td>
                        <td className="p-4 font-medium text-gray-800">{r.supplier_name}<div className="text-xs text-gray-500">{r.store_name}</div></td>
                        <td className="p-4 text-gray-500 font-mono text-xs">{r.supplier_invoice_number || '—'}</td>
                        <td className="p-4 text-gray-600">{String(r.purchase_date).slice(0, 10)}</td>
                        <td className="p-4">
                          <span className={`inline-flex px-2.5 py-1 text-[10px] font-black uppercase tracking-wider rounded-full border ${STATUS_STYLE[r.status]}`}>
                            {t(`inv.status_${r.status}`, r.status.replace(/_/g, ' '))}
                          </span>
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-gray-700">{r.qty_received}/{r.qty_ordered}</span>
                            <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                              <div className={`h-full ${pct === 100 ? 'bg-emerald-500' : 'bg-blue-500'}`} style={{ width: `${pct}%` }}></div>
                            </div>
                          </div>
                        </td>
                        <td className="p-4 font-black text-gray-900">{money(r.grand_total)}</td>
                        <td className={`p-4 font-black ${Number(r.amount_due) > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                          {money(r.amount_due)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

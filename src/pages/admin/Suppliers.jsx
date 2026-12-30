import { moneyPost } from '../../api/operations';
import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../../api/axios';
import { useLanguage } from '../../context/LanguageContext';
import { 
  Truck, Plus, Pencil, Wallet, X, Building2,
  Phone, Mail, FileText, Banknote, CheckCircle2,
  AlertTriangle, CreditCard, ArrowLeft, RefreshCw, Star
} from 'lucide-react';
import { money, apiError } from '../../utils/inventoryUi';
import ProductSearchSelect from '../../components/Productsearchselect';

const EMPTY = { name: '', phone: '', email: '', address: '', tax_id: '', payment_terms: '', is_active: true };
const EMPTY_LINK = { product_id: '', supplier_product_code: '', last_quoted_price: '', minimum_order_qty: 1, lead_time_days: '', is_preferred: false };

const input = 'w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow';
const label = 'block text-xs font-bold text-gray-500 mb-1.5 uppercase tracking-wider';

export default function Suppliers() {
  const { t } = useLanguage();
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(null);          // supplier being created/edited
  const [selected, setSelected] = useState(null);  // supplier whose profile is open
  const [links, setLinks] = useState([]);
  const [payments, setPayments] = useState([]);
  const [link, setLink] = useState(EMPTY_LINK);
  const [pay, setPay] = useState({ amount: '', method: 'cash', reference: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, p] = await Promise.all([api.get('/suppliers'), api.get('/products')]);
      setSuppliers(s.data.data); 
      setProducts(p.data.data);
    } catch (e) {
      setError(apiError(e, t('common.action_failed')));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => scheduleLoad(load), [load]);

  const stats = useMemo(() => {
    let balance = 0, invoiced = 0, paid = 0, active = 0;
    suppliers.forEach(s => {
      balance += Number(s.balance_due) || 0;
      invoiced += Number(s.invoiced_total) || 0;
      paid += Number(s.paid_total) || 0;
      if (s.is_active) active++;
    });
    return { balance, invoiced, paid, active };
  }, [suppliers]);

  const openPanel = async (s) => {
    setSelected(s); setError(''); setSubmitting(true);
    try {
      const [l, p] = await Promise.all([api.get(`/suppliers/${s.id}/products`), api.get(`/suppliers/${s.id}/payments`)]);
      setLinks(l.data.data); 
      setPayments(p.data.data);
    } catch (e) {
      setError(apiError(e, t('common.action_failed')));
    } finally {
      setSubmitting(false);
    }
  };

  const save = async (e) => {
    e.preventDefault(); setError(''); setSubmitting(true);
    try {
      const { id, ...body } = form;
      if (id) await api.patch(`/suppliers/${id}`, body); 
      else await api.post('/suppliers', body);
      setForm(null); await load();
    } catch (err) { 
      setError(apiError(err, t('common.action_failed'))); 
    } finally {
      setSubmitting(false);
    }
  };

  const saveLink = async (e) => {
    e.preventDefault(); setError(''); setSubmitting(true);
    try {
      await api.put(`/suppliers/${selected.id}/products/${link.product_id}`, {
        ...link, last_quoted_price: link.last_quoted_price === '' ? null : link.last_quoted_price,
        lead_time_days: link.lead_time_days === '' ? null : Number(link.lead_time_days), minimum_order_qty: Number(link.minimum_order_qty) || 1,
      });
      setLink(EMPTY_LINK); await openPanel(selected);
    } catch (err) { 
      setError(apiError(err, t('common.action_failed'))); 
    } finally {
      setSubmitting(false);
    }
  };

  const savePayment = async (e) => {
    e.preventDefault(); setError(''); setSubmitting(true);
    try {
      await moneyPost(`/suppliers/${selected.id}/payments`, pay);
      setPay({ amount: '', method: 'cash', reference: '' }); 
      await load(); 
      await openPanel(selected);
    } catch (err) { 
      setError(apiError(err, t('common.action_failed'))); 
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && suppliers.length === 0) {
    return <div className="p-12 flex justify-center"><RefreshCw className="animate-spin text-blue-600" size={32} /></div>;
  }

  return (
    <div className="space-y-6 pb-12 text-start relative">
      
      {/* HEADER & KPIs (Hidden when viewing a profile) */}
      {!selected && (
        <>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-gray-200 pb-4 gap-4">
            <div>
              <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2 tracking-tight">
                <Truck className="text-blue-600" /> {t('inv.suppliers', 'Suppliers & Vendors')}
              </h1>
              <p className="text-sm text-gray-500 font-medium mt-1">{t('suppliers.subtitle')}</p>
            </div>
            <button 
              onClick={() => setForm({ ...EMPTY })} 
              className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-bold text-sm transition-all active:scale-95 shadow-sm w-full sm:w-auto"
            >
              <Plus size={18} /> {t('inv.new_supplier', 'Add Supplier')}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200">
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('suppliers.active_count')}</p>
              <p className="mt-1 text-2xl font-black text-gray-900 flex items-center gap-2">
                <Building2 size={20} className="text-blue-500" /> {stats.active}
              </p>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200">
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('suppliers.total_invoiced')}</p>
              <p className="mt-1 text-2xl font-black text-gray-900 flex items-center gap-2">
                <FileText size={20} className="opacity-70" /> {money(stats.invoiced)}
              </p>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200">
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('suppliers.total_paid')}</p>
              <p className="mt-1 text-2xl font-black text-emerald-600 flex items-center gap-2">
                <CheckCircle2 size={20} className="opacity-70" /> {money(stats.paid)}
              </p>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-red-200 bg-red-50/30">
              <p className="text-[10px] font-bold text-red-700 uppercase tracking-wider">{t('purchases.total_balance_due')}</p>
              <p className="mt-1 text-2xl font-black text-red-700 flex items-center gap-2">
                <Banknote size={20} className="opacity-70" /> {money(stats.balance)}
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

      {/* CREATE / EDIT SUPPLIER MODAL */}
      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-start overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-200 my-8">
            <div className="flex justify-between items-center p-6 border-b border-gray-100 bg-gray-50 sticky top-0 z-10">
              <h3 className="font-black text-xl text-gray-900 flex items-center gap-2">
                {form.id ? <Pencil size={20} className="text-blue-600"/> : <Plus size={20} className="text-blue-600"/>}
                {form.id ? t('common.edit') : t('inv.new_supplier')}
              </h3>
              <button onClick={() => setForm(null)} className="p-2 text-gray-400 hover:text-gray-900 bg-white rounded-full shadow-sm border border-gray-200 transition-colors"><X size={20}/></button>
            </div>
            
            <form onSubmit={save} className="p-8 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="md:col-span-2">
                  <label className={label}>{t('common.name')} *</label>
                  <input required className={input} placeholder={t('suppliers.company_placeholder')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div>
                  <label className={label}>{t('inv.phone')}</label>
                  <input className={input} placeholder="+213..." value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div>
                  <label className={label}>{t('common.email')}</label>
                  <input type="email" className={input} placeholder="contact@supplier.com" value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div>
                  <label className={label}>{t('inv.tax_id')}</label>
                  <input className={input} placeholder="NIF / NIS..." value={form.tax_id || ''} onChange={(e) => setForm({ ...form, tax_id: e.target.value })} />
                </div>
                <div>
                  <label className={label}>{t('inv.payment_terms', 'Payment Terms')}</label>
                  <input className={input} placeholder={t('suppliers.terms_placeholder')} value={form.payment_terms || ''} onChange={(e) => setForm({ ...form, payment_terms: e.target.value })} />
                </div>
                <div className="md:col-span-2">
                  <label className={label}>{t('inv.address')}</label>
                  <input className={input} placeholder={t('suppliers.address_placeholder')} value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                </div>
              </div>
              
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 mt-2">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input type="checkbox" checked={!!form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
                  <div>
                    <span className="block text-sm font-bold text-gray-900">{t('common.active', 'Active Supplier')}</span>
                    <span className="block text-xs font-medium text-gray-500 mt-0.5">{t('suppliers.inactive_hint')}</span>
                  </div>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button type="button" onClick={() => setForm(null)} className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors shadow-sm">{t('common.cancel')}</button>
                <button type="submit" disabled={submitting} className="bg-blue-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-blue-700 disabled:opacity-50 transition-all active:scale-95 shadow-sm flex items-center gap-2">
                  {submitting && <RefreshCw size={16} className="animate-spin" />}
                  {t('common.save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SUPPLIER PROFILE VIEW */}
      {selected && (
        <div className="bg-white rounded-3xl shadow-xl border border-gray-200 overflow-hidden animate-in fade-in slide-in-from-right-4 duration-300">
          
          <div className="bg-gray-900 p-6 md:p-8 flex flex-col md:flex-row justify-between items-start gap-6">
            <div>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-white flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider mb-4 transition-colors"><ArrowLeft size={14}/> {t('suppliers.back_directory')}</button>
              <div className="flex items-center gap-3 mb-2">
                <h2 className="text-3xl font-black text-white">{selected.name}</h2>
                {!selected.is_active && <span className="px-2.5 py-1 bg-gray-700 text-gray-300 rounded-md text-[10px] font-bold uppercase tracking-wider">{t('common.inactive')}</span>}
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-400 font-medium">
                {selected.phone && <span className="flex items-center gap-1.5"><Phone size={14} className="text-gray-500"/> {selected.phone}</span>}
                {selected.email && <span className="flex items-center gap-1.5"><Mail size={14} className="text-gray-500"/> {selected.email}</span>}
                {selected.tax_id && <span className="flex items-center gap-1.5"><FileText size={14} className="text-gray-500"/> Tax ID: {selected.tax_id}</span>}
              </div>
            </div>
            
            {/* Quick Profile KPIs */}
            <div className="flex gap-4 bg-gray-800/50 p-4 rounded-2xl border border-gray-700/50">
              <div>
                <p className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">{t('suppliers.total_paid')}</p>
                <p className="text-lg font-black text-emerald-400">{money(selected.paid_total)}</p>
              </div>
              <div className="w-px bg-gray-700"></div>
              <div>
                <p className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">{t('suppliers.balance_due')}</p>
                <p className={`text-lg font-black ${Number(selected.balance_due) > 0 ? 'text-red-400' : 'text-gray-200'}`}>
                  {money(selected.balance_due)}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-gray-100">
            
            {/* LEFT COL: Catalog & Quotes */}
            <div className="p-6 md:p-8 bg-gray-50/30">
              <h3 className="font-black text-lg text-gray-900 mb-1 flex items-center gap-2"><Building2 size={20} className="text-blue-500"/> {t('inv.supplier_products', 'Catalog & Pricing Quotes')}</h3>
              <p className="text-xs text-gray-500 mb-6 font-medium">{t('inv.quote_note', 'Link products to this supplier to track costs and part numbers.')}</p>
              
              <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden mb-6">
                <table className="w-full text-sm whitespace-nowrap">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr className="text-[10px] font-black uppercase text-gray-500 tracking-wider">
                      <th className="p-3 text-start">{t('inv.product')}</th>
                      <th className="p-3 text-start">{t('suppliers.code_moq')}</th>
                      <th className="p-3 text-end">{t('inv.quote')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {links.length === 0 ? <tr><td colSpan="3" className="p-6 text-center text-gray-500">{t('suppliers.no_linked_products')}</td></tr> : null}
                    {links.map((l) => (
                      <tr key={l.id} className="hover:bg-blue-50/50 transition-colors">
                        <td className="p-3">
                          <div className="font-bold text-gray-900 flex items-center gap-1.5">
                            {l.is_preferred && <Star size={14} className="text-amber-500 fill-amber-500" title={t('suppliers.preferred')}/>}
                            {l.product_name}
                          </div>
                          <div className="text-[10px] text-gray-500 mt-0.5">{t('inv.last_price')}: {l.last_purchase_price ? money(l.last_purchase_price) : 'Never bought'}</div>
                        </td>
                        <td className="p-3">
                          <div className="font-mono text-xs text-gray-600">{l.supplier_product_code || '—'}</div>
                          <div className="text-[10px] text-gray-500 mt-0.5 font-bold">MOQ: {l.minimum_order_qty}</div>
                        </td>
                        <td className="p-3 text-end font-black text-gray-900">
                          {l.last_quoted_price ? money(l.last_quoted_price) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <form onSubmit={saveLink} className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm space-y-4">
                <h4 className="text-xs font-black uppercase text-gray-700 tracking-wider border-b border-gray-100 pb-2">{t('suppliers.add_update_link')}</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className={label}>{t('inv.product')}</label>
                    <ProductSearchSelect
                      required
                      products={products}
                      value={link.product_id}
                      onChange={(id) => setLink({ ...link, product_id: id })}
                      inputClass={`${input} bg-white`}
                    />
                  </div>
                  <div>
                    <label className={label}>{t('inv.supplier_code', 'Supplier SKU')}</label>
                    <input className={input} placeholder={t('suppliers.code_placeholder')} value={link.supplier_product_code} onChange={(e) => setLink({ ...link, supplier_product_code: e.target.value })} />
                  </div>
                  <div>
                    <label className={label}>{t('inv.quote', 'Quoted Price')}</label>
                    <input className={input} type="number" step="0.01" min="0" placeholder="0.00" value={link.last_quoted_price} onChange={(e) => setLink({ ...link, last_quoted_price: e.target.value })} />
                  </div>
                  <div>
                    <label className={label}>{t('suppliers.moq')}</label>
                    <input className={input} type="number" min="1" value={link.minimum_order_qty} onChange={(e) => setLink({ ...link, minimum_order_qty: e.target.value })} />
                  </div>
                  <div className="flex items-center">
                    <label className="flex items-center gap-2 text-sm font-bold text-gray-700 cursor-pointer pt-4">
                      <input type="checkbox" checked={link.is_preferred} onChange={(e) => setLink({ ...link, is_preferred: e.target.checked })} className="w-4 h-4 rounded border-gray-300 text-amber-500 focus:ring-amber-500" /> 
                      {t('inv.preferred', 'Preferred Supplier')}
                    </label>
                  </div>
                </div>
                <div className="flex justify-end pt-2">
                  <button disabled={submitting} className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl font-bold text-sm shadow-sm transition-all active:scale-95 disabled:opacity-50">
                    {submitting ? 'Saving...' : 'Link Product'}
                  </button>
                </div>
              </form>
            </div>

            {/* RIGHT COL: Payments */}
            <div className="p-6 md:p-8">
              <h3 className="font-black text-lg text-gray-900 mb-1 flex items-center gap-2"><Wallet size={20} className="text-emerald-500"/> {t('inv.payments', 'Payment Ledger')}</h3>
              <p className="text-xs text-gray-500 mb-6 font-medium">{t('suppliers.record_payments_desc')}</p>
              
              <form onSubmit={savePayment} className="bg-emerald-50/50 p-5 rounded-2xl border border-emerald-100 shadow-sm space-y-4 mb-6">
                <h4 className="text-xs font-black uppercase text-emerald-800 tracking-wider border-b border-emerald-100 pb-2">{t('inv.record_payment', 'Record New Payment')}</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-emerald-800 mb-1.5 uppercase tracking-wider">{t('inv.amount')} *</label>
                    <input required className={`${input} border-emerald-200 focus:border-emerald-500 focus:ring-emerald-500 font-bold`} type="number" step="0.01" min="0.01" placeholder="0.00" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-emerald-800 mb-1.5 uppercase tracking-wider">{t('suppliers.method')}</label>
                    <select className={`${input} border-emerald-200 focus:border-emerald-500 focus:ring-emerald-500 bg-white`} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
                      {['cash', 'bank', 'cheque', 'other'].map((m) => <option key={m} value={m}>{m.toUpperCase()}</option>)}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-emerald-800 mb-1.5 uppercase tracking-wider">{t('inv.reference', 'Reference / Note')}</label>
                    <input className={`${input} border-emerald-200 focus:border-emerald-500 focus:ring-emerald-500`} placeholder={t('suppliers.ref_placeholder')} value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} />
                  </div>
                </div>
                <div className="flex justify-end pt-2">
                  <button disabled={submitting || !pay.amount} className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 rounded-xl font-bold text-sm shadow-sm transition-all active:scale-95 disabled:opacity-50">
                    {submitting ? 'Recording...' : t('inv.record_payment', 'Record Payment')}
                  </button>
                </div>
              </form>

              <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                <h4 className="text-xs font-black uppercase text-gray-500 tracking-wider">{t('suppliers.recent_payments')}</h4>
                {payments.length === 0 ? <p className="text-sm text-gray-500 bg-gray-50 p-4 rounded-xl text-center border border-gray-100">{t('suppliers.no_payments')}</p> : null}
                {payments.map((p) => (
                  <div key={p.id} className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex items-center justify-between hover:border-emerald-200 transition-colors">
                    <div>
                      <div className="font-bold text-gray-900 text-sm flex items-center gap-2">
                        {p.method === 'cash' ? <Banknote size={16} className="text-emerald-500"/> : <CreditCard size={16} className="text-blue-500"/>}
                        <span className="uppercase text-xs tracking-wider">{p.method}</span>
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        {String(p.paid_at).slice(0, 10)} {p.reference ? `· Ref: ${p.reference}` : ''}
                      </div>
                    </div>
                    <div className="font-black text-lg text-emerald-700">
                      {money(p.amount)}
                    </div>
                  </div>
                ))}
              </div>

            </div>
          </div>
        </div>
      )}

      {/* DEFAULT DIRECTORY TABLE */}
      {!selected && !form && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm whitespace-nowrap">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr className="text-[10px] font-black text-gray-500 uppercase tracking-wider text-start">
                  <th className="p-4 text-start">{t('common.name')}</th>
                  <th className="p-4 text-start">{t('inv.phone')}</th>
                  <th className="p-4 text-end">{t('inv.invoiced')}</th>
                  <th className="p-4 text-end text-emerald-700">{t('inv.paid')}</th>
                  <th className="p-4 text-end">{t('inv.credits')}</th>
                  <th className="p-4 text-end bg-red-50/50 text-red-700">{t('inv.balance_due')}</th>
                  <th className="p-4 text-end">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {suppliers.length === 0 ? (
                  <tr><td colSpan="7" className="p-8 text-center text-gray-500 font-medium">{t('suppliers.no_suppliers')}</td></tr>
                ) : (
                  suppliers.map((s) => {
                    const owes = Number(s.balance_due) > 0;
                    return (
                      <tr key={s.id} className={`hover:bg-blue-50/50 transition-colors ${s.is_active ? '' : 'opacity-50'}`}>
                        <td className="p-4">
                          <div className="font-bold text-gray-900">{s.name}</div>
                          {!s.is_active && <span className="text-[9px] font-bold uppercase text-gray-500 tracking-wider">{t('common.inactive')}</span>}
                        </td>
                        <td className="p-4 text-gray-600 font-medium">{s.phone || '—'}</td>
                        <td className="p-4 text-end font-medium text-gray-700">{money(s.invoiced_total)}</td>
                        <td className="p-4 text-end font-bold text-emerald-600">{money(s.paid_total)}</td>
                        <td className="p-4 text-end text-gray-600">{money(s.credit_total)}</td>
                        <td className={`p-4 text-end font-black ${owes ? 'text-red-600 bg-red-50/30' : 'text-gray-400'}`}>
                          {money(s.balance_due)}
                        </td>
                        <td className="p-4 text-end">
                          <div className="flex items-center justify-end gap-2">
                            <button onClick={() => setForm({ ...s })} className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title={t('manage.edit_profile')}><Pencil size={18} /></button>
                            <button onClick={() => openPanel(s)} className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 hover:bg-indigo-50 text-gray-700 hover:text-indigo-700 rounded-lg font-bold text-xs transition-colors" title={t('suppliers.manage_products_payments')}>
                              Profile <ArrowLeft size={14} className="rotate-180"/>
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
      )}
    </div>
  );
}

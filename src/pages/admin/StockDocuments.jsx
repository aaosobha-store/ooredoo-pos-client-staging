import { useEffect, useState } from 'react';
import api from '../../api/axios';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../context/LanguageContext';
import { apiError, money, newKey } from '../../utils/inventoryUi';

const initialForm = storeId => ({
  store: storeId ?? '', destination: '', product: '', serial: '', quantity: 1,
  purchase: '', line: '', reason: '', key: newKey(),
});

export default function StockDocuments({ transfer }) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [form, setForm] = useState(() => initialForm(user.storeId));
  const [options, setOptions] = useState({ stores: [], products: [], purchases: [] });
  const [purchase, setPurchase] = useState(null);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const resource = transfer ? 'transfers' : 'supplier-returns';
  const url = '/inventory/' + resource;
  const failed = t('common.action_failed');
  const field = (key, value) => setForm(current => ({ ...current, [key]: value }));

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get(url), api.get('/stores'), api.get('/products'),
      transfer ? Promise.resolve({ data: { data: { items: [] } } }) : api.get('/purchases'),
    ]).then(([list, stores, products, purchases]) => {
      if (!active) return;
      setRows(list.data.data);
      setOptions({ stores: stores.data.data, products: products.data.data, purchases: purchases.data.data.items });
    }).catch(err => { if (active) setError(apiError(err, failed)); });
    return () => { active = false; };
  }, [url, transfer, failed]);

  async function choosePurchase(id) {
    setPurchase(null);
    setForm(current => ({ ...current, purchase: id, line: '', serial: '' }));
    if (!id) return;
    setBusy(true);
    setError('');
    try { setPurchase((await api.get('/purchases/' + id)).data.data); }
    catch (err) { setError(apiError(err, failed)); }
    finally { setBusy(false); }
  }

  const item = transfer ? options.products.find(product => product.id === Number(form.product))
    : purchase?.items.find(line => line.id === Number(form.line));
  const destinations = options.stores.filter(store =>
    (user.isSuperuser || store.role === 'admin') && store.id !== Number(form.store)
  );
  async function submit(event) {
    event.preventDefault();
    if (!item) return;
    setBusy(true);
    setError('');
    try {
      const unit = item.track_serial ? { serial_code: form.serial.trim() } : { quantity: Number(form.quantity) };
      const body = transfer ? {
        from_store_id: Number(form.store), to_store_id: Number(form.destination), notes: form.reason,
        items: [{ ...unit, product_id: item.id }],
      } : {
        store_id: purchase.store_id, supplier_id: purchase.supplier_id, purchase_id: purchase.id, reason: form.reason.trim(),
        items: [{ ...unit, product_id: item.product_id, purchase_item_id: item.id }],
      };
      await api.post(url, { ...body, idempotency_key: form.key });
      setForm(initialForm(user.storeId));
      setPurchase(null);
      setRows((await api.get(url)).data.data);
    } catch (err) { setError(apiError(err, failed)); }
    finally { setBusy(false); }
  }

  const input = 'rounded border px-3 py-2';
  return (
    <section className="space-y-4 rounded border bg-white p-4">
      <h2 className="font-bold">{t(transfer ? 'inv.tab_transfers' : 'inv.tab_supplier_returns', transfer ? 'Stock transfers' : 'Supplier returns')}</h2>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <form onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-2">
        {transfer ? <>
          <label className="grid gap-1">{t('inv.from_store', 'Source store')}
            <select required disabled={busy || !!user.storeId} value={form.store} className={input}
              onChange={e => setForm({ ...form, store: e.target.value, destination: '' })}>
              <option value="">{t('layout.active_store')}</option>
              {options.stores.filter(store => !user.storeId || store.id === user.storeId)
                .map(store => <option key={store.id} value={store.id}>{store.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1">{t('inv.to_store', 'Destination store')}
            <select required disabled={busy} value={form.destination} className={input} onChange={e => field('destination', e.target.value)}>
              <option value="">{t('layout.active_store')}</option>
              {destinations.map(store => <option key={store.id} value={store.id}>{store.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1">{t('inv.product', 'Product')}
            <select required disabled={busy} value={form.product} className={input} onChange={e => field('product', e.target.value)}>
              <option value="">—</option>
              {options.products.map(product => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}
            </select>
          </label>
        </> : <>
          <label className="grid gap-1">{t('inv.purchase', 'Purchase order')}
            <select required disabled={busy} value={form.purchase} className={input} onChange={e => choosePurchase(e.target.value)}>
              <option value="">—</option>
              {options.purchases.filter(order => ['received','partially_received'].includes(order.status)).map(order =>
                <option key={order.id} value={order.id}>{order.purchase_number} · {order.store_name}</option>)}
            </select>
          </label>
          <label className="grid gap-1">{t('inv.product', 'Product')}
            <select required disabled={busy || !purchase} value={form.line} className={input} onChange={e => field('line', e.target.value)}>
              <option value="">—</option>
              {purchase?.items.filter(line => line.quantity_received > 0).map(line =>
                <option key={line.id} value={line.id}>{line.product_name} · {line.sku}</option>)}
            </select>
          </label>
        </>}
        {item && (item.track_serial ?
          <label className="grid gap-1">{t('inv.serial', 'IMEI or serial number')}
            <input required disabled={busy} className={input} value={form.serial} onChange={e => field('serial', e.target.value)} />
          </label> :
          <label className="grid gap-1">{t('catalog.on_hand', 'Quantity')}
            <input required disabled={busy} type="number" min="1" className={input} value={form.quantity} onChange={e => field('quantity', e.target.value)} />
          </label>)}
        <label className="grid gap-1">{transfer ? t('inv.notes', 'Notes') : t('inv.reason', 'Reason')}
          <input required={!transfer} minLength={transfer ? undefined : 3} maxLength={500} disabled={busy}
            className={input} value={form.reason} onChange={e => field('reason', e.target.value)} />
        </label>
        <button disabled={busy || !item} className="rounded bg-indigo-700 px-4 py-2 text-white disabled:opacity-50">{t('common.save')}</button>
      </form>
      <ul className="divide-y">
        {rows.map(row => <li key={row.id} className="py-2 text-sm">
          {transfer ? `${row.transfer_number} · ${row.from_store_name} → ${row.to_store_name}`
            : `${row.return_number} · ${row.supplier_name} · ${money(row.credit_total)}`}
        </li>)}
      </ul>
    </section>
  );
}

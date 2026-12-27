import { useState } from 'react';
import api from '../../api/axios';
import { useAdminData } from '../../context/AdminDataContext';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../context/LanguageContext';

export default function StoreCatalog() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { adminData, refreshAdminData, isPreloading } = useAdminData();
  const [sku, setSku] = useState('');
  const [editing, setEditing] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const selectProduct = product => {
    setError('');
    setEditing({ ...product, price: product.price ?? '', real_price: product.real_price ?? '',
      commission_amount: product.commission_amount ?? 0, stock_quantity: product.stock_quantity ?? 0,
      original_quantity: product.stock_quantity ?? 0, is_active: product.is_active ?? true });
  };

  async function findSku(event) {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      const response = await api.get('/products/sku-lookup', { params: { sku: sku.trim() } });
      const product = response.data.data;
      selectProduct(adminData.products.find(listing => listing.id === product.id) ?? product);
    } catch (failure) {
      setError(failure.response?.data?.message ?? t('common.action_failed'));
    } finally {
      setPending(false);
    }
  }

  async function saveListing(event) {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      const { id, price, real_price, commission_amount, is_active, stock_quantity, original_quantity, track_serial } = editing;
      await api.put(`/products/${id}/store-listing`, {
        price, real_price, commission_amount, is_active,
        ...(!track_serial && Number(stock_quantity) !== original_quantity ? { stock_quantity } : {}),
      });
      await refreshAdminData();
      setEditing(null);
    } catch (failure) {
      setError(failure.response?.data?.message ?? t('common.action_failed'));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mx-auto max-w-5xl space-y-5 p-4">
      <h1 className="text-xl font-bold">{user.storeName} · {t('catalog.store_title')}</h1>
      <form onSubmit={findSku} className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1">
          {t('catalog.find_sku')}
          <input required maxLength={64} value={sku} onChange={event => setSku(event.target.value)} className="rounded border px-3 py-2" />
        </label>
        <button disabled={pending} className="rounded border px-3 py-2">{t('catalog.find')}</button>
      </form>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {editing && (
        <form onSubmit={saveListing} className="space-y-3 rounded border bg-white p-4">
          <h2 className="font-semibold">{editing.name}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ['price', 'catalog.price'],
              ['real_price', 'catalog.floor'],
              ['commission_amount', 'catalog.commission'],
              ['stock_quantity', 'catalog.on_hand'],
            ].map(([field, label]) => (
              <label key={field} className="grid gap-1">
                {t(label)}
                <input type="number" min="0" required step={field === 'stock_quantity' ? '1' : '0.01'}
                  disabled={field === 'stock_quantity' && editing.track_serial} value={editing[field]}
                  onChange={event => setEditing({ ...editing, [field]: event.target.value })}
                  className="rounded border px-3 py-2" />
              </label>
            ))}
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={editing.is_active}
              onChange={event => setEditing({ ...editing, is_active: event.target.checked })} />
            {t('catalog.listed')}
          </label>
          <div className="flex gap-2">
            <button disabled={pending} className="rounded bg-red-700 px-3 py-2 text-white">{t('common.save')}</button>
            <button type="button" disabled={pending} onClick={() => setEditing(null)} className="rounded border px-3 py-2">{t('common.cancel')}</button>
          </div>
        </form>
      )}
      <ul aria-busy={isPreloading} className="divide-y rounded border bg-white">
        {adminData.products.map(product => (
          <li key={product.id} className="flex items-center justify-between gap-4 p-3">
            <div>
              <p className="font-medium">{product.name}</p>
              <p className="text-sm text-gray-600">{product.sku} · {t('catalog.price')}: {product.price} · {t('catalog.on_hand')}: {product.stock_quantity}</p>
            </div>
            <button type="button" disabled={pending} onClick={() => selectProduct(product)} className="rounded border px-3 py-2">
              {t('common.edit')}
            </button>
          </li>
        ))}
        {!isPreloading && !adminData.products.length && <li className="p-3 text-gray-600">{t('catalog.empty')}</li>}
      </ul>
    </section>
  );
}

import { useState } from 'react';
import api from '../api/axios';
import { useLanguage } from '../context/LanguageContext';
import { X, Pencil, CheckCircle2, AlertCircle, Phone, User, MapPin, Briefcase } from 'lucide-react';
import { cleanPhone } from '../utils/phone';

// The ONLY fields a user may change. Anything else (points, tier, notes, POP, validation...) is never sent.
const FIELDS = [
  ['first_name', 'modal.first_name', User],
  ['last_name', 'modal.last_name', User],
  ['phone_number', 'modal.phone', Phone],
  ['address', 'modal.address', MapPin],
  ['profession', 'modal.profession', Briefcase],
];

export default function CustomerEditModal({ customer, onClose, onSaved }) {
  const { t } = useLanguage();
  const [form, setForm] = useState(() =>
    Object.fromEntries(FIELDS.map(([k]) => [k, String(customer[k] ?? '')])));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const clean = (k, v) => (k === 'phone_number' ? cleanPhone(v) : v.trim());
  const changedKeys = FIELDS.map(([k]) => k).filter((k) => clean(k, form[k]) !== String(customer[k] ?? '').trim());

  const save = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.first_name.trim() || !form.last_name.trim()) { setError(t('cust_edit.name_required')); return; }
    if (!/^\+?\d{9,15}$/.test(cleanPhone(form.phone_number))) { setError(t('cust_edit.phone_invalid')); return; }
    if (changedKeys.length === 0) { onClose(); return; }

    const body = {};
    changedKeys.forEach((k) => { body[k] = clean(k, form[k]); });

    setSaving(true);
    try {
      const r = await api.patch(`/customers/${customer.id}`, body);
      // Merge back only the editable fields so stats / points held by the parent are never overwritten
      const server = r.data?.data && typeof r.data.data === 'object' ? r.data.data : {};
      const merged = { ...customer };
      FIELDS.forEach(([k]) => { merged[k] = k in body ? (server[k] ?? body[k]) : customer[k]; });
      onSaved?.(merged);
      onClose();
    } catch (err) {
      const d = err.response?.data;
      setError(d?.code === 'CUSTOMER_PHONE_EXISTS' ? t('cust_edit.phone_exists') : (d?.message || t('common.action_failed')));
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 text-start">
      <form onSubmit={save} className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50 rounded-t-xl">
          <h3 className="font-bold text-lg text-gray-900 flex items-center gap-2"><Pencil size={18} className="text-indigo-600" /> {t('cust_edit.title')}</h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
        </div>

        {error && (
          <div className="mx-4 mt-3 rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-700 flex items-start gap-2">
            <AlertCircle size={16} className="mt-0.5 shrink-0" /><span>{error}</span>
          </div>
        )}

        <div className="p-6 overflow-y-auto flex-1 space-y-3">
          {FIELDS.map(([k, label, Icon]) => (
            <div key={k}>
              <label className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-gray-500"><Icon size={13} /> {t(label)}</label>
              <input
                type="text" value={form[k]} autoComplete="off"
                dir={k === 'phone_number' ? 'ltr' : undefined}
                onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))}
                className={`w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-indigo-500 ${k === 'phone_number' ? 'font-mono' : ''}`}
              />
            </div>
          ))}
          <p className="text-xs text-gray-400">{t('cust_edit.phone_hint')}</p>
        </div>

        <div className="flex justify-between gap-3 border-t border-gray-100 p-4 bg-gray-50 rounded-b-xl">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50">{t('common.cancel')}</button>
          <button type="submit" disabled={saving || changedKeys.length === 0} className="flex items-center gap-2 px-6 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50">
            <CheckCircle2 size={16} /> {saving ? t('common.saving') : t('cust_edit.save')}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Small "Edit" button that opens the modal. onSaved(updatedCustomer) gets the merged customer. */
export function CustomerEditButton({ customer, onSaved, className = '' }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  if (!customer?.id) return null;
  return (
    <>
      <button
        type="button" onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-50 ${className}`}
      >
        <Pencil size={13} /> {t('cust_edit.button')}
      </button>
      {open && <CustomerEditModal customer={customer} onClose={() => setOpen(false)} onSaved={onSaved} />}
    </>
  );
}

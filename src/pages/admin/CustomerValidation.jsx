import { useLanguage } from '../../context/LanguageContext';
import { useState, useEffect, useCallback } from 'react';
import api from '../../api/axios';
import { notifyCorrectionsChanged } from '../../hooks/useCorrectionAlerts';
import {
  UserCheck, Search, RefreshCw, AlertCircle, CheckCircle2, X, Pencil, ChevronLeft, ChevronRight,
  MessageSquareWarning, Phone, MapPin, Briefcase, User, AlertTriangle, ShieldCheck, ShieldAlert,
  UserX, Clock
} from 'lucide-react';

const PAGE_SIZE = 50;

const FILTER_OPTIONS = [
  ['all', 'All customers'],
  ['valid', 'Valid'],
  ['invalid', 'Not valid'],
  ['unreviewed', 'Not reviewed yet'],
  ['pending', 'Has corrections to review'],
];

const formatDateTime = (s) =>
  s
    ? new Date(s).toLocaleString('en-GB', { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    : '—';

const inputCls = 'w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-white';

// ─── Header counters (click one to filter) ───────────────────────────────────
export function CountChips({ counts, active, onPick }) {
  const chips = [
    { key: 'all', label: 'Total Customers', value: counts.total, cls: 'text-blue-600', bg: 'bg-blue-50', icon: UserCheck },
    { key: 'valid', label: 'Valid Profiles', value: counts.valid, cls: 'text-emerald-600', bg: 'bg-emerald-50', icon: ShieldCheck },
    { key: 'invalid', label: 'Flagged Invalid', value: counts.invalid, cls: 'text-red-600', bg: 'bg-red-50', icon: ShieldAlert },
    { key: 'unreviewed', label: 'Awaiting Review', value: counts.unreviewed, cls: 'text-gray-600', bg: 'bg-gray-100', icon: Clock },
    { key: 'pending', label: 'Pending Corrections', value: counts.customers_with_pending, cls: 'text-amber-600', bg: 'bg-amber-50', icon: AlertTriangle },
  ];
  return (
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
      {chips.map((c) => {
        const Icon = c.icon;
        const isActive = active === c.key;
        return (
          <button
            key={c.key}
            type="button"
            onClick={() => onPick(c.key)}
            className={`flex flex-col p-4 rounded-2xl text-start shadow-sm transition-all duration-200 ${
              isActive ? 'bg-white ring-2 ring-blue-500 scale-[1.02]' : 'bg-white ring-1 ring-gray-200 hover:bg-gray-50'
            }`}
          >
            <div className="text-[10px] font-black uppercase tracking-wider text-gray-500 mb-2">{c.label}</div>
            <div className="flex items-center gap-3">
              <div className={`p-2 rounded-xl ${c.bg} ${c.cls}`}>
                <Icon size={20} />
              </div>
              <div className={`text-2xl font-black ${c.cls}`} data-testid={`count-${c.key}`}>
                {Number(c.value) || 0}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function StatusBadge({ status }) {
  const { t } = useLanguage();
  if (status === 'valid') return <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-700"><CheckCircle2 size={12}/> {t('validation.valid')}</span>;
  if (status === 'invalid') return <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-red-700"><UserX size={12}/> {t('validation.invalid')}</span>;
  return <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-gray-500"><Clock size={12}/> {t('validation.unreviewed')}</span>;
}

// ─── Table ───────────────────────────────────────────────────────────────────
export function ValidationTable({ items, offset, loading, busyId, onToggle, onReview }) {
  const { t } = useLanguage();
  const th = 'px-3 py-3 text-[10px] font-black text-gray-500 uppercase tracking-wider';

  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-gray-200">
      <div className="w-full overflow-x-auto">
        <table className="w-full table-auto divide-y divide-gray-100 text-sm text-start sticky-table min-w-[640px]">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              <th className={`${th} text-start`}>#</th>
              <th className={`${th} text-start`}>{t('validation.customer_identity')}</th>
              <th className={`${th} text-start`}>{t('validation.created_by')}</th>
              <th className={`${th} text-start`}>Address &amp; Profession</th>
              <th className={`${th} text-start`}>Status &amp; Commission</th>
              <th className={`${th} text-center`}>{t('validation.valid_not_valid')}</th>
              <th className={`${th} text-start`}>{t('validation.cashier_corrections')}</th>
              <th className={`${th} text-end`}>{t('daily.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr><td colSpan="8" className="px-4 py-16 text-center"><RefreshCw className="inline animate-spin text-blue-600" size={32} /></td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan="8" className="px-4 py-16 text-center text-gray-500 font-medium text-base">{t('validation.no_match')}</td></tr>
            ) : (
              items.map((c, i) => {
                const pending = c.pending_corrections || [];
                const isValid = c.validation_status === 'valid';
                const isInvalid = c.validation_status === 'invalid';
                const busy = busyId === c.id;
                const commAmt = c.commission_amount || 25;
                
                return (
                  <tr key={c.id} className={`transition-colors ${!c.validation_status ? 'bg-blue-50/20' : pending.length ? 'bg-amber-50/30' : 'hover:bg-blue-50/30'}`} data-testid="validation-row">
                    <td className="px-3 py-3 text-xs font-bold text-gray-400">{offset + i + 1}</td>
                    <td className="px-3 py-3">
                      <div className="font-bold text-gray-900 text-sm mb-0.5">{c.first_name} {c.last_name}</div>
                      <div className="font-mono text-xs font-medium text-gray-500 flex items-center gap-1.5"><Phone size={12}/> {c.phone_number}</div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-bold text-gray-900 text-xs">{c.created_by_name || 'System'}</div>
                      {c.store_name && <div className="text-[10px] font-bold text-gray-500 uppercase">{c.store_name}</div>}
                      {c.created_at && <div className="text-[10px] text-gray-400 mt-0.5">{formatDateTime(c.created_at)}</div>}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-gray-800 text-xs flex items-center gap-1.5 mb-1"><MapPin size={13} className="text-gray-400 shrink-0"/> <span>{c.address || '—'}</span></div>
                      <div className="font-medium text-gray-600 text-xs flex items-center gap-1.5"><Briefcase size={13} className="text-gray-400 shrink-0"/> <span>{c.profession || '—'}</span></div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="mb-1.5"><StatusBadge status={c.validation_status} /></div>
                      {c.created_by_role === 'cashier' && (
                        <div className={`text-[10px] font-black uppercase px-2 py-0.5 rounded inline-block ${
                          isInvalid
                            ? 'bg-red-100 text-red-700 border border-red-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}>
                          {isInvalid ? `−${commAmt} DA Deducted` : `+${commAmt} DA Commission`}
                        </div>
                      )}
                      {isInvalid && c.review_note && <div className="mt-1 text-xs font-bold text-red-600 bg-red-50 p-1.5 rounded-lg block border border-red-100" title={c.review_note}>Note: {c.review_note}</div>}
                      {c.validation_status && c.reviewed_at && (
                        <div className="mt-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                          By {c.reviewed_by_name || 'System'} · {formatDateTime(c.reviewed_at)}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          disabled={busy}
                          onClick={() => onToggle(c, 'valid', !isValid)}
                          title={t('validation.mark_valid_tip')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                            isValid
                              ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-200'
                              : 'bg-gray-100 text-gray-700 hover:bg-emerald-50 hover:text-emerald-700'
                          }`}
                        >
                          <CheckCircle2 size={15} /> Valid
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => onToggle(c, 'invalid', !isInvalid)}
                          title={t('validation.mark_invalid_tip')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                            isInvalid
                              ? 'bg-red-600 text-white shadow-sm ring-2 ring-red-200'
                              : 'bg-gray-100 text-gray-700 hover:bg-red-50 hover:text-red-700'
                          }`}
                        >
                          <UserX size={15} /> Not Valid
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      {pending.length === 0 ? (
                        <span className="text-xs font-medium text-gray-400">—</span>
                      ) : (
                        <div className="space-y-1.5">
                          {pending.slice(0, 2).map((p) => (
                            <div key={p.id} className="rounded-xl bg-white px-2.5 py-1.5 text-xs border border-amber-200 shadow-sm flex items-start gap-1.5">
                              <AlertTriangle size={13} className="text-amber-500 shrink-0 mt-0.5" />
                              <div>
                                <div className="font-bold text-gray-800 line-clamp-2 leading-tight mb-0.5">{p.description}</div>
                                <div className="text-[10px] font-black uppercase text-gray-400 tracking-wider">{p.submitted_by || 'Unknown'} · {formatDateTime(p.created_at)}</div>
                              </div>
                            </div>
                          ))}
                          {pending.length > 2 && <div className="text-[10px] font-black uppercase text-amber-700 tracking-wider bg-amber-100 inline-block px-2 py-0.5 rounded-full">+{pending.length - 2} more</div>}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-end">
                      <button
                        onClick={() => onReview(c)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-600 hover:text-white transition-colors shadow-sm"
                      >
                        <Pencil size={14} /> Review
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── "Not valid" → optional note for the cashier ─────────────────────────────
export function InvalidNoteModal({ customer, onClose, onSave }) {
  const { t } = useLanguage();
  const [note, setNote] = useState(customer.review_note || '');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    await onSave(note.trim());
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm text-start">
      <form onSubmit={submit} className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between border-b border-gray-100 bg-red-50 p-6">
          <h3 className="flex items-center gap-2 text-lg font-black text-red-900"><ShieldAlert size={22} className="text-red-600"/> {t('validation.mark_invalid_title')}</h3>
          <button type="button" onClick={onClose} className="text-red-400 hover:text-red-800 bg-white p-1.5 rounded-full shadow-sm"><X size={20} /></button>
        </div>
        <div className="p-8 space-y-6">
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
            <div className="text-sm font-bold text-gray-900 mb-1">{customer.first_name} {customer.last_name}</div>
            <div className="font-mono text-xs text-gray-500">{customer.phone_number}</div>
            <p className="mt-3 text-xs font-medium text-red-700 leading-relaxed">Marking this customer <b>{t('validation.not_valid')}</b> automatically deducts the new-customer commission (<b>−{customer.commission_amount || 25} DA</b>) from <b>{customer.created_by_name || 'the cashier'}</b> and alerts them to fix the customer details.</p>
          </div>
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-gray-700">
              What needs fixing? <span className="font-medium normal-case text-gray-400">{t('modal.optional')}</span>
            </label>
            <textarea
              rows={3} maxLength={500} autoFocus value={note} onChange={(e) => setNote(e.target.value)}
              placeholder={t('validation.reject_example')}
              className={`${inputCls} resize-none`}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-gray-300 bg-white px-6 py-3 text-sm font-bold text-gray-700 hover:bg-gray-50 shadow-sm transition-colors">{t('common.cancel')}</button>
            <button type="submit" disabled={saving} className="rounded-xl bg-red-600 px-6 py-3 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50 shadow-sm transition-all active:scale-95">
              {saving ? 'Saving...' : 'Mark as Invalid'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

// ─── Review modal ────────────────────────────────────────────────────────────
const FIELDS = [
  ['phone_number', 'Phone Number', Phone],
  ['first_name', 'First Name', User],
  ['last_name', 'Last Name', User],
  ['address', 'Address', MapPin],
  ['profession', 'Profession', Briefcase],
];

export function ReviewModal({ customer, onClose, onSaved, onChanged }) {
  const { t } = useLanguage();
  const [form, setForm] = useState({
    phone_number: customer.phone_number || '',
    first_name: customer.first_name || '',
    last_name: customer.last_name || '',
    address: customer.address || '',
    profession: customer.profession || '',
  });
  const [corrections, setCorrections] = useState(customer.pending_corrections || []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const changed = FIELDS.some(([k]) => form[k].trim() !== String(customer[k] ?? '').trim());

  const dismiss = async (id) => {
    setError('');
    try {
      await api.post(`/customer-validation/corrections/${id}/resolve`, { action: 'dismissed' });
      setCorrections((list) => list.filter((x) => x.id !== id));
      onChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not dismiss this correction.');
    }
  };

  const save = async (markValid) => {
    if (FIELDS.some(([k]) => !form[k].trim())) { setError(t('validation.all_fields_required')); return; }
    setSaving(true);
    setError('');
    try {
      if (changed) {
        const body = {};
        FIELDS.forEach(([k]) => { body[k] = form[k].trim(); });
        await api.patch(`/customers/${customer.id}`, body);
      }
      if (markValid) await api.put(`/customer-validation/${customer.id}`, { status: 'valid' });
      onSaved(markValid ? 'Customer updated and marked valid.' : 'Customer updated.');
    } catch (err) {
      setError(err.response?.data?.message || 'Save failed.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm text-start overflow-y-auto">
      <div className="flex w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl animate-in zoom-in-95 duration-200 my-8">
        
        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 p-6 sticky top-0 z-10">
          <h3 className="flex items-center gap-2 text-xl font-black text-gray-900"><ShieldCheck size={24} className="text-blue-600" /> {t('validation.review_title')}</h3>
          <button onClick={() => !saving && onClose()} className="text-gray-400 hover:text-gray-900 bg-white border border-gray-200 p-1.5 rounded-full shadow-sm"><X size={20} /></button>
        </div>

        <div className="flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-gray-100 bg-white">
          
          {/* Left Column: Alerts & Notes */}
          <div className="w-full lg:w-1/3 bg-gray-50/50 p-6 md:p-8 space-y-6">
            <div>
              <div className="mb-4 flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-800">
                <MessageSquareWarning size={16}/> Cashier Corrections ({corrections.length})
              </div>
              
              {customer.validation_status === 'invalid' && customer.review_note && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 mb-4 text-sm text-red-900 shadow-sm">
                  <span className="font-bold block mb-1">{t('validation.your_reject_note')}</span> 
                  {customer.review_note}
                </div>
              )}

              {corrections.length === 0 ? (
                <div className="rounded-xl border-2 border-dashed border-gray-200 p-6 text-center text-sm font-bold text-gray-400">{t('validation.no_corrections')}</div>
              ) : (
                <div className="space-y-3" data-testid="corrections-list">
                  {corrections.map((p) => (
                    <div key={p.id} className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
                      <div className="whitespace-pre-wrap break-words text-sm font-bold text-gray-900">{p.description}</div>
                      <div className="flex items-center justify-between mt-1">
                        <div className="text-[10px] font-black uppercase tracking-wider text-amber-700/60">
                          {p.submitted_by || 'Unknown'} · {new Date(p.created_at).toLocaleDateString()}
                        </div>
                        <button type="button" onClick={() => dismiss(p.id)} className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-gray-600 shadow-sm ring-1 ring-gray-200 hover:bg-gray-50 hover:text-red-600 transition-colors">
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Editable Form */}
          <div className="w-full lg:w-2/3 p-6 md:p-8 space-y-6">
            {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700 mb-6 flex items-center gap-2"><AlertCircle size={18}/> {error}</div>}
            
            <div>
              <div className="mb-6 text-sm font-black uppercase tracking-wider text-gray-400 border-b border-gray-100 pb-2">{t('validation.profile_data')}</div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {FIELDS.map(([key, label, Icon]) => (
                  <div key={key} className={key === 'address' ? 'sm:col-span-2' : ''}>
                    <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-gray-500">
                      <Icon size={14} className="text-gray-400" /> {label}
                    </label>
                    <input
                      type="text" value={form[key]}
                      onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                      className={inputCls}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-gray-100 bg-gray-50 p-6 sticky bottom-0 z-10">
          <button onClick={onClose} disabled={saving} className="rounded-xl border border-gray-300 bg-white px-6 py-3 text-sm font-bold text-gray-700 hover:bg-gray-100 shadow-sm transition-colors">{t('common.cancel')}</button>
          
          <div className="flex gap-3 w-full sm:w-auto">
            <button
              onClick={() => save(false)} disabled={saving || !changed}
              className="flex-1 sm:flex-none rounded-xl border border-blue-200 bg-blue-50 px-6 py-3 text-sm font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-40 transition-colors shadow-sm"
            >
              {t('validation.save_edits_only')}
            </button>
            <button
              onClick={() => save(true)} disabled={saving}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-8 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50 transition-all active:scale-95 shadow-sm"
            >
              <CheckCircle2 size={18} /> {saving ? 'Saving...' : 'Save & Mark Valid'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────────
export default function CustomerValidation() {
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [data, setData] = useState({ items: [], total: 0, counts: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [noteTarget, setNoteTarget] = useState(null);
  const [reviewTarget, setReviewTarget] = useState(null);

  const fetchList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: PAGE_SIZE, offset: page * PAGE_SIZE };
      if (search.trim()) params.q = search.trim();
      if (filter !== 'all') params.validation = filter;
      const r = await api.get('/customer-validation', { params });
      setData(r.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load customers.');
    } finally {
      setLoading(false);
    }
  }, [search, filter, page]);

  useEffect(() => {
    const timer = setTimeout(fetchList, search ? 300 : 0);
    return () => clearTimeout(timer);
  }, [fetchList, search]);

  const flash = (msg) => { setSuccess(msg); setTimeout(() => setSuccess(''), 4000); };

  const putStatus = async (id, status, note) => {
    setBusyId(id);
    setError('');
    try {
      const r = await api.put(`/customer-validation/${id}`, { status, note: note || undefined });
      const closed = r.data?.data?.closed_corrections || 0;
      flash(closed > 0 ? `Marked valid — ${closed} cashier correction(s) closed.` : 'Validation updated.');
      await fetchList();
      notifyCorrectionsChanged();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update the validation.');
    } finally {
      setBusyId(null);
    }
  };

  const onToggle = (c, which, checked) => {
    if (!checked) return putStatus(c.id, 'unreviewed');                 // unticking = back to "not reviewed"
    if (which === 'invalid') { setNoteTarget(c); return undefined; }    // ask for the optional note first
    const n = (c.pending_corrections || []).length;
    if (n > 0 && !window.confirm(`This customer has ${n} correction(s) from cashiers waiting for review.\nMarking it valid will close them. Continue?`)) {
      return undefined;
    }
    return putStatus(c.id, 'valid');
  };

  const afterReview = (msg) => {
    setReviewTarget(null);
    flash(msg);
    fetchList();
    notifyCorrectionsChanged();
  };

  const pickFilter = (key) => { setFilter(key); setPage(0); };

  const from = data.total === 0 ? 0 : page * PAGE_SIZE + 1;
  const to = Math.min((page + 1) * PAGE_SIZE, data.total);
  const hasNext = (page + 1) * PAGE_SIZE < data.total;

  return (
    <div className="space-y-6 pb-12 text-start relative">
      
      <div className="flex flex-col gap-4 border-b border-gray-200 pb-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black tracking-tight text-gray-900">
            <ShieldCheck className="text-blue-600" /> Verification Center
          </h1>
          <p className="text-sm text-gray-500 font-medium mt-1">{t('validation.subtitle')}</p>
        </div>
        <button
          onClick={fetchList}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 shadow-sm transition-all active:scale-95"
        >
          <RefreshCw size={16} /> Refresh Queue
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700 animate-in fade-in">
          <AlertCircle size={18} className="shrink-0" /><span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-bold text-green-700 animate-in fade-in">
          <CheckCircle2 size={18} className="shrink-0" /><span>{success}</span>
        </div>
      )}

      {/* KPI FILTERS */}
      <CountChips counts={data.counts || {}} active={filter} onPick={pickFilter} />

      {/* SEARCH BAR */}
      <div className="flex flex-col md:flex-row items-center gap-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-gray-200">
        <div className="relative w-full md:w-1/2">
          <Search size={18} className="absolute start-4 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text" value={search} placeholder={t('validation.search_placeholder')}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            className={`${inputCls} pl-11 rtl:pr-11 py-3 bg-gray-50`}
          />
        </div>
        <div className="w-full md:w-1/3">
          <select
            value={filter} onChange={(e) => pickFilter(e.target.value)}
            className={`${inputCls} py-3 cursor-pointer`}
          >
            {FILTER_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      </div>

      {/* TABLE */}
      <ValidationTable
        items={data.items} offset={page * PAGE_SIZE} loading={loading} busyId={busyId}
        onToggle={onToggle} onReview={setReviewTarget}
      />

      {/* PAGINATION */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
        <span className="text-sm font-bold text-gray-500 bg-white px-4 py-2 rounded-xl border border-gray-200 shadow-sm">{data.total === 0 ? 'No customers' : `Showing ${from}–${to} of ${data.total}`}</span>
        <div className="flex gap-2 w-full sm:w-auto">
          <button
            onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0 || loading}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40 transition-colors shadow-sm"
          >
            <ChevronLeft size={16} className="rtl:rotate-180" /> Previous
          </button>
          <button
            onClick={() => setPage((p) => p + 1)} disabled={!hasNext || loading}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40 transition-colors shadow-sm"
          >
            Next <ChevronRight size={16} className="rtl:rotate-180" />
          </button>
        </div>
      </div>

      {/* MODALS */}
      {noteTarget && (
        <InvalidNoteModal
          customer={noteTarget}
          onClose={() => setNoteTarget(null)}
          onSave={async (note) => { const id = noteTarget.id; setNoteTarget(null); await putStatus(id, 'invalid', note); }}
        />
      )}
      {reviewTarget && (
        <ReviewModal
          customer={reviewTarget}
          onClose={() => setReviewTarget(null)}
          onSaved={afterReview}
          onChanged={() => { fetchList(); notifyCorrectionsChanged(); }}
        />
      )}
    </div>
  );
}

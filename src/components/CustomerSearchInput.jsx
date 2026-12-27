import { useState, useEffect, useRef } from 'react';
import api from '../api/axios';
import { useLanguage } from '../context/LanguageContext';
import { Search, RefreshCw, MapPin, UserPlus } from 'lucide-react';

import { isPhoneLike, cleanPhone } from '../utils/phone';
// Hides the "LEGACY-UNKNOWN" placeholder customer (no real phone number).
const hasRealPhone = (p) => /\d{6,}/.test(p || '');

/**
 * One box for "name OR phone number".
 *
 *  - Typing a phone number  -> calls onPhoneChange(cleanPhone). Your existing lookup / auto-register
 *    flow (phoneNumber.length >= 9) keeps working exactly as before.
 *  - Typing a name          -> calls onPhoneChange('') and shows a dropdown of matching customers.
 *    Clicking one calls onPhoneChange(thatPhone) (+ onPick(customer)), so your existing lookup
 *    effect loads the customer.
 *  - Name with no match     -> tells the cashier to type the phone number to create a new customer.
 *
 * `value` is the phone number kept in the parent's state (phoneNumber / searchPhone / phoneInput).
 */
export default function CustomerSearchInput({
  value, onPhoneChange, onPick, placeholder, autoFocus = false,
  focusClass = 'focus:border-red-500', large = false,
}) {
  const { t } = useLanguage();
  const [draft, setDraft] = useState({ text: value || '', phone: value || '' });
  const [match, setMatch] = useState(null);
  // A parent selection replaces the draft, even if its value is cleared later.
  if (draft.phone !== (value || '')) {
    setDraft({ text: value || '', phone: value || '' });
  }
  const text = draft.text;
  const setText = (next) => setDraft({ text: next, phone: isPhoneLike(next) ? cleanPhone(next) : '' });
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const phoneMode = isPhoneLike(text);
  const q = text.trim();
  const enough = phoneMode ? cleanPhone(q).length >= 3 : q.length >= 2;

  const results = match?.query === q ? match.rows : [];
  const searching = enough && match?.query !== q;

  // Debounced search by name / phone fragment
  useEffect(() => {
    if (!enough) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const r = await api.get('/customers', { params: { q: phoneMode ? cleanPhone(q) : q, limit: 8, sort: 'name' } });
        if (!cancelled) setMatch({ query: q, rows: (r.data.data || []).filter((c) => hasRealPhone(c.phone_number)).slice(0, 8) });
      } catch {
        if (!cancelled) setMatch({ query: q, rows: [] });
      }
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [q, phoneMode, enough]);

  // Close the dropdown on outside click
  useEffect(() => {
    const onDown = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const handleChange = (e) => {
    const v = e.target.value;
    setText(v);
    setOpen(true);
    onPhoneChange(isPhoneLike(v) ? cleanPhone(v) : '');
  };

  const pick = (c) => {
    setText(c.phone_number);
    setOpen(false);
    onPhoneChange(c.phone_number);
    onPick?.(c);
  };

  const fullPhoneTyped = phoneMode && cleanPhone(q).length >= 9;
  const showList = open && enough && results.length > 0;
  // Name typed, nothing found -> ask for the phone number so a new customer can be created
  const showCreateHint = open && enough && !searching && results.length === 0 && !phoneMode;

  return (
    <div className="relative" ref={wrapRef}>
      <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
      <input
        type="text" autoFocus={autoFocus} autoComplete="off"
        placeholder={placeholder} value={text} onChange={handleChange}
        onFocus={() => setOpen(true)}
        className={`w-full ps-10 pe-10 ${large ? 'py-4 text-lg' : 'py-3'} border-2 border-gray-200 rounded-xl font-bold text-gray-900 focus:outline-none ${focusClass} transition-colors`}
      />
      {searching && <RefreshCw size={16} className="absolute end-3 top-1/2 -translate-y-1/2 text-gray-400 animate-spin" />}

      {showList && !fullPhoneTyped && (
        <ul className="absolute z-30 mt-1 w-full max-h-72 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg divide-y divide-gray-100 text-start">
          {results.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => pick(c)} className="w-full px-4 py-2.5 text-start hover:bg-gray-50 flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block font-bold text-gray-900 truncate">{c.first_name} {c.last_name}</span>
                  {c.address && <span className="flex items-center gap-1 text-xs text-gray-500 truncate"><MapPin size={11} /> {c.address}</span>}
                </span>
                <span className="font-mono text-sm text-gray-600 shrink-0" dir="ltr">{c.phone_number}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {showCreateHint && (
        <div className="absolute z-30 mt-1 w-full rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-medium text-orange-800 flex items-start gap-2 text-start">
          <UserPlus size={16} className="mt-0.5 shrink-0" /> {t('search.no_match_type_phone')}
        </div>
      )}
    </div>
  );
}

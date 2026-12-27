import { useState, useMemo, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Search, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

const MAX_ROWS = 100; // rows rendered at once; the footer says how many more match
const DEFAULT_INPUT = 'w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow';

// lower-case + strip accents, so "ecouteurs" finds "Écouteurs"
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const defaultLabel = (p) => `${p.name}${p.track_serial ? ' 📱' : ''}`;

/**
 * Searchable replacement for a "choose a product" <select>.
 *
 *  - Click the field (or press ↓) to see the products; start typing and the list shrinks live to every
 *    product matching what you typed (name, SKU, barcode, model, brand). Several words = all must match.
 *  - Click a row, or ↑/↓ + Enter, to pick. Esc closes. The ✕ clears the choice.
 *  - The list is drawn in a portal with fixed positioning, so it is never clipped by a scrolling table
 *    or an overflow-hidden card.
 *
 * Props
 *   products   array of products ({ id, name, sku?, barcode?, model?, track_serial?, stock_quantity? })
 *   value      selected product id ('' when none) — same string/number the old <select> held
 *   onChange   (idAsString, product | null) => void   ('' / null when cleared)
 *   getLabel   text shown in the box once a product is picked
 *   inputClass classes of the box (pass the page's own `input` string so it looks like its neighbours)
 *   required   keeps the browser's "please fill out this field" check inside a <form>
 *   showStock  show "Stock: N" on non-serial products
 */
export default function ProductSearchSelect({
  products = [], value = '', onChange, getLabel = defaultLabel,
  inputClass = DEFAULT_INPUT, placeholder, required = false, showStock = false,
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(null); // null = show the picked product's label; string = what is being typed
  const [active, setActive] = useState(-1); // highlighted row, -1 = none
  const [pos, setPos] = useState(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const selected = useMemo(() => products.find((p) => String(p.id) === String(value)) || null, [products, value]);

  const index = useMemo(
    () => products.map((p) => ({ p, hay: norm([p.name, p.sku, p.barcode, p.model, p.brand_name, p.category_name].filter(Boolean).join(' ')) })),
    [products],
  );

  const matches = useMemo(() => {
    const terms = norm(query ?? '').split(/\s+/).filter(Boolean);
    if (!terms.length) return products;
    const q = terms.join(' ');
    // exact SKU / barcode first (scanner friendly), then names starting with the text, then the rest
    const rank = (p) => (norm(p.barcode) === q || norm(p.sku) === q ? 0 : norm(p.name).startsWith(q) ? 1 : 2);
    return index.filter(({ hay }) => terms.every((w) => hay.includes(w))).map((h) => h.p).sort((a, b) => rank(a) - rank(b));
  }, [products, index, query]);

  const shown = matches.slice(0, MAX_ROWS);
  const hidden = matches.length - shown.length;

  const place = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const below = window.innerHeight - r.bottom;
    const flip = below < 200 && r.top > below; // open upwards when there is little room underneath
    const room = (flip ? r.top : below) - 12;
    setPos({
      left: r.left, width: r.width, maxHeight: Math.max(120, Math.min(288, room)),
      ...(flip ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }),
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return undefined;
    place();
    const onScroll = (e) => { if (!listRef.current?.contains(e.target)) place(); };
    window.addEventListener('resize', place);
    window.addEventListener('scroll', onScroll, true); // capture: also catches scrolling inside tables / panels
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', onScroll, true); };
  }, [open, place]);

  useEffect(() => {
    if (open) listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const close = () => { setOpen(false); setQuery(null); setActive(-1); };
  const pick = (p) => { onChange?.(String(p.id), p); close(); };
  const clear = () => { onChange?.('', null); setQuery(null); inputRef.current?.focus(); };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true); else setActive((i) => Math.min(i + 1, shown.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      if (!open) return; // closed: let a surrounding <form> submit as usual
      e.preventDefault();
      if (active >= 0 && shown[active]) pick(shown[active]); else close();
    } else if (e.key === 'Escape') {
      if (open) { e.preventDefault(); close(); }
    } else if (e.key === 'Tab') {
      close();
    }
  };

  const display = query ?? (selected ? getLabel(selected) : '');

  const list = open && pos && createPortal(
    <ul
      ref={listRef} role="listbox"
      onMouseDown={(e) => e.preventDefault()} // keep focus in the box while clicking / dragging the scrollbar
      style={{ position: 'fixed', zIndex: 1000, left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }}
      className="overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl divide-y divide-gray-100 text-start"
    >
      {shown.length === 0 && (
        <li className="px-4 py-3 text-sm text-gray-500 italic">{t('modal.no_products_found')}{query ? ` "${query}"` : ''}</li>
      )}
      {shown.map((p, i) => {
        const meta = [p.sku, p.barcode, p.model].filter(Boolean).join(' · ');
        const isSelected = selected && p.id === selected.id;
        return (
          <li
            key={p.id} role="option" aria-selected={!!isSelected} data-active={i === active}
            onMouseEnter={() => setActive(i)} onClick={() => pick(p)}
            className={`px-4 py-2.5 cursor-pointer flex items-center justify-between gap-3 ${i === active ? 'bg-blue-50' : ''} ${isSelected ? 'border-s-4 border-blue-500' : ''}`}
          >
            <span className="min-w-0">
              <span className="block text-sm font-bold text-gray-900 truncate">{p.name}{p.track_serial ? ' 📱' : ''}</span>
              {meta && <span className="block text-xs text-gray-500 font-mono truncate" dir="ltr">{meta}</span>}
            </span>
            {showStock && !p.track_serial && (
              <span className="shrink-0 text-xs font-bold text-gray-600 bg-gray-100 rounded-md px-2 py-0.5">{t('inv.stock', 'Stock')}: {p.stock_quantity ?? 0}</span>
            )}
          </li>
        );
      })}
      {hidden > 0 && (
        <li className="px-4 py-2 text-xs text-gray-400 text-center">+{hidden} {t('inv.keep_typing', 'more — keep typing to narrow down')}</li>
      )}
    </ul>,
    document.body,
  );

  return (
    <div className="relative">
      <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-gray-400" />
      <input
        ref={inputRef} type="text" autoComplete="off"
        role="combobox" aria-expanded={open} aria-autocomplete="list"
        value={display}
        placeholder={placeholder || t('inv.search_product', 'Search product by name, SKU or barcode…')}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); }}
        onFocus={(e) => { setOpen(true); setActive(-1); e.target.select(); }}
        onClick={() => setOpen(true)}
        onBlur={close}
        onKeyDown={handleKeyDown}
        className={`${inputClass} ps-9 ${selected ? 'pe-9' : 'pe-4'}`}
      />
      {selected && (
        <button
          type="button" tabIndex={-1} aria-label={t('common.clear', 'Clear')}
          onMouseDown={(e) => e.preventDefault()} onClick={clear}
          className="absolute end-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
        >
          <X size={14} />
        </button>
      )}
      {/* invisible field so a surrounding <form> still blocks submit until a product is chosen */}
      {required && (
        <input
          tabIndex={-1} aria-hidden="true" required
          value={selected ? String(selected.id) : ''} onChange={() => {}}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-0 w-full opacity-0"
        />
      )}
      {list}
    </div>
  );
}
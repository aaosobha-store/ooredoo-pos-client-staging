import { useState, useEffect, useMemo } from 'react';
import api from '../../api/axios';
import { Barcode, Printer, Save, RotateCcw, RefreshCw, AlertTriangle, CheckCircle2, LayoutTemplate, Settings2 } from 'lucide-react';
import {
  DEFAULT_SETTINGS, FORMATS, PAGE_SIZES, validateSettings, normalizeSettings,
  estimateContentHeightMm, barWidthMm, buildCss, buildLabelHtml,
} from '../../utils/barcodeLayout';
import { renderBarcode, printTest, sampleProduct } from '../../utils/barcodePrint';

import { useLanguage } from '../../context/LanguageContext';
const MM = 3.7795; // CSS pixels per millimetre

const inputCls = (err) =>
  `w-full rounded-xl border px-4 py-2.5 text-sm font-medium outline-none transition-shadow focus:border-blue-500 focus:ring-1 focus:ring-blue-500 bg-white ${
    err ? 'border-red-400 focus:border-red-500 focus:ring-red-500 bg-red-50/30' : 'border-gray-300'
  }`;

function Field({ label, hint, error, children }) {
  return (
    <div>
      <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wider">{label}</label>
      {children}
      {error ? <p className="mt-1.5 text-xs font-bold text-red-600 flex items-center gap-1"><AlertTriangle size={12}/> {error}</p>
        : hint ? <p className="mt-1.5 text-[11px] font-medium text-gray-500 leading-tight">{hint}</p> : null}
    </div>
  );
}

function NumberField({ label, unit, k, s, set, errors, hint }) {
  return (
    <Field label={unit ? `${label} (${unit})` : label} error={errors[k]} hint={hint}>
      <input
        type="number" step="any" value={s[k]}
        onChange={(e) => set(k, e.target.value === '' ? '' : Number(e.target.value))}
        className={inputCls(errors[k])}
      />
    </Field>
  );
}

function TextField({ label, k, s, set, errors, hint, placeholder }) {
  return (
    <Field label={label} error={errors[k]} hint={hint}>
      <input type="text" value={s[k]} placeholder={placeholder} onChange={(e) => set(k, e.target.value)} className={inputCls(errors[k])} />
    </Field>
  );
}

function SelectField({ label, k, s, set, options, hint }) {
  return (
    <Field label={label} hint={hint}>
      <select value={s[k]} onChange={(e) => set(k, e.target.value)} className={inputCls(false)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  );
}

function Toggle({ label, k, s, set }) {
  return (
    <label className="flex items-center gap-3 text-sm font-bold text-gray-700 cursor-pointer select-none self-end pb-2.5 p-3 rounded-xl border border-gray-200 bg-gray-50/50 hover:bg-gray-50 transition-colors">
      <input
        type="checkbox" checked={!!s[k]} onChange={(e) => set(k, e.target.checked)}
        className="h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
      />
      {label}
    </label>
  );
}

function Section({ title, icon: Icon, children }) {
  return (
    <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-6 sm:p-8">
      <h2 className="text-sm font-black text-gray-900 uppercase tracking-widest border-b border-gray-100 pb-3 mb-6 flex items-center gap-2">
        {Icon && <Icon size={18} className="text-blue-500" />} {title}
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">{children}</div>
    </div>
  );
}

function SheetThumb({ s }) {
  const page = PAGE_SIZES[s.page_size];
  const k = 0.7; // px per mm
  const cells = [];
  for (let r = 0; r < s.rows; r += 1) {
    for (let c = 0; c < s.columns; c += 1) {
      cells.push({
        key: `${r}-${c}`,
        left: (s.margin_left_mm + c * (s.label_width_mm + s.gap_x_mm)) * k,
        top: (s.margin_top_mm + r * (s.label_height_mm + s.gap_y_mm)) * k,
      });
    }
  }
  return (
    <div>
      <div className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-3 flex items-center gap-2">
        <LayoutTemplate size={14} className="text-gray-400"/> {s.page_size} Blueprint ({s.columns * s.rows} labels)
      </div>
      <div className="relative bg-white shadow-sm mx-auto overflow-hidden rounded-md border border-gray-300" style={{ width: page.w * k, height: page.h * k }}>
        {/* Grid lines for blueprint feel */}
        <div className="absolute inset-0" style={{ backgroundImage: 'linear-gradient(#f0f0f0 1px, transparent 1px), linear-gradient(90deg, #f0f0f0 1px, transparent 1px)', backgroundSize: '20px 20px', opacity: 0.5 }}></div>
        {cells.map((c) => (
          <div
            key={c.key}
            className="absolute border border-blue-400 bg-blue-100/50 rounded-[1px] shadow-sm"
            style={{ left: c.left, top: c.top, width: s.label_width_mm * k, height: s.label_height_mm * k }}
          />
        ))}
      </div>
    </div>
  );
}

export default function BarcodeSettings() {
  const { t } = useLanguage();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let cancelled = false;
    api.get('/settings/barcode-print')
      .then((res) => {
        if (cancelled) return;
        const data = { ...DEFAULT_SETTINGS, ...res.data.data };
        setSettings(data);
        setSaved(data);
      })
      .catch((err) => { if (!cancelled) setError(err.response?.data?.message || 'Failed to load settings.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const set = (k, v) => { setSuccess(''); setSettings((p) => ({ ...p, [k]: v })); };

  const errors = useMemo(() => validateSettings(settings), [settings]);
  const hasErrors = Object.keys(errors).length > 0;
  const dirty = JSON.stringify(settings) !== JSON.stringify(saved);
  const eff = useMemo(() => normalizeSettings(settings), [settings]);

  // Live preview (always built from sanitised values so typing never breaks it)
  const sample = useMemo(() => sampleProduct(eff.format), [eff.format]);
  const preview = useMemo(() => {
    const bc = renderBarcode(sample.barcode, eff.format);
    return bc ? { bc, html: buildLabelHtml(sample, eff, bc.svg) } : null;
  }, [eff, sample]);
  const previewCss = useMemo(() => buildCss(eff, { scope: '.bp-preview' }), [eff]);

  const barMm = preview ? barWidthMm(eff, preview.bc.modules) : 0;
  const barLevel = barMm >= 0.25 ? 'good' : barMm >= 0.19 ? 'ok' : 'poor';
  const innerH = eff.label_height_mm - 2 * eff.padding_mm;
  const contentH = estimateContentHeightMm(eff);
  const overflow = contentH > innerH;
  
  // Scale the preview for better visibility, clamped so it doesn't break the layout
  const scale = Math.min(3, 340 / (eff.label_width_mm * MM));

  const handleSave = async () => {
    if (hasErrors) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.put('/settings/barcode-print', settings);
      const data = { ...DEFAULT_SETTINGS, ...res.data.data };
      setSettings(data);
      setSaved(data);
      setSuccess(t('barcode.saved_success'));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (!window.confirm(t('barcode.reset_confirm'))) return;
    setSuccess('');
    setSettings({ ...DEFAULT_SETTINGS });
  };

  if (loading) return <div className="p-12 flex justify-center"><RefreshCw className="animate-spin text-blue-600" size={32} /></div>;

  const s = settings;

  return (
    <div className="space-y-6 pb-12 text-start relative">
      
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2 tracking-tight">
            <Barcode className="text-blue-600" /> Barcode & Label Settings
          </h1>
          <p className="text-sm text-gray-500 font-medium mt-1">{t('barcode.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={handleReset} className="flex items-center gap-2 text-sm font-bold text-gray-700 bg-white border border-gray-300 px-4 py-2.5 rounded-xl hover:bg-gray-50 transition-colors shadow-sm">
            <RotateCcw size={16} /> Reset
          </button>
          <button onClick={() => printTest(settings)} className="flex items-center gap-2 text-sm font-bold text-gray-700 bg-white border border-gray-300 px-4 py-2.5 rounded-xl hover:bg-gray-50 transition-colors shadow-sm">
            <Printer size={16} /> Test Print
          </button>
          <button onClick={handleSave} disabled={saving || hasErrors || !dirty} className="flex items-center gap-2 text-sm font-bold text-white bg-blue-600 px-6 py-2.5 rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-all active:scale-95 shadow-sm">
            {saving ? <RefreshCw size={16} className="animate-spin" /> : <Save size={16} />} 
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      {/* ALERTS */}
      <div className="space-y-3">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700 flex items-center gap-2">
            <AlertTriangle size={18} className="shrink-0" /><span>{error}</span>
          </div>
        )}
        {success && (
          <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-bold text-green-700 flex items-center gap-2">
            <CheckCircle2 size={18} className="shrink-0" /><span>{success}</span>
          </div>
        )}
        {errors.layout && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-bold text-amber-800 flex items-center gap-2">
            <AlertTriangle size={18} className="shrink-0" /><span>{errors.layout}</span>
          </div>
        )}
        {dirty && !success && (
          <div className="flex items-center gap-2 text-xs font-bold text-amber-600 bg-amber-50/50 p-2 rounded-lg border border-amber-100 w-max">
            <div className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></div>
            {t('common.unsaved_changes')}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        
        {/* SETTINGS FORMS */}
        <div className="xl:col-span-2 space-y-6">
          <Section title={t('print.paper_layout')} icon={LayoutTemplate}>
            <SelectField
              label={t('barcode.printer_type')} k="mode" s={s} set={set}
              options={[
                { value: 'roll', label: 'Label roll (Thermal Printer)' },
                { value: 'sheet', label: 'Sticker sheet (A4 / Letter)' },
              ]}
              hint={s.mode === 'roll' ? 'The page size is exactly the size of one label.' : 'Office printers with pre-cut sticker grid.'}
            />
            <NumberField label={t('barcode.label_width')} unit="mm" k="label_width_mm" s={s} set={set} errors={errors} />
            <NumberField label={t('barcode.label_height')} unit="mm" k="label_height_mm" s={s} set={set} errors={errors} />
            <NumberField label={t('barcode.inner_padding')} unit="mm" k="padding_mm" s={s} set={set} errors={errors} />
            {s.mode === 'sheet' && (
              <>
                <div className="col-span-full border-t border-gray-100 my-2 pt-4"><p className="text-[10px] font-black uppercase text-gray-500 tracking-wider">{t('barcode.sheet_grid')}</p></div>
                <SelectField
                  label={t('barcode.page_size')} k="page_size" s={s} set={set}
                  options={[{ value: 'A4', label: 'A4 (210 × 297 mm)' }, { value: 'Letter', label: 'Letter (215.9 × 279.4 mm)' }]}
                />
                <NumberField label={t('barcode.columns')} k="columns" s={s} set={set} errors={errors} />
                <NumberField label={t('barcode.rows')} k="rows" s={s} set={set} errors={errors} />
                <NumberField label={t('barcode.top_margin')} unit="mm" k="margin_top_mm" s={s} set={set} errors={errors} />
                <NumberField label={t('barcode.left_margin')} unit="mm" k="margin_left_mm" s={s} set={set} errors={errors} />
                <NumberField label={t('barcode.gap_x')} unit="mm" k="gap_x_mm" s={s} set={set} errors={errors} />
                <NumberField label={t('barcode.gap_y')} unit="mm" k="gap_y_mm" s={s} set={set} errors={errors} />
              </>
            )}
          </Section>

          <Section title={t('barcode.rendering')} icon={Barcode}>
            <SelectField
              label={t('barcode.format')} k="format" s={s} set={set}
              options={FORMATS.map((f) => ({ value: f.value, label: f.label }))}
              hint="Fallback format is Code 128 if the data doesn't fit the chosen type."
            />
            <NumberField label={t('barcode.bar_width')} unit="% of label" k="barcode_width_pct" s={s} set={set} errors={errors} />
            <NumberField label={t('barcode.bar_height')} unit="mm" k="barcode_height_mm" s={s} set={set} errors={errors} />
            <Toggle label={t('barcode.show_value')} k="show_value" s={s} set={set} />
            <NumberField label={t('barcode.value_font_size')} unit="pt" k="value_font_size_pt" s={s} set={set} errors={errors} />
          </Section>

          <Section title={t('barcode.label_content')} icon={Settings2}>
            <Toggle label={t('barcode.show_name')} k="show_name" s={s} set={set} />
            <NumberField label={t('barcode.name_font_size')} unit="pt" k="name_font_size_pt" s={s} set={set} errors={errors} />
            <NumberField label={t('barcode.name_max_lines')} k="name_max_lines" s={s} set={set} errors={errors} />

            <Toggle label={t('barcode.show_price')} k="show_price" s={s} set={set} />
            <NumberField label={t('barcode.price_font_size')} unit="pt" k="price_font_size_pt" s={s} set={set} errors={errors} />
            <TextField label={t('barcode.currency_text')} k="currency_label" s={s} set={set} errors={errors} placeholder="DA" hint="Printed after the price. Leave empty for none." />

            <Toggle label={t('print.show_store_name')} k="show_store_name" s={s} set={set} />
            <TextField label={t('print.store_name')} k="store_name" s={s} set={set} errors={errors} placeholder={t('barcode.my_shop_placeholder')} />
            <NumberField label={t('barcode.store_font_size')} unit="pt" k="store_font_size_pt" s={s} set={set} errors={errors} />

            <SelectField
              label={t('barcode.alignment')} k="text_align" s={s} set={set}
              options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }]}
            />
          </Section>

          <Section title={t('barcode.printing_rules')} icon={Printer}>
            <div className="md:col-span-2">
              <SelectField
                label={t('barcode.labels_per_product')} k="copies_mode" s={s} set={set}
                options={[
                  { value: 'fixed', label: 'A fixed number of copies per item' },
                  { value: 'stock', label: 'Dynamically print one label per unit in stock (max 500)' },
                ]}
              />
            </div>
            <div>
              <NumberField
                label={t('barcode.fixed_copies')} k="default_copies" s={s} set={set} errors={errors}
                hint={s.copies_mode === 'stock' ? 'Disabled in dynamic mode.' : undefined}
              />
            </div>
          </Section>
        </div>

        {/* LIVE PREVIEW (STICKY) */}
        <div className="space-y-6 xl:sticky xl:top-6 self-start">
          
          <div className="bg-white rounded-3xl shadow-xl border border-blue-200 p-6 flex flex-col items-center text-center overflow-hidden relative">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-400 to-indigo-500"></div>
            <h2 className="text-sm font-black text-gray-900 uppercase tracking-widest mb-6 w-full text-start">{t('barcode.live_workspace')}</h2>

            <div className="bg-gray-100 rounded-2xl p-6 w-full flex items-center justify-center min-h-[250px] shadow-inner border border-gray-200">
              {preview ? (
                <div
                  className="bg-white shadow-md ring-1 ring-gray-300 overflow-hidden shrink-0 transition-all duration-200 ease-in-out"
                  style={{ width: eff.label_width_mm * MM * scale, height: eff.label_height_mm * MM * scale }}
                >
                  <div
                    className="bp-preview"
                    style={{
                      width: `${eff.label_width_mm}mm`, height: `${eff.label_height_mm}mm`,
                      transform: `scale(${scale})`, transformOrigin: 'top left',
                    }}
                  >
                    <style>{previewCss}</style>
                    <div dangerouslySetInnerHTML={{ __html: preview.html }} />
                  </div>
                </div>
              ) : (
                <p className="text-sm font-bold text-red-600 flex items-center gap-2"><AlertTriangle size={16}/> {t('barcode.render_failed')}</p>
              )}
            </div>
            
            <p className="text-xs font-medium text-gray-500 mt-4 leading-relaxed">
              Preview enlarged for visibility.<br/>{t('barcode.real_size')} <b className="text-gray-900">{eff.label_width_mm} × {eff.label_height_mm} mm</b>
            </p>

            <div className="w-full space-y-3 mt-6 text-start">
              {preview && (
                <div className={`rounded-xl border p-4 text-xs font-medium flex gap-3 items-start ${
                    barLevel === 'good' ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : barLevel === 'ok' ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  <div className="mt-0.5 shrink-0">
                    {barLevel === 'good' ? <CheckCircle2 size={16} className="text-emerald-600"/> : <AlertTriangle size={16} className={barLevel === 'ok' ? "text-amber-600" : "text-red-600"}/>}
                  </div>
                  <div>
                    <span className="block font-bold mb-0.5">Scanner Health (Bar: {barMm.toFixed(2)} mm)</span>
                    {barLevel === 'good' && 'Optimal thickness. Highly readable by all scanners.'}
                    {barLevel === 'ok' && 'Readable by most standard scanners. Cheap readers may struggle slightly.'}
                    {barLevel === 'poor' && 'Critically thin. Scanners will likely fail. Increase barcode width or label size.'}
                  </div>
                </div>
              )}

              {overflow && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-medium text-amber-900 flex gap-3 items-start">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
                  <div>
                    <span className="block font-bold mb-0.5">{t('barcode.overflow_detected')}</span>
                    Text requires ~{contentH.toFixed(1)}mm height, but only {innerH.toFixed(1)}mm is available. Text will be cut off. Reduce font size or increase label height.
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Blueprint Thumbnail */}
          {s.mode === 'sheet' && !errors.layout && !errors.columns && !errors.rows && (
            <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-6 flex flex-col items-center">
              <SheetThumb s={eff} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
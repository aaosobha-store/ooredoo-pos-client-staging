import { useState, useEffect, useMemo } from 'react';
import api from '../../api/axios';
import { useLanguage } from '../../context/LanguageContext';
import {
  Printer, Save, RotateCcw, RefreshCw, AlertTriangle, CheckCircle2,
  LayoutTemplate, Store, Receipt, Award, MessageSquare, ListChecks, QrCode,
} from 'lucide-react';
import {
  DEFAULT_RECEIPT_SETTINGS,
  PAPER_PRESETS,
  normalizeReceiptSettings,
  validateReceiptSettings,
  setCachedReceiptSettings,
} from '../../utils/receiptSettings';
import { ReceiptContent } from '../../components/ReceiptModal';

const SAMPLE_TRANSACTION = {
  id: 4560,
  ticket_id: '4560-2',
  type: 'multi',
  created_at: new Date().toISOString(),
  customer_name: 'Karim Benali',
  customer_phone: '0551234567',
  subtotal: 2600,
  discount_total: 800,
  loyalty_discount_total: 0,
  amount: 1800,
  points_earned: 35,
  points_redeemed: 0,
  new_points_balance: 485,
  items: [
    { id: 1, type: 'storm', description: 'USSD (*580#) OP: 79605801', amount: 100, discount_amount: 0 },
    { id: 2, type: 'sim', description: 'LA GOLD 2500', amount: 1700, discount_amount: 800 },
  ],
};

const inputCls = (err) =>
  `w-full rounded-xl border px-4 py-2.5 text-sm font-medium outline-none transition-shadow focus:border-blue-500 focus:ring-1 focus:ring-blue-500 bg-white ${
    err ? 'border-red-400 focus:border-red-500 focus:ring-red-500 bg-red-50/30' : 'border-gray-300'
  }`;

function Field({ label, hint, error, children }) {
  return (
    <div>
      <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wider">{label}</label>
      {children}
      {error ? (
        <p className="mt-1.5 text-xs font-bold text-red-600 flex items-center gap-1">
          <AlertTriangle size={12} /> {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-[11px] font-medium text-gray-500 leading-tight">{hint}</p>
      ) : null}
    </div>
  );
}

function NumberField({ label, unit, k, s, set, errors, hint }) {
  return (
    <Field label={unit ? `${label} (${unit})` : label} error={errors[k]} hint={hint}>
      <input
        type="number"
        step="any"
        value={s[k]}
        onChange={(e) => set(k, e.target.value === '' ? '' : Number(e.target.value))}
        className={inputCls(errors[k])}
      />
    </Field>
  );
}

function TextField({ label, k, s, set, errors, hint, placeholder, disabled }) {
  return (
    <Field label={label} error={errors[k]} hint={hint}>
      <input
        type="text"
        value={s[k] ?? ''}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => set(k, e.target.value)}
        className={`${inputCls(errors[k])} ${disabled ? 'opacity-50 bg-gray-100 cursor-not-allowed' : ''}`}
      />
    </Field>
  );
}

function Toggle({ label, k, s, set, disabled }) {
  return (
    <label
      className={`flex items-center gap-3 text-sm font-bold text-gray-700 select-none self-end p-3 rounded-xl border border-gray-200 bg-gray-50/50 transition-colors ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-gray-50'
      }`}
    >
      <input
        type="checkbox"
        checked={!!s[k]}
        disabled={disabled}
        onChange={(e) => set(k, e.target.checked)}
        className="h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 shrink-0"
      />
      <span>{label}</span>
    </label>
  );
}

function Section({ title, icon: Icon, children }) {
  return (
    <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-6 sm:p-8">
      <h2 className="text-sm font-black text-gray-900 uppercase tracking-widest border-b border-gray-100 pb-3 mb-6 flex items-center gap-2">
        {Icon && <Icon size={18} className="text-blue-500" />} {title}
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">{children}</div>
    </div>
  );
}

export default function ReceiptSettings() {
  const { t } = useLanguage();
  const [settings, setSettings] = useState(DEFAULT_RECEIPT_SETTINGS);
  const [saved, setSaved] = useState(DEFAULT_RECEIPT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let cancelled = false;
    api
      .get('/settings/receipt-print')
      .then((res) => {
        if (cancelled) return;
        const data = { ...DEFAULT_RECEIPT_SETTINGS, ...(res.data?.data || {}) };
        setSettings(data);
        setSaved(data);
        setCachedReceiptSettings(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.response?.data?.message || 'Failed to load receipt settings.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const set = (k, v) => {
    setSuccess('');
    setSettings((prev) => ({ ...prev, [k]: v }));
  };

  const applyPreset = (preset) => {
    setSuccess('');
    setSettings((prev) => ({
      ...prev,
      paper_width_mm: preset.paper_width_mm,
      printable_width_mm: preset.printable_width_mm,
      font_size_px: preset.font_size_px,
    }));
  };

  const errors = useMemo(() => validateReceiptSettings(settings), [settings]);
  const hasErrors = Object.keys(errors).length > 0;
  const dirty = JSON.stringify(settings) !== JSON.stringify(saved);
  const eff = useMemo(() => normalizeReceiptSettings(settings), [settings]);

  const handleSave = async () => {
    if (hasErrors) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.put('/settings/receipt-print', settings);
      const data = { ...DEFAULT_RECEIPT_SETTINGS, ...(res.data?.data || {}) };
      setSettings(data);
      setSaved(data);
      setCachedReceiptSettings(data);
      setSuccess(t('receipt_cfg.saved_success'));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save receipt settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (!window.confirm(t('receipt_cfg.reset_confirm'))) return;
    setSuccess('');
    setSettings({ ...DEFAULT_RECEIPT_SETTINGS });
  };

  const handleTestPrint = () => {
    document.body.classList.add('printing-receipt');
    const cleanup = () => {
      document.body.classList.remove('printing-receipt');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
    }, 50);
  };

  if (loading) {
    return (
      <div className="p-12 flex justify-center">
        <RefreshCw className="animate-spin text-blue-600" size={32} />
      </div>
    );
  }

  const s = settings;

  return (
    <div className="space-y-6 pb-12 text-start relative">
      <style>{`
        @media print {
          @page {
            size: ${eff.paper_width_mm}mm auto;
            margin: 0 !important;
          }
          html:has(body.printing-receipt),
          body.printing-receipt {
            width: ${eff.paper_width_mm}mm !important;
          }
          body.printing-receipt #print-section {
            width: ${eff.printable_width_mm}mm !important;
            max-width: ${eff.printable_width_mm}mm !important;
            font-size: ${eff.font_size_px}px !important;
            padding: 1mm 1mm ${eff.bottom_feed_mm}mm 1mm !important;
          }
        }
      `}</style>

      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 pb-4 print:hidden">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2 tracking-tight">
            <Receipt className="text-blue-600" /> Receipt Print Settings
          </h1>
          <p className="text-sm text-gray-500 font-medium mt-1">
            {t('receipt_cfg.page_subtitle')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleReset}
            className="flex items-center gap-2 text-sm font-bold text-gray-700 bg-white border border-gray-300 px-4 py-2.5 rounded-xl hover:bg-gray-50 transition-colors shadow-sm"
          >
            <RotateCcw size={16} /> Reset
          </button>
          <button
            onClick={handleTestPrint}
            className="flex items-center gap-2 text-sm font-bold text-gray-700 bg-white border border-gray-300 px-4 py-2.5 rounded-xl hover:bg-gray-50 transition-colors shadow-sm"
          >
            <Printer size={16} /> Test Print
          </button>
          <button
            onClick={handleSave}
            disabled={saving || hasErrors || !dirty}
            className="flex items-center gap-2 text-sm font-bold text-white bg-blue-600 px-6 py-2.5 rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-all active:scale-95 shadow-sm"
          >
            {saving ? <RefreshCw size={16} className="animate-spin" /> : <Save size={16} />}
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      {/* ALERTS */}
      <div className="space-y-3 print:hidden">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700 flex items-center gap-2">
            <AlertTriangle size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-bold text-green-700 flex items-center gap-2">
            <CheckCircle2 size={18} className="shrink-0" />
            <span>{success}</span>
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
        <div className="xl:col-span-2 space-y-6 print:hidden">
          <Section title={t('print.paper_layout')} icon={LayoutTemplate}>
            <div className="col-span-full flex flex-wrap gap-2">
              {PAPER_PRESETS.map((preset) => {
                const active =
                  Number(s.paper_width_mm) === preset.paper_width_mm &&
                  Number(s.printable_width_mm) === preset.printable_width_mm;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <NumberField label={t('receipt_cfg.paper_width')} unit="mm" k="paper_width_mm" s={s} set={set} errors={errors} hint="Roll width (57mm or 80mm)." />
            <NumberField label={t('receipt_cfg.printable_width')} unit="mm" k="printable_width_mm" s={s} set={set} errors={errors} hint="~48mm for 57mm rolls, ~72mm for 80mm." />
            <NumberField label={t('receipt_cfg.font_size')} unit="px" k="font_size_px" s={s} set={set} errors={errors} hint="10.5px fits 57mm cleanly." />
            <NumberField label={t('receipt_cfg.bottom_feed')} unit="mm" k="bottom_feed_mm" s={s} set={set} errors={errors} hint="Blank space before auto-cut." />
          </Section>

          <Section title={t('receipt_cfg.header_info')} icon={Store}>
            <Toggle label={t('print.show_store_name')} k="show_store_name" s={s} set={set} />
            <div className="sm:col-span-2">
              <TextField label={t('print.store_name')} k="store_name" s={s} set={set} errors={errors} placeholder="Ooredoo Store" disabled={!s.show_store_name} />
            </div>

            <Toggle label={t('receipt_cfg.show_branch')} k="show_branch_name" s={s} set={set} />
            <div className="sm:col-span-2">
              <TextField label={t('receipt_cfg.branch_line')} k="branch_name" s={s} set={set} errors={errors} placeholder="AAO Sobha & Ain Meraine" disabled={!s.show_branch_name} />
            </div>

            <Toggle label={t('receipt_cfg.show_subtitle')} k="show_store_subtitle" s={s} set={set} />
            <div className="sm:col-span-2">
              <TextField label={t('receipt_cfg.store_subtitle')} k="store_subtitle" s={s} set={set} errors={errors} placeholder={t('receipt.store_subtitle')} disabled={!s.show_store_subtitle} />
            </div>

            <Toggle label={t('receipt_cfg.show_phone')} k="show_store_phone" s={s} set={set} />
            <div className="sm:col-span-2">
              <TextField label={t('receipt_cfg.store_phone')} k="store_phone" s={s} set={set} errors={errors} placeholder="e.g. 0550 00 00 00" disabled={!s.show_store_phone} />
            </div>

            <Toggle label={t('receipt_cfg.show_address')} k="show_store_address" s={s} set={set} />
            <div className="sm:col-span-2">
              <TextField label={t('receipt_cfg.store_address')} k="store_address" s={s} set={set} errors={errors} placeholder={t('receipt_cfg.address_example')} disabled={!s.show_store_address} />
            </div>
          </Section>

          <Section title={t('receipt_cfg.tx_details')} icon={Receipt}>
            <Toggle label={t('receipt_cfg.show_date')} k="show_date" s={s} set={set} />
            <Toggle label={t('receipt_cfg.show_ticket_id')} k="show_ticket_id" s={s} set={set} />
            <Toggle label={t('receipt_cfg.show_sale_type')} k="show_type" s={s} set={set} />
            <Toggle label={t('receipt_cfg.show_cust_name')} k="show_customer_name" s={s} set={set} />
            <Toggle label={t('receipt_cfg.show_cust_phone')} k="show_customer_phone" s={s} set={set} />
          </Section>

          <Section title={t('receipt_cfg.items_discounts')} icon={ListChecks}>
            <Toggle label={t('receipt_cfg.show_type_tag')} k="show_item_type_badge" s={s} set={set} />
            <Toggle label={t('receipt_cfg.show_item_disc')} k="show_item_discounts" s={s} set={set} />
            <Toggle label={t('receipt_cfg.show_subtotal')} k="show_subtotal_breakdown" s={s} set={set} />
          </Section>

          <Section title={t('receipt_cfg.loyalty_block')} icon={Award}>
            <Toggle label={t('receipt_cfg.print_loyalty')} k="show_loyalty_section" s={s} set={set} />
            <Toggle label={t('receipt_cfg.show_pts_earned')} k="show_points_earned" s={s} set={set} disabled={!s.show_loyalty_section} />
            <Toggle label={t('receipt_cfg.show_pts_used')} k="show_points_used" s={s} set={set} disabled={!s.show_loyalty_section} />
            <Toggle label={t('receipt_cfg.show_new_bal')} k="show_new_balance" s={s} set={set} disabled={!s.show_loyalty_section} />
          </Section>

          <Section title={t('receipt_cfg.social_qr_section')} icon={QrCode}>
            <Toggle label={t('receipt_cfg.print_qr')} k="show_social_qr" s={s} set={set} />
            <TextField
              label={t('receipt_cfg.qr_heading')}
              k="qr_heading"
              s={s}
              set={set}
              errors={errors}
              placeholder={t('receipt_cfg.qr_heading_default')}
              disabled={!s.show_social_qr}
            />
            <NumberField
              label={t('receipt_cfg.qr_size')}
              unit="mm"
              k="qr_size_mm"
              s={s}
              set={set}
              errors={errors}
              hint="20–24mm fits 2 QRs side-by-side on 57mm rolls."
            />

            <div className="col-span-full border-t border-gray-100 pt-3">
              <p className="text-[10px] font-black uppercase text-gray-500 tracking-wider">
                Account Links (leave URL empty to hide a slot — or use 1 Linktree/Bio URL)
              </p>
            </div>

            <TextField label={t('receipt_cfg.qr1_label')} k="qr_1_label" s={s} set={set} errors={errors} placeholder="Instagram" disabled={!s.show_social_qr} />
            <div className="sm:col-span-2">
              <TextField label={t('receipt_cfg.qr1_url')} k="qr_1_url" s={s} set={set} errors={errors} placeholder="https://instagram.com/yourstore" disabled={!s.show_social_qr} />
            </div>

            <TextField label={t('receipt_cfg.qr2_label')} k="qr_2_label" s={s} set={set} errors={errors} placeholder="Facebook" disabled={!s.show_social_qr} />
            <div className="sm:col-span-2">
              <TextField label={t('receipt_cfg.qr2_url')} k="qr_2_url" s={s} set={set} errors={errors} placeholder="https://facebook.com/yourstore" disabled={!s.show_social_qr} />
            </div>

            <TextField label={t('receipt_cfg.qr3_label')} k="qr_3_label" s={s} set={set} errors={errors} placeholder="TikTok" disabled={!s.show_social_qr} />
            <div className="sm:col-span-2">
              <TextField label={t('receipt_cfg.qr3_url')} k="qr_3_url" s={s} set={set} errors={errors} placeholder="https://tiktok.com/@yourstore" disabled={!s.show_social_qr} />
            </div>
          </Section>

          <Section title={t('receipt_cfg.footer_section')} icon={MessageSquare}>
            <Toggle label={t('receipt_cfg.show_footer')} k="show_footer" s={s} set={set} />
            <TextField label={t('receipt_cfg.footer_line_1')} k="footer_line_1" s={s} set={set} errors={errors} placeholder={t('receipt.thank_you')} disabled={!s.show_footer} />
            <TextField label={t('receipt_cfg.footer_line_2')} k="footer_line_2" s={s} set={set} errors={errors} placeholder={t('receipt.merci')} disabled={!s.show_footer} />
          </Section>
        </div>

        {/* LIVE RECEIPT PREVIEW (STICKY) */}
        <div className="space-y-6 xl:sticky xl:top-6 self-start">
          <div className="bg-white rounded-3xl shadow-xl border border-blue-200 p-6 flex flex-col items-center text-center overflow-hidden relative print:border-0 print:shadow-none print:p-0 print:rounded-none">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-400 to-indigo-500 print:hidden"></div>
            <h2 className="text-sm font-black text-gray-900 uppercase tracking-widest mb-5 w-full text-start print:hidden">
              {t('receipt_cfg.live_preview')}
            </h2>

            <div className="bg-gray-100 rounded-2xl p-5 w-full flex items-start justify-center min-h-[300px] shadow-inner border border-gray-200 overflow-x-auto print:bg-white print:p-0 print:border-0 print:shadow-none">
              <div className="ring-1 ring-gray-300 shadow-md print:ring-0 print:shadow-none text-start">
                <ReceiptContent transaction={SAMPLE_TRANSACTION} settings={eff} t={t} isPreview={true} />
              </div>
            </div>

            <p className="text-xs font-medium text-gray-500 mt-4 leading-relaxed print:hidden">
              Paper roll: <b className="text-gray-900">{eff.paper_width_mm} mm</b> · Printable width:{' '}
              <b className="text-gray-900">{eff.printable_width_mm} mm</b> · Font:{' '}
              <b className="text-gray-900">{eff.font_size_px}px</b>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

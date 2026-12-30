import { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { Printer, X, CheckCircle2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  fetchReceiptSettings,
  getCachedReceiptSettings,
  normalizeReceiptSettings,
} from '../utils/receiptSettings';

const formatDZD = (n) =>
  new Intl.NumberFormat('fr-DZ', {
    style: 'currency',
    currency: 'DZD',
    maximumFractionDigits: 0,
  }).format(n || 0);

const formatDateTime = (s) => {
  if (!s) return '';
  const d = new Date(s);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export function ReceiptContent({ transaction, settings, t, isPreview = false }) {
  const cfg = normalizeReceiptSettings(settings);

  const items = Array.isArray(transaction.items) && transaction.items.length > 0
    ? transaction.items
    : [
        {
          id: transaction.id,
          type: transaction.type,
          description: transaction.description,
          original_price: transaction.original_price ?? transaction.amount,
          discount_amount: transaction.discount_amount ?? 0,
          loyalty_discount: transaction.loyalty_discount ?? 0,
          amount: transaction.amount,
        },
      ];

  const isMulti = items.length > 1;
  const reference = transaction.id ?? items[0]?.id;
  const ticketDisplay = transaction.ticket_id ||
    (reference == null ? '—' : isMulti ? `${reference}-${items.length}` : String(reference));

  const totalAmount =
    transaction.amount !== undefined
      ? Number(transaction.amount)
      : items.reduce((sum, it) => sum + Number(it.amount || 0), 0);

  const manualDiscountTotal =
    transaction.discount_total !== undefined
      ? Number(transaction.discount_total)
      : items.reduce((sum, it) => sum + Number(it.discount_amount || 0), 0);

  const loyaltyDiscountTotal =
    transaction.loyalty_discount_total !== undefined
      ? Number(transaction.loyalty_discount_total)
      : items.reduce((sum, it) => sum + Number(it.loyalty_discount || 0), 0);

  const subtotalAmount =
    transaction.subtotal !== undefined
      ? Number(transaction.subtotal)
      : totalAmount + manualDiscountTotal + loyaltyDiscountTotal;

  const hasDiscounts = manualDiscountTotal > 0 || loyaltyDiscountTotal > 0;

  const showHeader =
    (cfg.show_store_name && cfg.store_name) ||
    (cfg.show_branch_name && cfg.branch_name) ||
    (cfg.show_store_subtitle && cfg.store_subtitle) ||
    (cfg.show_store_phone && cfg.store_phone) ||
    (cfg.show_store_address && cfg.store_address);

  const showMeta =
    cfg.show_date ||
    cfg.show_ticket_id ||
    cfg.show_type ||
    (cfg.show_customer_name && transaction.customer_name) ||
    (cfg.show_customer_phone && transaction.customer_phone);

  const showLoyalty =
    cfg.show_loyalty_section &&
    transaction.customer_name &&
    (cfg.show_points_earned || cfg.show_points_used || cfg.show_new_balance);

  const showFooter =
    cfg.show_footer && (cfg.footer_line_1 || cfg.footer_line_2);

  const rawQrItems = [
    { label: cfg.qr_1_label, url: (cfg.qr_1_url || '').trim() },
    { label: cfg.qr_2_label, url: (cfg.qr_2_url || '').trim() },
    { label: cfg.qr_3_label, url: (cfg.qr_3_url || '').trim() },
  ].filter((q) => q.url.length > 0);

  const qrItems =
    cfg.show_social_qr && rawQrItems.length === 0 && isPreview
      ? [{ label: cfg.qr_1_label || 'Instagram', url: 'https://instagram.com/ooredoo', isSample: true }]
      : rawQrItems;

  const showSocialQr = cfg.show_social_qr && qrItems.length > 0;
  // Cap individual QR size so 2 side-by-side QRs never overflow the printable width (e.g. 48mm)
  const maxPerQrMm = qrItems.length >= 2 ? Math.max(14, Math.floor((cfg.printable_width_mm - 5) / 2)) : cfg.printable_width_mm - 4;
  const effectiveQrMm = Math.min(cfg.qr_size_mm, maxPerQrMm);
  const qrSizePx = Math.round(effectiveQrMm * 3.7795);

  return (
    <div
      id="print-section"
      className="bg-white px-3 py-3 shadow-sm font-mono text-gray-900 mx-auto print:shadow-none print:mx-0"
      style={{
        width: `${cfg.paper_width_mm}mm`,
        maxWidth: '100%',
        fontSize: `${cfg.font_size_px}px`,
        lineHeight: 1.3,
      }}
    >
      {showHeader && (
        <div className="text-center mb-2">
          {cfg.show_store_name && cfg.store_name && (
            <h2 className="font-black uppercase tracking-wider" style={{ fontSize: `${Math.round((cfg.font_size_px + 3) * 10) / 10}px` }}>
              {cfg.store_name}
            </h2>
          )}
          {cfg.show_branch_name && cfg.branch_name && (
            <div className="font-semibold mt-0.5" style={{ fontSize: '0.92em' }}>
              {cfg.branch_name}
            </div>
          )}
          {cfg.show_store_subtitle && cfg.store_subtitle && (
            <div style={{ fontSize: '0.9em' }}>
              {cfg.store_subtitle}
            </div>
          )}
          {cfg.show_store_address && cfg.store_address && (
            <div style={{ fontSize: '0.88em' }} className="mt-0.5">
              {cfg.store_address}
            </div>
          )}
          {cfg.show_store_phone && cfg.store_phone && (
            <div style={{ fontSize: '0.88em' }} dir="ltr">
              {cfg.store_phone}
            </div>
          )}
        </div>
      )}

      {showHeader && showMeta && (
        <div className="border-t border-dashed border-gray-400 my-2"></div>
      )}

      {showMeta && (
        <div className="mb-2 space-y-0.5" style={{ fontSize: '0.92em' }}>
          {cfg.show_date && (
            <div className="flex justify-between gap-1">
              <span>{t('receipt.date', 'Date:')}</span>
              <span className="whitespace-nowrap">
                {formatDateTime(transaction.created_at || new Date().toISOString())}
              </span>
            </div>
          )}
          {cfg.show_ticket_id && (
            <div className="flex justify-between gap-1">
              <span>{t('receipt.ticket_id', 'Ticket ID:')}</span>
              <span className="font-bold whitespace-nowrap">#{ticketDisplay}</span>
            </div>
          )}
          {cfg.show_type && (
            <div className="flex justify-between gap-1">
              <span>{t('receipt.type', 'Type:')}</span>
              <span className="uppercase font-bold text-end">
                {isMulti
                  ? `${t('receipt.multi_purchase', 'Multi-Purchase')} (${items.length})`
                  : t(`ledger.${transaction.type}`) || transaction.type}
              </span>
            </div>
          )}
          {cfg.show_customer_name && transaction.customer_name && (
            <div className="flex justify-between gap-1">
              <span>{t('receipt.customer', 'Customer:')}</span>
              <span className="font-bold uppercase truncate max-w-[110px] text-end">
                {transaction.customer_name}
              </span>
            </div>
          )}
          {cfg.show_customer_phone && transaction.customer_phone && (
            <div className="flex justify-between gap-1">
              <span>{t('modal.phone', 'Phone')}:</span>
              <span className="font-mono whitespace-nowrap" dir="ltr">
                {transaction.customer_phone}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="border-t border-dashed border-gray-400 my-2"></div>

      <div className="mb-2 space-y-1.5" style={{ fontSize: '0.95em' }}>
        <div className="flex justify-between font-bold uppercase border-b border-gray-300 pb-0.5">
          <span>{t('receipt.description', 'Description')}</span>
          <span>{t('receipt.amount', 'Amount')}</span>
        </div>

        {items.map((item, idx) => {
          const typeLabel =
            item.type === 'sim'
              ? 'SIM'
              : item.type === 'storm'
              ? 'STM'
              : item.type === 'accessory'
              ? 'PRD'
              : String(item.type || '').toUpperCase();
          return (
            <div key={`${item.type || 'item'}-${item.id || idx}`} className="space-y-0.5">
              <div className="flex justify-between items-start gap-1.5">
                <span className="uppercase break-words min-w-0 leading-tight">
                  {isMulti && (
                    <span className="font-bold mr-1">
                      {idx + 1}.{cfg.show_item_type_badge ? `[${typeLabel}]` : ''}
                    </span>
                  )}
                  {!isMulti && cfg.show_item_type_badge && typeLabel && (
                    <span className="font-bold mr-1">[{typeLabel}]</span>
                  )}
                  {item.description}
                </span>
                <span className="font-bold whitespace-nowrap shrink-0">
                  {formatDZD(item.amount)}
                </span>
              </div>
              {cfg.show_item_discounts && Number(item.discount_amount) > 0 && (
                <div className="flex justify-between text-gray-600 pl-2" style={{ fontSize: '0.9em' }}>
                  <span>{t('receipt.manual_discount', 'Store Discount')}</span>
                  <span className="whitespace-nowrap">-{formatDZD(item.discount_amount)}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {cfg.show_subtotal_breakdown && hasDiscounts && (
        <>
          <div className="border-t border-dashed border-gray-400 my-1.5"></div>
          <div className="space-y-0.5" style={{ fontSize: '0.92em' }}>
            <div className="flex justify-between text-gray-700">
              <span>{t('receipt.subtotal', 'Subtotal')}:</span>
              <span className="whitespace-nowrap">{formatDZD(subtotalAmount)}</span>
            </div>
            {manualDiscountTotal > 0 && (
              <div className="flex justify-between text-gray-700">
                <span>{t('receipt.discount', 'Discount')}:</span>
                <span className="whitespace-nowrap">-{formatDZD(manualDiscountTotal)}</span>
              </div>
            )}
            {loyaltyDiscountTotal > 0 && (
              <div className="flex justify-between text-gray-700">
                <span>{t('modal.loyalty_discount', 'Loyalty Discount')}:</span>
                <span className="whitespace-nowrap">-{formatDZD(loyaltyDiscountTotal)}</span>
              </div>
            )}
          </div>
        </>
      )}

      <div className="border-t-2 border-gray-900 my-2"></div>

      <div className="flex justify-between items-center font-black uppercase gap-1" style={{ fontSize: '1.25em' }}>
        <span>{t('receipt.total_pay', 'Total Pay')}</span>
        <span className="whitespace-nowrap">{formatDZD(totalAmount)}</span>
      </div>

      {showLoyalty && (
        <>
          <div className="border-t border-dashed border-gray-400 my-2"></div>
          <div className="text-center mb-1">
            <h3 className="font-bold uppercase tracking-wider bg-gray-100 print:bg-transparent py-0.5 rounded" style={{ fontSize: '0.9em' }}>
              {t('receipt.loyalty_rewards', 'Loyalty Rewards')}
            </h3>
          </div>
          <div className="space-y-0.5" style={{ fontSize: '0.92em' }}>
            {cfg.show_customer_name && (
              <div className="flex justify-between gap-1">
                <span>{t('receipt.customer', 'Customer:')}</span>
                <span className="font-bold uppercase truncate max-w-[100px] text-end">
                  {transaction.customer_name}
                </span>
              </div>
            )}
            {cfg.show_points_earned && Number(transaction.points_earned) > 0 && (
              <div className="flex justify-between gap-1">
                <span>{t('receipt.points_earned', 'Points Earned:')}</span>
                <span className="font-bold whitespace-nowrap">
                  +{Math.floor(transaction.points_earned)} {t('ledger.pts', 'pts')}
                </span>
              </div>
            )}
            {cfg.show_points_used && Number(transaction.points_redeemed) > 0 && (
              <div className="flex justify-between gap-1">
                <span>{t('receipt.points_used', 'Points Used:')}</span>
                <span className="font-bold whitespace-nowrap">
                  -{Math.floor(transaction.points_redeemed)} {t('ledger.pts', 'pts')}
                </span>
              </div>
            )}
            {cfg.show_new_balance && (
              <div className="flex justify-between mt-1 pt-1 border-t border-dotted border-gray-400">
                <span className="font-bold">{t('receipt.new_balance', 'New Balance:')}</span>
                <span className="font-black whitespace-nowrap" style={{ fontSize: '1.1em' }}>
                  {Math.floor(transaction.new_points_balance || 0)} {t('ledger.pts', 'pts')}
                </span>
              </div>
            )}
          </div>
        </>
      )}

      {showSocialQr && (
        <>
          <div className="border-t border-dashed border-gray-400 my-2"></div>
          <div className="text-center space-y-1.5">
            {cfg.qr_heading && (
              <p className="font-bold uppercase tracking-wide" style={{ fontSize: '0.88em' }}>
                {cfg.qr_heading}
              </p>
            )}
            <div className="flex flex-wrap items-start justify-center gap-2">
              {qrItems.map((qr, i) => (
                <div key={`${qr.label || 'qr'}-${i}`} className="flex flex-col items-center">
                  <div className="bg-white p-0.5">
                    <QRCodeSVG
                      value={qr.url}
                      size={qrSizePx}
                      bgColor="#ffffff"
                      fgColor="#000000"
                      level="M"
                      includeMargin={false}
                      style={{ width: `${effectiveQrMm}mm`, height: `${effectiveQrMm}mm`, display: 'block' }}
                    />
                  </div>
                  {qr.label && (
                    <span className="font-bold mt-0.5 leading-tight" style={{ fontSize: '0.82em' }}>
                      {qr.label}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {showFooter && (
        <>
          <div className="border-t border-dashed border-gray-400 my-2"></div>
          <div className="text-center space-y-0.5 pb-1" style={{ fontSize: '0.92em' }}>
            {cfg.footer_line_1 && <p className="font-bold">{cfg.footer_line_1}</p>}
            {cfg.footer_line_2 && <p>{cfg.footer_line_2}</p>}
          </div>
        </>
      )}
    </div>
  );
}

export default function ReceiptModal({ transaction, onClose }) {
  const { t } = useLanguage();
  useEffect(() => {
    const close = event => { if (event.key === 'Escape') { event.preventDefault(); onClose(); } };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [onClose]);
  const [receiptCfg, setReceiptCfg] = useState(() => getCachedReceiptSettings());

  useEffect(() => {
    if (!transaction) return undefined;
    document.body.classList.add('printing-receipt');
    let cancelled = false;
    fetchReceiptSettings().then((cfg) => {
      if (!cancelled) setReceiptCfg(cfg);
    });
    return () => {
      cancelled = true;
      document.body.classList.remove('printing-receipt');
    };
  }, [transaction]);

  if (!transaction) return null;

  const cfg = normalizeReceiptSettings(receiptCfg);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 print:p-0 print:bg-white print:backdrop-blur-none text-start">
      <style>{`
        @media print {
          @page {
            size: ${cfg.paper_width_mm}mm auto;
            margin: 0 !important;
          }
          html:has(body.printing-receipt),
          body.printing-receipt {
            width: ${cfg.paper_width_mm}mm !important;
          }
          body.printing-receipt #print-section {
            width: ${cfg.printable_width_mm}mm !important;
            max-width: ${cfg.printable_width_mm}mm !important;
            font-size: ${cfg.font_size_px}px !important;
            padding: 1mm 1mm ${cfg.bottom_feed_mm}mm 1mm !important;
          }
        }
      `}</style>

      <div className="bg-gray-100 rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in-95 duration-200 print:shadow-none print:rounded-none print:w-full print:max-w-none print:bg-white">
        <div className="flex items-center justify-between p-4 bg-white border-b border-gray-200 print:hidden">
          <div className="flex items-center gap-2 text-green-600 font-bold text-sm">
            <CheckCircle2 size={18} /> {t('receipt.success')}
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
            aria-label={t('receipt.close')}
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-4 flex justify-center bg-gray-100 max-h-[78vh] overflow-y-auto print:max-h-none print:overflow-visible print:bg-white print:p-0">
          <ReceiptContent transaction={transaction} settings={cfg} t={t} />
        </div>

        <div className="p-3 bg-white border-t border-gray-200 flex gap-2.5 print:hidden">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 text-sm font-bold text-gray-700 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors"
          >
            {t('receipt.close')}
          </button>
          <button
            onClick={() => window.print()}
            className="flex-[2] flex items-center justify-center gap-2 py-2.5 text-sm font-bold text-white bg-gray-900 rounded-xl hover:bg-black transition-colors shadow-md"
          >
            <Printer size={18} /> {t('receipt.print')}
          </button>
        </div>
      </div>
    </div>
  );
}

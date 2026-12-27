import api from '../api/axios';

export const DEFAULT_RECEIPT_SETTINGS = {
  paper_width_mm: 57,
  printable_width_mm: 48,
  font_size_px: 10.5,
  bottom_feed_mm: 6,

  show_store_name: true,
  store_name: 'Ooredoo Store',
  show_branch_name: true,
  branch_name: 'AAO Sobha & Ain Meraine',
  show_store_subtitle: true,
  store_subtitle: 'Official Retail Partner',
  show_store_phone: false,
  store_phone: '',
  show_store_address: false,
  store_address: '',

  show_date: true,
  show_ticket_id: true,
  show_type: true,
  show_customer_name: true,
  show_customer_phone: true,

  show_item_type_badge: true,
  show_item_discounts: true,
  show_subtotal_breakdown: true,

  show_loyalty_section: true,
  show_points_earned: true,
  show_points_used: true,
  show_new_balance: true,

  show_social_qr: false,
  qr_heading: 'Follow us on social media',
  qr_size_mm: 22,
  qr_1_label: 'Instagram',
  qr_1_url: '',
  qr_2_label: 'Facebook',
  qr_2_url: '',
  qr_3_label: 'TikTok',
  qr_3_url: '',

  show_footer: true,
  footer_line_1: 'THANK YOU FOR YOUR VISIT!',
  footer_line_2: 'Thank you for your loyalty.',
};

export const PAPER_PRESETS = [
  { label: '57mm Roll (48mm printable)', paper_width_mm: 57, printable_width_mm: 48, font_size_px: 10.5 },
  { label: '80mm Roll (72mm printable)', paper_width_mm: 80, printable_width_mm: 72, font_size_px: 12 },
];

export function normalizeReceiptSettings(raw = {}) {
  const s = { ...DEFAULT_RECEIPT_SETTINGS, ...(raw || {}) };
  const clamp = (v, min, max, fb) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb;
  };
  const paperW = clamp(s.paper_width_mm, 44, 100, 57);
  return {
    ...s,
    paper_width_mm: paperW,
    printable_width_mm: Math.min(paperW, clamp(s.printable_width_mm, 36, 96, 48)),
    font_size_px: clamp(s.font_size_px, 8, 16, 10.5),
    bottom_feed_mm: clamp(s.bottom_feed_mm, 0, 30, 6),
    qr_size_mm: clamp(s.qr_size_mm, 14, 42, 22),
  };
}

export function validateReceiptSettings(s) {
  const errors = {};
  const checkNum = (k, min, max) => {
    const n = Number(s[k]);
    if (s[k] === '' || !Number.isFinite(n) || n < min || n > max) {
      errors[k] = `Must be between ${min} and ${max}`;
    }
  };
  checkNum('paper_width_mm', 44, 100);
  checkNum('printable_width_mm', 36, 96);
  checkNum('font_size_px', 8, 16);
  checkNum('bottom_feed_mm', 0, 30);
  checkNum('qr_size_mm', 14, 42);

  if (!errors.paper_width_mm && !errors.printable_width_mm && Number(s.printable_width_mm) > Number(s.paper_width_mm)) {
    errors.printable_width_mm = 'Cannot exceed paper width';
  }
  return errors;
}

let cachedSettings = null;
let inflight = null;

export function getCachedReceiptSettings() {
  return cachedSettings || DEFAULT_RECEIPT_SETTINGS;
}

export function setCachedReceiptSettings(data) {
  cachedSettings = normalizeReceiptSettings(data);
  return cachedSettings;
}

export async function fetchReceiptSettings({ force = false } = {}) {
  if (cachedSettings && !force) return cachedSettings;
  if (inflight && !force) return inflight;
  inflight = api
    .get('/settings/receipt-print')
    .then((res) => setCachedReceiptSettings(res.data?.data || {}))
    .catch(() => cachedSettings || DEFAULT_RECEIPT_SETTINGS)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
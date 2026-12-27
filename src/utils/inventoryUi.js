// Small helpers shared by the inventory screens.
export const newKey = () =>
  (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(36).slice(2)}`);

export const money = (n) =>
  new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 2 }).format(Number(n) || 0);

export const apiError = (err, fallback) => err?.response?.data?.message || fallback;

/** Parses the receiving textarea: one device per line, "imei1" | "imei1, imei2" | "imei1, imei2, serial" | "SERIAL". */
export const parseDeviceLines = (text) =>
  String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line) => {
    const parts = line.split(/[,;\s]+/).filter(Boolean);
    const digits = parts.filter((p) => /^\d{15}$/.test(p.replace(/-/g, '')));
    const other = parts.filter((p) => !/^\d{15}$/.test(p.replace(/-/g, '')));
    return { imei_1: digits[0] || undefined, imei_2: digits[1] || undefined, serial_number: other[0] || undefined };
  });

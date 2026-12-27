// Remembers the phone numbers of recent storm / bundle sales on this device,
// so the cashier can pick them instead of retyping.
const KEY = 'pos_recent_numbers';
const MAX = 8;

export const getRecentNumbers = () => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

export const addRecentNumber = (raw) => {
  const n = String(raw || '').replace(/\D/g, '');
  if (n.length < 9) return;
  try {
    const next = [n, ...getRecentNumbers().filter((x) => x !== n)].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch { /* storage unavailable: suggestions are optional */ }
};

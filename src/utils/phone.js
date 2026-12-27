// "0555 12 34 56", "+213555123456" ... -> treated as a phone number. Anything else is treated as a name.
export const isPhoneLike = (s) => /^\+?[\d\s\-()]+$/.test((s || '').trim());
export const cleanPhone = (s) => (s || '').replace(/[\s\-()]/g, '');

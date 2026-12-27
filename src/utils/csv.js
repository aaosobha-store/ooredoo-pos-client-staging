// Keep user text literal when a semicolon-delimited report is opened in Excel.
// Protect identifiers and phone numbers.
export function safeCsvCell(value) {
  let s = String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
  if (typeof value === 'string' && /^[\p{C}\s]*[=+\-@＝＋－＠0-9]/u.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

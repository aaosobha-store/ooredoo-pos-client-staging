export function importResult(response) {
  const { message, accepted, skipped, rejected } = response ?? {};
  if (accepted == null) return message || 'Import failed.';
  return `${message} Accepted ${accepted}, skipped ${skipped}, rejected ${rejected}.`;
}

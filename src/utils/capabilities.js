// Mirrors the API's staged store-route allowlist. Keep default-deny until
// each financial controller has a reviewed store/shift boundary.
export const canUseGlobalFinance = user => Boolean(user?.isSuperuser && !user?.storeId);

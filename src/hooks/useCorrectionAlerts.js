import { visiblePoll } from './visiblePoll';
import { useAuth } from './useAuth';
import { canUseGlobalFinance } from '../utils/capabilities';
import { useState, useEffect, useCallback } from 'react';
import api from '../api/axios';

export const CORRECTIONS_CHANGED = 'corrections:changed';

/** Call after anything that changes the counters (a correction was sent, a validation changed, a product request was sent/resolved, SIM stock updated...). */
export const notifyCorrectionsChanged = () => window.dispatchEvent(new Event(CORRECTIONS_CHANGED));

/**
 * Polls /customer-validation/alerts (every 30 seconds in visible tabs, and instantly after notifyCorrectionsChanged()).
 *   cashier: needsCorrection · awaitingAdmin · invalidCustomers · myProductRequests
 *   admin:   pendingCorrections · unreviewed · unreviewedCashierCustomers · pendingNewCustomers · pendingCorrectionsList · pendingProductRequests · lowSimStockAlerts
 */
export function useCorrectionAlerts(enabled = true) {
  const { user } = useAuth();
  const allowed = enabled && canUseGlobalFinance(user);
  const [alerts, setAlerts] = useState({});

  const refresh = useCallback(async () => {
    if (!allowed || document.visibilityState === 'hidden') return;
    try {
      const r = await api.get('/customer-validation/alerts');
      setAlerts(r.data.data || {});
    } catch { /* a missed poll is harmless */ }
  }, [allowed]);

  useEffect(() => {
    if (!allowed) return undefined;
    const cancel = visiblePoll(refresh);
    window.addEventListener(CORRECTIONS_CHANGED, refresh);
    return () => {
      cancel();
      window.removeEventListener(CORRECTIONS_CHANGED, refresh);
    };
  }, [allowed, refresh]);

  return {
    pendingDiscounts: allowed ? (alerts.pending_discounts || []) : [],
    needsCorrection: alerts.needs_correction || 0,
    awaitingAdmin: alerts.awaiting_admin || 0,
    invalidCustomers: alerts.invalid_customers || [],
    myProductRequests: alerts.my_product_requests || [],
    pendingCorrections: alerts.pending_corrections || 0,
    pendingCorrectionsList: alerts.pending_corrections_list || [],
    pendingProductRequests: alerts.pending_product_requests || [],
    lowSimStockAlerts: alerts.low_sim_stock_alerts || [],
    simStockSummary: alerts.sim_stock_summary || null,
    unreviewed: alerts.unreviewed || 0,
    unreviewedCashierCustomers: alerts.unreviewed_cashier_customers || 0,
    pendingNewCustomers: alerts.pending_new_customers || [],
    newClientCommissionRate: alerts.new_client_commission_rate ?? 25,
    refresh,
  };
}

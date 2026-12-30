import PendingRecharges from '../../components/PendingRecharges';
import { canUseGlobalFinance } from '../../utils/capabilities';
import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useEffectEvent, useState, useEffect, useRef } from 'react';
import api from '../../api/axios';
import { submitOnce, pendingKey, usePendingKey, acknowledgeReview } from '../../api/operations';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../context/LanguageContext';
import {
  PlayCircle, StopCircle, Smartphone, Zap, CreditCard,
  AlertTriangle, Receipt, RefreshCw, X, CheckCircle2, Wallet, Bell,
  ShoppingCart, Trash2, User, UserPlus, Award, Plus, Package, Send, Search, Undo2,
} from 'lucide-react';
import { notifyCorrectionsChanged } from '../../hooks/useCorrectionAlerts';
import TransactionLedger from './TransactionLedger';
import SimSaleModal from '../../components/SimSaleModal';
import StormSaleModal from '../../components/StormSaleModal';
import AccessorySaleModal from '../../components/AccessorySaleModal';
import DebtModal from '../../components/DebtModal';
import RegisterExpenseModal from '../../components/RegisterExpenseModal';
import ProductReturnModal from '../../components/ProductReturnModal';
import UssdTerminalModal from '../../components/UssdTerminalModal';
import ReceiptModal from '../../components/ReceiptModal';
import CardPaymentModal from '../../components/CardPaymentModal';
import CustomerSearchInput from '../../components/CustomerSearchInput';
import { CustomerEditButton } from '../../components/CustomerEditModal';
import { LivePosVisitBanner } from '../../components/CustomerVisitTrackerModal';

const emptyNewCustomer = {
  first_name: '',
  last_name: '',
  address: '',
  profession: '',
  referred_by_phone: '',
};

export default function POSDashboard() {
  const { user } = useAuth();
  const globalFinance = canUseGlobalFinance(user);
  const { t } = useLanguage();
  const [refreshLedger, setRefreshLedger] = useState(0);

  const checkoutBusy = useRef(false);
  const [session, setSession] = useState(null);
  const pendingCheckout = usePendingKey('batch', session?.id);
  const [totals, setTotals] = useState(null);
  const [cardTotal, setCardTotal] = useState(0);
  const [catalog, setCatalog] = useState({ offers: [], categories: [], products: [] });

  const [isLoading, setIsLoading] = useState(true);
  const [actionStatus, setActionStatus] = useState('');
  const [shiftPeers, setShiftPeers] = useState([]);
  const [shiftMode, setShiftMode] = useState('regular');
  const [coveredCashierId, setCoveredCashierId] = useState('');

  const [showStormOptions, setShowStormOptions] = useState(false);
  const [ussdServiceCode, setUssdServiceCode] = useState('');
  const [activeModal, setActiveModal] = useState(null);
  const [finishedSale, setFinishedSale] = useState(null);

  const [isClosingShift, setIsClosingShift] = useState(false);
  const [manualCashCount, setManualCashCount] = useState('');

  // POP Reminders State
  const [popData, setPopData] = useState({ is_reminder_day: false, cycle_due: null, customers: [] });
  const [selectedCycleTab, setSelectedCycleTab] = useState(null);
  const [showPopModal, setShowPopModal] = useState(false);
  const [showProductRequestModal, setShowProductRequestModal] = useState(false);

  // ─── Multi-Purchase Client Cart & Shared Customer State ────────────────────
  // Entering the customer once (either on the dashboard OR inside any item modal)
  // shares the customer across all items and prints ONE combined receipt.
  const [cartItems, setCartItems] = useState([]);
  const [phoneNumber, updatePhoneNumber] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [isSearchingCustomer, setIsSearchingCustomer] = useState(false);
  const [newCustomerData, setNewCustomerData] = useState(emptyNewCustomer);
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  const [loyaltySettings, setLoyaltySettings] = useState(null);
  const [cartError, setCartError] = useState('');
  const [isCheckingOutCart, setIsCheckingOutCart] = useState(false);

  useEffect(() => {
    const shortcut = event => {
      if (!session || activeModal || finishedSale || isCheckingOutCart || pendingCheckout || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'F2' || event.key === 'F3') {
        event.preventDefault();
        setActiveModal(event.key === 'F2' ? 'accessory' : 'sim');
      }
    };
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, [session, activeModal, finishedSale, isCheckingOutCart, pendingCheckout]);


  const setPhoneNumber = (value) => {
    updatePhoneNumber(value);
    if (value !== phoneNumber) {
      setSelectedCustomer(null);
      setPointsToRedeem(0);
      setIsSearchingCustomer(value.length >= 9);
    }
  };

  useEffect(() => {
    if (phoneNumber.length < 9) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get(`/customers/lookup?phone=${phoneNumber}`);
        if (!cancelled) {
          setSelectedCustomer(data.data || null);
          setPointsToRedeem(0);
        }
      } catch {
        if (!cancelled) setSelectedCustomer(null);
      } finally {
        if (!cancelled) setIsSearchingCustomer(false);
      }
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phoneNumber]);

  // Fetch POP Reminders
  useEffect(() => {
    const fetchPopReminders = async () => {
      try {
        const params = selectedCycleTab ? { cycle: selectedCycleTab } : {};
        const r = await api.get('/customers/pop-reminders', { params });
        setPopData(r.data.data);
      } catch {
        /* ignore */
      }
    };
    fetchPopReminders();
  }, [selectedCycleTab]);

  const fetchCatalog = async () => {
    try {
      const [offersRes, catsRes, prodRes] = await Promise.all([
        api.get('/offers'),
        api.get('/offers/categories'),
        api.get('/products'),
      ]);
      setCatalog({
        offers: offersRes.data.data.filter((o) => o.is_active),
        categories: catsRes.data.data,
        products: prodRes.data.data.filter((p) => p.is_active !== false),
      });
    } catch (err) {
      console.error('Failed to load catalog into memory', err);
    }
  };

  const fetchSessionDetails = async (sessionId) => {
    // Keep the card fallback independent of a failed totals request.
    await Promise.all([
      api.get(`/sessions/${sessionId}/totals`)
        .then(res => setTotals(res.data.data))
        .catch(err => console.error('Failed to fetch details', err)),
      (globalFinance ? api.get('/card-payments/me') : Promise.resolve({ data: { data: { total: 0 } } }))
        .then(res => setCardTotal(res.data.data?.total || 0))
        .catch(() => setCardTotal(0)),
    ]);
  };

  const fetchCurrentSession = async () => {
    try {
      const [response, peersRes] = await Promise.all([
        api.get('/sessions?status=open'),
        api.get('/sessions?peers=1').catch(() => ({ data: { data: [] } })),
      ]);
      setShiftPeers(Array.isArray(peersRes?.data?.data) ? peersRes.data.data : []);
      const activeSession = response.data.data[0];
      setSession(activeSession || null);
      if (activeSession) await fetchSessionDetails(activeSession.id);
    } catch (err) {
      console.error('Failed to fetch session', err);
    }
  };

  const openTerminal = useEffectEvent(async () => {
    // Both reads are independent. Keep checkout hidden until both settle.
    await Promise.all([fetchCatalog(), fetchCurrentSession()]);
    setIsLoading(false);
  });
  useEffect(() => scheduleLoad(() => {
    openTerminal();
    api.get('/settings/loyalty')
      .then((res) => setLoyaltySettings(res.data.data))
      .catch(console.error);
  }), []);

  const handleOpenSession = async () => {
    if (shiftMode !== 'regular' && !coveredCashierId) {
      alert(t('pos.select_coworker_alert', 'Please select the coworker whose shift you are covering or swapping.'));
      return;
    }
    try {
      setActionStatus('pos.opening_session');
      const response = await api.post('/sessions', {
        cashier_id: user.id,
        shift_mode: shiftMode,
        covered_cashier_id: shiftMode !== 'regular' && coveredCashierId ? Number(coveredCashierId) : null,
      });
      setSession(response.data.data);
      await fetchSessionDetails(response.data.data.id);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to open session');
    } finally {
      setActionStatus('');
    }
  };

  const handleConfirmCloseShift = async () => {
    if (manualCashCount === '') {
      alert(t('pos.enter_physical_cash_alert'));
      return;
    }

    try {
      setActionStatus('pos.closing_session');
      await api.post(`/sessions/${session.id}/close`, {
        closing_cash: parseFloat(manualCashCount),
      });
      setSession(null);
      setTotals(null);
      setCardTotal(0);
      setFinishedSale(null);
      setActiveModal(null);
      localStorage.removeItem('pos_recent_numbers');
      setIsClosingShift(false);
      setManualCashCount('');
      setCartItems([]);
      resetCustomerSelection();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to close session');
    } finally {
      setActionStatus('');
    }
  };

  const resetCustomerSelection = () => {
    setPhoneNumber('');
    setSelectedCustomer(null);
    setNewCustomerData(emptyNewCustomer);
    setPointsToRedeem(0);
    setCartError('');
  };

  const openModal = (type, meta = null) => {
    if (!globalFinance && ['debt', 'card', 'expense'].includes(type)) return;
    setActiveModal(type);
    if (meta?.serviceCode) setUssdServiceCode(meta.serviceCode);
    setShowStormOptions(false);
  };

  const closeModal = () => setActiveModal(null);

  const handleModalComplete = async (transactionData) => {
    setActiveModal(null);
    if (session) await fetchSessionDetails(session.id);
    setRefreshLedger((p) => p + 1);

    if (transactionData && (transactionData.id || transactionData.items)) {
      setFinishedSale(transactionData);
    }
  };

  const handleAddToCart = (item, customerOverride = null) => {
    setCartError('');
    if (customerOverride) {
      if (customerOverride.selectedCustomer) {
        setPhoneNumber(customerOverride.selectedCustomer.phone_number || customerOverride.phoneNumber || '');
        setSelectedCustomer(customerOverride.selectedCustomer);
      } else if (customerOverride.phoneNumber) {
        setPhoneNumber(customerOverride.phoneNumber);
        const ovNew = customerOverride.newCustomerData;
        if (ovNew && (ovNew.first_name?.trim() || ovNew.last_name?.trim())) {
          setNewCustomerData({
            first_name: ovNew.first_name?.trim() || '',
            last_name: ovNew.last_name?.trim() || '',
            address: ovNew.address?.trim() || '',
            profession: ovNew.profession?.trim() || '',
            referred_by_phone: ovNew.referred_by_phone?.trim() || '',
          });
        }
      }
    }
    setCartItems(prev => item.pending_recharge_id && prev.some(existing => existing.pending_recharge_id === item.pending_recharge_id)
      ? prev : [...prev, { ...item, cartItemId: item.cartItemId || crypto.randomUUID() }]);
  };

  const handleRemoveCartItem = (cartItemId) => {
    setCartError('');
    setCartItems((prev) => prev.filter((it) => it.cartItemId !== cartItemId));
  };

  const handleClearCart = () => {
    setCartItems([]);
    resetCustomerSelection();
  };

  /**
   * Resolves or auto-creates the customer ONCE for the entire order.
   * Customer registration is OPTIONAL: if First Name and Last Name are left blank,
   * the sale proceeds as an Unregistered Walk-in (customerId: null) unless POP or
   * Client Type tracking was explicitly checked on that phone number.
   */
  const resolveOrderCustomer = async (customerOverride = null, itemsToProcess = []) => {
    const effCustomer = customerOverride?.selectedCustomer || selectedCustomer;
    if (effCustomer?.id) {
      return {
        customerId: effCustomer.id,
        customerName: `${effCustomer.first_name} ${effCustomer.last_name}`,
        customerPhone: effCustomer.phone_number,
      };
    }

    const effPhone = (customerOverride?.phoneNumber ?? phoneNumber ?? '').trim();
    const effNew =
      customerOverride?.newCustomerData &&
      (customerOverride.newCustomerData.first_name?.trim() || customerOverride.newCustomerData.last_name?.trim())
        ? customerOverride.newCustomerData
        : newCustomerData;

    const hasFirst = (effNew?.first_name || '').trim().length > 0;
    const hasLast = (effNew?.last_name || '').trim().length > 0;
    const needsCustomerRecordForFlags = itemsToProcess.some(
      (it) => it.is_pop_number || it.client_type === 'regular' || it.client_type === 'corporate'
    );

    if (effPhone.length >= 9 && (hasFirst || hasLast || needsCustomerRecordForFlags)) {
      const res = await api.post('/customers', {
        phone_number: effPhone,
        first_name: (effNew?.first_name || '').trim() || 'Client',
        last_name: (effNew?.last_name || '').trim() || effPhone,
        address: (effNew?.address || '').trim() || 'Store Walk-in',
        profession: (effNew?.profession || '').trim() || 'Client',
        referred_by_phone: (effNew?.referred_by_phone || '').trim() || null,
      });
      const created = res.data.data;
      return {
        customerId: created.id,
        customerName: `${created.first_name} ${created.last_name}`,
        customerPhone: created.phone_number,
      };
    }

    return { customerId: null, customerName: null, customerPhone: null };
  };

  /**
   * Checks out all items in the cart (plus an optional item being confirmed right inside a modal)
   * and opens ONE unified ReceiptModal for the client.
   */
  const handleCheckoutCart = async (extraItem = null, customerOverride = null, recoveryKey = null) => {
    const itemsToProcess = extraItem ? [...cartItems, extraItem] : [...cartItems];
    const checking = pendingKey('batch', session.id);
    if (recoveryKey && recoveryKey !== checking) {
      setCartError('This checkout was already handled in another tab. Check the original receipt.');
      return;
    }
    if (checkoutBusy.current || (!checking && !itemsToProcess.length)) return;
    checkoutBusy.current = true;

    setCartError('');
    setIsCheckingOutCart(true);
    try {
      const customerInfo = checking ? null : await resolveOrderCustomer(customerOverride, itemsToProcess);
      const totalPts = parseFloat(customerOverride?.pointsToRedeem ?? pointsToRedeem ?? 0) || 0;
      const receiptPayload = await submitOnce('batch', session.id, checking ? null : {
        session_id: session.id,
        customer_id: customerInfo.customerId,
        points_redeemed: totalPts,
        items: itemsToProcess.map((it) => ({
          type: it.type,
          pending_recharge_id: it.pending_recharge_id,
          offer_id: it.offer_id,
          product_id: it.product_id,
          serial_id: it.serial_id,
          amount: it.amount,
          note: it.note,
          discount_amount: it.discount_amount || 0,
          my_ooredoo_app_installed: it.my_ooredoo_app_installed,
          is_pop_number: it.is_pop_number,
          pop_cycle: it.pop_cycle,
          client_type: it.client_type,
          cust_code: it.cust_code,
          is_sim_swap: Boolean(it.is_sim_swap),
        })),
      }, { expectedKey: checking });
      setCartItems([]);
      resetCustomerSelection();
      await handleModalComplete(receiptPayload);
    } catch (err) {
      const msg = err.response?.data?.message || err.message || t('common.action_failed');
      setCartError(msg);
      if (extraItem && !pendingKey('batch', session.id)) throw err;
    } finally {
      checkoutBusy.current = false;
      setIsCheckingOutCart(false);
    }
  };

  const formatDZD = (amount) =>
    new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD' }).format(amount || 0);

  if (isLoading) {
    return (
      <div className="p-6 flex justify-center">
        <RefreshCw className="animate-spin text-red-600" />
      </div>
    );
  }

  if (!session) {
    const myPeerInfo = shiftPeers.find((p) => Number(p.id) === Number(user?.id));
    const coworkerPeers = shiftPeers.filter((p) => Number(p.id) !== Number(user?.id));

    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6">
        <div className="bg-white p-8 sm:p-10 rounded-2xl shadow-sm ring-1 ring-gray-200 max-w-lg w-full">
          <div className="mx-auto w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-5">
            <PlayCircle className="text-red-600 w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-1">{t('pos.ready_to_start')}</h2>
          {myPeerInfo && (
            <p className="text-xs font-medium text-gray-500 mb-5">
              {t('pos.scheduled_shift', 'Your scheduled shift')}:{' '}
              <span className="font-bold text-gray-800">
                {myPeerInfo.work_start_time || '08:00'} – {myPeerInfo.work_end_time || '15:00'}
              </span>
              {' · '}
              <span className="text-emerald-600 font-semibold">
                {t('pos.early_bonus_hint', 'Opening early or on time earns +35 DA')}
              </span>
            </p>
          )}

          {coworkerPeers.length > 0 && (
            <div className="mb-6 text-left bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-500">
                {t('pos.shift_type_label', 'Shift Type Today')}
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShiftMode('regular');
                    setCoveredCashierId('');
                  }}
                  className={`py-2 px-2.5 rounded-lg text-xs font-bold border transition ${
                    shiftMode === 'regular'
                      ? 'bg-red-600 text-white border-red-600 shadow-sm'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  {t('pos.my_shift', 'My Shift')}
                </button>
                <button
                  type="button"
                  onClick={() => setShiftMode('cover')}
                  className={`py-2 px-2.5 rounded-lg text-xs font-bold border transition ${
                    shiftMode === 'cover'
                      ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  {t('pos.cover_absent', 'Cover Absent')}
                </button>
                <button
                  type="button"
                  onClick={() => setShiftMode('swap')}
                  className={`py-2 px-2.5 rounded-lg text-xs font-bold border transition ${
                    shiftMode === 'swap'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  {t('pos.swap_shift', 'Swap Shift')}
                </button>
              </div>

              {shiftMode !== 'regular' && (
                <div className="pt-2 space-y-2">
                  <label className="block text-xs font-semibold text-gray-700">
                    {shiftMode === 'cover'
                      ? t('pos.select_absent_coworker', 'Which absent cashier are you covering for?')
                      : t('pos.select_swap_coworker', 'Which cashier are you swapping shifts with today?')}
                  </label>
                  <select
                    value={coveredCashierId}
                    onChange={(e) => setCoveredCashierId(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-900 focus:border-red-500 focus:outline-none"
                  >
                    <option value="">{t('pos.choose_cashier', '— Select cashier —')}</option>
                    {coworkerPeers.map((peer) => (
                      <option key={peer.id} value={peer.id}>
                        {peer.full_name} ({peer.work_start_time || '08:00'} – {peer.work_end_time || '15:00'})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-gray-500 leading-snug">
                    {shiftMode === 'cover'
                      ? t(
                          'pos.cover_hint',
                          'You take their shift and earn the 35 DA on-time bonus if you open on or before their start time. The absent cashier remains marked absent.'
                        )
                      : t(
                          'pos.swap_hint',
                          'You and this coworker exchange shift start times for today so neither of you is penalized as absent.'
                        )}
                  </p>
                </div>
              )}
            </div>
          )}

          <button
            onClick={handleOpenSession}
            disabled={actionStatus !== ''}
            className="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50"
          >
            {actionStatus ? t(actionStatus, 'Opening...') : t('pos.open_register')}
          </button>
        </div>
      </div>
    );
  }

  const noOpenSession = !session;
  const expectedCash = Number(totals?.expected_register_cash) || 0;
  const countedCash = parseFloat(manualCashCount) || 0;
  const discrepancy = countedCash - expectedCash;

  const sharedCustomerProps = {
    phoneNumber,
    setPhoneNumber,
    selectedCustomer,
    setSelectedCustomer,
    isSearching: isSearchingCustomer,
    newCustomerData,
    setNewCustomerData,
    pointsToRedeem,
    setPointsToRedeem,
    loyaltySettings,
  };

  const cartSubtotal = cartItems.reduce((sum, it) => sum + Number(it.originalPrice || 0), 0);
  const cartManualDiscount = cartItems.reduce((sum, it) => sum + Number(it.discountAmount || 0), 0);
  const cartBaseTotal = cartItems.reduce((sum, it) => sum + Number(it.basePrice || 0), 0);
  const ptVal = loyaltySettings?.point_to_dzd_value || 1;
  const minRedeem = loyaltySettings?.min_points_to_redeem || 600;
  const customerAvailablePts = parseFloat(selectedCustomer?.available_points || 0);
  const maxRedeemablePts = Math.min(customerAvailablePts, cartBaseTotal / ptVal);
  const cartLoyaltyDiscount = parseFloat(pointsToRedeem || 0) * ptVal;
  const cartFinalTotal = Math.max(0, cartBaseTotal - cartLoyaltyDiscount);

  return (
    <div className="space-y-6 relative pb-10">
      <p className="text-xs text-gray-600">{t('counter.shortcuts')}</p>
      <PendingRecharges sessionId={session.id} refreshKey={refreshLedger} onRecover={item => {
        if (!cartItems.some(existing => existing.pending_recharge_id === item.pending_recharge_id)) handleAddToCart(item);
      }} />
      {pendingCheckout && !isCheckingOutCart && (
        <div role="alert" className="fixed inset-0 z-[200] grid place-items-center bg-black/50">
          <div className="max-w-md rounded-xl bg-white p-6 space-y-3">
            <strong>Checkout pending</strong>
            <p>Check the original receipt before taking another payment.</p>
            <p className="break-all text-sm">{pendingCheckout}</p>
            <p>{cartError}</p>
            <button className="p-3 bg-black text-white" onClick={() => handleCheckoutCart(null, null, pendingCheckout)}>Check result</button>
            <button className="p-3" onClick={async () => {
              if (!window.confirm('Has a supervisor reconciled this operation and the drawer? This clears the cart.')) return;
              try {
                await acknowledgeReview('batch', session.id, pendingCheckout);
                setActiveModal(null);
                setCartItems([]);
                resetCustomerSelection();
              } catch (error) {
                setCartError(error.message);
              }
            }}>Already reconciled</button>
          </div>
        </div>
      )}
      {activeModal === 'sim' && (
        <SimSaleModal
          sessionId={session.id}
          catalog={catalog}
          onClose={closeModal}
          onComplete={handleModalComplete}
          cartItems={cartItems}
          onAddToCart={handleAddToCart}
          onCheckoutWithItem={handleCheckoutCart}
          sharedCustomer={sharedCustomerProps}
        />
      )}
      {activeModal === 'accessory' && (
        <AccessorySaleModal
          sessionId={session.id}
          catalog={catalog}
          onClose={closeModal}
          onComplete={handleModalComplete}
          cartItems={cartItems}
          onAddToCart={handleAddToCart}
          onCheckoutWithItem={handleCheckoutCart}
          sharedCustomer={sharedCustomerProps}
        />
      )}
      {activeModal === 'storm' && (
        <StormSaleModal
          sessionId={session.id}
          onClose={closeModal}
          onComplete={handleModalComplete}
          cartItems={cartItems}
          onAddToCart={handleAddToCart}
          onCheckoutWithItem={handleCheckoutCart}
          sharedCustomer={sharedCustomerProps}
        />
      )}
      {activeModal === 'debt' && (
        <DebtModal sessionId={session.id} onClose={closeModal} onComplete={handleModalComplete} />
      )}
      {activeModal === 'card' && (
        <CardPaymentModal
          onClose={closeModal}
          onComplete={handleModalComplete}
          onChanged={() => fetchSessionDetails(session.id)}
        />
      )}
      {activeModal === 'expense' && (
        <RegisterExpenseModal
          mode="cashier"
          sessionId={session.id}
          onClose={closeModal}
          onComplete={handleModalComplete}
        />
      )}
      {activeModal === 'return' && (
        <ProductReturnModal
          sessionId={session.id}
          onClose={closeModal}
          onComplete={() => {
            if (session) fetchSessionDetails(session.id);
            setRefreshLedger((p) => p + 1);
          }}
        />
      )}
      {activeModal === 'ussd' && (
        <UssdTerminalModal
          serviceCode={ussdServiceCode}
          posSessionId={session.id}
          onClose={closeModal}
          onTransactionSuccess={handleModalComplete}
          cartItems={cartItems}
          onAddToCart={handleAddToCart}
          onCheckoutWithItem={handleCheckoutCart}
          sharedCustomer={sharedCustomerProps}
        />
      )}

      {finishedSale && (
        <ReceiptModal transaction={finishedSale} onClose={() => setFinishedSale(null)} />
      )}

      {showPopModal && (
        <PopRemindersModal
          popData={popData}
          selectedCycleTab={selectedCycleTab}
          setSelectedCycleTab={setSelectedCycleTab}
          onClose={() => setShowPopModal(false)}
        />
      )}

      {showProductRequestModal && (
        <ProductRequestModal
          catalog={catalog}
          selectedCustomer={selectedCustomer}
          phoneNumber={phoneNumber}
          newCustomerData={newCustomerData}
          onClose={() => setShowProductRequestModal(false)}
        />
      )}

      {isClosingShift && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in zoom-in-95">
            <div className="bg-gray-50 px-6 py-4 border-b border-gray-100 flex justify-between items-center">
              <h3 className="font-bold text-lg text-gray-900 flex items-center gap-2">
                <Wallet className="text-gray-500" /> {t('pos.end_shift_reconciliation')}
              </h3>
              <button
                onClick={() => setIsClosingShift(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
                <p className="text-sm text-blue-800 font-medium mb-1">{t('pos.expected_cash')}</p>
                <p className={`text-3xl font-black ${expectedCash < 0 ? 'text-rose-700' : 'text-blue-900'}`}>{formatDZD(expectedCash)}</p>
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">
                  {t('pos.count_physical_cash')}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    autoFocus
                    value={manualCashCount}
                    onChange={(e) => setManualCashCount(e.target.value)}
                    placeholder={t('pos.enter_amount')}
                    className="block w-full pl-4 pr-12 py-4 border-2 border-gray-200 rounded-xl text-xl font-bold text-gray-900 focus:ring-gray-900 focus:border-gray-900 outline-none transition-colors"
                  />
                  <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none text-gray-400 font-bold">
                    DZD
                  </div>
                </div>
              </div>

              {manualCashCount !== '' && (
                <div
                  className={`p-4 rounded-xl border ${
                    discrepancy === 0
                      ? 'bg-green-50 border-green-200 text-green-800'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  <p className="text-sm font-bold mb-1">{t('pos.discrepancy')}</p>
                  <p className="text-2xl font-black">
                    {discrepancy > 0 ? '+' : ''}
                    {formatDZD(discrepancy)}
                  </p>
                  <p className="text-xs mt-1 opacity-80">
                    {discrepancy === 0
                      ? t('pos.perfect_match')
                      : discrepancy > 0
                      ? t('pos.extra_cash')
                      : t('pos.short_cash')}
                  </p>
                </div>
              )}
            </div>

            <div className="bg-gray-50 px-6 py-4 border-t border-gray-100 flex justify-end gap-3">
              <button
                onClick={() => setIsClosingShift(false)}
                className="px-5 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-200 rounded-lg transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={handleConfirmCloseShift}
                disabled={manualCashCount === ''}
                className="flex items-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-gray-900 hover:bg-black rounded-lg transition-colors disabled:opacity-50"
              >
                <CheckCircle2 size={18} /> {t('pos.confirm_close')}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-xl shadow-sm ring-1 ring-gray-200 p-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 border-b border-gray-100 pb-4 gap-4">
              <h2 className="text-xl font-bold text-gray-900">{t('pos.title')}</h2>

              <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-sm w-full sm:w-auto justify-between sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowProductRequestModal(true)}
                  className="flex items-center gap-1.5 rounded-md bg-purple-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-purple-700 transition-colors"
                >
                  <Package size={14} />
                  {t('pos.request_product_stock')}
                </button>

                <button
                  onClick={() => setShowPopModal(true)}
                  className="flex items-center gap-2 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-amber-600 transition-colors"
                >
                  <Bell size={14} />
                  POP Reminders {popData.customers?.length > 0 && `(${popData.customers.length})`}
                </button>

                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-green-500 animate-pulse"></span>
                  <span className="text-gray-600 font-medium">{t('pos.session_active')}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <button
                onClick={() => openModal('sim')}
                className="flex flex-col items-center justify-center p-8 bg-red-50 hover:bg-red-100 text-red-700 rounded-xl border border-red-200 transition-colors"
              >
                <Smartphone size={32} className="mb-3" />
                <span className="font-bold text-lg">{t('pos.sell_sim')}</span>
              </button>

              {showStormOptions ? (
                <div className="flex flex-col gap-2 p-4 bg-orange-50 rounded-xl border border-orange-200 shadow-inner relative">
                  <button
                    onClick={() => setShowStormOptions(false)}
                    className="absolute top-2 right-2 p-1 text-orange-400 hover:text-orange-700 rounded-full transition-colors"
                  >
                    <X size={18} />
                  </button>
                  <div className="text-center text-sm font-bold text-orange-800 mb-2 uppercase tracking-wider">
                    {t('pos.select_method')}
                  </div>
                  <button
                    onClick={() => openModal('ussd', { serviceCode: '*585#' })}
                    className="py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-bold transition-colors shadow-sm"
                  >
                    Ooredoo *585#
                  </button>
                  <button
                    onClick={() => openModal('ussd', { serviceCode: '*580#' })}
                    className="py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-bold transition-colors shadow-sm"
                  >
                    Ooredoo *580#
                  </button>
                  <button
                    onClick={() => openModal('storm')}
                    className="py-2.5 bg-white hover:bg-gray-50 text-orange-700 border border-orange-300 rounded-lg font-bold transition-colors shadow-sm"
                  >
                    {t('pos.manual_entry')}
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setShowStormOptions(true)}
                  className="flex flex-col items-center justify-center p-8 bg-orange-50 hover:bg-orange-100 text-orange-700 rounded-xl border border-orange-200 transition-colors"
                >
                  <Zap size={32} className="mb-3" />
                  <span className="font-bold text-lg">{t('pos.enter_storm')}</span>
                </button>
              )}

              <button
                onClick={() => openModal('accessory')}
                className="flex flex-col items-center justify-center p-8 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl border border-blue-200 transition-colors"
              >
                <CreditCard size={32} className="mb-3" />
                <span className="font-bold text-lg">{t('pos.sell_accessory')}</span>
              </button>
              {globalFinance && (<button
                onClick={() => openModal('debt')}
                disabled={noOpenSession}
                className="flex flex-col items-center justify-center p-8 bg-gray-50 hover:bg-gray-100 text-gray-700 rounded-xl border border-gray-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <AlertTriangle size={32} className="mb-3" />
                <span className="font-bold text-lg">{t('pos.record_debt')}</span>
              </button>)}
              {globalFinance && (<button
                onClick={() => openModal('card')}
                disabled={noOpenSession}
                className="flex flex-col items-center justify-center p-8 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl border border-indigo-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <CreditCard size={32} className="mb-3" />
                <span className="font-bold text-lg">{t('pos.record_card')}</span>
              </button>)}
              {globalFinance && (<button
                onClick={() => openModal('expense')}
                disabled={noOpenSession}
                className="flex flex-col items-center justify-center p-8 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-xl border border-amber-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Receipt size={32} className="mb-3" />
                <span className="font-bold text-lg">{t('pos.record_expense')}</span>
              </button>)}
              <button
                onClick={() => openModal('return')}
                disabled={noOpenSession}
                className="flex flex-col items-center justify-center p-8 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl border border-rose-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed sm:col-span-3"
              >
                <Undo2 size={32} className="mb-3" />
                <span className="font-bold text-lg">{t('pos.return_product', 'Return Product')}</span>
              </button>
            </div>
          </div>

          <div className="flex gap-4">
            <button
              onClick={() => {
                fetchSessionDetails(session.id);
                fetchCatalog();
              }}
              className="flex-1 flex items-center justify-center gap-2 py-3 bg-white border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 font-medium"
            >
              <RefreshCw size={18} /> {t('pos.refresh_totals')}
            </button>
            <button
              onClick={() => setIsClosingShift(true)}
              className="flex-1 flex items-center justify-center gap-2 py-3 bg-gray-900 text-white rounded-lg hover:bg-black font-medium transition-colors"
            >
              <StopCircle size={18} /> {t('pos.end_shift_btn')}
            </button>
          </div>
        </div>

        {/* Right Column: Live Register Cash + Unified Client Order / Multi-Item Cart */}
        <div className="space-y-6">
          <div className="bg-white rounded-xl shadow-sm ring-1 ring-gray-200 p-6 border-t-4 border-t-green-500">
            <p className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-1">
              {t('pos.live_register_cash')}
            </p>
            <p className={`text-4xl font-extrabold ${expectedCash < 0 ? 'text-rose-600' : 'text-gray-900'}`}>{formatDZD(expectedCash)}</p>
            <div className="mt-4 pt-4 border-t border-gray-100 space-y-2 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>{t('pos.opening_cash')}</span>
                <span className="font-medium">{formatDZD(session.opening_cash)}</span>
              </div>
              {totals && (
                <>
                  <div className="flex justify-between text-gray-700">
                    <span>{t('expense.sales_today', 'Sales Cash Today')}</span>
                    <span className="font-bold text-gray-900">+{formatDZD(totals.sales_cash)}</span>
                  </div>
                  {Number(totals.debt_repayment_total) > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>+ {t('debt.repay_title', 'Debt Repaid')}</span>
                      <span className="font-bold">+{formatDZD(totals.debt_repayment_total)}</span>
                    </div>
                  )}
                  {Number(totals.debt_total) > 0 && (
                    <div className="flex justify-between text-red-600">
                      <span>− {t('admin.debts', 'Client Debts')}</span>
                      <span className="font-bold">−{formatDZD(totals.debt_total)}</span>
                    </div>
                  )}
                  {Number(totals.card_total ?? cardTotal) > 0 && (
                    <div className="flex justify-between text-indigo-600">
                      <span>− {t('expense.card_today', 'Card Payments')}</span>
                      <span className="font-bold">−{formatDZD(totals.card_total ?? cardTotal)}</span>
                    </div>
                  )}
                  {Number(totals.register_expense_total) > 0 && (
                    <div className="flex justify-between text-amber-600">
                      <span>− {t('expense.expenses_today', 'Register Expenses')}</span>
                      <span className="font-bold">−{formatDZD(totals.register_expense_total)}</span>
                    </div>
                  )}
                  {Number(totals.advance_total) > 0 && (
                    <div className="flex justify-between text-purple-600">
                      <span>− {t('expense.advance_today', 'Cashier Advances')}</span>
                      <span className="font-bold">−{formatDZD(totals.advance_total)}</span>
                    </div>
                  )}
                  {Number(totals.refund_total) > 0 && (
                    <div className="flex justify-between text-rose-600">
                      <span>− {t('pos.customer_refunds', 'Customer Refunds')}</span>
                      <span className="font-bold">−{formatDZD(totals.refund_total)}</span>
                    </div>
                  )}
                </>
              )}
              <div className="pt-2 border-t border-gray-100 space-y-1.5">
                <div className="flex justify-between text-gray-800 font-bold">
                  <span>{t('pos.earned_commission')}</span>
                  <span className="text-green-600">
                    +{formatDZD(totals?.total_cashier_benefit)}
                  </span>
                </div>
                {totals && (
                  <div className="text-xs text-gray-500 space-y-1 pl-2 border-l-2 border-green-200">
                    <div className="flex justify-between">
                      <span>SIM ({totals.sim_units_sold || 0} × 50 DA)</span>
                      <span className="font-semibold text-gray-700">+{formatDZD(totals.sim_total_commission)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>My Ooredoo App ({totals.app_installs_count || 0} × 25 DA)</span>
                      <span className="font-semibold text-gray-700">+{formatDZD(totals.sim_total_app_commission)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>
                        New Clients ({totals.new_clients_count || 0} valid
                        {totals.new_clients_invalid_count > 0 ? `, −${totals.new_clients_invalid_count} invalid` : ''} × {totals.new_client_commission_rate || 25} DA)
                      </span>
                      <span className="font-semibold text-gray-700">+{formatDZD(totals.new_client_commission)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>
                        Storm &gt; {formatDZD(totals.daily_storm_threshold || 25000)} ({formatDZD(totals.storm_total)})
                      </span>
                      <span className={`font-semibold ${totals.daily_storm_target_met ? 'text-green-600' : 'text-gray-400'}`}>
                        +{formatDZD(totals.daily_storm_bonus)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>
                        Clock-In ({totals.work_start_time || '08:00'} ±15m)
                      </span>
                      <span className={`font-semibold ${totals.opened_on_time ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {totals.opened_on_time
                          ? `+${formatDZD(totals.punctuality_bonus)}`
                          : 'Outside ±15m'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Unified Client Order & Multi-Purchase Receipt Cart */}
          <div id="pos-client-cart" className="bg-white rounded-xl shadow-sm ring-1 ring-gray-200 p-5 border-t-4 border-t-red-600 space-y-4 scroll-mt-20">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <ShoppingCart size={20} className="text-red-600" />
                <h3 className="font-bold text-gray-900 text-base">
                  {t('cart.title', 'Client Cart (1 Receipt)')}
                </h3>
              </div>
              <span className="bg-red-100 text-red-700 text-xs font-black px-2.5 py-0.5 rounded-full">
                {cartItems.length} {t('cart.items', 'item(s)')}
              </span>
            </div>

            {/* Shared Customer Selection (entered once for all purchases) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1">
                  <User size={13} /> {t('modal.find_customer')}
                </label>
                {(selectedCustomer || phoneNumber) && (
                  <button
                    type="button"
                    onClick={resetCustomerSelection}
                    className="text-[11px] font-bold text-red-600 hover:underline"
                  >
                    {t('cart.clear_customer', 'Clear client')}
                  </button>
                )}
              </div>

              <CustomerSearchInput
                value={phoneNumber}
                onPhoneChange={setPhoneNumber}
                placeholder={t('modal.search_customer_placeholder')}
                focusClass="focus:border-red-500"
              />

              {isSearchingCustomer ? (
                <div className="text-xs text-blue-500 font-bold flex items-center gap-1">
                  <RefreshCw size={12} className="animate-spin" /> {t('modal.searching_crm')}
                </div>
              ) : selectedCustomer ? (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50/50 p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-800 flex items-center gap-1">
                      <CheckCircle2 size={14} /> {selectedCustomer.first_name}{' '}
                      {selectedCustomer.last_name}
                    </span>
                    <CustomerEditButton
                      customer={selectedCustomer}
                      onSaved={(c) => {
                        setSelectedCustomer((p) => ({ ...p, ...c }));
                        if (c.phone_number && c.phone_number !== phoneNumber) {
                          setPhoneNumber(c.phone_number);
                        }
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-gray-600">
                    <span className="font-mono" dir="ltr">
                      {selectedCustomer.phone_number}
                    </span>
                    <span className="font-bold text-indigo-700">
                      {Math.floor(customerAvailablePts)} {t('ledger.pts')}
                    </span>
                  </div>
                  <LivePosVisitBanner
                    customer={selectedCustomer}
                    onUpdatedCustomer={(c) => setSelectedCustomer(c)}
                  />
                </div>
              ) : phoneNumber.length >= 9 ? (
                <div className="rounded-xl border border-orange-200 bg-orange-50 p-3 space-y-2">
                  <div className="text-[11px] font-black text-orange-800 uppercase flex items-center gap-1">
                    <UserPlus size={13} /> {t('modal.auto_register')}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder={t('modal.first_name')}
                      value={newCustomerData.first_name}
                      onChange={(e) =>
                        setNewCustomerData({ ...newCustomerData, first_name: e.target.value })
                      }
                      className="rounded-lg border border-orange-200 px-2.5 py-1.5 text-xs font-bold text-gray-900 outline-none focus:border-orange-500 bg-white"
                    />
                    <input
                      type="text"
                      placeholder={t('modal.last_name')}
                      value={newCustomerData.last_name}
                      onChange={(e) =>
                        setNewCustomerData({ ...newCustomerData, last_name: e.target.value })
                      }
                      className="rounded-lg border border-orange-200 px-2.5 py-1.5 text-xs font-bold text-gray-900 outline-none focus:border-orange-500 bg-white"
                    />
                    <input
                      type="text"
                      placeholder={`${t('modal.address')} ${t('modal.optional')}`}
                      value={newCustomerData.address}
                      onChange={(e) =>
                        setNewCustomerData({ ...newCustomerData, address: e.target.value })
                      }
                      className="rounded-lg border border-orange-200 px-2.5 py-1.5 text-xs font-bold text-gray-900 outline-none focus:border-orange-500 bg-white"
                    />
                    <input
                      type="text"
                      placeholder={`${t('modal.profession')} ${t('modal.optional')}`}
                      value={newCustomerData.profession}
                      onChange={(e) =>
                        setNewCustomerData({ ...newCustomerData, profession: e.target.value })
                      }
                      className="rounded-lg border border-orange-200 px-2.5 py-1.5 text-xs font-bold text-gray-900 outline-none focus:border-orange-500 bg-white"
                    />
                  </div>
                </div>
              ) : null}
            </div>

            {/* Quick Add Buttons */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => openModal('sim')}
                className="flex items-center justify-center gap-1 py-2 px-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold transition-colors"
              >
                <Plus size={13} /> SIM
              </button>
              <button
                type="button"
                onClick={() => openModal('storm')}
                className="flex items-center justify-center gap-1 py-2 px-2 rounded-lg border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-bold transition-colors"
              >
                <Plus size={13} /> Storm
              </button>
              <button
                type="button"
                onClick={() => openModal('accessory')}
                className="flex items-center justify-center gap-1 py-2 px-2 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold transition-colors"
              >
                <Plus size={13} /> {t('ledger.products', 'Product')}
              </button>
            </div>

            {cartError && (
              <div className="rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs font-bold text-red-700">
                {cartError}
              </div>
            )}

            {/* Cart Items List */}
            {cartItems.length === 0 ? (
              <div className="text-center py-6 px-3 border-2 border-dashed border-gray-200 rounded-xl text-xs text-gray-400">
                {t(
                  'cart.empty_hint',
                  'Add multiple items (SIM + Storm + Phone) to print one single receipt for the client.'
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <ul className="divide-y divide-gray-100 border border-gray-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                  {cartItems.map((item) => (
                    <li
                      key={item.cartItemId}
                      className="p-3 bg-white hover:bg-gray-50 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${
                              item.type === 'sim'
                                ? 'bg-red-100 text-red-700'
                                : item.type === 'storm'
                                ? 'bg-orange-100 text-orange-700'
                                : 'bg-blue-100 text-blue-700'
                            }`}
                          >
                            {item.type}
                          </span>
                          <span className="font-bold text-gray-900 truncate">{item.title}</span>
                        </div>
                        {item.subtitle && (
                          <div className="text-[11px] text-gray-500 truncate mt-0.5">
                            {item.subtitle}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-end">
                          <div className="font-black text-gray-900">{formatDZD(item.basePrice)}</div>
                          {item.discountAmount > 0 && (
                            <div className="text-[10px] text-gray-400 line-through">
                              {formatDZD(item.originalPrice)}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveCartItem(item.cartItemId)}
                          className="p-1 text-gray-400 hover:text-red-600 rounded transition-colors"
                          title={t('common.remove')}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>

                {selectedCustomer && customerAvailablePts >= minRedeem && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-indigo-900 flex items-center gap-1">
                        <Award size={14} /> {t('modal.loyalty_balance')}
                      </span>
                      <span className="font-black text-indigo-700">
                        {Math.floor(customerAvailablePts)} {t('ledger.pts')}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min="0"
                        max={maxRedeemablePts}
                        value={pointsToRedeem}
                        onChange={(e) => setPointsToRedeem(e.target.value)}
                        placeholder={t('modal.points_to_use')}
                        className="flex-1 rounded-lg border border-indigo-200 px-2.5 py-1.5 text-xs font-bold text-indigo-900 outline-none focus:border-indigo-500 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => setPointsToRedeem(Math.floor(maxRedeemablePts))}
                        className="bg-indigo-600 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-indigo-700"
                      >
                        {t('modal.use_max')}
                      </button>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-gray-100 space-y-1 text-xs">
                  {(cartManualDiscount > 0 || cartLoyaltyDiscount > 0) && (
                    <div className="flex justify-between text-gray-500">
                      <span>{t('receipt.subtotal', 'Subtotal')}</span>
                      <span>{formatDZD(cartSubtotal)}</span>
                    </div>
                  )}
                  {cartManualDiscount > 0 && (
                    <div className="flex justify-between text-green-700 font-medium">
                      <span>{t('receipt.discount', 'Store Discount')}</span>
                      <span>-{formatDZD(cartManualDiscount)}</span>
                    </div>
                  )}
                  {cartLoyaltyDiscount > 0 && (
                    <div className="flex justify-between text-indigo-700 font-medium">
                      <span>{t('modal.loyalty_discount')}</span>
                      <span>-{formatDZD(cartLoyaltyDiscount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center pt-1 text-base font-black text-gray-900">
                    <span>{t('modal.final_total')}</span>
                    <span className="text-xl text-red-600">{formatDZD(cartFinalTotal)}</span>
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleClearCart}
                    disabled={isCheckingOutCart}
                    className="px-3 py-3 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-100 text-xs font-bold transition-colors"
                  >
                    {t('cart.clear', 'Clear')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCheckoutCart()}
                    disabled={isCheckingOutCart}
                    className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white font-bold text-sm shadow-md transition-colors"
                  >
                    {isCheckingOutCart ? (
                      <RefreshCw size={18} className="animate-spin" />
                    ) : (
                      <CheckCircle2 size={18} />
                    )}
                    {isCheckingOutCart
                      ? t('modal.recording')
                      : `${t('cart.confirm_print_one', 'Checkout & Print 1 Receipt')} (${cartItems.length})`}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="w-full">
        {/* Floating Sticky Mobile Cart Bar (visible on phones/tablets when cart has items) */}
      {cartItems.length > 0 && (
        <div className="lg:hidden fixed bottom-16 inset-x-3 z-20 bg-gray-900 text-white rounded-2xl shadow-2xl border border-gray-800 px-3.5 py-2.5 flex items-center justify-between gap-3 animate-in slide-in-from-bottom-4 duration-200">
          <button
            type="button"
            onClick={() => {
              const el = document.getElementById('pos-client-cart');
              if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="flex items-center gap-2.5 text-start min-w-0"
          >
            <div className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-red-600 shrink-0">
              <ShoppingCart size={18} />
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-gray-950 text-[10px] font-black flex items-center justify-center">
                {cartItems.length}
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-gray-400 font-bold">
                {t('cart.title', 'Client Cart')}
              </div>
              <div className="text-sm font-black truncate">{formatDZD(cartFinalTotal)}</div>
            </div>
          </button>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById('pos-client-cart');
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold"
            >
              View
            </button>
            <button
              type="button"
              disabled={isCheckingOutCart}
              onClick={() => handleCheckoutCart()}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-xs font-black flex items-center gap-1.5 shadow-sm"
            >
              {isCheckingOutCart ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              Checkout
            </button>
          </div>
        </div>
      )}

      <TransactionLedger
          sessionId={session.id}
          refreshTrigger={refreshLedger}
          onReprintReceipt={(txnOrBatch) => setFinishedSale(txnOrBatch)}
          onVoidSuccess={() => {
            fetchSessionDetails(session.id);
            setRefreshLedger((prev) => prev + 1);
          }}
        />
      </div>
    </div>
  );
}

// Sub-component for the POP Reminders Modal
function PopRemindersModal({ popData, selectedCycleTab, setSelectedCycleTab, onClose }) {
  const { t } = useLanguage();
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-start">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between p-5 border-b border-gray-100 bg-amber-50">
          <h3 className="font-bold text-lg text-amber-900 flex items-center gap-2">
            <Bell size={20} /> POP Renewals
          </h3>
          <button
            onClick={onClose}
            className="text-amber-500 hover:bg-amber-100 p-1 rounded-md transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex bg-gray-50 border-b border-gray-200">
          {[1, 8, 15, 22].map((cycle) => (
            <button
              key={cycle}
              onClick={() => setSelectedCycleTab(cycle)}
              className={`flex-1 py-3 text-sm font-bold border-b-2 transition-colors ${
                selectedCycleTab === cycle || (!selectedCycleTab && popData.cycle_due === cycle)
                  ? 'border-amber-500 text-amber-600 bg-white'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-100/50'
              }`}
            >
              Cycle {cycle}
            </button>
          ))}
        </div>

        <div className="p-4 overflow-y-auto">
          {popData.customers && popData.customers.length > 0 ? (
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="py-2 text-gray-500 uppercase text-xs font-bold">{t('debt.customer')}</th>
                  <th className="py-2 text-gray-500 uppercase text-xs font-bold">{t('inv.phone')}</th>
                  <th className="py-2 text-gray-500 uppercase text-xs font-bold">pos.last_purchase</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {popData.customers.map((c, i) => (
                  <tr key={i} className="hover:bg-amber-50/50 transition-colors">
                    <td className="py-3 font-bold text-gray-900">
                      {c.first_name} {c.last_name}
                      {c.source === 'storm' && (
                        <span className="ms-2 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-black uppercase text-orange-700">
                          Storm
                        </span>
                      )}
                    </td>
                    <td className="py-3 font-mono text-gray-600">{c.phone_number}</td>
                    <td className="py-3 text-gray-500 text-xs font-medium">
                      {new Date(c.sold_at).toLocaleDateString('en-GB')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="text-center py-10 text-gray-500 font-medium">
              {t('crm.no_pop_renewals')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Sub-component for Cashier Product / Stock Requests (Search Field)
function ProductRequestModal({ catalog, selectedCustomer, phoneNumber, newCustomerData, onClose }) {
  const { t } = useLanguage();
  const defaultCustName = selectedCustomer
    ? `${selectedCustomer.first_name || ''} ${selectedCustomer.last_name || ''}`.trim()
    : `${newCustomerData?.first_name || ''} ${newCustomerData?.last_name || ''}`.trim();
  const defaultCustPhone = selectedCustomer?.phone_number || phoneNumber || '';

  const [searchQuery, setSearchQuery] = useState('');
  const [matchedProduct, setMatchedProduct] = useState(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [quantity, setQuantity] = useState('1');
  const [urgency, setUrgency] = useState('normal');
  const [customerName, setCustomerName] = useState(defaultCustName);
  const [customerPhone, setCustomerPhone] = useState(defaultCustPhone);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [myRequests, setMyRequests] = useState([]);
  const [loadingReqs, setLoadingReqs] = useState(true);

  const loadMyRequests = async () => {
    setLoadingReqs(true);
    try {
      const r = await api.get('/advances/product-requests');
      setMyRequests(r.data?.data || []);
    } catch {
      /* ignore */
    } finally {
      setLoadingReqs(false);
    }
  };

  const onLoadMyRequests = useEffectEvent(loadMyRequests);
  useEffect(() => scheduleLoad(() => onLoadMyRequests()), []);

  const filteredProducts = (() => {
    const q = searchQuery.trim().toLowerCase();
    const list = catalog?.products || [];
    if (!q) return list.slice(0, 8);
    return list
      .filter(
        (p) =>
          String(p.name || '').toLowerCase().includes(q) ||
          String(p.category || '').toLowerCase().includes(q) ||
          String(p.barcode || '').toLowerCase().includes(q)
      )
      .slice(0, 8);
  })();

  const handleSelectSuggestion = (prod) => {
    setSearchQuery(prod.name);
    setMatchedProduct(prod);
    setShowSuggestions(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const trimmedName = searchQuery.trim();
    if (!trimmedName) {
      setError(t('pos.req_name_err'));
      return;
    }

    const qty = parseInt(quantity, 10);
    if (!Number.isFinite(qty) || qty < 1) {
      setError(t('pos.req_qty_err'));
      return;
    }

    // Check if the typed text matches an existing catalog product
    const exactMatch =
      (matchedProduct && String(matchedProduct.name).toLowerCase() === trimmedName.toLowerCase()
        ? matchedProduct
        : (catalog?.products || []).find(
            (p) => String(p.name || '').toLowerCase() === trimmedName.toLowerCase()
          )) || null;

    setSubmitting(true);
    try {
      await api.post('/advances/product-requests', {
        product_type: exactMatch ? 'product' : 'custom',
        product_id: exactMatch ? exactMatch.id : undefined,
        product_name: exactMatch ? exactMatch.name : trimmedName,
        quantity: qty,
        urgency,
        customer_name: customerName.trim() || undefined,
        customer_phone: customerPhone.trim() || undefined,
        note: note.trim() || undefined,
      });
      setSuccess(t('pos.req_sent_success'));
      setSearchQuery('');
      setMatchedProduct(null);
      setNote('');
      notifyCorrectionsChanged();
      await loadMyRequests();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send product request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-start">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-purple-900 text-white">
          <h3 className="font-black text-lg flex items-center gap-2">
            <Package size={20} className="text-purple-300" /> Request Product from Admin
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-purple-200 hover:text-white p-1.5 rounded-full hover:bg-white/10 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-bold text-red-700">
                {error}
              </div>
            )}
            {success && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 size={15} /> {success}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Product Search Field */}
              <div className="sm:col-span-2 relative">
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                  {t('pos.req_search_label')}
                </label>
                <div className="relative">
                  <Search
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                  />
                  <input
                    type="text"
                    autoFocus
                    value={searchQuery}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setMatchedProduct(null);
                      setShowSuggestions(true);
                    }}
                    placeholder={t('pos.req_product_placeholder')}
                    className="w-full rounded-xl border border-gray-300 pl-10 pr-8 py-2.5 text-sm font-bold text-gray-900 outline-none focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setMatchedProduct(null);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>

                {/* Live Search Suggestions */}
                {showSuggestions && filteredProducts.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1 bg-white rounded-2xl shadow-xl border border-gray-200 z-30 max-h-52 overflow-y-auto divide-y divide-gray-100">
                    {filteredProducts.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleSelectSuggestion(p);
                        }}
                        className="w-full px-3.5 py-2.5 text-start hover:bg-purple-50 flex items-center justify-between gap-2 text-xs transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="font-black text-gray-900 truncate">{p.name}</div>
                          {p.category && (
                            <div className="text-[10px] text-gray-400 uppercase font-bold">{p.category}</div>
                          )}
                        </div>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black ${
                            (p.stock_quantity ?? 0) <= 0
                              ? 'bg-red-100 text-red-700'
                              : 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          Stock: {p.stock_quantity ?? 0}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                  Quantity *
                </label>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm font-black text-gray-900 outline-none focus:border-purple-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                  Urgency
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { id: 'normal', label: 'Normal' },
                    { id: 'high', label: 'High' },
                    { id: 'urgent', label: 'Urgent' },
                  ].map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setUrgency(u.id)}
                      className={`py-2 rounded-xl text-[11px] font-black uppercase border transition-all ${
                        urgency === u.id
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      {u.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                  Client Name (Optional)
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={t('pos.if_requested_client')}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs font-bold text-gray-900 outline-none focus:border-purple-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                  Client Phone (Optional)
                </label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="05..."
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs font-mono font-bold text-gray-900 outline-none focus:border-purple-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                Note for Admin (Optional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('pos.req_details_placeholder')}
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs font-medium text-gray-900 outline-none focus:border-purple-600"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-50"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-black shadow-sm transition-all"
              >
                <Send size={14} /> {submitting ? 'Sending...' : 'Send Request to Admin'}
              </button>
            </div>
          </form>

          {/* Cashier's Recent Product Requests */}
          <div className="border-t border-gray-200 pt-4">
            <h4 className="text-xs font-black uppercase tracking-wider text-gray-500 mb-3">
              {t('pos.my_recent_requests')}
            </h4>
            {loadingReqs ? (
              <div className="text-xs text-gray-400 py-4 text-center">{t('pos.loading_requests')}</div>
            ) : myRequests.length === 0 ? (
              <div className="text-xs text-gray-400 py-4 text-center border border-dashed border-gray-200 rounded-xl">
                {t('pos.no_requests_yet')}
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {myRequests.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-black text-gray-900 truncate">
                        {r.product_name} <span className="text-purple-700">× {r.quantity || 1}</span>
                      </div>
                      <div className="text-[11px] text-gray-500">
                        {new Date(r.created_at).toLocaleString('en-GB', {
                          month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit',
                        })}
                        {r.customer_name ? ` · Client: ${r.customer_name}` : ''}
                        {r.note ? ` · "${r.note}"` : ''}
                      </div>
                      {r.admin_note && (
                        <div className="text-[11px] text-purple-800 font-semibold mt-0.5">
                          Admin Note: {r.admin_note}
                        </div>
                      )}
                    </div>
                    <span
                      className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                        r.status === 'delivered'
                          ? 'bg-emerald-100 text-emerald-700'
                          : r.status === 'approved'
                          ? 'bg-blue-100 text-blue-700'
                          : r.status === 'rejected'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

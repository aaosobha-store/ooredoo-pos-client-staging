import { useState, useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';
import {
  X, CheckCircle2, RefreshCw, User, Phone, MapPin, Briefcase, Zap, Award, UserPlus, Percent, Bell, Building2, ShoppingCart, Plus, Cpu,
} from 'lucide-react';
import api from '../api/axios';
import CustomerSearchInput from './CustomerSearchInput';
import { CustomerEditButton } from './CustomerEditModal';
import { LivePosVisitBanner } from './CustomerVisitTrackerModal';
import RecentNumbers from './RecentNumbers';
import { addRecentNumber } from '../utils/recentNumbers';

const formatDZD = (n) =>
  new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 2 }).format(n || 0);

export default function StormSaleModal({
  sessionId,
  onClose,
  onComplete,
  cartItems = [],
  onAddToCart,
  onCheckoutWithItem,
  sharedCustomer,
}) {
  const { t } = useLanguage();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  const [isSimSwap, setIsSimSwap] = useState(false);
  const [showDiscount, setShowDiscount] = useState(false);
  const [discountAmount, setDiscountAmount] = useState('');

  const [localSettings, setLocalSettings] = useState(null);
  const [localPointsToRedeem, setLocalPointsToRedeem] = useState(0);

  const [localPhoneNumber, setLocalPhoneNumber] = useState('');
  const [localIsSearching, setLocalIsSearching] = useState(false);
  const [localSelectedCustomer, setLocalSelectedCustomer] = useState(null);
  const [localNewCustomerData, setLocalNewCustomerData] = useState({
    first_name: '',
    last_name: '',
    address: '',
    profession: '',
    referred_by_phone: '',
  });

  // Use shared customer state from POSDashboard if provided so customer is entered only once
  const phoneNumber = sharedCustomer ? sharedCustomer.phoneNumber : localPhoneNumber;
  const setPhoneNumber = sharedCustomer ? sharedCustomer.setPhoneNumber : setLocalPhoneNumber;
  const selectedCustomer = sharedCustomer ? sharedCustomer.selectedCustomer : localSelectedCustomer;
  const setSelectedCustomer = sharedCustomer ? sharedCustomer.setSelectedCustomer : setLocalSelectedCustomer;
  const isSearching = sharedCustomer ? sharedCustomer.isSearching : localIsSearching;
  const newCustomerData = sharedCustomer ? sharedCustomer.newCustomerData : localNewCustomerData;
  const setNewCustomerData = sharedCustomer ? sharedCustomer.setNewCustomerData : setLocalNewCustomerData;
  const pointsToRedeem = sharedCustomer ? sharedCustomer.pointsToRedeem : localPointsToRedeem;
  const setPointsToRedeem = sharedCustomer ? sharedCustomer.setPointsToRedeem : setLocalPointsToRedeem;
  const settings = sharedCustomer?.loyaltySettings || localSettings;

  const [isPopNumber, setIsPopNumber] = useState(false);
  const [popCycle, setPopCycle] = useState(null);
  const [clientType, setClientType] = useState(null); // null | 'regular' | 'corporate'
  const [custCode, setCustCode] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sharedCustomer?.loyaltySettings) {
      api.get('/settings/loyalty').then((res) => setLocalSettings(res.data.data)).catch(console.error);
    }
  }, [sharedCustomer]);

  // Reset editable details only when the active customer changes.
  const [lastCustomer, setLastCustomer] = useState(null);
  if (selectedCustomer !== lastCustomer) {
    setLastCustomer(selectedCustomer);
    setIsPopNumber(Boolean(selectedCustomer?.is_pop));
    setPopCycle(selectedCustomer?.is_pop ? selectedCustomer.pop_cycle || null : null);
    setClientType(selectedCustomer?.client_type || null);
    setCustCode(selectedCustomer?.cust_code || '');
  }

  useEffect(() => {
    if (sharedCustomer) return undefined;
    const searchCustomer = async () => {
      if (localPhoneNumber.length < 9) {
        setLocalSelectedCustomer(null);
        setLocalPointsToRedeem(0);
        setIsPopNumber(false);
        setPopCycle(null);
        setClientType(null);
        setCustCode('');
        return;
      }
      setLocalIsSearching(true);
      try {
        const { data } = await api.get(`/customers/lookup?phone=${localPhoneNumber}`);
        setLocalSelectedCustomer(data.data || null);
        setLocalPointsToRedeem(0);
      } catch {
        setLocalSelectedCustomer(null);
      } finally {
        setLocalIsSearching(false);
      }
    };
    const delayDebounce = setTimeout(searchCustomer, 500);
    return () => clearTimeout(delayDebounce);
  }, [localPhoneNumber, sharedCustomer]);

  const pointValueDZD = settings?.point_to_dzd_value || 1;
  const minPointsRequired = settings?.min_points_to_redeem || 600;
  const customerPoints = parseFloat(selectedCustomer?.available_points || 0);

  const parsedAmount = parseFloat(amount) || 0;
  const parsedDiscount = parseFloat(discountAmount) || 0;
  const manualDiscount = showDiscount ? parsedDiscount : 0;
  const priceAfterManualDiscount = Math.max(0, parsedAmount - manualDiscount);

  const existingCartBaseTotal = cartItems.reduce((sum, it) => sum + Number(it.basePrice || 0), 0);
  const combinedBaseTotal = existingCartBaseTotal + priceAfterManualDiscount;
  const maxPointsForThisSale = Math.min(customerPoints, combinedBaseTotal / pointValueDZD);
  const loyaltyDiscountDZD = parseFloat(pointsToRedeem || 0) * pointValueDZD;
  const finalPrice = Math.max(0, priceAfterManualDiscount - (cartItems.length === 0 ? loyaltyDiscountDZD : 0));
  const combinedFinalTotal = Math.max(0, combinedBaseTotal - loyaltyDiscountDZD);

  const buildCartItem = () => {
    const finalAmount = parseFloat(amount);
    if (!finalAmount || Number.isNaN(finalAmount) || finalAmount <= 0) {
      setError(t('validation.invalid_amount', 'Please enter a valid Storm amount.'));
      return null;
    }
    if (manualDiscount < 0 || manualDiscount > finalAmount) {
      setError(t('validation.discount_exceeds_storm'));
      return null;
    }
    if (phoneNumber.length >= 9 && clientType === 'corporate' && !custCode.trim()) {
      setError(t('validation.corporate_code_required'));
      return null;
    }
    if (isPopNumber && phoneNumber.length >= 9 && !popCycle) {
      setError(t('validation.pop_cycle_required'));
      return null;
    }

    return {
      cartItemId: `storm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: 'storm',
      amount: finalAmount,
      note: note.trim() || '',
      discount_amount: manualDiscount,
      is_sim_swap: isSimSwap,
      is_pop_number: phoneNumber.length >= 9 && isPopNumber,
      pop_cycle: phoneNumber.length >= 9 && isPopNumber ? popCycle : null,
      client_type: phoneNumber.length >= 9 ? clientType : null,
      cust_code: phoneNumber.length >= 9 && clientType === 'corporate' ? custCode.trim() : null,
      title: isSimSwap
        ? (note.trim() ? `SIM Swap: ${note.trim()}` : `SIM Swap (${formatDZD(finalAmount)})`)
        : (note.trim() ? `Storm: ${note.trim()}` : `${t('ledger.storm_bundles', 'Storm / Bundle')} (${formatDZD(finalAmount)})`),
      subtitle: [
        isSimSwap ? 'SIM Swap (-1 SIM stock)' : null,
        isPopNumber && popCycle ? `POP Cycle ${popCycle}` : null,
      ].filter(Boolean).join(' · ') || 'Storm / Recharge',
      originalPrice: finalAmount,
      discountAmount: manualDiscount,
      basePrice: priceAfterManualDiscount,
    };
  };

  const handleAddItemToCart = () => {
    setError('');
    const item = buildCartItem();
    if (!item) return;
    if (phoneNumber.length >= 9) addRecentNumber(phoneNumber);
    if (onAddToCart) {
      onAddToCart(item, { phoneNumber, selectedCustomer, newCustomerData, pointsToRedeem });
      onClose();
    }
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setError('');
    const item = buildCartItem();
    if (!item) return;

    if (onCheckoutWithItem) {
      setLoading(true);
      try {
        if (phoneNumber.length >= 9) addRecentNumber(phoneNumber);
        await onCheckoutWithItem(item, { phoneNumber, selectedCustomer, newCustomerData, pointsToRedeem });
      } catch (err) {
        setError(err.response?.data?.message || err.message || t('common.action_failed'));
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      let finalCustomerId = selectedCustomer?.id || null;

      if (!selectedCustomer && phoneNumber.length >= 9 && (newCustomerData.first_name.trim() || newCustomerData.last_name.trim())) {

        const res = await api.post('/customers', {
          phone_number: phoneNumber,
          first_name: newCustomerData.first_name.trim() || 'Client',
          last_name: newCustomerData.last_name.trim() || 'Client',
          address: newCustomerData.address.trim() || 'Store Walk-in',
          profession: newCustomerData.profession.trim() || 'Client',
          referred_by_phone: newCustomerData.referred_by_phone.trim() || null,
        });
        finalCustomerId = res.data.data.id;
      }

      const res = await api.post('/sales/storm', {
        session_id: sessionId,
        amount: item.amount,
        customer_id: finalCustomerId,
        note: item.note,
        points_redeemed: parseFloat(pointsToRedeem || 0),
        is_pop_number: item.is_pop_number,
        pop_cycle: item.pop_cycle,
        client_type: item.client_type,
        cust_code: item.cust_code,
        discount_amount: item.discount_amount,
        is_sim_swap: item.is_sim_swap,
      });

      addRecentNumber(phoneNumber);
      onComplete(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || t('common.action_failed'));
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-gray-900/50 backdrop-blur-sm text-start">
      <div className="w-full max-w-2xl bg-white border rounded-t-2xl sm:rounded-2xl shadow-2xl font-sans relative flex flex-col max-h-[92dvh] animate-in zoom-in-95 duration-100 overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50/80 rounded-t-2xl">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <Zap className="text-orange-500" /> {t('pos.enter_storm')}
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:bg-gray-200 hover:text-gray-700 rounded-full transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {cartItems.length > 0 && (
          <div className="mx-6 mt-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-900 flex items-center justify-between">
            <span className="font-bold flex items-center gap-1.5">
              <ShoppingCart size={15} className="text-amber-600" />
              {t('cart.active_items_banner', 'Active Client Cart')}: {cartItems.length} {t('cart.items', 'item(s)')} ({formatDZD(existingCartBaseTotal)})
            </span>
            {selectedCustomer && (
              <span className="font-bold text-emerald-700">
                {selectedCustomer.first_name} {selectedCustomer.last_name}
              </span>
            )}
          </div>
        )}

        <div className="p-6 overflow-y-auto custom-scrollbar">
          {error && (
            <div className="p-3 mb-5 text-red-700 bg-red-50 border border-red-200 rounded-lg font-bold text-sm">
              {error}
            </div>
          )}

          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wider">
                  {t('modal.sale_amount')}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setShowDiscount(false);
                    setDiscountAmount('');
                  }}
                  placeholder={t('common.example_amount')}
                  className="w-full px-4 py-3 text-lg font-bold border-2 border-gray-200 rounded-xl focus:outline-none focus:border-orange-500 text-gray-900 transition-colors"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wider">
                  {t('modal.optional_note')}
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t('storm.example_note')}
                  className="w-full px-4 py-3 text-sm border-2 border-gray-200 rounded-xl focus:outline-none focus:border-orange-500 text-gray-900 transition-colors"
                />
              </div>
            </div>

            <div className="pt-1">
              <label
                className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition-all select-none ${
                  isSimSwap
                    ? 'border-red-400 bg-red-50/70 text-red-900 shadow-sm'
                    : 'border-gray-200 bg-gray-50/60 text-gray-800 hover:border-orange-300'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={isSimSwap}
                    onChange={(e) => setIsSimSwap(e.target.checked)}
                    className="h-5 w-5 rounded border-gray-300 text-red-600 focus:ring-red-500 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-black flex items-center gap-1.5">
                      <Cpu size={15} className={isSimSwap ? 'text-red-600' : 'text-gray-500'} />
                      {t('storm.sim_swap', 'SIM Swap')}
                    </div>
                    <p className="text-[11px] font-medium text-gray-500">
                      {t('storm.sim_swap_hint', 'Recorded as Storm and deducts 1 SIM card from your store stock.')}
                    </p>
                  </div>
                </div>
                {isSimSwap && (
                  <span className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[10px] font-black uppercase tracking-wider shrink-0">
                    −1 SIM
                  </span>
                )}
              </label>
            </div>

            <div className="mt-1 pt-3 border-t border-gray-100">
              <label className="flex items-center gap-2 text-sm text-orange-600 cursor-pointer font-bold w-max">
                <input
                  type="checkbox"
                  checked={showDiscount}
                  onChange={(e) => {
                    setShowDiscount(e.target.checked);
                    if (!e.target.checked) setDiscountAmount('');
                  }}
                  className="rounded border-gray-300 text-orange-600 focus:ring-orange-500"
                />
                <Percent size={14} /> {t('modal.apply_discount')}
              </label>
              {showDiscount && (
                <div className="flex items-center gap-3 mt-3">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder={t('modal.discount_placeholder')}
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="block w-full rounded-md border border-gray-300 px-3 py-2 font-bold focus:border-orange-500 outline-none"
                  />
                </div>
              )}
            </div>

            <div className="border-t border-gray-100 my-2"></div>

            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-4">{t('modal.find_customer')}</h3>
              <CustomerSearchInput
                value={phoneNumber}
                onPhoneChange={setPhoneNumber}
                placeholder={t('modal.search_customer_placeholder')}
                focusClass="focus:border-orange-500"
              />

              {phoneNumber.length < 9 && <RecentNumbers filter={phoneNumber} onPick={setPhoneNumber} />}

              {isSearching ? (
                <div className="text-xs text-blue-500 font-bold mt-2 animate-pulse flex items-center gap-1">
                  <RefreshCw size={12} className="animate-spin" /> {t('modal.searching_crm')}
                </div>
              ) : selectedCustomer ? (
                <div className="mt-4 border-2 border-emerald-400 bg-emerald-50/30 rounded-xl p-5 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-emerald-600 font-bold text-lg">
                      <CheckCircle2 size={24} /> {t('modal.customer_found')}
                    </div>
                    {selectedCustomer.stats?.tier && (
                      <span className="bg-white border border-emerald-200 text-emerald-700 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider shadow-sm">
                        {selectedCustomer.stats.tier}
                      </span>
                    )}
                  </div>

                  <div className="flex justify-end -mb-2">
                    <CustomerEditButton
                      customer={selectedCustomer}
                      onSaved={(c) => {
                        setSelectedCustomer((p) => ({ ...p, ...c }));
                        if (c.phone_number && c.phone_number !== phoneNumber) setPhoneNumber(c.phone_number);
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-y-4 gap-x-4 text-sm mb-2">
                    <div>
                      <div className="text-gray-500 flex items-center gap-1.5 mb-1 text-xs">
                        <User size={14} /> {t('modal.name')}
                      </div>
                      <div className="font-bold text-gray-900 text-base">
                        {selectedCustomer.first_name} {selectedCustomer.last_name}
                      </div>
                    </div>
                    <div>
                      <div className="text-gray-500 flex items-center gap-1.5 mb-1 text-xs">
                        <Phone size={14} /> {t('modal.phone')}
                      </div>
                      <div className="font-bold text-gray-900 text-base">{selectedCustomer.phone_number}</div>
                    </div>
                    <div>
                      <div className="text-gray-500 flex items-center gap-1.5 mb-1 text-xs">
                        <MapPin size={14} /> {t('modal.address')}
                      </div>
                      <div className="font-bold text-gray-900">{selectedCustomer.address || '—'}</div>
                    </div>
                    <div>
                      <div className="text-gray-500 flex items-center gap-1.5 mb-1 text-xs">
                        <Briefcase size={14} /> {t('modal.profession')}
                      </div>
                      <div className="font-bold text-gray-900">{selectedCustomer.profession || '—'}</div>
                    </div>
                  </div>

                  <div className="border-t border-emerald-200/60 pt-4">
                    <div className="grid grid-cols-3 gap-4 text-center mb-3">
                      <div>
                        <div className="text-gray-500 text-xs mb-1">{t('ledger.sim_cards')}</div>
                        <div className="font-bold text-gray-900">{selectedCustomer.stats?.sim_count || 0}</div>
                      </div>
                      <div>
                        <div className="text-gray-500 text-xs mb-1">{t('ledger.storm_bundles')}</div>
                        <div className="font-bold text-gray-900">{selectedCustomer.stats?.storm_count || 0}</div>
                      </div>
                      <div>
                        <div className="text-gray-500 text-xs mb-1">{t('ledger.products')}</div>
                        <div className="font-bold text-gray-900">{selectedCustomer.stats?.accessory_count || 0}</div>
                      </div>
                    </div>
                    <div className="text-center text-sm font-medium text-emerald-700">
                      {t('modal.total_spent')}{' '}
                      <span className="font-bold">{formatDZD(selectedCustomer.stats?.total_spent || 0)}</span>
                    </div>
                  </div>
                  <LivePosVisitBanner
                    customer={selectedCustomer}
                    onUpdatedCustomer={(c) => setSelectedCustomer(c)}
                  />
                </div>
              ) : phoneNumber.length >= 9 ? (
                <div className="mt-4 p-5 bg-orange-50 border border-orange-200 rounded-xl shadow-sm space-y-4">
                  <div className="text-[12px] font-black text-orange-800 uppercase tracking-wider flex items-center gap-1.5">
                    <UserPlus size={16} strokeWidth={2.5} /> {t('modal.auto_register')}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 block">
                        {t('modal.first_name')}
                      </label>
                      <input
                        type="text"
                        value={newCustomerData.first_name}
                        onChange={(e) => setNewCustomerData({ ...newCustomerData, first_name: e.target.value })}
                        className="w-full rounded-lg border border-orange-200 p-2.5 text-sm font-bold text-gray-900 outline-none focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 block">
                        {t('modal.last_name')}
                      </label>
                      <input
                        type="text"
                        value={newCustomerData.last_name}
                        onChange={(e) => setNewCustomerData({ ...newCustomerData, last_name: e.target.value })}
                        className="w-full rounded-lg border border-orange-200 p-2.5 text-sm font-bold text-gray-900 outline-none focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 block">
                        {t('modal.address')}{' '}
                        <span className="lowercase text-gray-400 font-medium">{t('modal.optional')}</span>
                      </label>
                      <input
                        type="text"
                        value={newCustomerData.address}
                        onChange={(e) => setNewCustomerData({ ...newCustomerData, address: e.target.value })}
                        className="w-full rounded-lg border border-orange-200 p-2.5 text-sm font-bold text-gray-900 outline-none focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 block">
                        {t('modal.profession')}{' '}
                        <span className="lowercase text-gray-400 font-medium">{t('modal.optional')}</span>
                      </label>
                      <input
                        type="text"
                        value={newCustomerData.profession}
                        onChange={(e) => setNewCustomerData({ ...newCustomerData, profession: e.target.value })}
                        className="w-full rounded-lg border border-orange-200 p-2.5 text-sm font-bold text-gray-900 outline-none focus:border-orange-500"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 block">
                        {t('modal.referred_by')}{' '}
                        <span className="lowercase text-gray-400 font-medium">{t('modal.veteran_phone')}</span>
                      </label>
                      <input
                        type="text"
                        placeholder={t('common.example_phone')}
                        value={newCustomerData.referred_by_phone}
                        onChange={(e) =>
                          setNewCustomerData({ ...newCustomerData, referred_by_phone: e.target.value })
                        }
                        className="w-full rounded-lg border border-orange-200 p-2.5 text-sm font-bold text-gray-900 outline-none focus:border-orange-500"
                      />
                    </div>
                  </div>
                </div>
              ) : phoneNumber.length > 0 ? (
                <div className="text-xs font-bold text-gray-400 mt-2 italic">
                  {t('modal.unregistered_walkin')}
                </div>
              ) : null}

              {selectedCustomer && (
                <div className="bg-gradient-to-br from-indigo-50 to-purple-50 border border-indigo-200 p-4 rounded-xl shadow-inner mt-5">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs font-black uppercase text-indigo-800 flex items-center gap-1">
                      <Award size={14} /> {t('modal.loyalty_balance')}
                    </span>
                    <span className="text-sm font-black text-indigo-600">
                      {Math.floor(customerPoints)} {t('ledger.pts')}
                    </span>
                  </div>

                  {customerPoints >= minPointsRequired ? (
                    <>
                      <div className="flex gap-2 mt-3">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          max={maxPointsForThisSale}
                          value={pointsToRedeem}
                          onChange={(e) => setPointsToRedeem(e.target.value)}
                          className="flex-1 rounded-lg border border-indigo-200 p-2 font-bold text-indigo-900 outline-none focus:border-indigo-500"
                          placeholder={t('modal.points_to_use')}
                        />
                        <button
                          type="button"
                          onClick={() => setPointsToRedeem(Math.floor(maxPointsForThisSale))}
                          className="bg-indigo-600 text-white px-3 rounded-lg text-xs font-bold hover:bg-indigo-700 shadow-sm"
                        >
                          {t('modal.use_max')}
                        </button>
                      </div>
                      {pointsToRedeem > 0 && (
                        <div className="mt-2 text-sm font-black text-green-700 animate-pulse text-end">
                          {t('modal.loyalty_discount')} -{formatDZD(pointsToRedeem * pointValueDZD)}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="mt-3 p-2 bg-white/50 rounded border border-indigo-100 text-xs font-bold text-indigo-500 text-center">
                      {t('modal.requires_points')} {minPointsRequired} {t('modal.unlock_checkout')}
                      {(minPointsRequired - customerPoints).toFixed(2)} {t('modal.points_to_go')}
                    </div>
                  )}
                </div>
              )}
            </div>

            {phoneNumber.length >= 9 && (
              <div className="p-4 border-2 border-amber-200 bg-amber-50 rounded-xl space-y-3">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isPopNumber}
                    onChange={(e) => {
                      setIsPopNumber(e.target.checked);
                      if (!e.target.checked) setPopCycle(null);
                    }}
                    className="mt-0.5 h-5 w-5 rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                  />
                  <span>
                    <span className="flex items-center gap-1.5 font-bold text-amber-900">
                      <Bell size={16} /> {t('storm.pop_number')}
                    </span>
                    <span className="block text-xs font-medium text-amber-800/80 mt-0.5">
                      {t('storm.pop_hint')}
                    </span>
                  </span>
                </label>

                {isPopNumber && (
                  <div>
                    <div className="text-[11px] font-black uppercase tracking-wider text-amber-800 mb-2">
                      {t('storm.choose_cycle')}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[1, 8, 15, 22].map((cycle) => (
                        <label
                          key={cycle}
                          className={`flex items-center justify-center gap-2 py-2.5 rounded-lg border-2 cursor-pointer select-none font-bold text-sm transition-colors ${
                            popCycle === cycle
                              ? 'border-amber-500 bg-white text-amber-700'
                              : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-white'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={popCycle === cycle}
                            onChange={(e) => setPopCycle(e.target.checked ? cycle : null)}
                            className="h-4 w-4 rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                          />
                          {t('storm.cycle')} {cycle}
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {phoneNumber.length >= 9 && (
              <div className="p-4 border-2 border-sky-200 bg-sky-50 rounded-xl space-y-3">
                <div className="text-[11px] font-black uppercase tracking-wider text-sky-800">
                  {t('storm.client_type')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    { key: 'regular', label: t('storm.client_regular'), Icon: User },
                    { key: 'corporate', label: t('storm.client_corporate'), Icon: Building2 },
                  ].map(({ key, label, Icon }) => (
                    <label
                      key={key}
                      className={`flex items-center gap-3 px-4 py-3 rounded-lg border-2 cursor-pointer select-none font-bold text-sm transition-colors ${
                        clientType === key
                          ? 'border-sky-500 bg-white text-sky-800'
                          : 'border-sky-200 bg-sky-50 text-sky-900 hover:bg-white'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={clientType === key}
                        onChange={(e) => {
                          setClientType(e.target.checked ? key : null);
                          if (!(e.target.checked && key === 'corporate')) setCustCode('');
                        }}
                        className="h-4 w-4 rounded border-gray-300 text-sky-600 focus:ring-sky-500"
                      />
                      <Icon size={16} /> {label}
                    </label>
                  ))}
                </div>

                {clientType === 'corporate' && (
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-sky-800 mb-1.5">
                      {t('storm.custcode')} <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={custCode}
                      onChange={(e) => setCustCode(e.target.value)}
                      maxLength={30}
                      placeholder={t('storm.example_custcode')}
                      className="w-full rounded-lg border-2 border-sky-200 bg-white px-3 py-2.5 text-sm font-bold font-mono text-gray-900 outline-none focus:border-sky-500"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="mt-6 flex flex-col items-end pt-5 border-t border-gray-200">
              <div className="text-sm font-bold text-gray-500 mb-1 uppercase tracking-wider">
                {cartItems.length > 0
                  ? `${t('modal.final_total')} (${cartItems.length + 1} ${t('cart.items', 'items')})`
                  : t('modal.final_total')}
              </div>
              <div className="text-4xl font-black text-gray-900">
                {formatDZD(cartItems.length > 0 ? combinedFinalTotal : finalPrice)}
              </div>
            </div>

            <div className="sticky bottom-0 z-10 -mx-6 px-6 py-3 mt-4 bg-white/95 backdrop-blur-sm border-t border-gray-100 shadow-[0_-4px_12px_rgba(0,0,0,0.05)] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {onAddToCart && (
                <button
                  type="button"
                  onClick={handleAddItemToCart}
                  disabled={loading || !amount}
                  className="w-full flex items-center justify-center gap-2 border-2 border-orange-600 text-orange-600 hover:bg-orange-50 disabled:opacity-50 font-bold py-4 rounded-xl transition-colors text-base"
                >
                  <Plus size={20} />
                  {t('cart.add_and_continue', 'Add to Cart (+ Another Item)')}
                </button>
              )}
              <button
                onClick={handleSubmit}
                disabled={loading || !amount}
                className={`w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-bold py-4 rounded-xl shadow-md transition-colors text-base ${
                  !onAddToCart ? 'sm:col-span-2' : ''
                }`}
              >
                {loading ? <RefreshCw size={20} className="animate-spin" /> : <CheckCircle2 size={20} />}
                {loading
                  ? t('modal.recording')
                  : cartItems.length > 0
                  ? `${t('cart.checkout_all', 'Checkout All')} (${cartItems.length + 1}) · ${formatDZD(combinedFinalTotal)}`
                  : `${t('modal.confirm_charge')} ${formatDZD(finalPrice)}`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

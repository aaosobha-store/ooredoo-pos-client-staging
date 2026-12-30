import { useAuth } from '../hooks/useAuth';
import { canUseGlobalFinance } from '../utils/capabilities';
import { visiblePoll } from '../hooks/visiblePoll';
import { useState, useEffect, useMemo, useRef } from 'react';
import api from '../api/axios';
import { useLanguage } from '../context/LanguageContext';
import {
  X, ChevronLeft, Package, Search, Barcode, CheckCircle2,
  AlertTriangle, Award, User, RefreshCw, UserPlus, Phone,
  MapPin, Briefcase, ShieldAlert, ShoppingCart, Plus,
} from 'lucide-react';
import CustomerSearchInput from './CustomerSearchInput';
import { CustomerEditButton } from './CustomerEditModal';
import { LivePosVisitBanner } from './CustomerVisitTrackerModal';

const formatDZD = (n) =>
  new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 0 }).format(n || 0);

const STEPS = ['product', 'checkout'];

export default function AccessorySaleModal({
  sessionId,
  catalog,
  onClose,
  onComplete,
  cartItems = [],
  onAddToCart,
  onCheckoutWithItem,
  sharedCustomer,
}) {
  const { products } = catalog;
  const { user } = useAuth();
  const canDiscount = canUseGlobalFinance(user);
  const { t } = useLanguage();

  const [step, setStep] = useState('product');
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState(null);

  const [discountRequestId, setDiscountRequestId] = useState(null);
  const [discountRequestStatus, setDiscountRequestStatus] = useState('idle'); // idle, pending, approved, rejected
  const [discountAmount, setDiscountAmount] = useState('');

  const [submitting, setSubmitting] = useState(false);

  const [serials, setSerials] = useState([]);
  const [serialId, setSerialId] = useState('');
  const [scanCode, setScanCode] = useState('');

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

  const searchInputRef = useRef(null);

  useEffect(() => {
    if (step !== 'product') return undefined;
    const timer = setTimeout(() => searchInputRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, [step, cartItems.length]);

  useEffect(() => {
    const close = event => {
      if (event.key === 'Escape' && !submitting) { event.preventDefault(); onClose(); }
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [onClose, submitting]);

  useEffect(() => {
    if (!sharedCustomer?.loyaltySettings) {
      api.get('/settings/loyalty').then((res) => setLocalSettings(res.data.data)).catch(console.error);
    }
  }, [sharedCustomer]);

  useEffect(() => {
    let interval;
    if (canDiscount && discountRequestStatus === 'pending' && discountRequestId) {
      interval = visiblePoll(async () => {
        try {
          const res = await api.get(`/discounts/${discountRequestId}/status`);
          if (res.data.data.status !== 'pending') {
            setDiscountRequestStatus(res.data.data.status);
          }
        } catch {
          setDiscountRequestStatus('idle');
          setDiscountRequestId(null);
        }
      });
    }
    return () => interval?.();
  }, [canDiscount, discountRequestStatus, discountRequestId]);

  useEffect(() => {
    if (sharedCustomer) return undefined;
    const searchCustomer = async () => {
      if (localPhoneNumber.length < 9) {
        setLocalSelectedCustomer(null);
        setLocalPointsToRedeem(0);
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

  // Exclude serials already placed in the cart so the same physical IMEI cannot be added twice
  const reservedSerialIds = useMemo(() => {
    return new Set(
      cartItems
        .filter((it) => it.type === 'accessory' && it.serial_id)
        .map((it) => Number(it.serial_id))
    );
  }, [cartItems]);

  const availableSerials = useMemo(() => {
    return serials.filter((s) => !reservedSerialIds.has(Number(s.id)));
  }, [serials, reservedSerialIds]);

  const filteredProducts = useMemo(() => {
    if (!searchQuery.trim()) return products;
    const query = searchQuery.toLowerCase().trim();
    return products.filter(
      (p) => p.name.toLowerCase().includes(query) || (p.barcode && p.barcode.toLowerCase() === query)
    );
  }, [products, searchQuery]);

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const query = searchQuery.trim();
      const exactBarcodeMatch = products.find((p) => p.barcode && p.barcode === query);
      if (exactBarcodeMatch) {
        selectProduct(exactBarcodeMatch);
        return;
      }
      if (filteredProducts.length === 1) selectProduct(filteredProducts[0]);
    }
  };

  const selectProduct = (prod) => {
    setSelectedProduct(prod);
    setStep('checkout');
    setSearchQuery('');
    setError('');
    setDiscountRequestStatus('idle');
    setDiscountRequestId(null);
    setDiscountAmount('');
    setSerials([]);
    setSerialId('');
    setScanCode('');
    if (prod.track_serial) {
      api
        .get('/inventory/serials/available', { params: { product_id: prod.id } })
        .then((r) => setSerials(r.data.data || []))
        .catch(() => setSerials([]));
    }
  };

  const resolveScan = async () => {
    const code = scanCode.trim();
    if (!code) return;
    try {
      const { data } = await api.get('/inventory/serials/resolve', { params: { code } });
      const d = data.data;
      if (d.product_id !== selectedProduct.id) {
        setError(t('inv.device_other_product'));
        return;
      }
      if (d.status !== 'in_stock') {
        setError(`${t('inv.device_not_available')} (${d.status})`);
        return;
      }
      if (reservedSerialIds.has(Number(d.id))) {
        setError(t('cart.device_already_in_cart'));
        return;
      }
      setSerialId(String(d.id));
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || t('inv.device_not_found'));
    }
  };

  const requestAdminDiscount = async () => {
    try {
      setDiscountRequestStatus('pending');
      const res = await api.post('/discounts/request', {
        product_name: selectedProduct.name,
        price: selectedProduct.price,
      });
      setDiscountRequestId(res.data.data.id);
    } catch {
      setError(t('modal.discount_req_failed'));
      setDiscountRequestStatus('idle');
    }
  };

  const parsedDiscount = parseFloat(discountAmount) || 0;
  const originalPrice = selectedProduct ? parseFloat(selectedProduct.price) : 0;
  const pointValueDZD = settings?.point_to_dzd_value || 1;
  const customerPoints = parseFloat(selectedCustomer?.available_points || 0);
  const minPointsRequired = settings?.min_points_to_redeem || 600;

  const manualDiscount = discountRequestStatus === 'approved' ? parsedDiscount : 0;
  const priceAfterManualDiscount = Math.max(0, originalPrice - manualDiscount);
  const existingCartBaseTotal = cartItems.reduce((sum, it) => sum + Number(it.basePrice || 0), 0);
  const combinedBaseTotal = existingCartBaseTotal + priceAfterManualDiscount;
  const maxPointsForThisSale = Math.min(customerPoints, combinedBaseTotal / pointValueDZD);
  const loyaltyDiscountDZD = parseFloat(pointsToRedeem || 0) * pointValueDZD;
  const finalPrice = Math.max(0, priceAfterManualDiscount - (cartItems.length === 0 ? loyaltyDiscountDZD : 0));
  const combinedFinalTotal = Math.max(0, combinedBaseTotal - loyaltyDiscountDZD);

  const buildCartItem = () => {
    if (!selectedProduct) return null;
    if (selectedProduct.track_serial && !serialId) {
      setError(t('inv.select_device'));
      return null;
    }
    const maxDiscountAllowed = Number(selectedProduct.price) - Number(selectedProduct.real_price || 0);
    if (manualDiscount < 0) {
      setError(t('validation.discount_negative'));
      return null;
    }
    if (manualDiscount > maxDiscountAllowed) {
      setError(`Discount too large! Max allowed is ${maxDiscountAllowed} DA.`);
      return null;
    }
    const pickedSerialObj = availableSerials.find((s) => String(s.id) === String(serialId));
    const serialLabel = pickedSerialObj ? pickedSerialObj.imei_1 || pickedSerialObj.serial_number : '';

    return {
      cartItemId: `accessory-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: 'accessory',
      product_id: selectedProduct.id,
      ...(selectedProduct.track_serial ? { serial_id: Number(serialId) } : {}),
      discount_amount: manualDiscount,
      title: selectedProduct.name,
      subtitle: serialLabel ? `IMEI/SN: ${serialLabel}` : selectedProduct.barcode || 'Product / Phone',
      originalPrice,
      discountAmount: manualDiscount,
      basePrice: priceAfterManualDiscount,
    };
  };

  const handleAddItemToCart = () => {
    setError('');
    const item = buildCartItem();
    if (!item) return;
    if (onAddToCart) {
      onAddToCart(item, { phoneNumber, selectedCustomer, newCustomerData, pointsToRedeem });
      onClose();
    }
  };

  const handleConfirmSale = async () => {
    setError('');
    const item = buildCartItem();
    if (!item) return;

    if (onCheckoutWithItem) {
      setSubmitting(true);
      try {
        await onCheckoutWithItem(item, { phoneNumber, selectedCustomer, newCustomerData, pointsToRedeem });
      } catch (err) {
        setError(err.response?.data?.message || err.message || t('common.action_failed'));
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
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

      const res = await api.post('/sales/accessory', {
        session_id: sessionId,
        product_id: selectedProduct.id,
        customer_id: finalCustomerId,
        ...(selectedProduct.track_serial ? { serial_id: Number(serialId) } : {}),
        points_redeemed: parseFloat(pointsToRedeem || 0),
        discount_amount: manualDiscount,
      });
      onComplete?.(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || t('common.action_failed'));
      setSubmitting(false);
    }
  };

  const goBack = () => {
    setError('');
    if (step === 'checkout') {
      setStep('product');
    }
  };

  const stepNumber = STEPS.indexOf(step) + 1;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4 text-start">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full max-w-2xl max-h-[92dvh] flex flex-col animate-in zoom-in-95 duration-100 overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50/80 rounded-t-2xl">
          <div className="flex items-center gap-2">
            {step !== 'product' && (
              <button onClick={goBack} className="p-1 rounded-full hover:bg-gray-200 text-gray-500">
                <ChevronLeft size={18} className="rtl:rotate-180" />
              </button>
            )}
            <h3 className="font-bold text-lg text-gray-900 flex items-center gap-2">
              <Package size={20} className="text-blue-600" /> {t('pos.sell_accessory')}
            </h3>
            <span className="mx-2 text-xs text-gray-500">
              {t('modal.step')} {stepNumber} {t('modal.of')} {STEPS.length}
            </span>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={20} />
          </button>
        </div>

        {cartItems.length > 0 && (
          <div className="mx-4 mt-3 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-900 flex items-center justify-between">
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

        {error && (
          <div className="mx-4 mt-3 rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-700 font-bold flex items-center gap-2">
            <AlertTriangle size={16} /> {error}
          </div>
        )}

        <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">
          {step === 'product' ? (
            <>
              <h4 className="font-semibold text-gray-900 mb-3">{t('modal.scan_search')}</h4>
              <div className="relative mb-6 shadow-sm">
                <div className="absolute inset-y-0 start-0 pl-3 flex items-center pointer-events-none">
                  <Search className="h-5 w-5 text-gray-400 rtl:mr-3" />
                </div>
                <input
                  ref={searchInputRef}
                  aria-label={t('modal.scan_search')}
                  type="text"
                  placeholder={t('modal.search_placeholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  className="block w-full px-10 py-4 border-2 border-blue-100 rounded-xl text-lg focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
                <div className="absolute inset-y-0 end-0 pr-3 flex items-center pointer-events-none">
                  <Barcode className="h-6 w-6 text-blue-300 rtl:ml-3" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredProducts.length === 0 ? (
                  <div className="col-span-full text-center text-gray-500 py-8 italic border-2 border-dashed border-gray-200 rounded-xl">
                    {t('modal.no_products_found')} "{searchQuery}"
                  </div>
                ) : (
                  filteredProducts.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => selectProduct(p)}
                      className="p-4 rounded-xl border-2 border-gray-100 hover:border-blue-400 hover:bg-blue-50 transition-all text-start flex justify-between items-center group"
                    >
                      <div className="overflow-hidden pe-3">
                        <div className="font-bold text-gray-900 truncate" title={p.name}>
                          {p.name}
                        </div>
                        <div className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                          <Barcode size={12} /> {p.barcode || 'N/A'}
                        </div>
                        <div className="text-xs text-gray-600 mt-1">{t('counter.stock')}: {p.stock_quantity ?? '—'}</div>
                      </div>
                      <div className="text-lg font-black text-blue-700 whitespace-nowrap bg-blue-100/50 px-3 py-1 rounded-lg group-hover:bg-blue-200 transition-colors">
                        {formatDZD(p.price)}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </>
          ) : step === 'checkout' ? (
            <div className="space-y-6">
              <div className="rounded-xl border border-gray-200 p-4 bg-gray-50/50">
                <div className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1">
                  {t('modal.selected_product')}
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-gray-900 text-lg">{selectedProduct.name}</div>
                    <div className="text-sm text-gray-500 flex items-center gap-1 mt-1">
                      <Barcode size={14} /> {selectedProduct.barcode || 'N/A'}
                    </div>
                  </div>
                  <div
                    className={`text-2xl font-black ${
                      discountRequestStatus === 'approved' && parsedDiscount > 0
                        ? 'text-gray-400 line-through text-lg'
                        : 'text-blue-700'
                    }`}
                  >
                    {formatDZD(selectedProduct.price)}
                  </div>
                </div>

                {selectedProduct.track_serial && (
                  <div className="mt-3 pt-3 border-t border-gray-200 space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-gray-500">
                      {t('inv.device_to_sell')}
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={scanCode}
                        onChange={(e) => setScanCode(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            resolveScan();
                          }
                        }}
                        placeholder={t('inv.scan_imei')}
                        className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono outline-none"
                      />
                      <button
                        type="button"
                        onClick={resolveScan}
                        className="px-3 py-2 rounded-lg bg-gray-800 text-white text-sm font-bold"
                      >
                        OK
                      </button>
                    </div>
                    <select
                      value={serialId}
                      onChange={(e) => setSerialId(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono outline-none"
                    >
                      <option value="">
                        {availableSerials.length ? t('inv.select_device') : t('inv.no_devices')}
                      </option>
                      {availableSerials.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.imei_1 || s.serial_number}
                          {s.imei_2 ? ` / ${s.imei_2}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="mt-3 pt-3 border-t border-gray-200">
                  {canDiscount && discountRequestStatus === 'idle' && (
                    <button
                      type="button"
                      onClick={requestAdminDiscount}
                      className="flex items-center gap-2 text-sm text-blue-600 hover:text-blue-800 font-bold transition-colors w-max bg-blue-50 px-3 py-2 rounded-lg border border-blue-200"
                    >
                      <ShieldAlert size={16} />{' '}
                      {t('modal.request_discount_permission') || 'discount.request_permission'}
                    </button>
                  )}

                  {discountRequestStatus === 'pending' && (
                    <div className="flex items-center gap-2 text-sm text-amber-600 font-bold animate-pulse bg-amber-50 px-3 py-2 rounded-lg border border-amber-200 w-max">
                      <RefreshCw size={16} className="animate-spin" />{' '}
                      {t('modal.waiting_for_admin') || 'modal.waiting_for_admin'}
                    </div>
                  )}

                  {discountRequestStatus === 'rejected' && (
                    <div className="flex items-center gap-2 text-sm text-red-600 font-bold bg-red-50 px-3 py-2 rounded-lg border border-red-200 w-max">
                      <X size={16} strokeWidth={3} /> {t('modal.discount_denied') || 'modal.discount_denied'}
                    </div>
                  )}

                  {discountRequestStatus === 'approved' && (
                    <div className="space-y-3 animate-in fade-in zoom-in duration-300">
                      <div className="flex items-center gap-2 text-sm text-green-700 font-bold bg-green-50 px-3 py-2 rounded-lg border border-green-200 w-max">
                        <CheckCircle2 size={16} strokeWidth={3} />{' '}
                        {t('modal.discount_approved') || 'modal.discount_approved'}
                      </div>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder={t('modal.discount_placeholder')}
                        value={discountAmount}
                        onChange={(e) => setDiscountAmount(e.target.value)}
                        className="block w-full rounded-md border-2 border-green-300 px-4 py-3 font-bold text-lg text-green-900 focus:border-green-600 outline-none bg-green-50"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t border-gray-100 my-2"></div>

              <div>
                <h3 className="text-lg font-bold text-gray-900 mb-4">{t('modal.find_customer')}</h3>
                <CustomerSearchInput
                  value={phoneNumber}
                  onPhoneChange={setPhoneNumber}
                  placeholder={t('modal.search_customer_placeholder')}
                  focusClass="focus:border-blue-500"
                />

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
                          placeholder="e.g. 055..."
                          value={newCustomerData.referred_by_phone}
                          onChange={(e) =>
                            setNewCustomerData({ ...newCustomerData, referred_by_phone: e.target.value })
                          }
                          className="w-full rounded-lg border border-blue-200 p-2.5 text-sm font-bold text-gray-900 outline-none focus:border-blue-500"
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
                        {(minPointsRequired - customerPoints).toFixed(0)} {t('modal.points_to_go')}
                      </div>
                    )}
                  </div>
                )}
              </div>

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
                    disabled={submitting}
                    className="w-full flex items-center justify-center gap-2 border-2 border-blue-600 text-blue-600 hover:bg-blue-50 disabled:opacity-50 font-bold py-4 rounded-xl transition-colors text-base"
                  >
                    <Plus size={20} />
                    {t('cart.add_and_continue', 'Add to Cart (+ Another Item)')}
                  </button>
                )}
                <button
                  onClick={handleConfirmSale}
                  disabled={submitting}
                  className={`w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold py-4 rounded-xl shadow-md transition-colors text-base ${
                    !onAddToCart ? 'sm:col-span-2' : ''
                  }`}
                >
                  {submitting ? <RefreshCw size={20} className="animate-spin" /> : <CheckCircle2 size={20} />}
                  {submitting
                    ? t('modal.recording')
                    : cartItems.length > 0
                    ? `${t('cart.checkout_all', 'Checkout All')} (${cartItems.length + 1}) · ${formatDZD(combinedFinalTotal)}`
                    : `${t('modal.confirm_charge')} ${formatDZD(finalPrice)}`}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

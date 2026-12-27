import { useState, useMemo, useEffect } from 'react';
import api from '../api/axios';
import CustomerSearchInput from './CustomerSearchInput';
import { CustomerEditButton } from './CustomerEditModal';
import { LivePosVisitBanner } from './CustomerVisitTrackerModal';
import { useLanguage } from '../context/LanguageContext';
import {
  X, ChevronLeft, Smartphone, Tag, CheckCircle2, Award, Percent,
  User, RefreshCw, UserPlus, Phone, MapPin, Briefcase, Layers, ShoppingCart, Plus,
} from 'lucide-react';

const formatDZD = (n) =>
  new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 2 }).format(n || 0);

const STEPS = ['category', 'offer', 'checkout'];

function isInternetOffer(offerName = '', categoryName = '') {
  return /internet/i.test(String(categoryName)) || /internet/i.test(String(offerName));
}

function parseOfferGroup(name = '') {
  const trimmed = String(name).trim();

  const ratioMatch = trimmed.match(/^(.*?)\s*[-–(]*\b(5-1|7-2|9-3|10-2)\)?\s*$/);
  if (ratioMatch && ratioMatch[1].trim()) {
    const [paidStr, freeStr] = ratioMatch[2].split('-');
    const paid = parseInt(paidStr, 10);
    const free = parseInt(freeStr, 10);
    return {
      baseName: ratioMatch[1].trim(),
      multiplier: paid + free,
      explicitPaid: paid,
      explicitFree: free,
      isAdvance: true,
    };
  }

  const multMatch = trimmed.match(/^(.*?)\s*[-–(]*\b[xX×]\s*(\d+)\)?\s*$/);
  if (multMatch && multMatch[1].trim()) {
    return {
      baseName: multMatch[1].trim(),
      multiplier: parseInt(multMatch[2], 10) || 1,
      explicitPaid: null,
      explicitFree: null,
      isAdvance: true,
    };
  }

  return {
    baseName: trimmed,
    multiplier: 1,
    explicitPaid: null,
    explicitFree: null,
    isAdvance: false,
  };
}

function getAdvanceBreakdown(advOffer, baseOffer, multiplier, categoryName = '', t) {
  const isInternet = isInternetOffer(advOffer?.name, categoryName);
  const parsed = parseOfferGroup(advOffer?.name);

  let paid = parsed.explicitPaid;
  let free = parsed.explicitFree;

  if (!paid || !free) {
    if (isInternet) {
      if (multiplier === 12 || multiplier === 10) {
        paid = 10;
        free = 2;
      }
    } else {
      const popPresets = {
        6: { paid: 5, free: 1 },
        9: { paid: 7, free: 2 },
        12: { paid: 9, free: 3 },
      };
      if (popPresets[multiplier]) {
        paid = popPresets[multiplier].paid;
        free = popPresets[multiplier].free;
      }
    }
  }

  if ((!paid || !free) && baseOffer && Number(baseOffer.selling_price) > 0) {
    const ratio = Math.round(Number(advOffer.selling_price) / Number(baseOffer.selling_price));
    if (ratio > 0 && ratio < multiplier) {
      paid = ratio;
      free = multiplier - ratio;
    }
  }

  const unitLabel = isInternet
    ? (t ? t('sim.unit_4_weeks') : '4 weeks')
    : (t ? t('sim.unit_month') : 'month');
  const freeLabel = t ? t('sim.free_label') : 'Free';

  if (paid && free) {
    const totalCycles = paid + free;
    return {
      badge: `${paid}-${free} (X${totalCycles})`,
      title: `${paid} × ${unitLabel}`,
      subtitle: `+ ${free} × ${unitLabel} ${freeLabel}`,
    };
  }

  return {
    badge: `X${multiplier}`,
    title: `${multiplier} × ${unitLabel}`,
    subtitle: 'Advance',
  };
}

export default function SimSaleModal({
  sessionId,
  catalog,
  onClose,
  onComplete,
  cartItems = [],
  onAddToCart,
  onCheckoutWithItem,
  sharedCustomer,
}) {
  const { offers, categories } = catalog;
  const { t } = useLanguage();

  const [step, setStep] = useState('category');
  const [error, setError] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedOffer, setSelectedOffer] = useState(null);

  const [expandedGroupKey, setExpandedGroupKey] = useState(null);
  const [previewAdvanceByGroup, setPreviewAdvanceByGroup] = useState({});

  const [showDiscount, setShowDiscount] = useState(false);
  const [discountAmount, setDiscountAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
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
  const [appInstalled, setAppInstalled] = useState(false);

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

  useEffect(() => {
    if (!sharedCustomer?.loyaltySettings) {
      api.get('/settings/loyalty').then((res) => setLocalSettings(res.data.data)).catch(console.error);
    }
  }, [sharedCustomer]);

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

  const visibleCategories = useMemo(() => {
    const groupSets = new Map();
    for (const o of offers) {
      const { baseName } = parseOfferGroup(o.name);
      const key = baseName.toLowerCase();
      if (!groupSets.has(o.category_id)) groupSets.set(o.category_id, new Set());
      groupSets.get(o.category_id).add(key);
    }
    return categories
      .filter((c) => groupSets.has(c.id))
      .map((c) => ({ ...c, offer_count: groupSets.get(c.id).size }));
  }, [categories, offers]);

  const offersInCategory = useMemo(() => {
    if (!selectedCategory) return [];
    return offers
      .filter((o) => o.category_id === selectedCategory.id)
      .sort((a, b) => Number(a.selling_price) - Number(b.selling_price));
  }, [offers, selectedCategory]);

  const groupedOffers = useMemo(() => {
    const map = new Map();
    const catName = selectedCategory?.name || '';

    for (const offer of offersInCategory) {
      const parsed = parseOfferGroup(offer.name);
      const key = parsed.baseName.toLowerCase();

      if (!map.has(key)) {
        map.set(key, {
          key,
          baseName: parsed.baseName,
          baseOffer: null,
          advances: [],
        });
      }

      const group = map.get(key);
      if (parsed.isAdvance) {
        const internet = isInternetOffer(offer.name, catName);
        if (internet && parsed.multiplier !== 12 && parsed.explicitPaid !== 10) {
          continue;
        }
        group.advances.push({ ...offer, multiplier: parsed.multiplier });
      } else if (!group.baseOffer || Number(offer.selling_price) < Number(group.baseOffer.selling_price)) {
        group.baseOffer = offer;
      }
    }

    const result = [];
    for (const group of map.values()) {
      group.advances.sort(
        (a, b) => a.multiplier - b.multiplier || Number(a.selling_price) - Number(b.selling_price)
      );
      if (!group.baseOffer && group.advances.length > 0) {
        group.baseOffer = group.advances[0];
      }
      result.push(group);
    }

    return result.sort(
      (a, b) => Number(a.baseOffer?.selling_price || 0) - Number(b.baseOffer?.selling_price || 0)
    );
  }, [offersInCategory, selectedCategory]);

  const selectedOfferGroup = useMemo(() => {
    if (!selectedOffer) return null;
    const { baseName } = parseOfferGroup(selectedOffer.name);
    return groupedOffers.find((g) => g.key === baseName.toLowerCase()) || null;
  }, [selectedOffer, groupedOffers]);

  const handlePickOffer = (offer) => {
    setSelectedOffer(offer);
    setStep('checkout');
    setShowDiscount(false);
    setDiscountAmount('');
  };

  const handleToggleGroupAdvance = (group, e) => {
    e.stopPropagation();
    const isCurrentlyOpen = expandedGroupKey === group.key;
    if (isCurrentlyOpen) {
      setExpandedGroupKey(null);
    } else {
      setExpandedGroupKey(group.key);
      if (!previewAdvanceByGroup[group.key] && group.advances.length > 0) {
        setPreviewAdvanceByGroup((prev) => ({ ...prev, [group.key]: group.advances[0] }));
      }
    }
  };

  const parsedDiscount = parseFloat(discountAmount) || 0;
  const originalPrice = selectedOffer ? parseFloat(selectedOffer.selling_price) : 0;
  const pointValueDZD = settings?.point_to_dzd_value || 1;
  const customerPoints = parseFloat(selectedCustomer?.available_points || 0);
  const minPointsRequired = settings?.min_points_to_redeem || 600;

  const manualDiscount = showDiscount ? parsedDiscount : 0;
  const priceAfterManualDiscount = Math.max(0, originalPrice - manualDiscount);
  const existingCartBaseTotal = cartItems.reduce((sum, it) => sum + Number(it.basePrice || 0), 0);
  const combinedBaseTotal = existingCartBaseTotal + priceAfterManualDiscount;
  const maxPointsForThisSale = Math.min(customerPoints, combinedBaseTotal / pointValueDZD);
  const loyaltyDiscountDZD = parseFloat(pointsToRedeem || 0) * pointValueDZD;
  const finalPrice = Math.max(0, priceAfterManualDiscount - (cartItems.length === 0 ? loyaltyDiscountDZD : 0));
  const combinedFinalTotal = Math.max(0, combinedBaseTotal - loyaltyDiscountDZD);

  const buildCartItem = () => {
    if (!selectedOffer) return null;
    const maxDiscountAllowed =
      Number(selectedOffer.selling_price) +
      Number(selectedOffer.commission_points || 0) -
      Number(selectedOffer.real_price || 0);
    if (manualDiscount < 0) {
      setError(t('validation.discount_negative'));
      return null;
    }
    if (manualDiscount > maxDiscountAllowed) {
      setError(`Discount too large! Max allowed is ${maxDiscountAllowed} DA.`);
      return null;
    }
    return {
      cartItemId: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: 'sim',
      offer_id: selectedOffer.id,
      discount_amount: manualDiscount,
      my_ooredoo_app_installed: appInstalled,
      title: selectedOffer.name,
      subtitle: appInstalled ? t('sim.my_ooredoo_app_installed') : selectedCategory?.name || 'SIM Card',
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

  const handleConfirmSale = async (e) => {
    if (e) e.preventDefault();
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

      const res = await api.post('/sales/sim', {
        session_id: sessionId,
        offer_id: selectedOffer.id,
        customer_id: finalCustomerId,
        discount_amount: manualDiscount,
        points_redeemed: parseFloat(pointsToRedeem || 0),
        my_ooredoo_app_installed: appInstalled,
      });
      onComplete?.(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || t('common.action_failed'));
      setSubmitting(false);
    }
  };

  const goBack = () => {
    setError('');
    if (step === 'offer') {
      setExpandedGroupKey(null);
      setStep('category');
    } else if (step === 'checkout') {
      setStep('offer');
      setAppInstalled(false);
    }
  };

  const stepNumber = STEPS.indexOf(step) + 1;
  const isSelectedOfferAdvance = selectedOffer ? parseOfferGroup(selectedOffer.name).isAdvance : false;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4 text-start">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full max-w-2xl max-h-[92dvh] flex flex-col animate-in zoom-in-95 duration-100 overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50/80 rounded-t-2xl">
          <div className="flex items-center gap-2">
            {step !== 'category' && (
              <button onClick={goBack} className="p-1 rounded-full hover:bg-gray-200 text-gray-500">
                <ChevronLeft size={18} className="rtl:rotate-180" />
              </button>
            )}
            <h3 className="font-bold text-lg text-gray-900 flex items-center gap-2">
              <Smartphone size={20} className="text-red-600" /> {t('pos.sell_sim')}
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
          <div className="mx-4 mt-3 rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-700 font-bold">
            {error}
          </div>
        )}

        <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">
          {step === 'category' ? (
            <>
              <h4 className="font-semibold text-gray-900 mb-3">{t('modal.choose_category')}</h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {visibleCategories.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      setSelectedCategory(c);
                      setExpandedGroupKey(null);
                      setStep('offer');
                    }}
                    className="p-4 rounded-xl border-2 border-gray-200 hover:border-red-400 hover:bg-red-50 transition-colors text-start"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <Tag size={18} className="text-red-600" />
                      <span className="text-xs text-gray-500">
                        {c.offer_count} {t('modal.offers')}
                      </span>
                    </div>
                    <div className="font-bold text-gray-900">{c.name}</div>
                  </button>
                ))}
              </div>
            </>
          ) : step === 'offer' ? (
            <>
              <h4 className="font-semibold text-gray-900 mb-1">{selectedCategory?.name}</h4>
              <p className="text-xs text-gray-500 mb-4">{t('modal.pick_offer')}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {groupedOffers.map((group) => {
                  const hasAdvances = group.advances.length > 0;
                  const isAdvanceOpen = expandedGroupKey === group.key;
                  const activeAdvance = previewAdvanceByGroup[group.key] || group.advances[0];
                  const displayedOffer = isAdvanceOpen && activeAdvance ? activeAdvance : group.baseOffer;

                  if (!displayedOffer) return null;

                  const isInternet = isInternetOffer(displayedOffer.name, selectedCategory?.name);
                  const cycleBadgeText = isInternet
                    ? t('sim.cycle_4_weeks', '4 weeks')
                    : t('sim.cycle_1_month', '1 month');

                  return (
                    <div
                      key={group.key}
                      className={`rounded-xl border-2 transition-all p-4 flex flex-col justify-between ${
                        isAdvanceOpen
                          ? 'border-red-500 bg-red-50/30 sm:col-span-2 shadow-sm'
                          : 'border-gray-200 hover:border-red-400 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => handlePickOffer(displayedOffer)}
                          className="flex-1 text-start group"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-extrabold text-base text-gray-900 group-hover:text-red-600 transition-colors">
                              {displayedOffer.name}
                            </span>
                            {hasAdvances && (
                              <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-600">
                                {cycleBadgeText}
                              </span>
                            )}
                            {hasAdvances && !isAdvanceOpen && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-red-600 border border-red-200">
                                <Layers size={10} /> +{group.advances.length}
                              </span>
                            )}
                          </div>
                          <div className="text-2xl font-black text-red-600 mt-1">
                            {formatDZD(displayedOffer.selling_price)}
                          </div>
                          {displayedOffer.commission_amount > 0 && (
                            <div className="text-xs text-gray-500 mt-0.5">
                              {t('manage.cashier_comm', 'Commission')}:{' '}
                              <span className="font-bold text-red-600">
                                {formatDZD(displayedOffer.commission_amount)}
                              </span>
                            </div>
                          )}
                        </button>

                        {hasAdvances && (
                          <div className="flex flex-col items-end gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => handleToggleGroupAdvance(group, e)}
                              className="flex items-center gap-2 text-xs font-bold text-gray-700 select-none"
                              aria-pressed={isAdvanceOpen}
                            >
                              <span>{t('sim.select_advance', 'Select Advance')}</span>
                              <span
                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                                  isAdvanceOpen ? 'bg-red-600' : 'bg-gray-300'
                                }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                    isAdvanceOpen
                                      ? 'translate-x-6 rtl:-translate-x-6'
                                      : 'translate-x-1 rtl:-translate-x-1'
                                  }`}
                                />
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handlePickOffer(displayedOffer)}
                              className="mt-1 rounded-lg bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 text-xs font-bold shadow-sm transition-colors"
                            >
                              {t('sim.activate_offer', 'Select')}
                            </button>
                          </div>
                        )}
                      </div>

                      {hasAdvances && isAdvanceOpen && (
                        <div className="mt-4 pt-3 border-t border-red-200/70 animate-in fade-in duration-150">
                          <div className={`grid grid-cols-1 ${group.advances.length > 1 ? 'sm:grid-cols-3' : 'sm:grid-cols-1'} gap-2.5`}>
                            {group.advances.map((adv) => {
                              const meta = getAdvanceBreakdown(
                                adv,
                                group.baseOffer,
                                adv.multiplier,
                                selectedCategory?.name,
                                t
                              );
                              const isSelected = activeAdvance?.id === adv.id;
                              return (
                                <button
                                  key={adv.id}
                                  type="button"
                                  onClick={() => {
                                    setPreviewAdvanceByGroup((prev) => ({ ...prev, [group.key]: adv }));
                                    handlePickOffer(adv);
                                  }}
                                  className={`relative rounded-xl border-2 p-3 text-start transition-all ${
                                    isSelected
                                      ? 'border-red-600 bg-red-50/80 shadow-sm'
                                      : 'border-gray-200 bg-white hover:border-red-400'
                                  }`}
                                >
                                  <div className="flex items-center justify-between mb-1">
                                    <span className="text-xs font-black uppercase tracking-wider px-2 py-0.5 rounded bg-red-100 text-red-700">
                                      {meta.badge}
                                    </span>
                                    <CheckCircle2
                                      size={16}
                                      className={isSelected ? 'text-red-600' : 'text-gray-300'}
                                    />
                                  </div>
                                  <div className="text-sm font-bold text-gray-900">{meta.title}</div>
                                  <div className="text-xs font-semibold text-red-600">{meta.subtitle}</div>
                                  <div className="mt-2 pt-1.5 border-t border-gray-100 text-base font-black text-gray-900">
                                    {formatDZD(adv.selling_price)}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : step === 'checkout' ? (
            <div className="space-y-6">
              <div className="rounded-xl border border-gray-200 p-4 bg-gray-50/50">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1">
                      {t('modal.selected_offer')}
                    </div>
                    <div className="font-bold text-gray-900 text-lg">{selectedOffer.name}</div>
                  </div>
                  <div
                    className={`text-2xl font-black ${
                      showDiscount && parsedDiscount > 0 ? 'text-gray-400 line-through text-lg' : 'text-red-600'
                    }`}
                  >
                    {formatDZD(selectedOffer.selling_price)}
                  </div>
                </div>

                {selectedOfferGroup && selectedOfferGroup.advances.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-gray-200">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
                        {t('sim.select_advance', 'Select Advance')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (isSelectedOfferAdvance && selectedOfferGroup.baseOffer) {
                            setSelectedOffer(selectedOfferGroup.baseOffer);
                          } else {
                            setSelectedOffer(selectedOfferGroup.advances[0]);
                          }
                        }}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                          isSelectedOfferAdvance ? 'bg-red-600' : 'bg-gray-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            isSelectedOfferAdvance
                              ? 'translate-x-6 rtl:-translate-x-6'
                              : 'translate-x-1 rtl:-translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {isSelectedOfferAdvance && (
                      <div className={`grid ${selectedOfferGroup.advances.length > 1 ? 'grid-cols-3' : 'grid-cols-1'} gap-2 mt-3`}>
                        {selectedOfferGroup.advances.map((adv) => {
                          const meta = getAdvanceBreakdown(
                            adv,
                            selectedOfferGroup.baseOffer,
                            adv.multiplier,
                            selectedCategory?.name,
                            t
                          );
                          const active = selectedOffer.id === adv.id;
                          return (
                            <button
                              key={adv.id}
                              type="button"
                              onClick={() => setSelectedOffer(adv)}
                              className={`rounded-lg border-2 p-2.5 text-center transition-all ${
                                active
                                  ? 'border-red-600 bg-red-50 text-red-700'
                                  : 'border-gray-200 bg-white text-gray-700 hover:border-red-300'
                              }`}
                            >
                              <div className="text-[11px] font-black uppercase text-red-700">{meta.badge}</div>
                              <div className="text-xs font-black mt-0.5">{meta.title}</div>
                              <div className="text-[11px] font-semibold text-red-600">{meta.subtitle}</div>
                              <div className="text-xs font-extrabold text-gray-900 mt-1">
                                {formatDZD(adv.selling_price)}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-3 pt-3 border-t border-gray-200">
                  <label className="flex items-center gap-2 text-sm text-red-600 cursor-pointer font-bold w-max">
                    <input
                      type="checkbox"
                      checked={showDiscount}
                      onChange={(e) => {
                        setShowDiscount(e.target.checked);
                        if (!e.target.checked) setDiscountAmount('');
                      }}
                      className="rounded border-gray-300 text-red-600 focus:ring-red-500"
                    />
                    <Percent size={14} /> {t('modal.apply_discount')}
                  </label>
                  {showDiscount && (
                    <div className="flex items-center gap-3 mt-3">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder={t('modal.discount_placeholder')}
                        value={discountAmount}
                        onChange={(e) => setDiscountAmount(e.target.value)}
                        className="block w-full rounded-md border border-gray-300 px-3 py-2 font-bold focus:border-red-500 outline-none"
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
                  autoFocus={!selectedCustomer && phoneNumber.length < 9}
                  focusClass="focus:border-red-500"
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
                          placeholder={t('common.example_phone')}
                          value={newCustomerData.referred_by_phone}
                          onChange={(e) =>
                            setNewCustomerData({ ...newCustomerData, referred_by_phone: e.target.value })
                          }
                          className="w-full rounded-lg border border-red-200 p-2.5 text-sm font-bold text-gray-900 outline-none focus:border-red-500"
                        />
                      </div>
                    </div>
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

              <label className="flex items-start gap-3 p-4 border-2 border-red-200 bg-red-50 rounded-xl cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={appInstalled}
                  onChange={(e) => setAppInstalled(e.target.checked)}
                  className="mt-0.5 h-5 w-5 rounded border-gray-300 text-red-600 focus:ring-red-500"
                />
                <span>
                  <span className="flex items-center gap-1.5 font-bold text-red-900">
                    <Smartphone size={16} /> {t('sim.my_ooredoo_app_installed')}
                  </span>
                  <span className="block text-xs font-medium text-red-800/80 mt-0.5">
                    {t('sim.my_ooredoo_app_hint')}
                  </span>
                </span>
              </label>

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
                    className="w-full flex items-center justify-center gap-2 border-2 border-red-600 text-red-600 hover:bg-red-50 font-bold py-4 rounded-xl transition-colors text-base"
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

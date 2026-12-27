import { useState, useMemo } from 'react';
import api from '../../api/axios';
import { useAdminData } from '../../context/AdminDataContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  Tags, Plus, Trash2, Pencil, X, AlertTriangle, RefreshCw,
  RotateCcw, Zap, Layers, Smartphone, AlertCircle, Search,
  CheckCircle2, Database, Sparkles
} from 'lucide-react';

/** --- Helpers (Mirrored from SimSaleModal) --- */
function isInternetOffer(offerName = '', categoryName = '') {
  return /internet/i.test(String(categoryName)) || /internet/i.test(String(offerName));
}

function parseOfferGroup(name = '') {
  const trimmed = String(name).trim();
  const ratioMatch = trimmed.match(/^(.*?)\s*[-–(]*\b(5-1|7-2|9-3|10-2)\)?\s*$/);
  if (ratioMatch && ratioMatch[1].trim()) {
    const [paidStr, freeStr] = ratioMatch[2].split('-');
    return {
      baseName: ratioMatch[1].trim(),
      multiplier: parseInt(paidStr, 10) + parseInt(freeStr, 10),
      explicitPaid: parseInt(paidStr, 10),
      explicitFree: parseInt(freeStr, 10),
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
  return { baseName: trimmed, multiplier: 1, explicitPaid: null, explicitFree: null, isAdvance: false };
}

function getAdvanceBreakdown(advOffer, baseOffer, multiplier, categoryName = '') {
  const isInternet = isInternetOffer(advOffer?.name, categoryName);
  const parsed = parseOfferGroup(advOffer?.name);

  let paid = parsed.explicitPaid;
  let free = parsed.explicitFree;

  if (!paid || !free) {
    if (isInternet) {
      if (multiplier === 12 || multiplier === 10) { paid = 10; free = 2; }
    } else {
      const popPresets = { 6: { paid: 5, free: 1 }, 9: { paid: 7, free: 2 }, 12: { paid: 9, free: 3 } };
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

  if (paid && free) return `${paid}-${free} (X${paid + free})`;
  return `X${multiplier}`;
}

const formatDZD = (amount) => new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 0 }).format(amount || 0);
const inputCls = 'w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-white';
const labelCls = 'block text-[10px] font-black text-gray-500 mb-1.5 uppercase tracking-wider';

/** --- Main Component --- */
const EMPTY_LIST = [];

export default function ManageOffers() {
  const { adminData, isPreloading, refreshAdminData } = useAdminData();
  const { t } = useLanguage();
  const offers = adminData.offers || EMPTY_LIST;
  const categories = adminData.offerCategories || EMPTY_LIST;

  const [showInactive, setShowInactive] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [isAdding, setIsAdding] = useState(false);
  const [editingOffer, setEditingOffer] = useState(null);
  const [formData, setFormData] = useState({
    name: '', category_id: '', real_price: '', selling_price: '',
    commission_amount: '50', commission_points: '', low_stock_threshold: '5', sort_order: '0'
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [isEditingCategory, setIsEditingCategory] = useState(false);
  const [categoryNameInput, setCategoryNameInput] = useState('');

  const flash = (type, msg) => {
    if (type === 'error') {
      setError(msg);
      setTimeout(() => setError(''), 5000);
    } else {
      setSuccess(msg);
      setTimeout(() => setSuccess(''), 4000);
    }
  };

  const handleInputChange = (e) => setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSaveCategory = async () => {
    if (!categoryNameInput.trim()) return;
    try {
      if (isAddingCategory) {
        const res = await api.post('/offers/categories', { name: categoryNameInput });
        setFormData({ ...formData, category_id: res.data.data.id });
      } else if (isEditingCategory) {
        await api.put(`/offers/categories/${formData.category_id}`, { name: categoryNameInput });
      }
      setIsAddingCategory(false);
      setIsEditingCategory(false);
      setCategoryNameInput('');
      await refreshAdminData();
      flash('success', 'Category saved.');
    } catch (err) {
      flash('error', err.response?.data?.message || t('common.action_failed'));
    }
  };

  const promptDeleteCategory = async () => {
    if (!window.confirm(t('offers.delete_cat_confirm'))) return;
    try {
      await api.delete(`/offers/categories/${formData.category_id}`);
      setFormData({ ...formData, category_id: '' });
      await refreshAdminData();
      flash('success', 'Category removed.');
    } catch (err) {
      flash('error', err.response?.data?.message || t('common.action_failed'));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');
    try {
      await api.post('/offers', {
        ...formData,
        category_id: Number(formData.category_id),
        real_price: Number(formData.real_price),
        selling_price: Number(formData.selling_price),
        commission_amount: formData.commission_amount !== '' ? Number(formData.commission_amount) : 50,
        commission_points: Number(formData.commission_points) || 0,
        low_stock_threshold: Number(formData.low_stock_threshold),
        sort_order: Number(formData.sort_order),
      });
      setFormData({
        name: '', category_id: '', real_price: '', selling_price: '',
        commission_amount: '50', commission_points: '', low_stock_threshold: '5', sort_order: '0'
      });
      setIsAdding(false);
      await refreshAdminData();
      flash('success', 'Offer created successfully.');
    } catch (err) {
      flash('error', err.response?.data?.message || t('common.action_failed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditSubmit = async (e, updatedData) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');
    try {
      await api.patch(`/offers/${editingOffer.id}`, {
        ...updatedData,
        category_id: Number(updatedData.category_id),
        real_price: Number(updatedData.real_price),
        selling_price: Number(updatedData.selling_price),
        commission_amount: Number(updatedData.commission_amount) || 0,
        commission_points: Number(updatedData.commission_points) || 0,
        low_stock_threshold: Number(updatedData.low_stock_threshold),
        sort_order: Number(updatedData.sort_order),
      });
      setEditingOffer(null);
      await refreshAdminData();
      flash('success', 'Offer updated successfully.');
    } catch (err) {
      flash('error', err.response?.data?.message || t('common.action_failed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleOfferStatus = async (o) => {
    if (o.is_active) {
      if (!window.confirm(`Deactivate ${o.name}?`)) return;
      try {
        await api.delete(`/offers/${o.id}`);
        await refreshAdminData();
        flash('success', `Offer "${o.name}" deactivated.`);
      } catch {
        flash('error', t('common.action_failed'));
      }
    } else {
      try {
        await api.post(`/offers/${o.id}/restore`);
        await refreshAdminData();
        flash('success', `Offer "${o.name}" restored.`);
      } catch {
        flash('error', t('common.action_failed'));
      }
    }
  };

  const stats = useMemo(() => {
    const active = offers.filter((o) => o.is_active);
    let advancesCount = 0;
    active.forEach((o) => {
      if (parseOfferGroup(o.name).isAdvance) advancesCount++;
    });
    return {
      total: offers.length,
      activeBase: active.length - advancesCount,
      advances: advancesCount,
      categories: categories.length,
    };
  }, [offers, categories]);

  const visibleOffers = useMemo(() => {
    let list = showInactive ? offers : offers.filter((o) => o.is_active);
    if (selectedCategory !== 'all') {
      list = list.filter((o) => String(o.category_id) === String(selectedCategory));
    }
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter((o) => o.name.toLowerCase().includes(q));
    }
    return list;
  }, [offers, showInactive, selectedCategory, searchTerm]);

  // Group offers logically by Category -> Base Name -> (Base Offer + Advances)
  const groupedByCategory = useMemo(() => {
    const catMap = new Map();
    categories.forEach((c) => catMap.set(c.id, { ...c, groups: new Map() }));
    catMap.set('uncategorized', { id: 'uncategorized', name: 'Uncategorized', sort_order: 999, groups: new Map() });

    visibleOffers.forEach((offer) => {
      const cat = catMap.get(offer.category_id) || catMap.get('uncategorized');
      const parsed = parseOfferGroup(offer.name);
      const key = parsed.baseName.toLowerCase();

      if (!cat.groups.has(key)) {
        cat.groups.set(key, { key, baseName: parsed.baseName, baseOffer: null, advances: [] });
      }
      const group = cat.groups.get(key);

      if (parsed.isAdvance) {
        group.advances.push({ ...offer, multiplier: parsed.multiplier });
      } else if (!group.baseOffer || Number(offer.selling_price) < Number(group.baseOffer.selling_price)) {
        group.baseOffer = offer;
      }
    });

    const result = [];
    for (const cat of catMap.values()) {
      const groupsArray = Array.from(cat.groups.values())
        .map((g) => {
          g.advances.sort((a, b) => a.multiplier - b.multiplier || Number(a.selling_price) - Number(b.selling_price));
          if (!g.baseOffer && g.advances.length > 0) g.baseOffer = g.advances.shift();
          return g;
        })
        .filter((g) => g.baseOffer);

      groupsArray.sort((a, b) => Number(a.baseOffer?.selling_price || 0) - Number(b.baseOffer?.selling_price || 0));

      if (groupsArray.length > 0) result.push({ ...cat, groups: groupsArray });
    }
    return result.sort((a, b) => a.sort_order - b.sort_order);
  }, [visibleOffers, categories]);

  if (isPreloading) return <div className="p-12 flex justify-center"><RefreshCw className="animate-spin text-blue-600" size={32} /></div>;

  return (
    <div className="space-y-6 pb-12 relative text-start">
      
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2 tracking-tight">
            <Tags className="text-red-600" /> {t('manage.offers_title', 'SIM Offers & Bundles')}
          </h1>
          <p className="text-sm text-gray-500 font-medium mt-1">
            {t('offers.subtitle')}
          </p>
        </div>
        <button
          onClick={() => setIsAdding(!isAdding)}
          className="bg-blue-600 text-white px-5 py-2.5 rounded-xl font-bold hover:bg-blue-700 flex items-center gap-2 shadow-sm transition-all active:scale-95"
        >
          {isAdding ? <X size={18} /> : <Plus size={18} />}
          {isAdding ? t('common.cancel') : t('manage.add_offer', 'New Offer')}
        </button>
      </div>

      {/* FEEDBACK BANNERS */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700 flex items-center gap-2 animate-in fade-in">
          <AlertCircle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-800 flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 size={18} className="shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* KPI DASHBOARD */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('offers.total_configured')}</p>
          <p className="mt-1 text-2xl font-black text-gray-900 flex items-center gap-2">
            <Database size={20} className="text-blue-500" /> {stats.total}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('offers.active_base_plans')}</p>
          <p className="mt-1 text-2xl font-black text-emerald-600 flex items-center gap-2">
            <Smartphone size={20} className="opacity-70" /> {stats.activeBase}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('offers.multi_month')}</p>
          <p className="mt-1 text-2xl font-black text-indigo-600 flex items-center gap-2">
            <Layers size={20} className="opacity-70" /> {stats.advances}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('offers.categories')}</p>
          <p className="mt-1 text-2xl font-black text-purple-600 flex items-center gap-2">
            <Sparkles size={20} className="opacity-70" /> {stats.categories}
          </p>
        </div>
      </div>

      {/* SEARCH & CATEGORY PILLS */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="relative w-full lg:w-80">
          <Search size={18} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t('offers.search_placeholder')}
            className={`${inputCls} pl-10 rtl:pr-10 py-2`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-between lg:justify-end">
          <div className="flex bg-gray-100 p-1 rounded-xl overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap transition-all ${
                selectedCategory === 'all' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              {t('offers.all_categories')}
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCategory(c.id)}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap transition-all ${
                  String(selectedCategory) === String(c.id) ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-gray-600 select-none cursor-pointer bg-gray-50 px-3 py-2 rounded-xl border border-gray-200">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            {t('manage.show_inactive', 'Show Inactive')}
          </label>
        </div>
      </div>

      {/* ADD OFFER FORM */}
      {isAdding && (
        <div className="bg-white p-6 md:p-8 rounded-3xl shadow-xl border border-blue-200 animate-in fade-in zoom-in-95 duration-200">
          <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-6">
            <h2 className="text-xl font-black text-gray-900">{t('manage.reg_new_offer', 'Register New SIM Offer')}</h2>
            <button onClick={() => setIsAdding(false)} className="text-gray-400 hover:text-gray-700 bg-gray-100 p-1.5 rounded-full">
              <X size={20} />
            </button>
          </div>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="md:col-span-2">
              <label className={labelCls}>{t('common.name')} *</label>
              <input
                required
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                className={inputCls}
                placeholder={t('offers.name_placeholder')}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] font-black text-gray-500 uppercase tracking-wider">{t('common.category')} *</label>
                {!isAddingCategory && !isEditingCategory && (
                  <button
                    type="button"
                    onClick={() => { setCategoryNameInput(''); setIsAddingCategory(true); }}
                    className="text-blue-600 hover:text-blue-800 flex items-center gap-1 text-[10px] font-black uppercase"
                  >
                    <Plus size={12} strokeWidth={3} /> New
                  </button>
                )}
              </div>
              {isAddingCategory || isEditingCategory ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={categoryNameInput}
                    onChange={(e) => setCategoryNameInput(e.target.value)}
                    className={inputCls}
                    autoFocus
                  />
                  <button type="button" onClick={handleSaveCategory} className="bg-emerald-600 text-white px-3 py-2.5 rounded-xl font-bold text-sm">
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => { setIsAddingCategory(false); setIsEditingCategory(false); }}
                    className="bg-gray-100 text-gray-700 px-3 py-2.5 rounded-xl text-sm font-bold"
                  >
                    <X size={16} />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <select required name="category_id" value={formData.category_id} onChange={handleInputChange} className={inputCls}>
                    <option value="">-- {t('common.choose', 'Choose')} --</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                  {formData.category_id && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const cat = categories.find((c) => c.id === Number(formData.category_id));
                          setCategoryNameInput(cat?.name || '');
                          setIsEditingCategory(true);
                        }}
                        className="bg-blue-50 hover:bg-blue-100 p-2.5 rounded-xl text-blue-600"
                      >
                        <Pencil size={16} />
                      </button>
                      <button type="button" onClick={promptDeleteCategory} className="bg-red-50 hover:bg-red-100 p-2.5 rounded-xl text-red-600">
                        <Trash2 size={16} />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className={labelCls}>{t('manage.buying_price', 'Buying / Real Cost')} *</label>
              <input required type="number" step="0.01" min="0" name="real_price" value={formData.real_price} onChange={handleInputChange} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>{t('manage.selling_price', 'Customer Selling Price')} *</label>
              <input required type="number" step="0.01" min="0" name="selling_price" value={formData.selling_price} onChange={handleInputChange} className={`${inputCls} font-black text-blue-900 bg-blue-50/40 border-blue-200`} />
            </div>
            <div>
              <label className={labelCls}>{t('manage.cashier_comm', 'Cashier Commission (DZD)')}</label>
              <input required type="number" step="0.01" min="0" name="commission_amount" value={formData.commission_amount} onChange={handleInputChange} className={`${inputCls} font-bold text-emerald-900 bg-emerald-50 border-emerald-200`} />
            </div>
            <div>
              <label className={labelCls}>
                <Zap size={12} className="inline mr-1 text-orange-500" /> {t('manage.commission', 'Ooredoo Dealer Points')}
              </label>
              <input type="number" min="0" name="commission_points" value={formData.commission_points} onChange={handleInputChange} className={`${inputCls} font-bold text-orange-900 bg-orange-50 border-orange-200`} placeholder="0" />
            </div>

            <div className="md:col-span-3 flex justify-end mt-2 pt-5 border-t border-gray-100 gap-3">
              <button type="button" onClick={() => setIsAdding(false)} className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50">
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isAddingCategory || isEditingCategory}
                className="bg-blue-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-blue-700 disabled:opacity-50 transition-all active:scale-95 shadow-sm"
              >
                {isSubmitting ? t('common.saving') : t('common.save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* GROUPED OFFERS VIEW */}
      <div className="space-y-10 mt-4">
        {groupedByCategory.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-3xl border border-gray-200 shadow-sm">
            <AlertCircle className="mx-auto h-12 w-12 text-gray-300 mb-3" />
            <p className="text-gray-500 font-bold">{t('offers.no_match')}</p>
          </div>
        ) : (
          groupedByCategory.map((category) => (
            <div key={category.id} className="space-y-4">
              <h2 className="text-lg font-black text-gray-900 border-b border-gray-200 pb-2.5 flex items-center gap-2 uppercase tracking-wider">
                <Smartphone size={18} className="text-blue-600" /> {category.name}
              </h2>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                {category.groups.map((group) => {
                  const hasAdvances = group.advances.length > 0;
                  const isInternet = isInternetOffer(group.baseOffer.name, category.name);

                  return (
                    <div key={group.key} className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                      
                      {/* Base Offer Card Header */}
                      <div className={`p-6 flex items-start justify-between gap-4 ${!group.baseOffer.is_active ? 'bg-gray-50 opacity-60' : ''}`}>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="text-lg font-black text-gray-900">{group.baseOffer.name}</h3>
                            {!group.baseOffer.is_active && (
                              <span className="px-2 py-0.5 rounded-full bg-gray-200 text-gray-600 text-[10px] font-black uppercase tracking-wider">
                                {t('common.inactive')}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-2">
                            <div className="text-2xl font-black text-red-600">{formatDZD(group.baseOffer.selling_price)}</div>
                            <div className="flex flex-wrap gap-2 text-xs">
                              <span className="text-gray-600 font-medium bg-gray-100 px-2.5 py-1 rounded-lg">
                                Cost: <b className="text-gray-900">{formatDZD(group.baseOffer.real_price)}</b>
                              </span>
                              <span className="text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                                Comm: {formatDZD(group.baseOffer.commission_amount)}
                              </span>
                              {Number(group.baseOffer.commission_points) > 0 && (
                                <span className="text-orange-700 font-bold bg-orange-50 border border-orange-200 px-2.5 py-1 rounded-lg flex items-center gap-1">
                                  <Zap size={12} /> {group.baseOffer.commission_points} pts
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Base Offer Actions */}
                        <div className="flex gap-1.5">
                          <button onClick={() => setEditingOffer(group.baseOffer)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-xl transition-colors">
                            <Pencil size={18} />
                          </button>
                          <button
                            onClick={() => toggleOfferStatus(group.baseOffer)}
                            className={`p-2 rounded-xl transition-colors ${
                              group.baseOffer.is_active ? 'text-orange-500 hover:bg-orange-50' : 'text-emerald-600 hover:bg-emerald-50'
                            }`}
                          >
                            {group.baseOffer.is_active ? <AlertTriangle size={18} /> : <RotateCcw size={18} />}
                          </button>
                        </div>
                      </div>

                      {/* Advances List */}
                      {hasAdvances && (
                        <div className="bg-gray-50/70 border-t border-gray-100 p-5">
                          <div className="flex items-center gap-2 mb-3 px-1 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                            <Layers size={14} className="text-indigo-500" /> {isInternet ? '4-Week Advance Bundles' : 'Multi-Month Advance Bundles'}
                          </div>
                          <div className="grid grid-cols-1 gap-2.5">
                            {group.advances.map((adv) => {
                              const badge = getAdvanceBreakdown(adv, group.baseOffer, adv.multiplier, category.name);
                              return (
                                <div
                                  key={adv.id}
                                  className={`flex items-center justify-between p-3.5 rounded-2xl border border-gray-200 bg-white shadow-sm transition-all ${
                                    !adv.is_active ? 'opacity-60' : 'hover:border-blue-300'
                                  }`}
                                >
                                  <div className="flex items-center gap-3">
                                    <span className="w-20 text-center text-[10px] font-black uppercase tracking-wider px-2 py-1.5 rounded-xl bg-red-50 text-red-700 border border-red-200">
                                      {badge}
                                    </span>
                                    <div>
                                      <div className="font-black text-gray-900 text-sm flex items-center gap-2">
                                        {formatDZD(adv.selling_price)}
                                        {!adv.is_active && <span className="text-[9px] text-gray-400 uppercase tracking-widest">{t('common.inactive')}</span>}
                                      </div>
                                      <div className="text-xs font-medium text-gray-500 flex flex-wrap gap-2 mt-0.5">
                                        <span>{t('offers.cost_label')} <b className="text-gray-700">{formatDZD(adv.real_price)}</b></span>
                                        <span className="text-emerald-700 font-bold">· Comm: {formatDZD(adv.commission_amount)}</span>
                                        {Number(adv.commission_points) > 0 && (
                                          <span className="text-orange-600 font-bold">· {adv.commission_points} Ooredoo pts</span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex gap-1">
                                    <button onClick={() => setEditingOffer(adv)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors">
                                      <Pencil size={16} />
                                    </button>
                                    <button
                                      onClick={() => toggleOfferStatus(adv)}
                                      className={`p-2 rounded-lg transition-colors ${
                                        adv.is_active ? 'text-orange-500 hover:bg-orange-50' : 'text-emerald-600 hover:bg-emerald-50'
                                      }`}
                                    >
                                      {adv.is_active ? <AlertTriangle size={16} /> : <RotateCcw size={16} />}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {editingOffer && (
        <EditOfferModal
          offer={editingOffer}
          categories={categories}
          onClose={() => setEditingOffer(null)}
          onSubmit={handleEditSubmit}
          submitting={isSubmitting}
          t={t}
        />
      )}
    </div>
  );
}

function EditOfferModal({ offer, categories, onClose, onSubmit, submitting, t }) {
  const [formData, setFormData] = useState({
    name: offer.name,
    category_id: offer.category_id,
    real_price: offer.real_price,
    selling_price: offer.selling_price,
    commission_amount: offer.commission_amount,
    commission_points: offer.commission_points,
    low_stock_threshold: offer.low_stock_threshold,
    sort_order: offer.sort_order || '0',
  });
  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm text-start">
      <div className="bg-white rounded-3xl w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 shadow-2xl">
        <div className="p-6 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
          <h3 className="font-black text-xl text-gray-900 flex items-center gap-2">
            <Pencil size={20} className="text-blue-600" /> {t('common.edit')} {offer.name}
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-900 bg-white rounded-full p-1.5 shadow-sm border border-gray-200">
            <X size={20} />
          </button>
        </div>
        <form onSubmit={(e) => onSubmit(e, formData)} className="p-8 grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="md:col-span-2">
            <label className={labelCls}>{t('common.name')} *</label>
            <input required name="name" value={formData.name} onChange={handleChange} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>{t('common.category')} *</label>
            <select required name="category_id" value={formData.category_id} onChange={handleChange} className={inputCls}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>{t('manage.buying_price', 'Buying / Real Cost')} *</label>
            <input required type="number" step="0.01" min="0" name="real_price" value={formData.real_price} onChange={handleChange} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>{t('manage.selling_price', 'Customer Selling Price')} *</label>
            <input required type="number" step="0.01" min="0" name="selling_price" value={formData.selling_price} onChange={handleChange} className={`${inputCls} font-black text-blue-900 bg-blue-50/40 border-blue-200`} />
          </div>
          <div>
            <label className={labelCls}>{t('manage.cashier_comm', 'Cashier Commission (DZD)')}</label>
            <input required type="number" step="0.01" min="0" name="commission_amount" value={formData.commission_amount} onChange={handleChange} className={`${inputCls} font-bold text-emerald-900 bg-emerald-50 border-emerald-200`} />
          </div>
          <div className="md:col-span-2">
            <label className={labelCls}>
              <Zap size={12} className="inline mr-1 text-orange-500" /> {t('manage.commission', 'Ooredoo Dealer Points')}
            </label>
            <input type="number" min="0" name="commission_points" value={formData.commission_points} onChange={handleChange} className={`${inputCls} font-bold text-orange-900 bg-orange-50 border-orange-200`} />
          </div>

          <div className="md:col-span-2 flex justify-end mt-4 pt-5 border-t border-gray-100 gap-3">
            <button type="button" onClick={onClose} className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50">
              {t('common.cancel')}
            </button>
            <button type="submit" disabled={submitting} className="px-8 py-3 text-sm font-bold text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-all active:scale-95 shadow-sm">
              {submitting ? t('common.saving') : t('common.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

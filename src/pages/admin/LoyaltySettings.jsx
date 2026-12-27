import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useContext } from 'react';
import { AuthContext } from '../../context/authState';
import { useLanguage } from '../../context/LanguageContext';
import { useEffectEvent, useState, useEffect } from 'react';
import api from '../../api/axios';
import {
  Award, Smartphone, Package, Zap, Coins, Users, Repeat,
  Crown, Star, Shield, RefreshCw, CheckCircle2, AlertCircle, Save
} from 'lucide-react';

const DEFAULT_SETTINGS = {
  sim_earn_points: 100,
  product_earn_points: 50,
  storm_earn_percent: 1.0,
  point_to_dzd_value: 1,
  min_points_to_redeem: 600,
  visit_bonus_points: 25,
  visit_bonus_min_spend: 500,
  referral_bonus_points: 25,
  tier_bronze: 250,
  tier_silver: 500,
  tier_gold: 750,
  tier_vip: 1000,
  tier_vvip: 1500,
};

const inputCls = 'w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-black text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-white';
const labelCls = 'block text-[10px] font-black text-gray-500 mb-1.5 uppercase tracking-wider';

export default function LoyaltySettings() {
  const { user } = useContext(AuthContext);
  const { t } = useLanguage();
  const [form, setForm] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');


  const fetchSettings = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/settings/loyalty');
      setForm({ ...DEFAULT_SETTINGS, ...(res.data?.data || {}) });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load loyalty settings.');
    } finally {
      setLoading(false);
    }
  };

  const onFetchSettings = useEffectEvent(fetchSettings);
  useEffect(() => scheduleLoad(() => onFetchSettings()), []);
  const setField = (key) => (e) => {
    setSuccess('');
    setForm((prev) => ({ ...prev, [key]: e.target.value === '' ? '' : Number(e.target.value) }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const payload = {};
      for (const [k, v] of Object.entries(form)) {
        const num = Number(v);
        if (!Number.isFinite(num) || num < 0) {
          throw new Error(`Please enter a valid non-negative number for ${k}.`);
        }
        payload[k] = num;
      }

      await api.patch('/settings/loyalty', payload);
      setSuccess(user?.storeId ? 'Store loyalty rules saved.' : 'Default rules saved for new stores.');
      setTimeout(() => setSuccess(''), 4500);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to save loyalty settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-12 flex justify-center">
        <RefreshCw className="animate-spin text-blue-600" size={32} />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12 text-start max-w-5xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-300">
      
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2 tracking-tight">
            <Award className="text-purple-600" /> Loyalty Program Control Center
          </h1>
          <p className="text-sm text-gray-500 font-medium mt-1">
            {user?.storeId ? 'Rules for the selected store.' : 'Default rules for newly created stores.'}
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50 shadow-sm transition-all active:scale-95"
        >
          {saving ? <RefreshCw size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? 'Saving...' : 'Save All Rules'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700 flex items-center gap-2">
          <AlertCircle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 size={18} className="shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        
        {/* 1. BASE EARNING RULES */}
        <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="bg-gray-900 px-6 py-4 flex items-center justify-between">
            <h2 className="text-white font-black text-base flex items-center gap-2">
              <Coins size={18} className="text-amber-400" /> Base Earning Rules (Per Sale)
            </h2>
            <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">{user?.storeId ? 'Selected store' : 'New store defaults'}</span>
          </div>
          <div className="p-6 md:p-8 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-blue-50/40 border border-blue-100 rounded-2xl p-5">
              <label className={labelCls}>
                <Smartphone size={14} className="inline mr-1 text-blue-600" /> Every SIM Card Sold (Pts)
              </label>
              <input
                type="number" min="0" step="1" required
                value={form.sim_earn_points}
                onChange={setField('sim_earn_points')}
                className={inputCls}
              />
              <p className="text-[11px] text-gray-500 font-medium mt-2">
                {t('loyalty.every_sim_hint')}
              </p>
            </div>

            <div className="bg-indigo-50/40 border border-indigo-100 rounded-2xl p-5">
              <label className={labelCls}>
                <Package size={14} className="inline mr-1 text-indigo-600" /> Every Product / Accessory Sold (Pts)
              </label>
              <input
                type="number" min="0" step="1" required
                value={form.product_earn_points}
                onChange={setField('product_earn_points')}
                className={inputCls}
              />
              <p className="text-[11px] text-gray-500 font-medium mt-2">
                {t('loyalty.every_product_hint')}
              </p>
            </div>

            <div className="bg-orange-50/40 border border-orange-100 rounded-2xl p-5">
              <label className={labelCls}>
                <Zap size={14} className="inline mr-1 text-orange-600" /> Storm / Bundle Earn Rate (%)
              </label>
              <input
                type="number" min="0" step="0.1" required
                value={form.storm_earn_percent}
                onChange={setField('storm_earn_percent')}
                className={inputCls}
              />
              <p className="text-[11px] text-gray-500 font-medium mt-2">
                Percentage of Storm DZD amount converted into points (e.g. 1% = 10 pts per 1,000 DZD).
              </p>
            </div>
          </div>
        </div>

        {/* 2. REDEMPTION & BONUS TRIGGERS */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          {/* Redemption */}
          <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-6 md:p-8 space-y-5">
            <h2 className="text-sm font-black text-gray-900 uppercase tracking-widest border-b border-gray-100 pb-3 flex items-center gap-2">
              <Award size={18} className="text-purple-600" /> Point Value & Redemption
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className={labelCls}>{t('loyalty.pt_value')}</label>
                <input
                  type="number" min="0.01" step="0.01" required
                  value={form.point_to_dzd_value}
                  onChange={setField('point_to_dzd_value')}
                  className={inputCls}
                />
                <p className="text-[11px] text-gray-500 font-medium mt-1.5">
                  {t('loyalty.cash_per_pt_hint')}
                </p>
              </div>
              <div>
                <label className={labelCls}>{t('loyalty.min_balance_redeem')}</label>
                <input
                  type="number" min="0" step="1" required
                  value={form.min_points_to_redeem}
                  onChange={setField('min_points_to_redeem')}
                  className={inputCls}
                />
                <p className="text-[11px] text-gray-500 font-medium mt-1.5">
                  {t('loyalty.min_balance_hint')}
                </p>
              </div>
            </div>
          </div>

          {/* Visit & Referral Bonuses */}
          <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-6 md:p-8 space-y-5">
            <h2 className="text-sm font-black text-gray-900 uppercase tracking-widest border-b border-gray-100 pb-3 flex items-center gap-2">
              <Repeat size={18} className="text-emerald-600" /> Visit & Referral Bonuses
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={labelCls}>{t('loyalty.second_visit_bonus')}</label>
                <input
                  type="number" min="0" step="1" required
                  value={form.visit_bonus_points}
                  onChange={setField('visit_bonus_points')}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t('loyalty.visit_min_spend')}</label>
                <input
                  type="number" min="0" step="1" required
                  value={form.visit_bonus_min_spend}
                  onChange={setField('visit_bonus_min_spend')}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>
                  <Users size={12} className="inline mr-1 text-blue-500" /> Referral Bonus (Pts)
                </label>
                <input
                  type="number" min="0" step="1" required
                  value={form.referral_bonus_points}
                  onChange={setField('referral_bonus_points')}
                  className={inputCls}
                />
              </div>
            </div>
            <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl p-3 font-medium">
              The same-month returning visit bonus triggers <b>only on SIM cards and Products</b> (never on Storm top-ups).
            </p>
          </div>
        </div>

        {/* 3. VIP TIER THRESHOLDS */}
        <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-6 md:p-8 space-y-5">
          <div>
            <h2 className="text-sm font-black text-gray-900 uppercase tracking-widest border-b border-gray-100 pb-3 flex items-center gap-2">
              <Crown size={18} className="text-pink-600" /> Lifetime VIP Tier Thresholds (Points)
            </h2>
            <p className="text-xs text-gray-500 font-medium mt-2">
              Customers automatically unlock higher tiers based on their all-time <b>{t('crm.lifetime_points')}</b>.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <div className="p-4 rounded-2xl bg-orange-50/50 border border-orange-200">
              <label className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-orange-800 mb-2">
                <Shield size={14} /> Bronze
              </label>
              <input type="number" min="0" step="1" required value={form.tier_bronze} onChange={setField('tier_bronze')} className={inputCls} />
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-300">
              <label className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-slate-700 mb-2">
                <Shield size={14} /> Silver
              </label>
              <input type="number" min="0" step="1" required value={form.tier_silver} onChange={setField('tier_silver')} className={inputCls} />
            </div>

            <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-300">
              <label className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-800 mb-2">
                <Shield size={14} /> Gold
              </label>
              <input type="number" min="0" step="1" required value={form.tier_gold} onChange={setField('tier_gold')} className={inputCls} />
            </div>

            <div className="p-4 rounded-2xl bg-violet-50 border border-violet-200">
              <label className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-violet-800 mb-2">
                <Star size={14} /> VIP
              </label>
              <input type="number" min="0" step="1" required value={form.tier_vip} onChange={setField('tier_vip')} className={inputCls} />
            </div>

            <div className="p-4 rounded-2xl bg-pink-50 border border-pink-200">
              <label className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-pink-800 mb-2">
                <Crown size={14} /> VVIP
              </label>
              <input type="number" min="0" step="1" required value={form.tier_vvip} onChange={setField('tier_vvip')} className={inputCls} />
            </div>
          </div>
        </div>

      </form>
    </div>
  );
}

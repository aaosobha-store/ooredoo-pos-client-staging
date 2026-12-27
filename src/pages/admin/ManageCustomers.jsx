import { safeCsvCell } from '../../utils/csv';
import { importResult } from '../../utils/importResult';
import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import api from '../../api/axios';
import DateRangePicker from '../../components/DateRangePicker';
import { useAdminData } from '../../context/AdminDataContext';
import { useLanguage } from '../../context/LanguageContext';
import CustomerVisitTrackerModal, {
  RetentionStatusBadge,
} from '../../components/CustomerVisitTrackerModal';
import {
  UsersRound, Plus, Pencil, Trash2, X, Search, RefreshCw,
  Phone, MapPin, Briefcase, User, Smartphone, Zap, CreditCard,
  History, CheckCircle2, AlertCircle, Bell,
  Copy, Award, Crown, Star, Shield, SlidersHorizontal, Download,
  Upload, Activity, Filter, FileText, Footprints, ArrowLeft, Store,
} from 'lucide-react';

const emptyForm = {
  phone_number: '',
  first_name: '',
  last_name: '',
  address: '',
  profession: '',
  notes: '',
  referred_by_phone: '',
};
const formatDZD = (n) =>
  new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 0 }).format(
    n || 0
  );
const formatDate = (s) =>
  s
    ? new Date(s).toLocaleDateString('en-GB', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
      })
    : '—';
const formatDateTime = (s) =>
  s
    ? new Date(s).toLocaleString('en-GB', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';
const inputCls =
  'w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-white';
const labelCls = 'block text-[10px] font-black text-gray-500 mb-1.5 uppercase tracking-wider';

const TierBadge = ({ tier }) => {
  const config = {
    VVIP: {
      color: 'bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white shadow-md border-transparent',
      icon: <Crown size={12} className="text-yellow-300" />,
    },
    VIP: {
      color: 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-md border-transparent',
      icon: <Star size={12} className="text-violet-200" />,
    },
    Gold: {
      color: 'bg-gradient-to-r from-yellow-400 to-amber-500 text-amber-900 shadow-sm border-amber-300',
      icon: <Shield size={12} className="text-amber-800" />,
    },
    Silver: {
      color: 'bg-gradient-to-r from-slate-200 to-gray-300 text-gray-800 shadow-sm border-gray-400',
      icon: <Shield size={12} className="text-gray-600" />,
    },
    Bronze: {
      color: 'bg-gradient-to-r from-orange-200 to-amber-300 text-orange-900 shadow-sm border-orange-400',
      icon: <Shield size={12} className="text-orange-800" />,
    },
    Regular: { color: 'bg-gray-100 text-gray-500 border-gray-200', icon: null },
  };
  const { color, icon } = config[tier] || config.Regular;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${color}`}
    >
      {icon} {tier}
    </span>
  );
};

export default function ManageCustomers() {
  const { adminData } = useAdminData();
  const { t } = useLanguage();
  const offers = adminData?.offers || [];
  const cashiers = (adminData?.users || []).filter((u) => u.role === 'cashier');

  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [purchaseType, setPurchaseType] = useState('all');
  const [retentionFilter, setRetentionFilter] = useState('all');
  const [sortBy, setSortBy] = useState('storm');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [offerFilter, setOfferFilter] = useState('');
  const [cashierFilter, setCashierFilter] = useState('');
  const [tierFilter, setTierFilter] = useState('all');
  const [showFilters, setShowFilters] = useState(false);

  const [popData, setPopData] = useState({ is_reminder_day: false, cycle_due: null, customers: [] });
  const [selectedCycleTab, setSelectedCycleTab] = useState(null);
  const [showPopModal, setShowPopModal] = useState(false);

  const [modal, setModal] = useState(null);
  const [editing, setEditing] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  const [details, setDetails] = useState(null);
  const [historyTab, setHistoryTab] = useState('sim');
  const [historyRows, setHistoryRows] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [showAdjustModal, setShowAdjustModal] = useState(false);

  // 360° Visit Tracker Modal state
  const [visitModalCustomer, setVisitModalCustomer] = useState(null);

  const fileInputRef = useRef(null);

  const fetchPopReminders = useCallback(async () => {
    try {
      const params = selectedCycleTab ? { cycle: selectedCycleTab } : {};
      const r = await api.get('/customers/pop-reminders', { params });
      setPopData(r.data.data);
    } catch {
      /* ignore */
    }
  }, [selectedCycleTab]);

  const fetchCustomers = useCallback(async () => {
    if (fromDate && toDate && fromDate > toDate) return;
    try {
      setLoading(true);
      setError('');
      const params = { limit: 200 };
      if (search.trim()) params.q = search.trim();
      if (purchaseType !== 'all') params.type = purchaseType;
      if (retentionFilter !== 'all') params.retention = retentionFilter;
      if (sortBy !== 'storm') params.sort = sortBy;
      if (fromDate) params.from = fromDate;
      if (toDate) params.to = toDate;
      if (offerFilter) params.offer_id = offerFilter;
      if (cashierFilter) params.created_by = cashierFilter;
      const r = await api.get('/customers', { params });
      setCustomers(r.data.data || []);
    } catch (err) {
      setError(err.response?.data?.message || t('common.action_failed'));
    } finally {
      setLoading(false);
    }
  }, [search, purchaseType, retentionFilter, sortBy, fromDate, toDate, offerFilter, cashierFilter, t]);

  useEffect(() => scheduleLoad(fetchPopReminders), [fetchPopReminders]);
  useEffect(() => {
    const timer = setTimeout(fetchCustomers, 300);
    return () => clearTimeout(timer);
  }, [fetchCustomers]);

  const filteredCustomers = useMemo(() => {
    if (tierFilter === 'all') return customers;
    return customers.filter((c) => c.tier === tierFilter);
  }, [customers, tierFilter]);

  const kpis = useMemo(() => {
    const totalVisits = filteredCustomers.reduce((s, c) => s + (c.visit_count || 0), 0);
    const visitedToday = filteredCustomers.filter((c) => c.days_since_last_visit === 0).length;
    const atRiskCount = filteredCustomers.filter(
      (c) => c.retention_status === 'at_risk' || c.retention_status === 'dormant'
    ).length;
    return {
      total: filteredCustomers.length,
      totalVisits,
      visitedToday,
      atRiskCount,
      totalSims: filteredCustomers.reduce((s, c) => s + (c.sim_count || 0), 0),
      totalStorm: filteredCustomers.reduce((s, c) => s + (c.storm_total || 0), 0),
      totalSpent: filteredCustomers.reduce((s, c) => s + (c.total_spent || 0), 0),
    };
  }, [filteredCustomers]);

  const openCreate = () => {
    setFormData(emptyForm);
    setEditing(null);
    setModal('create');
  };

  const openEdit = (customer) => {
    setFormData({
      phone_number: customer.phone_number || '',
      first_name: customer.first_name || '',
      last_name: customer.last_name || '',
      address: customer.address || '',
      profession: customer.profession || '',
      notes: customer.notes || '',
      referred_by_phone: '',
    });
    setEditing(customer.id);
    setModal('edit');
  };

  const openView = async (customer, initialTab = 'sim') => {
    setEditing(customer.id);
    setDetails(null);
    setHistoryRows([]);
    setHistoryTab(initialTab);
    setModal('view');
    try {
      const r = await api.get(`/customers/${customer.id}`);
      setDetails(r.data.data);
      loadHistory(customer.id, initialTab);
    } catch {
      setError(t('common.action_failed'));
      setModal(null);
    }
  };

  const loadHistory = async (customerId, type) => {
    setHistoryLoading(true);
    setHistoryTab(type);
    try {
      if (type === 'loyalty') {
        const r = await api.get(`/customers/${customerId}/loyalty-ledger`);
        setHistoryRows(r.data.data);
      } else {
        const r = await api.get(`/customers/${customerId}/purchases`, { params: { type } });
        setHistoryRows(r.data.data);
      }
    } catch {
      setError(t('common.action_failed'));
    } finally {
      setHistoryLoading(false);
    }
  };

  const closeModal = () => {
    setModal(null);
    setEditing(null);
    setFormData(emptyForm);
    setDetails(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      if (modal === 'create') {
        await api.post('/customers', formData);
        setSuccess('Customer created successfully.');
      } else if (modal === 'edit') {
        await api.patch(`/customers/${editing}`, formData);
        setSuccess('Customer updated successfully.');
      }
      setTimeout(() => setSuccess(''), 3500);
      closeModal();
      fetchCustomers();
    } catch (err) {
      setError(err.response?.data?.message || 'Save failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (customer) => {
    if (!window.confirm(`Delete "${customer.first_name} ${customer.last_name}"?`)) return;
    try {
      const r = await api.delete(`/customers/${customer.id}`);
      setSuccess(r.data.message);
      setTimeout(() => setSuccess(''), 3500);
      fetchCustomers();
    } catch (err) {
      setError(err.response?.data?.message || 'Delete failed.');
    }
  };

  const exportToExcel = () => {
    if (filteredCustomers.length === 0) return alert(t('common.no_data') || 'No customers to export.');
    const headers = [
      t('modal.first_name') || 'First Name',
      t('modal.last_name') || 'Last Name',
      t('reports.phone') || 'Phone',
      t('manage.customer_tier') || 'Tier',
      'Retention Status',
      'Total Visits',
      'Visits This Month',
      'Last Visit Date',
      'Days Since Last Visit',
      'Last Store',
      'Avg Spend / Visit (DZD)',
      t('modal.profession') || 'Profession',
      t('modal.address') || 'Address',
      'Notes',
      'Cashier',
      t('crm.total_sims') || 'Total SIMs',
      t('crm.storm_volume') || 'Storm (DZD)',
      t('crm.acc_profit') || 'Acc. Profit (DZD)',
      t('crm.total_spent') || 'Total Spent (DZD)',
      t('manage.points_balance') || 'Points',
    ].map(safeCsvCell);
    const separator = ';';
    const csvRows = filteredCustomers.map((c) => {
      const cashierMatch = cashiers.find((u) => u.id === c.created_by);
      const cashierName = cashierMatch ? cashierMatch.full_name || cashierMatch.username : 'System';
      return [
        safeCsvCell(c.first_name),
        safeCsvCell(c.last_name),
        safeCsvCell(c.phone_number),
        safeCsvCell(c.tier || 'Regular'),
        safeCsvCell(c.retention_status || 'new'),
        Number(c.visit_count) || 0,
        Number(c.visits_this_month) || 0,
        safeCsvCell(c.last_visit_at ? formatDate(c.last_visit_at) : ''),
        c.days_since_last_visit ?? '',
        safeCsvCell(c.last_store_name || ''),
        Number(c.avg_spend_per_visit) || 0,
        safeCsvCell(c.profession),
        safeCsvCell(c.address),
        safeCsvCell(c.notes),
        safeCsvCell(cashierName),
        Number(c.sim_count) || 0,
        Number(c.storm_total) || 0,
        Number(c.accessory_profit) || 0,
        Number(c.total_spent) || 0,
        Math.floor(Number(c.available_points) || 0),
      ];
    });
    const csvContent =
      '\uFEFF' + [headers.join(separator), ...csvRows.map((row) => row.join(separator))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Ooredoo_Customers_Visits_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const fileData = new FormData();
    fileData.append('file', file);
    setLoading(true);
    try {
      const res = await api.post('/customers/bulk-upload', fileData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSuccess(res.data.message || 'Customers imported successfully!');
      setTimeout(() => setSuccess(''), 3500);
      fetchCustomers();
    } catch (err) {
      setError(importResult(err.response?.data));
    } finally {
      setLoading(false);
      e.target.value = null;
    }
  };

  return (
    <div className="space-y-6 pb-12 text-start relative">
      {/* HEADER */}
      <div className="flex flex-col xl:flex-row items-start xl:items-center justify-between border-b border-gray-200 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2 tracking-tight">
            <UsersRound className="text-blue-600" /> {t('manage.customers_title', 'Customer CRM & Visit Tracker')}
          </h1>
          <p className="text-sm text-gray-500 font-medium mt-1">
            {t(
              'visits.crm_subtitle',
              'Track customer store visits, visit frequency, retention health, loyalty points, and purchase history.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept=".xlsx, .xls, .csv"
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 rounded-xl bg-white border border-gray-300 px-4 py-2.5 text-sm font-bold text-gray-700 shadow-sm hover:bg-gray-50 transition-colors"
          >
            <Upload size={16} /> <span className="hidden sm:inline">{t('manage.import_excel', 'Import')}</span>
          </button>
          <button
            onClick={exportToExcel}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 rounded-xl bg-white border border-gray-300 px-4 py-2.5 text-sm font-bold text-gray-700 shadow-sm hover:bg-gray-50 transition-colors"
          >
            <Download size={16} /> <span className="hidden sm:inline">{t('manage.export_excel', 'Export')}</span>
          </button>
          <button
            onClick={() => setShowPopModal(true)}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-amber-600 transition-colors"
          >
            <Bell size={16} />{' '}
            <span className="hidden sm:inline">{t('manage.pop_reminders', 'POP Due')}</span>{' '}
            {popData.customers?.length > 0 && `(${popData.customers.length})`}
          </button>
          <button
            onClick={openCreate}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700 transition-all active:scale-95"
          >
            <Plus size={18} /> {t('manage.add_customer', 'Add Customer')}
          </button>
        </div>
      </div>

      {/* DYNAMIC KPI DASHBOARD */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 border-l-4 border-l-blue-500">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
            {t('visits.filtered_customers', 'Filtered Customers')}
          </p>
          <p className="mt-1 text-2xl font-black text-gray-900 flex items-center gap-2">
            <UsersRound size={20} className="text-blue-500 opacity-80" /> {kpis.total.toLocaleString()}
          </p>
        </div>
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 border-l-4 border-l-emerald-500">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
            {t('visits.total_store_visits', 'Total Store Visits')}
          </p>
          <p className="mt-1 text-2xl font-black text-gray-900 flex items-center gap-2">
            <Footprints size={20} className="text-emerald-500 opacity-80" /> {kpis.totalVisits.toLocaleString()}
          </p>
        </div>
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 border-l-4 border-l-teal-500">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
            {t('visits.visited_today_kpi', 'Visited Today')}
          </p>
          <p className="mt-1 text-2xl font-black text-teal-700 flex items-center gap-2">
            <CheckCircle2 size={20} className="text-teal-500 opacity-80" /> {kpis.visitedToday.toLocaleString()}
          </p>
        </div>
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 border-l-4 border-l-amber-500">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
            {t('visits.slipping_dormant_kpi', 'Slipping / Dormant (30d+)')}
          </p>
          <p className="mt-1 text-2xl font-black text-amber-700 flex items-center gap-2">
            <AlertCircle size={20} className="text-amber-500 opacity-80" /> {kpis.atRiskCount.toLocaleString()}
          </p>
        </div>
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 border-l-4 border-l-purple-500 col-span-2 lg:col-span-1">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
            {t('crm.total_spent', 'Global Spent')}
          </p>
          <p className="mt-1 text-2xl font-black text-gray-900 flex items-center gap-2">
            <Activity size={20} className="text-purple-500 opacity-80" /> {formatDZD(kpis.totalSpent)}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700 flex items-center gap-2">
          <AlertCircle size={18} /> {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-bold text-green-700 flex items-center gap-2">
          <CheckCircle2 size={18} /> {success}
        </div>
      )}

      {/* RETENTION & VISIT SEGMENT PILLS + FILTER CONSOLE */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 space-y-4">
        {/* Quick Retention Segment Tabs */}
        <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-gray-100">
          {[
            { key: 'all', label: t('common.all', 'All Clients') },
            { key: 'visited_today', label: t('visits.status_today', 'Visited Today') },
            { key: 'active', label: t('visits.filter_active', 'Active (≤15d)') },
            { key: 'regular', label: t('visits.filter_regular', 'Regular (16-30d)') },
            { key: 'at_risk', label: t('visits.filter_at_risk', 'Slipping / At-Risk (31-60d)') },
            { key: 'dormant', label: t('visits.filter_dormant', 'Dormant / Lost (60d+)') },
          ].map((seg) => (
            <button
              key={seg.key}
              type="button"
              onClick={() => setRetentionFilter(seg.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                retentionFilter === seg.key
                  ? 'bg-gray-900 text-white shadow-sm'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {seg.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="relative w-full md:w-1/2">
            <Search size={18} className="absolute start-4 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder={t('crm.search_placeholder', 'Search by name, phone, or profession...')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${inputCls} pl-11 rtl:pr-11 py-3 bg-gray-50`}
            />
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-xl border border-gray-300 px-3.5 py-3 text-sm font-bold text-gray-700 bg-white outline-none focus:border-blue-500"
            >
              <option value="storm">{t('visits.sort_storm', 'Sort: Top Storm')}</option>
              <option value="visits">{t('visits.sort_visits', 'Sort: Most Visits')}</option>
              <option value="recent_visit">{t('visits.sort_recent', 'Sort: Latest Visit')}</option>
              <option value="at_risk">{t('visits.sort_overdue', 'Sort: Most Overdue')}</option>
              <option value="spent">{t('visits.sort_spent', 'Sort: Highest Spend')}</option>
              <option value="name">{t('visits.sort_name', 'Sort: Name (A-Z)')}</option>
            </select>

            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-bold text-sm transition-colors ${
                showFilters
                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                  : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
              }`}
            >
              <Filter size={16} /> {t('visits.advanced_filters', 'Filters')}
            </button>
          </div>
        </div>

        {showFilters && (
          <div className="pt-4 border-t border-gray-100 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 animate-in fade-in slide-in-from-top-2">
            <div className="lg:col-span-2">
              <label className={labelCls}>Date Range</label>
              <DateRangePicker
                allowEmpty
                range={{ from: fromDate, to: toDate }}
                onRangeChange={(r) => {
                  setFromDate(r.from);
                  setToDate(r.to);
                }}
                labels={{ from: t('reports.from'), to: t('reports.to') }}
              />
            </div>
            <div>
              <label className={labelCls}>Purchase Type</label>
              <select
                value={purchaseType}
                onChange={(e) => {
                  setPurchaseType(e.target.value);
                  setOfferFilter('');
                }}
                className={inputCls}
              >
                <option value="all">{t('common.all')}</option>
                <option value="sim">SIM</option>
                <option value="storm">Storm / Bundle</option>
                <option value="accessory">Accessories</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Customer Tier</label>
              <select
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value)}
                className={`${inputCls} font-bold ${
                  tierFilter !== 'all' ? 'text-purple-700 bg-purple-50 border-purple-200' : ''
                }`}
              >
                <option value="all">-- All Tiers --</option>
                <option value="VVIP">VVIP</option>
                <option value="VIP">VIP</option>
                <option value="Gold">Gold</option>
                <option value="Silver">Silver</option>
                <option value="Bronze">Bronze</option>
                <option value="Regular">Regular</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Created By (Cashier)</label>
              <select
                value={cashierFilter}
                onChange={(e) => setCashierFilter(e.target.value)}
                className={inputCls}
              >
                <option value="">-- All Cashiers --</option>
                {cashiers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name || c.username}
                  </option>
                ))}
              </select>
            </div>
            {purchaseType === 'sim' && (
              <div className="lg:col-span-5 pt-2">
                <label className={labelCls}>Specific SIM Offer</label>
                <select
                  value={offerFilter}
                  onChange={(e) => setOfferFilter(e.target.value)}
                  className={inputCls}
                >
                  <option value="">-- All Offers --</option>
                  {offers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </div>

      {/* DIRECTORY TABLE */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-start table-auto sticky-table min-w-[700px]">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr className="text-[10px] font-black uppercase text-gray-500 tracking-wider">
                <th className="px-3 py-3 text-start">{t('manage.customer_tier', 'Customer')}</th>
                <th className="px-2.5 py-3 text-center bg-emerald-50/30 text-emerald-800">
                  {t('visits.col_visits', 'Visits')}
                </th>
                <th className="px-2.5 py-3 text-start bg-emerald-50/20">
                  {t('visits.last_visit', 'Last Visit & Status')}
                </th>
                <th className="px-2.5 py-3 text-end bg-indigo-50/20 text-indigo-800">
                  {t('visits.avg_basket', 'Avg / Visit')}
                </th>
                <th className="px-2.5 py-3 text-center bg-gray-50/50">{t('crm.total_sims', 'SIMs')}</th>
                <th className="px-2.5 py-3 text-end text-orange-700 bg-orange-50/30">
                  {t('crm.storm_volume', 'Storm Vol')}
                </th>
                <th className="px-2.5 py-3 text-end text-blue-700 bg-blue-50/30">
                  {t('crm.total_spent', 'Total Spent')}
                </th>
                <th className="px-2.5 py-3 text-center text-purple-700 bg-purple-50/30">
                  {t('manage.points_balance', 'Points')}
                </th>
                <th className="px-3 py-3 text-end">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan="9" className="px-4 py-12 text-center">
                    <RefreshCw className="inline animate-spin text-blue-600" />
                  </td>
                </tr>
              ) : filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan="9" className="px-4 py-12 text-center text-gray-500 font-medium">
                    No customers match your criteria.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((c) => (
                  <tr key={c.id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3 mb-1">
                        <button
                          type="button"
                          onClick={() => setVisitModalCustomer(c)}
                          className="font-bold text-gray-900 hover:text-blue-600 text-sm text-start transition-colors"
                        >
                          {c.first_name} {c.last_name}
                        </button>
                        <TierBadge tier={c.tier} />
                      </div>
                      <div className="text-xs text-gray-500 font-mono flex items-center gap-1.5">
                        <Phone size={12} /> {c.phone_number}
                      </div>
                    </td>
                    <td className="px-2.5 py-3 text-center bg-emerald-50/10">
                      <button
                        type="button"
                        onClick={() => setVisitModalCustomer(c)}
                        className="inline-flex flex-col items-center group"
                      >
                        <span className="font-black text-base text-gray-900 group-hover:text-emerald-700">
                          {c.visit_count || 0}
                        </span>
                        {c.visits_this_month > 0 && (
                          <span className="text-[10px] font-bold text-emerald-600">
                            +{c.visits_this_month} {t('visits.this_month_short', 'mo')}
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="px-2.5 py-3 bg-emerald-50/5">
                      <div className="flex flex-col items-start gap-1">
                        <RetentionStatusBadge
                          status={c.retention_status}
                          daysSince={c.days_since_last_visit}
                          t={t}
                        />
                        <div className="text-[11px] text-gray-500 font-medium flex items-center gap-1.5">
                          <span>{formatDate(c.last_visit_at)}</span>
                          {c.last_store_name && (
                            <span className="text-gray-400">· {c.last_store_name}</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-2.5 py-3 text-end font-bold text-indigo-900 bg-indigo-50/10 text-sm">
                      {formatDZD(c.avg_spend_per_visit || 0)}
                    </td>
                    <td className="px-2.5 py-3 text-sm font-bold text-center bg-gray-50/30">
                      {c.sim_count}
                    </td>
                    <td className="px-2.5 py-3 text-end bg-orange-50/10">
                      <div className="font-bold text-gray-900 text-sm">{formatDZD(c.storm_total)}</div>
                    </td>
                    <td className="px-2.5 py-3 text-end font-black text-blue-900 bg-blue-50/10">
                      {formatDZD(c.total_spent)}
                    </td>
                    <td className="px-2.5 py-3 text-center bg-purple-50/10">
                      <span className="font-black text-purple-700 bg-white border border-purple-200 px-3 py-1 rounded-full text-xs shadow-sm">
                        {Math.floor(c.available_points || 0)}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-end">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => setVisitModalCustomer(c)}
                          className="text-emerald-600 hover:bg-emerald-100 p-2 rounded-lg transition-colors"
                          title={t('visits.view_360', '360° Visit Timeline')}
                        >
                          <Footprints size={16} />
                        </button>
                        <button
                          onClick={() => openView(c, 'sim')}
                          className="text-blue-600 hover:bg-blue-100 p-2 rounded-lg transition-colors"
                          title="View Profile"
                        >
                          <History size={16} />
                        </button>
                        <button
                          onClick={() => openEdit(c)}
                          className="text-gray-500 hover:text-gray-900 hover:bg-gray-200 p-2 rounded-lg transition-colors"
                          title="Edit Customer"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          onClick={() => handleDelete(c)}
                          className="text-red-400 hover:text-red-600 hover:bg-red-50 p-2 rounded-lg transition-colors"
                          title="Delete"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {visitModalCustomer && (
        <CustomerVisitTrackerModal
          customerId={visitModalCustomer.id}
          initialCustomer={visitModalCustomer}
          onClose={() => setVisitModalCustomer(null)}
          onUpdatedStats={() => fetchCustomers()}
        />
      )}

      {(modal === 'create' || modal === 'edit') && (
        <FormModal
          mode={modal}
          formData={formData}
          setFormData={setFormData}
          submitting={submitting}
          onSubmit={handleSubmit}
          onClose={closeModal}
          t={t}
        />
      )}
      {modal === 'view' && (
        <ViewModal
          customer={details}
          loading={!details}
          onClose={closeModal}
          onEdit={() => details && openEdit(details)}
          onOpenVisits={() => {
            if (details) setVisitModalCustomer(details);
          }}
          onAdjustPoints={() => setShowAdjustModal(true)}
          historyTab={historyTab}
          historyRows={historyRows}
          historyLoading={historyLoading}
          onChangeTab={(tab) => details && loadHistory(details.id, tab)}
          users={adminData?.users || []}
          t={t}
        />
      )}
      {showAdjustModal && (
        <AdjustPointsModal
          customer={details}
          onClose={() => setShowAdjustModal(false)}
          onSuccess={() => {
            setShowAdjustModal(false);
            openView(details, historyTab);
            fetchCustomers();
          }}
          t={t}
        />
      )}
      {showPopModal && (
        <PopRemindersModal
          popData={popData}
          selectedCycleTab={selectedCycleTab}
          setSelectedCycleTab={setSelectedCycleTab}
          onClose={() => setShowPopModal(false)}
          t={t}
        />
      )}
    </div>
  );
}

function FormModal({ mode, formData, setFormData, submitting, onSubmit, onClose, t }) {
  const setField = (name) => (e) => setFormData((f) => ({ ...f, [name]: e.target.value }));
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-start">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 p-6">
          <h3 className="font-black text-xl text-gray-900 flex items-center gap-2">
            {mode === 'create' ? (
              <Plus size={20} className="text-blue-600" />
            ) : (
              <Pencil size={20} className="text-blue-600" />
            )}
            {mode === 'create' ? t('manage.add_customer', 'Add Customer') : t('common.edit')}
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-900 bg-white border border-gray-200 p-1.5 rounded-full shadow-sm transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={onSubmit} className="p-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="md:col-span-2">
              <Field
                icon={<Phone size={14} className="text-gray-400" />}
                label={t('reports.phone')}
                required
                value={formData.phone_number}
                onChange={setField('phone_number')}
                placeholder="0555..."
              />
            </div>
            <Field
              icon={<User size={14} className="text-gray-400" />}
              label={t('modal.first_name')}
              required
              value={formData.first_name}
              onChange={setField('first_name')}
            />
            <Field
              icon={<User size={14} className="text-gray-400" />}
              label={t('modal.last_name')}
              required
              value={formData.last_name}
              onChange={setField('last_name')}
            />
            <div className="md:col-span-2">
              <Field
                icon={<MapPin size={14} className="text-gray-400" />}
                label={t('modal.address')}
                required
                value={formData.address}
                onChange={setField('address')}
              />
            </div>
            <Field
              icon={<Briefcase size={14} className="text-gray-400" />}
              label={t('modal.profession')}
              required
              value={formData.profession}
              onChange={setField('profession')}
            />
            {mode === 'create' && (
              <Field
                icon={<Phone size={14} className="text-gray-400" />}
                label={t('crm.referred_by_phone')}
                required={false}
                value={formData.referred_by_phone || ''}
                onChange={setField('referred_by_phone')}
                placeholder={t('crm.veteran_phone_placeholder')}
              />
            )}
            <div className="md:col-span-2">
              <label className="flex items-center gap-1.5 text-[10px] font-black text-gray-500 mb-1.5 uppercase tracking-wider">
                <FileText size={14} className="text-gray-400" /> Notes
              </label>
              <textarea
                value={formData.notes || ''}
                onChange={setField('notes')}
                rows={2}
                className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm focus:border-blue-500 outline-none transition-all resize-none"
                placeholder={t('crm.additional_details')}
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 mt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors shadow-sm"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-8 py-3 text-sm font-bold text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-all active:scale-95 shadow-sm flex items-center gap-2"
            >
              {submitting && <RefreshCw size={16} className="animate-spin" />}
              {t('common.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Field({ icon, label, required, value, onChange, placeholder }) {
  return (
    <div>
      <label className="flex items-center gap-1.5 text-[10px] font-black text-gray-500 mb-1.5 uppercase tracking-wider">
        {icon} {label} {required && '*'}
      </label>
      <input
        type="text"
        required={required}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className={inputCls}
      />
    </div>
  );
}

function ViewModal({
  customer,
  loading,
  onClose,
  onEdit,
  onOpenVisits,
  onAdjustPoints,
  historyTab,
  historyRows,
  historyLoading,
  onChangeTab,
  users,
  t,
}) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 text-start">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl max-h-[92dvh] flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-300 overflow-hidden">
        <div className="bg-gray-900 p-8 flex flex-col md:flex-row justify-between items-start gap-6 relative shrink-0">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/4 pointer-events-none"></div>

          <div className="relative z-10 w-full md:w-auto">
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-white flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider mb-4 transition-colors"
            >
              <ArrowLeft size={14} /> Back
            </button>
            {loading || !customer ? (
              <div className="animate-pulse flex gap-4 items-center">
                <div className="h-12 w-48 bg-gray-800 rounded"></div>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-3 flex-wrap mb-2">
                  <h2 className="text-3xl font-black text-white tracking-tight">
                    {customer.first_name} {customer.last_name}
                  </h2>
                  <TierBadge tier={customer.tier || customer.stats?.tier} />
                  <RetentionStatusBadge
                    status={customer.stats?.retention_status}
                    daysSince={customer.stats?.days_since_last_visit}
                    t={t}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-gray-400 font-medium font-mono">
                  <span className="flex items-center gap-1.5">
                    <Phone size={14} className="text-gray-500" /> {customer.phone_number}
                  </span>
                  {customer.stats?.preferred_store_name && (
                    <span className="flex items-center gap-1.5">
                      <Store size={14} className="text-gray-500" /> {customer.stats.preferred_store_name}
                    </span>
                  )}
                </div>
              </>
            )}
          </div>

          {!loading && customer && (
            <div className="relative z-10 flex gap-3 w-full md:w-auto mt-4 md:mt-0">
              <div className="bg-gray-800/50 border border-gray-700/50 rounded-2xl p-4 flex-1 md:flex-none min-w-[110px]">
                <div className="text-[10px] font-black uppercase tracking-wider text-emerald-400 mb-1">
                  {t('visits.total_visits', 'Total Visits')}
                </div>
                <div className="text-3xl font-black text-white">
                  {customer.stats?.visit_count || 0}
                </div>
              </div>
              <div className="bg-gray-800/50 border border-gray-700/50 rounded-2xl p-4 flex-1 md:flex-none min-w-[110px]">
                <div className="text-[10px] font-black uppercase tracking-wider text-indigo-400 mb-1">
                  {t('crm.available_points', 'Avail. Points')}
                </div>
                <div className="text-3xl font-black text-white">
                  {Math.floor(customer.available_points || 0)}
                </div>
              </div>
              <div className="bg-gray-800/50 border border-gray-700/50 rounded-2xl p-4 flex-1 md:flex-none min-w-[110px]">
                <div className="text-[10px] font-black uppercase tracking-wider text-purple-400 mb-1">
                  {t('crm.lifetime_points', 'Lifetime Pts')}
                </div>
                <div className="text-3xl font-black text-white">
                  {Math.floor(customer.lifetime_points || 0)}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="p-6 md:p-8 overflow-y-auto custom-scrollbar bg-gray-50/30 flex-1">
          {loading || !customer ? (
            <div className="flex justify-center py-20">
              <RefreshCw className="animate-spin text-blue-600" size={32} />
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="flex flex-wrap gap-3 text-sm text-gray-700">
                  {customer.profession && (
                    <span className="flex items-center gap-2 bg-white border border-gray-200 px-3 py-1.5 rounded-lg shadow-sm">
                      <Briefcase size={16} className="text-gray-400" />{' '}
                      <span className="font-bold">{customer.profession}</span>
                    </span>
                  )}
                  {customer.address && (
                    <span className="flex items-center gap-2 bg-white border border-gray-200 px-3 py-1.5 rounded-lg shadow-sm">
                      <MapPin size={16} className="text-gray-400" />{' '}
                      <span className="font-bold">{customer.address}</span>
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 w-full md:w-auto">
                  <button
                    onClick={onOpenVisits}
                    className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl font-bold text-xs shadow-sm transition-colors"
                  >
                    <Footprints size={14} /> {t('visits.view_360', '360° Visit Timeline')}
                  </button>
                  <button
                    onClick={onAdjustPoints}
                    className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 px-4 py-2 rounded-xl font-bold text-xs shadow-sm transition-colors"
                  >
                    <SlidersHorizontal size={14} /> {t('manage.adjust_points', 'Adjust Points')}
                  </button>
                  <button
                    onClick={onEdit}
                    className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-xl font-bold text-xs shadow-sm transition-colors"
                  >
                    <Pencil size={14} /> {t('manage.edit_profile', 'Edit Profile')}
                  </button>
                </div>
              </div>

              {customer.notes && (
                <div className="bg-amber-50 border border-amber-100 p-4 rounded-xl text-sm flex gap-3 text-amber-900">
                  <Copy size={18} className="text-amber-500 shrink-0" />
                  <span className="font-medium italic">{customer.notes}</span>
                </div>
              )}

              <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="flex flex-wrap border-b border-gray-100 bg-gray-50/50 px-2 pt-2 custom-scrollbar">
                  <TabBtn
                    active={historyTab === 'sim'}
                    onClick={() => onChangeTab('sim')}
                    icon={<Smartphone size={16} />}
                    label={t('crm.sim_history', 'SIM Sales')}
                  />
                  <TabBtn
                    active={historyTab === 'storm'}
                    onClick={() => onChangeTab('storm')}
                    icon={<Zap size={16} />}
                    label={t('crm.storm_history', 'Storm Activity')}
                  />
                  <TabBtn
                    active={historyTab === 'accessory'}
                    onClick={() => onChangeTab('accessory')}
                    icon={<CreditCard size={16} />}
                    label={t('crm.accessories', 'Accessories')}
                  />
                  <TabBtn
                    active={historyTab === 'loyalty'}
                    onClick={() => onChangeTab('loyalty')}
                    icon={<Award size={16} />}
                    label={t('crm.loyalty_ledger', 'Points Ledger')}
                  />
                </div>
                <div className="p-4">
                  {historyLoading ? (
                    <div className="flex justify-center py-12">
                      <RefreshCw className="animate-spin text-blue-600" />
                    </div>
                  ) : (
                    <HistoryTable type={historyTab} rows={historyRows} t={t} />
                  )}
                </div>
              </div>

              <div className="text-[10px] text-gray-400 font-bold uppercase tracking-wider text-end">
                {t('manage.created_by') || 'Created By'}:{' '}
                {users?.find((u) => u.id === customer.created_by)?.full_name || 'System'}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TabBtn({ active, onClick, icon, label }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 px-5 py-3 text-sm font-bold border-b-2 transition-colors whitespace-nowrap ${
        active
          ? 'border-blue-600 text-blue-700 bg-white rounded-t-xl'
          : 'border-transparent text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-t-xl'
      }`}
    >
      {icon} {label}
    </button>
  );
}

function HistoryTable({ type, rows, t }) {
  const th = 'py-4 px-4 text-[10px] font-black text-gray-500 uppercase tracking-widest';
  if (rows.length === 0) {
    return (
      <div className="text-center py-12 text-gray-500 font-medium">
        {t('crm.no_records_category')}
      </div>
    );
  }

  if (type === 'loyalty') {
    return (
      <div className="w-full overflow-x-auto">
        <table className="w-full text-sm text-left table-auto sticky-table min-w-[700px]">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              <th className={th}>{t('reports.when', 'Date')}</th>
              <th className={th}>{t('reports.description', 'Description')}</th>
              <th className={`${th} text-end`}>{t('crm.points', 'Points')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((r, idx) => (
              <tr key={`${r.id}-${idx}`} className="hover:bg-gray-50 transition-colors">
                <td className="py-3 px-4 text-xs font-medium text-gray-500">
                  {formatDateTime(r.created_at || r.at)}
                </td>
                <td
                  className="py-3 px-4 text-gray-800 font-bold max-w-[300px] truncate"
                  title={r.description || r.label || r.product_name_snapshot}
                >
                  {r.description || r.label || r.product_name_snapshot || '—'}
                </td>
                <td className="py-3 px-4 text-end font-black">
                  {Number(r.points_earned) > 0 && (
                    <div className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded border border-emerald-100">
                      +{Math.floor(r.points_earned)}
                    </div>
                  )}
                  {Number(r.points_redeemed) > 0 && (
                    <div className="inline-flex items-center gap-1 bg-red-50 text-red-700 px-2 py-0.5 rounded border border-red-100">
                      -{Math.floor(r.points_redeemed)}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full text-sm text-left table-auto sticky-table min-w-[700px]">
        <thead className="bg-gray-50 border-b border-gray-100">
          <tr>
            <th className={th}>{t('reports.when', 'Date')}</th>
            <th className={th}>
              {type === 'sim'
                ? t('crm.offer', 'Offer')
                : type === 'storm'
                ? t('crm.note', 'Details')
                : t('crm.product', 'Product')}
            </th>
            <th className={`${th} text-end`}>{t('reports.amount', 'Amount')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map((r) => (
            <tr key={r.id} className="hover:bg-gray-50 transition-colors">
              <td className="py-3 px-4 text-xs font-medium text-gray-500">{formatDateTime(r.at)}</td>
              <td className="py-3 px-4 font-bold text-gray-900 max-w-[300px] truncate">
                {r.label || '—'}
              </td>
              <td className="py-3 px-4 text-end font-black text-gray-900">
                {formatDZD(r.amount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AdjustPointsModal({ customer, onClose, onSuccess, t }) {
  const [points, setPoints] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post(`/customers/${customer.id}/adjust-points`, { points, reason });
      onSuccess();
    } catch {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-start">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95">
        <div className="flex items-center justify-between p-6 border-b border-gray-100 bg-gray-50">
          <h3 className="font-black text-lg text-gray-900 flex items-center gap-2">
            <SlidersHorizontal size={20} className="text-indigo-600" />{' '}
            {t('manage.adjust_points', 'Adjust Points')}
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 bg-white border border-gray-200 p-1.5 rounded-full hover:text-gray-900"
          >
            <X size={20} />
          </button>
        </div>
        <form onSubmit={submit} className="p-6 space-y-6">
          <div className="bg-indigo-50 border border-indigo-100 p-4 rounded-2xl flex justify-between items-center">
            <span className="text-[10px] font-black text-indigo-500 uppercase tracking-wider">
              {t('crm.available_points')}
            </span>
            <span className="text-2xl font-black text-indigo-700">
              {Math.floor(customer.available_points || 0)}
            </span>
          </div>
          <div>
            <label className={labelCls}>{t('reports.amount', 'Amount (Use - to deduct)')}</label>
            <input
              type="number"
              required
              value={points}
              onChange={(e) => setPoints(e.target.value)}
              className={`${inputCls} text-lg font-black`}
              autoFocus
              placeholder={t('crm.pts_adjust_placeholder')}
            />
          </div>
          <div>
            <label className={labelCls}>{t('reports.description', 'Reason')}</label>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className={inputCls}
              placeholder={t('crm.pts_reason_placeholder')}
            />
          </div>
          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 rounded-xl transition-all active:scale-95 disabled:opacity-50 shadow-sm"
            >
              {loading && <RefreshCw size={16} className="animate-spin" />} {t('common.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function PopRemindersModal({ popData, selectedCycleTab, setSelectedCycleTab, onClose, t }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 text-start">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[92dvh] animate-in zoom-in-95">
        <div className="flex items-center justify-between p-6 border-b border-gray-100 bg-amber-50">
          <h3 className="font-black text-xl text-amber-900 flex items-center gap-2">
            <Bell size={24} className="text-amber-600" />{' '}
            {t('manage.pop_reminders', 'Ooredoo POP Renewals')}
          </h3>
          <button
            onClick={onClose}
            className="text-amber-500 hover:text-amber-900 bg-white border border-amber-200 p-1.5 rounded-full shadow-sm"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex bg-gray-50 border-b border-gray-200 px-4 pt-4 gap-2">
          {[1, 8, 15, 22].map((cycle) => (
            <button
              key={cycle}
              onClick={() => setSelectedCycleTab(cycle)}
              className={`px-6 py-3 text-sm font-bold border-b-2 transition-colors rounded-t-xl ${
                selectedCycleTab === cycle || (!selectedCycleTab && popData.cycle_due === cycle)
                  ? 'border-amber-500 text-amber-700 bg-white'
                  : 'border-transparent text-gray-500 hover:text-gray-800 hover:bg-gray-100'
              }`}
            >
              Cycle {cycle}
            </button>
          ))}
        </div>

        <div className="p-6 overflow-y-auto bg-gray-50/30">
          {popData.customers && popData.customers.length > 0 ? (
            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
              <table className="w-full text-sm text-left table-auto sticky-table min-w-[700px]">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr className="text-[10px] font-black uppercase text-gray-500 tracking-wider">
                    <th className="p-4 text-start">{t('debt.customer')}</th>
                    <th className="p-4 text-start">{t('inv.phone')}</th>
                    <th className="p-4 text-start">{t('pop.last_purchase')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {popData.customers.map((c, i) => (
                    <tr key={i} className="hover:bg-amber-50/50 transition-colors">
                      <td className="p-4 font-bold text-gray-900 flex items-center gap-2">
                        {c.first_name} {c.last_name}
                        {c.source === 'storm' && (
                          <span className="rounded-full bg-orange-100 border border-orange-200 px-2 py-0.5 text-[9px] font-black uppercase text-orange-700">
                            Storm
                          </span>
                        )}
                      </td>
                      <td className="p-4 font-mono font-medium text-gray-700">
                        <div className="flex items-center gap-1.5">
                          <Phone size={12} className="text-gray-400" /> {c.phone_number}
                        </div>
                      </td>
                      <td className="p-4 text-gray-500 text-xs font-medium">
                        {formatDate(c.sold_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-16">
              <CheckCircle2 size={48} className="text-gray-300 mx-auto mb-4" />
              <div className="text-gray-500 font-bold text-lg">
                {t('crm.no_pop_renewals')}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import { useState, useEffect } from 'react';
import RouteContent from './RouteContent';
import { useNavigate, NavLink } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../context/LanguageContext';
import {
  LogOut, UserCircle, LayoutDashboard, Users, UsersRound, Tags,
  Package, MonitorDot, Wallet, FileText, HandCoins, Receipt, 
  BarChart3, TrendingUp, History, Activity, Menu, X, Layers, 
  Globe, ShieldAlert, CheckCircle2, Barcode, Printer, Landmark, UserCheck, KeyRound, Truck, ClipboardList, Warehouse, Bell, MessageSquareWarning, Send, AlertTriangle
} from 'lucide-react';
import OfflineBanner from './OfflineBanner';
import CorrectionBanner from './CorrectionBanner';
import { useCorrectionAlerts, notifyCorrectionsChanged } from '../hooks/useCorrectionAlerts';

const formatDZD = (n) => new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 0 }).format(n || 0);

export default function Layout() {
  const { user, isAdmin, isCashier, logout, switchStore } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const navigate = useNavigate();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isLangOpen, setIsLangOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [storeSwitchPending, setStoreSwitchPending] = useState(false);
  const [storeSwitchError, setStoreSwitchError] = useState('');

  const changeStore = async event => {
    setStoreSwitchPending(true);
    setStoreSwitchError('');
    try {
      await switchStore(event.target.value === '' ? null : Number(event.target.value));
    } catch (error) {
      setStoreSwitchError(error.response?.data?.message || t('common.action_failed'));
      setStoreSwitchPending(false);
    }
  };

  // Admin Polling State for Discount Approvals & New Customer Validations
  const [pendingDiscounts, setPendingDiscounts] = useState([]);
  const [validatingCustomerId, setValidatingCustomerId] = useState(null);
  const [resolvingProdReqId, setResolvingProdReqId] = useState(null);

  // Modal state when Admin clicks "Not Valid" to write a note for the cashier
  const [invalidModalCustomer, setInvalidModalCustomer] = useState(null);
  const [invalidNote, setInvalidNote] = useState('');
  const [invalidNoteError, setInvalidNoteError] = useState('');
  const [submittingInvalid, setSubmittingInvalid] = useState(false);

  // Cashier quick correction reply state inside Bell dropdown
  const [cashierReplyText, setCashierReplyText] = useState({});
  const [sendingReplyId, setSendingReplyId] = useState(null);

  const correction = useCorrectionAlerts(isAdmin || isCashier);

  const pendingNewCustomers = correction.pendingNewCustomers || [];
  const pendingCorrectionsList = correction.pendingCorrectionsList || [];
  const pendingProductRequests = correction.pendingProductRequests || [];
  const lowSimStockAlerts = correction.lowSimStockAlerts || [];
  const cashierInvalidCustomers = correction.invalidCustomers || [];
  const myProductRequests = correction.myProductRequests || [];

  const totalAdminNotifications =
    pendingDiscounts.length +
    pendingNewCustomers.length +
    pendingCorrectionsList.length +
    pendingProductRequests.length +
    lowSimStockAlerts.length;
  const totalCashierNotifications = cashierInvalidCustomers.length + myProductRequests.length;
  const totalNotifications = isAdmin ? totalAdminNotifications : totalCashierNotifications;

  const handleResolveProductRequest = async (id, status) => {
    setResolvingProdReqId(id);
    try {
      await api.put(`/advances/product-requests/${id}/resolve`, { status });
      notifyCorrectionsChanged();
    } catch (err) {
      console.error(err);
    } finally {
      setResolvingProdReqId(null);
    }
  };

  const handleValidateNewCustomer = async (customerId, status, note = undefined) => {
    setValidatingCustomerId(customerId);
    try {
      await api.put(`/customer-validation/${customerId}`, {
        status,
        note: note ? String(note).trim() : undefined,
      });
      notifyCorrectionsChanged();
    } catch (err) {
      console.error(err);
    } finally {
      setValidatingCustomerId(null);
    }
  };

  const openNotValidModal = (cust) => {
    setInvalidModalCustomer(cust);
    setInvalidNote('');
    setInvalidNoteError('');
  };

  const submitNotValidModal = async (e) => {
    e.preventDefault();
    if (!invalidModalCustomer) return;
    const trimmed = invalidNote.trim();
    if (!trimmed) {
      setInvalidNoteError('Please enter a note explaining to the cashier why this customer is not valid.');
      return;
    }
    setSubmittingInvalid(true);
    setInvalidNoteError('');
    try {
      await api.put(`/customer-validation/${invalidModalCustomer.id}`, {
        status: 'invalid',
        note: trimmed,
      });
      setInvalidModalCustomer(null);
      setInvalidNote('');
      notifyCorrectionsChanged();
    } catch (err) {
      setInvalidNoteError(err.response?.data?.message || 'Failed to mark customer as not valid.');
    } finally {
      setSubmittingInvalid(false);
    }
  };

  const handleCashierSendCorrection = async (customerId) => {
    const text = String(cashierReplyText[customerId] || '').trim();
    if (!text) return;
    setSendingReplyId(customerId);
    try {
      await api.post('/customer-validation/corrections', {
        customer_id: customerId,
        description: text,
      });
      setCashierReplyText((prev) => ({ ...prev, [customerId]: '' }));
      notifyCorrectionsChanged();
    } catch (err) {
      console.error(err);
    } finally {
      setSendingReplyId(null);
    }
  };

  // Poll every 4 seconds if the user is an Admin
  useEffect(() => {
    let interval;
    if (isAdmin) {
      const fetchDiscounts = async () => {
        try {
          const res = await api.get('/discounts/admin/pending');
          setPendingDiscounts(res.data.data || []);
      } catch {
        // Keep the last successful count during a temporary outage.
      }
      };
      fetchDiscounts();
      interval = setInterval(fetchDiscounts, 4000);
    }
    return () => clearInterval(interval);
  }, [isAdmin]);

  const handleResolveDiscount = async (id, status) => {
    try {
      await api.post(`/discounts/${id}/resolve`, { status });
      setPendingDiscounts((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      console.error(err);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const closeSidebar = () => setIsSidebarOpen(false);

  const navLinkClass = ({ isActive }) =>
    `flex items-center gap-3 px-4 py-3 text-sm font-medium transition-colors rounded-lg mx-3 mb-1 ${
      isActive 
        ? 'bg-red-50 text-red-600' 
        : 'text-gray-600 hover:text-red-600 hover:bg-gray-50'
    }`;

  const LANG_OPTIONS = [
    { code: 'en', label: 'English' },
    { code: 'fr', label: 'Français' },
    { code: 'ar', label: 'العربية' }
  ];

  return (
    <div className="flex flex-col h-dvh w-full max-w-full overflow-x-hidden bg-gray-100">
      <OfflineBanner />

      {/* Top Header Bar */}
      <header className="bg-red-600 text-white shadow-md z-30">
        <div className="w-full px-3 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            
            <div className="flex items-center gap-3 sm:gap-4">
              <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="md:hidden p-2 hover:bg-red-700 rounded-md transition-colors">
                {isSidebarOpen ? <X size={24} /> : <Menu size={24} />}
              </button>
              <div className="flex items-center gap-2 font-extrabold tracking-wider text-lg sm:text-xl">
                <div className="h-8 w-8 rounded-full bg-white flex items-center justify-center shadow-inner">
                  <span className="text-red-600 text-lg">O</span>
                </div>
                <span className="hidden sm:inline">OOREDOO POS</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-4">
              
              {/* Language Switcher */}
              <div className="relative">
                <button
                  onClick={() => { setIsLangOpen(!isLangOpen); setIsNotifOpen(false); }}
                  className="flex items-center gap-2 bg-black/20 hover:bg-black/30 px-3 py-1.5 rounded-lg border border-white/10 shadow-sm transition-colors text-white"
                >
                  <Globe size={16} className="text-red-100" />
                  <span className="text-sm font-bold uppercase">{language}</span>
                </button>

                {isLangOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setIsLangOpen(false)}></div>
                    <div className="absolute right-0 rtl:left-0 rtl:right-auto mt-2 w-36 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden z-50 py-1 animate-in fade-in zoom-in-95 duration-100">
                      {LANG_OPTIONS.map((lang) => (
                        <button
                          key={lang.code}
                          onClick={() => { setLanguage(lang.code); setIsLangOpen(false); }}
                          className={`w-full text-start px-4 py-2.5 text-sm font-bold transition-colors ${
                            language === lang.code 
                              ? 'bg-red-50 text-red-600 border-s-4 border-red-600' 
                              : 'text-gray-700 hover:bg-gray-100 hover:text-black border-s-4 border-transparent'
                          }`}
                        >
                          {lang.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* User Profile Pill */}
              {(user?.isSuperuser ? user?.memberships?.length > 0 : user?.memberships?.length > 1) ? (
                <div>
                  <select aria-label={t('layout.active_store')} value={user.storeId ?? ''}
                    disabled={storeSwitchPending} onChange={changeStore}
                    className="max-w-40 rounded bg-red-700 px-2 py-1 text-sm text-white">
                    {user.isSuperuser && <option value="">{t('layout.all_stores')}</option>}
                    {user.memberships.map(store => <option key={store.id} value={store.id}>{store.name}</option>)}
                  </select>
                  {storeSwitchError && <div role="alert" className="text-xs text-white">{storeSwitchError}</div>}
                </div>
              ) : user?.storeName && <span className="text-sm">{user.storeName}</span>}
              <div className="flex items-center gap-2 text-sm font-medium bg-red-700 px-3 py-1.5 rounded-full border border-red-500 shadow-sm">
                <UserCircle size={18} className="hidden sm:block" />
                <span className="max-w-[100px] sm:max-w-none truncate">{user?.fullName}</span>
                <span className="bg-red-500 px-2 py-0.5 rounded text-xs uppercase tracking-wider ms-1 text-white">
                  {user?.role === 'admin' ? t('layout.role_admin') : user?.role === 'cashier' ? t('layout.role_cashier') : user?.role}
                </span>
              </div>

              {/* Notification Bell (Next to Logout for both Admin and Cashier) */}
              {(isAdmin || isCashier) && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => { setIsNotifOpen(!isNotifOpen); setIsLangOpen(false); }}
                    className="relative flex items-center justify-center p-2 rounded-full bg-black/20 hover:bg-black/30 border border-white/10 transition-colors text-white shadow-sm"
                    title={t('layout.notifications')}
                  >
                    <Bell size={19} />
                    {totalNotifications > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-amber-400 text-gray-950 text-[11px] font-black flex items-center justify-center shadow ring-2 ring-red-600">
                        {totalNotifications}
                      </span>
                    )}
                  </button>

                  {isNotifOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setIsNotifOpen(false)}></div>
                      <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:rtl:left-0 sm:rtl:right-auto sm:mt-2 sm:w-96 max-h-[80dvh] flex flex-col bg-white text-gray-900 rounded-2xl shadow-2xl border border-gray-200 overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-150 text-start">
                        <div className="px-4 py-3 bg-gray-900 text-white flex items-center justify-between">
                          <div className="flex items-center gap-2 font-black text-sm">
                            <Bell size={16} className="text-amber-400" />
                            <span>{t('layout.notifications')}</span>
                            <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs font-bold">
                              {totalNotifications}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setIsNotifOpen(false);
                              navigate(isAdmin ? '/admin/customer-validation' : '/cashier/customers?correction=1');
                            }}
                            className="text-[11px] font-bold text-blue-300 hover:text-white underline"
                          >
                            {t('common.view_all')}
                          </button>
                        </div>

                        <div className="max-h-[75vh] overflow-y-auto divide-y divide-gray-100">
                          {isAdmin ? (
                            totalAdminNotifications === 0 ? (
                              <div className="p-8 text-center text-gray-400 text-sm font-medium">
                                {t('layout.no_admin_notifs')}
                              </div>
                            ) : (
                              <>
                                {/* 0. Low Physical SIM Stock Alert (< 150 SIM cards) */}
                                {lowSimStockAlerts.map((simAlert) => (
                                  <div key={`sim-low-${simAlert.id}`} className="p-4 bg-red-50/70 hover:bg-red-50 transition-colors">
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                      <div className="flex items-center gap-1.5 text-red-700 font-black text-xs uppercase tracking-wider">
                                        <AlertTriangle size={15} className="animate-pulse" /> Low Physical SIM Stock (&lt; {simAlert.threshold} Cards)
                                      </div>
                                      <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-black text-white">
                                        {simAlert.quantity} SIMs Left
                                      </span>
                                    </div>
                                    <div className="rounded-xl bg-white border border-red-200 p-2.5 mb-2.5 text-xs space-y-1">
                                      <div className="font-black text-gray-900">
                                        {simAlert.name}: <span className="text-red-600">{simAlert.quantity} physical SIM cards</span>
                                      </div>
                                      <div className="text-gray-600 font-medium">
                                        Minimum threshold is <b>{simAlert.threshold} cards</b> (Admin Vault: <b>{simAlert.admin_vault_sims} SIMs</b>).
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setIsNotifOpen(false);
                                        navigate('/admin/stock');
                                      }}
                                      className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-2 rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                                    >
                                      <Layers size={14} /> Open SIM Inventory &amp; Restock
                                    </button>
                                  </div>
                                ))}

                                {/* 1. Discount Requests */}
                                {pendingDiscounts.map((req) => (
                                  <div key={`disc-${req.id}`} className="p-4 bg-amber-50/40 hover:bg-amber-50/70 transition-colors">
                                    <div className="flex items-center gap-1.5 text-amber-700 font-black text-xs uppercase tracking-wider mb-1.5">
                                      <ShieldAlert size={15} /> {t('layout.discount_request', 'Discount Request')}
                                    </div>
                                    <div className="text-xs text-gray-700 font-medium mb-3 leading-relaxed">
                                      <span className="font-bold text-gray-900">{req.cashier_name}</span>{' '}
                                      {t('layout.requesting_manual_discount', 'requested a manual discount on')}{' '}
                                      <span className="font-bold text-gray-900">{req.product_name}</span>
                                      <div className="text-[11px] text-gray-500 mt-0.5">
                                        {t('layout.original_price', 'Original price')}: <b>{formatDZD(req.price)}</b>
                                      </div>
                                    </div>
                                    <div className="flex gap-2">
                                      <button
                                        type="button"
                                        onClick={() => handleResolveDiscount(req.id, 'approved')}
                                        className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 rounded-xl text-xs transition-colors flex items-center justify-center gap-1 shadow-sm"
                                      >
                                        <CheckCircle2 size={14} /> {t('layout.approve', 'Approve')}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleResolveDiscount(req.id, 'rejected')}
                                        className="flex-1 bg-red-100 hover:bg-red-200 text-red-800 font-bold py-2 rounded-xl text-xs transition-colors flex items-center justify-center gap-1"
                                      >
                                        <X size={14} strokeWidth={3} /> {t('layout.reject', 'Reject')}
                                      </button>
                                    </div>
                                  </div>
                                ))}

                                {/* 2. Cashier Product Requests */}
                                {pendingProductRequests.map((pr) => {
                                  const busy = resolvingProdReqId === pr.id;
                                  return (
                                    <div key={`pr-${pr.id}`} className="p-4 bg-purple-50/40 hover:bg-purple-50/70 transition-colors">
                                      <div className="flex items-center justify-between gap-2 mb-1">
                                        <div className="flex items-center gap-1.5 text-purple-800 font-black text-xs uppercase tracking-wider">
                                          <Package size={15} /> Cashier Product Request
                                        </div>
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                          pr.urgency === 'urgent'
                                            ? 'bg-red-100 text-red-700'
                                            : pr.urgency === 'high'
                                            ? 'bg-amber-100 text-amber-800'
                                            : 'bg-purple-100 text-purple-700'
                                        }`}>
                                          {pr.urgency || 'normal'}
                                        </span>
                                      </div>
                                      <div className="text-xs text-gray-600 mb-2">
                                        Requested by <b className="text-gray-900">{pr.cashier_name || 'Cashier'}</b>
                                        {pr.store_name ? ` (${pr.store_name})` : ''}
                                      </div>
                                      <div className="rounded-xl bg-white border border-purple-200 p-2.5 mb-2.5 text-xs space-y-1">
                                        <div className="font-black text-gray-900">
                                          {pr.product_name} <span className="text-purple-700">× {pr.quantity || 1}</span>
                                        </div>
                                        {(pr.customer_name || pr.customer_phone) && (
                                          <div className="text-gray-600 font-medium">
                                            Client: {pr.customer_name || '—'} {pr.customer_phone ? `(${pr.customer_phone})` : ''}
                                          </div>
                                        )}
                                        {pr.note && (
                                          <div className="text-gray-700 italic">Note: {pr.note}</div>
                                        )}
                                      </div>
                                      <div className="flex gap-1.5">
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => handleResolveProductRequest(pr.id, 'approved')}
                                          className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold py-1.5 rounded-xl text-xs"
                                        >
                                          Approve
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => handleResolveProductRequest(pr.id, 'delivered')}
                                          className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold py-1.5 rounded-xl text-xs"
                                        >
                                          Delivered
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => handleResolveProductRequest(pr.id, 'rejected')}
                                          className="px-2.5 bg-red-100 hover:bg-red-200 disabled:opacity-50 text-red-700 font-bold py-1.5 rounded-xl text-xs"
                                        >
                                          Reject
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}

                                {/* 3. Cashier Corrections Waiting for Admin */}
                                {pendingCorrectionsList.map((corr) => (
                                  <div key={`corr-${corr.id}`} className="p-4 bg-amber-50/20 hover:bg-amber-50/50 transition-colors">
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                      <div className="flex items-center gap-1.5 text-amber-700 font-black text-xs uppercase tracking-wider">
                                        <MessageSquareWarning size={15} /> Cashier Correction Sent
                                      </div>
                                      <span className="text-[10px] font-bold text-gray-400">
                                        {corr.submitted_by_name || 'Cashier'}
                                      </span>
                                    </div>
                                    <div className="rounded-xl bg-white border border-amber-200 p-2.5 mb-2.5 text-xs space-y-1">
                                      <div className="font-black text-gray-900">
                                        {corr.first_name} {corr.last_name} ({corr.phone_number})
                                      </div>
                                      <div className="text-gray-700 font-semibold">
                                        Correction: {corr.description}
                                      </div>
                                    </div>
                                    <div className="flex gap-2">
                                      <button
                                        type="button"
                                        disabled={validatingCustomerId === corr.customer_id}
                                        onClick={() => handleValidateNewCustomer(corr.customer_id, 'valid')}
                                        className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 rounded-xl text-xs flex items-center justify-center gap-1 shadow-sm"
                                      >
                                        <CheckCircle2 size={14} /> Approve &amp; Mark Valid
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setIsNotifOpen(false);
                                          navigate('/admin/customer-validation');
                                        }}
                                        className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs"
                                      >
                                        Edit
                                      </button>
                                    </div>
                                  </div>
                                ))}

                                {/* 4. New Customers Created by Cashiers */}
                                {pendingNewCustomers.map((cust) => {
                                  const busy = validatingCustomerId === cust.id;
                                  const commAmt = cust.commission_amount ?? correction.newClientCommissionRate ?? 25;
                                  return (
                                    <div key={`new-cust-${cust.id}`} className="p-4 hover:bg-gray-50 transition-colors">
                                      <div className="flex items-center justify-between gap-2 mb-1">
                                        <div className="flex items-center gap-1.5 text-blue-700 font-black text-xs uppercase tracking-wider">
                                          <UserCheck size={15} /> New Customer Created
                                        </div>
                                        <span className="text-[10px] font-bold text-gray-400">
                                          {cust.store_name || ''}
                                        </span>
                                      </div>

                                      <div className="text-xs font-medium text-gray-500 mb-2">
                                        Created by <b className="text-gray-900">{cust.created_by_name || 'Cashier'}</b>
                                      </div>

                                      <div className="rounded-xl bg-gray-50 border border-gray-200 p-2.5 mb-2.5 space-y-0.5 text-xs">
                                        <div className="font-black text-gray-900">
                                          {cust.first_name} {cust.last_name}
                                        </div>
                                        <div className="font-mono font-bold text-blue-700">{cust.phone_number}</div>
                                        {(cust.address || cust.profession) && (
                                          <div className="text-gray-600 font-medium pt-1 border-t border-gray-200/70">
                                            {cust.address || '—'} {cust.profession ? `· ${cust.profession}` : ''}
                                          </div>
                                        )}
                                      </div>

                                      <div className="flex gap-2">
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => handleValidateNewCustomer(cust.id, 'valid')}
                                          className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold py-2 rounded-xl text-xs transition-colors flex items-center justify-center gap-1 shadow-sm"
                                        >
                                          <CheckCircle2 size={14} /> Valid (+{commAmt} DA)
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => openNotValidModal(cust)}
                                          className="flex-1 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold py-2 rounded-xl text-xs transition-colors flex items-center justify-center gap-1 shadow-sm"
                                        >
                                          <X size={14} strokeWidth={3} /> Not Valid (−{commAmt} DA)
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </>
                            )
                          ) : (
                            /* Cashier Notification Bell: Customers marked Not Valid + Product Requests */
                            totalCashierNotifications === 0 ? (
                              <div className="p-8 text-center text-gray-400 text-sm font-medium">
                                {t('layout.no_cashier_notifs')}
                              </div>
                            ) : (
                              <>
                                {cashierInvalidCustomers.map((c) => {
                                  const sending = sendingReplyId === c.id;
                                  const replyVal = cashierReplyText[c.id] || '';
                                  return (
                                    <div key={`cashier-inv-${c.id}`} className="p-4 bg-red-50/30 hover:bg-red-50/50 transition-colors space-y-2.5">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-1 text-xs font-black uppercase text-red-700">
                                          <MessageSquareWarning size={14} /> Customer Not Valid
                                        </span>
                                        <span className="rounded bg-red-100 px-2 py-0.5 text-[10px] font-black text-red-700">
                                          −{c.commission_amount || 25} DA Deducted
                                        </span>
                                      </div>

                                      <div className="rounded-xl bg-white border border-red-200 p-2.5 text-xs space-y-1">
                                        <div className="font-black text-gray-900">
                                          {c.first_name} {c.last_name}
                                        </div>
                                        <div className="font-mono font-bold text-gray-600">{c.phone_number}</div>
                                        {c.review_note && (
                                          <div className="mt-1.5 pt-1.5 border-t border-red-100 text-red-700 font-semibold">
                                            <b>{t('layout.admin_reason')}</b> {c.review_note}
                                          </div>
                                        )}
                                      </div>

                                      {c.pending_corrections > 0 ? (
                                        <div className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                                          <CheckCircle2 size={13} /> Correction sent — awaiting admin review.
                                        </div>
                                      ) : (
                                        <div className="flex gap-1.5">
                                          <input
                                            type="text"
                                            value={replyVal}
                                            onChange={(e) =>
                                              setCashierReplyText((prev) => ({ ...prev, [c.id]: e.target.value }))
                                            }
                                            placeholder={t('layout.corrected_info_placeholder')}
                                            className="flex-1 rounded-xl border border-gray-300 px-3 py-1.5 text-xs outline-none focus:border-red-500"
                                          />
                                          <button
                                            type="button"
                                            disabled={sending || !replyVal.trim()}
                                            onClick={() => handleCashierSendCorrection(c.id)}
                                            className="rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white px-3 py-1.5 text-xs font-bold flex items-center gap-1"
                                          >
                                            <Send size={12} /> Send
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}

                                {myProductRequests.map((pr) => (
                                  <div key={`my-pr-${pr.id}`} className="p-4 bg-purple-50/20 hover:bg-purple-50/40 transition-colors space-y-1.5 text-xs">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-black uppercase text-purple-800 flex items-center gap-1">
                                        <Package size={13} /> Product Request
                                      </span>
                                      <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                        pr.status === 'delivered'
                                          ? 'bg-emerald-100 text-emerald-700'
                                          : pr.status === 'approved'
                                          ? 'bg-blue-100 text-blue-700'
                                          : pr.status === 'rejected'
                                          ? 'bg-red-100 text-red-700'
                                          : 'bg-amber-100 text-amber-800'
                                      }`}>
                                        {pr.status}
                                      </span>
                                    </div>
                                    <div className="font-bold text-gray-900">
                                      {pr.product_name} × {pr.quantity || 1}
                                    </div>
                                    {pr.admin_note && (
                                      <div className="text-gray-700 font-medium">
                                        <b>{t('layout.admin_note')}</b> {pr.admin_note}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </>
                            )
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
              
              {/* Logout Button */}
              <button onClick={handleLogout} className="flex items-center gap-2 text-sm font-semibold hover:text-red-200 transition-colors" title={t('layout.logout')}>
                <LogOut size={18} />
                <span className="hidden sm:inline">{t('layout.logout')}</span>
              </button>
            </div>

          </div>
        </div>
      </header>

      {/* POPUP MODAL WHEN ADMIN CLICKS "NOT VALID" */}
      {invalidModalCustomer && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm text-start">
          <form
            onSubmit={submitNotValidModal}
            className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl animate-in zoom-in-95 duration-200"
          >
            <div className="flex items-center justify-between border-b border-gray-100 bg-red-50 p-6">
              <h3 className="flex items-center gap-2 text-lg font-black text-red-900">
                <ShieldAlert size={22} className="text-red-600" /> Mark Customer Not Valid
              </h3>
              <button
                type="button"
                onClick={() => !submittingInvalid && setInvalidModalCustomer(null)}
                className="text-red-400 hover:text-red-800 bg-white p-1.5 rounded-full shadow-sm"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4 text-xs space-y-1">
                <div className="text-sm font-black text-gray-900">
                  {invalidModalCustomer.first_name} {invalidModalCustomer.last_name}
                </div>
                <div className="font-mono font-bold text-blue-700">{invalidModalCustomer.phone_number}</div>
                <div className="text-gray-500 font-medium">
                  Created by <b className="text-gray-800">{invalidModalCustomer.created_by_name || 'Cashier'}</b>
                </div>
                <p className="pt-2 text-red-700 font-semibold leading-relaxed">
                  Marking this customer <b>{t('validation.not_valid')}</b> deducts{' '}
                  <b>−{invalidModalCustomer.commission_amount ?? correction.newClientCommissionRate ?? 25} DA</b> from{' '}
                  <b>{invalidModalCustomer.created_by_name || 'the cashier'}</b> and sends your note below directly to them.
                </p>
              </div>

              {invalidNoteError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-700">
                  {invalidNoteError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-gray-700">
                  {t('layout.reason_for_cashier')}
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  required
                  autoFocus
                  value={invalidNote}
                  onChange={(e) => setInvalidNote(e.target.value)}
                  placeholder={t('validation.invalid_reason_placeholder')}
                  className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-900 outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 resize-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={submittingInvalid}
                  onClick={() => setInvalidModalCustomer(null)}
                  className="rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 shadow-sm transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingInvalid}
                  className="rounded-xl bg-red-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50 shadow-sm transition-all active:scale-95 flex items-center gap-1.5"
                >
                  <Send size={15} /> {submittingInvalid ? 'Sending...' : 'Send Note & Mark Not Valid'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <div className="flex flex-1 overflow-hidden relative">
        {isSidebarOpen && <div className="fixed inset-0 bg-black/50 z-10 md:hidden transition-opacity" onClick={closeSidebar} />}

        <aside className={`absolute inset-y-0 z-20 w-64 shrink-0 bg-white border-x border-gray-200 flex flex-col shadow-lg transform transition-transform duration-300 ease-in-out md:relative md:translate-x-0 ${language === 'ar' ? 'right-0 border-l' : 'left-0 border-r'} ${isSidebarOpen ? 'translate-x-0' : (language === 'ar' ? 'translate-x-full' : '-translate-x-full')}`}>
          <nav className="flex-1 overflow-y-auto py-4 text-start">
            
            {isAdmin && (
              <div className="flex flex-col gap-1">
                <div className="px-6 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">{t('layout.admin')}</div>
                <NavLink to="/admin/dashboard" className={navLinkClass} onClick={closeSidebar}><LayoutDashboard size={18} /> {t('layout.overview')}</NavLink>
                <NavLink to="/admin/offers" className={navLinkClass} onClick={closeSidebar}><Tags size={18} /> {t('layout.sim_offers')}</NavLink>
                <NavLink to="/admin/stock" className={navLinkClass} onClick={closeSidebar}>
                  <Layers size={18} /> {t('layout.sim_inventory')}
                  {lowSimStockAlerts.length > 0 && (
                    <span className="ms-auto rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-black text-white">
                      &lt;150
                    </span>
                  )}
                </NavLink>
                <NavLink to="/admin/products" className={navLinkClass} onClick={closeSidebar}><Package size={18} /> {t('layout.products')}</NavLink>
                <NavLink to="/admin/barcode-settings" className={navLinkClass} onClick={closeSidebar}><Barcode size={18} /> {t('pos.barcode_printing')}</NavLink>
                <NavLink to="/admin/receipt-settings" className={navLinkClass} onClick={closeSidebar}><Printer size={18} /> {t('pos.receipt_printing', 'Receipt Printing')}</NavLink>
                <NavLink to="/admin/stock-management" className={navLinkClass} onClick={closeSidebar}><Warehouse size={18} /> {t('inv.stock_management')}</NavLink>
                <NavLink to="/admin/purchases" className={navLinkClass} onClick={closeSidebar}><ClipboardList size={18} /> {t('inv.purchases')}</NavLink>
                <NavLink to="/admin/suppliers" className={navLinkClass} onClick={closeSidebar}><Truck size={18} /> {t('inv.suppliers')}</NavLink>
                <NavLink to="/admin/users" className={navLinkClass} onClick={closeSidebar}><Users size={18} /> {t('layout.manage_users')}</NavLink>
                <NavLink to="/admin/customers" className={navLinkClass} onClick={closeSidebar}><UsersRound size={18} /> {t('layout.customers')}</NavLink>
                <NavLink to="/admin/customer-validation" className={navLinkClass} onClick={closeSidebar}>
                  <UserCheck size={18} /> {t('layout.customer_validation')}
                  {(correction.unreviewedCashierCustomers + correction.pendingCorrections) > 0 && (
                    <span className="ms-auto rounded-full bg-red-600 px-2 py-0.5 text-xs font-black text-white">
                      {correction.unreviewedCashierCustomers + correction.pendingCorrections}
                    </span>
                  )}
                </NavLink>
                <NavLink to="/admin/finances" className={navLinkClass} onClick={closeSidebar}><Wallet size={18} /> {t('layout.finances')}</NavLink>
                <NavLink to="/admin/register-ledger" className={navLinkClass} onClick={closeSidebar}><Landmark size={18} /> {t('layout.register_ledger')}</NavLink>
                <NavLink to="/admin/advances" className={navLinkClass} onClick={closeSidebar}><HandCoins size={18} /> {t('layout.advances')}</NavLink>
                <NavLink to="/admin/expenses" className={navLinkClass} onClick={closeSidebar}><Receipt size={18} /> {t('layout.expenses')}</NavLink>
                <NavLink to="/admin/loyalty" className={navLinkClass} onClick={closeSidebar}><Receipt size={18} /> {t('layout.loyalty')}</NavLink>

                <div className="px-6 py-2 mt-4 text-xs font-semibold text-gray-400 uppercase tracking-wider">{t('layout.reports_audits')}</div>
                <NavLink to="/admin/reports" end className={navLinkClass} onClick={closeSidebar}><FileText size={18} /> {t('layout.daily_reports')}</NavLink>
                <NavLink to="/admin/reports/range" className={navLinkClass} onClick={closeSidebar}><BarChart3 size={18} /> {t('layout.date_range_reports')}</NavLink>
                <NavLink to="/admin/reports/trends" className={navLinkClass} onClick={closeSidebar}><TrendingUp size={18} /> {t('layout.trends')}</NavLink>
                <NavLink to="/admin/reports/cashier" className={navLinkClass} onClick={closeSidebar}>
                  <History size={18} /> Cashier 360° &amp; Tracker
                  {pendingProductRequests.length > 0 && (
                    <span className="ms-auto rounded-full bg-purple-600 px-2 py-0.5 text-xs font-black text-white">
                      {pendingProductRequests.length}
                    </span>
                  )}
                </NavLink>
                <NavLink to="/admin/audit" className={navLinkClass} onClick={closeSidebar}><Activity size={18} /> {t('layout.audit_log')}</NavLink>
              </div>
            )}

            {isCashier && (
              <div className="flex flex-col gap-1 mt-4">
                <div className="px-6 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">{t('layout.sales')}</div>
                <NavLink to="/pos" className={navLinkClass} onClick={closeSidebar}><MonitorDot size={18} /> {t('layout.pos_terminal')}</NavLink>
                <NavLink to="/cashier/customers" className={({ isActive }) => `flex items-center gap-3 px-4 py-3 rounded-xl font-bold transition-colors mx-3 ${isActive ? 'bg-red-600 text-white' : 'text-gray-600 hover:bg-red-50 hover:text-red-600'}`} onClick={closeSidebar}>
                  <UsersRound size={20} /><span>{t('layout.crm_loyalty')}</span>
                  {correction.needsCorrection > 0 && (
                    <span className="ms-auto rounded-full bg-amber-500 px-2 py-0.5 text-xs font-black text-white">{correction.needsCorrection}</span>
                  )}
                </NavLink>
                <div className="px-6 py-2 mt-4 text-xs font-semibold text-gray-400 uppercase tracking-wider">{t('layout.my_performance')}</div>
                <NavLink to="/cashier/salary" className={navLinkClass} onClick={closeSidebar}><Wallet size={18} /> {t('advances.my_salary_page_nav')}</NavLink>
                <NavLink to="/cashier/reports/range" className={navLinkClass} onClick={closeSidebar}><BarChart3 size={18} /> {t('layout.my_reports')}</NavLink>
              </div>
            )}

            <div className="flex flex-col gap-1 mt-4">
              <div className="px-6 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">{t('layout.account')}</div>
              <NavLink to="/account/password" className={navLinkClass} onClick={closeSidebar}><KeyRound size={18} /> {t('layout.change_password')}</NavLink>
            </div>
          </nav>
        </aside>

        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden bg-gray-100 p-3 sm:p-6 pb-24 md:pb-6 text-start">
          <div className="max-w-7xl mx-auto w-full min-w-0">
            {isCashier && <CorrectionBanner count={correction.needsCorrection} invalidCustomers={cashierInvalidCustomers} />}
            <RouteContent />
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (thumb-friendly quick access on phones) */}
      {(isAdmin || isCashier) && (
        <nav
          aria-label={t('layout.mobile_nav')}
          className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-gray-200 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] pb-safe"
        >
          <div className="grid grid-cols-5 items-center h-16 px-1">
            {isCashier ? (
              <>
                <NavLink
                  to="/pos"
                  onClick={closeSidebar}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-bold transition-colors ${
                      isActive ? 'text-red-600' : 'text-gray-500 hover:text-gray-900'
                    }`
                  }
                >
                  <MonitorDot size={20} />
                  <span className="truncate max-w-[64px]">POS</span>
                </NavLink>
                <NavLink
                  to="/cashier/customers"
                  onClick={closeSidebar}
                  className={({ isActive }) =>
                    `relative flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-bold transition-colors ${
                      isActive ? 'text-red-600' : 'text-gray-500 hover:text-gray-900'
                    }`
                  }
                >
                  <UsersRound size={20} />
                  <span className="truncate max-w-[64px]">{t('layout.customers', 'Clients')}</span>
                  {correction.needsCorrection > 0 && (
                    <span className="absolute top-0.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[9px] font-black flex items-center justify-center">
                      {correction.needsCorrection}
                    </span>
                  )}
                </NavLink>
                <NavLink
                  to="/cashier/salary"
                  onClick={closeSidebar}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-bold transition-colors ${
                      isActive ? 'text-red-600' : 'text-gray-500 hover:text-gray-900'
                    }`
                  }
                >
                  <Wallet size={20} />
                  <span className="truncate max-w-[64px]">{t('advances.my_salary_page_nav', 'Salary')}</span>
                </NavLink>
                <NavLink
                  to="/cashier/reports/range"
                  onClick={closeSidebar}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-bold transition-colors ${
                      isActive ? 'text-red-600' : 'text-gray-500 hover:text-gray-900'
                    }`
                  }
                >
                  <BarChart3 size={20} />
                  <span className="truncate max-w-[64px]">{t('layout.my_reports', 'Reports')}</span>
                </NavLink>
              </>
            ) : (
              <>
                <NavLink
                  to="/admin/dashboard"
                  onClick={closeSidebar}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-bold transition-colors ${
                      isActive ? 'text-red-600' : 'text-gray-500 hover:text-gray-900'
                    }`
                  }
                >
                  <LayoutDashboard size={20} />
                  <span className="truncate max-w-[64px]">{t('layout.overview', 'Home')}</span>
                </NavLink>
                <NavLink
                  to="/admin/reports/cashier"
                  onClick={closeSidebar}
                  className={({ isActive }) =>
                    `relative flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-bold transition-colors ${
                      isActive ? 'text-red-600' : 'text-gray-500 hover:text-gray-900'
                    }`
                  }
                >
                  <History size={20} />
                  <span className="truncate max-w-[64px]">360°</span>
                  {pendingProductRequests.length > 0 && (
                    <span className="absolute top-0.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-purple-600 text-white text-[9px] font-black flex items-center justify-center">
                      {pendingProductRequests.length}
                    </span>
                  )}
                </NavLink>
                <NavLink
                  to="/admin/reports/range"
                  onClick={closeSidebar}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-bold transition-colors ${
                      isActive ? 'text-red-600' : 'text-gray-500 hover:text-gray-900'
                    }`
                  }
                >
                  <BarChart3 size={20} />
                  <span className="truncate max-w-[64px]">{t('layout.date_range_reports', 'Reports')}</span>
                </NavLink>
                <NavLink
                  to="/admin/stock-management"
                  onClick={closeSidebar}
                  className={({ isActive }) =>
                    `relative flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-bold transition-colors ${
                      isActive ? 'text-red-600' : 'text-gray-500 hover:text-gray-900'
                    }`
                  }
                >
                  <Warehouse size={20} />
                  <span className="truncate max-w-[64px]">{t('inv.stock_management', 'Stock')}</span>
                  {lowSimStockAlerts.length > 0 && (
                    <span className="absolute top-0.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-black flex items-center justify-center">
                      !
                    </span>
                  )}
                </NavLink>
              </>
            )}
            <button
              type="button"
              onClick={() => setIsSidebarOpen((prev) => !prev)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-bold transition-colors ${
                isSidebarOpen ? 'text-red-600' : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              {isSidebarOpen ? <X size={20} /> : <Menu size={20} />}
              <span>{t('layout.menu')}</span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}

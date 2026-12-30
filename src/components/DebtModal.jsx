import { moneyPost } from '../api/operations';
import { useState } from 'react';
import api from '../api/axios';
import { useLanguage } from '../context/LanguageContext';
import { X, ChevronLeft, AlertTriangle, CheckCircle2, User, Phone, Briefcase, FileText } from 'lucide-react';
import CustomerPicker from './CustomerPicker';

const formatDZD = (n) =>
  new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 2 }).format(n || 0);

const STEPS = ['customer', 'amount', 'review'];
const AMOUNT_MIN = 0.01;
const AMOUNT_MAX = 9999999999.99;
const DESCRIPTION_MAX = 1000;
const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

export default function DebtModal({ sessionId, onClose, onComplete }) {
  const { t } = useLanguage();
  // 'debt' = customer takes goods on credit, 'repay' = customer pays an existing debt back
  const [mode, setMode] = useState('debt');
  const isRepay = mode === 'repay';
  const [balance, setBalance] = useState(null); // outstanding debt of the picked customer (repay mode)
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [step, setStep] = useState('customer');
  const [error, setError] = useState('');

  const [customer, setCustomer] = useState(null);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const [submitting, setSubmitting] = useState(false);

  const ERROR_MESSAGES = {
    CUSTOMER_REQUIRED:  t('common.action_failed'),
    NO_OPEN_SESSION:    t('common.action_failed'),
    VALIDATION_ERROR:   t('common.action_failed'),
    CUSTOMER_NOT_FOUND: t('common.action_failed'),
  };
  // NO_OUTSTANDING_DEBT / AMOUNT_EXCEEDS_DEBT fall through to the server's message.

  const mapApiError = (err) => {
    if (!err) return t('common.action_failed');
    const data = err.response?.data;
    if (data?.code && ERROR_MESSAGES[data.code]) return ERROR_MESSAGES[data.code];
    return data?.message || t('common.action_failed');
  };

  const goBack = () => {
    setError(''); setFieldErrors({});
    if (step === 'amount') { setStep('customer'); setCustomer(null); setBalance(null); } 
    else if (step === 'review') { setStep('amount'); }
  };

  const validateAmountAndDescription = () => {
    const errs = {};
    const trimmedAmount = String(amount).trim();
    if (!trimmedAmount) errs.amount = t('validation.amount_required');
    else if (!AMOUNT_PATTERN.test(trimmedAmount)) errs.amount = t('validation.amount_decimals');
    else {
      const num = Number(trimmedAmount);
      if (!Number.isFinite(num)) errs.amount = t('validation.amount_not_number');
      else if (num < AMOUNT_MIN) errs.amount = t('validation.amount_min').replace('{min}', AMOUNT_MIN.toFixed(2));
      else if (num > AMOUNT_MAX) errs.amount = t('validation.amount_max').replace('{max}', AMOUNT_MAX.toFixed(2));
      else if (isRepay && balance !== null && num > balance) errs.amount = `${t('debt.exceeds_outstanding')} (${formatDZD(balance)})`;
    }

    const trimmedDescription = description.trim();
    if (trimmedDescription.length > DESCRIPTION_MAX) {
      errs.description = t('validation.description_max').replace('{max}', DESCRIPTION_MAX);
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleAmountSubmit = (e) => {
    e.preventDefault();
    if (!validateAmountAndDescription()) return;
    setError(''); setStep('review');
  };

  const handleCustomerPicked = async (c) => {
    setError('');
    setCustomer(c);
    if (!isRepay) { setStep('amount'); return; }
    setLoadingBalance(true);
    try {
      const r = await api.get(`/sales/debt-balance/${c.id}`);
      setBalance(Number(r.data.data.outstanding));
      setStep('amount');
    } catch (err) {
      setCustomer(null);
      setError(mapApiError(err));
    } finally {
      setLoadingBalance(false);
    }
  };

  const switchMode = (m) => {
    if (m === mode) return;
    setMode(m); setCustomer(null); setBalance(null); setAmount(''); setDescription('');
    setError(''); setFieldErrors({}); setStep('customer');
  };

  const handleConfirm = async () => {
    setSubmitting(true); setError('');
    try {
      const trimmedDescription = description.trim();
      const payload = {
        session_id:  sessionId, customer_id: customer.id, amount: Number(amount),
        description: trimmedDescription.length === 0 ? null : trimmedDescription,
      };
      const r = await moneyPost(isRepay ? '/sales/debt-repayment' : '/sales/debt', payload);
      onComplete?.(r.data.data);
    } catch (err) {
      setError(mapApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const stepNumber = STEPS.indexOf(step) + 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 text-start">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50">
          <div className="flex items-center gap-2">
            {step !== 'customer' && (
              <button onClick={goBack} className="p-1 rounded-full hover:bg-gray-200 text-gray-500">
                <ChevronLeft size={18} className="rtl:rotate-180" />
              </button>
            )}
            <h3 className="font-bold text-lg text-gray-900 flex items-center gap-2">
              <AlertTriangle size={20} className={isRepay ? 'text-green-600' : 'text-red-600'} /> {isRepay ? t('debt.repay_title') : t('debt.title')}
            </h3>
            <span className="mx-2 text-xs text-gray-500">{t('modal.step')} {stepNumber} {t('modal.of')} {STEPS.length}</span>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
        </div>

        {error && <div className="mx-4 mt-3 rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</div>}

        <div className="p-6 overflow-y-auto flex-1">
          {step === 'customer' ? (
            <>
              <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1">
                <button type="button" onClick={() => switchMode('debt')} className={`rounded-md py-2 text-sm font-semibold ${!isRepay ? 'bg-white text-red-700 shadow' : 'text-gray-500'}`}>{t('debt.tab_new')}</button>
                <button type="button" onClick={() => switchMode('repay')} className={`rounded-md py-2 text-sm font-semibold ${isRepay ? 'bg-white text-green-700 shadow' : 'text-gray-500'}`}>{t('debt.tab_repay')}</button>
              </div>
              {loadingBalance && <p className="mb-2 text-xs text-gray-500">{t('debt.loading_balance')}</p>}
              <h4 className="font-semibold text-gray-900 mb-1">{t('modal.find_customer')}</h4>
              <p className="text-xs text-gray-500 mb-3">{t('debt.requires_customer')}</p>
              <CustomerPicker onConfirm={handleCustomerPicked} onError={setError} />
            </>
          ) : step === 'amount' ? (
            <>
              <h4 className="font-semibold text-gray-900 mb-1">{isRepay ? t('debt.repay_details') : t('debt.debt_details')}</h4>
              <p className="text-xs text-gray-500 mb-4">{t('debt.recording_for')} <span className="font-semibold text-gray-700">{customer.first_name} {customer.last_name}</span> ({customer.phone_number}).</p>
              {isRepay && (
                <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-amber-700">{t('debt.outstanding')}</div>
                    <div className="text-xl font-extrabold text-amber-800">{formatDZD(balance)}</div>
                  </div>
                  {balance > 0 && (
                    <button type="button" onClick={() => setAmount(String(balance))} className="px-3 py-1.5 text-xs font-semibold text-white bg-green-600 rounded-md hover:bg-green-700">{t('debt.pay_full')}</button>
                  )}
                </div>
              )}
              {isRepay && balance <= 0 && <p className="mb-4 text-sm text-gray-600">{t('debt.no_outstanding')}</p>}
              <form onSubmit={handleAmountSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('debt.amount_dzd')}</label>
                  <input type="text" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={t('common.example_amount_decimal')} autoFocus className={`w-full rounded-md border px-3 py-2 text-sm focus:ring-red-500 focus:border-red-500 ${fieldErrors.amount ? 'border-red-400' : 'border-gray-300'}`} />
                  {fieldErrors.amount && <p className="mt-1 text-xs text-red-600">{fieldErrors.amount}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center gap-1"><FileText size={14} /> {t('debt.description_optional')}</label>
                  <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('debt.desc_placeholder')} maxLength={DESCRIPTION_MAX + 50} className={`w-full rounded-md border px-3 py-2 text-sm focus:ring-red-500 focus:border-red-500 ${fieldErrors.description ? 'border-red-400' : 'border-gray-300'}`} />
                  <div className="mt-1 flex items-center justify-between text-xs text-gray-400">
                    {fieldErrors.description ? <p className="text-red-600">{fieldErrors.description}</p> : <span></span>}
                    <span>{description.trim().length}/{DESCRIPTION_MAX}</span>
                  </div>
                </div>
                <div className="mt-6 flex justify-between gap-3 border-t border-gray-100 pt-4">
                  <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50">{t('common.cancel')}</button>
                  <button type="submit" disabled={isRepay && !(balance > 0)} className={`flex items-center gap-2 px-6 py-2 text-sm font-semibold text-white rounded-md disabled:opacity-50 ${isRepay ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}`}>{t('debt.continue_review')}</button>
                </div>
              </form>
            </>
          ) : step === 'review' ? (
            <>
              <h4 className="font-semibold text-gray-900 mb-3">{t('debt.review_confirm')}</h4>
              <div className="space-y-3">
                <div className="rounded-lg border border-gray-200 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">{t('debt.customer')}</div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                    <div><div className="text-xs text-gray-500 flex items-center gap-1"><User size={14} /> {t('modal.name')}</div><div className="font-medium text-gray-900">{customer.first_name} {customer.last_name}</div></div>
                    <div><div className="text-xs text-gray-500 flex items-center gap-1"><Phone size={14} /> {t('modal.phone')}</div><div className="font-medium text-gray-900">{customer.phone_number}</div></div>
                    <div><div className="text-xs text-gray-500 flex items-center gap-1"><Briefcase size={14} /> {t('modal.profession')}</div><div className="font-medium text-gray-900">{customer.profession || '—'}</div></div>
                  </div>
                </div>
                <div className="rounded-lg border border-gray-200 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">{t('debt.amount_dzd')}</div>
                  <div className={`text-3xl font-extrabold ${isRepay ? 'text-green-700' : 'text-red-700'}`}>{formatDZD(Number(amount))}</div>
                  {isRepay && <div className="mt-1 text-xs text-gray-500">{t('debt.remaining_after')}: <span className="font-semibold text-gray-700">{formatDZD(Math.max(balance - Number(amount), 0))}</span></div>}
                </div>
                <div className="rounded-lg border border-gray-200 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">{t('expense.description')}</div>
                  <div className="text-sm text-gray-800 whitespace-pre-wrap">{description.length > 0 ? description : <span className="text-gray-400">—</span>}</div>
                </div>
              </div>
              <div className="mt-6 flex justify-between gap-3 border-t border-gray-100 pt-4">
                <button onClick={onClose} disabled={submitting} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50">{t('common.cancel')}</button>
                <button onClick={handleConfirm} disabled={submitting} className="flex items-center gap-2 px-6 py-2 text-sm font-semibold text-white bg-green-600 rounded-md hover:bg-green-700 disabled:opacity-50">
                  <CheckCircle2 size={16} /> {submitting ? (isRepay ? t('debt.repaying_btn') : t('debt.recording_btn')) : (isRepay ? t('debt.repay_confirm_btn') : t('debt.confirm_btn'))}
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
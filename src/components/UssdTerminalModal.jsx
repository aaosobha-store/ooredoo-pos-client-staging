import { submitOnce, usePendingKey, acknowledgeReview } from '../api/operations';
import { useState, useEffect, useRef } from 'react';
import { useLanguage } from '../context/LanguageContext';
import {
  X, CheckCircle2, RefreshCw, User, Phone, MapPin, Briefcase, UserPlus, Search, Bell, Building2, ShoppingCart, Plus,
} from 'lucide-react';
import api from '../api/axios';
import RecentNumbers from './RecentNumbers';
import { LivePosVisitBanner } from './CustomerVisitTrackerModal';
import { isPhoneLike, cleanPhone } from '../utils/phone';
import { addRecentNumber } from '../utils/recentNumbers';
import { parseOoredooResponse, createFlowTracker, flowToTransaction } from '../utils/Ussdflow';

const hasRealPhone = (p) => /\d{6,}/.test(p || '');

function ClientStartSearch({ onPickClient, onStart, initialClient }) {
  const { t } = useLanguage();
  const [text, setText] = useState('');
  const [results, setResults] = useState([]);
  const [searchedFor, setSearchedFor] = useState('');

  const q = text.trim();
  const phoneMode = isPhoneLike(q);
  const query = phoneMode ? cleanPhone(q) : q;
  const enough = phoneMode ? query.length >= 3 : q.length >= 2;
  const settled = searchedFor === query;
  const searching = enough && !settled;

  useEffect(() => {
    if (!enough) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      let found = [];
      try {
        const r = await api.get('/customers', { params: { q: query, limit: 8, sort: 'name' } });
        found = (r.data.data || []).filter((c) => hasRealPhone(c.phone_number)).slice(0, 8);
      } catch {
        /* fall back to the Start button */
      }
      if (!cancelled) {
        setResults(found);
        setSearchedFor(query);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, enough]);

  const showList = enough && settled && results.length > 0;
  const showStartButton = !enough || (settled && results.length === 0);

  return (
    <div className="space-y-3">
      {initialClient && (
        <div className="p-3.5 rounded-xl border-2 border-emerald-300 bg-emerald-50 flex items-center justify-between gap-3">
          <div className="text-xs">
            <div className="font-bold text-emerald-900">
              {initialClient.first_name
                ? `${initialClient.first_name} ${initialClient.last_name || ''}`
                : initialClient.phone_number}
            </div>
            {initialClient.phone_number && (
              <div className="font-mono text-emerald-700" dir="ltr">
                {initialClient.phone_number}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onPickClient(initialClient)}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors"
          >
            {t('ussd.start_flow')}
          </button>
        </div>
      )}

      <div className="relative">
        <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
        <input
          type="text"
          autoFocus={!initialClient}
          autoComplete="off"
          placeholder={t('modal.search_customer_placeholder')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="w-full ps-10 pe-4 py-3 border-2 border-gray-200 rounded-xl font-bold text-gray-900 focus:outline-none focus:border-red-500 transition-colors"
        />
      </div>

      {searching && (
        <div className="flex items-center justify-center py-3.5 text-gray-400">
          <RefreshCw size={18} className="animate-spin" />
        </div>
      )}

      {showList && (
        <ul className="max-h-72 overflow-y-auto rounded-xl border border-gray-200 bg-white divide-y divide-gray-100 text-start">
          {results.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onPickClient(c)}
                className="w-full px-4 py-2.5 text-start hover:bg-red-50 flex items-center justify-between gap-3 transition-colors"
              >
                <span className="min-w-0">
                  <span className="block font-bold text-gray-900 truncate">
                    {c.first_name} {c.last_name}
                  </span>
                  {c.address && (
                    <span className="flex items-center gap-1 text-xs text-gray-500 truncate">
                      <MapPin size={11} /> {c.address}
                    </span>
                  )}
                </span>
                <span className="font-mono text-sm text-gray-600 shrink-0" dir="ltr">
                  {c.phone_number}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {showStartButton && (
        <button
          onClick={onStart}
          className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-3.5 rounded-lg transition-colors shadow-sm"
        >
          {t('ussd.start_flow')}
        </button>
      )}
    </div>
  );
}

export default function UssdTerminalModal({
  serviceCode,
  posSessionId,
  onClose,
  onTransactionSuccess,
  cartItems = [],
  onAddToCart,
  onCheckoutWithItem,
  sharedCustomer,
}) {
  const { t } = useLanguage();
  const [ussdSessionId, setUssdSessionId] = useState('');
  const [promptText, setPromptText] = useState('');
  const [options, setOptions] = useState([]);
  const [promptType, setPromptType] = useState(null);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [error, setError] = useState('');

  const [lastStep, setLastStep] = useState(null);
  const pending = usePendingKey('ussd', posSessionId);
  const flowTracker = useRef(createFlowTracker());
  const [parsedTransaction, setParsedTransaction] = useState(null);
  const [manualAmount, setManualAmount] = useState('');
  const [isRecordingPOS, setIsRecordingPOS] = useState(false);

  const [isCheckingClient, setIsCheckingClient] = useState(false);
  const [linkedCustomer, setLinkedCustomer] = useState(sharedCustomer?.selectedCustomer || null);
  const [clientPhone, setClientPhone] = useState(sharedCustomer?.phoneNumber || '');
  const [clientFirstName, setClientFirstName] = useState(sharedCustomer?.newCustomerData?.first_name || '');
  const [clientLastName, setClientLastName] = useState(sharedCustomer?.newCustomerData?.last_name || '');
  const [clientAddress, setClientAddress] = useState(sharedCustomer?.newCustomerData?.address || '');
  const [clientProfession, setClientProfession] = useState(sharedCustomer?.newCustomerData?.profession || '');
  const [clientReferredByPhone, setClientReferredByPhone] = useState(
    sharedCustomer?.newCustomerData?.referred_by_phone || ''
  );
  const [selectedClient, setSelectedClient] = useState(
    sharedCustomer?.selectedCustomer ||
      (sharedCustomer?.phoneNumber ? { phone_number: sharedCustomer.phoneNumber } : null)
  );

  const [isPopNumber, setIsPopNumber] = useState(false);
  const [popCycle, setPopCycle] = useState(null);
  const [clientType, setClientType] = useState(null);
  const [custCode, setCustCode] = useState('');
  const [recordError, setRecordError] = useState('');

  const [timeLeft, setTimeLeft] = useState(60);

  useEffect(() => {
    if (!ussdSessionId || isLoading || isFinished) return;
    const timer = setTimeout(() => {
      if (timeLeft > 1) setTimeLeft(timeLeft - 1);
      else {
        setTimeLeft(0);
        setError(t('ussd.error_expired'));
        setIsFinished(true);
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [ussdSessionId, isLoading, isFinished, timeLeft, t]);

  const checkClientExists = async (phone) => {
    setIsCheckingClient(true);
    setIsPopNumber(false);
    setPopCycle(null);
    setClientType(null);
    setCustCode('');
    try {
      const res = await api.get(`/customers/lookup?phone=${phone}`);
      const found = res.data.data;
      if (found?.is_pop) {
        setIsPopNumber(true);
        setPopCycle(found.pop_cycle || null);
      }
      if (found?.client_type) {
        setClientType(found.client_type);
        setCustCode(found.cust_code || '');
      }
      if (found) {
        setLinkedCustomer(found);
        if (sharedCustomer) {
          sharedCustomer.setPhoneNumber(found.phone_number);
          sharedCustomer.setSelectedCustomer(found);
        }
      } else {
        setLinkedCustomer(null);
        if (sharedCustomer && phone.length >= 9) {
          sharedCustomer.setPhoneNumber(phone);
        }
      }
    } catch {
      setLinkedCustomer(null);
    } finally {
      setIsCheckingClient(false);
    }
  };

  const sendUssdRequest = async (msg, isStart = false, choice = null, client = selectedClient) => {
    setIsLoading(true);
    setError('');
    setInputValue('');
    const payload = {
      app_id: 'ussd_app',
      service_code: isStart ? serviceCode : '',
      msg,
      session_id: isStart ? '' : ussdSessionId,
      session_continue: '1',
      cache_enable: false,
    };

    try {
      const step = pending ? lastStep : { request: payload, choice };
      if (pending && lastStep?.key !== pending) throw new Error('Check this operation with a supervisor.');
      const response = await submitOnce('ussd', posSessionId, payload, {
        expectedKey: pending,
        onStart: key => setLastStep({ ...step, key }),
      });
      const result = response.data;
      setIsFinished(false);
      const flow = flowTracker.current.record({ ...step, response: result });
      const parsed = parseOoredooResponse(result);

      if (result.code === 0 && result.data) {
        setUssdSessionId(String(result.data.nb_session_id));
        setTimeLeft(60);
        setPromptText(parsed.mainText);
        setPromptType(parsed.promptType || null);
        if (client?.phone_number && parsed.promptType === 'customer_number' && !parsed.options.length) {
          setInputValue(cleanPhone(client.phone_number));
        }
        setOptions(parsed.options.map(({ id, label }) => ({ id, label })));

        if (parsed.kind === 'rejected') {
          setError(parsed.mainText);
          setIsFinished(true);
        } else if (parsed.ended) {
          setIsFinished(true);
          const tx = flowToTransaction(flow);
          setParsedTransaction(tx ? { ...tx, pendingRechargeId: result.pending_recharge_id } : null);
          if (tx?.targetNumber) {
            setClientPhone(tx.targetNumber);
            checkClientExists(tx.targetNumber);
          }
          if (tx && tx.amount !== null) setManualAmount(String(tx.amount));
        }
      } else {
        setError(
          parsed.errorCode === 'session_lost'
            ? t('ussd.session_replaced')
            : t('ussd.error_prefix') + ' ' + (result.message || t('ussd.error_invalid_response'))
        );
        setIsFinished(true);
      }
    } catch (err) {
      setError(`${t('ussd.error_prefix')} ${err.response?.data?.message || err.message || t('ussd.error_network')}`);
      setIsFinished(true);
    } finally {
      setIsLoading(false);
    }
  };

  const startForClient = (client) => {
    setSelectedClient(client);
    sendUssdRequest('1', true, null, client);
  };

  const handleInputSubmit = (e) => {
    e.preventDefault();
    if (inputValue.trim()) sendUssdRequest(inputValue.trim());
  };

  const resetTerminal = () => {
    setUssdSessionId('');
    setIsFinished(false);
    setPromptText('');
    setPromptType(null);
    setOptions([]);
    setError('');
    setParsedTransaction(null);
    flowTracker.current.reset();
    setLastStep(null);
    setManualAmount('');
    setTimeLeft(60);
    setRecordError('');
  };

  const syncNewCustomerToShared = () => {
    if (!sharedCustomer) return;
    if (linkedCustomer) {
      sharedCustomer.setPhoneNumber(linkedCustomer.phone_number);
      sharedCustomer.setSelectedCustomer(linkedCustomer);
    } else if (clientPhone.length >= 9) {
      sharedCustomer.setPhoneNumber(clientPhone);
      if (clientFirstName.trim() || clientLastName.trim()) {
        sharedCustomer.setNewCustomerData({
          first_name: clientFirstName.trim() || 'Client',
          last_name: clientLastName.trim() || clientPhone,
          address: clientAddress.trim() || 'Store Walk-in',
          profession: clientProfession.trim() || 'Client',
          referred_by_phone: clientReferredByPhone.trim() || '',
        });
      }
    }
  };

  const buildUssdCartItem = () => {
    if (!parsedTransaction || !posSessionId) return null;
    const finalAmount = parseFloat(manualAmount);
    if (!finalAmount || Number.isNaN(finalAmount) || finalAmount <= 0) {
      setRecordError(t('validation.invalid_amount'));
      return null;
    }

    const hasPhone = clientPhone.length >= 9;
    if (hasPhone && clientType === 'corporate' && !custCode.trim()) {
      setRecordError(t('validation.corporate_code_required'));
      return null;
    }
    if (hasPhone && isPopNumber && !popCycle) {
      setRecordError(t('validation.pop_cycle_required'));
      return null;
    }

    const withFlowDetails = (base) => {
      const extras = [
        parsedTransaction.offerLabel && `Offer: ${parsedTransaction.offerLabel}`,
        parsedTransaction.loanPaid && `Loan repaid: ${parsedTransaction.loanAmount} DA`,
      ]
        .filter(Boolean)
        .join(' | ');
      return extras ? `${base} | ${extras}` : base;
    };

    const noteStr = withFlowDetails(
      parsedTransaction.operationId !== 'N/A'
        ? `USSD (*580#) Op: ${parsedTransaction.operationId} | Phone: (${parsedTransaction.targetNumber || clientPhone})`
        : `USSD (*585#) Bundle | Phone: (${parsedTransaction.targetNumber || clientPhone})`
    );

    return {
      cartItemId: `storm-ussd-${crypto.randomUUID()}`,
      type: 'storm',
      pending_recharge_id: parsedTransaction.pendingRechargeId,
      amount: finalAmount,
      note: noteStr,
      discount_amount: 0,
      is_pop_number: hasPhone && isPopNumber,
      pop_cycle: hasPhone && isPopNumber ? popCycle : null,
      client_type: hasPhone ? clientType : null,
      cust_code: hasPhone && clientType === 'corporate' ? custCode.trim() : null,
      title: parsedTransaction.offerLabel
        ? `USSD: ${parsedTransaction.offerLabel}`
        : `USSD (${serviceCode}) · ${formatDZD(finalAmount)}`,
      subtitle: parsedTransaction.targetNumber || clientPhone || 'USSD Storm',
      originalPrice: finalAmount,
      discountAmount: 0,
      basePrice: finalAmount,
    };
  };

  const handleAddUssdToCart = () => {
    setRecordError('');
    const item = buildUssdCartItem();
    if (!item) return;
    syncNewCustomerToShared();
    if (parsedTransaction?.targetNumber || clientPhone) {
      addRecentNumber(parsedTransaction.targetNumber || clientPhone);
    }
    if (onAddToCart) {
      onAddToCart(item, {
      phoneNumber: clientPhone,
      selectedCustomer: linkedCustomer,
      newCustomerData: {
        first_name: clientFirstName,
        last_name: clientLastName,
        address: clientAddress,
        profession: clientProfession,
        referred_by_phone: clientReferredByPhone,
      },
    });
      onClose();
    }
  };

  const handleRecordInPOS = async () => {
    setRecordError('');
    const item = buildUssdCartItem();
    if (!item) return;

    if (onCheckoutWithItem) {
      setIsRecordingPOS(true);
      try {
        syncNewCustomerToShared();
        if (parsedTransaction?.targetNumber || clientPhone) {
          addRecentNumber(parsedTransaction.targetNumber || clientPhone);
        }
        await onCheckoutWithItem(item, {
      phoneNumber: clientPhone,
      selectedCustomer: linkedCustomer,
      newCustomerData: {
        first_name: clientFirstName,
        last_name: clientLastName,
        address: clientAddress,
        profession: clientProfession,
        referred_by_phone: clientReferredByPhone,
      },
    });
      } catch (err) {
        setRecordError(`${t('common.action_failed')}: ${err.response?.data?.message || err.message}`);
        setIsRecordingPOS(false);
      }
      return;
    }

    setIsRecordingPOS(true);
    setError('');
    try {
      let customerId = linkedCustomer?.id || null;
      const hasName = clientFirstName.trim().length > 0 || clientLastName.trim().length > 0;

      if (!customerId && clientPhone && hasName) {
        const createRes = await api.post('/customers', {
          first_name: clientFirstName.trim() || 'Client',
          last_name: clientLastName.trim() || clientPhone,
          phone_number: clientPhone,
          address: clientAddress.trim() || 'Store Walk-in',
          profession: clientProfession.trim() || 'Client',
          referred_by_phone: clientReferredByPhone.trim() || null,
        });
        customerId = createRes.data.data.id;
      }

      const res = await api.post('/sales/storm', {
        session_id: posSessionId,
        customer_id: customerId,
        amount: item.amount,
        note: item.note,
        is_pop_number: item.is_pop_number,
        pop_cycle: item.pop_cycle,
        client_type: item.client_type,
        cust_code: item.cust_code,
      });
      addRecentNumber(parsedTransaction.targetNumber || clientPhone);
      if (onTransactionSuccess) onTransactionSuccess(res.data.data);
    } catch (err) {
      setRecordError(`${t('common.action_failed')}: ${err.response?.data?.message || err.message}`);
    } finally {
      setIsRecordingPOS(false);
    }
  };

  const formatDZD = (amount) =>
    new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD', maximumFractionDigits: 0 }).format(
      amount || 0
    );

  const isConfirmDisabled = isRecordingPOS || !(parseFloat(manualAmount) > 0);
  const isCreatingNew = !linkedCustomer && (clientFirstName.trim() || clientLastName.trim());
  const existingCartBaseTotal = cartItems.reduce((sum, it) => sum + Number(it.basePrice || 0), 0);

  const classificationSection = clientPhone.length >= 9 && (
    <div className="space-y-4">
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

      {recordError && (
        <div className="p-3 text-red-700 bg-red-50 border border-red-200 rounded-lg font-bold text-sm">
          {recordError}
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-gray-900/50 backdrop-blur-sm text-start">
      <div className="w-full max-w-2xl bg-white border rounded-t-2xl sm:rounded-2xl shadow-2xl font-sans relative flex flex-col max-h-[92dvh] overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50/80 rounded-t-xl">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <span className="text-red-600 font-black">Ooredoo</span> USSD ({serviceCode})
          </h2>
          <div className="flex items-center gap-4">
            {ussdSessionId && !isFinished && (
              <div className={`font-bold text-sm ${timeLeft <= 10 ? 'text-red-600 animate-pulse' : 'text-gray-500'}`}>
                {timeLeft}s
              </div>
            )}
            <button
              onClick={onClose}
              className="p-1.5 text-gray-400 hover:bg-gray-200 hover:text-gray-700 rounded-full transition-colors"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {cartItems.length > 0 && (
          <div className="mx-6 mt-3 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-center justify-between">
            <span className="font-bold flex items-center gap-1.5">
              <ShoppingCart size={15} className="text-amber-600" />
              {t('cart.active_items_banner', 'Active Client Cart')}: {cartItems.length} {t('cart.items', 'item(s)')} ({formatDZD(existingCartBaseTotal)})
            </span>
            {linkedCustomer && (
              <span className="font-bold text-emerald-700">
                {linkedCustomer.first_name} {linkedCustomer.last_name}
              </span>
            )}
          </div>
        )}

        <div className="p-6 overflow-y-auto custom-scrollbar">
          {pending && !isLoading && (
            <div role="alert" className="rounded-xl border border-amber-500 p-4">
              Confirmation pending. Do not recharge again. Reference {pending}
              {lastStep?.key === pending && <button className="p-3 underline" onClick={() => sendUssdRequest('')}>Check result</button>}
              <button className="p-3 underline" onClick={async () => {
                if (!window.confirm('Has a supervisor reconciled the provider and the original sale?')) return;
                try {
                  await acknowledgeReview('ussd', posSessionId, pending);
                  resetTerminal();
                  onClose();
                } catch (error) {
                  setError(error.message);
                }
              }}>Already reconciled</button>
            </div>
          )}
          {error && (
            <div className="p-3 mb-4 text-red-700 bg-red-100 border border-red-300 rounded-lg font-medium text-sm">
              {error}
            </div>
          )}

          {!pending && !ussdSessionId && !isLoading && !isFinished && !error && (
            <ClientStartSearch
              onPickClient={startForClient}
              onStart={() => sendUssdRequest('1', true)}
              initialClient={selectedClient}
            />
          )}

          {isLoading && (
            <div className="text-center py-8 text-gray-500 font-medium animate-pulse flex flex-col items-center">
              <span className="w-8 h-8 rounded-full border-4 border-red-200 border-t-red-600 animate-spin mb-3"></span>
              {t('ussd.processing')}
            </div>
          )}

          {ussdSessionId && !isLoading && !isFinished && (
            <div className="space-y-4 max-w-md mx-auto">
              {promptText && (
                <div className="p-4 bg-gray-50 rounded-lg border border-gray-200 text-gray-800 font-medium whitespace-pre-line text-sm leading-relaxed">
                  {promptText}
                </div>
              )}
              {promptType === 'pin' ? (
                <button type="button" onClick={() => sendUssdRequest('')}
                  className="rounded-lg bg-red-600 px-4 py-3 font-bold text-white">
                  {t('ussd.submit_response')}
                </button>
              ) : options.length > 0 ? (
                <div className="flex flex-col space-y-2">
                  {options.map((opt, i) => (
                    <button
                      key={`${opt.id}-${i}`}
                      onClick={() => sendUssdRequest(opt.id, false, opt)}
                      className="w-full text-start px-4 py-3 border border-gray-200 hover:border-red-500 hover:bg-red-50 rounded-lg transition-all text-sm group"
                    >
                      <span className="font-bold text-red-600 mx-2 group-hover:text-red-700">{opt.id}.</span>
                      <span className="font-medium text-gray-700 group-hover:text-gray-900">{opt.label}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <form onSubmit={handleInputSubmit} className="flex flex-col space-y-3">
                  {promptType === 'customer_number' && (
                    <RecentNumbers filter={inputValue} onPick={(n) => sendUssdRequest(n)} />
                  )}
                  <input
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 text-gray-900 font-medium"
                    autoFocus
                  />
                  <button
                    type="submit"
                    disabled={!inputValue.trim()}
                    className="w-full bg-red-600 disabled:bg-gray-300 text-white font-bold py-3 rounded-lg transition-colors shadow-sm"
                  >
                    {t('ussd.submit_response')}
                  </button>
                </form>
              )}
            </div>
          )}

          {!pending && (isFinished || error) && ussdSessionId && (
            <div className="mt-2 animate-in fade-in slide-in-from-bottom-4 duration-500">
              {parsedTransaction && !error ? (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between px-4 py-3 bg-blue-50/50 border-b border-blue-100 rounded-lg text-sm gap-3">
                    <div className="text-blue-700 font-medium">
                      {t('ussd.operation')}{' '}
                      {parsedTransaction.operationId !== 'N/A' && (
                        <span className="font-bold mx-1">{parsedTransaction.operationId}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-blue-700 font-bold whitespace-nowrap">{t('ussd.sale_amount')}</label>
                      <input
                        type="number"
                        value={manualAmount}
                        onChange={(e) => setManualAmount(e.target.value)}
                        placeholder={t('common.example_amount')}
                        className="w-24 px-2 py-1.5 text-sm border border-blue-200 rounded text-blue-900 font-bold focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-inner"
                      />
                      <span className="text-blue-800 font-black">{t('common.currency_dzd')}</span>
                    </div>
                  </div>

                  {recordError && clientPhone.length < 9 && (
                    <div className="p-3 text-red-700 bg-red-50 border border-red-200 rounded-lg font-bold text-sm">
                      {recordError}
                    </div>
                  )}

                  <div>
                    <h3 className="text-lg font-bold text-gray-900 mb-4">{t('modal.find_customer')}</h3>
                    {isCheckingClient ? (
                      <div className="flex items-center justify-center py-10 text-gray-500">
                        <RefreshCw className="animate-spin mx-2" size={20} /> {t('ussd.searching')}
                      </div>
                    ) : linkedCustomer ? (
                      <div className="space-y-6">
                        <div className="border-2 border-emerald-400 bg-emerald-50/30 rounded-xl p-5 shadow-sm">
                          <div className="flex items-center gap-2 text-emerald-600 font-bold mb-5 text-lg">
                            <CheckCircle2 size={24} /> {t('ussd.customer_found')}
                          </div>
                          <div className="grid grid-cols-2 gap-y-5 gap-x-4 text-sm mb-5">
                            <div>
                              <div className="text-gray-500 flex items-center gap-1.5 mb-1 text-xs">
                                <User size={14} /> {t('modal.name')}
                              </div>
                              <div className="font-bold text-gray-900 text-base">
                                {linkedCustomer.first_name} {linkedCustomer.last_name}
                              </div>
                            </div>
                            <div>
                              <div className="text-gray-500 flex items-center gap-1.5 mb-1 text-xs">
                                <Phone size={14} /> {t('modal.phone')}
                              </div>
                              <div className="font-bold text-gray-900 text-base">{linkedCustomer.phone_number}</div>
                            </div>
                            <div>
                              <div className="text-gray-500 flex items-center gap-1.5 mb-1 text-xs">
                                <MapPin size={14} /> {t('modal.address')}
                              </div>
                              <div className="font-bold text-gray-900">{linkedCustomer.address || '—'}</div>
                            </div>
                            <div>
                              <div className="text-gray-500 flex items-center gap-1.5 mb-1 text-xs">
                                <Briefcase size={14} /> {t('modal.profession')}
                              </div>
                              <div className="font-bold text-gray-900">{linkedCustomer.profession || '—'}</div>
                            </div>
                          </div>
                          <div className="border-t border-emerald-200/60 pt-4">
                            <div className="grid grid-cols-3 gap-4 text-center mb-3">
                              <div>
                                <div className="text-gray-500 text-xs mb-1">{t('ledger.sim_cards')}</div>
                                <div className="font-bold text-gray-900">
                                  {linkedCustomer.sim_count || linkedCustomer.stats?.sim_count || 0}
                                </div>
                              </div>
                              <div>
                                <div className="text-gray-500 text-xs mb-1">{t('ledger.storm_bundles')}</div>
                                <div className="font-bold text-gray-900">
                                  {linkedCustomer.storm_count || linkedCustomer.stats?.storm_count || 0}
                                </div>
                              </div>
                              <div>
                                <div className="text-gray-500 text-xs mb-1">{t('ledger.products')}</div>
                                <div className="font-bold text-gray-900">
                                  {linkedCustomer.accessory_count || linkedCustomer.stats?.accessory_count || 0}
                                </div>
                              </div>
                            </div>
                            <div className="text-center text-sm font-medium text-emerald-700">
                              {t('modal.total_spent')}{' '}
                              <span className="font-bold">
                                {formatDZD(linkedCustomer.total_spent || linkedCustomer.stats?.total_spent || 0)}
                              </span>
                            </div>
                          </div>
                          <div className="mt-4">
                            <LivePosVisitBanner
                              customer={linkedCustomer}
                              onUpdatedCustomer={(c) => setLinkedCustomer(c)}
                            />
                          </div>
                        </div>
                        {classificationSection}
                        <div className="flex flex-col sm:flex-row gap-3">
                          <button
                            onClick={() => setLinkedCustomer(null)}
                            className="px-4 py-2.5 border border-gray-300 rounded-lg text-gray-700 font-bold hover:bg-gray-50 transition-colors"
                          >
                            {t('ussd.different_customer')}
                          </button>
                          {onAddToCart && (
                            <button
                              type="button"
                              onClick={handleAddUssdToCart}
                              disabled={isConfirmDisabled}
                              className="flex-1 flex items-center justify-center gap-2 border-2 border-orange-600 text-orange-600 hover:bg-orange-50 disabled:opacity-50 font-bold py-2.5 rounded-lg transition-colors"
                            >
                              <Plus size={18} />
                              {t('cart.add_and_continue', 'Add to Cart (+ Another Item)')}
                            </button>
                          )}
                          <button
                            onClick={handleRecordInPOS}
                            disabled={isConfirmDisabled}
                            className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 disabled:cursor-not-allowed text-white font-bold py-2.5 rounded-lg shadow-sm transition-colors"
                          >
                            {isRecordingPOS ? <RefreshCw size={18} className="animate-spin" /> : <CheckCircle2 size={18} />}
                            {isRecordingPOS
                              ? t('ussd.recording')
                              : cartItems.length > 0
                              ? `${t('cart.checkout_all', 'Checkout All')} (${cartItems.length + 1})`
                              : t('ussd.confirm_continue')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="p-5 bg-orange-50 border border-orange-200 rounded-xl shadow-sm space-y-4">
                          <div className="flex items-center justify-between">
                            <div className="text-[12px] font-black text-orange-800 uppercase tracking-wider flex items-center gap-1.5">
                              <UserPlus size={16} strokeWidth={2.5} /> {t('modal.auto_register')}
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={clientPhone}
                                onChange={(e) => setClientPhone(e.target.value)}
                                className="w-32 rounded-lg border border-orange-200 px-2.5 py-1.5 text-xs font-bold text-gray-900 outline-none focus:border-orange-500"
                                placeholder={t('modal.phone')}
                              />
                              <button
                                onClick={() => checkClientExists(clientPhone)}
                                className="p-1.5 bg-orange-200 text-orange-800 hover:bg-orange-300 rounded-lg transition-colors"
                                title={t('ussd.search_again')}
                              >
                                <Search size={16} />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 block">
                                {t('modal.first_name')}
                              </label>
                              <input
                                type="text"
                                value={clientFirstName}
                                onChange={(e) => setClientFirstName(e.target.value)}
                                className="w-full rounded-lg border border-orange-200 p-2.5 text-sm font-bold text-gray-900 outline-none focus:border-orange-500"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 block">
                                {t('modal.last_name')}
                              </label>
                              <input
                                type="text"
                                value={clientLastName}
                                onChange={(e) => setClientLastName(e.target.value)}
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
                                value={clientAddress}
                                onChange={(e) => setClientAddress(e.target.value)}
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
                                value={clientProfession}
                                onChange={(e) => setClientProfession(e.target.value)}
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
                                value={clientReferredByPhone}
                                onChange={(e) => setClientReferredByPhone(e.target.value)}
                                className="w-full rounded-lg border border-red-200 p-2.5 text-sm font-bold text-gray-900 outline-none focus:border-red-500"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="text-xs font-bold text-gray-400 mt-2 italic text-center">
                          {t('modal.unregistered_walkin')}
                        </div>

                        {classificationSection}

                        <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {onAddToCart && (
                            <button
                              type="button"
                              onClick={handleAddUssdToCart}
                              disabled={isConfirmDisabled}
                              className="w-full flex items-center justify-center gap-2 border-2 border-orange-600 text-orange-600 hover:bg-orange-50 disabled:opacity-50 font-bold py-3.5 rounded-xl transition-colors text-base"
                            >
                              <Plus size={18} />
                              {t('cart.add_and_continue', 'Add to Cart (+ Another Item)')}
                            </button>
                          )}
                          <button
                            onClick={handleRecordInPOS}
                            disabled={isConfirmDisabled}
                            className={`w-full flex items-center justify-center gap-2 text-white font-bold py-3.5 rounded-xl shadow-sm transition-colors text-base ${
                              !onAddToCart ? 'sm:col-span-2' : ''
                            } ${
                              isCreatingNew
                                ? 'bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400'
                                : 'bg-red-600 hover:bg-red-700 disabled:bg-red-400'
                            }`}
                          >
                            {isRecordingPOS ? <RefreshCw size={20} className="animate-spin" /> : <span>+</span>}
                            {isRecordingPOS
                              ? t('ussd.recording')
                              : cartItems.length > 0
                              ? `${t('cart.checkout_all', 'Checkout All')} (${cartItems.length + 1})`
                              : isCreatingNew
                              ? t('ussd.create_continue')
                              : t('ussd.confirm_continue')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                !error && (
                  <div className="p-4 bg-green-50 border border-green-200 text-green-800 rounded-lg font-medium whitespace-pre-line text-sm text-center">
                    {promptText || t('ussd.transaction_complete')}
                  </div>
                )
              )}
              <div className="text-center mt-6">
                <button
                  onClick={resetTerminal}
                  className="text-gray-500 font-bold hover:text-gray-700 transition-colors text-sm underline underline-offset-4"
                >
                  {t('ussd.start_new_session')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

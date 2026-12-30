import { useAuth } from '../../hooks/useAuth';
import { canUseGlobalFinance } from '../../utils/capabilities';
import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useState, useCallback, useEffect } from 'react';
import api from '../../api/axios';
import { useLanguage } from '../../context/LanguageContext';
import {
  Clock, Ban, RefreshCw, Smartphone, Zap, CreditCard, AlertTriangle, XCircle, Printer,
  Receipt, Wallet, CheckCircle2,
} from 'lucide-react';

const DEDUCTION_TYPES = new Set(['debt', 'card', 'expense', 'advance']);
const RECEIPTABLE_TYPES = new Set(['sim', 'storm', 'accessory', 'debt', 'debt_repayment']);

export default function TransactionLedger({
  sessionId,
  refreshTrigger,
  onVoidSuccess,
  onReprintReceipt,
}) {
  const { user } = useAuth();
  const canVoid = canUseGlobalFinance(user);
  const [transactions, setTransactions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const { t } = useLanguage();

  const [errorDialog, setErrorDialog] = useState({ isOpen: false, message: '' });
  const [voidDialog, setVoidDialog] = useState({
    isOpen: false,
    type: '',
    id: '',
    description: '',
    amount: 0,
  });
  const [voidReason, setVoidReason] = useState('');

  // Multi-select state so cashier can also combine any recorded ledger rows into one receipt
  const [selectedKeys, setSelectedKeys] = useState([]);

  const closeError = () => setErrorDialog({ isOpen: false, message: '' });
  const showError = (msg) => setErrorDialog({ isOpen: true, message: msg });
  const closeVoidModal = () => {
    setVoidDialog({ isOpen: false, type: '', id: '', description: '', amount: 0 });
    setVoidReason('');
  };

  const fetchHistory = useCallback(async () => {
    try {
      setIsLoading(true);
      const response = await api.get(`/sessions/${sessionId}/history`);
      setTransactions(response.data.data || []);
      setSelectedKeys([]);
    } catch (err) {
      console.error('Failed to fetch history', err);
    } finally {
      setIsLoading(false);
    }
  }, [sessionId]);

  useEffect(() => sessionId ? scheduleLoad(fetchHistory) : undefined, [fetchHistory, sessionId, refreshTrigger]);

  const promptVoid = (transaction) => {
    setVoidDialog({
      isOpen: true,
      type: transaction.type,
      id: transaction.id,
      description: transaction.description,
      amount: transaction.amount,
    });
    setVoidReason('');
  };

  const executeVoid = async () => {
    const trimmed = voidReason.trim();
    if (!trimmed) {
      showError(t('ledger.provide_void_reason'));
      return;
    }
    try {
      if (voidDialog.type === 'expense') {
        await api.post(`/finances/expenses/${voidDialog.id}/void`, { reason: trimmed });
      } else if (voidDialog.type === 'advance') {
        await api.post(`/advances/${voidDialog.id}/void`, { reason: trimmed });
      } else {
        await api.post(`/sales/${voidDialog.type}/${voidDialog.id}/void`, { reason: trimmed });
      }
      fetchHistory();
      if (onVoidSuccess) onVoidSuccess();
      closeVoidModal();
    } catch (err) {
      closeVoidModal();
      showError(err.response?.data?.message || t('common.action_failed'));
    }
  };

  const toggleSelectTxn = (txn) => {
    if (txn.is_voided || !RECEIPTABLE_TYPES.has(txn.type)) return;
    const key = `${txn.type}-${txn.id}`;
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handlePrintCombinedSelected = () => {
    if (!onReprintReceipt || selectedKeys.length === 0) return;
    const chosen = transactions.filter(
      (tx) => !tx.is_voided && selectedKeys.includes(`${tx.type}-${tx.id}`)
    );
    if (chosen.length === 0) return;

    const totalSubtotal = chosen.reduce(
      (sum, tx) => sum + Number(tx.original_price ?? tx.amount ?? 0),
      0
    );
    const totalManualDiscount = chosen.reduce(
      (sum, tx) => sum + Number(tx.discount_amount ?? 0),
      0
    );
    const totalLoyaltyDiscount = chosen.reduce(
      (sum, tx) => sum + Number(tx.loyalty_discount ?? 0),
      0
    );
    const totalAmount = chosen.reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    const totalPtsEarned = chosen.reduce((sum, tx) => sum + Number(tx.points_earned || 0), 0);
    const totalPtsRedeemed = chosen.reduce((sum, tx) => sum + Number(tx.points_redeemed || 0), 0);
    const firstWithCustomer = chosen.find((tx) => tx.customer_name);

    onReprintReceipt({
      id: chosen[0].id,
      ticket_id:
        chosen.length > 1 ? `${chosen[0].id}-${chosen.length}` : String(chosen[0].id),
      type: chosen.length === 1 ? chosen[0].type : 'multi',
      is_batch: chosen.length > 1,
      items: chosen,
      description: chosen.map((tx) => tx.description).join(' + '),
      created_at: chosen[0].created_at,
      subtotal: totalSubtotal,
      discount_total: totalManualDiscount,
      loyalty_discount_total: totalLoyaltyDiscount,
      amount: totalAmount,
      ...(firstWithCustomer?.customer_name
        ? { customer_name: firstWithCustomer.customer_name }
        : {}),
      ...(firstWithCustomer?.customer_phone
        ? { customer_phone: firstWithCustomer.customer_phone }
        : {}),
      points_earned: totalPtsEarned,
      points_redeemed: totalPtsRedeemed,
      new_points_balance: firstWithCustomer?.new_points_balance || 0,
    });
    setSelectedKeys([]);
  };

  const formatDZD = (amount) =>
    new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD' }).format(amount || 0);

  const getIcon = (type) => {
    switch (type) {
      case 'sim':
        return <Smartphone size={16} className="text-red-500" />;
      case 'storm':
        return <Zap size={16} className="text-orange-500" />;
      case 'accessory':
        return <CreditCard size={16} className="text-blue-500" />;
      case 'debt':
        return <AlertTriangle size={16} className="text-red-500" />;
      case 'debt_repayment':
        return <CheckCircle2 size={16} className="text-emerald-600" />;
      case 'card':
        return <CreditCard size={16} className="text-indigo-600" />;
      case 'expense':
        return <Receipt size={16} className="text-amber-600" />;
      case 'advance':
        return <Wallet size={16} className="text-purple-600" />;
      default:
        return <Clock size={16} />;
    }
  };

  const getTypeBadge = (type) => {
    switch (type) {
      case 'debt':
        return (
          <span className="bg-red-100 text-red-700 text-[9px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider whitespace-nowrap">
            {t('debt.title', 'Debt')}
          </span>
        );
      case 'debt_repayment':
        return (
          <span className="bg-emerald-100 text-emerald-700 text-[9px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider whitespace-nowrap">
            {t('debt.repay_title', 'Debt Repaid')}
          </span>
        );
      case 'card':
        return (
          <span className="bg-indigo-100 text-indigo-700 text-[9px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider whitespace-nowrap">
            {t('cardpay.title', 'Card')}
          </span>
        );
      case 'expense':
        return (
          <span className="bg-amber-100 text-amber-800 text-[9px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider whitespace-nowrap">
            {t('expense.title', 'Expense')}
          </span>
        );
      case 'advance':
        return (
          <span className="bg-purple-100 text-purple-700 text-[9px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider whitespace-nowrap">
            {t('advances.advance', 'Advance')}
          </span>
        );
      default:
        return null;
    }
  };

  const simTransactions = transactions.filter((tx) => tx.type === 'sim');
  const stormTransactions = transactions.filter((tx) => tx.type === 'storm');
  const otherTransactions = transactions.filter(
    (tx) => tx.type !== 'sim' && tx.type !== 'storm'
  );

  const renderTransactionCard = (txn) => {
    const key = `${txn.type}-${txn.id}`;
    const isSelected = selectedKeys.includes(key);
    const isDeduction = DEDUCTION_TYPES.has(txn.type);
    const canReprint = RECEIPTABLE_TYPES.has(txn.type);
    const hasManualDiscount = Number(txn.discount_amount || 0) > 0;

    return (
      <div
        key={key}
        className={`flex items-center justify-between p-3 rounded-xl border transition-colors ${
          txn.is_voided
            ? 'bg-red-50/50 border-red-100 opacity-75'
            : isSelected
            ? 'bg-amber-50/70 border-amber-400 shadow-sm'
            : 'bg-white border-gray-100 hover:border-gray-300 shadow-sm'
        }`}
      >
        <div className="flex items-center gap-2.5 overflow-hidden">
          {!txn.is_voided && onReprintReceipt && canReprint && (
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => toggleSelectTxn(txn)}
              title={t('ledger.select_for_combined_receipt', 'Select to combine onto one receipt')}
              className="h-4 w-4 rounded border-gray-300 text-red-600 focus:ring-red-500 shrink-0 cursor-pointer"
            />
          )}
          <div
            className={`p-2 rounded-full shrink-0 ${
              txn.is_voided ? 'bg-red-100' : 'bg-gray-50'
            }`}
          >
            {txn.is_voided ? <Ban size={16} className="text-red-500" /> : getIcon(txn.type)}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p
                className={`text-sm font-bold truncate ${
                  txn.is_voided ? 'text-gray-500 line-through' : 'text-gray-900'
                }`}
                title={txn.description}
              >
                {txn.description}
              </p>
              {getTypeBadge(txn.type)}
              {(txn.points_redeemed > 0 || hasManualDiscount) && !txn.is_voided && (
                <span className="bg-purple-100 text-purple-700 text-[9px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider whitespace-nowrap">
                  {t('ledger.discounted')}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              <p className="text-xs text-gray-400 font-medium">
                {new Date(txn.created_at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
              {txn.customer_name && (
                <span className="text-[10px] font-bold text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded truncate max-w-[120px]">
                  {txn.customer_name}
                </span>
              )}
              {txn.points_earned > 0 && !txn.is_voided && (
                <span className="text-[10px] font-bold text-green-600 flex items-center gap-0.5">
                  +{Math.floor(txn.points_earned)} {t('ledger.pts')}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-end shrink-0 ml-2">
          <span
            className={`text-sm font-black tracking-tight ${
              txn.is_voided
                ? 'text-gray-400 line-through'
                : isDeduction
                ? 'text-red-600'
                : 'text-green-600'
            }`}
          >
            {isDeduction ? '-' : '+'}
            {formatDZD(txn.amount)}
          </span>

          {!txn.is_voided ? (
            <div className="flex items-center gap-1.5 mt-1">
              {onReprintReceipt && canReprint && (
                <button
                  type="button"
                  onClick={() =>
                    onReprintReceipt({
                      ...txn,
                      subtotal: Number(txn.original_price ?? txn.amount ?? 0),
                      discount_total: Number(txn.discount_amount ?? 0),
                      loyalty_discount_total: Number(txn.loyalty_discount ?? 0),
                    })
                  }
                  title={t('receipt.print', 'Print Receipt')}
                  className="text-[10px] font-bold text-gray-600 hover:text-gray-900 border border-gray-200 hover:bg-gray-100 px-1.5 py-0.5 rounded transition-colors flex items-center gap-1"
                >
                  <Printer size={11} />
                </button>
              )}
              {canVoid && (<button
                onClick={() => promptVoid(txn)}
                className="text-[10px] font-bold text-red-600 hover:text-white border border-red-200 hover:bg-red-600 px-2 py-0.5 rounded transition-colors"
              >
                {t('ledger.void')}
              </button>)}
            </div>
          ) : (
            <span className="text-[10px] font-bold text-red-500 px-2 py-0.5 bg-red-50 rounded mt-1">
              {t('ledger.voided')}
            </span>
          )}
        </div>
      </div>
    );
  };

  if (isLoading) {
    return (
      <div className="p-6 flex justify-center">
        <RefreshCw className="animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-sm ring-1 ring-gray-200">
      <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex flex-wrap justify-between items-center gap-3 rounded-t-xl">
        <h3 className="font-semibold text-gray-900 flex items-center gap-2">
          <Clock size={18} className="text-gray-500" /> {t('ledger.title')}
        </h3>
        <div className="flex items-center gap-3">
          {selectedKeys.length > 0 && onReprintReceipt && (
            <button
              type="button"
              onClick={handlePrintCombinedSelected}
              className="flex items-center gap-1.5 bg-gray-900 hover:bg-black text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-sm transition-colors"
            >
              <Printer size={14} />
              {t('ledger.print_selected_receipt', 'Print 1 Combined Receipt')} ({selectedKeys.length})
            </button>
          )}
          <button
            onClick={fetchHistory}
            className="text-gray-500 hover:text-red-600 transition-colors flex items-center gap-1 text-sm font-medium"
          >
            <RefreshCw size={14} /> {t('common.refresh')}
          </button>
        </div>
      </div>

      <div className="p-6">
        {transactions.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-10">{t('ledger.no_transactions')}</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            <div className="space-y-3">
              <div className="bg-red-50 border border-red-100 text-red-800 font-bold py-2.5 px-4 rounded-xl flex justify-between items-center">
                <span className="flex items-center gap-2">
                  <Smartphone size={16} /> {t('ledger.sim_cards')}
                </span>
                <span className="bg-white text-red-600 px-2.5 py-0.5 rounded-full text-xs shadow-sm">
                  {simTransactions.length}
                </span>
              </div>
              <div className="space-y-2">
                {simTransactions.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-4">
                    {t('ledger.no_sim_sales')}
                  </p>
                ) : (
                  simTransactions.map(renderTransactionCard)
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div className="bg-orange-50 border border-orange-100 text-orange-800 font-bold py-2.5 px-4 rounded-xl flex justify-between items-center">
                <span className="flex items-center gap-2">
                  <Zap size={16} /> {t('ledger.storm_bundles')}
                </span>
                <span className="bg-white text-orange-600 px-2.5 py-0.5 rounded-full text-xs shadow-sm">
                  {stormTransactions.length}
                </span>
              </div>
              <div className="space-y-2">
                {stormTransactions.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-4">
                    {t('ledger.no_storm_sales')}
                  </p>
                ) : (
                  stormTransactions.map(renderTransactionCard)
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div className="bg-blue-50 border border-blue-100 text-blue-800 font-bold py-2.5 px-4 rounded-xl flex justify-between items-center">
                <span className="flex items-center gap-2">
                  <CreditCard size={16} /> {t('ledger.products')}
                </span>
                <span className="bg-white text-blue-600 px-2.5 py-0.5 rounded-full text-xs shadow-sm">
                  {otherTransactions.length}
                </span>
              </div>
              <div className="space-y-2">
                {otherTransactions.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-4">
                    {t('ledger.no_other_sales')}
                  </p>
                ) : (
                  otherTransactions.map(renderTransactionCard)
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {errorDialog.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-sm transition-opacity">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl ring-1 ring-gray-200 text-center">
            <XCircle className="mx-auto h-12 w-12 text-red-500 mb-4" />
            <h3 className="text-lg font-semibold text-gray-900">{t('common.action_failed')}</h3>
            <p className="mt-2 text-sm text-gray-600">{errorDialog.message}</p>
            <div className="mt-6">
              <button
                type="button"
                onClick={closeError}
                className="w-full rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-red-700 transition-colors"
              >
                {t('common.dismiss')}
              </button>
            </div>
          </div>
        </div>
      )}

      {voidDialog.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-sm transition-opacity">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl ring-1 ring-gray-200">
            <div className="flex items-start gap-4">
              <div className="flex shrink-0 items-center justify-center rounded-full bg-red-100 p-3">
                <Ban className="h-6 w-6 text-red-600" />
              </div>
              <div className="mt-1 w-full">
                <h3 className="text-lg font-semibold text-gray-900">
                  {t('ledger.void_transaction_title')}
                </h3>
                <p className="mt-2 text-sm text-gray-600">{t('ledger.void_prompt')}</p>
                <div className="mt-4 p-3 bg-gray-50 rounded-lg border border-gray-200">
                  <p className="text-sm font-medium text-gray-900">{voidDialog.description}</p>
                  <p className="text-sm font-bold text-gray-900 mt-1">
                    {formatDZD(voidDialog.amount)}
                  </p>
                </div>
                <div className="mt-4">
                  <label
                    htmlFor="voidReason"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    {t('ledger.void_reason_label')} <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="voidReason"
                    type="text"
                    value={voidReason}
                    onChange={(e) => setVoidReason(e.target.value)}
                    placeholder={t('ledger.void_reason_placeholder')}
                    className="block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500"
                    autoFocus
                  />
                </div>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeVoidModal}
                className="rounded-md bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50 transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={executeVoid}
                className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-red-700 transition-colors"
              >
                {t('ledger.confirm_void')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { scheduleLoad } from '../../hooks/scheduleLoad';
import { useEffectEvent, useState, useEffect, useMemo } from 'react';
import api from '../../api/axios';
import { useLanguage } from '../../context/LanguageContext';
import { Layers, Building2, RefreshCw, ArrowRightLeft, Shield, AlertCircle, CheckCircle2, X, PlusCircle, AlertTriangle, Database } from 'lucide-react';

export default function ManageSimStock() {
  const { t } = useLanguage();
  const [balances, setBalances] = useState({ admin: 0, stores: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  const [showModal, setShowModal] = useState(false);
  const [transferType, setTransferType] = useState('admin_to_store'); 
  const [formData, setFormData] = useState({ store_id: '', quantity: '' });
  const [submitting, setSubmitting] = useState(false);


  const fetchBalances = async () => {
    try { 
      setLoading(true); 
      const res = await api.get('/stock/balances'); 
      setBalances(res.data.data); 
    } catch {
      setError(t('common.action_failed')); 
    } finally { 
      setLoading(false); 
    }
  };

  const onFetchBalances = useEffectEvent(fetchBalances);
  useEffect(() => scheduleLoad(() => onFetchBalances()), []);
  const handleSubmit = async (e) => {
    e.preventDefault(); 
    setSubmitting(true); 
    setError(''); 
    setSuccess('');
    
    try {
      if (transferType === 'adjust_admin') {
        await api.post('/stock/admin/adjust', { quantity: parseInt(formData.quantity, 10) });
        setSuccess(t('simstock.vault_updated'));
      } else {
        const isToStore = transferType === 'admin_to_store';
        await api.post('/stock/transfer', { 
          from_type: isToStore ? 'admin' : 'store', 
          from_id: isToStore ? 1 : formData.store_id, 
          to_type: isToStore ? 'store' : 'admin', 
          to_id: isToStore ? formData.store_id : 1, 
          quantity: parseInt(formData.quantity, 10) 
        });
        setSuccess(t('simstock.transfer_success'));
      }
      setShowModal(false); 
      setFormData({ store_id: '', quantity: '' }); 
      fetchBalances(); 
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) { 
      setError(err.response?.data?.message || t('common.action_failed')); 
    } finally { 
      setSubmitting(false); 
    }
  };

  const openModal = (type, prefillStoreId = '') => { 
    setTransferType(type); 
    setFormData({ store_id: prefillStoreId, quantity: '' }); 
    setShowModal(true); 
  };

  // Calculate Global Inventory Stats
  const globalStats = useMemo(() => {
    const storesTotal = balances.stores.reduce((acc, store) => acc + store.quantity, 0);
    const totalOwned = balances.admin + storesTotal;
    const allocatedPercentage = totalOwned > 0 ? Math.round((storesTotal / totalOwned) * 100) : 0;
    
    return {
      storesTotal,
      totalOwned,
      allocatedPercentage
    };
  }, [balances]);

  if (loading) return <div className="flex justify-center p-12"><RefreshCw className="animate-spin text-red-600" size={32} /></div>;

  return (
    <div className="space-y-6 pb-12 max-w-5xl mx-auto text-start">
      
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2 tracking-tight">
            <Layers className="text-red-600" /> {t('manage.stock_title', 'SIM Inventory')}
          </h1>
          <p className="text-sm text-gray-500 font-medium mt-1">{t('simstock.subtitle')}</p>
        </div>
        <button onClick={fetchBalances} className="flex items-center gap-2 bg-white border border-gray-300 px-4 py-2.5 rounded-xl text-sm font-bold text-gray-700 hover:bg-gray-50 shadow-sm active:scale-95 transition-all">
          <RefreshCw size={16} /> {t('common.refresh')}
        </button>
      </div>

      {error && <div className="p-4 bg-red-50 text-red-700 font-bold text-sm border border-red-200 rounded-xl flex items-center gap-2"><AlertCircle size={18}/> {error}</div>}
      {success && <div className="p-4 bg-green-50 text-green-700 font-bold text-sm border border-green-200 rounded-xl flex items-center gap-2"><CheckCircle2 size={18}/> {success}</div>}

      {/* GLOBAL STATS ROW */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('manage.total_owned', 'Total Owned SIMs')}</p>
          <p className="mt-1 text-2xl font-black text-gray-900 flex items-center gap-2">
            <Database size={20} className="text-blue-500" />
            {globalStats.totalOwned.toLocaleString()}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('manage.allocated_stores', 'In Stores')}</p>
          <p className="mt-1 text-2xl font-black text-indigo-600 flex items-center gap-2">
            <Building2 size={20} className="opacity-70" />
            {globalStats.storesTotal.toLocaleString()}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('manage.in_vault', 'In Vault')}</p>
          <p className="mt-1 text-2xl font-black text-red-600 flex items-center gap-2">
            <Shield size={20} className="opacity-70" />
            {balances.admin.toLocaleString()}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('manage.allocated_percent', 'Allocated')}</p>
          <div className="mt-1 flex items-center gap-3">
            <p className="text-2xl font-black text-gray-900">{globalStats.allocatedPercentage}%</p>
            <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
              <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${globalStats.allocatedPercentage}%` }}></div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* ADMIN VAULT CARD */}
        <div className="bg-gray-900 p-6 rounded-2xl shadow-xl flex flex-col justify-between relative overflow-hidden border border-gray-800">
          {/* Background decoration */}
          <Shield size={120} className="absolute -right-4 -bottom-4 text-gray-800 opacity-50" />
          
          <div className="relative z-10">
            <div className="flex justify-between items-start mb-6">
              <h2 className="text-sm font-black uppercase tracking-wider text-gray-400 flex items-center gap-2">
                <Shield size={18} className="text-red-500"/> {t('manage.admin_vault')}
              </h2>
              <button onClick={() => openModal('adjust_admin')} className="text-red-500 hover:text-red-400 transition-colors bg-white/10 p-1.5 rounded-lg" title={t('simstock.adjust_vault_tip')}>
                <PlusCircle size={20} />
              </button>
            </div>
            <div className="text-6xl font-black text-white">
              {balances.admin.toLocaleString()} 
              <span className="text-xl text-gray-500 font-bold ml-2">{t('simstock.sims_unit')}</span>
            </div>
            <p className="text-xs text-gray-400 mt-2 font-medium">{t('simstock.vault_desc')}</p>
          </div>
          
          <button onClick={() => openModal('admin_to_store')} className="mt-10 relative z-10 w-full flex items-center justify-center gap-2 bg-red-600 hover:bg-red-500 text-white font-bold py-3.5 rounded-xl shadow-lg transition-all active:scale-95">
            <ArrowRightLeft size={18} /> {t('manage.send_store')}
          </button>
        </div>

        {/* SHARED STORES INVENTORY */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
          <h2 className="text-sm font-black uppercase tracking-wider text-gray-500 mb-6 flex items-center gap-2">
            <Building2 size={18} className="text-indigo-500"/> {t('manage.shared_inv', 'Store Allocations')}
          </h2>
          
          <div className="space-y-4 overflow-y-auto max-h-[300px] custom-scrollbar pr-2">
            {balances.stores.length === 0 ? (
              <div className="text-center py-8 text-gray-400 text-sm font-bold">{t('simstock.no_active_stores')}</div>
            ) : (
              balances.stores.map(s => {
                const isLow = s.quantity <= 10;
                
                return (
                  <div key={s.id} className={`p-4 rounded-xl border ${isLow ? 'bg-red-50/50 border-red-200' : 'bg-gray-50/50 border-gray-200'} flex items-center justify-between hover:border-indigo-300 transition-colors group`}>
                    <div>
                      <div className="font-bold text-gray-900 text-lg flex items-center gap-2">
                        {s.name}
                        {isLow && <AlertTriangle size={14} className="text-red-500 animate-pulse" title={t('simstock.low_warning')} />}
                      </div>
                      <div className={`text-sm font-black mt-0.5 ${isLow ? 'text-red-600' : 'text-indigo-600'}`}>
                        {s.quantity.toLocaleString()} {t('manage.sims_avail')}
                      </div>
                    </div>
                    
                    <button 
                      onClick={() => openModal('store_to_admin', s.id)} 
                      title={t('simstock.recall_vault')}
                      className="bg-white border border-gray-300 text-gray-600 hover:bg-red-50 hover:text-red-600 hover:border-red-200 p-2.5 rounded-lg shadow-sm transition-colors"
                    >
                      <ArrowRightLeft size={18} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* TRANSFER/ADJUST MODAL */}
      {showModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-start">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between p-5 border-b border-gray-100 bg-gray-50 rounded-t-2xl">
              <h3 className="font-black text-lg text-gray-900 flex items-center gap-2">
                {transferType === 'adjust_admin' ? (
                  <><Shield size={20} className="text-red-600" /> {t('manage.update_vault', 'Update Vault')}</>
                ) : (
                  <><ArrowRightLeft size={20} className="text-blue-600" /> {t('manage.transfer_sims', 'Transfer SIMs')}</>
                )}
              </h3>
              <button onClick={() => setShowModal(false)} className="bg-white border border-gray-200 p-1.5 rounded-full text-gray-400 hover:text-gray-700 shadow-sm transition-colors">
                <X size={20}/>
              </button>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              
              {/* Contextual Helpers */}
              {transferType === 'adjust_admin' && (
                <div className="bg-red-50 p-3 rounded-lg border border-red-100 text-xs text-red-800 font-medium">
                  {t('simstock.vault_correct_hint')}
                </div>
              )}
              {transferType === 'admin_to_store' && (
                <div className="bg-blue-50 p-3 rounded-lg border border-blue-100 text-xs text-blue-800 font-medium">
                  {t('simstock.send_to_store_hint')}
                </div>
              )}
              {transferType === 'store_to_admin' && (
                <div className="bg-amber-50 p-3 rounded-lg border border-amber-100 text-xs text-amber-800 font-medium">
                  {t('simstock.recall_hint')}
                </div>
              )}

              {/* Store Selection (Hidden for direct vault adjustments) */}
              {transferType !== 'adjust_admin' && (
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                    {transferType === 'admin_to_store' ? t('manage.dest_store', 'Destination Store') : t('manage.source_store', 'Source Store')}
                  </label>
                  <select required value={formData.store_id} onChange={e => setFormData({...formData, store_id: e.target.value})} className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm font-bold outline-none bg-white focus:border-blue-500">
                    <option value="">-- {t('common.choose', 'Choose a store')} --</option>
                    {balances.stores.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.quantity} {t('manage.sims_avail', 'available')})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              
              {/* Quantity Input */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  {transferType === 'adjust_admin' ? t('manage.new_total_qty', 'New Total Quantity') : t('manage.qty_transfer', 'Quantity to Transfer')}
                </label>
                <input 
                  required 
                  type="number" 
                  min={transferType === 'adjust_admin' ? undefined : "1"} 
                  value={formData.quantity} 
                  onChange={e => setFormData({...formData, quantity: e.target.value})} 
                  className="w-full rounded-xl border border-gray-300 px-4 py-3 text-lg font-black text-gray-900 outline-none focus:border-blue-500" 
                  autoFocus 
                  placeholder="e.g. 50"
                />
              </div>

              {/* Footer Actions */}
              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 mt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-5 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors">
                  {t('common.cancel')}
                </button>
                <button type="submit" disabled={submitting} className={`px-6 py-3 text-sm font-bold text-white rounded-xl disabled:opacity-50 flex items-center gap-2 transition-all active:scale-95 shadow-sm ${transferType === 'adjust_admin' ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'}`}>
                  {submitting && <RefreshCw size={16} className="animate-spin" />} 
                  {t('common.confirm', 'Confirm')}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}
    </div>
  );
}

import { useState, useEffect, useMemo } from 'react';
import api from '../../api/axios';
import { useAdminData } from '../../context/AdminDataContext';
import { useLanguage } from '../../context/LanguageContext';
import { 
  Users, Plus, Pencil, Trash2, X, RefreshCw, Eye, EyeOff, 
  ShieldAlert, ShieldOff, Search, UserCog, UserCheck, ShieldCheck,
  Building2, KeyRound
} from 'lucide-react';

const WEEKDAYS = [
  { value: '5', label: 'Fri' },
  { value: '6', label: 'Sat' },
  { value: '0', label: 'Sun' },
  { value: '1', label: 'Mon' },
  { value: '2', label: 'Tue' },
  { value: '3', label: 'Wed' },
  { value: '4', label: 'Thu' },
];
const parseDaysOffList = (raw) =>
  String(raw || '')
    .split(',')
    .map((x) => x.trim())
    .filter((x) => /^[0-6]$/.test(x));

const inputCls = 'w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-white';
const labelCls = 'block text-xs font-bold text-gray-500 mb-1.5 uppercase tracking-wider';

// Modernized On/off switch used for per-user verification steps
function Toggle({ checked, onChange, label, hint }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-gray-200 bg-gray-50/50 p-4 transition-colors hover:bg-gray-50">
      <div>
        <p className="text-sm font-bold text-gray-900">{label}</p>
        <p className="mt-0.5 text-xs font-medium text-gray-500 leading-snug">{hint}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${checked ? 'bg-emerald-500' : 'bg-gray-300'}`}
      >
        <span className={`absolute top-1 start-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5 rtl:-translate-x-5' : ''}`} />
      </button>
    </div>
  );
}

const EMPTY_LIST = [];

export default function ManageUsers() {
  const { adminData, isPreloading, refreshAdminData } = useAdminData();
  const { t } = useLanguage();
  const users = adminData.users || EMPTY_LIST;
  
  const [loadedStores, setStores] = useState([]);
  const stores = adminData.stores?.length ? adminData.stores : loadedStores;
  const [searchTerm, setSearchTerm] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({ 
    full_name: '', username: '', password: '', phone: '', mfa_sms_required: false, mfa_totp_required: false, role: 'cashier', store_id: '', work_start_time: '08:00', days_off: '' 
  });

  useEffect(() => {
    if (!adminData.stores?.length) {
      api.get('/stores')
         .then(res => setStores(res.data.data || res.data || []))
         .catch(err => console.error('Failed to fetch stores', err));
    }
  }, [adminData.stores]);

  const stats = useMemo(() => {
    let admins = 0, cashiers = 0, mfaSecured = 0;
    users.forEach(u => {
      if (u.role === 'admin') admins++;
      if (u.role === 'cashier') cashiers++;
      if (u.mfa_sms_required || u.mfa_totp_required) mfaSecured++;
    });
    return { total: users.length, admins, cashiers, mfaSecured };
  }, [users]);

  const visibleUsers = useMemo(() => {
    if (!searchTerm.trim()) return users;
    const term = searchTerm.toLowerCase();
    return users.filter(u => 
      u.full_name.toLowerCase().includes(term) || 
      u.username.toLowerCase().includes(term) || 
      (u.phone && u.phone.includes(term))
    );
  }, [users, searchTerm]);

  const handleInputChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await api.post('/users', {
        ...formData,
        store_id: formData.store_id ? Number(formData.store_id) : null
      });
      setFormData({ full_name: '', username: '', password: '', phone: '', mfa_sms_required: false, mfa_totp_required: false, role: 'cashier', store_id: '', work_start_time: '08:00', days_off: '' });
      setIsAdding(false);
      await refreshAdminData();
    } catch (err) {
      alert(err.response?.data?.message || t('common.action_failed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditSubmit = async (e, updatedData) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await api.patch(`/users/${editingUser.id}`, {
        full_name: updatedData.full_name,
        username: updatedData.username,
        phone: updatedData.phone,
        mfa_sms_required: updatedData.mfa_sms_required,
        mfa_totp_required: updatedData.mfa_totp_required,
        store_id: updatedData.store_id ? Number(updatedData.store_id) : null,
        work_start_time: updatedData.work_start_time || '08:00',
        days_off: updatedData.days_off ?? '',
        password: updatedData.password || undefined 
      });
      setEditingUser(null);
      await refreshAdminData();
    } catch (err) {
      alert(err.response?.data?.message || t('common.action_failed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const promptDeactivate = async (id) => {
    if(!window.confirm(`Are you sure you want to deactivate this user?`)) return;
    try {
      await api.delete(`/users/${id}`);
      await refreshAdminData();
    } catch {
      alert(t('common.action_failed'));
    }
  };

  const promptResetMfa = async (u) => {
    if (!window.confirm(t('manage.mfa_reset_confirm', 'Are you sure you want to reset MFA for this user? They will need to re-enroll.'))) return;
    try {
      await api.post(`/users/${u.id}/reset-mfa`);
      await refreshAdminData();
      alert(t('manage.mfa_reset_done', 'MFA has been successfully reset.'));
    } catch (err) {
      alert(err.response?.data?.message || t('common.action_failed'));
    }
  };

  if (isPreloading) return <div className="p-12 flex justify-center"><RefreshCw className="animate-spin text-blue-600" size={32} /></div>;

  return (
    <div className="space-y-6 text-start pb-12 relative">
      
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-gray-200 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2 tracking-tight">
            <Users className="text-blue-600" /> {t('manage.staff_title', 'Staff & User Management')}
          </h1>
          <p className="text-sm text-gray-500 font-medium mt-1">{t('users.subtitle')}</p>
        </div>
        <button 
          onClick={() => setIsAdding(!isAdding)} 
          className="bg-blue-600 text-white px-5 py-2.5 rounded-xl font-bold hover:bg-blue-700 flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95 w-full sm:w-auto"
        >
          {isAdding ? <X size={18}/> : <Plus size={18}/>} 
          {isAdding ? t('common.cancel') : t('manage.add_user', 'Add New User')}
        </button>
      </div>

      {/* KPI DASHBOARD */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('users.total_users')}</p>
          <p className="mt-1 text-2xl font-black text-gray-900 flex items-center gap-2">
            <Users size={20} className="text-blue-500" /> {stats.total}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('users.administrators')}</p>
          <p className="mt-1 text-2xl font-black text-purple-700 flex items-center gap-2">
            <UserCog size={20} className="opacity-70" /> {stats.admins}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('users.active_cashiers')}</p>
          <p className="mt-1 text-2xl font-black text-indigo-600 flex items-center gap-2">
            <UserCheck size={20} className="opacity-70" /> {stats.cashiers}
          </p>
        </div>
        <div className="bg-emerald-50/50 p-4 rounded-2xl shadow-sm border border-emerald-100">
          <p className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">{t('users.mfa_secured')}</p>
          <p className="mt-1 text-2xl font-black text-emerald-700 flex items-center gap-2">
            <ShieldCheck size={20} className="opacity-70" /> {stats.mfaSecured}
          </p>
        </div>
      </div>

      {/* SEARCH BAR */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200">
        <div className="relative w-full md:w-96">
          <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center pl-4 rtl:pr-4">
            <Search size={18} className="text-gray-400" />
          </div>
          <input 
            type="text" 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t('manage.search_user', 'Search by name, username, or phone...')}
            className={`${inputCls} pl-11 rtl:pr-11 py-2`} 
          />
        </div>
      </div>

      {/* ADD USER FORM */}
      {isAdding && (
         <div className="bg-white p-6 rounded-3xl shadow-xl border border-blue-200 animate-in fade-in slide-in-from-top-4 duration-300">
           <h2 className="text-lg font-black text-gray-900 mb-6 border-b border-gray-100 pb-3">{t('manage.create_account', 'Create User Account')}</h2>
           <form onSubmit={handleAddSubmit} className="space-y-8">
             
             {/* Profile Section */}
             <div>
               <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 border-b border-gray-100 pb-2">{t('users.profile_details')}</h3>
               <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                 <div className="md:col-span-2">
                   <label className={labelCls}>{t('manage.full_name')} *</label>
                   <input required name="full_name" value={formData.full_name} onChange={handleInputChange} className={inputCls} placeholder={t('users.name_example')} />
                 </div>
                 <div>
                   <label className={labelCls}>{t('manage.phone')}</label>
                   <input required={formData.mfa_sms_required} type="tel" dir="ltr" name="phone" value={formData.phone} onChange={handleInputChange} placeholder="0555 12 34 56" className={inputCls} />
                 </div>
               </div>
             </div>

             {/* Role & Access Section */}
             <div>
               <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 border-b border-gray-100 pb-2">{t('users.role_assignment')}</h3>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                 <div>
                    <label className={labelCls}>{t('manage.role')} *</label>
                    <div className="relative">
                      <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center pl-4 rtl:pr-4"><UserCog size={16} className="text-gray-400"/></div>
                      <select required name="role" value={formData.role} onChange={handleInputChange} className={`${inputCls} pl-10 rtl:pr-10`}>
                        <option value="cashier">{t('reports.cashier')}</option>
                        <option value="admin">{t('users.sys_admin')}</option>
                      </select>
                    </div>
                 </div>
                 <div>
                    <label className={labelCls}>{t('manage.assigned_store')}</label>
                    <div className="relative">
                      <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center pl-4 rtl:pr-4"><Building2 size={16} className="text-gray-400"/></div>
                      <select required={formData.role === 'cashier'} name="store_id" value={formData.store_id} onChange={handleInputChange} className={`${inputCls} pl-10 rtl:pr-10 disabled:bg-gray-100 disabled:opacity-70`} disabled={formData.role === 'admin'}>
                        <option value="">{t('users.select_store')}</option>
                        {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    </div>
                 </div>
               </div>
             </div>

             {/* Security Section */}
             <div>
               <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 border-b border-gray-100 pb-2">{t('users.credentials_security')}</h3>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
                 <div>
                   <label className={labelCls}>{t('manage.username')} *</label>
                   <input required name="username" value={formData.username} onChange={handleInputChange} className={`${inputCls} font-mono`} placeholder="login_username" />
                 </div>
                 <div>
                   <label className={labelCls}>{t('manage.password')} *</label>
                   <div className="relative">
                     <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center pl-4 rtl:pr-4"><KeyRound size={16} className="text-gray-400"/></div>
                     <input required type="password" name="password" value={formData.password} onChange={handleInputChange} className={`${inputCls} pl-10 rtl:pr-10 font-mono`} placeholder={t('users.temp_password')} />
                   </div>
                 </div>
               </div>
               
               <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                 <Toggle checked={formData.mfa_sms_required} onChange={(on) => setFormData({ ...formData, mfa_sms_required: on })} label={t('manage.mfa_sms_toggle', 'Require SMS MFA')} hint={t('manage.mfa_sms_hint', 'User must verify via text message.')} />
                 <Toggle checked={formData.mfa_totp_required} onChange={(on) => setFormData({ ...formData, mfa_totp_required: on })} label={t('manage.mfa_totp_toggle', 'Require App MFA')} hint={t('manage.mfa_totp_hint', 'User must verify via Authenticator app.')} />
               </div>
             </div>

             <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
               <button type="button" onClick={() => setIsAdding(false)} className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors shadow-sm">{t('common.cancel')}</button>
               <button type="submit" disabled={isSubmitting} className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-3 rounded-xl font-bold transition-all active:scale-95 shadow-sm flex items-center gap-2">
                 {isSubmitting && <RefreshCw size={16} className="animate-spin" />}
                 {t('common.save')}
               </button>
             </div>
           </form>
         </div>
      )}

      {/* USER DIRECTORY TABLE */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start table-auto sticky-table min-w-[640px]">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr className="text-[10px] font-black uppercase text-gray-500 tracking-wider">
                <th className="p-4 text-start">{t('manage.full_name')}</th>
                <th className="p-4 text-start">{t('manage.username')}</th>
                <th className="p-4 text-start">{t('manage.phone')} & Security</th>
                <th className="p-4 text-start">{t('manage.role')}</th>
                <th className="p-4 text-start">{t('manage.assigned_store')}</th>
                <th className="p-4 text-center">{t('common.status')}</th>
                <th className="p-4 text-end">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visibleUsers.length === 0 ? (
                <tr><td colSpan="7" className="p-8 text-center text-gray-500 font-medium">{t('users.no_match')}</td></tr>
              ) : (
                visibleUsers.map(u => (
                  <tr key={u.id} className={`hover:bg-blue-50/30 transition-colors ${u.is_active ? '' : 'opacity-60'}`}>
                    <td className="p-4">
                      <div className="text-sm font-bold text-gray-900">{u.full_name}</div>
                    </td>
                    <td className="p-4 text-sm text-gray-600 font-mono font-medium">{u.username}</td>
                    <td className="p-4">
                      <div className="text-sm text-gray-700 mb-1">
                        <bdi dir="ltr" className="font-mono">{u.phone || '—'}</bdi>
                      </div>
                      <div className="flex gap-1.5 flex-wrap">
                        {u.mfa_sms_required && (
                          <span className="px-2 py-0.5 text-[9px] font-black uppercase rounded bg-indigo-100 text-indigo-700 border border-indigo-200">{t('users.sms_mfa')}</span>
                        )}
                        {u.mfa_totp_required && (
                          <span className={`px-2 py-0.5 text-[9px] font-black uppercase rounded border ${u.totp_enrolled ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-amber-100 text-amber-700 border-amber-200'}`}>
                            {u.totp_enrolled ? 'App MFA Active' : 'App MFA Pending'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-4">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider rounded-full border ${u.role === 'admin' ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-blue-50 text-blue-700 border-blue-200'}`}>
                        {u.role === 'admin' ? <UserCog size={12}/> : <UserCheck size={12}/>}
                        {u.role}
                      </span>
                    </td>
                    <td className="p-4 text-sm font-medium text-gray-600">{u.store_name || '—'}</td>
                    <td className="p-4 text-center">
                      <span className={`px-2.5 py-1 text-[10px] font-black uppercase tracking-wider rounded-full border ${u.is_active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-gray-100 text-gray-500 border-gray-200'}`}>
                        {u.is_active ? t('common.active') : t('common.inactive')}
                      </span>
                    </td>
                    <td className="p-4 text-end">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => setEditingUser(u)} className="p-2 text-blue-600 hover:bg-blue-100 rounded-lg transition-colors" title={t('manage.edit_profile')}><Pencil size={16}/></button>
                        {u.is_active && u.totp_enrolled && (
                          <button onClick={() => promptResetMfa(u)} className="p-2 text-amber-600 hover:bg-amber-100 rounded-lg transition-colors" title={t('manage.mfa_reset', 'Reset MFA')}>
                            <ShieldOff size={16}/>
                          </button>
                        )}
                        {u.is_active && u.role !== 'admin' && (
                          <button onClick={() => promptDeactivate(u.id)} className="p-2 text-red-500 hover:bg-red-100 rounded-lg transition-colors" title={t('users.deactivate')}>
                            <Trash2 size={16}/>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editingUser && <EditUserModal user={editingUser} stores={stores} onClose={() => setEditingUser(null)} onSubmit={handleEditSubmit} submitting={isSubmitting} t={t} />}
    </div>
  );
}

function EditUserModal({ user, stores, onClose, onSubmit, submitting, t }) {
  const [formData, setFormData] = useState({ 
    full_name: user.full_name, username: user.username, phone: user.phone || '', mfa_sms_required: !!user.mfa_sms_required, mfa_totp_required: !!user.mfa_totp_required, store_id: user.store_id || '', work_start_time: user.work_start_time || '08:00', days_off: user.days_off || '', password: '' 
  });
  const selectedDaysOff = parseDaysOffList(formData.days_off);
  const toggleDayOff = (val) => {
    const next = selectedDaysOff.includes(val)
      ? selectedDaysOff.filter((d) => d !== val)
      : [...selectedDaysOff, val];
    setFormData({ ...formData, days_off: next.join(',') });
  };
  const [showPassword, setShowPassword] = useState(false);

  const handleChange = (e) => setFormData({...formData, [e.target.name]: e.target.value});

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-sm text-start overflow-y-auto">
      <div className="bg-white rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl animate-in zoom-in-95 my-8">
        <div className="p-6 border-b border-gray-100 bg-gray-50 flex justify-between items-center sticky top-0 z-10">
          <h3 className="font-black text-xl text-gray-900 flex items-center gap-2"><Pencil size={22} className="text-blue-600"/> {t('manage.edit_user', 'Edit User')}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-900 bg-white border border-gray-200 rounded-full p-2 shadow-sm transition-colors"><X size={20}/></button>
        </div>
        
        <form onSubmit={(e) => onSubmit(e, formData)} className="p-8 space-y-8">
          
          {/* Section 1: Basic */}
          <div>
            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 border-b border-gray-100 pb-2">Profile & Assignment</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="md:col-span-2"><label className={labelCls}>{t('manage.full_name')}</label><input required name="full_name" value={formData.full_name} onChange={handleChange} className={inputCls} /></div>
              <div><label className={labelCls}>{t('manage.username')}</label><input required name="username" value={formData.username} onChange={handleChange} className={`${inputCls} font-mono bg-gray-50`} /></div>
              <div><label className={labelCls}>{t('manage.phone')}</label><input required={formData.mfa_sms_required} type="tel" dir="ltr" name="phone" value={formData.phone} onChange={handleChange} placeholder="0555 12 34 56" className={inputCls} /></div>
              
              <div className="md:col-span-2">
                <label className={labelCls}>{t('manage.assigned_store')}</label>
                <select required={user.role === 'cashier'} name="store_id" value={formData.store_id} onChange={handleChange} className={`${inputCls} disabled:bg-gray-100 disabled:opacity-70`} disabled={user.role === 'admin'}>
                  <option value="">-- {t('common.choose')} --</option>
                  {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                {user.role === 'admin' && <p className="text-[10px] text-gray-500 mt-1 uppercase font-bold tracking-wider">Admins have global access.</p>}
              </div>
              {user.role === 'cashier' && (
                <>
                  <div>
                    <label className={labelCls}>Clock-In Time (35 DA Bonus ±15m)</label>
                    <input type="time" name="work_start_time" value={formData.work_start_time} onChange={handleChange} className={`${inputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={labelCls}>Weekly Days Off (+35 DA on off days)</label>
                    <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                      {WEEKDAYS.map((d) => {
                        const active = selectedDaysOff.includes(d.value);
                        return (
                          <button
                            key={d.value}
                            type="button"
                            onClick={() => toggleDayOff(d.value)}
                            className={`py-2 rounded-lg text-[11px] font-black uppercase border transition-all ${
                              active
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                            }`}
                          >
                            {d.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Section 2: Security */}
          <div>
            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 border-b border-gray-100 pb-2">Security Settings</h3>
            <div className="space-y-4 mb-6">
              <Toggle checked={formData.mfa_sms_required} onChange={(on) => setFormData({ ...formData, mfa_sms_required: on })} label={t('manage.mfa_sms_toggle', 'Require SMS MFA')} hint={t('manage.mfa_sms_hint', 'User must verify via text message.')} />
              <Toggle checked={formData.mfa_totp_required} onChange={(on) => setFormData({ ...formData, mfa_totp_required: on })} label={t('manage.mfa_totp_toggle', 'Require App MFA')} hint={t('manage.mfa_totp_hint', 'User must verify via Authenticator app.')} />
            </div>

            <div className="bg-orange-50 p-5 rounded-2xl border border-orange-200">
              <label className="flex items-center gap-2 text-xs font-black text-orange-900 mb-2 uppercase tracking-wider">
                <ShieldAlert size={16}/> {t('manage.reset_pwd', 'Reset Password')}
              </label>
              <p className="text-xs text-orange-800 font-medium mb-3">Leave this field empty unless you explicitly want to change the user's password.</p>
              <div className="relative">
                <input 
                  type={showPassword ? "text" : "password"} 
                  name="password" 
                  value={formData.password} 
                  onChange={handleChange} 
                  placeholder={t('manage.new_password_hint', 'Enter new password')}
                  className="w-full rounded-xl border border-orange-300 px-4 py-2.5 text-sm font-mono outline-none pr-12 focus:border-orange-500 focus:ring-1 focus:ring-orange-500" 
                />
                <button 
                  type="button" 
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-gray-500 hover:text-gray-900 bg-white p-0.5 rounded"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
            <button type="button" onClick={onClose} className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors shadow-sm">{t('common.cancel')}</button>
            <button type="submit" disabled={submitting} className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-3 rounded-xl font-bold transition-all active:scale-95 shadow-sm flex items-center gap-2">
              {submitting && <RefreshCw size={16} className="animate-spin" />}
              {t('common.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { importResult } from '../../utils/importResult';
import { useState, useEffect, useMemo, useRef } from 'react';
import api from '../../api/axios';
import { useAdminData } from '../../context/AdminDataContext';
import { useLanguage } from '../../context/LanguageContext';
import { Link, useSearchParams } from 'react-router-dom';
import { 
  Package, Plus, Trash2, Pencil, X, AlertTriangle, Barcode, 
  RefreshCw, FileSpreadsheet, Search, Printer, 
  History, Tags, Database, CheckCircle2, PlusCircle
} from 'lucide-react';
import { printLabels } from '../../utils/barcodePrint';
import { useAuth } from '../../hooks/useAuth';
import StoreCatalog from './StoreCatalog';

const EMPTY_LIST = [];

export default function ManageProducts() {
  const { user } = useAuth();
  return user?.storeId ? <StoreCatalog /> : <GlobalProducts />;
}

function GlobalProducts() {
  const { adminData, isPreloading, refreshAdminData } = useAdminData();
  const { t } = useLanguage();
  const products = adminData.products || EMPTY_LIST;
  const categories = adminData.productCategories || EMPTY_LIST;

  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState('all');
  const [isAdding, setIsAdding] = useState(false);
  const [manualProduct, chooseProduct] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const editId = Number(searchParams.get('edit'));
  const editingProduct = editId ? products.find((product) => product.id === editId) : manualProduct;
  const setEditingProduct = (product) => {
    chooseProduct(product);
    if (editId) {
      const next = new URLSearchParams(searchParams);
      next.delete('edit');
      setSearchParams(next, { replace: true });
    }
  };
  
  const [formData, setFormData] = useState({ 
    name: '', category_id: '', price: '', real_price: '', commission_amount: '', 
    low_stock_threshold: '5', barcode: '', stock_quantity: '0',
    sku: '', brand_id: '', model: '', track_serial: false, warranty_duration_months: 0, tax_rate: 0, reorder_level: ''
  });
  
  const [brands, setBrands] = useState([]);
  const loadBrands = () => api.get('/inventory/brands').then((r) => setBrands(r.data.data)).catch(() => {});
  useEffect(() => { loadBrands(); }, []);
  
  const [showBrands, setShowBrands] = useState(false);
  const [newBrand, setNewBrand] = useState('');
  const [brandError, setBrandError] = useState('');
  
  const addBrand = async (e) => {
    e.preventDefault(); setBrandError('');
    try { await api.post('/inventory/brands', { name: newBrand }); setNewBrand(''); await loadBrands(); }
    catch (err) { setBrandError(err.response?.data?.message || t('common.action_failed')); }
  };
  
  const toggleBrand = async (br) => {
    try { await api.patch(`/inventory/brands/${br.id}`, { is_active: !br.is_active }); await loadBrands(); }
    catch (err) { setBrandError(err.response?.data?.message || t('common.action_failed')); }
  };

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [isEditingCategory, setIsEditingCategory] = useState(false);
  const [categoryNameInput, setCategoryNameInput] = useState('');

  const fileInputRef = useRef(null);

  const handleInputChange = (e) => setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSaveCategory = async () => {
    if (!categoryNameInput.trim()) return;
    try {
      if (isAddingCategory) { 
        const res = await api.post('/products/categories', { name: categoryNameInput }); 
        setFormData({ ...formData, category_id: res.data.data.id }); 
      } else if (isEditingCategory) { 
        await api.put(`/products/categories/${formData.category_id}`, { name: categoryNameInput }); 
      }
      setIsAddingCategory(false); setIsEditingCategory(false); setCategoryNameInput(''); await refreshAdminData();
    } catch (err) { alert(err.response?.data?.message || t('common.action_failed')); }
  };

  const promptDeleteCategory = async () => {
    if(!window.confirm(`Delete category?`)) return;
    try { 
      await api.delete(`/products/categories/${formData.category_id}`); 
      setFormData({ ...formData, category_id: '' }); 
      await refreshAdminData(); 
    } catch (err) { alert(err.response?.data?.message || t('common.action_failed')); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault(); setIsSubmitting(true);
    try {
      await api.post('/products', { 
        ...formData, category_id: Number(formData.category_id), price: Number(formData.price), 
        real_price: Number(formData.real_price), commission_amount: Number(formData.commission_amount) || 0, 
        low_stock_threshold: Number(formData.low_stock_threshold),
        stock_quantity: Number(formData.stock_quantity) || 0 
      });
      setFormData({ name: '', category_id: '', price: '', real_price: '', commission_amount: '', low_stock_threshold: '5', barcode: '', stock_quantity: '0', sku: '', brand_id: '', model: '', track_serial: false, warranty_duration_months: 0, tax_rate: 0, reorder_level: '' });
      setIsAdding(false); await refreshAdminData();
    } catch (err) { alert(err.response?.data?.message || t('common.action_failed')); } finally { setIsSubmitting(false); }
  };

  const handleEditSubmit = async (e, updatedData) => {
    e.preventDefault(); setIsSubmitting(true);
    try {
      await api.patch(`/products/${editingProduct.id}`, { 
        ...updatedData, category_id: Number(updatedData.category_id), price: Number(updatedData.price), 
        real_price: Number(updatedData.real_price), commission_amount: Number(updatedData.commission_amount) || 0, 
        low_stock_threshold: Number(updatedData.low_stock_threshold),
        stock_quantity: Number(updatedData.stock_quantity) || 0 
      });
      setEditingProduct(null); await refreshAdminData();
    } catch (err) { alert(err.response?.data?.message || t('common.action_failed')); } finally { setIsSubmitting(false); }
  };

  const toggleProductStatus = async (p) => {
    if (p.is_active) {
      if(!window.confirm(`Deactivate ${p.name}?`)) return;
      try { await api.delete(`/products/${p.id}`); await refreshAdminData(); } catch { alert(t('common.action_failed')); }
    } else {
      try { await api.patch(`/products/${p.id}`, { is_active: true }); await refreshAdminData(); } catch { alert(t('common.action_failed')); }
    }
  };

  const handlePrintLabels = async (list) => {
    try {
      const res = await api.get('/settings/barcode-print');
      const result = printLabels(list, res.data.data);
      if (result.printed === 0) {
        alert(t('products.no_valid_barcode'));
        return;
      }
      const notes = [];
      if (result.skipped.length) {
        notes.push(`${result.skipped.length} product(s) skipped (missing or invalid barcode): ${result.skipped.slice(0, 5).map((p) => p.name).join(', ')}${result.skipped.length > 5 ? '…' : ''}`);
      }
      if (result.fallback.length) {
        notes.push(`${result.fallback.length} product(s) were printed as Code 128 because their barcode doesn't fit the chosen format.`);
      }
      if (notes.length) alert(notes.join('\n'));
    } catch (err) {
      alert(err.response?.data?.message || t('common.action_failed'));
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reference = window.prompt(
      'Delivery reference (optional). Reuse the same reference on retries. Use a new reference only for another delivery. Leave blank to recognize repeats by sheet contents.',
      ''
    );
    if (reference == null) {
      e.target.value = '';
      return;
    }
    const fileData = new FormData();
    if (reference.trim()) fileData.append('delivery_reference', reference.trim());
    fileData.append('file', file);

    setIsUploading(true);
    try {
      const res = await api.post('/products/bulk-upload', fileData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      alert(res.data.message || t('products.upload_success'));
      await refreshAdminData();
    } catch (err) {
      alert(importResult(err.response?.data));
    } finally {
      setIsUploading(false);
      e.target.value = null; 
    }
  };

  const formatDZD = (amount) => new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD' }).format(amount || 0);
  
  const stats = useMemo(() => {
    const active = products.filter(p => p.is_active);
    const lowStock = active.filter(p => Number(p.stock_quantity) <= (Number(p.low_stock_threshold) || 5));
    const outOfStock = active.filter(p => Number(p.stock_quantity) === 0);
    return {
      total: products.length,
      active: active.length,
      lowStock: lowStock.length,
      outOfStock: outOfStock.length
    };
  }, [products]);

  const visibleProducts = useMemo(() => {
    let list = [...products];
    
    if (filter === 'active') list = list.filter(p => p.is_active);
    else if (filter === 'inactive') list = list.filter(p => !p.is_active);
    else if (filter === 'low_stock') list = list.filter(p => p.is_active && Number(p.stock_quantity) <= (Number(p.low_stock_threshold) || 5));

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      list = list.filter(p => 
        p.name.toLowerCase().includes(term) || 
        (p.barcode && p.barcode.toLowerCase().includes(term)) ||
        (p.sku && p.sku.toLowerCase().includes(term))
      );
    }

    return list.sort((a, b) => (Number(a.stock_quantity) || 0) - (Number(b.stock_quantity) || 0));
  }, [products, filter, searchTerm]);

  if (isPreloading) return <div className="p-6 flex justify-center"><RefreshCw className="animate-spin text-blue-600" /></div>;

  return (
    <div className="space-y-6 pb-12 relative text-start">
      
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-gray-200 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2 tracking-tight">
            <Package className="text-blue-600"/> {t('manage.products_title', 'Manage Products')}
          </h1>
          <p className="text-sm text-gray-500 font-medium mt-1">{t('products.subtitle')}</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept=".xlsx, .xls, .csv" className="hidden" />
          <button onClick={() => fileInputRef.current?.click()} disabled={isUploading} className="flex-1 sm:flex-none bg-emerald-50 text-emerald-700 border border-emerald-200 px-4 py-2.5 rounded-xl font-bold hover:bg-emerald-100 flex items-center justify-center gap-2 transition-all shadow-sm disabled:opacity-50">
            {isUploading ? <RefreshCw size={16} className="animate-spin" /> : <FileSpreadsheet size={16}/>} 
            <span className="hidden sm:inline">{isUploading ? t('manage.uploading', 'Uploading...') : t('manage.upload_excel', 'Import Excel')}</span>
          </button>
          
          <button onClick={() => handlePrintLabels(visibleProducts)} className="flex-1 sm:flex-none bg-white text-gray-700 border border-gray-300 px-4 py-2.5 rounded-xl font-bold hover:bg-gray-50 flex items-center justify-center gap-2 transition-all shadow-sm">
            <Printer size={16}/> <span className="hidden sm:inline">{t('products.print_labels')}</span>
          </button>

          <button onClick={() => setShowBrands(!showBrands)} className="flex-1 sm:flex-none bg-white text-gray-700 border border-gray-300 px-4 py-2.5 rounded-xl font-bold hover:bg-gray-50 flex items-center justify-center gap-2 transition-all shadow-sm">
            <Tags size={16}/> <span className="hidden sm:inline">{t('inv.manage_brands', 'Brands')}</span>
          </button>

          <button onClick={() => setIsAdding(!isAdding)} className="flex-1 sm:flex-none bg-blue-600 text-white px-5 py-2.5 rounded-xl font-bold hover:bg-blue-700 flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95">
            {isAdding ? <X size={18}/> : <Plus size={18}/>} 
            <span className="hidden sm:inline">{isAdding ? t('common.cancel') : t('manage.add_product')}</span>
          </button>
        </div>
      </div>

      {/* METRICS DASHBOARD */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('products.total_products')}</p>
          <p className="mt-1 text-2xl font-black text-gray-900 flex items-center gap-2">
            <Database size={20} className="text-blue-500" /> {stats.total}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{t('visits.status_active')}</p>
          <p className="mt-1 text-2xl font-black text-emerald-600 flex items-center gap-2">
            <CheckCircle2 size={20} className="opacity-70" /> {stats.active}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-amber-200 bg-amber-50/30">
          <p className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">{t('products.low_stock')}</p>
          <p className="mt-1 text-2xl font-black text-amber-700 flex items-center gap-2">
            <AlertTriangle size={20} className="opacity-70" /> {stats.lowStock}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-red-200 bg-red-50/30">
          <p className="text-[10px] font-bold text-red-600 uppercase tracking-wider">{t('products.out_of_stock')}</p>
          <p className="mt-1 text-2xl font-black text-red-700 flex items-center gap-2">
            <X size={20} className="opacity-70" /> {stats.outOfStock}
          </p>
        </div>
      </div>

      {/* SEARCH & FILTERS */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 rounded-2xl shadow-sm border border-gray-200">
        <div className="relative w-full sm:w-96">
          <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center pl-3 rtl:pr-3">
            <Search size={18} className="text-gray-400" />
          </div>
          <input 
            type="text" 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t('manage.search_product', 'Search products, barcode, or SKU...')}
            className="w-full rounded-xl border border-gray-300 pl-10 rtl:pr-10 py-2.5 text-sm font-medium outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow" 
          />
        </div>

        <div className="flex bg-gray-100 p-1 rounded-xl w-full sm:w-auto">
          {[
            { id: 'all', label: 'All' },
            { id: 'active', label: 'Active' },
            { id: 'low_stock', label: 'Low Stock' },
            { id: 'inactive', label: 'Inactive' }
          ].map(f => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`flex-1 sm:flex-none px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${filter === f.id ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* BRANDS PANEL */}
      {showBrands && (
        <div className="bg-white rounded-2xl shadow-lg border border-gray-200 p-6 animate-in fade-in slide-in-from-top-4 duration-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-black text-lg text-gray-900 flex items-center gap-2"><Tags className="text-blue-600"/> {t('inv.brands', 'Manage Brands')}</h3>
            <button onClick={() => setShowBrands(false)} className="bg-gray-100 hover:bg-gray-200 p-1.5 rounded-full text-gray-500 transition-colors"><X size={18}/></button>
          </div>
          
          {brandError && <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-sm font-medium mb-4">{brandError}</div>}
          
          <form onSubmit={addBrand} className="flex gap-3 mb-6">
            <input required value={newBrand} onChange={(e) => setNewBrand(e.target.value)} placeholder={t('inv.new_brand', 'Enter new brand name...')} className="flex-1 rounded-xl border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-blue-500" />
            <button className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl font-bold text-sm transition-colors shadow-sm">{t('inv.add_brand', 'Add Brand')}</button>
          </form>
          
          <div className="flex flex-wrap gap-2 p-4 bg-gray-50 rounded-xl border border-gray-100">
            {brands.length === 0 && <span className="text-sm text-gray-500 font-medium">{t('inv.no_brands', 'No brands added yet.')}</span>}
            {brands.map((br) => (
              <button key={br.id} type="button" onClick={() => toggleBrand(br)} title={br.is_active ? 'Click to deactivate' : 'Click to activate'}
                className={`px-4 py-2 rounded-lg text-xs font-bold border transition-all active:scale-95 ${br.is_active ? 'bg-white text-gray-800 border-gray-300 hover:border-red-300 shadow-sm' : 'bg-gray-100 text-gray-400 border-gray-200 line-through'}`}>
                {br.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ADD PRODUCT FORM */}
      {isAdding && (
        <div className="bg-white p-6 rounded-2xl shadow-xl border border-blue-200 animate-in fade-in zoom-in-95 duration-200">
          <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-6">
            <h2 className="text-xl font-black text-gray-900 flex items-center gap-2"><PlusCircle className="text-blue-600"/> {t('manage.reg_new_product', 'Register New Product')}</h2>
            <button onClick={() => setIsAdding(false)} className="text-gray-400 hover:text-gray-600 bg-gray-100 p-1.5 rounded-full"><X size={20}/></button>
          </div>
          
          <form onSubmit={handleSubmit} className="space-y-8">
            <div>
              <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 border-b border-gray-100 pb-2">{t('products.basic_info')}</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase">{t('common.name')} *</label>
                  <input required name="name" value={formData.name} onChange={handleInputChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500" placeholder={t('products.name_example')} />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-gray-700 uppercase">{t('common.category')} *</label>
                    {!isAddingCategory && !isEditingCategory && <button type="button" onClick={() => { setCategoryNameInput(''); setIsAddingCategory(true); }} className="text-blue-600 hover:text-blue-800 flex items-center gap-1 text-[10px] font-black uppercase"><Plus size={12} strokeWidth={3}/> {t('common.new')}</button>}
                  </div>
                  {isAddingCategory || isEditingCategory ? (
                    <div className="flex items-center gap-2"><input type="text" value={categoryNameInput} onChange={(e) => setCategoryNameInput(e.target.value)} className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500" autoFocus /><button type="button" onClick={handleSaveCategory} className="bg-green-600 text-white px-3 py-2.5 rounded-xl font-bold text-sm shrink-0 shadow-sm">{t('common.save')}</button><button type="button" onClick={() => { setIsAddingCategory(false); setIsEditingCategory(false); }} className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-2.5 rounded-xl text-sm font-bold shrink-0 transition-colors"><X size={16}/></button></div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <select required name="category_id" value={formData.category_id} onChange={handleInputChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 bg-white">
                        <option value="">-- {t('common.choose')} --</option>
                        {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                      {formData.category_id && <><button type="button" onClick={() => { const cat = categories.find(c => c.id === Number(formData.category_id)); setCategoryNameInput(cat?.name || ''); setIsEditingCategory(true); }} className="bg-blue-50 hover:bg-blue-100 p-2.5 rounded-xl text-blue-600 shrink-0 transition-colors"><Pencil size={16}/></button><button type="button" onClick={promptDeleteCategory} className="bg-red-50 hover:bg-red-100 p-2.5 rounded-xl text-red-600 shrink-0 transition-colors"><Trash2 size={16}/></button></>}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase">{t('inv.brand')}</label>
                  <select name="brand_id" value={formData.brand_id ?? ''} onChange={handleInputChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 bg-white"><option value="">—</option>{brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase">{t('inv.model')}</label>
                  <input name="model" value={formData.model ?? ''} onChange={handleInputChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-blue-500" placeholder={t('products.model_example')} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase flex items-center gap-1.5"><Barcode size={14} className="text-gray-400"/> {t('manage.barcode')}</label>
                  <input name="barcode" value={formData.barcode} onChange={handleInputChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm bg-gray-50 font-mono outline-none focus:border-blue-500 focus:bg-white transition-colors" placeholder={t('products.scan_or_type')} />
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 border-b border-gray-100 pb-2">{t('products.pricing_commissions')}</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase">{t('manage.buying_price')} *</label>
                  <input required type="number" step="0.01" min="0" name="real_price" value={formData.real_price} onChange={handleInputChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-bold outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-blue-900 mb-1.5 uppercase">{t('manage.selling_price')} *</label>
                  <input required type="number" step="0.01" min="0" name="price" value={formData.price} onChange={handleInputChange} className="w-full rounded-xl border border-blue-300 bg-blue-50 px-4 py-2.5 text-sm font-black text-blue-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-green-800 mb-1.5 uppercase">{t('manage.cashier_comm')}</label>
                  <input required type="number" step="0.01" min="0" name="commission_amount" value={formData.commission_amount} onChange={handleInputChange} className="w-full rounded-xl border border-green-200 bg-green-50 px-4 py-2.5 text-sm font-bold text-green-900 outline-none focus:border-green-500" />
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 border-b border-gray-100 pb-2">{t('products.inventory_settings')}</h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
                <div>
                  <label className="block text-xs font-bold text-indigo-800 mb-1.5 uppercase flex items-center gap-1.5"><Package size={14}/> {t('manage.stock')} *</label>
                  <input required type="number" min="0" name="stock_quantity" disabled={!!formData.track_serial} value={formData.track_serial ? 0 : formData.stock_quantity} onChange={handleInputChange} className="w-full rounded-xl border border-indigo-300 disabled:opacity-50 disabled:bg-gray-100 bg-indigo-50 px-4 py-2.5 text-lg font-black text-indigo-900 outline-none focus:border-indigo-500 transition-colors" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase">{t('inv.sku')}</label>
                  <input name="sku" value={formData.sku} onChange={handleInputChange} placeholder={t('products.auto_generated')} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-mono outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase">{t('inv.warranty_months')}</label>
                  <input type="number" min="0" max="120" name="warranty_duration_months" value={formData.warranty_duration_months ?? 0} onChange={handleInputChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase">{t('inv.reorder_level')}</label>
                  <input type="number" min="0" name="low_stock_threshold" value={formData.low_stock_threshold ?? '5'} onChange={handleInputChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500" />
                </div>
                
                <div className="md:col-span-4 bg-gray-50 border border-gray-200 rounded-xl p-4">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="checkbox" checked={!!formData.track_serial} onChange={(e) => setFormData({ ...formData, track_serial: e.target.checked })} className="w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500" /> 
                    <div>
                      <span className="block text-sm font-bold text-gray-900">{t('inv.track_serial', 'Track Serial Numbers (IMEI/SN)')}</span>
                      <span className="block text-xs font-medium text-gray-500 mt-0.5">{t('inv.track_serial_hint', 'For phones and high-value electronics. Disables manual stock entry here.')}</span>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2 gap-3">
              <button type="button" onClick={() => setIsAdding(false)} className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors shadow-sm">{t('common.cancel')}</button>
              <button type="submit" disabled={isSubmitting || isAddingCategory || isEditingCategory} className="bg-blue-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-blue-700 disabled:opacity-50 transition-all active:scale-95 shadow-sm flex items-center gap-2">
                {isSubmitting && <RefreshCw size={16} className="animate-spin" />}
                {t('common.save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PRODUCTS TABLE */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start whitespace-nowrap sticky-table min-w-[720px]">
            <thead className="bg-gray-50/80 border-b border-gray-100">
              <tr>
                <th className="p-4 text-xs font-black text-gray-500 uppercase tracking-wider text-start">{t('common.name')}</th>
                <th className="p-4 text-xs font-black text-gray-500 uppercase tracking-wider text-start">{t('common.category')}</th>
                <th className="p-4 text-xs font-black text-indigo-700 uppercase tracking-wider text-center bg-indigo-50/50">{t('manage.stock')}</th>
                <th className="p-4 text-xs font-black text-gray-500 uppercase tracking-wider text-end">{t('reports.cost')}</th>
                <th className="p-4 text-xs font-black text-gray-500 uppercase tracking-wider text-end">{t('manage.selling_price')}</th>
                <th className="p-4 text-xs font-black text-green-700 uppercase tracking-wider text-end">{t('manage.cashier_comm')}</th>
                <th className="p-4 text-xs font-black text-gray-500 uppercase tracking-wider text-center">{t('common.status')}</th>
                <th className="p-4 text-xs font-black text-gray-500 uppercase tracking-wider text-end">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visibleProducts.length === 0 ? (
                <tr>
                  <td colSpan="8" className="p-8 text-center text-gray-500 font-medium">
                    {t('products.no_match_filter')}
                  </td>
                </tr>
              ) : (
                visibleProducts.map(p => {
                  const qty = Number(p.stock_quantity) || 0;
                  const threshold = Number(p.low_stock_threshold) || 5;
                  const isLowStock = qty <= threshold;
                  const isOutOfStock = qty === 0;

                  return (
                    <tr key={p.id} className={`hover:bg-blue-50/30 transition-colors ${!p.is_active ? 'opacity-50' : ''}`}>
                      <td className="p-4">
                        <div className="font-bold text-sm text-gray-900 truncate max-w-[200px]" title={p.name}>{p.name}</div>
                        <div className="text-[10px] text-gray-400 font-mono mt-0.5">{p.barcode || p.sku || 'No code'}</div>
                      </td>
                      <td className="p-4 text-sm font-medium text-gray-600 truncate max-w-[150px]">{p.category_name || '—'}</td>
                      
                      <td className="p-4 text-center bg-indigo-50/10">
                        <Link to={`/admin/stock-management?product=${p.id}`} title={t('inv.view_stock_history')} className="group flex flex-col items-center justify-center">
                          <span className={`inline-flex items-center justify-center px-3 py-1 rounded-full text-xs font-black transition-colors ${isOutOfStock ? 'bg-red-100 text-red-700 group-hover:bg-red-200' : isLowStock ? 'bg-amber-100 text-amber-700 group-hover:bg-amber-200' : 'bg-indigo-100 text-indigo-700 group-hover:bg-indigo-200'}`}>
                            {qty} {p.track_serial ? '📱' : ''}
                          </span>
                        </Link>
                      </td>
                      
                      <td className="p-4 text-sm font-medium text-gray-500 text-end">{formatDZD(p.real_price)}</td>
                      <td className="p-4 text-sm font-black text-gray-900 text-end">{formatDZD(p.price)}</td>
                      <td className="p-4 text-sm font-bold text-green-700 text-end">{p.commission_amount > 0 ? formatDZD(p.commission_amount) : '—'}</td>
                      <td className="p-4 text-center">
                        <span className={`inline-flex px-2 py-1 text-[10px] font-black uppercase tracking-wider rounded-full border ${p.is_active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-gray-100 text-gray-500 border-gray-200'}`}>
                          {p.is_active ? t('common.active') : t('common.inactive')}
                        </span>
                      </td>
                      
                      <td className="p-4 text-end">
                        <div className="flex items-center justify-end gap-1">
                          <Link to={`/admin/stock-management?product=${p.id}`} className="text-indigo-600 hover:bg-indigo-50 p-2 rounded-lg transition-colors" title={t('inv.view_stock_history')}>
                            <History size={16}/>
                          </Link>
                          <button onClick={() => handlePrintLabels([p])} className="text-gray-600 hover:bg-gray-100 p-2 rounded-lg transition-colors" title={t('products.print_label')}>
                            <Printer size={16}/>
                          </button>
                          <button onClick={() => setEditingProduct(p)} className="text-blue-600 hover:bg-blue-50 p-2 rounded-lg transition-colors" title={t('common.edit')}>
                            <Pencil size={16}/>
                          </button>
                          <button onClick={() => toggleProductStatus(p)} className={`p-2 rounded-lg transition-colors ${p.is_active ? 'text-orange-500 hover:bg-orange-50' : 'text-emerald-600 hover:bg-emerald-50'}`} title={p.is_active ? 'Deactivate' : 'Restore'}>
                            {p.is_active ? <AlertTriangle size={16}/> : <RefreshCw size={16}/>}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editingProduct && <EditProductModal product={editingProduct} categories={categories} brands={brands} onClose={() => setEditingProduct(null)} onSubmit={handleEditSubmit} submitting={isSubmitting} t={t} />}
    </div>
  );
}

function EditProductModal({ product, categories, brands = [], onClose, onSubmit, submitting, t }) {
  const [formData, setFormData] = useState({ 
    name: product.name, category_id: product.category_id, price: product.price, real_price: product.real_price, 
    commission_amount: product.commission_amount, low_stock_threshold: product.low_stock_threshold, 
    barcode: product.barcode || '', stock_quantity: product.stock_quantity || 0,
    sku: product.sku || '', brand_id: product.brand_id ?? '', model: product.model || '', track_serial: !!product.track_serial,
    warranty_duration_months: product.warranty_duration_months ?? 0, tax_rate: product.tax_rate ?? 0, reorder_level: product.reorder_level ?? ''
  });
  const handleChange = (e) => setFormData({...formData, [e.target.name]: e.target.value});

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm text-start overflow-y-auto">
      <div className="bg-white rounded-3xl w-full max-w-4xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 shadow-2xl my-8">
        <div className="p-6 border-b border-gray-100 bg-gray-50 flex justify-between items-center sticky top-0 z-10">
          <h3 className="font-black text-xl text-gray-900 flex items-center gap-2">
            <Pencil size={22} className="text-blue-600"/> {t('common.edit')} {product.name}
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-900 bg-white shadow-sm border border-gray-200 rounded-full p-2 transition-colors">
            <X size={20}/>
          </button>
        </div>
        
        <form onSubmit={(e) => onSubmit(e, formData)} className="p-8 space-y-8">
          <div>
            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 border-b border-gray-100 pb-2">{t('products.basic_info')}</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase">{t('common.name')} *</label>
                <input required name="name" value={formData.name} onChange={handleChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase">{t('common.category')} *</label>
                <select required name="category_id" value={formData.category_id} onChange={handleChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 bg-white">
                  {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase">{t('inv.brand')}</label>
                <select name="brand_id" value={formData.brand_id ?? ''} onChange={handleChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500 bg-white">
                  <option value="">—</option>
                  {brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase">{t('inv.model')}</label>
                <input name="model" value={formData.model ?? ''} onChange={handleChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase flex items-center gap-1.5"><Barcode size={14} className="text-gray-400"/> {t('manage.barcode')}</label>
                <input name="barcode" value={formData.barcode} onChange={handleChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm bg-gray-50 font-mono outline-none focus:border-blue-500 focus:bg-white" />
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 border-b border-gray-100 pb-2">{t('products.pricing_commissions')}</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase">{t('manage.buying_price')} *</label>
                <input required type="number" step="0.01" min="0" name="real_price" value={formData.real_price} onChange={handleChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-bold outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-bold text-blue-900 mb-1.5 uppercase">{t('manage.selling_price')} *</label>
                <input required type="number" step="0.01" min="0" name="price" value={formData.price} onChange={handleChange} className="w-full rounded-xl border border-blue-300 bg-blue-50 px-4 py-2.5 text-sm font-black text-blue-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-bold text-green-800 mb-1.5 uppercase">{t('manage.cashier_comm')}</label>
                <input required type="number" step="0.01" min="0" name="commission_amount" value={formData.commission_amount} onChange={handleChange} className="w-full rounded-xl border border-green-200 bg-green-50 px-4 py-2.5 text-sm font-bold text-green-900 outline-none focus:border-green-500" />
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 border-b border-gray-100 pb-2">{t('products.inventory_settings')}</h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
              <div>
                <label className="block text-xs font-bold text-indigo-800 mb-1.5 uppercase flex items-center gap-1.5"><Package size={14}/> {t('manage.stock')} *</label>
                <input required type="number" min="0" name="stock_quantity" disabled={!!product.track_serial} title={product.track_serial ? t('inv.stock_locked_serial') : undefined} value={formData.track_serial ? 0 : formData.stock_quantity} onChange={handleChange} className="w-full rounded-xl border border-indigo-300 disabled:opacity-50 disabled:bg-gray-100 bg-indigo-50 px-4 py-2.5 text-lg font-black text-indigo-900 outline-none focus:border-indigo-500" />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase">{t('inv.sku')}</label>
                <input name="sku" value={formData.sku} onChange={handleChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-mono outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase">{t('inv.warranty_months')}</label>
                <input type="number" min="0" max="120" name="warranty_duration_months" value={formData.warranty_duration_months ?? 0} onChange={handleChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase">{t('inv.reorder_level')}</label>
                <input type="number" min="0" name="low_stock_threshold" value={formData.low_stock_threshold ?? '5'} onChange={handleChange} className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium outline-none focus:border-blue-500" />
              </div>
              
              <div className="md:col-span-4 bg-gray-50 border border-gray-200 rounded-xl p-4">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input type="checkbox" checked={!!formData.track_serial} onChange={(e) => setFormData({ ...formData, track_serial: e.target.checked })} className="w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500" /> 
                  <div>
                    <span className="block text-sm font-bold text-gray-900">{t('inv.track_serial')}</span>
                    <span className="block text-xs font-medium text-gray-500 mt-0.5">{t('inv.track_serial_hint')}</span>
                  </div>
                </label>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-gray-100 gap-3 sticky bottom-0 bg-white p-4 -mx-8 -mb-8 shadow-[0_-10px_15px_-3px_rgba(0,0,0,0.05)]">
            <button type="button" onClick={onClose} className="px-6 py-3 text-sm font-bold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors shadow-sm">{t('common.cancel')}</button>
            <button type="submit" disabled={submitting} className="bg-blue-600 text-white px-10 py-3 rounded-xl font-bold hover:bg-blue-700 disabled:opacity-50 transition-all active:scale-95 shadow-sm flex items-center gap-2">
              {submitting && <RefreshCw size={16} className="animate-spin" />}
              {t('common.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

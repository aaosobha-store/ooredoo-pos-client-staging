import { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import PayrollSection from './PayrollSection';
import PayrollSettings from './Payrollsettings';
import { Wallet, RefreshCw } from 'lucide-react';

export default function AdminAdvances() {
  const { t } = useLanguage();
  const [tab, setTab] = useState('payroll');
  const [payrollKey, setPayrollKey] = useState(0);
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-gray-200 pb-4">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Wallet className="text-red-600" /> {t('payroll.title')}
        </h1>
        <button
          onClick={() => setPayrollKey((k) => k + 1)}
          className="flex items-center gap-2 rounded-md bg-white px-3 py-2 text-sm font-semibold text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50"
        >
          <RefreshCw size={14} /> {t('common.refresh')}
        </button>
      </div>

      <div className="flex gap-2 border-b border-gray-200">
        {[['payroll', t('payroll.title')], ['settings', t('payroll.tab_settings')]].map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2 text-sm font-bold border-b-2 -mb-px transition-colors ${
              tab === key ? 'border-red-600 text-red-600' : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'payroll' && <PayrollSection refreshKey={payrollKey} />}

      {tab === 'settings' && <PayrollSettings />}
    </div>
  );
}

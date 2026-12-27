import { History } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { getRecentNumbers } from '../utils/recentNumbers';

// Tappable suggestions built from previous sales. `filter` narrows them as the cashier types.
export default function RecentNumbers({ filter = '', onPick }) {
  const { t } = useLanguage();
  const typed = String(filter).trim();
  const numbers = getRecentNumbers().filter((n) => n !== typed && n.startsWith(typed));
  if (!numbers.length) return null;

  return (
    <div className="mt-2">
      <div className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-gray-400 mb-1.5">
        <History size={12} /> {t('modal.recent_numbers')}
      </div>
      <div className="flex flex-wrap gap-2">
        {numbers.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onPick(n)}
            className="px-3 py-1.5 rounded-full border border-gray-200 bg-white hover:border-orange-500 hover:bg-orange-50 text-sm font-bold text-gray-700 font-mono transition-colors"
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, MessageSquareWarning } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

/** Shown to cashiers while some of their customers were marked "not valid" and still need the correct info. */
export default function CorrectionBanner({ count, invalidCustomers = [] }) {
  const { t } = useLanguage();
  if (!count && invalidCustomers.length === 0) return null;
  const needActionList = invalidCustomers.filter((c) => !c.pending_corrections);

  return (
    <div role="alert" className="mb-4 rounded-2xl border-s-4 border-red-500 bg-red-50/90 p-4 shadow-sm space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 shrink-0 text-red-600" size={22} />
          <div className="text-sm text-red-950">
            <div className="font-black">
              {count === 1
                ? t('correction.banner_one', '1 customer you created was marked Not Valid by the admin.')
                : t('correction.banner_many', '{count} customers you created were marked Not Valid by the admin.').replace('{count}', count || needActionList.length)}
            </div>
            <div className="text-red-800/90 text-xs font-medium mt-0.5">
              {t('correction.banner_desc', 'Check the admin note below or in the top notification bell and send the corrected customer info.')}
            </div>
          </div>
        </div>
        <Link
          to="/cashier/customers?correction=1"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-red-700 shadow-sm shrink-0"
        >
          {t('correction.correct_now', 'Review & Fix Now')} <ArrowRight size={15} className="rtl:rotate-180" />
        </Link>
      </div>

      {needActionList.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
          {needActionList.slice(0, 4).map((c) => (
            <div key={c.id} className="rounded-xl bg-white border border-red-200 p-3 text-xs shadow-sm flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-gray-900">{c.first_name} {c.last_name} ({c.phone_number})</span>
                <span className="rounded bg-red-100 px-2 py-0.5 text-[10px] font-black text-red-700 uppercase">−{c.commission_amount || 25} DA Deducted</span>
              </div>
              {c.review_note ? (
                <div className="flex items-start gap-1.5 text-red-700 font-semibold bg-red-50/70 px-2.5 py-1.5 rounded-lg border border-red-100 mt-1">
                  <MessageSquareWarning size={14} className="shrink-0 mt-0.5" />
                  <span><b>Admin Note:</b> {c.review_note}</span>
                </div>
              ) : (
                <div className="text-gray-500 italic">Marked Not Valid by Admin.</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
import { useEffect, useState } from 'react';
import api from '../api/axios';
import { useLanguage } from '../context/LanguageContext';
import { visiblePoll } from '../hooks/visiblePoll';

export default function PendingRecharges({ sessionId, onRecover, refreshKey }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState(false);
  const { t } = useLanguage();
  useEffect(() => {
    let active = true;
    const stop = visiblePoll(async () => {
      try {
        const response = await api.get('/sales/pending-recharges');
        if (active) { setRows(response.data.data || []); setError(false); }
      } catch { if (active) setError(true); }
    });
    return () => { active = false; stop(); };
  }, [sessionId, refreshKey]);
  if (error) return <p role="alert">{t('recharge.load_failed')}</p>;
  const pending = sessionId ? rows.filter(row => row.session_id === sessionId) : rows;
  if (!pending.length) return null;
  return <section aria-label={t('recharge.pending')} className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3">
    <h2 className="font-bold">{t('recharge.pending')}</h2>
    <p>{t('recharge.explanation')}</p>
    {pending.map(row => <div key={row.id} className="flex flex-wrap items-center justify-between gap-3">
      <span>{row.target_number || '—'} · {Number(row.amount).toFixed(2)} DA · #{row.session_id}</span>
      {onRecover && <button type="button" className="rounded-lg bg-amber-900 text-white px-4 py-2" onClick={() => onRecover({
        type:'storm', amount:Number(row.amount), discount_amount:0, pending_recharge_id:row.id,
        cartItemId: `recharge-${row.id}`, originalPrice:Number(row.amount), basePrice:Number(row.amount), discountAmount:0,
        subtitle:row.target_number || '',
        title:t('recharge.pending'), note:'Recovered confirmed recharge',
      })}>{t('recharge.add_to_cart')}</button>}
    </div>)}
  </section>;
}

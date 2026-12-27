import { useEffect, useState } from 'react';
import api from '../../api/axios';
import { useAuth } from '../../hooks/useAuth';

const money = new Intl.NumberFormat('fr-DZ',{ style:'currency',currency:'DZD' });
const points = new Intl.NumberFormat('fr-DZ');
const time = new Intl.DateTimeFormat('en-GB',{ dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Algiers' });

export default function StoreAhlaBalances() {
  const { user } = useAuth();
  const [snapshot,setSnapshot] = useState(null);
  const [reconciliation,setReconciliation] = useState(null);
  const [message,setMessage] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  const [revision,setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal:controller.signal };
    Promise.all([api.get('/finances/pool/store',options),api.get('/finances/reconciliation/today',options)])
      .then(([current,report]) => {
        if (controller.signal.aborted) return;
        setSnapshot(current.data.data);
        setReconciliation(report.data.data);
        setLoading(false);
      }).catch(err => {
        if (controller.signal.aborted) return;
        setError(err.response?.data?.message || 'Could not load Ahla balances.');
        setLoading(false);
      });
    return () => controller.abort();
  },[user.storeId,revision]);

  async function synchronize() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api.post('/finances/pool/sync');
      setRevision(value=>value+1);
      setMessage('Store Ahla balance synced.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not sync Ahla balance.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div><h1 className="text-2xl font-bold">Ahla balances and reconciliation</h1>
        {user.storeName && <p className="text-gray-600">{user.storeName}</p>}</div>
      <button type="button" disabled={busy || loading} onClick={synchronize}
        className="rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white disabled:opacity-50">
        {busy ? 'Syncing…' : 'Sync Ahla balance'}
      </button>
    </header>
    {message && <p role="status" className="text-green-700">{message}</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {loading && <p role="status">Loading Ahla balances…</p>}
    {snapshot && <section className="rounded-xl border bg-white p-4">
      <h2 className="font-semibold">Latest provider balance</h2>
      <p className="text-sm text-gray-600">{time.format(new Date(snapshot.observed_at))} Algeria time</p>
      <dl className="mt-3 grid gap-4 sm:grid-cols-3">
        <div><dt>Storm balance</dt><dd>{money.format(snapshot.balance)}</dd></div>
        <div><dt>Bonus balance</dt><dd>{money.format(snapshot.bonus)}</dd></div>
        <div><dt>Points</dt><dd>{points.format(snapshot.points)}</dd></div>
      </dl>
    </section>}
    <section className="space-y-3 rounded-xl border bg-white p-4">
      <h2 className="font-semibold">Daily reconciliation</h2>
      {reconciliation?.status === 'no_snapshot' && <p>Sync a balance to start today’s comparison.</p>}
      {reconciliation?.status === 'awaiting_comparison' && <p>Opening balance recorded. Sync again to compare.</p>}
      {reconciliation?.status === 'compared' && <>
        <p className="text-sm text-gray-600">
          {time.format(new Date(reconciliation.openingAt))} to {time.format(new Date(reconciliation.latestAt))} Algeria time
        </p>
        <table className="w-full text-start">
          <thead><tr><th scope="col">Measure</th><th scope="col">Storm + bonus</th><th scope="col">Points</th></tr></thead>
          <tbody>{[['opening','Opening'],['expected','Expected from POS records'],['actual','Provider reading'],['difference','Difference']].map(([key,label]) =>
            <tr key={key} className="border-t"><th className="py-2 text-start" scope="row">{label}</th>
              <td>{money.format(reconciliation[key].balance)}</td><td>{points.format(reconciliation[key].points)}</td></tr>)}</tbody>
        </table>
        <p className="text-sm text-gray-600">Review differences against carrier statements and recorded SIM and Storm activity.</p>
      </>}
    </section>
  </section>;
}

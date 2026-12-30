import PendingRecharges from '../../components/PendingRecharges';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import { useAuth } from '../../hooks/useAuth';

const card = 'space-y-3 rounded-xl border border-gray-200 bg-white p-4';
const input = 'w-full rounded-lg border border-gray-300 px-3 py-2';
const button = 'rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white disabled:opacity-50';
const currency = new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD' });

function Field({ name, label, type = 'text', ...props }) {
  return <label className="block text-sm font-medium">{label}
    <input className={input} name={name} type={type} required {...props} />
  </label>;
}

function AhlaFields() {
  return <>
    <Field name="ahla_phone" label="Ahla phone number" type="tel" />
    <Field name="ahla_password" label="Ahla password" type="password" autoComplete="new-password" />
    <Field name="ahla_pin" label="Ahla PIN" type="password" inputMode="numeric" pattern="[0-9]{4,12}" autoComplete="new-password" />
  </>;
}

function StaffFields() {
  return <>
    <Field name="full_name" label="Full name" maxLength={100} />
    <Field name="username" label="POS username" maxLength={50} />
    <Field name="phone" label="Staff phone number" type="tel" />
    <Field name="password" label="Initial POS password" type="password" minLength={8} autoComplete="new-password" />
  </>;
}

function useStoreData(path, scope) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.get(path, { signal: controller.signal }).then(response => {
      if (!controller.signal.aborted) { setRows(response.data.data); setLoading(false); }
    }).catch(err => {
      if (!controller.signal.aborted) { setError(err.response?.data?.message || 'Could not load this page.'); setLoading(false); }
    });
    return () => controller.abort();
  }, [path, scope, revision]);
  return { rows, loading, error, setError, refresh: () => setRevision(value => value + 1) };
}

function useSave(setError, onSaved) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const save = async (request, message) => {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await request();
      setNotice(message);
      onSaved();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save changes.');
    } finally {
      setBusy(false);
    }
  };
  return { busy, notice, save };
}

function Status({ error, loading, notice }) {
  return <>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {loading && <p role="status">Loading…</p>}
    {notice && <p role="status" className="text-green-800">{notice}</p>}
  </>;
}

export function StoreOverview({ manage = false }) {
  const { user, switchStore } = useAuth();
  const { rows, refresh, setError, ...status } = useStoreData(
    user.storeId ? '/stores/overview' : '/stores/overview?scope=all', user.storeId);
  const { busy, notice, save } = useSave(setError, refresh);
  const [replace, setReplace] = useState(null);

  function onboard(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const { name, ahla_phone, ahla_password, ahla_pin, ...admin } = Object.fromEntries(new FormData(form));
    save(async () => {
      await api.post('/stores/onboard', { name, ahla_phone, ahla_password, ahla_pin, admin });
      form.reset();
    }, 'Store and Store Admin created. The administrator must enroll an authenticator at sign-in.');
  }

  return <section className="space-y-5">
    <h1 className="text-2xl font-bold">{manage ? 'Stores' : user.storeId ? 'Store overview' : 'Head Office overview'}</h1>
    <Status {...status} notice={notice} />
    <PendingRecharges />
    {manage && <form className={card} onSubmit={onboard}>
      <h2 className="font-semibold">Create store</h2>
      <Field name="name" label="Store name" maxLength={100} />
      <fieldset className="grid gap-3 sm:grid-cols-3">
        <legend className="font-semibold">Ahla account</legend><AhlaFields />
      </fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="font-semibold">Initial Store Admin</legend><StaffFields />
      </fieldset>
      <button className={button} disabled={busy}>Create store and administrator</button>
    </form>}
    {!status.loading && !rows.length && <p>No stores to display.</p>}
    <div className="grid gap-4 lg:grid-cols-2">
      {rows.map(store => <article className={card} key={store.id}>
        <h2 className="text-lg font-semibold">{store.name} <span className="text-sm font-normal text-gray-600">· {store.is_active ? 'Active' : 'Inactive'}</span></h2>
        <dl className="grid gap-2 sm:grid-cols-2">
          <div><dt>Sales today before loyalty redemption</dt><dd>{currency.format(store.gross_today)}</dd></div>
          <div><dt>Sales this month before loyalty redemption</dt><dd>{currency.format(store.gross_month)}</dd></div>
          <div><dt>Inventory value at cost</dt><dd>{currency.format(store.inventory_cost)}</dd></div>
          <div><dt>Open registers</dt><dd>{store.open_registers}</dd></div>
          <div><dt>Low-stock products</dt><dd>{store.low_stock}</dd></div>
          <div><dt>Ahla credentials</dt><dd>{store.ahla_configured ? 'Configured' : 'Setup needed'}</dd></div>
        </dl>
        {user.isSuperuser && !user.storeId && store.is_active && <button className={button}
          onClick={() => switchStore(store.id).catch(err => setError(err.response?.data?.message || 'Could not open store.'))}>Open store</button>}
        {manage && <button type="button" className="ms-3 text-blue-700" onClick={() => setReplace(replace === store.id ? null : store.id)}>Replace Ahla credentials</button>}
        {manage && replace === store.id && <form className="space-y-2" onSubmit={event => {
          event.preventDefault();
          if (!window.confirm('Replace this store’s Ahla credentials?')) return;
          const body = Object.fromEntries(new FormData(event.currentTarget));
          save(async () => { await api.put('/stores/' + store.id + '/ahla', body); setReplace(null); }, 'Ahla credentials replaced.');
        }}>
          <AhlaFields /><button className={button} disabled={busy}>Save replacement</button>
        </form>}
        {user.storeId && <p><Link className="text-blue-700" to="/admin/staff">Manage store cashiers</Link></p>}
      </article>)}
    </div>
  </section>;
}

export function StoreStaff() {
  const { user } = useAuth();
  const { rows, refresh, setError, ...status } = useStoreData('/stores/staff', user.storeId);
  const { busy, notice, save } = useSave(setError, refresh);
  const [resetId, setResetId] = useState(null);
  return <section className="space-y-4">
    <h1 className="text-2xl font-bold">Cashiers &amp; Staff</h1>
    <Status {...status} notice={notice} />
    <form className={card} onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const body = Object.fromEntries(new FormData(form));
      save(async () => { await api.post('/stores/staff', body); form.reset(); }, 'Cashier created.');
    }}>
      <h2 className="font-semibold">Create cashier</h2><StaffFields />
      <button className={button} disabled={busy}>Create cashier</button>
    </form>
    {rows.map(cashier => <article className={card} key={cashier.id}>
      <h2 className="font-semibold">{cashier.full_name} · {cashier.username}</h2>
      <p>{cashier.is_active ? 'Active' : 'Inactive'}</p>
      {cashier.manageable ? <>
        <button className={button} disabled={busy} onClick={() => {
          if (window.confirm(cashier.is_active ? 'Deactivate this cashier?' : 'Reactivate this cashier?')) {
            save(() => api.patch('/stores/staff/' + cashier.id, { is_active: !cashier.is_active }), 'Cashier status updated.');
          }
        }}>{cashier.is_active ? 'Deactivate' : 'Reactivate'}</button>
        <button className="ms-3 text-blue-700" onClick={() => setResetId(resetId === cashier.id ? null : cashier.id)}>Reset password</button>
        {resetId === cashier.id && <form className="space-y-2" onSubmit={event => {
          event.preventDefault();
          const password = new FormData(event.currentTarget).get('password');
          save(async () => {
            await api.patch('/stores/staff/' + cashier.id, { password });
            setResetId(null);
          }, 'Password reset and existing sessions revoked.');
        }}>
          <Field name="password" label="New POS password" type="password" minLength={8} autoComplete="new-password" />
          <button className={button} disabled={busy}>Save password</button>
        </form>}
      </> : <p>Head Office manages this account because it has multiple stores.</p>}
    </article>)}
  </section>;
}

export function StoreAudit() {
  const { user } = useAuth();
  const { rows, error, loading } = useStoreData('/stores/audit', user.storeId);
  return <section className="space-y-3">
    <h1 className="text-2xl font-bold">Store audit log</h1>
    <Status error={error} loading={loading} />
    {!loading && !rows.length && <p>No store audit records yet.</p>}
    {rows.map(row => <article key={row.id} className={card}>
      <p>{row.description || row.action}</p><time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString()}</time>
    </article>)}
  </section>;
}

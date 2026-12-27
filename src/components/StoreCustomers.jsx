import { useContext, useEffect, useState } from 'react';
import { AuthContext } from '../context/authState';
import api from '../api/axios';

const empty = { phone_number:'', first_name:'', last_name:'', address:'', profession:'', notes:'' };
const labels = { phone_number:'Phone', first_name:'First name', last_name:'Last name', address:'Address', profession:'Profession', notes:'Notes' };
const input = 'rounded-lg border border-gray-300 px-3 py-2 text-sm';
const button = 'rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';

export default function StoreCustomers() {
  const { user } = useContext(AuthContext);
  const [query,setQuery] = useState('');
  const [rows,setRows] = useState([]);
  const [form,setForm] = useState(null);
  const [selected,setSelected] = useState(null);
  const [ledger,setLedger] = useState([]);
  const [history,setHistory] = useState([]);
  const [type,setType] = useState('accessory');
  const [error,setError] = useState('');
  const [revision,setRevision] = useState(0);
  const [points,setPoints] = useState('');
  const [reason,setReason] = useState('');
  useEffect(() => {
    if (!user?.storeId) return;
    let active = true;
    const timer = setTimeout(() => {
      api.get('/customers',{params:{q:query,limit:200}}).then(r => {
        if (active) setRows(r.data.data);
      }).catch(e => { if (active) setError(e.response?.data?.message || 'Could not load customers.'); });
    },250);
    return () => { active=false; clearTimeout(timer); };
  },[query,revision,user?.storeId]);
  useEffect(() => {
    if (!selected?.id) return;
    let active=true;
    Promise.all([api.get('/customers/'+selected.id+'/loyalty-ledger'),
      api.get('/customers/'+selected.id+'/purchases',{params:{type}})]).then(([l,h]) => {
      if (active) { setLedger(l.data.data); setHistory(h.data.data); }
    }).catch(e => { if (active) setError(e.response?.data?.message || 'Could not load history.'); });
    return () => { active=false; };
  },[selected?.id,type,revision]);
  const run = async fn => {
    setError('');
    try { await fn(); } catch (e) { setError(e.response?.data?.message || 'Request failed.'); }
  };
  const save = e => {
    e.preventDefault();
    run(async () => {
      const { id } = form;
      const body = Object.fromEntries(Object.keys(labels).map(key=>[key,form[key] || '']));
      const result = id ? await api.patch('/customers/'+id,body) : await api.post('/customers',body);
      setForm(null); setSelected(result.data.data); setRevision(n=>n+1);
    });
  };
  if (!user?.storeId) return <p className="p-6">Select a store to manage its customers and loyalty.</p>;
  return <main className="space-y-4 p-4">
    <h1 className="text-2xl font-bold">Store customers</h1>
    <p className="text-sm text-gray-600">Customer records and points belong to the selected store.</p>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <div className="flex gap-2">
      <input className={input} placeholder="Search name or phone" value={query} onChange={e=>setQuery(e.target.value)} />
      <button className={button} onClick={()=>setForm({...empty})}>Add customer</button>
    </div>
    {form && <form onSubmit={save} className="grid gap-2 rounded-xl border p-4 sm:grid-cols-2">
      {Object.entries(labels).map(([key,label]) => <label key={key} className="flex flex-col gap-1 text-sm">{label}
        <input className={input} required={key!=='notes'} value={form[key] || ''}
          onChange={e=>setForm({...form,[key]:e.target.value})} /></label>)}
      <div className="flex gap-2"><button className={button}>Save</button>
        <button type="button" onClick={()=>setForm(null)}>Cancel</button></div>
    </form>}
    <div className="divide-y rounded-xl border">
      {rows.map(c=><div key={c.id} className="flex items-center justify-between gap-2 p-3">
        <button className="text-left" onClick={()=>setSelected(c)}>{c.first_name} {c.last_name} · {c.phone_number}</button>
        <span>{c.available_points} pts</span>
        <button onClick={()=>setForm(c)} className="text-blue-700">Edit</button>
      </div>)}
    </div>
    {selected && <section className="space-y-3 rounded-xl border p-4">
      <h2 className="font-bold">{selected.first_name} {selected.last_name} · {selected.available_points} pts</h2>
      <label>Purchase history <select className={input} value={type} onChange={e=>setType(e.target.value)}>
        <option value="accessory">Products</option><option value="sim">SIM</option><option value="storm">Storm</option>
      </select></label>
      {history.map(r=><p key={r.id}>{r.label} · {r.amount}</p>)}
      <h3 className="font-semibold">Loyalty ledger</h3>
      {ledger.map(r=><p key={r.id}>{r.transaction_type} · {r.points}</p>)}
      {user.role==='admin' && <form className="flex flex-wrap gap-2" onSubmit={e=>{
        e.preventDefault(); run(async()=>{
          const r=await api.post('/customers/'+selected.id+'/adjust-points',{points:Number(points),reason});
          setSelected(r.data.data); setPoints(''); setReason(''); setRevision(n=>n+1);
        });
      }}>
        <input className={input} type="number" step="0.01" required placeholder="Points" value={points} onChange={e=>setPoints(e.target.value)} />
        <input className={input} required placeholder="Reason" value={reason} onChange={e=>setReason(e.target.value)} />
        <button className={button}>Adjust points</button>
      </form>}
    </section>}
  </main>;
}

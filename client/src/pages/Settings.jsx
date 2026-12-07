import { useEffect, useState } from 'react'; import { api } from '../api'; import { useToast } from '../App';
export default function Settings() {
  const [s, setS] = useState(null), toast = useToast();
  useEffect(() => { api('/settings').then(setS).catch(e => toast(e.message, true)); }, []);
  if (!s) return <p>Loading…</p>; const u = (k, v) => setS({ ...s, [k]: v });
  const logo = e => { const f = e.target.files[0]; if (!f) return; if (f.size > 500000) return toast('Logo must be under 500 KB', true); const r = new FileReader(); r.onload = () => u('shopLogo', r.result); r.readAsDataURL(f); };
  const save = async e => { e.preventDefault(); try { setS(await api('/settings', { method: 'PUT', body: s })); toast('Settings saved'); } catch (x) { toast(x.message, true); } };
  return <form onSubmit={save} className="card mx-auto max-w-xl space-y-3"><h1 className="text-xl font-semibold">Settings</h1>
    {[['shopName', 'Shop name'], ['shopAddress', 'Shop address'], ['shopPhone', 'Shop phone'], ['billNumberPrefix', 'Bill number prefix (e.g. OPT)'], ['currency', 'Currency']].map(([k, l]) => <div key={k}><label className="lbl">{l}</label><input className="inp" value={s[k] || ''} onChange={e => u(k, e.target.value)} /></div>)}
    <div><label className="lbl">Shop logo</label>{s.shopLogo && <img src={s.shopLogo} alt="" className="mb-2 h-14" />}<input type="file" accept="image/*" onChange={logo} /></div>
    <p className="text-xs text-slate-500">Next bill number: {s.billNumberPrefix}-{new Date().getFullYear()}-{String((s.billNumberSequence || 0) + 1).padStart(4, '0')} (numbering is automatic).</p>
    <button className="btn">Save settings</button></form>;
}

import { useState, useEffect, createContext, useContext } from 'react';
import { Routes, Route, NavLink, Navigate, useNavigate } from 'react-router-dom';
import { LayoutDashboard, FilePlus, FileText, Users, Search, Wallet, BarChart3, Settings as Cog, LogOut, Menu } from 'lucide-react';
import { api } from './api';
import Dashboard from './pages/Dashboard'; import BillForm from './pages/BillForm'; import Bills from './pages/Bills';
import BillView from './pages/BillView'; import Customers from './pages/Customers'; import Reports from './pages/Reports'; import SettingsPage from './pages/Settings';

const Ctx = createContext(); export const useToast = () => useContext(Ctx);
const nav = [['/', 'Dashboard', LayoutDashboard], ['/bills/new', 'Add New Bill', FilePlus], ['/bills', 'All Bills', FileText], ['/customers', 'Customers', Users], ['/search', 'Search', Search], ['/payments', 'Payments', Wallet], ['/reports', 'Reports', BarChart3], ['/settings', 'Settings', Cog]];

function Login({ onDone }) {
  const [f, setF] = useState({ username: '', password: '' }), [err, setErr] = useState(''), [setup, setSetup] = useState(false);
  const go = async e => { e.preventDefault(); setErr('');
    try { if (setup) await api('/auth/setup', { method: 'POST', body: f }); const { token } = await api('/auth/login', { method: 'POST', body: f }); localStorage.setItem('token', token); onDone(); }
    catch (x) { setErr(x.message); } };
  return <div className="flex min-h-screen items-center justify-center p-4"><form onSubmit={go} className="card w-full max-w-sm space-y-3">
    <h1 className="text-xl font-semibold text-brand">Optical Digital Bill Book</h1>
    <div><label className="lbl">Username</label><input className="inp" value={f.username} onChange={e => setF({ ...f, username: e.target.value })} /></div>
    <div><label className="lbl">Password</label><input type="password" className="inp" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} /></div>
    {err && <p className="text-sm text-red-600">{err}</p>}
    <button className="btn w-full justify-center">{setup ? 'Create owner and sign in' : 'Sign in'}</button>
    <button type="button" className="text-xs text-slate-500 underline" onClick={() => setSetup(!setup)}>{setup ? 'I already have an account' : 'First time? Create the owner account'}</button>
  </form></div>;
}

export default function App() {
  const [authed, setAuthed] = useState(!!localStorage.getItem('token')), [toast, setToast] = useState(null), [open, setOpen] = useState(false), nv = useNavigate();
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 3500); return () => clearTimeout(t); } }, [toast]);
  if (!authed) return <Login onDone={() => setAuthed(true)} />;
  const notify = (msg, error) => setToast({ msg, error });
  return <Ctx.Provider value={notify}>
    <div className="flex min-h-screen">
      <aside className={`fixed inset-y-0 left-0 z-30 w-56 transform bg-brand-dark p-3 text-white transition md:static md:translate-x-0 ${open ? '' : '-translate-x-full'}`}>
        <div className="mb-4 px-2 text-lg font-semibold">Optical Bill Book</div>
        {nav.map(([to, label, I]) => <NavLink key={to} to={to} end onClick={() => setOpen(false)} className={({ isActive }) => `mb-1 flex items-center gap-2 rounded px-3 py-2 text-sm ${isActive ? 'bg-white/20' : 'hover:bg-white/10'}`}><I size={16} />{label}</NavLink>)}
        <button onClick={() => { localStorage.removeItem('token'); setAuthed(false); nv('/'); }} className="mt-1 flex w-full items-center gap-2 rounded px-3 py-2 text-sm hover:bg-white/10"><LogOut size={16} />Logout</button>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-6">
        <button className="btn2 no-print mb-3 md:hidden" onClick={() => setOpen(!open)}><Menu size={16} />Menu</button>
        <Routes>
          <Route path="/" element={<Dashboard />} /><Route path="/bills/new" element={<BillForm />} /><Route path="/bills/:id/edit" element={<BillForm />} />
          <Route path="/bills" element={<Bills title="All Bills" />} /><Route path="/search" element={<Bills title="Search" search />} /><Route path="/payments" element={<Bills title="Payments" payments />} />
          <Route path="/bills/:id" element={<BillView />} /><Route path="/customers" element={<Customers />} /><Route path="/reports" element={<Reports />} /><Route path="/settings" element={<SettingsPage />} /><Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
    </div>
    {toast && <div className={`fixed bottom-4 right-4 z-50 rounded px-4 py-2 text-sm text-white shadow ${toast.error ? 'bg-red-600' : 'bg-green-700'}`}>{toast.msg}</div>}
  </Ctx.Provider>;
}

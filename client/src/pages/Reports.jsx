import { useEffect, useState } from 'react'; import { Download } from 'lucide-react'; import { api, money } from '../api'; import { useToast } from '../App';
const types = [['sales', 'Sales report'], ['collections', 'Total collections'], ['outstanding', 'Outstanding balance'], ['overdue', 'Overdue payments'], ['customers', 'Customer orders']];
const moneyCols = ['Billed', 'Collected', 'Balance', 'Total', 'Paid'];
export default function Reports() {
  const [q, setQ] = useState({ type: 'sales', period: 'daily', from: '', to: '' }), [d, setD] = useState(null), toast = useToast();
  useEffect(() => { setD(null); api('/reports?' + new URLSearchParams(Object.entries(q).filter(([, v]) => v))).then(setD).catch(e => toast(e.message, true)); }, [q]);
  const s = (k, v) => setQ(x => ({ ...x, [k]: v })), usesPeriod = ['sales', 'collections'].includes(q.type);
  const csv = () => { const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`, text = [d.columns, ...d.rows].map(r => r.map(esc).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = `${q.type}-report.csv`; a.click(); };
  const total = i => d.rows.reduce((t, r) => t + (Number(r[i]) || 0), 0);
  return <div className="space-y-4"><h1 className="text-2xl font-semibold">Reports</h1>
    <div className="card grid gap-2 sm:grid-cols-5">
      <select className="inp" value={q.type} onChange={e => s('type', e.target.value)}>{types.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <select className="inp" disabled={!usesPeriod} value={q.period} onChange={e => s('period', e.target.value)}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select>
      <input type="date" className="inp" value={q.from} onChange={e => s('from', e.target.value)} title="From" /><input type="date" className="inp" value={q.to} onChange={e => s('to', e.target.value)} title="To" />
      <button className="btn justify-center" disabled={!d || !d.rows.length} onClick={csv}><Download size={14} />Download CSV</button></div>
    <div className="card overflow-x-auto p-0">{!d ? <p className="p-4">Loading…</p> : d.rows.length === 0 ? <p className="p-6 text-center text-sm text-slate-500">No data for these filters. Try a wider date range.</p> :
      <table className="w-full min-w-[600px]"><thead><tr>{d.columns.map(c => <th key={c} className="th">{c}</th>)}</tr></thead><tbody>
        {d.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className="td">{moneyCols.includes(d.columns[j]) ? money(v) : v}</td>)}</tr>)}
        {['sales', 'collections', 'customers'].includes(q.type) && <tr className="font-semibold">{d.columns.map((c, j) => <td key={c} className="td bg-slate-50">{j === 0 ? 'Total' : (moneyCols.includes(c) ? money(total(j)) : ['Bills', 'Payments'].includes(c) ? total(j) : '')}</td>)}</tr>}</tbody></table>}</div></div>;
}

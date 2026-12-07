import { useEffect, useState } from 'react'; import { Link, useNavigate } from 'react-router-dom'; import { Eye, Pencil, Printer, Download } from 'lucide-react';
import { api, money, fmtDate } from '../api'; import { makePdf } from '../pdf'; import { useToast } from '../App';
const badge = s => ({ Paid: 'bg-green-100 text-green-800', 'Partially Paid': 'bg-amber-100 text-amber-800', Pending: 'bg-red-100 text-red-800' }[s]);
export default function Bills({ title, search, payments }) {
  const [q, setQ] = useState({ name: '', phone: '', date: '', systemBillNumber: '', bookBillNumber: '', status: '', overdue: '', sort: 'newest' }), [rows, setRows] = useState(null), toast = useToast(), nv = useNavigate();
  useEffect(() => { const t = setTimeout(() => { const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString();
    api('/bills?' + p).then(setRows).catch(e => toast(e.message, true)); }, 250); return () => clearTimeout(t); }, [q]);
  const s = (k, v) => setQ(x => ({ ...x, [k]: v }));
  const act = async (b, kind) => { const { bill } = await api('/bills/' + b._id), st = await api('/settings');
    if (kind === 'pdf') makePdf(bill, st); else { nv(`/bills/${b._id}?print=1`); } };
  const F = (k, ph, type = 'text') => <input type={type} placeholder={ph} className="inp" value={q[k]} onChange={e => s(k, e.target.value)} />;
  return <div className="space-y-4"><h1 className="text-2xl font-semibold">{title}</h1>
    <div className="card grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {(search || !payments) && <>{F('name', 'Customer name')}{F('phone', 'Phone number')}</>}
      {search && <>{F('date', 'Order date', 'date')}{F('systemBillNumber', 'System bill no. (OPT-2026-0001)')}{F('bookBillNumber', 'Book bill no.')}</>}
      <select className="inp" value={q.status} onChange={e => s('status', e.target.value)}><option value="">All statuses</option><option>Paid</option><option>Partially Paid</option><option>Pending</option></select>
      <select className="inp" value={q.overdue} onChange={e => s('overdue', e.target.value)}><option value="">Overdue: any</option><option value="true">Overdue only</option></select>
      <select className="inp" value={q.sort} onChange={e => s('sort', e.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></div>
    <div className="card overflow-x-auto p-0">{rows === null ? <p className="p-4">Loading…</p> : rows.length === 0 ? <p className="p-6 text-center text-sm text-slate-500">No bills match. Change the filters or add a new bill.</p> :
      <table className="w-full min-w-[800px]"><thead><tr>{['Customer', 'Phone', 'System Bill No.', 'Book Bill No.', 'Date', 'Total', ...(payments ? ['Paid', 'Due'] : []), 'Balance', 'Status', ''].map(h => <th key={h} className="th">{h}</th>)}</tr></thead><tbody>
        {rows.map(b => <tr key={b._id} className="cursor-pointer hover:bg-slate-50" onClick={() => nv('/bills/' + b._id)}>
          <td className="td">{b.customerId?.customerName}</td><td className="td">{b.customerId?.phoneNumber}</td><td className="td">{b.systemBillNumber}</td><td className="td">{b.bookBillNumber || '-'}</td><td className="td">{fmtDate(b.orderDate)}</td><td className="td">{money(b.totalBillAmount)}</td>
          {payments && <><td className="td">{money(b.totalPaid)}</td><td className={`td ${b.isOverdue ? 'font-semibold text-red-600' : ''}`}>{fmtDate(b.dueDate)}{b.isOverdue && ' (overdue)'}</td></>}
          <td className="td">{money(b.balanceAmount)}</td><td className="td"><span className={`rounded px-2 py-0.5 text-xs ${badge(b.paymentStatus)}`}>{b.paymentStatus}</span></td>
          <td className="td whitespace-nowrap" onClick={e => e.stopPropagation()}><Link title="View" className="btn2 !px-2" to={'/bills/' + b._id}><Eye size={14} /></Link> <Link title="Edit" className="btn2 !px-2" to={`/bills/${b._id}/edit`}><Pencil size={14} /></Link> <button title="Print" className="btn2 !px-2" onClick={() => act(b, 'print')}><Printer size={14} /></button> <button title="Download PDF" className="btn2 !px-2" onClick={() => act(b, 'pdf')}><Download size={14} /></button></td></tr>)}</tbody></table>}</div></div>;
}

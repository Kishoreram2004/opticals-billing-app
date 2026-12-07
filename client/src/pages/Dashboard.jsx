import { useEffect, useState } from 'react'; import { Link } from 'react-router-dom'; import { api, money, fmtDate } from '../api';
export default function Dashboard() {
  const [d, setD] = useState(null), [err, setErr] = useState('');
  useEffect(() => { api('/dashboard').then(setD).catch(e => setErr(e.message)); }, []);
  if (err) return <p className="text-red-600">{err}</p>; if (!d) return <p>Loading…</p>;
  const stats = [['Total Customers', d.totalCustomers], ['Total Bills', d.totalBills], ['Amount Billed', money(d.totalBilled)], ['Amount Collected', money(d.totalCollected)], ['Outstanding Balance', money(d.totalOutstanding)],
    ["Today's Orders", d.todaysOrders], ["Today's Collections", money(d.todaysCollections)], ['Due in 7 Days', d.upcomingDue], ['Overdue Payments', d.overdue]];
  return <div className="space-y-5"><h1 className="text-2xl font-semibold">Dashboard</h1>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{stats.map(([k, v]) => <div key={k} className={`card ${k === 'Overdue Payments' && v > 0 ? 'border-red-300 bg-red-50' : ''}`}><div className="text-xs text-slate-500">{k}</div><div className="mt-1 text-xl font-semibold">{v}</div></div>)}</div>
    <div className="card overflow-x-auto"><h2 className="mb-2 font-semibold">Recently created bills</h2>
      {d.recentBills.length === 0 ? <p className="text-sm text-slate-500">No bills yet. <Link className="text-brand underline" to="/bills/new">Create your first bill</Link></p> :
        <table className="w-full"><thead><tr>{['Bill No.', 'Customer', 'Date', 'Total', 'Balance'].map(h => <th key={h} className="th">{h}</th>)}</tr></thead><tbody>
          {d.recentBills.map(b => <tr key={b._id}><td className="td"><Link className="text-brand underline" to={`/bills/${b._id}`}>{b.systemBillNumber}</Link></td><td className="td">{b.customerId?.customerName}</td><td className="td">{fmtDate(b.orderDate)}</td><td className="td">{money(b.totalBillAmount)}</td><td className="td">{money(b.balanceAmount)}</td></tr>)}</tbody></table>}
    </div></div>;
}

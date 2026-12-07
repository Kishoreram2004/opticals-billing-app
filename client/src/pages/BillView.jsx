import { useEffect, useState } from 'react'; import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom'; import { Printer, Download, MessageCircle, Pencil, Trash2 } from 'lucide-react';
import { api, money, fmtDate, isoDate } from '../api'; import { makePdf, pdfFile } from '../pdf'; import Rx from '../Rx'; import { useToast } from '../App';
export default function BillView() {
  const { id } = useParams(), [sp] = useSearchParams(), nv = useNavigate(), toast = useToast(), [d, setD] = useState(null), [s, setS] = useState({});
  const [p, setP] = useState({ amount: '', paymentDate: isoDate(new Date()), paymentMethod: '', notes: '' });
  const load = () => api('/bills/' + id).then(setD).catch(e => toast(e.message, true));
  useEffect(() => { load(); api('/settings').then(setS); }, [id]);
  useEffect(() => { if (d && sp.get('print')) setTimeout(() => window.print(), 300); }, [d]);
  if (!d) return <p>Loading…</p>; const { bill: b, payments } = d, f = x => [x?.brand, x?.description].filter(Boolean).join(' - ') || '-';
  const pay = async e => { e.preventDefault(); try { await api(`/bills/${id}/payments`, { method: 'POST', body: p }); toast('Payment recorded'); setP({ ...p, amount: '', notes: '' }); load(); } catch (x) { toast(x.message, true); } };
  const del = async () => { if (!confirm(`Delete bill ${b.systemBillNumber} and its payments? This cannot be undone.`)) return; try { await api(`/bills/${id}?confirm=true`, { method: 'DELETE' }); toast('Bill deleted'); nv('/bills'); } catch (x) { toast(x.message, true); } };
  const wa = async () => {
    const text = `${s.shopName || 'Optical'} - Bill ${b.systemBillNumber}\nTotal: ${money(b.totalBillAmount)}\nPaid: ${money(b.totalPaid)}\nBalance: ${money(b.balanceAmount)}${b.dueDate ? '\nDue: ' + fmtDate(b.dueDate) : ''}`, file = pdfFile(b, s);
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); } catch { /* cancelled */ } return; } // phone: pick WhatsApp, PDF attached
    makePdf(b, s); // computer: browsers cannot attach files to WhatsApp links
    toast('PDF downloaded. Attach it in the WhatsApp chat that just opened.');
    window.open(`https://wa.me/${b.customerId.phoneNumber.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`);
  };
  const Row = ([k, v]) => <div key={k} className="flex justify-between border-b border-slate-100 py-1 text-sm"><span className="text-slate-500">{k}</span><span className="font-medium">{v}</span></div>;
  return <div className="mx-auto max-w-3xl space-y-4">
    <div className="no-print flex flex-wrap gap-2"><button className="btn" onClick={() => window.print()}><Printer size={14} />Print</button><button className="btn2" onClick={() => makePdf(b, s)}><Download size={14} />Download PDF</button><button className="btn2" onClick={wa}><MessageCircle size={14} />Send PDF on WhatsApp</button><Link className="btn2" to={`/bills/${id}/edit`}><Pencil size={14} />Edit</Link><button className="btn2 text-red-600" onClick={del}><Trash2 size={14} />Delete</button><Link className="btn2" to="/bills">Back to bills</Link></div>
    {b.isOverdue && <div className="no-print rounded border border-red-300 bg-red-50 p-2 text-sm text-red-700">Payment overdue since {fmtDate(b.dueDate)}. Balance {money(b.balanceAmount)}.</div>}
    <div className="card space-y-4"><div className="text-center">{s.shopLogo && <img src={s.shopLogo} alt="" className="mx-auto mb-1 h-14" />}<div className="text-xl font-bold">{s.shopName}</div><div className="text-sm text-slate-600">{s.shopAddress} {s.shopPhone && `| ${s.shopPhone}`}</div></div><hr />
      <div className="grid gap-x-6 sm:grid-cols-2">{[['Bill No.', b.systemBillNumber], ['Book Bill No.', b.bookBillNumber || '-'], ['Date', fmtDate(b.orderDate)], ['Customer', b.customerId.customerName], ['Phone', b.customerId.phoneNumber]].map(Row)}</div>
      <div><h3 className="mb-1 text-sm font-semibold">EYE PRESCRIPTION</h3><Rx readOnly value={{ ...b.prescription }} /></div>
      <div className="grid gap-x-6 sm:grid-cols-2">{[['Frame', f(b.frameDetails)], ['Lens', f(b.lensDetails)]].map(Row)}</div>
      <div className="grid gap-x-6 sm:grid-cols-2">{[['Total Amount', money(b.totalBillAmount)], ['Total Paid', money(b.totalPaid)], ['Balance', money(b.balanceAmount)], ['Due Date', fmtDate(b.dueDate)], ['Status', b.paymentStatus]].map(Row)}</div></div>
    <div className="card no-print space-y-3"><h2 className="font-semibold">Payment history</h2>
      {payments.length === 0 ? <p className="text-sm text-slate-500">No payments recorded yet.</p> : <table className="w-full"><tbody>{payments.map(x => <tr key={x._id}><td className="td">{fmtDate(x.paymentDate)}</td><td className="td">{money(x.amount)}</td><td className="td">{x.paymentMethod || '-'}</td><td className="td">{x.notes}</td></tr>)}</tbody></table>}
      {b.balanceAmount > 0 && <form onSubmit={pay} className="grid gap-2 sm:grid-cols-5"><input required type="number" min="0.01" step="0.01" placeholder="Amount" className="inp" value={p.amount} onChange={e => setP({ ...p, amount: e.target.value })} /><input type="date" className="inp" value={p.paymentDate} onChange={e => setP({ ...p, paymentDate: e.target.value })} /><input placeholder="Method (optional)" className="inp" value={p.paymentMethod} onChange={e => setP({ ...p, paymentMethod: e.target.value })} /><input placeholder="Notes (optional)" className="inp" value={p.notes} onChange={e => setP({ ...p, notes: e.target.value })} /><button className="btn justify-center">Record payment</button></form>}</div></div>;
}

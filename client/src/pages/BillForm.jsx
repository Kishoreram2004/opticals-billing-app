import { useEffect, useState } from 'react'; import { useNavigate, useParams } from 'react-router-dom';
import { api, emptyRx, isoDate, money } from '../api'; import Rx from '../Rx'; import { useToast } from '../App';
const Field = ({ l, children }) => <div><label className="lbl">{l}</label>{children}</div>;
export default function BillForm() {
  const { id } = useParams(), nv = useNavigate(), toast = useToast(), [busy, setBusy] = useState(false), [sys, setSys] = useState('');
  const [f, setF] = useState({ name: '', phone: '', bookBillNumber: '', orderDate: isoDate(new Date()), prescription: emptyRx(), frame: { brand: '', description: '' }, lens: { brand: '', description: '' }, total: '', advance: '', dueDate: '', method: '' });
  const [match, setMatch] = useState(null);
  useEffect(() => { if (!id) return; api('/bills/' + id).then(({ bill: b, payments }) => { setSys(b.systemBillNumber);
    setF({ name: b.customerId.customerName, phone: b.customerId.phoneNumber, bookBillNumber: b.bookBillNumber || '', orderDate: isoDate(b.orderDate), prescription: { ...emptyRx(), ...b.prescription }, frame: b.frameDetails || {}, lens: b.lensDetails || {}, total: b.totalBillAmount, advance: payments.find(p => p.isAdvance)?.amount || '', dueDate: isoDate(b.dueDate), method: '' }); }).catch(e => toast(e.message, true)); }, [id]);
  useEffect(() => { if (id || f.phone.length < 7) return setMatch(null); api('/customers?q=' + f.phone).then(r => { const m = r.find(c => c.phoneNumber === f.phone); setMatch(m || null); if (m) setF(x => ({ ...x, name: m.customerName })); }).catch(() => {}); }, [f.phone]);
  const u = (k, v) => setF(x => ({ ...x, [k]: v }));
  const total = Number(f.total || 0), adv = Number(f.advance || 0);
  const submit = async e => { e.preventDefault();
    if (!f.name.trim() || !/^[0-9+\-\s]{7,15}$/.test(f.phone)) return toast('Enter customer name and a valid phone number', true);
    if (!(total >= 0) || f.total === '') return toast('Enter the total bill amount', true);
    if (adv > total) return toast('Advance cannot be more than the total', true);
    setBusy(true);
    try { const body = { customer: { customerName: f.name.trim(), phoneNumber: f.phone }, bookBillNumber: f.bookBillNumber, orderDate: f.orderDate, prescription: f.prescription, frameDetails: f.frame, lensDetails: f.lens, totalBillAmount: total, advanceAmount: adv, dueDate: f.dueDate || undefined, paymentMethod: f.method };
      const b = await api(id ? '/bills/' + id : '/bills', { method: id ? 'PUT' : 'POST', body }); toast(id ? 'Bill updated' : 'Bill created: ' + b.systemBillNumber); nv('/bills/' + b._id); }
    catch (x) { toast(x.message, true); } setBusy(false); };
  return <form onSubmit={submit} className="mx-auto max-w-4xl space-y-4"><h1 className="text-2xl font-semibold">{id ? `Edit Bill ${sys}` : 'Add New Bill'}</h1>
    <div className="card grid gap-3 sm:grid-cols-2"><h2 className="font-semibold sm:col-span-2">Customer</h2>
      <Field l="Phone number"><input className="inp" value={f.phone} onChange={e => u('phone', e.target.value)} /></Field>
      <Field l="Customer name"><input className="inp" value={f.name} onChange={e => u('name', e.target.value)} /></Field>
      {match && <p className="text-xs text-green-700 sm:col-span-2">Existing customer found. This bill will be added to their history.</p>}
      <Field l="Physical book bill number"><input className="inp" value={f.bookBillNumber} onChange={e => u('bookBillNumber', e.target.value)} /></Field>
      <Field l="Order date"><input type="date" className="inp" value={f.orderDate} onChange={e => u('orderDate', e.target.value)} /></Field></div>
    <div className="card space-y-3"><h2 className="font-semibold">Eye Prescription</h2><Rx value={f.prescription} onChange={v => u('prescription', v)} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field l="Frame brand"><input className="inp" value={f.frame.brand || ''} onChange={e => u('frame', { ...f.frame, brand: e.target.value })} /></Field>
        <Field l="Frame model / description"><input className="inp" value={f.frame.description || ''} onChange={e => u('frame', { ...f.frame, description: e.target.value })} /></Field>
        <Field l="Lens brand"><input className="inp" value={f.lens.brand || ''} onChange={e => u('lens', { ...f.lens, brand: e.target.value })} /></Field>
        <Field l="Lens type / description"><input className="inp" value={f.lens.description || ''} onChange={e => u('lens', { ...f.lens, description: e.target.value })} /></Field></div></div>
    <div className="card grid gap-3 sm:grid-cols-2"><h2 className="font-semibold sm:col-span-2">Billing</h2>
      <Field l="Total bill amount (₹)"><input type="number" min="0" step="0.01" className="inp" value={f.total} onChange={e => u('total', e.target.value)} /></Field>
      <Field l="Advance amount (₹)"><input type="number" min="0" step="0.01" className="inp" value={f.advance} onChange={e => u('advance', e.target.value)} /></Field>
      <Field l="Due date"><input type="date" className="inp" value={f.dueDate} onChange={e => u('dueDate', e.target.value)} /></Field>
      <div className="rounded bg-brand-soft p-2 text-sm">Balance after advance: <b>{money(Math.max(total - adv, 0))}</b></div></div>
    <div className="flex gap-2"><button className="btn" disabled={busy}>{busy ? 'Saving…' : id ? 'Save changes' : 'Create bill'}</button><button type="button" className="btn2" onClick={() => nv(-1)}>Cancel</button></div></form>;
}

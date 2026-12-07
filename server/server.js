require('dotenv').config();
const express = require('express'), cors = require('cors'), mongoose = require('mongoose');
const jwt = require('jsonwebtoken'), bcrypt = require('bcryptjs');
const { Customer, Bill, Payment, Settings, User } = require('./models');
const wa = require('./whatsapp'), fs = require('fs');
if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET missing in .env');

const app = express(); app.use(cors()); app.use(express.json({ limit: '6mb' }));
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);
const bad = (msg, code = 400) => Object.assign(new Error(msg), { status: code });
const auth = (req, res, next) => {
  try { jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), process.env.JWT_SECRET); next(); }
  catch { res.status(401).json({ error: 'Unauthorized' }); }
};

// ---------- helpers ----------
async function nextBillNumber() { // atomic: single findOneAndUpdate
  const year = new Date().getFullYear();
  let s = await Settings.findOneAndUpdate({ key: 'main', sequenceYear: { $ne: year } }, { $set: { billNumberSequence: 1, sequenceYear: year } }, { new: true, upsert: false });
  if (!s) s = await Settings.findOneAndUpdate({ key: 'main' }, { $inc: { billNumberSequence: 1 } }, { new: true, upsert: true, setDefaultsOnInsert: true });
  if (!s.sequenceYear) { await Settings.updateOne({ key: 'main' }, { sequenceYear: year }); }
  return `${s.billNumberPrefix}-${year}-${String(s.billNumberSequence).padStart(4, '0')}`;
}
const status = (total, paid) => paid <= 0 ? 'Pending' : total - paid <= 0 ? 'Paid' : 'Partially Paid';
async function withTotals(bills) { // paid always derived from payments
  const ids = bills.map(b => b._id);
  const agg = await Payment.aggregate([{ $match: { billId: { $in: ids } } }, { $group: { _id: '$billId', paid: { $sum: '$amount' } } }]);
  const map = Object.fromEntries(agg.map(a => [String(a._id), a.paid]));
  return bills.map(b => {
    const o = b.toObject ? b.toObject() : b, paid = map[String(o._id)] || 0, balance = +(o.totalBillAmount - paid).toFixed(2);
    return { ...o, totalPaid: paid, balanceAmount: balance, paymentStatus: status(o.totalBillAmount, paid), isOverdue: !!o.dueDate && balance > 0 && new Date(o.dueDate) < new Date(new Date().toDateString()) };
  });
}
const num = (v, name) => { const n = Number(v); if (!isFinite(n) || n < 0) throw bad(`${name} must be a non-negative number`); return n; };
const AXIS = v => v === '' || v == null || (Number.isInteger(+v) && +v >= 0 && +v <= 180);
function checkRx(p = {}) {
  for (const e of ['rightEye', 'leftEye']) if (p[e] && !AXIS(p[e].axis)) throw bad('AXIS must be 0-180');
}

// ---------- auth ----------
app.post('/api/auth/setup', wrap(async (req, res) => { // first-run owner creation only
  if (await User.countDocuments()) throw bad('Owner already exists', 403);
  const { username, password } = req.body; if (!username || !password || password.length < 8) throw bad('Username and 8+ char password required');
  await User.create({ username, passwordHash: await bcrypt.hash(password, 12) }); res.status(201).json({ ok: true });
}));
app.post('/api/auth/login', wrap(async (req, res) => {
  const u = await User.findOne({ username: req.body.username });
  if (!u || !(await bcrypt.compare(req.body.password || '', u.passwordHash))) throw bad('Invalid credentials', 401);
  res.json({ token: jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: '12h' }) });
}));
app.use('/api', auth);

// ---------- customers ----------
app.get('/api/customers', wrap(async (req, res) => {
  const q = req.query.q ? { $or: [{ customerName: new RegExp(req.query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }, { phoneNumber: new RegExp(req.query.q.replace(/\D/g, '') || '^$') }] } : {};
  res.json(await Customer.find(q).sort('-createdAt').limit(200));
}));
app.post('/api/customers', wrap(async (req, res) => res.status(201).json(await Customer.create({ customerName: req.body.customerName, phoneNumber: req.body.phoneNumber }))));
app.get('/api/customers/:id', wrap(async (req, res) => {
  const c = await Customer.findById(req.params.id); if (!c) throw bad('Not found', 404);
  res.json({ customer: c, bills: await withTotals(await Bill.find({ customerId: c._id }).sort('-orderDate')) });
}));
app.put('/api/customers/:id', wrap(async (req, res) => {
  const c = await Customer.findByIdAndUpdate(req.params.id, { customerName: req.body.customerName, phoneNumber: req.body.phoneNumber }, { new: true, runValidators: true });
  if (!c) throw bad('Not found', 404); res.json(c);
}));

// ---------- bills ----------
app.post('/api/bills', wrap(async (req, res) => {
  const b = req.body, total = num(b.totalBillAmount, 'Total amount'), adv = num(b.advanceAmount || 0, 'Advance');
  if (adv > total) throw bad('Advance cannot exceed total'); checkRx(b.prescription);
  let cid = b.customerId;
  if (!cid) { // reuse existing customer by phone, never duplicate
    if (!b.customer?.customerName || !b.customer?.phoneNumber) throw bad('Customer required');
    const c = await Customer.findOneAndUpdate({ phoneNumber: b.customer.phoneNumber }, { $setOnInsert: { customerName: b.customer.customerName } }, { new: true, upsert: true, runValidators: true });
    cid = c._id;
  }
  const bill = await Bill.create({ customerId: cid, bookBillNumber: b.bookBillNumber, systemBillNumber: await nextBillNumber(), orderDate: b.orderDate, prescription: b.prescription, frameDetails: b.frameDetails, lensDetails: b.lensDetails, totalBillAmount: total, dueDate: b.dueDate });
  if (adv > 0) await Payment.create({ billId: bill._id, amount: adv, paymentDate: b.orderDate, paymentMethod: b.paymentMethod, notes: 'Advance', isAdvance: true });
  res.status(201).json((await withTotals([bill]))[0]);
}));
app.get('/api/bills', wrap(async (req, res) => {
  const { name, phone, date, systemBillNumber, bookBillNumber, status: st, overdue, sort = 'newest' } = req.query, esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), q = {};
  if (name || phone) {
    const cq = {}; if (name) cq.customerName = new RegExp(esc(name), 'i'); if (phone) cq.phoneNumber = new RegExp(esc(phone));
    q.customerId = { $in: (await Customer.find(cq).select('_id')).map(c => c._id) };
  }
  if (date) { const d = new Date(date); q.orderDate = { $gte: d, $lt: new Date(+d + 864e5) }; }
  if (systemBillNumber) q.systemBillNumber = new RegExp(esc(systemBillNumber), 'i');
  if (bookBillNumber) q.bookBillNumber = new RegExp(esc(bookBillNumber), 'i');
  let bills = await withTotals(await Bill.find(q).populate('customerId', 'customerName phoneNumber').sort({ orderDate: sort === 'oldest' ? 1 : -1 }).limit(500));
  if (st) bills = bills.filter(b => b.paymentStatus === st);
  if (overdue === 'true') bills = bills.filter(b => b.isOverdue);
  res.json(bills);
}));
app.get('/api/bills/:id', wrap(async (req, res) => {
  const b = await Bill.findById(req.params.id).populate('customerId'); if (!b) throw bad('Not found', 404);
  res.json({ bill: (await withTotals([b]))[0], payments: await Payment.find({ billId: b._id }).sort('paymentDate') });
}));
app.put('/api/bills/:id', wrap(async (req, res) => {
  const bill = await Bill.findById(req.params.id); if (!bill) throw bad('Not found', 404);
  const b = req.body; checkRx(b.prescription);
  const paid = (await Payment.aggregate([{ $match: { billId: bill._id } }, { $group: { _id: null, t: { $sum: '$amount' } } }]))[0]?.t || 0;
  const total = b.totalBillAmount != null ? num(b.totalBillAmount, 'Total amount') : bill.totalBillAmount;
  if (total < paid) throw bad(`Total cannot be less than amount already paid (${paid})`);
  for (const k of ['bookBillNumber', 'orderDate', 'prescription', 'frameDetails', 'lensDetails', 'dueDate']) if (b[k] !== undefined) bill[k] = b[k];
  bill.totalBillAmount = total; // systemBillNumber never touched
  await bill.save();
  if (b.customer) await Customer.findByIdAndUpdate(bill.customerId, { customerName: b.customer.customerName, phoneNumber: b.customer.phoneNumber }, { runValidators: true });
  if (b.advanceAmount != null) { // reconcile the advance payment record
    const adv = num(b.advanceAmount, 'Advance'), ex = await Payment.findOne({ billId: bill._id, isAdvance: true });
    const others = paid - (ex?.amount || 0); if (others + adv > total) throw bad('Advance exceeds bill total');
    if (ex && adv > 0) { ex.amount = adv; await ex.save(); } else if (ex) await ex.deleteOne();
    else if (adv > 0) await Payment.create({ billId: bill._id, amount: adv, notes: 'Advance', isAdvance: true });
  }
  res.json((await withTotals([bill]))[0]);
}));
app.delete('/api/bills/:id', wrap(async (req, res) => {
  if (req.query.confirm !== 'true') throw bad('Deletion requires confirm=true');
  const b = await Bill.findByIdAndDelete(req.params.id); if (!b) throw bad('Not found', 404);
  await Payment.deleteMany({ billId: b._id }); res.json({ ok: true });
}));

// ---------- payments ----------
app.get('/api/payments', wrap(async (req, res) => { // payment management list
  const bills = await withTotals(await Bill.find().populate('customerId', 'customerName phoneNumber').sort('-orderDate').limit(1000));
  const { status: st, overdue } = req.query;
  res.json(bills.filter(b => (!st || b.paymentStatus === st) && (overdue !== 'true' || b.isOverdue)));
}));
app.post('/api/bills/:id/payments', wrap(async (req, res) => {
  const bill = await Bill.findById(req.params.id); if (!bill) throw bad('Not found', 404);
  const amt = num(req.body.amount, 'Amount'); if (amt <= 0) throw bad('Amount must be > 0');
  const { balanceAmount } = (await withTotals([bill]))[0];
  if (amt > balanceAmount) throw bad(`Amount exceeds balance (${balanceAmount})`);
  res.status(201).json(await Payment.create({ billId: bill._id, amount: amt, paymentDate: req.body.paymentDate, paymentMethod: req.body.paymentMethod, notes: req.body.notes }));
}));
app.delete('/api/payments/:id', wrap(async (req, res) => {
  if (req.query.confirm !== 'true') throw bad('Deletion requires confirm=true');
  await Payment.findByIdAndDelete(req.params.id); res.json({ ok: true });
}));

// ---------- dashboard ----------
app.get('/api/dashboard', wrap(async (req, res) => {
  const bills = await withTotals(await Bill.find()), t0 = new Date(new Date().toDateString()), t1 = new Date(+t0 + 864e5), soon = new Date(+t0 + 7 * 864e5);
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0), open = bills.filter(b => b.balanceAmount > 0);
  const todays = await Payment.aggregate([{ $match: { paymentDate: { $gte: t0, $lt: t1 } } }, { $group: { _id: null, t: { $sum: '$amount' } } }]);
  res.json({
    totalCustomers: await Customer.countDocuments(), totalBills: bills.length,
    totalBilled: sum(bills, b => b.totalBillAmount), totalCollected: sum(bills, b => b.totalPaid), totalOutstanding: sum(bills, b => b.balanceAmount),
    todaysOrders: bills.filter(b => b.orderDate >= t0 && b.orderDate < t1).length, todaysCollections: todays[0]?.t || 0,
    upcomingDue: open.filter(b => b.dueDate && b.dueDate >= t0 && b.dueDate <= soon).length, overdue: open.filter(b => b.isOverdue).length,
    recentBills: await withTotals(await Bill.find().populate('customerId', 'customerName phoneNumber').sort('-createdAt').limit(5)),
  });
}));

app.get('/api/whatsapp/status', (req, res) => res.json(wa.status()));
app.post('/api/whatsapp/connect', wrap(async (req, res) => {
  try { await wa.start(); } catch (e) { throw bad('Could not start WhatsApp. Run "npm install" in the server folder. ' + e.message, 500); }
  res.json(wa.status());
}));
// ---------- WhatsApp: send bill PDF directly (WhatsApp Business Cloud API) ----------
app.post('/api/bills/:id/send-whatsapp', wrap(async (req, res) => {
  const { WHATSAPP_TOKEN: tok, WHATSAPP_PHONE_ID: pid, WHATSAPP_TEMPLATE_NAME: tpl } = process.env;
  const bill = await Bill.findById(req.params.id).populate('customerId'); if (!bill) throw bad('Not found', 404);
  if (!req.body.pdfBase64) throw bad('PDF missing');
  const { balanceAmount } = (await withTotals([bill]))[0];
  let to = bill.customerId.phoneNumber.replace(/\D/g, ''); if (to.length === 10) to = (process.env.WHATSAPP_DEFAULT_COUNTRY || '91') + to;
  if (wa.ready()) { await wa.send(to, req.body.pdfBase64, `${bill.systemBillNumber}.pdf`, `Hello ${bill.customerId.customerName}, your bill ${bill.systemBillNumber}. Balance: Rs. ${balanceAmount}`); return res.json({ ok: true, to }); }
  if (wa.status().status !== 'off') throw bad('WhatsApp is still connecting. Open Settings, scan the QR code, then try again.', 409);
  if (!tok || !pid) throw bad('WhatsApp is not configured on the server', 503);
  const base = `https://graph.facebook.com/v20.0/${pid}`, auth = { Authorization: `Bearer ${tok}` }, filename = `${bill.systemBillNumber}.pdf`;
  const fd = new FormData(); fd.append('messaging_product', 'whatsapp'); fd.append('type', 'application/pdf');
  fd.append('file', new Blob([Buffer.from(req.body.pdfBase64, 'base64')], { type: 'application/pdf' }), filename);
  const up = await (await fetch(base + '/media', { method: 'POST', headers: auth, body: fd })).json();
  if (!up.id) throw bad('WhatsApp upload failed: ' + (up.error?.message || 'unknown error'), 502);
  const doc = { id: up.id, filename }, caption = `Bill ${bill.systemBillNumber}. Balance: Rs. ${balanceAmount}`;
  const msg = tpl ? { type: 'template', template: { name: tpl, language: { code: process.env.WHATSAPP_TEMPLATE_LANG || 'en' }, components: [
      { type: 'header', parameters: [{ type: 'document', document: doc }] },
      { type: 'body', parameters: [bill.customerId.customerName, bill.systemBillNumber, String(balanceAmount)].map(text => ({ type: 'text', text })) }] } }
    : { type: 'document', document: { ...doc, caption } };
  const r = await fetch(base + '/messages', { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ messaging_product: 'whatsapp', to, ...msg }) });
  const d = await r.json(); if (!r.ok) throw bad('WhatsApp error: ' + (d.error?.message || 'send failed'), 502);
  res.json({ ok: true, to });
}));

// ---------- reports ----------
app.get('/api/reports', wrap(async (req, res) => {
  const { type = 'sales', period = 'daily' } = req.query;
  const from = req.query.from ? new Date(req.query.from) : new Date(0), to = req.query.to ? new Date(+new Date(req.query.to) + 864e5) : new Date(8.64e15);
  const key = v => { const d = new Date(v), iso = d.toISOString().slice(0, 10);
    if (period === 'yearly') return iso.slice(0, 4); if (period === 'monthly') return iso.slice(0, 7);
    if (period === 'weekly') { d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return 'Week of ' + d.toISOString().slice(0, 10); } return iso; };
  const inRange = { $gte: from, $lt: to }, group = (items, k, init, add) => { const m = {}; for (const i of items) { const g = (m[k(i)] ||= init()); add(g, i); } return m; };
  const getBills = async () => withTotals(await Bill.find({ orderDate: inRange }).populate('customerId', 'customerName phoneNumber').sort('orderDate'));
  if (type === 'sales') {
    const g = group(await getBills(), b => key(b.orderDate), () => [0, 0, 0, 0], (a, b) => { a[0]++; a[1] += b.totalBillAmount; a[2] += b.totalPaid; a[3] += b.balanceAmount; });
    return res.json({ columns: ['Period', 'Bills', 'Billed', 'Collected', 'Balance'], rows: Object.entries(g).sort().map(([k, v]) => [k, ...v]) });
  }
  if (type === 'collections') {
    const g = group(await Payment.find({ paymentDate: inRange }), p => key(p.paymentDate), () => [0, 0], (a, p) => { a[0]++; a[1] += p.amount; });
    return res.json({ columns: ['Period', 'Payments', 'Collected'], rows: Object.entries(g).sort().map(([k, v]) => [k, ...v]) });
  }
  if (type === 'outstanding' || type === 'overdue') {
    const bills = (await getBills()).filter(b => b.balanceAmount > 0 && (type === 'outstanding' || b.isOverdue));
    return res.json({ columns: ['Customer', 'Phone', 'Bill No.', 'Date', 'Total', 'Paid', 'Balance', 'Due Date'], rows: bills.map(b => [b.customerId?.customerName, b.customerId?.phoneNumber, b.systemBillNumber, b.orderDate.toISOString().slice(0, 10), b.totalBillAmount, b.totalPaid, b.balanceAmount, b.dueDate ? b.dueDate.toISOString().slice(0, 10) : '']) });
  }
  if (type === 'customers') {
    const g = group(await getBills(), b => String(b.customerId?._id), () => ['', '', 0, 0, 0, 0], (a, b) => { a[0] = b.customerId?.customerName; a[1] = b.customerId?.phoneNumber; a[2]++; a[3] += b.totalBillAmount; a[4] += b.totalPaid; a[5] += b.balanceAmount; });
    return res.json({ columns: ['Customer', 'Phone', 'Bills', 'Total', 'Paid', 'Balance'], rows: Object.values(g).sort((a, b) => b[3] - a[3]) });
  }
  throw bad('Unknown report type');
}));

// ---------- settings ----------
app.get('/api/settings', wrap(async (req, res) => res.json(await Settings.findOneAndUpdate({ key: 'main' }, { $setOnInsert: { key: 'main' } }, { new: true, upsert: true, setDefaultsOnInsert: true }))));
app.put('/api/settings', wrap(async (req, res) => {
  const { shopName, shopAddress, shopPhone, shopLogo, billNumberPrefix, currency } = req.body; // sequence is not user-editable
  res.json(await Settings.findOneAndUpdate({ key: 'main' }, { shopName, shopAddress, shopPhone, shopLogo, billNumberPrefix, currency }, { new: true, upsert: true, omitUndefined: true }));
}));

const dist = require('path').join(__dirname, '../client/dist'); // production: serve the built frontend
console.log(fs.existsSync(dist) ? 'Serving frontend from ' + dist : 'WARNING: frontend build not found at ' + dist + ' (run: cd client && npm run build)');
if (fs.existsSync(dist)) { app.use(express.static(dist)); app.get('*', (req, res) => res.sendFile(require('path').join(dist, 'index.html'))); }
app.use((e, req, res, next) => {
  if (e.code === 11000) return res.status(409).json({ error: 'Duplicate value: ' + Object.keys(e.keyPattern || {}).join(', ') });
  if (e.name === 'ValidationError' || e.name === 'CastError') return res.status(400).json({ error: e.message });
  res.status(e.status || 500).json({ error: e.status ? e.message : 'Server error' });
});
mongoose.connect(process.env.MONGO_URI).then(() => app.listen(process.env.PORT || 5000, () => { console.log('API running'); if (fs.existsSync('.wwebjs_auth')) wa.start().catch(() => {}); })).catch(e => { console.error(e); process.exit(1); });

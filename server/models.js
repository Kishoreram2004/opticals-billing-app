const m = require('mongoose');
const S = m.Schema;
const row = () => ({ sph: { type: String, default: '' }, cyl: { type: String, default: '' }, axis: { type: String, default: '' } });
const six = () => ({ rSph: String, rCyl: String, rAxis: String, lSph: String, lCyl: String, lAxis: String });

const Customer = m.model('Customer', new S({
  customerName: { type: String, required: true, trim: true },
  phoneNumber: { type: String, required: true, unique: true, match: /^[0-9+\-\s]{7,15}$/ },
  registrationDate: { type: Date, default: Date.now },
}, { timestamps: true }));

const Bill = m.model('Bill', new S({
  customerId: { type: S.Types.ObjectId, ref: 'Customer', required: true, index: true },
  bookBillNumber: { type: String, trim: true, index: true },
  systemBillNumber: { type: String, required: true, unique: true },
  orderDate: { type: Date, default: Date.now, index: true },
  prescription: {
    rightEye: row(), leftEye: row(),
    additionalRows: { row1: six(), row2: six() },
  },
  frameDetails: { brand: String, description: String },
  lensDetails: { brand: String, description: String },
  totalBillAmount: { type: Number, required: true, min: 0 },
  dueDate: Date,
}, { timestamps: true }));

const Payment = m.model('Payment', new S({
  billId: { type: S.Types.ObjectId, ref: 'Bill', required: true, index: true },
  amount: { type: Number, required: true, min: 0.01 },
  paymentDate: { type: Date, default: Date.now },
  paymentMethod: String, notes: String,
  isAdvance: { type: Boolean, default: false },
}, { timestamps: { createdAt: true, updatedAt: false } }));

const Settings = m.model('Settings', new S({
  key: { type: String, default: 'main', unique: true },
  shopName: { type: String, default: 'My Optical Shop' }, shopAddress: String, shopPhone: String, shopLogo: String,
  billNumberPrefix: { type: String, default: 'OPT' },
  billNumberSequence: { type: Number, default: 0 },
  sequenceYear: Number,
  currency: { type: String, default: '₹' },
}));

const User = m.model('User', new S({ username: { type: String, unique: true, required: true }, passwordHash: { type: String, required: true } }, { timestamps: true }));

module.exports = { Customer, Bill, Payment, Settings, User };

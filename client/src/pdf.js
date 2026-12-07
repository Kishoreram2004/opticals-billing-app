import jsPDF from 'jspdf'; import autoTable from 'jspdf-autotable'; import { fmtDate } from './api';
const rs = n => 'Rs. ' + Number(n || 0).toFixed(2); // built-in PDF fonts lack the ₹ glyph
function buildPdf(b, s = {}) {
  const d = new jsPDF({ format: 'a4' }); let y = 15;
  d.setFontSize(18).text(s.shopName || 'Optical Shop', 105, y, { align: 'center' });
  d.setFontSize(10).text([s.shopAddress, s.shopPhone && 'Phone: ' + s.shopPhone].filter(Boolean).join('  |  '), 105, (y += 7), { align: 'center' });
  d.line(14, (y += 4), 196, y);
  d.text(`Bill No: ${b.systemBillNumber}`, 14, (y += 8)); d.text(`Book Bill No: ${b.bookBillNumber || '-'}`, 105, y); d.text(`Date: ${fmtDate(b.orderDate)}`, 196, y, { align: 'right' });
  d.text(`Customer: ${b.customerId.customerName}`, 14, (y += 7)); d.text(`Phone: ${b.customerId.phoneNumber}`, 196, y, { align: 'right' });
  const p = b.prescription || {}, ar = p.additionalRows || {}, r = p.rightEye || {}, l = p.leftEye || {};
  const row = x => [x.rSph, x.rCyl, x.rAxis, x.lSph, x.lCyl, x.lAxis].map(v => v || '');
  autoTable(d, { startY: y + 5, theme: 'grid', styles: { halign: 'center', minCellHeight: 8, textColor: 0, lineColor: 80 }, headStyles: { fillColor: [230, 230, 230], textColor: 0 },
    head: [[{ content: 'Right Eye (OD)', colSpan: 3 }, { content: 'Left Eye (OS)', colSpan: 3 }], ['SPH', 'CYL', 'AXIS', 'SPH', 'CYL', 'AXIS']],
    body: [[r.sph, r.cyl, r.axis, l.sph, l.cyl, l.axis].map(v => v || ''), row(ar.row1 || {}), row(ar.row2 || {})] });
  const f = x => [x?.brand, x?.description].filter(Boolean).join(' - ') || '-';
  autoTable(d, { startY: d.lastAutoTable.finalY + 6, theme: 'grid', styles: { textColor: 0, lineColor: 80 }, body: [['Frame', f(b.frameDetails)], ['Lens', f(b.lensDetails)]], columnStyles: { 0: { fontStyle: 'bold', cellWidth: 30 } } });
  autoTable(d, { startY: d.lastAutoTable.finalY + 6, theme: 'grid', styles: { textColor: 0, lineColor: 80 }, columnStyles: { 0: { fontStyle: 'bold', cellWidth: 50 } },
    body: [['Total Amount', rs(b.totalBillAmount)], ['Total Paid (incl. advance)', rs(b.totalPaid)], ['Balance', rs(b.balanceAmount)], ['Due Date', fmtDate(b.dueDate)], ['Status', b.paymentStatus]] });
  return d;
}
export const makePdf = (b, s) => buildPdf(b, s).save(`${b.systemBillNumber}.pdf`);
export const pdfFile = (b, s) => new File([buildPdf(b, s).output('blob')], `${b.systemBillNumber}.pdf`, { type: 'application/pdf' });

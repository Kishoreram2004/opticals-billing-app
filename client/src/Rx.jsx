// Prescription table: grouped headings, no parameter column, 1 main row + 2 empty rows (6 inputs each)
const cell = 'border border-slate-400 p-0';
const Inp = ({ v, set, ro }) => ro ? <div className="min-h-[2rem] px-2 py-1 text-center text-sm">{v}</div>
  : <input className="w-full bg-transparent px-2 py-1.5 text-center text-sm outline-none focus:bg-brand-soft" inputMode="decimal" value={v || ''} onChange={e => set(e.target.value)} />;
export default function Rx({ value, onChange, readOnly }) {
  const set = (fn) => { if (!readOnly) { const c = JSON.parse(JSON.stringify(value)); fn(c); onChange(c); } };
  const main = [['rightEye', 'sph'], ['rightEye', 'cyl'], ['rightEye', 'axis'], ['leftEye', 'sph'], ['leftEye', 'cyl'], ['leftEye', 'axis']];
  const keys = ['rSph', 'rCyl', 'rAxis', 'lSph', 'lCyl', 'lAxis'];
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[420px] border-collapse border border-slate-400 text-center">
      <thead>
        <tr className="bg-slate-100"><th colSpan={3} className="border border-slate-400 py-1.5 text-sm">Right Eye (OD)</th><th colSpan={3} className="border border-slate-400 py-1.5 text-sm">Left Eye (OS)</th></tr>
        <tr className="bg-slate-50">{['SPH', 'CYL', 'AXIS', 'SPH', 'CYL', 'AXIS'].map((h, i) => <th key={i} className="border border-slate-400 py-1 text-xs font-semibold">{h}</th>)}</tr>
      </thead>
      <tbody>
        <tr>{main.map(([e, f], i) => <td key={i} className={cell}><Inp ro={readOnly} v={value[e]?.[f]} set={x => set(c => { c[e][f] = x; })} /></td>)}</tr>
        {['row1', 'row2'].map(r => <tr key={r}>{keys.map(k => <td key={k} className={cell}><Inp ro={readOnly} v={value.additionalRows?.[r]?.[k]} set={x => set(c => { c.additionalRows[r][k] = x; })} /></td>)}</tr>)}
      </tbody>
    </table></div>
  );
}

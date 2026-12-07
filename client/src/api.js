const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export const api = async (path, opts = {}) => {
  const r = await fetch(API_BASE_URL + '/api' + path, { ...opts, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (localStorage.getItem('token') || '') }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/auth/login') { localStorage.removeItem('token'); location.reload(); }
  if (!r.ok) throw new Error(d.error || 'Request failed');
  return d;
};
export const money = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const fmtDate = d => d ? new Date(d).toLocaleDateString('en-GB') : '-';
export const isoDate = d => d ? new Date(d).toISOString().slice(0, 10) : '';
export const emptyRx = () => ({ rightEye: { sph: '', cyl: '', axis: '' }, leftEye: { sph: '', cyl: '', axis: '' },
  additionalRows: { row1: { rSph: '', rCyl: '', rAxis: '', lSph: '', lCyl: '', lAxis: '' }, row2: { rSph: '', rCyl: '', rAxis: '', lSph: '', lCyl: '', lAxis: '' } } });

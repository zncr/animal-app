// Small helpers for writing panels.
import { ERAS } from './data.js';
import { fmt } from './drill.js';
export { fmt };
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const big = (n, u = '$') => { const a = Math.abs(n), s = n < 0 ? '-' : ''; return s + u + (a >= 1e9 ? (a / 1e9).toFixed(2) + 'bn' : a >= 999500 ? (a / 1e6).toFixed(a < 1e7 ? 2 : 1) + 'm' : a >= 1e4 ? Math.round(a / 1e3) + 'k' : a >= 100 || a === 0 ? fmt(a) : a.toFixed(2)); };
export const day = (g, d = g.day) => new Date(Date.UTC(ERAS[g.era].year, 0, 1 + d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const pct = p => Math.round(p * 100) + '%', press = v => `aria-pressed="${!!v}"`;
// Rows of name and value. The class sum draws a line above the last one.
export const dl = (rows, cls = '') => `<dl class="${cls}">${rows.filter(Boolean).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
// A small line of prices or other numbers over time.
export const spark = a => { if (a.length < 2) return '<svg></svg>'; const lo = Math.min(...a), hi = Math.max(...a), y = v => 25 - (v - lo) / (hi - lo || 1) * 22; return `<svg viewBox="0 0 92 28" role="img" aria-label="From ${big(lo)} to ${big(hi)}"><title>Low ${big(lo)}, high ${big(hi)}</title><path d="M${a.map((v, k) => `${(k / (a.length - 1) * 88 + 2).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}"/></svg>`; };

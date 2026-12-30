// Flat drawings: the seismic slice, the "what we think is below" cut, and the pipe profile.
import { shotWith } from './gear.js';
import { N, LINE, CELL, LAYERS, ROCKS, MAXDEPTH, FLUIDS } from './data.js';
import { at, X, Y, column, RES, payAt } from './geology.js';
import { lineSpan, sight, seenTop, bright } from './survey.js';
import { hash, clamp } from './rng.js';

// The sky over each kind of country: haze at the horizon, light from above, and the blue overhead.
export const SKY = { plains: ['#cfe3ec', '#dcecfa', '#5f9fd0'], desert: ['#f0dcb8', '#fbeed6', '#6fa6c8'], arctic: ['#dbe7ee', '#e6f1fb', '#7faccb'], coast: ['#c5e2ea', '#dbeef8', '#4a96c6'] };
const GAP = { cover: 0, aquifer: .35, coal: .8, seal1: -.4, sandA: .6, seal2: -.5, limeB: .95, salt: -.8, sandC: .75, source: -.6, base: 1 };   // strength of the echo from the top of each layer
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
// Echoes along a line, in the usual red, white and blue. Depths run from the surface to MAXDEPTH - 300 at every point.
export function seismic(g, s) {
  const w = g.world, S = shotWith(g, { ...s, key: 's2d' }), [from] = lineSpan(s), long = lineSpan(s)[1] - from + 1, W = long * 4, H = 400, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'), im = x.createImageData(W, H), full = MAXDEPTH - 300;
  for (let px = 0; px < W; px++) {
    const n = from + (px >> 2), i = s.dir === 'x' ? at(n, Y(s.i)) : at(X(s.i), n), z = w.height[i], a = new Float32Array(H), span = full + z;
    LAYERS.forEach((L, k) => { if (!GAP[L.key]) return; const d = (seenTop(w, k, i, S.sigma * .35) + z + (hash(px, k, 61) - .5) * 14) / span * H, b = RES.includes(k) ? .55 + bright(w, k, i) * 1.5 : 1; for (let y = Math.max(0, d - 14 | 0); y < Math.min(H, d + 14); y++) { const u = (y - d) / 3.4; a[y] += GAP[L.key] * b * (1 - 2 * u * u) * Math.exp(-u * u); } });
    for (let y = 0; y < H; y++) { const v = clamp(a[y] + (hash(px, y >> 1, 62) - .5) * S.noise * 1.5 + (hash(px >> 3, y >> 2, 63) - .5) * S.noise * (.6 + y / H), -1, 1), c = v > 0 ? mix([244, 243, 238], [178, 34, 34], v) : mix([244, 243, 238], [24, 62, 140], -v), o = (y * W + px) * 4; im.data.set([c[0], c[1], c[2], 255], o); }
  }
  x.putImageData(im, 0, 0); return cv;
}

// Drawings go into <img> elements. A second canvas on top of the 3D one makes some browsers stop showing the 3D view.
const fit = (img, hgt) => { const r = Math.min(2, devicePixelRatio || 1), w = img.clientWidth || 340, cv = document.createElement('canvas'); cv.width = w * r; cv.height = hgt * r; img.style.height = hgt + 'px'; const x = cv.getContext('2d'); x.scale(r, r); return [x, w, hgt, () => { img.src = cv.toDataURL(); }]; };
// Reads a colour from the stylesheet as something a canvas understands, whatever the theme.
const tint = (cv, name) => { const old = cv.style.color; cv.style.color = `var(${name})`; const c = getComputedStyle(cv).color; cv.style.color = old; return c; };
const font = (s, b = 500) => `${b} ${s}px Saira, system-ui, sans-serif`;
// A west to east cut through the chosen spot. Rock is as solid as the evidence for it; the rest stays grey.
export function drawBelow(cv, g, i0, target, aim) {
  const [x, W, H, show] = fit(cv, 230), w = g.world, ink = tint(cv, '--ink'), blank = tint(cv, '--blank'), panel = tint(cv, '--panel'), half = 20, y = d => 16 + d / 3500 * (H - 20), px = W / (half * 2 + 1), own = g.wells.filter(o => (o.owner === 1 || o.state !== 'drilling') && Math.abs(Y(o.i) - Y(i0)) < 2 && Math.abs(X(o.i) - X(i0)) <= half);
  const left = k => Math.round((k + half) * px), wide = k => left(k + 1) - left(k);   // whole pixels, so that see-through columns leave no seams
  x.fillStyle = blank; x.fillRect(0, 0, W, H); let any = 0;
  for (let k = -half; k <= half; k++) {
    const cx = X(i0) + k; if (cx < 0 || cx >= N) { x.fillStyle = panel; x.fillRect(left(k), 0, wide(k), H); continue; }
    const i = at(cx, Y(i0)), near = own.find(o => Math.abs(X(o.i) - cx) < 2), s = sight(g, i), z = w.height[i], sure = n => near && near.reached >= n, err = n => sure(n) ? 3 : s.sigma; any = Math.max(any, s.trust, near ? 1 : 0); if (!s.trust && !near) continue;   // a well proves only the rock it has been through
    LAYERS.forEach((L, n) => { const a = n ? seenTop(w, n, i, err(n)) + z : 0, b = n + 1 < LAYERS.length ? seenTop(w, n + 1, i, err(n + 1)) + z : 3600; x.globalAlpha = sure(n) ? 1 : s.trust ? clamp(.12 + s.trust * .95, 0, 1) : 0; x.fillStyle = ROCKS[L.rock].colour; const p = Math.round(y(a)), q = Math.round(y(b)); if (q > p) x.fillRect(left(k), p, wide(k), q - p); });
    if (near) for (const n of RES) if (near.reached > n && payAt(w, n, i) > 0) { const t = w.traps[w.trapAt[n][i]]; x.globalAlpha = 1; x.fillStyle = t.type === 'gas' ? '#ffc23d' : '#1d7a3b'; x.fillRect(left(k), y(w.tops[n][i] + z), wide(k), Math.max(3, y(payAt(w, n, i) / .4) - y(0))); }
  }
  x.globalAlpha = 1; for (const o of own) { const u = (X(o.i) - X(i0) + half + .5) * px, d = o.owner === 1 ? o.depth : column(w, o.i)[Math.max(0, o.reached - 1)].top; x.strokeStyle = '#111'; x.lineWidth = 4; x.beginPath(); x.moveTo(u, y(0)); x.lineTo(u, y(d)); if (o.run) x.lineTo(u + (o.dir === 2 ? -1 : 1) * o.run / CELL * px, y(d)); x.stroke(); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke(); }
  const c = (half + .5) * px; if (aim) { x.strokeStyle = '#d8391f'; x.lineWidth = 2; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(c, 2); x.lineTo(c, target ? y(target) : H); x.stroke(); x.setLineDash([]); } if (target) { x.fillStyle = '#d8391f'; x.beginPath(); x.arc(c, y(target), 5, 0, 7); x.fill(); }
  x.font = font(13); x.textBaseline = 'middle'; const say = (t, u, v, al = 'left') => { x.textAlign = al; x.lineWidth = 3; x.strokeStyle = any ? 'rgba(255,255,255,.85)' : 'transparent'; x.strokeText(t, u, v); x.fillStyle = any ? '#111' : ink; x.fillText(t, u, v); };
  for (const d of [1000, 2000, 3000]) say(`${d / 1000} km`, 6, y(d)); if (!any) say('Nobody has looked here yet', W / 2, H / 2, 'center'); if (aim && any) { say('A well here', c + 8, 9); if (target) say(`Aims here: ${Math.round(target / 10) * 10} m`, c + 10, y(target) + 14); } show();
}

// The ground along a pipe and the height the pressure could lift the liquid to. Where the line meets the ground, flow stops.
export function drawProfile(cv, g, p) {
  const [x, W, H, put] = fit(cv, 170), ink = tint(cv, '--ink'), w = g.world, z = p.path.map(i => w.height[i]), gas = p.kind === 'gas', rho = FLUIDS[p.kind].density || 1, lift = q => q * 1e5 / (rho * 9.81), L = 8, R = 8, T = 18, B = 22;
  let d = [0]; for (let k = 1; k < p.path.length; k++) d.push(d[k - 1] + Math.hypot(X(p.path[k]) - X(p.path[k - 1]), Y(p.path[k]) - Y(p.path[k - 1])) * CELL); const end = d[d.length - 1] || 1, flow = Math.min(p.want ?? Infinity, p.cap);
  const start = z[0] + (gas ? 0 : lift(p.pIn)), fall = p.tight > 0 && isFinite(p.cap) && p.cap > 0 ? (start - z[p.tight] - (p.tight === z.length - 1 ? lift(p.pOut) : 0)) * (flow / p.cap) ** 2 / d[p.tight] : 0, line = d.map(v => start - fall * v), show = gas ? z : [...z, ...line.map(v => Math.min(v, Math.max(...z) * 1.2 + 90))], lo = Math.min(...z) - 8, hi = Math.max(...show) + 6;
  const px = v => L + v / end * (W - L - R), py = v => T + (hi - v) / (hi - lo) * (H - T - B), stop = p.cap === 0 ? p.stop : -1; x.clearRect(0, 0, W, H);
  x.fillStyle = tint(cv, '--earth'); x.beginPath(); x.moveTo(px(0), H - B); z.forEach((v, k) => x.lineTo(px(d[k]), py(v))); x.lineTo(px(end), H - B); x.fill();
  if (!gas) { x.save(); x.beginPath(); x.rect(L, T - 4, W - L - R, H - T - B + 4); x.clip(); x.strokeStyle = tint(cv, '--flow'); x.lineWidth = 2; x.beginPath(); const last = stop > 0 ? stop : d.length - 1; for (let k = 0; k <= last; k++) k ? x.lineTo(px(d[k]), py(line[k])) : x.moveTo(px(0), py(line[0])); x.stroke(); x.restore(); }
  x.font = font(13); x.fillStyle = ink; x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.fillText(gas ? 'Hills hardly slow gas: only distance does' : 'How high the pressure can push it', L, 12); x.fillText(`${Math.round(z[0])} m high`, L, H - 6); x.textAlign = 'right'; x.fillText(`${Math.round(z[z.length - 1])} m high, ${(end / 1000).toFixed(1)} km away`, W - R, H - 6);
  if (stop > 0) { const a = px(d[stop]), b = py(z[stop]); x.fillStyle = tint(cv, '--red'); x.beginPath(); x.arc(a, b, 6, 0, 7); x.fill(); x.textAlign = a > W * .6 ? 'right' : 'left'; x.font = font(13, 700); x.lineWidth = 4; x.strokeStyle = tint(cv, '--panel'); x.strokeText('Stops here', a + (a > W * .6 ? -11 : 11), b - 8); x.fillText('Stops here', a + (a > W * .6 ? -11 : 11), b - 8); }
  put();
}

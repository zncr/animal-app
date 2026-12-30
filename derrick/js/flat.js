// The plain drawing of the ground cut open, for devices without 3D. cut.js draws the real one. Used big on the drilling screen and small on the page of each piece of land.
// What nobody has seen yet stays dim: only the scan's blurred picture shows there. Round the hole the true rock shows.
import { ground, ROCK, WIDE, topOf, reading } from './ground.js';
import { sight } from './bit.js';
import { hash, clamp } from '../land/rng.js';

const tiles = {};
// A small repeating picture for each rock: dots for sand, dashes for shale, blocks for limestone, flecks for granite.
function tile(kind) {
  if (tiles[kind]) return tiles[kind]; const c = document.createElement('canvas'), S = 96; c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = ROCK[kind].colour; x.fillRect(0, 0, S, S);
  const dark = a => `rgba(30,16,8,${a})`, pale = a => `rgba(255,246,226,${a})`, R = (k, n) => hash(k, n, kind.length * 7); x.lineCap = 'round';
  if (kind === 'sand' || kind === 'soil') for (let k = 0; k < 150; k++) { x.fillStyle = k % 3 ? dark(.2) : pale(.3); x.beginPath(); x.arc(R(k, 1) * S, R(k, 2) * S, .7 + R(k, 3) * (kind === 'soil' ? 2.6 : 1.3), 0, 7); x.fill(); }
  if (kind === 'shale' || kind === 'clay') for (let k = 0; k < 34; k++) { x.strokeStyle = k % 3 ? dark(.24) : pale(.13); x.lineWidth = kind === 'clay' ? 1 : 1.7; const a = R(k, 1) * S, b = Math.floor(R(k, 2) * 16) * 6 + 3, l = 8 + R(k, 3) * 26; for (const o of [0, -S]) { x.beginPath(); x.moveTo(a + o, b); x.lineTo(a + l + o, b); x.stroke(); } }
  if (kind === 'lime' || kind === 'dolo') { x.strokeStyle = dark(.24); x.lineWidth = 1.6; for (let r = 0; r < 4; r++) { x.beginPath(); x.moveTo(0, r * 24); x.lineTo(S, r * 24); for (let k = 0; k < 2; k++) { const a = k * 48 + (r % 2) * 24; if (kind === 'lime') { x.moveTo(a, r * 24); x.lineTo(a, r * 24 + 24); } else { x.moveTo(a + 8, r * 24); x.lineTo(a, r * 24 + 24); } } x.stroke(); } }
  if (kind === 'salt') for (let k = 0; k < 26; k++) { const a = R(k, 1) * S, b = R(k, 2) * S; x.strokeStyle = k % 2 ? pale(.6) : dark(.14); x.lineWidth = 1.3; x.beginPath(); x.moveTo(a - 4, b); x.lineTo(a + 4, b); x.moveTo(a, b - 4); x.lineTo(a, b + 4); x.stroke(); }
  if (kind === 'granite') for (let k = 0; k < 120; k++) { x.fillStyle = [dark(.45), pale(.35), '#a9766d'][k % 3]; const a = R(k, 1) * S, b = R(k, 2) * S, r = 1.5 + R(k, 3) * 3.4; x.beginPath(); x.moveTo(a - r, b); x.lineTo(a, b - r * .8); x.lineTo(a + r, b + r * .2); x.lineTo(a + r * .1, b + r); x.fill(); }
  return tiles[kind] = c;
}
export const FLUID = { oil: ['#2a1a0c', '#0d0704'], gas: ['#ffe28a', '#eab63a'], water: ['#5da9c9', '#2c6f95'] };
const arch = (x, p, more = 0) => { x.beginPath(); for (let k = 0; k <= 48; k++) { const u = -1 + k / 24, h = (p.thick + more) * Math.sqrt(Math.max(0, 1 - u * u)), a = p.x + u * (p.half + more), b = p.y + p.sag * u * u - h; k ? x.lineTo(a, b) : x.moveTo(a, b); } for (let k = 48; k >= 0; k--) { const u = -1 + k / 24, h = (p.thick + more) * Math.sqrt(Math.max(0, 1 - u * u)); x.lineTo(p.x + u * (p.half + more), p.y + p.sag * u * u + h); } x.closePath(); };

// view: { x, y: the middle in metres, k: dots a metre, w, h: size in dots }. wells: holes already made. d: the hole being made.
export function cut(x, plot, view, o = {}) {
  side(x, plot, view, o); const G = ground(plot), F = G.fault; if (!F) return; const { k, w, h } = view, at = y => (F.x + (y - F.y) * F.lean - view.x) * k + w / 2, Y = v => (v - view.y) * k + h / 2, up = p => p.map(([a, b]) => [a, b - F.throw]), D = o.d;
  // Everything right of the fault, drawn again higher or lower
  x.save(); x.beginPath(); x.moveTo(at(60), Y(60)); x.lineTo(Math.max(w, at(0)) + 9, Y(60)); x.lineTo(Math.max(w, at(4e3)) + 9, Y(4e3)); x.lineTo(at(4e3), Y(4e3)); x.clip(); side(x, plot, { ...view, y: view.y - F.throw }, { ...o, d: D && { ...D, y: D.y - F.throw, path: up(D.path), glow: D.glow || sight(plot, D) }, wells: (o.wells || []).map(q => ({ ...q, path: up(q.path) })) }); x.restore();
}
function side(x, plot, view, { d = null, wells = [], t = 0, small = false, all = false } = {}) {
  const G = ground(plot), { k, w, h } = view, ox = w / 2 - view.x * k, oy = h / 2 - view.y * k, left = -ox / k, right = (w - ox) / k, topY = -oy / k, low = (h - oy) / k, level = all ? 3 : plot.scan || 0; x.save(); x.clearRect(0, 0, w, h); x.fillStyle = '#140d09'; x.fillRect(0, 0, w, h);
  if (topY < 0) { const s = x.createLinearGradient(0, 0, 0, Math.max(1, oy)); s.addColorStop(0, '#7fc4d6'); s.addColorStop(1, '#f7dfae'); x.fillStyle = s; x.fillRect(0, 0, w, Math.max(0, oy)); }
  x.translate(ox, oy); x.scale(k, k); const a = left, b = right, floor = Math.max(G.deep + 200, low + 20);
  const layers = rich => { G.layers.forEach((L, n) => { const next = G.layers[n + 1]?.top ?? G.deep + 200; if (next + 130 < topY || L.top - 130 > low) return; const p = new Path2D(), stepX = Math.max(8, (b - a) / 90); p.moveTo(a, n ? topOf(G, n, a) : 0); for (let q = a; q < b + stepX; q += stepX) p.lineTo(q, n ? topOf(G, n, q) : 0); p.lineTo(b + stepX, floor); p.lineTo(a, floor); p.closePath(); x.fillStyle = ROCK[L.kind].colour; if (rich) { const m = x.createPattern(tile(L.kind), 'repeat'); m.setTransform(new DOMMatrix().scale(small ? 1.3 : .8)); x.fillStyle = m; } x.fill(p); if (n) { x.strokeStyle = 'rgba(25,12,6,.5)'; x.lineWidth = 1.6 / k; x.stroke(p); } }); };
  layers(false);
  // The dark of not knowing. A better scan lets more through.
  x.fillStyle = `rgba(20,12,8,${all ? 0 : [.82, .78, .5, .32][level]})`; x.fillRect(a, 34, b - a, floor); const L = reading(plot, level);
  if (level && !all) glow(x, L, level, k);
  if (level === 3 && !all) for (const p of [...G.pockets.slice(1), ...G.lumps]) { x.save(); x.setLineDash([7 / k, 5 / k]); x.lineWidth = 1.6 / k; if (p.fluid) { arch(x, p, 6); x.strokeStyle = p.fluid === 'gas' ? '#ffd968' : '#7cc7e6'; x.fillStyle = p.fluid === 'gas' ? 'rgba(255,217,104,.2)' : 'rgba(110,190,225,.2)'; } else { x.beginPath(); x.ellipse(p.x, p.y, p.a, p.b, p.t, 0, 7); x.strokeStyle = '#d98a7d'; x.fillStyle = 'rgba(200,110,95,.22)'; } x.fill(); x.stroke(); x.restore(); }
  // The true rock, wherever a hole has been
  const lit = new Path2D(), see = d ? d.glow || sight(plot, d) : 40, ring = (X, Y, r) => { lit.moveTo(X + r, Y); lit.arc(X, Y, r, 0, 7); }; for (const q of wells) for (let n = 0; n < q.path.length; n += 4) ring(...q.path[n], 26); if (d) { const oil = p => d.hit && Math.abs(p[1] - G.main.y - 20) < G.main.sag + G.main.thick + 20 && Math.abs(p[0] - G.main.x) < G.main.half ? see * .8 : see * .5; for (let n = 0; n < d.path.length; n += 3) ring(...d.path[n], oil(d.path[n])); ring(d.x, d.y, see); }
  x.save(); if (!all) x.clip(lit); layers(true); for (const l of G.lumps) { x.save(); x.translate(l.x, l.y); x.rotate(l.t); x.beginPath(); x.ellipse(0, 0, l.a, l.b, 0, 0, 7); const m = x.createPattern(tile('granite'), 'repeat'); m.setTransform(new DOMMatrix().scale(.7)); x.fillStyle = m; x.fill(); x.lineWidth = 3 / k; x.strokeStyle = 'rgba(40,14,10,.7)'; x.stroke(); x.restore(); }
  for (const p of G.pockets) { arch(x, p); const f = x.createLinearGradient(0, p.y - p.thick, 0, p.y + p.sag + p.thick); f.addColorStop(0, FLUID[p.fluid][0]); f.addColorStop(1, FLUID[p.fluid][1]); x.fillStyle = f; x.fill(); if (p === G.main && plot.left && p.fluid === 'oil') empty(x, G, plot); x.save(); arch(x, p); x.clip(); x.fillStyle = p.fluid === 'oil' ? 'rgba(255,190,90,.34)' : 'rgba(255,255,255,.5)'; for (let n = 0; n < 46; n++) { const X = p.x + (hash(n, 1, 9) * 2 - 1) * p.half, Y = p.y - p.thick + ((hash(n, 2, 9) + (p.fluid === 'gas' ? -t * .22 : t * .02) + 9) % 1) * (p.thick * 2 + p.sag); x.beginPath(); x.arc(X, Y, 1.4 + hash(n, 3, 9) * 2, 0, 7); x.fill(); } x.restore(); if (p === G.main && plot.hard && p.fluid === 'oil') { x.save(); arch(x, p); x.clip(); x.fillStyle = FLUID.water[1]; x.fillRect(p.x - p.half, p.water, p.half * 2, 900); if (p.gas != null) { x.fillStyle = FLUID.gas[1]; x.fillRect(p.x - p.half, p.gas - 400, p.half * 2, 400); } x.restore(); } arch(x, p); x.lineWidth = 2.5 / k; x.strokeStyle = p.fluid === 'oil' ? '#f0a63c' : 'rgba(255,255,255,.7)'; x.stroke(); }
  x.restore(); if (d) { const e = x.createRadialGradient(d.x, d.y, see * .7, d.x, d.y, see * 1.02); e.addColorStop(0, 'rgba(255,214,150,0)'); e.addColorStop(1, 'rgba(255,214,150,.4)'); x.strokeStyle = e; x.lineWidth = 2 / k; x.beginPath(); x.arc(d.x, d.y, see, 0, 7); x.stroke(); }
  for (const q of wells) hole(x, q.path, k, q.state === 'dry' ? '#9d948b' : '#f3efe6', small ? 2.4 : 5); if (d) hole(x, d.path.concat([[d.x, d.y]]), k, '#f3efe6', small ? 2.6 : 6);
  x.fillStyle = '#5f7d33'; x.fillRect(a, -5, b - a, 9);
  // Your land ends here. Beyond it, and below the last layer, is not for you.
  x.fillStyle = 'rgba(16,9,6,.55)'; if (a < 0) x.fillRect(a, 4, -a, floor); if (b > WIDE) x.fillRect(WIDE, 4, b - WIDE, floor); if (low > G.deep) { x.fillStyle = 'rgba(16,9,6,.6)'; x.fillRect(0, G.deep, WIDE, floor - G.deep); } if (!all) { x.setLineDash([12 / k, 10 / k]); x.lineWidth = 2 / k; x.strokeStyle = 'rgba(255,240,220,.4)'; x.beginPath(); x.moveTo(0, 4); x.lineTo(0, G.deep); x.lineTo(WIDE, G.deep); x.lineTo(WIDE, 4); x.stroke(); x.setLineDash([]); } x.restore(); return { ox, oy };
}
// Cells that have been pumped out turn pale.
function empty(x, G, plot) { x.save(); arch(x, G.main); x.clip(); G.cells.forEach(([a, b], n) => { const v = 1 - plot.left[n]; if (v > .04) { x.fillStyle = `rgba(206,178,132,${v * .92})`; x.fillRect(a - 10.5, b - 5.5, 21, 11); } }); x.restore(); }
function glow(x, L, level, k) { x.save(); const warm = L.chance > .5, c = warm ? '255,176,66' : '150,190,205', r = L.half + L.blur; x.translate(L.x, L.y + 14); x.scale(1, clamp((60 + L.blur) / r, .2, 1)); const g = x.createRadialGradient(0, 0, r * (level === 3 ? .5 : .12), 0, 0, r); g.addColorStop(0, `rgba(${c},${.3 + level * .15})`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); x.restore(); }
function hole(x, path, k, colour, wide) { if (path.length < 2) return; x.beginPath(); path.forEach(([a, b], n) => n ? x.lineTo(a, b) : x.moveTo(a, b)); x.lineJoin = x.lineCap = 'round'; x.strokeStyle = 'rgba(12,6,3,.85)'; x.lineWidth = wide * 1.9 / k; x.stroke(); x.strokeStyle = colour; x.lineWidth = wide * .75 / k; x.stroke(); }


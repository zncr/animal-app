/* Weather as a map: rain cells drift across the area on the wind, and it rains at the circuit
 * only while one is overhead. The radar draws the same cells. The forecast pushes them forward
 * with a small error in speed and direction, so it firms up as rain gets closer. Distances in km. */
(function (root) {
  'use strict';
  const RM = root.RM = root.RM || {};
  const WET = 0.06; RM.WET = WET;

  RM.makeWeather = function (r, laps, lapTime) {
    const T = laps * lapTime, a = r() * Math.PI * 2, wind = r.range(0.008, 0.013), ux = Math.cos(a), uy = Math.sin(a), blobs = [];
    // A storm is a few overlapping blobs whose middle passes `miss` km to one side of the circuit at time `hit`.
    const storm = (hit, miss, size, power) => {
      const k = wind * r.range(0.93, 1.07), n = 3 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const along = -k * hit + (i ? r.range(-1, 1) * size * 1.1 : 0), side = miss + (i ? r.range(-0.7, 0.7) * size : 0);
        blobs.push({ x: ux * along - uy * side, y: uy * along + ux * side, vx: ux * k, vy: uy * k, r: size * r.range(0.65, 1), p: power * r.range(0.6, 1) });
      }
    };
    const wet = r() < 0.5, side = () => r() < 0.5 ? -1 : 1;
    if (wet) { const size = r.range(1.5, 3.4); storm(r() < 0.2 ? r.range(0, 160) : r.range(0.2, 0.95) * T, r.range(-0.4, 0.4) * size, size, r.range(0.45, 1.15)); }
    for (let i = 0, n = 2 + Math.floor(r() * 3); i < n; i++) { const size = r.range(1, 2.4); storm(r.range(-0.1, 1.2) * T, side() * (size * 1.75 + r.range(0.3, 4.5)), size, r.range(0.4, 1.1)); }   // showers that pass by
    const field = (x, y, t) => { let s = 0; for (const b of blobs) { const dx = x - b.x - b.vx * t, dy = y - b.y - b.vy * t, q = 1 - (dx * dx + dy * dy) / (b.r * b.r); if (q > 0) s += b.p * q * q; } return s > 1 ? 1 : s; };
    const ea = r.gauss() * 0.08, es = r.gauss() * 0.08;                  // what the forecaster has slightly wrong today
    const W = { wind, ux, uy, blobs, field, rain: t => field(0, 0, t), air: Math.round(r.range(15, 31)) };
    W.drift = lead => { const d = wind * lead; return [(ux * ea - uy * es) * d, (uy * ea + ux * es) * d]; };
    W.chance = (t, now) => {
      now = now || 0; const lead = Math.max(0, t - now), d = W.drift(lead), e = wind * lead * 0.13; let s = 0, w = 0;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const g = Math.exp(-(i * i + j * j) / 4); w += g; if (field(-(d[0] + (ux * i - uy * j) * e), -(d[1] + (uy * i + ux * j) * e), t) > WET) s += g; }
      return Math.min(0.97, Math.round(s / w * 20) / 20);
    };
    return W;
  };

  // One plain sentence for the pit wall. `until` is when the race should end.
  RM.outlook = function (W, now, lapTime, until) {
    const laps = s => { const n = Math.round(s / lapTime); return n < 1 ? 'within a lap' : n === 1 ? 'in about 1 lap' : `in about ${n} laps`; };
    const wet = W.rain(now) > WET; let top = 0;
    for (let s = 10; now + s <= until; s += 10) { const c = W.chance(now + s, now); if (wet ? c < 0.5 : c >= 0.5) return wet ? `Raining now. It should stop ${laps(s)}.` : `Rain likely ${laps(s)}.`; top = Math.max(top, c); }
    return wet ? 'Raining now, and set to last to the finish.' : top > 0.1 ? 'A shower may just clip the circuit.' : 'No rain heading this way before the finish.';
  };

  const RANGE = 9, G = 64, BANDS = [[0.75, [240, 92, 58]], [0.45, [243, 205, 70]], [0.22, [86, 190, 226]], [WET, [58, 118, 178]]];
  let off;
  /* Radar picture, centred on the circuit and the same way up as the track map. `ahead` seconds
   * shows the forecast position instead of the current one. */
  RM.drawRadar = function (cv, W, track, now, ahead) {
    const d = Math.min(2, root.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    const g = cv.getContext('2d'), R = Math.min(w, h) / 2 - 2, cx = w / 2, cy = h / 2, k = R / RANGE, e = W.drift(ahead);
    if (!off) { off = document.createElement('canvas'); off.width = off.height = G; }
    const og = off.getContext('2d'), im = og.createImageData(G, G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const x = ((i + 0.5) / G * 2 - 1) * RANGE, y = ((j + 0.5) / G * 2 - 1) * RANGE, v = W.field(x - e[0], y - e[1], now + ahead), b = BANDS.find(q => v > q[0]); if (b) { const o = (j * G + i) * 4; im.data[o] = b[1][0]; im.data[o + 1] = b[1][1]; im.data[o + 2] = b[1][2]; im.data[o + 3] = 255; } }
    og.putImageData(im, 0, 0);
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); g.fillStyle = '#1f2a2b'; g.fillRect(0, 0, w, h);
    g.imageSmoothingEnabled = false; g.drawImage(off, cx - R, cy - R, 2 * R, 2 * R); g.restore();
    g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; for (const q of [3, 6, RANGE]) { g.beginPath(); g.arc(cx, cy, q * k, 0, 7); g.stroke(); }
    g.font = '500 13px Barlow, sans-serif'; g.fillStyle = 'rgba(255,255,255,.85)'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const q of [3, 6]) g.fillText(q + ' km', cx, cy + q * k - 8);
    const mx = (Math.min(...track.x) + Math.max(...track.x)) / 2, my = (Math.min(...track.y) + Math.max(...track.y)) / 2;
    g.beginPath(); for (let i = 0; i < RM.N; i += 8) g.lineTo(cx + (track.x[i] - mx) / 1000 * k * 1.35, cy + (track.y[i] - my) / 1000 * k * 1.35); g.closePath(); g.strokeStyle = '#141a1a'; g.lineWidth = 4; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 1.8; g.stroke();
    // wind arrow on the upwind side
    const ax = cx - W.ux * R * 0.84, ay = cy - W.uy * R * 0.84, L = R * 0.2, bx = ax + W.ux * L, by = ay + W.uy * L; g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); g.beginPath(); g.moveTo(bx + W.ux * 7, by + W.uy * 7); g.lineTo(bx - W.uy * 5, by + W.ux * 5); g.lineTo(bx + W.uy * 5, by - W.ux * 5); g.fill();
  };
})(typeof window !== 'undefined' ? window : globalThis);

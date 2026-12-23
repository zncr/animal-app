/* Sound, all of it made in code with Web Audio: the strike of each club, where the ball lands, the cup, small crowds,
 * birds that suit the landscape and the hour, wind, rain, sea and the clicks of the buttons. Nothing plays before the first
 * click, and everything stops while the page is hidden. There is no music. */
(function () {
  'use strict';
  const GT = globalThis.GT, { SURF, PUTTER } = GT, TAU = Math.PI * 2;
  const VOICES = 22;                                              // the most sounds at once; quiet, far-off ones give way first
  let A = null, out = null, wet = null, hush = null, on = true, volume = 0.7, busy = 0, beds = null, white = null, pink = null, timer = 0;
  const rnd = (a, b) => a + Math.random() * (b - a), any = L => L[Math.floor(Math.random() * L.length)];

  /* ---------- building blocks ---------- */
  function noise(seconds, soft) {                                 // soft: pink rather than white, more like air and water
    const n = Math.floor(A.sampleRate * seconds), buf = A.createBuffer(1, n, A.sampleRate), d = buf.getChannelData(0); let a = 0, b = 0, c = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (soft) { a = 0.997 * a + 0.029 * w; b = 0.985 * b + 0.032 * w; c = 0.95 * c + 0.048 * w; d[i] = (a + b + c + w * 0.05) * 1.7; } else d[i] = w; }
    const f = Math.floor(A.sampleRate * 0.05); for (let i = 0; i < f; i++) { const u = i / f; d[n - f + i] = d[n - f + i] * (1 - u) + d[i] * u * (soft ? 1 : 0.7); }                   // so that it loops without a click
    return buf;
  }
  const gain = v => { const g = A.createGain(); g.gain.value = v; return g; };
  const filter = (type, f, q) => { const b = A.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || 0.7; return b; };
  const chain = (...L) => { for (let i = 1; i < L.length; i++) L[i - 1].connect(L[i]); return L[L.length - 1]; };
  // A place to play one sound: how loud, how far to the side. null when too much is going on already.
  function voice(v, pan, seconds, echo) {
    if (v < 0.012 || busy > VOICES * (v > 0.3 ? 1 : 0.6)) return null; busy++; setTimeout(() => { busy = Math.max(0, busy - 1); g.disconnect(); }, seconds * 1000 + 150);
    const g = gain(v), p = A.createStereoPanner ? A.createStereoPanner() : gain(1); if (p.pan) p.pan.value = Math.max(-0.8, Math.min(0.8, pan || 0)); g.connect(p); p.connect(out); if (echo) { const s = gain(echo); p.connect(s); s.connect(wet); } return g;
  }
  // A burst of filtered noise. shape: attack, length. Frequencies may slide.
  function puff(to, t, o) {
    const s = A.createBufferSource(), f = filter(o.type || 'bandpass', o.f, o.q), g = gain(0); s.buffer = o.soft ? pink : white; s.loop = true; if (o.to) { f.frequency.setValueAtTime(o.f, t); f.frequency.exponentialRampToValueAtTime(o.to, t + o.len); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.v, t + (o.attack || 0.002)); g.gain.exponentialRampToValueAtTime(0.0008, t + o.len); chain(s, f, g, to); s.start(t, rnd(0, 1.5)); s.stop(t + o.len + 0.03);
  }
  // A tone that rings and dies away.
  function ring(to, t, o) {
    const s = A.createOscillator(), g = gain(0); s.type = o.type || 'sine'; s.frequency.setValueAtTime(o.f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + (o.slide || o.len));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.v, t + (o.attack || 0.002)); g.gain.exponentialRampToValueAtTime(0.0008, t + o.len); chain(s, g, to); s.start(t); s.stop(t + o.len + 0.03);
  }
  // Where on the screen something is, as loudness and side. Zoomed out, everything is quieter.
  function heard(x, y, loud) {
    if (x === undefined || !GT.view || !GT.toScreen || !GT.view.w) return { v: loud, pan: 0 }; const v = GT.view, p = GT.toScreen(x, y), dx = (p.x - v.w / 2) / v.w, dy = (p.y - v.h / 2) / v.h, d = Math.hypot(dx, dy);
    return { v: loud * Math.min(1.1, 0.35 + v.z * 0.5) / (1 + Math.pow(d * 1.9, 3)) * (d > 1.6 ? 0 : 1), pan: dx * 1.3 };
  }
  const ready = () => A && on && A.state === 'running';

  /* ---------- golf ---------- */
  const last = {}; const often = (k, ms) => { const n = performance.now(); if (n - (last[k] || -1e9) < ms) return false; last[k] = n; return true; };
  function strike(club, surf, power, v, pan) {
    const putt = club === PUTTER, wood = club <= 2, g = voice(v, pan, 0.7, putt ? 0.05 : 0.22), t = A.currentTime + 0.005; if (!g) return; const p = 0.45 + Math.min(1, power) * 0.55, j = rnd(0.96, 1.04);
    if (putt) { ring(g, t, { f: 1180 * j, to: 900 * j, len: 0.055, v: 0.28 * p }); ring(g, t, { f: 410 * j, len: 0.05, v: 0.35 * p }); puff(g, t, { f: 2600, q: 1, len: 0.018, v: 0.25 * p }); return; }
    if (surf === SURF.SAND) { puff(g, t, { f: 900, to: 300, q: 0.6, len: 0.26, v: 0.9 * p, attack: 0.008, soft: true }); puff(g, t + 0.02, { f: 3600, to: 1400, q: 0.7, len: 0.3, v: 0.3 * p, attack: 0.02 }); ring(g, t, { f: 150, to: 80, len: 0.1, v: 0.4 * p }); return; }
    puff(g, t, { type: 'highpass', f: wood ? 2400 : 3200, q: 0.5, len: 0.028, v: 0.75 * p });                                                              // the click of contact
    if (wood) { ring(g, t, { f: 1720 * j, to: 1500 * j, len: 0.2, v: 0.17 * p }); ring(g, t, { f: 2930 * j, len: 0.12, v: 0.07 * p }); ring(g, t, { f: 520 * j, to: 330, len: 0.07, v: 0.55 * p }); }
    else { ring(g, t, { f: 760 * j, to: 420, len: 0.06, v: 0.5 * p }); ring(g, t, { f: 2350 * j, len: 0.05, v: 0.09 * p }); puff(g, t + 0.006, { f: 420, q: 0.7, len: 0.09, v: 0.55 * p, soft: true }); }                                                         // irons take a little turf
    if (surf === SURF.ROUGH || surf === SURF.DEEP) puff(g, t - 0.004, { f: 2600, to: 1100, q: 0.5, len: surf === SURF.DEEP ? 0.24 : 0.15, v: surf === SURF.DEEP ? 0.5 : 0.3, attack: 0.012 });
    puff(g, t + 0.03, { f: 700, to: 1800, q: 1.2, len: 0.3 * p, v: 0.12 * p, attack: 0.05, soft: true });                                                   // the ball leaving
  }
  function thud(surf, v, pan) {
    const g = voice(v, pan, 0.5, 0.06), t = A.currentTime; if (!g) return; const j = rnd(0.92, 1.08);
    if (surf === SURF.PATH || surf === SURF.FLOOR) { ring(g, t, { f: 1500 * j, to: 1100, len: 0.05, v: 0.45 }); puff(g, t, { f: 3000, len: 0.02, v: 0.5 }); return; }
    if (surf === SURF.SAND) return puff(g, t, { f: 700, to: 260, q: 0.6, len: 0.16, v: 0.8, soft: true, attack: 0.004 });
    if (surf === SURF.ROUGH || surf === SURF.DEEP || surf === SURF.FLOWERS) { puff(g, t, { f: 2100, to: 900, q: 0.5, len: 0.14, v: 0.35, attack: 0.004 }); ring(g, t, { f: 120 * j, to: 70, len: 0.08, v: 0.4 }); return; }
    ring(g, t, { f: (surf === SURF.GREEN ? 150 : 125) * j, to: 62, len: 0.11, v: 0.8 }); puff(g, t, { f: 520, q: 0.6, len: 0.05, v: 0.4, soft: true });
  }
  function cup(v, pan) {
    const g = voice(v, pan, 0.9, 0.08); if (!g) return; let t = A.currentTime + 0.01, gap = 0.085, loud = 0.6;
    for (let i = 0; i < 6; i++) { const f = 640 - i * 22 + rnd(-30, 30); ring(g, t, { f, to: f * 0.9, len: 0.05, v: loud }); ring(g, t, { f: f * 2.4, len: 0.025, v: loud * 0.35 }); puff(g, t, { f: 2200, q: 2, len: 0.012, v: loud * 0.5 }); t += gap; gap *= 0.72; loud *= 0.72; }
  }
  function splash(v, pan) {
    const g = voice(v, pan, 1.3, 0.12), t = A.currentTime; if (!g) return; ring(g, t, { f: 240, to: 70, len: 0.13, v: 0.6 }); puff(g, t, { f: 1500, to: 500, q: 0.5, len: 0.5, v: 0.8, attack: 0.01 }); puff(g, t + 0.05, { f: 4200, to: 2400, q: 0.5, len: 0.42, v: 0.22, attack: 0.04 });
    for (let i = 0; i < 6; i++) { const f = rnd(380, 900); ring(g, t + 0.18 + i * rnd(0.06, 0.12), { f, to: f * 1.7, len: 0.07, v: 0.16, attack: 0.01 }); }
  }
  function leaves(v, pan) { const g = voice(v, pan, 0.8, 0.08), t = A.currentTime; if (!g) return; ring(g, t, { f: 330, to: 210, len: 0.07, v: 0.8 }); puff(g, t, { f: 1200, q: 1, len: 0.03, v: 0.6 }); for (let i = 0; i < 4; i++) puff(g, t + 0.03 + i * rnd(0.05, 0.1), { f: rnd(2600, 5000), q: 0.6, len: 0.13, v: 0.2, attack: 0.02 }); }
  // A small crowd. kind: 'clap', 'cheer' or 'ooh'. size 0 to 1.
  function crowd(kind, size, v, pan) {
    if (!often('crowd', 1500)) return; const long = kind === 'ooh' ? 1.3 : 1.6 + size * 1.6, g = voice(v, pan, long + 0.4, 0.3), t = A.currentTime + 0.05; if (!g) return;
    if (kind !== 'ooh') for (let i = 0, n = 26 + size * 70; i < n; i++) { const u = Math.random(), at = t + u * long, fade = Math.min(1, u * 6) * (1 - u) ** 0.8; puff(g, at, { f: rnd(900, 2100), q: 1.3, len: rnd(0.025, 0.05), v: 0.34 * fade + 0.01 }); }
    if (kind !== 'clap') for (let i = 0, n = 5 + size * 6; i < n; i++) {                                                             // voices: a buzz through two throat-like filters
      const s = A.createOscillator(), f1 = filter('bandpass', kind === 'ooh' ? rnd(330, 420) : rnd(600, 760), 5), f2 = filter('bandpass', kind === 'ooh' ? rnd(780, 900) : rnd(1100, 1300), 7), q = gain(0), base = rnd(120, 270), at = t + rnd(0, 0.16), len = long * rnd(0.6, 0.95);
      s.type = 'sawtooth'; s.frequency.setValueAtTime(base * (kind === 'ooh' ? 1.12 : 0.9), at); s.frequency.linearRampToValueAtTime(base * (kind === 'ooh' ? 0.86 : 1.25), at + len * (kind === 'ooh' ? 1 : 0.35)); if (kind !== 'ooh') s.frequency.linearRampToValueAtTime(base, at + len);
      q.gain.setValueAtTime(0, at); q.gain.linearRampToValueAtTime(0.13, at + 0.12); q.gain.exponentialRampToValueAtTime(0.001, at + len); s.connect(f1); s.connect(f2); f1.connect(q); f2.connect(q); q.connect(g); s.start(at); s.stop(at + len + 0.05);
    }
  }

  /* ---------- buttons ---------- */
  const knock = (g, t, f, v) => { ring(g, t, { f, to: f * 0.72, len: 0.055, v }); ring(g, t, { f: f * 2.7, len: 0.02, v: v * 0.3 }); }, bell = (g, t, f, v, len) => { ring(g, t, { f, len, v }); ring(g, t, { f: f * 2.01, len: len * 0.55, v: v * 0.3 }); ring(g, t, { f: f * 3.9, len: len * 0.2, v: v * 0.14 }); };
  const UI = {
    tap: (g, t) => { knock(g, t, rnd(560, 600), 0.7); puff(g, t, { f: 1800, q: 0.8, len: 0.014, v: 0.35 }); },
    build: (g, t) => { knock(g, t, 300, 0.8); knock(g, t + 0.09, 330, 0.7); puff(g, t + 0.17, { f: 300, q: 0.6, len: 0.13, v: 0.7, soft: true }); ring(g, t + 0.17, { f: 120, to: 70, len: 0.13, v: 0.7 }); },
    cash: (g, t) => { bell(g, t, 1318, 0.26, 0.22); bell(g, t + 0.075, 1760, 0.3, 0.42); puff(g, t, { f: 5200, q: 2, len: 0.03, v: 0.2 }); },
    no: (g, t) => { knock(g, t, 215, 0.7); knock(g, t + 0.12, 172, 0.75); },
    star: (g, t) => { [784, 988, 1175, 1568].forEach((f, i) => bell(g, t + i * 0.085, f, 0.3, 0.55 + i * 0.12)); },
  };

  /* ---------- birds and beasts ---------- */
  // Each call is a list of notes: [when, from Hz, to Hz, length, loudness]. Slides are what make it a bird and not a beep.
  const sing = (g, t, notes, o) => { for (const [at, f, to, len, v] of notes) { const s = A.createOscillator(), q = gain(0), T = t + at; s.type = (o && o.type) || 'sine'; s.frequency.setValueAtTime(f, T); s.frequency.exponentialRampToValueAtTime(to, T + len); if (o && o.wob) { const w = A.createOscillator(), d = gain(f * o.wob); w.frequency.value = o.rate || 28; w.connect(d); d.connect(s.frequency); w.start(T); w.stop(T + len + 0.03); } q.gain.setValueAtTime(0, T); q.gain.linearRampToValueAtTime(v * 0.5, T + Math.min(0.015, len * 0.3)); q.gain.setValueAtTime(v * 0.5, T + len * 0.6); q.gain.linearRampToValueAtTime(0, T + len); if (o && o.f) chain(s, filter('bandpass', o.f, o.q || 2), q, g); else chain(s, q, g); s.start(T); s.stop(T + len + 0.03); } };
  const BIRDS = {
    blackbird: g => { const t = A.currentTime, n = Math.floor(rnd(4, 8)), L = []; let at = 0; for (let i = 0; i < n; i++) { const f = any([1750, 1960, 2200, 2480, 2790]), len = rnd(0.09, 0.24); L.push([at, f, f * any([0.88, 1.12, 1, 1.2]), len, 0.6]); at += len + rnd(0.02, 0.08); } for (let i = 0; i < 4; i++) L.push([at + i * 0.05, rnd(3600, 5200), rnd(3200, 5600), 0.045, 0.18]); sing(g, t, L); return at + 0.4; },
    tit: g => { const f = rnd(3500, 3900), L = [], n = Math.floor(rnd(3, 6)); for (let i = 0; i < n; i++) L.push([i * 0.27, f * 1.28, f * 1.26, 0.085, 0.4], [i * 0.27 + 0.11, f, f * 0.98, 0.12, 0.42]); sing(g, A.currentTime, L); return n * 0.27 + 0.2; },
    robin: g => { const L = []; let at = 0; for (let i = 0; i < 9; i++) { const f = rnd(2600, 5400), len = rnd(0.03, 0.13); L.push([at, f, f * rnd(0.7, 1.35), len, 0.34 * (1 - i / 14)]); at += len + rnd(0.01, 0.06); } sing(g, A.currentTime, L); return at + 0.1; },
    pigeon: g => { const t = A.currentTime, f = rnd(430, 470); let at = 0; for (let k = 0; k < 2; k++) for (const [d, l, v] of [[0.18, 1, 0.5], [0.42, 1.09, 0.9], [0.36, 1.02, 0.7], [0.18, 1, 0.5], [0.24, 0.97, 0.55]]) { sing(g, t, [[at, f * l, f * l * 0.97, d, v]], { wob: 0.02, rate: 22 }); at += d + 0.07; } return at; },
    cuckoo: g => { const f = rnd(640, 680), L = []; for (let i = 0; i < 3; i++) L.push([i * 1.1, f, f * 0.99, 0.18, 0.7], [i * 1.1 + 0.36, f * 0.8, f * 0.79, 0.28, 0.75]); sing(g, A.currentTime, L); return 3.4; },
    owl: g => { const f = rnd(390, 420); sing(g, A.currentTime, [[0, f, f * 0.95, 0.55, 0.8]]); sing(g, A.currentTime, [[1.5, f * 0.98, f, 0.13, 0.4], [1.75, f, f * 0.92, 0.95, 0.85]], { wob: 0.03, rate: 14 }); return 2.9; },
    gull: g => { const n = Math.floor(rnd(2, 6)), L = [], f = rnd(1050, 1250); for (let i = 0; i < n; i++) L.push([i * 0.34, f * 1.25, f * (i ? 0.92 : 0.8), i ? 0.24 : 0.5, 0.5 * (1 - i * 0.1)]); sing(g, A.currentTime + 0.01, L.map((q, i) => i ? [q[0] + 0.25, ...q.slice(1)] : q), { type: 'sawtooth', f: 1900, q: 1.6, wob: 0.03, rate: 34 }); return n * 0.34 + 0.6; },
    lark: g => { const L = []; let at = 0; for (let i = 0; i < 34; i++) { const f = 2900 + Math.sin(i * 0.9) * 700 + rnd(-300, 500); L.push([at, f, f * rnd(0.85, 1.2), 0.045, 0.2]); at += rnd(0.05, 0.075); } sing(g, A.currentTime, L); return at; },
    oyster: g => { const L = [], n = Math.floor(rnd(4, 9)); let at = 0; for (let i = 0; i < n; i++) { L.push([at, 2500, 3150, 0.085, 0.4]); at += 0.2 - i * 0.012; } sing(g, A.currentTime, L); return at + 0.1; },
    quail: g => { const f = rnd(950, 1080); sing(g, A.currentTime, [[0, f, f * 1.05, 0.09, 0.5], [0.17, f * 1.3, f * 1.45, 0.17, 0.75], [0.42, f * 1.1, f * 0.8, 0.22, 0.6]], { wob: 0.02, rate: 40 }); return 0.8; },
    wren: g => { const L = []; for (let i = 0; i < 13; i++) L.push([i * 0.085, 1500, 1050, 0.05, 0.36]); sing(g, A.currentTime, L, { type: 'triangle', wob: 0.1, rate: 60 }); return 1.2; },
    cricket: g => { const f = rnd(4100, 4600), L = []; for (let k = 0; k < 5; k++) for (let i = 0; i < 3; i++) L.push([k * 0.42 + i * 0.045, f, f, 0.03, 0.16]); sing(g, A.currentTime, L); return 2.2; },
    chough: g => { const n = Math.floor(rnd(1, 4)), L = []; for (let i = 0; i < n; i++) L.push([i * 0.42, 2300, 1300, 0.26, 0.5]); sing(g, A.currentTime, L, { type: 'triangle', wob: 0.04, rate: 50 }); return n * 0.42; },
    marmot: g => { sing(g, A.currentTime, [[0, 2700, 2250, 0.16, 0.5]].concat(Math.random() < 0.4 ? [[0.5, 2700, 2250, 0.14, 0.4]] : [])); return 0.8; },
    eagle: g => { sing(g, A.currentTime, [[0, 3000, 2300, 0.2, 0.3], [0.28, 3100, 2400, 0.16, 0.28], [0.5, 3000, 1900, 0.62, 0.34]], { wob: 0.03, rate: 26 }); return 1.3; },
    duck: g => { const n = Math.floor(rnd(2, 6)); for (let i = 0; i < n; i++) sing(g, A.currentTime, [[i * 0.2, 300, 230, 0.12, 0.8 - i * 0.09]], { type: 'sawtooth', f: 1100, q: 1.4 }); return n * 0.2; },
    sheep: g => { sing(g, A.currentTime, [[0, 330, 285, 0.75, 0.6]], { type: 'sawtooth', f: 900, q: 1.1, wob: 0.06, rate: 9 }); return 1; },
  };
  // Who sings where, morning, day and evening.
  const CHOIR = {
    park: [['blackbird', 'blackbird', 'robin', 'tit', 'pigeon'], ['tit', 'pigeon', 'robin', 'blackbird', 'tit', 'cuckoo'], ['blackbird', 'robin', 'blackbird', 'pigeon', 'owl']],
    links: [['lark', 'gull', 'oyster', 'gull'], ['gull', 'gull', 'lark', 'oyster', 'sheep'], ['oyster', 'gull', 'oyster']],
    desert: [['quail', 'wren', 'quail', 'pigeon'], ['wren', 'quail', 'eagle'], ['cricket', 'cricket', 'quail', 'cricket', 'owl']],
    mountain: [['tit', 'robin', 'cuckoo', 'chough'], ['chough', 'marmot', 'eagle', 'tit', 'cuckoo'], ['robin', 'chough', 'owl']],
  };
  let nextBird = 0;
  function chorus(now) {
    if (now < nextBird) return; const W = GT.W, S = GT.S, sky = GT.sky || {}; if (!W || !S) return; const tod = S.tod, part = tod < 9 ? 0 : tod > 18.5 ? 2 : 1, cold = GT.season && GT.season() === 3, bad = sky.kind === 'storm' || sky.kind === 'snow' ? 0 : sky.kind === 'rain' ? 0.35 : 1;
    nextBird = now + rnd(1.6, 5.5) * (part === 0 ? 0.7 : part === 1 ? 1.3 : 1) * (cold ? 2.4 : 1) * (bad < 1 ? 2 : 1); if (Math.random() > bad) return;
    let who = any(CHOIR[W.biome][part]); if (cold && (who === 'cuckoo' || who === 'lark' || who === 'cricket')) return; const far = Math.random(), g = voice((0.05 + (1 - far) * 0.12) * (who === 'pigeon' || who === 'owl' ? 1.5 : 1), rnd(-0.75, 0.75), 4, 0.3 + far * 0.5); if (g) BIRDS[who](g);
  }

  /* ---------- wind, rain and sea ---------- */
  // Three loops that never stop, only turned up and down.
  function bed(buf, type, f, q) { const s = A.createBufferSource(), b = filter(type, f, q), g = gain(0); s.buffer = buf; s.loop = true; chain(s, b, g, out); s.start(0, Math.random()); return { b, g }; }
  const ease = (param, v, s) => param.setTargetAtTime(v, A.currentTime, s);
  let shore = 0, looked = 0, nextRoll = 0;
  function near() {                                                // how much open water there is close to the middle of the view, 0 to 1
    const W = GT.W, v = GT.view; if (!W || !v) return 0; let n = 0, all = 0; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const x = v.x + i * 3, y = v.y + j * 3; all++; if (!GT.inside(x, y)) { if (W.biome === 'links') n += 0.5; } else if (W.s[GT.at(x, y)] === SURF.WATER) n++; } return n / all;
  }
  function weather(now) {
    const sky = GT.sky || {}, w = GT.wind ? Math.hypot(GT.wind.x, GT.wind.y) : sky.wind || 5, biome = GT.W ? GT.W.biome : 'park', gust = 0.75 + 0.25 * Math.sin(now * 0.5) * Math.sin(now * 0.23 + 1) + 0.12 * Math.sin(now * 1.7), blow = Math.min(1, w / 26);
    ease(beds.wind.g.gain, (0.004 + blow * blow * 0.055) * gust, 0.6); ease(beds.wind.b.frequency, 240 + blow * 620 * gust, 0.7); ease(beds.whistle.g.gain, Math.max(0, blow - 0.35) * 0.03 * gust, 0.8); ease(beds.whistle.b.frequency, 620 + 260 * gust * blow, 0.9);
    const rain = Math.min(1, sky.rain || 0), snow = sky.kind === 'snow'; ease(beds.rain.g.gain, snow ? 0 : rain * 0.022, 0.8); ease(beds.drops.g.gain, snow ? 0 : rain * 0.05, 0.8);
    if (now - looked > 1) { looked = now; shore = near(); } const salt = biome === 'links', swell = 0.5 + 0.5 * Math.sin(now * 0.75) * (0.7 + 0.3 * Math.sin(now * 0.31)); ease(beds.sea.g.gain, Math.min(1, shore * 3) * (salt ? 0.006 + 0.036 * swell ** 2 : 0.004), 0.5); ease(beds.sea.b.frequency, salt ? 380 + 900 * swell : 520, 0.5);
    if (sky.kind === 'storm' && now > nextRoll) { nextRoll = now + rnd(9, 24); thunder(); }
  }
  function thunder() { const g = voice(0.22, rnd(-0.5, 0.5), 5, 0.5), t = A.currentTime; if (!g) return; for (let i = 0; i < 5; i++) puff(g, t + i * rnd(0.15, 0.4), { type: 'lowpass', f: rnd(110, 240), to: 50, len: rnd(1.2, 3), v: 0.9 - i * 0.12, attack: rnd(0.02, 0.2), soft: true }); }

  /* ---------- starting, stopping and settings ---------- */
  function set() {
    const target = on ? volume * 0.9 : 0; if (hush) hush.gain.setTargetAtTime(target, A.currentTime, 0.05);
  }
  // Put everything together in a sound context. Also used by the tests, with one that renders to memory.
  function wire(ctx) {
    A = ctx; white = noise(2, false); pink = noise(3, true); out = gain(3); hush = gain(on ? volume * 0.9 : 0); const squash = A.createDynamicsCompressor(); squash.threshold.value = -14; squash.ratio.value = 5; squash.attack.value = 0.003; squash.release.value = 0.18; chain(out, squash, hush, A.destination);
    // A little open air: a few soft, late reflections, as from trees and a clubhouse wall.
    wet = gain(0.5); const low = filter('lowpass', 2600); wet.connect(low); for (const [d, v] of [[0.11, 0.4], [0.19, 0.3], [0.31, 0.2]]) { const e = A.createDelay(0.5); e.delayTime.value = d; low.connect(e); const g = gain(v); e.connect(g); g.connect(out); }
    beds = { wind: bed(pink, 'lowpass', 300), whistle: bed(pink, 'bandpass', 700, 9), rain: bed(white, 'highpass', 3200, 0.4), drops: bed(pink, 'bandpass', 1300, 0.5), sea: bed(pink, 'lowpass', 500) }; busy = 0;
  }
  const tick = () => { if (!ready()) return; const now = performance.now() / 1000; if (GT.W) { weather(now); chorus(now); } };
  const shown = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
  const S = GT.sound = {
    // Call from a click: browsers allow no sound before one.
    start() {
      if (typeof window === 'undefined') return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      try { if (!A) { const s = GT.settings || {}; on = s.sound !== false; volume = typeof s.volume === 'number' ? s.volume : 0.7; wire(new C({ latencyHint: 'interactive' })); timer = setInterval(tick, 250); } if (on && shown() && A.state !== 'running') A.resume().catch(() => {}); } catch (e) { A = null; }
    },
    set(yes, v) { on = yes !== false; if (typeof v === 'number' && isFinite(v)) volume = GT.clamp(v, 0, 1); if (!A) return; set(); if (on && volume > 0 && shown()) A.resume().catch(() => {}); else if (!on) setTimeout(() => { if (!on && A) A.suspend().catch(() => {}); }, 250); },
    // Small sounds for buttons: 'tap', 'build', 'cash', 'no', 'star'.
    ui(kind) { if (!ready() || !UI[kind] || !often('ui' + kind, 45)) return; const g = voice(kind === 'tap' ? 0.8 : kind === 'cash' ? 0.6 : 0.35, 0, kind === 'star' ? 1.4 : 0.8, kind === 'star' ? 0.25 : 0); if (g) UI[kind](g, A.currentTime + 0.004); },
    // For the tests: use another context, and play one named sound in it.
    wire, weatherAt: weather, play: { strike, thud, cup, splash, leaves, crowd, thunder, bird: (k, v, pan) => { const g = voice(v, pan, 4, 0.3); return g ? BIRDS[k](g) : 0; }, ui: (k, v) => { const g = voice(v, 0, 1.4, 0); if (g) UI[k](g, A.currentTime + 0.004); } }, birds: Object.keys(BIRDS), get busy() { return busy; },
  };

  /* ---------- listening to the game ---------- */
  const you = g => !!g && g.kind === 'you' && !!GT.play && GT.play.on, live = () => { const e = GT.W && GT.W.event; return !!e && e.state === 'live'; };
  const hear = fn => d => { if (!ready() || !d) return; try { fn(d); } catch (e) { /* a lost sound is no reason to stop the game */ } };
  GT.on('shot', hear(d => { const mine = you(d.g); if (!mine && !often('shot', 70)) return; const h = heard(d.x, d.y, mine ? 0.95 : 0.34), q = d.q || {}, pw = q.carry ? q.carry / (GT.CLUBS[d.club].carry || 1) : 0.4; strike(d.club, GT.surfAt(GT.W, d.x, d.y), pw, mine ? 0.9 : h.v, mine ? 0 : h.pan); }));
  GT.on('thud', hear(d => { const mine = you(d.g); if (!mine && !often('thud', 60)) return; const h = heard(d.x, d.y, mine ? 0.7 : 0.24); thud(d.surf, mine ? Math.max(0.35, h.v) : h.v, h.pan); }));
  GT.on('splash', hear(d => { const mine = you(d.g); if (!mine && !often('splash', 250)) return; const h = heard(d.x, d.y, mine ? 0.8 : 0.4); splash(mine ? Math.max(0.5, h.v) : h.v, h.pan); }));
  GT.on('ouch', hear(d => { const mine = you(d.g); if (!mine && !often('ouch', 250)) return; const h = heard(d.x, d.y, mine ? 0.7 : 0.3); leaves(mine ? Math.max(0.4, h.v) : h.v, h.pan); }));
  // Applause: always for an ace, and for good scores while a tournament is on. People watching you alone are politer.
  GT.on('holed', hear(d => { const mine = you(d.g), at = d.hole.pin, h = heard(at.x, at.y, mine ? 0.8 : 0.3); if (mine || often('cup', 120)) cup(mine ? 0.6 : h.v, h.pan); if (d.n === 1) return; const good = d.hole.par - d.n; if (live() && good >= 0) setTimeout(hear(() => crowd(good > 0 ? 'cheer' : 'clap', good > 0 ? 0.8 : 0.25, mine ? 0.5 : h.v * 0.9, h.pan)), 350, 1); else if (mine && good > 0) setTimeout(hear(() => crowd('clap', 0.15, 0.3, 0)), 400, 1); }));
  GT.on('ace', hear(d => { const at = d.hole.pin, mine = you(d.g), h = heard(at.x, at.y, 0.6); setTimeout(hear(() => crowd('cheer', 1, mine ? 0.7 : Math.max(0.12, h.v), h.pan)), 420, 1); }));
  // A gasp or a clap when an approach in a tournament stops close, or nearly goes in.
  GT.on('shot', hear(d => { if (!live() || !d.q || d.club === PUTTER || d.q.res !== 'ok') return; const W = GT.W, h = W.holes.find(q => GT.dist(q.pin.x, q.pin.y, d.q.end.x, d.q.end.y) < 0.7); if (!h || GT.dist(d.x, d.y, h.pin.x, h.pin.y) < 4) return; const e = heard(h.pin.x, h.pin.y, you(d.g) ? 0.5 : 0.28); setTimeout(hear(() => crowd('clap', 0.4, e.v, e.pan)), d.q.time * 1500, 1); }));
  GT.on('flee', hear(d => { const b = d.beast; if (!b || !often('flee', 1200)) return; const who = { duck: 'duck', goose: 'duck', gull: 'gull', sheep: 'sheep', marmot: 'marmot' }[b.kind]; const h = heard(b.x, b.y, 0.4), g = who && voice(h.v, h.pan, 1.5, 0.1); if (g) BIRDS[who](g); }));
  GT.on('settings', () => { const s = GT.settings || {}; S.set(s.sound !== false, s.volume); });
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => { if (!A) return; if (shown()) { if (on) A.resume().catch(() => {}); } else A.suspend().catch(() => {}); });
    addEventListener('pagehide', () => { if (A) A.suspend().catch(() => {}); clearInterval(timer); }); addEventListener('pageshow', e => { if (e.persisted && A) { timer = setInterval(tick, 250); if (on) A.resume().catch(() => {}); } });
  }
})();

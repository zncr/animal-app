/* Sound, made on the spot with Web Audio: the engine of the car you follow, the nearest other car
 * going by, wind, tyres, rain, and a radio blip. Nothing plays until sound is on and the race runs. */
(function (root) {
  'use strict';
  const RM = root.RM, GEARS = [0, 95, 135, 175, 215, 255, 290, 318, 372], clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  RM.gear = kmh => { let g = 1; while (g < 8 && kmh >= GEARS[g]) g++; return g; };
  const rpm = kmh => { const g = RM.gear(kmh); return g === 1 ? 4500 + 7000 * kmh / 95 : 8600 + 3400 * (kmh - GEARS[g - 1]) / (GEARS[g] - GEARS[g - 1]); };

  RM.Sound = class {
    constructor() { this.on = false; this.x = null; }
    start() {
      if (this.x) { if (this.x.state === 'suspended') this.x.resume(); return; } const A = root.AudioContext || root.webkitAudioContext; if (!A) return;
      const x = this.x = new A(), out = this.out = x.createGain(), squash = x.createDynamicsCompressor(); out.gain.value = 0; out.connect(squash); squash.connect(x.destination);
      const len = x.sampleRate * 2, buf = x.createBuffer(1, len, x.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const gain = (v, to) => { const g = x.createGain(); g.gain.value = v; g.connect(to || out); return g; };
      const hiss = (type, f, q, to) => { const s = x.createBufferSource(); s.buffer = buf; s.loop = true; const b = x.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = gain(0, to); s.connect(b); b.connect(g); s.start(); return { g: g.gain, f: b.frequency }; };
      const engine = () => { const pan = x.createStereoPanner ? x.createStereoPanner() : gain(1), g = x.createGain(), low = x.createBiquadFilter(); if (x.createStereoPanner) pan.connect(out); low.type = 'lowpass'; low.Q.value = 1.2; g.gain.value = 0; low.connect(g); g.connect(pan); const osc = [['sawtooth', 1, 0.5], ['sawtooth', 0.5, 0.4], ['square', 0.25, 0.22], ['sawtooth', 2.01, 0.12]].map(([type, mul, v]) => { const o = x.createOscillator(); o.type = type; o.connect(gain(v, low)); o.start(); return { f: o.frequency, mul }; }); return { osc, g: g.gain, low: low.frequency, pan: pan.pan }; };
      this.me = engine(); this.near = engine(); this.wind = hiss('bandpass', 700, 0.5); this.tyres = hiss('bandpass', 950, 5); this.rain = hiss('highpass', 2600, 0.4); this.blips = gain(0.5); this.noise = buf;
    }
    toggle(on) { this.on = on; if (on) this.start(); else if (this.x) this.out.gain.setTargetAtTime(0, this.x.currentTime, 0.05); }
    // s: { v, thr, brk, slide, load, other: {v, d, side} | null, rain, live }
    update(s) {
      if (!this.x || !this.on) return; const T = this.x.currentTime, to = (p, v, k) => p.setTargetAtTime(v, T, k || 0.04); to(this.out.gain, s.live ? 0.32 : 0, 0.08); if (!s.live) return;
      const voice = (e, kmh, thr, vol) => { const f = rpm(kmh) / 60 * 3; for (const o of e.osc) to(o.f, f * o.mul, 0.025); to(e.low, 500 + f * (1.6 + 3.2 * thr), 0.05); to(e.g, vol * (0.35 + 0.65 * thr)); };
      voice(this.me, s.v * 3.6, s.thr, 0.34); const o = s.other; if (o) { voice(this.near, o.v * 3.6 * (1 + clamp(o.closing / 340, -0.2, 0.2)), 0.9, 0.3 * clamp(1 - o.d / 60, 0, 1) ** 2); if (this.near.pan) to(this.near.pan, clamp(o.side / 6, -0.9, 0.9)); } else to(this.near.g, 0);
      const w = clamp(s.v / 95, 0, 1); to(this.wind.g, 0.35 * w * w); to(this.wind.f, 400 + 900 * w); to(this.tyres.g, s.slide ? 0.4 : 0.14 * clamp((s.load - 0.86) * 5, 0, 1)); to(this.rain.g, 0.12 * s.rain);
    }
    tone(f, at, len, vol, type) { const x = this.x, o = x.createOscillator(), g = x.createGain(); o.type = type || 'sine'; o.frequency.value = f; o.connect(g); g.connect(this.blips); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.008); g.gain.setValueAtTime(vol, at + len); g.gain.linearRampToValueAtTime(0, at + len + 0.02); o.start(at); o.stop(at + len + 0.05); }
    cue(kind) {
      if (!this.x || !this.on) return; const T = this.x.currentTime + 0.01;
      if (kind === 'radio') { this.tone(1350, T, 0.05, 0.3); this.tone(1750, T + 0.08, 0.05, 0.3); }
      else if (kind === 'bad') { this.tone(520, T, 0.12, 0.35, 'triangle'); this.tone(390, T + 0.16, 0.2, 0.35, 'triangle'); }
      else if (kind === 'light') this.tone(620, T, 0.12, 0.35); else if (kind === 'go') this.tone(1240, T, 0.45, 0.35);
      else if (kind === 'gun') for (let k = 0; k < 2; k++) { const s = this.x.createBufferSource(), b = this.x.createBiquadFilter(), g = this.x.createGain(), at = T + k * 1.3; s.buffer = this.noise; b.type = 'bandpass'; b.frequency.value = 2400; b.Q.value = 3; g.gain.setValueAtTime(0.5, at); g.gain.setTargetAtTime(0, at + 0.35, 0.05); s.connect(b); b.connect(g); g.connect(this.blips); s.start(at); s.stop(at + 0.7); this.tone(210, at, 0.35, 0.12, 'sawtooth'); }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);

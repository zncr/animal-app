/* Every sound is made in the browser: racket, net, shoes, crowd and little tunes. */
globalThis.BM = globalThis.BM || {};
BM.sound = {
  on: true,
  wake() {
    try {
      if (!this.ctx) {
        const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.out = c.createGain(); this.out.gain.value = 0.7; this.out.connect(c.destination);
        const b = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state !== 'running') this.ctx.resume();
    } catch { this.ctx = null; }
  },
  puff({ freq, q = 1, type = 'bandpass', loud, rise = 0.002, fall, to, wait = 0 }) {
    if (!this.on || !this.ctx) return; const c = this.ctx, t = c.currentTime + wait, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + rise + fall); f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(loud, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + rise + fall);
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + rise + fall + 0.05);
  },
  tone({ freq, to, loud, fall, type = 'triangle', wait = 0 }) {
    if (!this.on || !this.ctx) return; const c = this.ctx, t = c.currentTime + wait, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + fall);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(loud, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + fall); o.connect(g).connect(this.out); o.start(t); o.stop(t + fall + 0.05);
  },
  hit(kind, q) {
    const hard = { smash: 1, clear: 0.62, lift: 0.5, drive: 0.6, serve: 0.4, drop: 0.28, net: 0.22 }[kind] || 0.4;
    this.puff({ freq: 1500 + hard * 1500, q: 1.2, loud: 0.3 + hard * 0.7, fall: 0.05 + hard * 0.05 }); this.tone({ freq: 520 + hard * 420, to: 180, loud: 0.16 + hard * 0.3, fall: 0.07 + hard * 0.04 });
    if (kind === 'smash') { this.puff({ freq: 500, to: 120, type: 'lowpass', loud: 0.9, fall: 0.22 }); }
    if (q > 0.95 && kind !== 'serve') this.tone({ freq: 1320, loud: 0.05, fall: 0.2, type: 'sine' });
  },
  whoosh() { this.puff({ freq: 700, to: 2200, q: 1.5, loud: 0.12, rise: 0.05, fall: 0.12 }); },
  jump() { this.puff({ freq: 2600, to: 3400, q: 9, loud: 0.14, rise: 0.01, fall: 0.07 }); this.tone({ freq: 200, to: 420, loud: 0.08, fall: 0.14, type: 'sine' }); },
  net() { this.puff({ freq: 420, q: 0.8, loud: 0.35, fall: 0.16 }); },
  floor() { this.tone({ freq: 260, to: 140, loud: 0.16, fall: 0.06 }); this.puff({ freq: 900, q: 1, loud: 0.12, fall: 0.05 }); },
  crowd(joy) { this.puff({ freq: joy ? 1100 : 520, to: joy ? 1500 : 330, q: 0.7, loud: joy ? 0.12 + joy * 0.13 : 0.1, rise: 0.18, fall: joy ? 0.7 + joy : 0.6 }); if (joy) for (let i = 0; i < 6 + joy * 14; i++) this.puff({ freq: 1600 + Math.random() * 1400, q: 2, loud: 0.05 + Math.random() * 0.05, fall: 0.035, wait: 0.1 + Math.random() * (0.6 + joy) }); },
  tune(notes, gap = 0.11) { notes.forEach((n, i) => { this.tone({ freq: 440 * 2 ** (n / 12), loud: 0.16, fall: 0.32, wait: i * gap }); this.tone({ freq: 220 * 2 ** (n / 12), loud: 0.08, fall: 0.3, type: 'sine', wait: i * gap }); }); },
  tick() { this.tone({ freq: 660, to: 880, loud: 0.07, fall: 0.06, type: 'sine' }); },
};

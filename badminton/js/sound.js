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
  dash(mine) { this.puff({ freq: 500, to: 1700, q: 1.2, loud: mine ? 0.2 : 0.08, rise: 0.04, fall: 0.16 }); [0, 0.07, 0.14].forEach(wait => this.puff({ freq: 1900, q: 5, loud: mine ? 0.1 : 0.04, fall: 0.03, wait })); },
  jump() { this.puff({ freq: 2600, to: 3400, q: 9, loud: 0.14, rise: 0.01, fall: 0.07 }); this.tone({ freq: 200, to: 420, loud: 0.08, fall: 0.14, type: 'sine' }); },
  bump(hard) { this.tone({ freq: hard ? 150 : 210, to: 60, loud: hard ? 0.7 : 0.25, fall: hard ? 0.28 : 0.12, type: 'sine' }); this.puff({ freq: hard ? 700 : 500, to: 180, q: 0.7, loud: hard ? 0.6 : 0.2, fall: hard ? 0.2 : 0.1 }); if (hard) [14, 11, 14, 11].forEach((n, i) => this.tone({ freq: 440 * 2 ** (n / 12), loud: 0.06, fall: 0.12, type: 'sine', wait: 0.16 + i * 0.11 })); },
  net() { this.puff({ freq: 420, q: 0.8, loud: 0.35, fall: 0.16 }); },
  floor() { this.tone({ freq: 260, to: 140, loud: 0.16, fall: 0.06 }); this.puff({ freq: 900, q: 1, loud: 0.12, fall: 0.05 }); },
  crowd(joy) { this.puff({ freq: joy ? 1100 : 520, to: joy ? 1500 : 330, q: 0.7, loud: joy ? 0.12 + joy * 0.13 : 0.1, rise: 0.18, fall: joy ? 0.7 + joy : 0.6 }); if (joy) for (let i = 0; i < 6 + joy * 14; i++) this.puff({ freq: 1600 + Math.random() * 1400, q: 2, loud: 0.05 + Math.random() * 0.05, fall: 0.035, wait: 0.1 + Math.random() * (0.6 + joy) }); },
  tune(notes, gap = 0.11) { notes.forEach((n, i) => { this.tone({ freq: 440 * 2 ** (n / 12), loud: 0.16, fall: 0.32, wait: i * gap }); this.tone({ freq: 220 * 2 ** (n / 12), loud: 0.08, fall: 0.3, type: 'sine', wait: i * gap }); }); },
  /* A special move is switched on, and then let loose. */
  charge(mine) { [0, 5, 9, 12].forEach((n, i) => this.tone({ freq: (mine ? 520 : 300) * 2 ** (n / 12), loud: 0.13, fall: 0.18, type: mine ? 'triangle' : 'sawtooth', wait: i * 0.05 })); if (!mine) return; this.puff({ freq: 800, to: 4200, q: 1.2, loud: 0.14, rise: 0.12, fall: 0.2 }); },
  full() { this.tone({ freq: 988, loud: 0.1, fall: 0.18, type: 'sine' }); this.tone({ freq: 1319, loud: 0.1, fall: 0.3, type: 'sine', wait: 0.08 }); },
  unleash(animal) {
    if (animal === 'elephant' || animal === 'panda' || animal === 'kangaroo') { this.tone({ freq: 120, to: 38, loud: 0.8, fall: 0.5, type: 'sine' }); this.puff({ freq: 260, to: 70, type: 'lowpass', loud: 0.9, fall: 0.4 }); }
    if (animal === 'frog') { this.tone({ freq: 240, to: 980, loud: 0.3, fall: 0.09, type: 'sine' }); this.puff({ freq: 1500, q: 3, loud: 0.3, fall: 0.05, wait: 0.07 }); }
    if (animal === 'fox') this.tone({ freq: 500, to: 1500, loud: 0.2, fall: 0.28, type: 'sine' });
    if (animal === 'penguin') [0, 4, 11, 16].forEach((n, i) => this.tone({ freq: 1400 * 2 ** (n / 12), loud: 0.07, fall: 0.4, type: 'sine', wait: i * 0.045 }));
    if (animal === 'cheetah') this.tone({ freq: 700, to: 160, loud: 0.18, fall: 0.5, type: 'sawtooth' });
    if (animal === 'flamingo') this.tone({ freq: 260, to: 780, loud: 0.16, fall: 0.35 });
  },
  /* Quiet waves, wind or rain behind a match; an empty name stops them. */
  place(id) {
    if (!this.on || !this.ctx) id = ''; if (id === this.where) return; this.where = id; const c = this.ctx;
    if (this.air) { const a = this.air; this.air = null; a.g.gain.cancelScheduledValues(c.currentTime); a.g.gain.setTargetAtTime(0, c.currentTime, 0.12); a.all.forEach(n => n.stop(c.currentTime + 0.8)); }
    const [freq, loud, sway, often] = { beach: [620, 0.075, 0.055, 0.13], snow: [420, 0.05, 0.03, 0.2], jungle: [3600, 0.035, 0.006, 0.4] }[id] || []; if (!freq) return;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator(), d = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = id === 'jungle' ? 'highpass' : 'lowpass'; f.frequency.value = freq; g.gain.value = loud; o.frequency.value = often; d.gain.value = sway;
    o.connect(d).connect(g.gain); s.connect(f).connect(g).connect(this.out); s.start(); o.start(); this.air = { g, all: [s, o] };
  },
  tick() { this.tone({ freq: 660, to: 880, loud: 0.07, fall: 0.06, type: 'sine' }); },
};

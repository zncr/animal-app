// All sound is made here from noise and simple tones, so there is nothing to download.
export function createSound() {
  let ac = null, out, on = true, bed = {}, beat = 0;
  const gain = (v, to) => { const n = ac.createGain(); n.gain.value = v; n.connect(to); return n; };
  function hiss(kind, freq, to) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = bed.noise; s.loop = true; f.type = kind; f.frequency.value = freq; s.connect(f); f.connect(to); s.start(); return f; }
  // Browsers only allow sound after a tap, so this runs on the first one.
  function wake() {
    if (ac || !on) { ac?.resume?.(); return; } const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return; ac = new AC(); out = gain(.5, ac.destination);
    bed.noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = bed.noise.getChannelData(0); let b = 0; for (let k = 0; k < d.length; k++) { b = b * .97 + (Math.random() * 2 - 1) * .1; d[k] = b * 2.2; }
    bed.wind = gain(0, out); bed.air = hiss('lowpass', 420, bed.wind); bed.rig = gain(0, out); hiss('bandpass', 95, bed.rig); const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 41; const f = ac.createBiquadFilter(); f.frequency.value = 160; o.connect(f); f.connect(gain(.25, bed.rig)); o.start();
  }
  const ease = (p, v, t = .8) => p.setTargetAtTime(v, ac.currentTime, t);
  function tone(freq, at, long, v, type = 'sine') { const o = ac.createOscillator(), a = gain(0, out), t = ac.currentTime + at; o.type = type; o.frequency.value = freq; o.connect(a); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + .02); a.gain.exponentialRampToValueAtTime(.0001, t + long); o.start(t); o.stop(t + long + .05); }
  function rumble(v, long) { const a = gain(0, out), s = ac.createBufferSource(), f = ac.createBiquadFilter(), t = ac.currentTime; s.buffer = bed.noise; f.frequency.value = 90; s.connect(f); f.connect(a); a.gain.linearRampToValueAtTime(v, t + .3); a.gain.exponentialRampToValueAtTime(.0001, t + long); s.start(t); s.stop(t + long); }
  const PLAY = { good() { tone(523, 0, .35, .1); tone(784, .11, .5, .09); }, bad() { rumble(.9, 2.2); tone(147, 0, .7, .13, 'triangle'); tone(139, .16, .9, .11, 'triangle'); }, alarm() { for (let k = 0; k < 3; k++) { tone(620, k * .34, .15, .1, 'square'); tone(465, k * .34 + .17, .15, .1, 'square'); } }, boom() { rumble(2.2, 3.5); } };
  return {
    // The grind of the bit while you drill: rougher and lower in harder rock.
    rig(v, hard = 1) { if (!ac) return; ease(bed.rig.gain, on ? v * Math.min(.95, .3 + hard * .16) : 0, .07); },
    wake, play(kind) { if (ac && on) PLAY[kind]?.(); },
    set(v) { on = v; if (ac) ease(out.gain, on ? .5 : 0, .1); },
    // far: how high the camera is. rigs, pumps: how many work near what you look at. Called about twice a second.
    update({ far, rigs, pumps, running, hidden }) {
      if (!ac) return; ease(out.gain, on && !hidden ? .5 : 0, .3); if (!Number.isFinite(far)) far = 90; const near = Math.max(0, 1 - far / 90); ease(bed.wind.gain, .1 + Math.min(.25, far / 700)); ease(bed.air.frequency, 330 + Math.sin(ac.currentTime / 5) * 130, 2); ease(bed.rig.gain, running && rigs ? .3 * near : 0);
      if (running && pumps && near > .2 && on && ac.currentTime > beat) { beat = ac.currentTime + 1.6; tone(68, 0, .3, .12 * near, 'triangle'); tone(52, .7, .35, .1 * near, 'triangle'); }
    },
  };
}

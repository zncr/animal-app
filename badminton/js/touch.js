/* Fingers on the court. A tap counts as soon as the finger has rested for a moment, without waiting for
 * it to lift; a quick flick upwards is a jump; a finger kept down and moved goes on steering. A flick
 * that began too slowly will have counted as a tap, so `jump` is told to take that back. Each finger is
 * followed on its own, so two thumbs work. */
globalThis.BM = globalThis.BM || {};
BM.touch = (el, { tap, drag, jump }) => {
  const REST = 65, STILL = 12, FLICK = 26, down = new Map();
  const at = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const fire = f => { if (f.done) return; f.done = 'tap'; tap(f.x, f.y); };
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); const [x, y] = at(e), f = { x, y, px: x, py: y, from: e.timeStamp, done: '' };
    f.timer = setTimeout(() => { if (Math.hypot(f.px - x, f.py - y) < STILL) fire(f); }, REST);
    down.set(e.pointerId, f); try { el.setPointerCapture(e.pointerId); } catch {}
  });
  el.addEventListener('pointermove', e => {
    const f = down.get(e.pointerId); if (!f) return;
    [f.px, f.py] = at(e); const up = f.y - f.py, across = Math.abs(f.px - f.x), age = e.timeStamp - f.from;
    if (f.done !== 'jump' && age < 320 && up > FLICK && up > across) { const tapped = f.done === 'tap'; f.done = 'jump'; clearTimeout(f.timer); jump(tapped); }
    else if (f.done !== 'jump' && age >= 320 && Math.hypot(up, across) > STILL) { fire(f); drag(f.px, f.py); }
  });
  el.addEventListener('pointerup', e => {
    const f = down.get(e.pointerId); if (!f) return;
    clearTimeout(f.timer); down.delete(e.pointerId); if (Math.hypot(f.px - f.x, f.py - f.y) < FLICK) fire(f);
  });
  el.addEventListener('pointercancel', e => { const f = down.get(e.pointerId); if (f) clearTimeout(f.timer); down.delete(e.pointerId); });
  for (const n of ['touchstart', 'touchmove', 'contextmenu']) el.addEventListener(n, e => e.preventDefault(), { passive: false });
};

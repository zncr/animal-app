/* Fingers on the court. A tap runs and a swipe hits. A tap counts as soon as the finger has rested for a
 * moment, without waiting for it to lift. A swipe counts as soon as the finger has moved far enough, at any
 * speed; if it began slowly enough to count as a tap first, `swipe` is told to take that back. Each finger
 * is followed on its own, so two thumbs, or two people, work. Where `patient(x, y)` says so, a tap waits for
 * the finger to lift. */
globalThis.BM = globalThis.BM || {};
BM.touch = (el, { tap, swipe, patient = () => false }) => {
  const REST = 80, STILL = 9, FAR = 26, down = new Map();
  const at = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const fire = f => { if (f.done) return; f.done = 'tap'; tap(f.x, f.y); };
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); const [x, y] = at(e), f = { x, y, px: x, py: y, done: '' };
    f.timer = setTimeout(() => { if (Math.hypot(f.px - x, f.py - y) < STILL && !patient(x, y)) fire(f); }, REST);
    down.set(e.pointerId, f); try { el.setPointerCapture(e.pointerId); } catch {}
  });
  el.addEventListener('pointermove', e => {
    const f = down.get(e.pointerId); if (!f) return; [f.px, f.py] = at(e); const dx = f.px - f.x, dy = f.py - f.y;
    if (f.done !== 'swipe' && Math.hypot(dx, dy) > FAR) { const tapped = f.done === 'tap'; f.done = 'swipe'; clearTimeout(f.timer); swipe(dx, dy, tapped, f.x, f.y); }
  });
  el.addEventListener('pointerup', e => { const f = down.get(e.pointerId); if (!f) return; clearTimeout(f.timer); down.delete(e.pointerId); fire(f); });
  el.addEventListener('pointercancel', e => { const f = down.get(e.pointerId); if (f) clearTimeout(f.timer); down.delete(e.pointerId); });
  for (const n of ['touchstart', 'touchmove', 'contextmenu']) el.addEventListener(n, e => e.preventDefault(), { passive: false });
};
/* Which kind of swipe it was, and whether it leaned left or right. */
BM.swipeWay = (dx, dy) => {
  const wide = Math.abs(dx), tall = Math.abs(dy);
  return tall >= wide * 0.8 ? { way: dy < 0 ? 'up' : 'down', lean: wide > tall * 0.4 ? Math.sign(dx) : 0 } : { way: 'side', lean: Math.sign(dx) };
};

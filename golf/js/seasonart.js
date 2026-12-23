/* The look of the summer evening: lanterns by the tees and the clubhouse, and a barbecue. Also its lines on the Events page. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    P = GT.panels,
    { V, A, btn, inDays } = P.parts,
    TAU = Math.PI * 2;
  const COLS = ['#ffcf5a', '#ff8f5a', '#ff7fa0', '#8fe0c0'];
  let at = '',
    spots = [],
    grill = null;
  function places(W) {
    const key = `${W.id}.${W.rev}.${W.holes.length}`;
    if (key === at) return;
    at = key;
    spots = [];
    for (const h of W.holes) for (const [x, y] of [[-0.9, -0.7], [0.9, 0.7]]) spots.push({ x: h.tee.x + x, y: h.tee.y + y });
    const b = W.builds.find(q => q.type === 'club');
    grill = null;
    if (!b) return;
    const [w, d] = GT.footprint(b);
    for (let i = 0; i <= 4; i++) spots.push({ x: b.x - 0.7 + ((w + 1.4) * i) / 4, y: b.y + d + 1.5 }, { x: b.x + w + 1.5, y: b.y - 0.7 + ((d + 1.4) * i) / 4 });
    grill = { x: b.x + w + 0.8, y: b.y + d + 0.8 };
    const free = p => GT.inside(p.x, p.y) && !W.b[GT.at(p.x, p.y)] && !W.o[GT.at(p.x, p.y)] && GT.surfAt(W, p.x, p.y) !== GT.SURF.WATER;
    spots = spots.filter(free);
    if (!free(grill)) grill = null;
  }
  const on = () => GT.W && GT.summerNight(GT.W) && !(GT.play && GT.play.on);
  const seen = (q, vw) => q.x > -40 && q.y > -40 && q.x < vw.w + 40 && q.y < vw.h + 60;
  function ground(c, vw) {
    if (!on()) return;
    places(GT.W);
    const z = vw.z,
      lit = GT.S.tod > 16.5;
    spots.forEach((p, i) => {
      const q = GT.toScreen(p.x, p.y);
      if (!seen(q, vw)) return;
      c.fillStyle = 'rgba(18,34,78,.2)';
      c.beginPath();
      c.ellipse(q.x + 3 * z, q.y, 6 * z, 2.6 * z, 0, 0, TAU);
      c.fill();
      c.strokeStyle = '#4a3a2c';
      c.lineWidth = 2.2 * z;
      c.beginPath();
      c.moveTo(q.x, q.y);
      c.lineTo(q.x, q.y - 24 * z);
      c.stroke();
      c.fillStyle = COLS[i % 4];
      c.strokeStyle = '#2b2f3a';
      c.lineWidth = Math.max(0.6, 1.2 * z);
      c.beginPath();
      c.ellipse(q.x, q.y - 27 * z, 5 * z, 6.2 * z, 0, 0, TAU);
      c.fill();
      c.stroke();
      if (!lit) return;
      c.fillStyle = 'rgba(255,255,255,.7)';
      c.beginPath();
      c.ellipse(q.x, q.y - 26 * z, 2.2 * z, 3.2 * z, 0, 0, TAU);
      c.fill();
    });
    if (!grill) return;
    const q = GT.toScreen(grill.x, grill.y);
    if (!seen(q, vw)) return;
    c.strokeStyle = '#33343c';
    c.lineWidth = 2 * z;
    for (const s of [-7, 0, 7]) {
      c.beginPath();
      c.moveTo(q.x + s * 0.5 * z, q.y - 12 * z);
      c.lineTo(q.x + s * z, q.y);
      c.stroke();
    }
    c.fillStyle = '#33343c';
    c.beginPath();
    c.ellipse(q.x, q.y - 13 * z, 12 * z, 7 * z, 0, 0, Math.PI);
    c.fill();
    c.fillStyle = lit ? '#ff7a3d' : '#5a5c66';
    c.beginPath();
    c.ellipse(q.x, q.y - 13 * z, 12 * z, 4.4 * z, 0, 0, TAU);
    c.fill();
    c.fillStyle = '#8a4a2c';
    for (const s of [-5, 0, 5]) c.fillRect(q.x + (s - 1.5) * z, q.y - 15 * z, 3 * z, 4 * z);
    if (!lit) return;
    const t = performance.now() / 1000;
    for (let i = 0; i < 4; i++) {
      const k = (t * 0.35 + i / 4) % 1;
      c.fillStyle = `rgba(235,238,245,${(0.4 * (1 - k)).toFixed(2)})`;
      c.beginPath();
      c.arc(q.x + Math.sin(k * 5 + i) * 6 * z, q.y - (18 + k * 46) * z, (4 + k * 9) * z, 0, TAU);
      c.fill();
    }
  }
  // Pools of warm light once it gets dark.
  function top(c, vw) {
    const a = Math.min(1, (GT.S ? GT.S.tod - 18.8 : 0) / 1.2);
    if (a <= 0 || !on()) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const p of spots) {
      const q = GT.toScreen(p.x, p.y);
      if (!seen(q, vw)) continue;
      const r = 40 * vw.z,
        y = q.y - 20 * vw.z,
        g = c.createRadialGradient(q.x, y, 0, q.x, y, r);
      g.addColorStop(0, `rgba(255,190,90,${(0.26 * a).toFixed(2)})`);
      g.addColorStop(1, 'rgba(255,150,60,0)');
      c.fillStyle = g;
      c.fillRect(q.x - r, y - r, r * 2, r * 2);
    }
    c.restore();
  }
  GT.hooks.ground.push(ground);
  GT.hooks.top.push(top);

  const was = V.events.main;
  V.events.main = function () {
    const W = GT.W,
      B = GT.summer(W),
      last = B.done[0],
      due = !B.off && B.day >= GT.S.day;
    return `${was.apply(this, arguments)}<section><h3>Summer evening golf</h3><p>${B.off ? 'You have called it off.' : due ? `<b>${GT.dateText(B.day)}, ${inDays(B.day)}.</b> ` : 'Once a year, at midsummer. '}${B.off ? '' : 'Lanterns, a barbecue and late tee times. It costs nothing and needs nothing from you.'}${last ? ` Last time ${last.came} people came.` : ''}</p><div class="wrap">${btn('summer', B.off ? 'on' : 'off', B.off ? 'Hold it every year' : 'Do not hold it', 'small')}</div></section>`;
  };
  A.summer = v => GT.summerSet(GT.W, v === 'on');
})();

/* The eight players, built from simple shapes. They look along +z; `poses` in show.js moves the parts. */
{
  const BM = globalThis.BM, T = THREE;
  const paint = (color, more = {}) => new T.MeshStandardMaterial({ color, roughness: 0.72, ...more });
  const ink = paint('#1b1518', { roughness: 0.25 }), white = paint('#fffaf0'), shine = new T.MeshBasicMaterial({ color: '#ffffff' });
  const cork = paint('#c98f55'), grip = paint('#2a2024'), steel = paint('#e9edf0', { roughness: 0.3, metalness: 0.3 });

  const put = (parent, geometry, material, x = 0, y = 0, z = 0, turn) => {
    const m = new T.Mesh(geometry, material); m.position.set(x, y, z); if (turn) m.rotation.set(...turn); parent.add(m); return m;
  };
  const ball = (x, y = x, z = x, n = 26) => new T.SphereGeometry(1, n, Math.round(n * 0.7)).scale(x, y, z);
  const curve = pts => new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)));
  /* A tube along a line whose thickness changes on the way. */
  const tube = (pts, thick, seg = 22, round = 12) => {
    const line = curve(pts), g = new T.TubeGeometry(line, seg, 1, round), at = g.attributes.position, v = new T.Vector3(), c = new T.Vector3();
    for (let i = 0; i <= seg; i++) {
      line.getPointAt(i / seg, c); const r = thick(i / seg);
      for (let j = 0; j <= round; j++) { const k = i * (round + 1) + j; v.fromBufferAttribute(at, k).sub(c).multiplyScalar(r).add(c); at.setXYZ(k, v.x, v.y, v.z); }
    }
    g.computeVertexNormals(); return g;
  };
  const swell = (a, b, c) => t => (t < 0.5 ? a + (b - a) * Math.sin(t * Math.PI) : c + (b - c) * Math.sin(t * Math.PI));
  /* A limb from the origin along y, rounded at both ends. */
  const limb = (a, b, length) => {
    const pts = []; const s = Math.sign(length), L = Math.abs(length);
    for (let i = 0; i <= 5; i++) { const t = -Math.PI / 2 + i / 5 * Math.PI / 2; pts.push([Math.cos(t) * a, Math.sin(t) * a]); }
    for (let i = 0; i <= 5; i++) { const t = i / 5 * Math.PI / 2; pts.push([Math.cos(t) * b, L + Math.sin(t) * b]); }
    const g = new T.LatheGeometry(pts.map(p => new T.Vector2(Math.max(0.0001, p[0]), p[1])), 16);
    return s < 0 ? g.rotateX(Math.PI) : g;
  };

  /* Pictures drawn in code, painted again once the lettering has loaded. */
  const repaint = [];
  BM.picture = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    const go = () => { const g = c.getContext('2d'); g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; };
    go(); repaint.push(go); return t;
  };
  BM.lettering = () => repaint.forEach(f => f());

  const spots = BM.picture(512, 256, (g, w, h) => {
    const r = BM.random(9); g.fillStyle = '#f0b24a'; g.fillRect(0, 0, w, h); g.fillStyle = '#3c2413';
    for (let y = 10; y < h; y += 21) for (let x = (y % 42 ? 0 : 13); x < w; x += 27) { g.beginPath(); g.ellipse(x + r() * 9, y + r() * 9, 4 + r() * 2.6, 3.4 + r() * 2, r() * 3, 0, 7); g.fill(); }
  });

  /* Joins the shapes of each moving part that share a material, so a player costs few draw calls. */
  const weld = group => {
    for (const child of [...group.children]) if (child.isGroup) weld(child);
    const by = new Map();
    for (const m of group.children) if (m.isMesh && !m.userData.loose) by.set(m.material, [...(by.get(m.material) || []), m]);
    for (const [material, list] of by) {
      const pos = [], nor = [], uv = [], index = []; let base = 0;
      for (const m of list) {
        m.updateMatrix(); const g = m.geometry.clone().applyMatrix4(m.matrix), n = g.attributes.position.count;
        pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array);
        const flip = m.matrix.determinant() < 0, ix = g.index ? [...g.index.array] : [...Array(n).keys()];
        for (let i = 0; i < ix.length; i += 3) index.push(base + ix[i], base + ix[i + (flip ? 2 : 1)], base + ix[i + (flip ? 1 : 2)]);
        base += n; group.remove(m);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(index);
      const m = new T.Mesh(g, material); m.castShadow = !material.transparent; group.add(m);
    }
  };
  BM.weld = weld; BM.shapes = { put, ball, tube, limb, paint, swell };

  const both = f => { f(1); f(-1); };
  const eyes = (head, x, y, z, r, tilt = 0) => both(s => {
    put(head, ball(r * 0.82, r, r * 0.5), ink, s * x, y, z, [0, s * 0.35, s * tilt]);
    put(head, ball(r * 0.3), shine, s * x + r * 0.25, y + r * 0.42, z + r * 0.42);
  });
  const smile = (head, w, y, z, mat = ink) => put(head, tube([[-w, y + w * 0.35, z - w * 0.35], [0, y - w * 0.15, z], [w, y + w * 0.35, z - w * 0.35]], () => 0.008, 12, 6), mat);

  /* Each animal: its colours, its build, and what makes its head and tail its own. */
  const KINDS = {
    fox: { fur: '#ea7426', sock: '#3a2320', size: 0.27,
      head(h, m) {
        put(h, ball(0.29, 0.25, 0.26), m.fur); put(h, ball(0.24, 0.15, 0.23), white, 0, -0.09, 0.05);
        put(h, tube([[0, -0.05, 0.16], [0, -0.075, 0.3], [0, -0.08, 0.39]], t => 0.12 - 0.085 * t), white); put(h, tube([[0, 0.0, 0.17], [0, -0.03, 0.3], [0, -0.05, 0.385]], t => 0.085 - 0.055 * t), m.fur);
        put(h, ball(0.043, 0.036, 0.036), ink, 0, -0.055, 0.4); eyes(h, 0.125, 0.035, 0.225, 0.045); smile(h, 0.05, -0.13, 0.34);
        both(s => { put(h, new T.ConeGeometry(0.1, 0.25, 20).scale(1, 1, 0.55), m.fur, s * 0.17, 0.27, -0.01, [0, 0, -s * 0.28]); put(h, new T.ConeGeometry(0.06, 0.16, 16).scale(1, 1, 0.5), m.sock, s * 0.165, 0.245, 0.03, [0, 0, -s * 0.28]); });
      },
      tail(t, m) { put(t, tube([[0, 0, 0], [0, -0.03, -0.2], [0, 0.1, -0.42], [0, 0.32, -0.5]], swell(0.04, 0.125, 0.09)), m.fur); put(t, ball(0.095, 0.14, 0.095), white, 0, 0.36, -0.51); } },
    panda: { fur: '#fbf6ea', limb: '#241d22', sock: '#241d22', size: 0.3, girth: 0.3,
      head(h, m) {
        put(h, ball(0.32, 0.285, 0.29), m.fur); both(s => { put(h, ball(0.1, 0.1, 0.06), m.limb, s * 0.225, 0.235, -0.02); put(h, ball(0.08, 0.1, 0.05), m.limb, s * 0.125, 0.015, 0.235, [0, s * 0.4, s * 0.5]); });
        put(h, ball(0.11, 0.08, 0.08), white, 0, -0.095, 0.25); put(h, ball(0.04, 0.028, 0.028), ink, 0, -0.06, 0.325); smile(h, 0.045, -0.125, 0.315);
        both(s => { put(h, ball(0.03, 0.036, 0.02), white, s * 0.12, 0.03, 0.275); put(h, ball(0.022, 0.028, 0.02), ink, s * 0.12, 0.028, 0.284); put(h, ball(0.009), shine, s * 0.12 + 0.01, 0.042, 0.302); });
      },
      tail(t, m) { put(t, ball(0.09), m.fur, 0, 0, -0.05); } },
    kangaroo: { fur: '#b8794a', size: 0.23, foot: 0.24, leg: 0.4,
      head(h, m) {
        put(h, ball(0.2, 0.22, 0.22), m.fur, 0, 0.02, 0); put(h, tube([[0, -0.02, 0.08], [0, -0.05, 0.24], [0, -0.075, 0.36]], t => 0.15 - 0.055 * t), m.fur); put(h, ball(0.092, 0.075, 0.07), m.pale, 0, -0.09, 0.35);
        put(h, ball(0.05, 0.034, 0.034), ink, 0, -0.035, 0.415); eyes(h, 0.13, 0.055, 0.165, 0.045); smile(h, 0.05, -0.115, 0.415);
        both(s => { put(h, ball(0.065, 0.2, 0.035), m.fur, s * 0.13, 0.36, -0.03, [0, 0, -s * 0.2]); put(h, ball(0.04, 0.15, 0.025), m.pink, s * 0.13, 0.355, -0.008, [0, 0, -s * 0.2]); });
      }, pale: '#e8c9a0',
      tail(t, m) { put(t, tube([[0, 0, 0.03], [0, -0.16, -0.18], [0, -0.32, -0.42], [0, -0.31, -0.74]], x => 0.115 - 0.08 * x), m.fur); } },
    cheetah: { fur: '#f0b24a', map: true, size: 0.25, girth: 0.22,
      head(h, m) {
        put(h, ball(0.255, 0.235, 0.24), m.fur); both(s => { put(h, ball(0.075, 0.062, 0.07), white, s * 0.05, -0.095, 0.21); put(h, ball(0.075, 0.075, 0.035), m.fur, s * 0.185, 0.19, -0.02); put(h, ball(0.045, 0.045, 0.02), ink, s * 0.185, 0.185, 0.012);
          put(h, tube([[s * 0.075, 0.0, 0.232], [s * 0.066, -0.06, 0.252], [s * 0.1, -0.13, 0.225]], () => 0.013, 10, 6), ink); });
        put(h, ball(0.07, 0.05, 0.05), white, 0, -0.145, 0.18); put(h, ball(0.038, 0.028, 0.028), ink, 0, -0.05, 0.275); eyes(h, 0.105, 0.045, 0.205, 0.046);
      },
      tail(t, m) { put(t, tube([[0, 0, 0], [0, -0.1, -0.2], [0, 0.0, -0.42], [0, 0.25, -0.52], [0, 0.42, -0.45]], () => 0.036), m.fur); put(t, ball(0.045, 0.07, 0.045), ink, 0, 0.43, -0.445); } },
    penguin: { fur: '#263043', limb: '#263043', size: 0.27, girth: 0.29, foot: 0.17, shoe: '#f2932c', leg: 0.24, flipper: true,
      head(h, m) {
        put(h, ball(0.27, 0.27, 0.26), m.fur); both(s => put(h, ball(0.125, 0.15, 0.09), white, s * 0.085, -0.01, 0.175)); put(h, ball(0.16, 0.09, 0.08), white, 0, -0.12, 0.175);
        put(h, new T.ConeGeometry(0.065, 0.17, 18).scale(1.15, 1, 0.7), m.shoe, 0, -0.045, 0.32, [Math.PI / 2, 0, 0]); eyes(h, 0.1, 0.045, 0.25, 0.04);
        both(s => put(h, tube([[s * 0.1, 0.16, 0.2], [s * 0.21, 0.23, 0.08], [s * 0.33, 0.2, -0.08]], t => 0.026 * (1 - t) + 0.004, 12, 8), m.crest));
      }, crest: '#ffc72e',
      tail(t, m) { put(t, new T.ConeGeometry(0.08, 0.2, 14).scale(1, 1, 0.5), m.fur, 0, -0.08, -0.06, [-2.2, 0, 0]); } },
    elephant: { fur: '#8c97a8', size: 0.3, girth: 0.33, limbR: 0.085,
      head(h, m) {
        put(h, ball(0.28, 0.27, 0.27), m.fur); both(s => { put(h, ball(0.24, 0.27, 0.035), m.fur, s * 0.4, 0.02, -0.07, [0, -s * 0.35, 0]); put(h, ball(0.18, 0.21, 0.025), m.pink, s * 0.4, 0.01, -0.045, [0, -s * 0.35, 0]);
          put(h, tube([[s * 0.11, -0.13, 0.2], [s * 0.14, -0.21, 0.29], [s * 0.13, -0.2, 0.37]], t => 0.026 * (1 - t) + 0.006, 12, 8), white); });
        put(h, tube([[0, -0.03, 0.19], [0, -0.1, 0.36], [0, -0.27, 0.41], [0, -0.38, 0.5], [0, -0.31, 0.6]], t => 0.095 - 0.05 * t), m.fur); eyes(h, 0.125, 0.045, 0.23, 0.04);
        put(h, tube([[0, 0.25, 0], [0.02, 0.34, 0.01], [0.06, 0.38, 0.03]], t => 0.03 * (1 - t) + 0.004, 8, 8), ink);
      },
      tail(t, m) { put(t, tube([[0, 0.05, 0.02], [0, -0.05, -0.1], [0, -0.22, -0.13]], () => 0.018, 12, 8), m.fur); put(t, ball(0.035, 0.05, 0.035), ink, 0, -0.24, -0.13); } },
    flamingo: { fur: '#fb7f97', limb: '#f59bab', size: 0.15, girth: 0.21, leg: 0.6, limbR: 0.032, torso: 0.4, shoe: '#e8536f', neck: 0.42, foot: 0.13,
      head(h, m) {
        put(h, tube([[0, -0.52, -0.02], [0, -0.38, 0.07], [0, -0.22, 0.02], [0, -0.1, -0.05], [0, 0.0, 0.0]], t => 0.075 - 0.025 * t), m.fur); put(h, ball(0.125, 0.12, 0.14), m.fur, 0, 0.02, 0.03);
        put(h, tube([[0, 0.0, 0.12], [0, -0.02, 0.23], [0, -0.09, 0.3]], t => 0.062 - 0.025 * t), white); put(h, tube([[0, -0.055, 0.275], [0, -0.1, 0.305], [0, -0.16, 0.3]], t => 0.044 - 0.03 * t), ink); eyes(h, 0.088, 0.045, 0.1, 0.03);
        put(h, tube([[0, 0.12, 0], [0, 0.2, -0.05], [0, 0.22, -0.13]], t => 0.03 * (1 - t) + 0.004, 8, 8), m.fur);
      },
      tail(t, m) { for (const s of [-1, 0, 1]) put(t, ball(0.05, 0.035, 0.17), m.fur, s * 0.06, 0.02, -0.14, [0.35, s * 0.35, 0]); } },
    frog: { fur: '#5bb136', size: 0.29, girth: 0.27, leg: 0.28, foot: 0.22, shoe: '#4b9a2b',
      head(h, m) {
        put(h, ball(0.34, 0.215, 0.28), m.fur); put(h, ball(0.31, 0.13, 0.26), m.pale, 0, -0.085, 0.012);
        both(s => { put(h, ball(0.112), m.fur, s * 0.17, 0.18, 0.08); put(h, ball(0.088, 0.092, 0.06), white, s * 0.175, 0.195, 0.145); put(h, ball(0.05, 0.062, 0.03), ink, s * 0.17, 0.195, 0.192); put(h, ball(0.016), shine, s * 0.17 + 0.016, 0.22, 0.218); put(h, ball(0.012), ink, s * 0.03, 0.03, 0.275); });
        put(h, tube([[-0.24, 0.02, 0.19], [-0.12, -0.05, 0.262], [0, -0.065, 0.282], [0.12, -0.05, 0.262], [0.24, 0.02, 0.19]], () => 0.01, 20, 6), ink);
      }, pale: '#d6e8a0', tail() {} },
  };

  /* Half-width of the body from the hips (0) to the neck (1). */
  const PROFILE = new T.CatmullRomCurve3([[0.0001, 0], [0.62, 0.02], [0.93, 0.14], [1, 0.32], [0.94, 0.52], [0.78, 0.76], [0.5, 0.93], [0.0001, 1]].map(p => new T.Vector3(p[0], p[1], 0)));
  const widthAt = y => { let best = 1, d = 9; for (let i = 0; i <= 60; i++) { const p = PROFILE.getPoint(i / 60); if (Math.abs(p.y - y) < d) { d = Math.abs(p.y - y); best = p.x; } } return best; };
  const barrel = (from, to, girth, tall, grow = 0) => {
    const pts = []; for (let i = 0; i <= 50; i++) { const p = PROFILE.getPoint(i / 50); if (p.y >= from && p.y <= to) pts.push(new T.Vector2(Math.max(0.0001, p.x * girth + grow), p.y * tall)); }
    return new T.LatheGeometry(pts, 30).scale(1, 1, 0.92);
  };

  const strings = () => BM.picture(128, 160, (g, w, h) => {
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 2.5;
    for (let x = 8; x < w; x += 14) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 8; y < h; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
  let mesh;
  const racket = (frame, tint) => {
    const r = new T.Group();
    put(r, new T.CylinderGeometry(0.02, 0.023, 0.17, 10), grip, 0, 0.03, 0); put(r, new T.CylinderGeometry(0.009, 0.009, 0.25, 8), steel, 0, 0.23, 0);
    put(r, new T.TorusGeometry(0.125, 0.0135, 8, 30).scale(1, 1.2, 1), frame, 0, 0.5, 0);
    mesh = mesh || new T.MeshBasicMaterial({ map: strings(), transparent: true, side: T.DoubleSide, depthWrite: false });
    put(r, new T.CircleGeometry(0.125, 24).scale(1, 1.2, 1), tint ? new T.MeshBasicMaterial({ map: mesh.map, color: tint, transparent: true, side: T.DoubleSide, depthWrite: false }) : mesh, 0, 0.5, 0); return r;
  };
  BM.racket = color => racket(paint(color, { emissive: color, emissiveIntensity: 0.25 }), color);

  /* `team` is the kit colour, `trim` its shorts and headband, and `prizes` may hold a hat and a racket. */
  BM.animal = (id, team = '#ffd23f', trim = '#e5533d', prizes = {}) => {
    const k = KINDS[id], leg = k.leg || 0.34, tall = k.torso || 0.54, girth = k.girth || 0.25, thick = k.limbR || 0.066;
    const fur = k.map ? paint('#ffffff', { map: spots }) : paint(k.fur);
    const m = { fur, limb: k.limb ? paint(k.limb) : fur, sock: paint(k.sock || '#fffaf0'), shoe: paint(k.shoe || '#fffaf0'), pale: paint(k.pale || '#fff3df'), pink: paint('#f0a3a0'), crest: paint(k.crest || '#ffc72e'), kit: paint(team), trim: paint(trim) };
    const root = new T.Group(), body = new T.Group(), head = new T.Group(), tail = new T.Group(), legs = [], arms = [];
    root.scale.setScalar(1.2); root.add(body); body.add(head, tail);

    const belly = new T.Group(); belly.position.y = leg - 0.05; body.add(belly);
    put(belly, barrel(0, 1, girth, tall), m.fur); put(belly, barrel(0.24, 0.9, girth, tall, 0.012), m.kit); put(belly, barrel(0, 0.27, girth, tall, 0.016), m.trim);
    put(belly, new T.TorusGeometry(widthAt(0.9) * girth + 0.01, 0.014, 8, 24).rotateX(Math.PI / 2).scale(1, 1, 0.92), m.trim, 0, tall * 0.9, 0);
    // Name and number across the shoulders.
    const badge = new T.MeshStandardMaterial({ transparent: true, roughness: 0.8, map: BM.picture(256, 200, (g, w) => {
      g.fillStyle = trim; g.textAlign = 'center'; g.font = '46px "Lilita One", sans-serif'; g.fillText(BM.ANIMALS[id].name, w / 2, 50, w - 10);
      g.font = '128px "Lilita One", sans-serif'; g.fillText(Object.keys(KINDS).indexOf(id) + 1, w / 2, 172);
    }) });
    put(belly, new T.CylinderGeometry(widthAt(0.76) * girth + 0.02, widthAt(0.42) * girth + 0.02, tall * 0.36, 18, 1, true, Math.PI - 0.72, 1.44).scale(1, 1, 0.94), badge, 0, tall * 0.59, 0);

    for (const s of [1, -1]) {
      const l = new T.Group(); l.position.set(s * girth * 0.48, leg, 0); body.add(l); legs.push(l);
      put(l, limb(thick, thick * 0.85, -(leg - 0.07)), m.limb); put(l, limb(thick * 1.55 + 0.012, thick * 1.5 + 0.012, -0.075), m.trim, 0, 0.02, 0);
      if (!k.shoe) put(l, new T.CylinderGeometry(thick * 0.98, thick * 0.94, 0.1, 14), k.sock ? m.sock : white, 0, -(leg - 0.12), 0);
      const f = k.foot || 0.15; put(l, ball(0.078, 0.052, f), m.shoe, 0, -leg + 0.045, f * 0.38); if (!k.shoe) put(l, ball(0.082, 0.02, f * 1.03), m.trim, 0, -leg + 0.018, f * 0.38);
      const a = new T.Group(); a.position.set(-s * (widthAt(0.72) * girth + 0.03), leg - 0.05 + tall * 0.74, 0); body.add(a); arms.push(a);
      const long = 0.38 * (BM.ANIMALS[id].reach / 1.32), wide = k.flipper ? 1.6 : 1, r = k.limbR ? Math.max(0.045, thick * 0.9) : 0.056;
      put(a, limb(r, r * 0.92, long).scale(wide, 1, 1), m.limb); put(a, limb(r + 0.022, r + 0.03, 0.11).scale(wide, 1, 1), m.kit); put(a, new T.CylinderGeometry(r + 0.012, r + 0.012, 0.05, 14).scale(wide, 1, 1), m.trim, 0, long * 0.78, 0); put(a, ball(r * 1.25 * wide, r * 1.2, r * 1.2), m.limb, 0, long + 0.01, 0);
      if (s === 1) { const won = BM.prize('racket', prizes.racket), b = won ? BM.racket(won.color) : racket(m.trim); b.position.y = long + 0.05; a.add(b); a.userData.racket = b; }
    }
    head.position.y = leg - 0.05 + tall + (k.neck || k.size * 0.72); k.head(head, m);
    if (id !== 'flamingo') { // a headband, knotted at the back
      const at = id === 'frog' ? 0.1 : 0.12, r = k.size * (id === 'frog' ? 0.98 : 0.93); put(head, new T.TorusGeometry(r, 0.021, 8, 30).rotateX(Math.PI / 2 - 0.08).scale(id === 'frog' ? 1.08 : id === 'kangaroo' ? 0.88 : 1.02, 1.5, 0.95), m.trim, 0, at, -0.005);
      both(s => put(head, ball(0.018, 0.075, 0.012), m.trim, s * 0.035, at - 0.07, -r * 0.97, [0.3, 0, s * 0.4]));
    }
    if (prizes.hat) head.add(BM.hat(prizes.hat, id));
    tail.position.set(0, leg + 0.06, -girth * 0.82); k.tail(tail, m);
    weld(root);
    return { id, root, body, head, tail, legs, arms, height: (head.position.y + k.size) * 1.2, headY: head.position.y, hop: id === 'kangaroo' || id === 'frog' };
  };

  BM.trophy = color => {
    const g = new T.Group(), metal = new T.MeshStandardMaterial({ color, metalness: 0.45, roughness: 0.22, emissive: color, emissiveIntensity: 0.16 }), base = paint('#3b0f24', { roughness: 0.4 });
    const pts = [[0.001, 0.3], [0.07, 0.3], [0.05, 0.35], [0.032, 0.42], [0.032, 0.5], [0.06, 0.55], [0.17, 0.63], [0.235, 0.78], [0.25, 0.98], [0.27, 1.02], [0.25, 1.02], [0.22, 0.8], [0.12, 0.66], [0.001, 0.64]];
    put(g, new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 36), metal); put(g, new T.CylinderGeometry(0.13, 0.17, 0.12, 28), metal, 0, 0.25, 0); put(g, new T.CylinderGeometry(0.2, 0.23, 0.2, 28), base, 0, 0.1, 0);
    both(s => put(g, tube([[s * 0.235, 0.95, 0], [s * 0.38, 0.93, 0], [s * 0.37, 0.75, 0], [s * 0.19, 0.68, 0]], () => 0.022, 20, 8), metal)); put(g, ball(0.075, 0.075, 0.02), white, 0, 0.86, 0.235);
    metal.side = T.DoubleSide; weld(g); return g;
  };

  /* Cork and sixteen feathers, about three times life size so that it can be seen. Cork points along +y. */
  BM.birdie = () => {
    const g = new T.Group(), skirt = BM.picture(256, 64, (c, w, h) => {
      c.fillStyle = '#fff'; for (let i = 0; i < 16; i++) { const x = i * 16; c.beginPath(); c.moveTo(x + 5, h); c.lineTo(x + 0.5, 6); c.quadraticCurveTo(x + 8, -4, x + 15.5, 6); c.lineTo(x + 11, h); c.fill(); }
      c.fillStyle = '#e5533d'; c.fillRect(0, h * 0.66, w, 4);
    });
    put(g, new T.CylinderGeometry(0.042, 0.105, 0.19, 24, 1, true).rotateX(0), new T.MeshBasicMaterial({ map: skirt, transparent: true, alphaTest: 0.3, side: T.DoubleSide, color: '#ffffff' }), 0, -0.06, 0);
    skirt.flipY = false; put(g, ball(0.045, 0.05, 0.045), new T.MeshBasicMaterial({ color: '#f4c787' }), 0, 0.06, 0); put(g, new T.CylinderGeometry(0.046, 0.046, 0.018, 18), new T.MeshBasicMaterial({ color: '#e5533d' }), 0, 0.045, 0); return g;
  };
}

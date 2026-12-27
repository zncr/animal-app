/* The scenery: a sports hall, a beach, a snow court and a jungle. Each builder returns its shapes, where the
 * crowd sits, and `move`, which keeps waves, snow, rain and flags going. */
{
  const BM = globalThis.BM, T = THREE, C = BM.COURT, { put, ball, tube, paint } = BM.shapes;

  BM.LOOKS = {
    hall: { mat: '#1b8a5f', out: '#ff6b57', fence: 'pads' }, // the rest comes with the cup
    beach: { fence: 'stripes', mat: '#17688f', out: '#ff7a5c', floor: '#e0ae5c', wall: '#8fdcea', board: '#fff3df', letters: '#b8452c', glow: '#fff0cf', sky: ['#2f9fd8', '#7fd3ec', '#d8f3ee', '#ffe9c4'], sun: '#fff0c9', hard: 2.7, soft: 1.55 },
    snow: { fence: 'ice', mat: '#4650a0', out: '#ff7a5c', floor: '#94add9', wall: '#8c9fd6', board: '#f4f8ff', letters: '#33408c', glow: '#e4ecff', sky: ['#2b3a86', '#6474c4', '#c79ad0', '#ffc9b8'], sun: '#ffe2d0', hard: 2, soft: 1.75 },
    jungle: { fence: 'logs', mat: '#a4552c', out: '#fff3df', floor: '#41683a', wall: '#173a2e', board: '#f3e3b0', letters: '#254a2c', glow: '#e2f5d0', sky: ['#0d2a25', '#1b4a38', '#3f7a4c'], sun: '#f6ffd9', hard: 2.1, soft: 1.55 },
  };

  const seatsAt = (seed, rows) => { // each row: x, y, z, turn, length, spacing
    const r = BM.random(seed), out = [];
    for (const [x, y, z, turn, long, gap = 0.72] of rows) for (let i = -long / 2; i <= long / 2; i += gap) if (r() < 0.9) { const at = i + r() * 0.14; out.push({ x: x + Math.cos(turn) * at, y, z: z - Math.sin(turn) * at, turn, beat: r() * 6.3, size: 0.85 + r() * 0.4 }); }
    return out;
  };
  const LEFT = Math.PI / 2, RIGHT = -Math.PI / 2; // facing the court from either side
  const glow = (color, more) => new T.MeshBasicMaterial({ color, ...more }), flat = (w, d) => new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  const shaded = group => { group.traverse(o => { if (o.isMesh) o.castShadow = Math.abs(o.position.x) < 7; }); return group; };

  /* A long leaf from the origin, arching up and then over. */
  const leaf = (long, wide, rise, droop) => {
    const g = new T.PlaneGeometry(1, 1, 2, 9), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, side = p.getX(i) * 2, w = wide * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.05) ** 0.75); p.setXYZ(i, side * w / 2, rise * t - droop * t * t - Math.abs(side) * w * 0.12, long * t); }
    g.computeVertexNormals(); return g;
  };
  const cloud = (group, x, y, z, s, mat) => { for (const [a, b, r] of [[0, 0, 1], [1, -0.15, 0.75], [-1, -0.1, 0.8], [0.45, 0.4, 0.7], [-1.7, -0.3, 0.45]]) put(group, ball(r * s, r * s * 0.7, r * s * 0.5, 14), mat, x + a * s, y + b * s, z); };

  /* Falling snow or rain around the court. */
  const falling = (group, n, geometry, material, speed, slant = 0) => {
    const m = new T.InstancedMesh(geometry, material, n), r = BM.random(n), at = new T.Matrix4(); m.frustumCulled = false; group.add(m);
    const bits = [...Array(n)].map(() => ({ x: (r() - 0.5) * 15, y: r() * 8, z: (r() - 0.62) * 19, v: speed * (0.7 + r() * 0.6), a: r() * 6 }));
    return (time, dt) => { bits.forEach((b, i) => { b.y -= b.v * dt; b.x += slant * b.v * dt; if (b.y < 0) { b.y += 8; b.x -= slant * 8; } m.setMatrixAt(i, at.makeTranslation(b.x + (slant ? 0 : Math.sin(time + b.a) * 0.25), b.y, b.z)); }); m.instanceMatrix.needsUpdate = true; };
  };

  BM.SCENERY = {
    hall() {
      const g = new T.Group(), steps = paint('#fff', { roughness: 1 }), wall = paint('#fff', { roughness: 1 }), rows = [];
      for (let n = 0; n < 7; n++) {
        const y = 0.75 + n * 0.62, out = n * 0.95; put(g, new T.BoxGeometry(24, 0.62, 0.95), steps, 0, y - 0.31, -10.3 - out); rows.push([0, y, -10.35 - out, 0, 22]);
        if (n < 5) for (const s of [1, -1]) { put(g, new T.BoxGeometry(0.95, 0.62, 20), steps, s * (7.7 + out), y - 0.31, -1); rows.push([s * (7.75 + out), y, -1, s > 0 ? RIGHT : LEFT, 18]); }
      }
      put(g, new T.PlaneGeometry(70, 24), wall, 0, 10, -17.2); for (const s of [1, -1]) put(g, new T.PlaneGeometry(50, 24), wall, s * 12.8, 10, 0, [0, -s * Math.PI / 2, 0]);
      BM.weld(g); return { group: g, seats: seatsAt(4, rows), tint: look => { steps.color.set(look.step); wall.color.set(look.wall); } };
    },

    beach() {
      const g = new T.Group(), still = new T.Group(), trunk = paint('#a8744a'), frond = paint('#3f9b45', { side: T.DoubleSide }), frond2 = paint('#5bb552', { side: T.DoubleSide }), nut = paint('#6b4226'), r = BM.random(8); g.add(still);
      const palm = (x, z, h, lean) => {
        const p = new T.Group(); p.position.set(x, 0, z); p.rotation.y = lean > 0 ? 0.3 : -0.3; still.add(p);
        put(p, tube([[0, 0, 0], [lean * 0.25, h * 0.4, 0], [lean * 0.65, h * 0.75, 0], [lean, h, 0]], t => 0.17 - 0.07 * t + 0.012 * Math.sin(t * 60), 40, 9), trunk);
        for (let i = 0; i < 9; i++) { const l = new T.Mesh(leaf(2 + r() * 0.5, 0.62, 0.9, 1.9 + r() * 0.5), i % 2 ? frond : frond2); l.position.set(lean, h, 0); l.rotation.y = i / 9 * 6.28 + r() * 0.3; p.add(l); }
        for (const a of [0, 2, 4]) put(p, ball(0.12, 0.12, 0.12, 10), nut, lean + Math.cos(a) * 0.15, h - 0.14, Math.sin(a) * 0.15);
      };
      palm(-5, -8.3, 4.2, 0.9); palm(5.4, -8.6, 4.8, -1); palm(-7, -2.5, 4.4, -0.7); palm(7.2, -1.2, 4, 0.7); palm(-9.5, -11, 5, 0.8); palm(9.8, -11.5, 5.2, 0.6);
      // Sunshades and towels
      const shade = (x, z, a, b) => {
        const stripes = paint('#fff', { side: T.DoubleSide, map: BM.picture(256, 8, (c, w) => { for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? a : b; c.fillRect(i * w / 12, 0, w / 12 + 1, 8); } }) });
        const u = new T.Group(); u.position.set(x, 0, z); u.rotation.z = 0.16 * Math.sign(x); still.add(u); put(u, new T.CylinderGeometry(0.03, 0.03, 2, 8), paint('#fff3df'), 0, 1, 0); put(u, new T.ConeGeometry(1.05, 0.45, 24, 1, true), stripes, 0, 2, 0); put(u, ball(0.06), paint('#fff3df'), 0, 2.25, 0);
      };
      shade(4.95, -5.3, '#e5533d', '#fff3df'); shade(-5, -4.6, '#ffd23f', '#fff3df'); shade(5.1, 2.6, '#3d9ee0', '#fff3df'); shade(-5.1, 3.4, '#fb7f97', '#fff3df');
      for (const [x, z, c, turn] of [[4.5, -3.7, '#ffd23f', 0.2], [-4.5, -6.4, '#e5533d', -0.15], [4.5, 3.9, '#fb7f97', -0.2]]) { const m = put(still, flat(0.85, 1.7), paint(c), x, 0.008, z, [0, turn, 0]); m.receiveShadow = true; }
      // Surfboards, a ball, a sandcastle, shells
      [['#e5533d', 3.4, -8.4, 0.12], ['#ffd23f', 3.95, -8.5, -0.05], ['#fff3df', -3.4, -8.5, 0.1]].forEach(([c, x, z, a]) => put(still, ball(0.26, 1.1, 0.05), paint(c, { roughness: 0.3 }), x, 0.95, z, [0, 0, a]));
      const bouncy = paint('#fff', { map: BM.picture(128, 8, (c, w) => ['#e5533d', '#fff3df', '#3d7bf0', '#fff3df', '#ffd23f', '#fff3df'].forEach((k, i) => { c.fillStyle = k; c.fillRect(i * w / 6, 0, w / 6 + 1, 8); })) }); put(still, ball(0.24), bouncy, 4.1, 0.24, -1.9, [0.5, 0, 0.6]);
      const sand = paint('#d49b47'); for (const [x, z, h] of [[0, 0, 0.42], [0.36, 0.1, 0.3], [-0.34, 0.08, 0.3], [0.05, 0.38, 0.24]]) { put(still, new T.CylinderGeometry(0.13, 0.17, h, 12), sand, 4.45 + x, h / 2, 1.1 + z); put(still, new T.ConeGeometry(0.16, 0.18, 12), sand, 4.45 + x, h + 0.09, 1.1 + z); }
      // Sea, foam, boat, island, sun and clouds
      put(still, flat(90, 40), paint('#1c9fb8', { roughness: 0.35 }), 0, 0.03, -34.5); put(still, flat(90, 6), paint('#4cc3c9', { roughness: 0.35 }), 0, 0.04, -16);
      const foam = glow('#f4fffb', { transparent: true, opacity: 0.85 }), waves = [0, 1, 2].map(n => { const s = new T.PlaneGeometry(60, 0.34, 90, 1).rotateX(-Math.PI / 2), p = s.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (0.7 + 0.5 * Math.sin(p.getX(i) * 1.3 + n)) + Math.sin(p.getX(i) * 0.8 + n * 2) * 0.22); return put(g, s, foam, 0, 0.05, -13 - n * 2); });
      put(still, ball(5, 1.7, 2, 18), paint('#4b9a5c'), -12, 0, -40); put(still, ball(3, 2.6, 2, 18), paint('#3c8751'), -14.5, 0, -41);
      const boat = new T.Group(); g.add(boat); put(boat, ball(1.3, 0.42, 0.5, 16), paint('#e5533d'), 0, 0.15, 0); put(boat, new T.CylinderGeometry(0.04, 0.04, 2.6, 6), trunk, 0, 1.4, 0); const sail = new T.Shape([new T.Vector2(0.08, 0.55), new T.Vector2(1.3, 0.6), new T.Vector2(0.08, 2.6)]); put(boat, new T.ShapeGeometry(sail), paint('#fff3df', { side: T.DoubleSide }), 0, 0, 0);
      put(still, new T.CircleGeometry(2.1, 40), glow('#ffe27a', { fog: false }), 8, 8.6, -46); const puff = glow('#ffffff', { fog: false }); cloud(still, -9, 8.2, -45, 1.7, puff); cloud(still, 1, 10.4, -45.5, 1.2, puff); cloud(still, 15, 7, -45, 1.4, puff);
      // Flags on the net posts show the wind
      const cloth = paint('#e5533d', { side: T.DoubleSide }), flags = [1, -1].map(s => { put(still, new T.CylinderGeometry(0.022, 0.022, 1, 8), paint('#fff3df'), s * C.posts, 2.05, 0); const f = put(g, new T.PlaneGeometry(0.75, 0.36, 12, 1).translate(0.375, 0, 0), cloth, s * C.posts, 2.34, 0); f.castShadow = true; return f; });
      shaded(still); BM.weld(still);
      return { group: g, seats: seatsAt(6, [[0, 0, -10, 0, 9, 0.8], [0, 0, -10.9, 0, 12, 0.85], [4.6, 0, -1.2, RIGHT, 5, 0.95], [5.6, 0, -1.6, RIGHT, 9, 0.95], [-5, 0, -1.4, LEFT, 4, 0.95], [-6, 0, -1.6, LEFT, 9, 0.95]]),
        move(time, dt, wind) {
          waves.forEach((w, i) => { w.position.z = -12.7 - i * 2 + Math.sin(time * 0.7 + i * 1.6) * 0.55; }); boat.position.set(4 + Math.sin(time * 0.07) * 9, Math.sin(time * 1.1) * 0.08, -27); boat.rotation.z = Math.sin(time * 0.9) * 0.06;
          for (const f of flags) { const p = f.geometry.attributes.position, s = Math.sign(wind) || 1, w = Math.min(1, Math.abs(wind)); f.scale.x = s * (0.55 + 0.45 * w); for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(time * (5 + w * 7) - x * 8) * 0.13 * x * (0.6 + w)); p.setY(i, (i < 13 ? 0.18 : -0.18) - x * (0.55 - w * 0.5)); } p.needsUpdate = true; }
        } };
    },

    snow() {
      const g = new T.Group(), still = new T.Group(), pine = paint('#2f6b5b'), pine2 = paint('#3b7f69'), white = paint('#f6faff'), bark = paint('#5b3d33'), r = BM.random(3); g.add(still);
      const fir = (x, z, h) => { put(still, new T.CylinderGeometry(0.1 * h / 3, 0.13 * h / 3, h * 0.25, 8), bark, x, h * 0.1, z); [0, 1, 2].forEach(i => { const w = h * (0.34 - i * 0.08), y = h * (0.32 + i * 0.24); put(still, new T.ConeGeometry(w, h * 0.4, 12), i % 2 ? pine2 : pine, x, y, z); put(still, new T.ConeGeometry(w * 0.62, h * 0.235, 12), white, x, y + h * 0.09, z); }); };
      for (const [x, z, h] of [[-4.6, -7.8, 2.6], [4.7, -7.4, 3], [-6.4, -5, 3.4], [6.5, -4.6, 3.2], [-5.4, 1.8, 2.5], [5.6, 2.4, 2.7], [-3.6, -11.8, 3.2], [3.4, -12.2, 3.6], [0.4, -13, 3], [-7.4, -11, 4], [7.6, -11.5, 4.2], [-8.6, -1, 3.6], [8.8, -0.5, 3.6]]) fir(x, z, h);
      // Drifts, a snowman, an igloo, blocks of ice
      for (const [x, z, s] of [[4.8, -5.4, 0.7], [-4.7, -4.4, 0.6], [4.7, 1.2, 0.65], [-4.9, 4.6, 0.8], [4.9, 5.4, 0.8], [0, -8.75, 1], [3, -8.7, 0.8], [-3.2, -8.7, 0.9]]) put(still, ball(s * 1.3, s * 0.32, s * 0.8, 16), white, x, 0, z);
      const man = (x, z, scarf) => { const ink = paint('#1b1518'), m = new T.Group(); m.position.set(x, 0, z); m.rotation.y = x < 0 ? 0.6 : -0.6; still.add(m); put(m, ball(0.42, 0.38, 0.4), white, 0, 0.34, 0); put(m, ball(0.3), white, 0, 0.86, 0); put(m, ball(0.22), white, 0, 1.28, 0); put(m, new T.ConeGeometry(0.045, 0.24, 10), paint('#f2832c'), 0, 1.27, 0.3, [Math.PI / 2, 0, 0]); for (const s of [1, -1]) { put(m, ball(0.028), ink, s * 0.08, 1.35, 0.195); put(m, tube([[s * 0.26, 0.92, 0], [s * 0.5, 1.05, 0.05], [s * 0.68, 1.22, 0.05]], () => 0.018, 8, 6), bark); } for (const y of [0.76, 0.9]) put(m, ball(0.03), ink, 0, y, 0.29); put(m, new T.TorusGeometry(0.2, 0.055, 8, 20).rotateX(Math.PI / 2), paint(scarf), 0, 1.09, 0); put(m, new T.CylinderGeometry(0.17, 0.17, 0.2, 16), ink, 0, 1.55, 0); put(m, new T.CylinderGeometry(0.27, 0.27, 0.03, 18), ink, 0, 1.45, 0); };
      man(4.35, -3.3, '#e5533d'); man(-4.35, -6.7, '#ffd23f');
      const brick = paint('#e8f1ff', { map: BM.picture(256, 128, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.strokeStyle = '#9db6e2'; c.lineWidth = 3; for (let y = 0; y < 6; y++) { c.beginPath(); c.moveTo(0, y * h / 6); c.lineTo(w, y * h / 6); c.stroke(); for (let x = 0; x < 12; x++) { const at = (x + (y % 2) / 2) * w / 12; c.beginPath(); c.moveTo(at, y * h / 6); c.lineTo(at, (y + 1) * h / 6); c.stroke(); } } }) });
      put(still, new T.SphereGeometry(1.15, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), brick, 5.5, 0, -10.9); put(still, new T.CylinderGeometry(0.45, 0.45, 0.8, 18, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), brick, 4.9, 0, -9.95, [0, -0.55, 0]);
      const ice = paint('#a9dcf5', { roughness: 0.1, transparent: true, opacity: 0.85 }); for (const [x, z, s] of [[-4.2, 2.3, 0.4], [-4.5, 2.75, 0.3], [4.2, 3.9, 0.36]]) put(still, new T.BoxGeometry(s, s, s), ice, x, s / 2, z, [0, r() * 2, 0]);
      // Mountains
      const rock = paint('#5667ad', { flatShading: true }), far = paint('#7f8ccb', { flatShading: true });
      for (const [x, z, w, h, m] of [[-13, -36, 10, 13, rock], [2, -40, 12, 16, far], [15, -36, 11, 12, rock], [-25, -40, 11, 13, far], [27, -40, 12, 14, far]]) { put(still, new T.ConeGeometry(w, h, 7), m, x, h / 2 - 0.4, z, [0, x, 0]); put(still, new T.ConeGeometry(w * 0.36, h * 0.36, 7), glow('#ffffff', { fog: false }), x, h * 0.82 - 0.36, z + 0.1, [0, x, 0]); }
      // Strings of lights down both sides
      const bulbs = ['#ffd23f', '#ff7a5c', '#8ff0c4', '#ff9fc0'].map(c => glow(c)), pole = paint('#33408c'), wire = glow('#33408c');
      for (const s of [1, -1]) for (let n = 0; n < 3; n++) { const a = -7.6 + n * 5, x = s * 3.95, sag = t => 2.5 - Math.sin(t * Math.PI) * 0.5; put(still, new T.CylinderGeometry(0.035, 0.045, 2.55, 8), pole, x, 1.27, a); if (n < 2) { put(still, tube([0, 0.25, 0.5, 0.75, 1].map(t => [x, sag(t), a + t * 5]), () => 0.01, 16, 4), wire); for (let i = 1; i < 9; i++) put(still, ball(0.065, 0.08, 0.065, 8), bulbs[i % 4], x, sag(i / 9) - 0.07, a + i / 9 * 5); } }
      shaded(still); BM.weld(still); const flakes = falling(g, 260, new T.SphereGeometry(0.032, 5, 4), glow('#ffffff'), 0.75);
      return { group: g, seats: seatsAt(7, [[0, 0, -9.9, 0, 7, 0.8], [0, 0.12, -10.8, 0, 7.5, 0.85], [4.9, 0, -1.3, RIGHT, 6, 0.95], [5.8, 0.1, -1, RIGHT, 6, 0.95], [-4.9, 0, -1.6, LEFT, 5, 0.95], [-5.9, 0.1, -1.6, LEFT, 5.5, 0.95]]), move: flakes };
    },

    jungle() {
      const g = new T.Group(), still = new T.Group(), greens = ['#2f8a45', '#4fa845', '#217257', '#7dbb3f'].map(c => paint(c, { side: T.DoubleSide })), bark = paint('#5a4030'), moss = paint('#4c7d3b'), stone = paint('#8d9381', { flatShading: true }), r = BM.random(12); g.add(still);
      const bush = (x, z, s, n = 9) => { for (let i = 0; i < n; i++) { const l = new T.Mesh(leaf(s * (0.8 + r() * 0.5), s * 0.42, s * (0.9 + r() * 0.7), s * (0.9 + r() * 0.5)), greens[Math.floor(r() * 4)]); l.position.set(x, 0, z); l.rotation.y = i / n * 6.28 + r() * 0.4; still.add(l); } };
      for (const [x, z, s] of [[4.75, -6.3, 1], [-4.7, -5.2, 1], [4.9, -2.4, 1.05], [-4.8, -2.4, 0.95], [4.7, 1.9, 0.95], [-4.7, 2.6, 0.95], [4.9, 5.4, 1.1], [-4.9, 5.4, 1.1], [-3.2, -8.8, 0.8], [2.9, -8.8, 0.8], [5.4, -8.8, 1.5], [-5.5, -8.4, 1.5], [6.4, -5, 1.6], [-6.6, -4.6, 1.6], [6.6, 1, 1.5], [-6.6, 1.4, 1.5]]) bush(x, z, s);
      const tree = (x, z, w, h) => { put(still, tube([[0, 0, 0], [0.15, h * 0.4, 0], [-0.1, h, 0]], t => w * (1 - 0.35 * t) + 0.5 * w * Math.max(0, 0.12 - t) * 8, 20, 10), bark, x, 0, z); for (let i = 0; i < 5; i++) put(still, tube([[0, 0, 0], [Math.cos(i * 1.26) * w * 1.6, -0.45, Math.sin(i * 1.26) * w * 1.6], [Math.cos(i * 1.26) * w * 2.3, -0.75, Math.sin(i * 1.26) * w * 2.3]], t => w * 0.4 * (1 - t) + 0.03, 8, 7), bark, x, 0.72, z); for (let i = 0; i < 7; i++) { const l = new T.Mesh(leaf(2.4, 1, 1, 1.7), greens[i % 4]); l.position.set(x - 0.1, h - 0.4, z); l.rotation.y = i * 0.9 + x; still.add(l); }
        put(still, ball(w * 1.03, 0.5, w * 1.03, 12), moss, x + 0.05, h * 0.22, z); };
      tree(-5.8, -10.4, 0.42, 6.5); tree(6, -10.6, 0.46, 7); tree(-8, -6, 0.5, 7); tree(8.2, -5.6, 0.5, 7.4); tree(-2.6, -15, 0.5, 8); tree(9.6, -14, 0.6, 8.6); tree(-10.5, -14, 0.6, 8.6); tree(8, 2, 0.5, 7); tree(-8, 2.4, 0.5, 7);
      // A ruined temple with a waterfall
      for (let i = 0; i < 5; i++) put(still, new T.BoxGeometry(9.5 - i * 1.7, 1.05, 4 - i * 0.6), stone, 1.4, 0.52 + i * 1.02, -16.5 - i * 0.35); put(still, new T.BoxGeometry(1.3, 1.6, 0.5), paint('#2a3a30'), 1.4, 5.5, -16.6);
      const water = BM.picture(128, 256, (c, w, h) => { c.fillStyle = '#8fdbe2'; c.fillRect(0, 0, w, h); const q = BM.random(5); for (let i = 0; i < 60; i++) { c.fillStyle = q() < 0.5 ? 'rgba(255,255,255,.6)' : 'rgba(60,160,180,.45)'; c.fillRect(q() * w, q() * h, 3 + q() * 5, 30 + q() * 70); } }); water.wrapS = water.wrapT = T.RepeatWrapping;
      put(g, new T.PlaneGeometry(1.6, 5.4), glow('#ffffff', { map: water }), -2.4, 2.7, -14.2); put(still, new T.BoxGeometry(2.6, 5.6, 1.2), stone, -2.4, 2.75, -14.9); put(still, ball(1.7, 0.2, 0.8, 16), glow('#dff8f6'), -2.4, 0, -13.7);
      // Puddles, mushrooms, stones and hanging vines
      const wet = paint('#5f9a8c', { roughness: 0.08, transparent: true, opacity: 0.75 }), puddles = [[4.5, -3.9, 0.55], [-4.5, 0.9, 0.5], [4.55, 3.6, 0.6], [-4.4, -6.9, 0.5], [1.2, -8.5, 0.6]].map(([x, z, s]) => put(still, new T.CircleGeometry(s, 24).scale(1.3, 0.8, 1).rotateX(-Math.PI / 2), wet, x, 0.015, z));
      const cap = paint('#e5533d'), stalk = paint('#fff3df'); for (const [x, z, s] of [[4, -4.9, 1], [4.25, -4.7, 0.7], [-4.05, -3.6, 0.9], [4, 0.4, 0.8], [-4.05, 3.8, 1], [-4.3, 4, 0.7]]) { put(still, new T.CylinderGeometry(0.05 * s, 0.07 * s, 0.26 * s, 10), stalk, x, 0.13 * s, z); put(still, new T.SphereGeometry(0.17 * s, 16, 8, 0, 6.3, 0, 1.6), cap, x, 0.24 * s, z); for (const a of [0.4, 2.4, 4.5]) put(still, ball(0.025 * s), stalk, x + Math.cos(a) * 0.1 * s, 0.37 * s, z + Math.sin(a) * 0.1 * s); }
      for (const [x, z, s] of [[-4.1, -1.4, 0.26], [4.15, 4.8, 0.3], [-4.2, 6.6, 0.32], [4.2, -7.4, 0.3]]) put(still, new T.DodecahedronGeometry(s), stone, x, s * 0.5, z, [r() * 3, r() * 3, 0]);
      for (const [x, z, a] of [[-5, -9.6, 3.4], [-3.9, -10.2, 2.6], [4.4, -9.9, 3.2], [5.3, -9.5, 2.4], [0.6, -12, 2.2]]) put(still, tube([[0, 7, 0], [0.1, 5, 0], [0, a, 0.05]], () => 0.035, 12, 5), moss, x, 0, z);
      shaded(still); puddles.forEach(p => { p.castShadow = false; }); BM.weld(still);
      const rain = falling(g, 240, new T.BoxGeometry(0.012, 0.34, 0.012), glow('#cfeee8', { transparent: true, opacity: 0.55 }), 9, 0.08), flies = new T.InstancedMesh(new T.SphereGeometry(0.045, 6, 5), glow('#f4ff8a'), 26), at = new T.Matrix4(); flies.frustumCulled = false; g.add(flies);
      return { group: g, seats: seatsAt(9, [[0, 0, -10, 0, 7.5, 0.8], [0, 0.1, -10.9, 0, 7.5, 0.85], [5, 0, -0.6, RIGHT, 5, 0.95], [5.8, 0.1, -1.4, RIGHT, 6, 0.95], [-5, 0, -0.2, LEFT, 4, 0.95], [-5.8, 0.1, -1.4, LEFT, 6, 0.95]]),
        move(time, dt) { rain(time, dt); water.offset.y = (time * 0.7) % 1; for (let i = 0; i < 26; i++) { const a = i * 2.4, s = 0.6 + 0.6 * Math.sin(time * 3 + i * 1.7); flies.setMatrixAt(i, at.makeScale(s, s, s).setPosition((i % 2 ? 1 : -1) * (4 + (i % 5) * 0.6) + Math.sin(time * 0.6 + a) * 0.5, 0.8 + (i % 7) * 0.3 + Math.sin(time + a) * 0.25, -9 + i * 0.55 + Math.cos(time * 0.5 + a) * 0.5)); } flies.instanceMatrix.needsUpdate = true; } };
    },
  };
}

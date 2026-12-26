/* The hall: court, net, boards, stands and crowd. */
{
  const BM = globalThis.BM, T = THREE, C = BM.COURT;
  // One look for each cup.
  BM.HALLS = [
    { floor: '#dd5c3f', wall: '#4a1430', step: '#6d2142', board: '#fff3df', letters: '#4a1430', glow: '#ffd9b8' },
    { floor: '#2f7fb0', wall: '#143a50', step: '#1f536e', board: '#f2f7f8', letters: '#143a50', glow: '#d9f0ff' },
    { floor: '#b3202f', wall: '#3d0a14', step: '#631523', board: '#ffd23f', letters: '#5b0f1b', glow: '#ffe6a8' },
  ];

  BM.Arena = class {
    constructor(scene) {
      const { put, ball, paint } = BM.shapes; this.scene = scene; this.title = 'Animal Smash'; this.cheer = 0;
      const flat = (w, d, mat, x, y, z) => { const m = put(scene, new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat, x, y, z); m.receiveShadow = true; return m; };
      this.floor = paint('#fff', { roughness: 0.9 }); this.wall = paint('#fff', { roughness: 1 }); this.steps = paint('#fff', { roughness: 1 });
      flat(60, 60, this.floor, 0, 0, 0);

      // Each half of the mat has a paw print in the middle and a soft pool of light.
      const mat = BM.picture(512, 1326, (g, w, h) => {
        g.fillStyle = '#1b8a5f'; g.fillRect(0, 0, w, h);
        const s = w / 5.38, light = g.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, h * 0.62); light.addColorStop(0, 'rgba(160,255,190,.2)'); light.addColorStop(1, 'rgba(0,40,40,.2)'); g.fillStyle = light; g.fillRect(0, 0, w, h);
        for (const f of [-1, 1]) { g.save(); g.translate(w / 2, h / 2 + f * 3.9 * s); g.scale(f * 1.05, f * 1.05); g.fillStyle = 'rgba(255,255,255,.085)'; g.beginPath(); g.ellipse(0, 26, 52, 42, 0, 0, 7); g.fill(); for (const [x, y, r] of [[-58, -22, 20], [-22, -52, 22], [22, -52, 22], [58, -22, 20]]) { g.beginPath(); g.ellipse(x, y, r, r * 1.25, x / 160, 0, 7); g.fill(); } g.restore(); }
      });
      flat(C.halfWidth * 2 + 0.2, C.halfLength * 2 + 0.2, new T.MeshStandardMaterial({ map: mat, roughness: 0.75 }), 0, 0.004, 0);
      const line = new T.MeshBasicMaterial({ color: '#fdfdf6' }), W = 0.055, mark = (w, d, x, z) => put(scene, new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), line, x, 0.009, z);
      for (const s of [1, -1]) {
        mark(W, C.halfLength * 2 + W, s * C.halfWidth, 0); mark(C.halfWidth * 2 + W, W, 0, s * C.halfLength); mark(C.halfWidth * 2, W, 0, s * C.shortLine);
        mark(W, C.halfLength - C.shortLine, 0, s * (C.halfLength + C.shortLine) / 2);
      }

      // Net
      const cords = BM.picture(64, 64, g => { g.strokeStyle = 'rgba(40,16,26,.8)'; g.lineWidth = 7; g.strokeRect(0, 0, 64, 64); }); cords.wrapS = cords.wrapT = T.RepeatWrapping; cords.repeat.set(72, 10);
      const wide = C.posts * 2; put(scene, new T.PlaneGeometry(wide, 0.76), new T.MeshBasicMaterial({ map: cords, transparent: true, side: T.DoubleSide, depthWrite: false }), 0, C.net - 0.4, 0);
      this.tape = put(scene, new T.BoxGeometry(wide, 0.075, 0.03), paint('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.25 }), 0, C.net - 0.037, 0); this.tape.castShadow = true;
      const post = paint('#ffd23f'); for (const s of [1, -1]) { put(scene, new T.CylinderGeometry(0.04, 0.04, 1.58, 14), post, s * C.posts, 0.79, 0).castShadow = true; put(scene, new T.CylinderGeometry(0.16, 0.2, 0.09, 18), post, s * C.posts, 0.045, 0).castShadow = true; }

      // Boards around the floor
      this.boards = BM.picture(2048, 128, (g, w, h) => {
        const hall = this.hall || BM.HALLS[0]; g.fillStyle = hall.board; g.fillRect(0, 0, w, h); g.fillStyle = hall.letters; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = '60px "Lilita One", sans-serif';
        const at = [0.165, 0.5, 0.835], words = ['Animal Smash', this.title, 'Animal Smash'];
        words.forEach((t, i) => g.fillText(t, w * at[i], h / 2 + 4));
        for (const f of [0.29, 0.71, 0.03, 0.97]) { const x = w * f; g.beginPath(); g.ellipse(x, h / 2 + 12, 20, 16, 0, 0, 7); g.fill(); for (const a of [-1, -0.35, 0.35, 1]) { g.beginPath(); g.ellipse(x + a * 24, h / 2 - 16 + Math.abs(a) * 10, 8, 10, a / 2, 0, 7); g.fill(); } }
      });
      const sign = new T.MeshBasicMaterial({ map: this.boards }), side = new T.PlaneGeometry(17, 0.85);
      const back = put(scene, new T.PlaneGeometry(13.6, 0.85), sign, 0, 0.42, -9.4); back.castShadow = false;
      for (const s of [1, -1]) put(scene, side, sign, s * 6.8, 0.42, -0.9, [0, -s * Math.PI / 2, 0]);

      // Stands on three sides, full of animals
      const seats = [], r = BM.random(4);
      const row = (x, y, z, turn, long) => { for (let i = -long / 2; i <= long / 2; i += 0.72) if (r() < 0.9) seats.push({ x: x + Math.cos(turn) * (i + r() * 0.14), y, z: z - Math.sin(turn) * (i + r() * 0.14), turn, beat: r() * 6.3, size: 0.85 + r() * 0.4 }); };
      for (let n = 0; n < 7; n++) {
        const y = 0.75 + n * 0.62, out = n * 0.95;
        put(scene, new T.BoxGeometry(24, 0.62, 0.95), this.steps, 0, y - 0.31, -10.3 - out); row(0, y, -10.35 - out, 0, 22);
        if (n < 5) for (const s of [1, -1]) { put(scene, new T.BoxGeometry(0.95, 0.62, 20), this.steps, s * (7.7 + out), y - 0.31, -1); row(s * (7.75 + out), y, -1, -s * Math.PI / 2, 18); }
      }
      put(scene, new T.PlaneGeometry(70, 24), this.wall, 0, 10, -17.2); for (const s of [1, -1]) put(scene, new T.PlaneGeometry(50, 24), this.wall, s * 12.8, 10, 0, [0, -s * Math.PI / 2, 0]);
      const fan = new T.Group(), plain = paint('#ffffff', { roughness: 0.95 });
      put(fan, ball(0.2, 0.26, 0.17, 10), plain, 0, 0.22, 0); put(fan, ball(0.2, 0.19, 0.19, 12), plain, 0, 0.58, 0.02);
      const shapes = [fan, fan.clone()]; for (const s of [1, -1]) { put(shapes[0], ball(0.075, 0.075, 0.04, 8), plain, s * 0.15, 0.75, 0); put(shapes[1], ball(0.05, 0.16, 0.03, 8), plain, s * 0.09, 0.83, 0, [0, 0, -s * 0.2]); }
      const colours = ['#f08a3c', '#fff3df', '#b8794a', '#8c97a8', '#ffd23f', '#fb7f97', '#7cc04f', '#5a3a2e', '#6fb3e0', '#e5533d'];
      const eye = new T.InstancedMesh(new T.SphereGeometry(0.032, 6, 5), new T.MeshBasicMaterial({ color: '#1b1518' }), seats.length * 2);
      this.crowd = shapes.map((shape, w) => {
        BM.weld(shape); const mine = seats.filter((_, i) => i % 2 === w), m = new T.InstancedMesh(shape.children[0].geometry, plain, mine.length);
        mine.forEach((_, i) => m.setColorAt(i, new T.Color(colours[Math.floor(r() * colours.length)]))); m.frustumCulled = false; scene.add(m); return { m, seats: mine };
      });
      this.eyes = eye; eye.frustumCulled = false; scene.add(eye);

      // The umpire: an owl on a tall chair
      const u = new T.Group(), wood = paint('#fff3df'), brown = paint('#7a4b2e'), ink = paint('#1b1518', { roughness: 0.3 }), beak = paint('#f2932c');
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(u, new T.CylinderGeometry(0.03, 0.035, 1.65, 8), wood, x * 0.24, 0.8, z * 0.24, [z * 0.06, 0, -x * 0.06]);
      put(u, new T.BoxGeometry(0.5, 0.06, 0.5), wood, 0, 1.6, 0); put(u, new T.BoxGeometry(0.06, 0.55, 0.5), wood, -0.25, 1.9, 0);
      put(u, ball(0.22, 0.28, 0.21), brown, 0, 1.88, 0); put(u, ball(0.24, 0.2, 0.21), brown, 0, 2.2, 0); put(u, ball(0.15, 0.2, 0.15), wood, 0.09, 1.86, 0);
      for (const s of [1, -1]) { put(u, ball(0.04, 0.085, 0.085), wood, 0.19, 2.22, s * 0.085); put(u, ball(0.03, 0.045, 0.045), ink, 0.222, 2.22, s * 0.08); put(u, new T.ConeGeometry(0.06, 0.16, 10), brown, 0.02, 2.4, s * 0.15, [s * 0.4, 0, 0]); }
      put(u, new T.ConeGeometry(0.035, 0.1, 10), beak, 0.25, 2.15, 0, [0, 0, -1.9]); u.position.set(-3.75, 0, 0); BM.weld(u); scene.add(u); this.owl = u;

      // Light
      scene.fog = new T.Fog('#4a1430', 26, 46); this.sky = new T.HemisphereLight('#fff6ea', '#8a4a50', 1.5); scene.add(this.sky);
      const sun = new T.DirectionalLight('#fff2dc', 2.5); sun.position.set(-4.5, 13, 5.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 9.5, bottom: -9.5, near: 2, far: 26 }); sun.shadow.radius = 3; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02; scene.add(sun); this.sun = sun;
      this.dress(0); this.update(0, 0);
    }

    dress(cup, title = 'Animal Smash') {
      const h = this.hall = BM.HALLS[cup]; this.title = title;
      this.floor.color.set(h.floor); this.wall.color.set(h.wall); this.steps.color.set(h.step); this.scene.fog.color.set(h.wall); this.scene.background = new T.Color(h.wall); this.sky.groundColor.set(h.floor); this.sky.color.set(h.glow).lerp(new T.Color('#fff'), 0.6);
      BM.lettering();
    }

    /* The crowd sways, and jumps about when `cheer` is up. */
    update(time, dt) {
      this.cheer = Math.max(0, this.cheer - dt * 0.55); this.owl.rotation.y = Math.sin(time * 0.7) * 0.25;
      const m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), at = new T.Vector3(), size = new T.Vector3(), e = new T.Matrix4(); let k = 0;
      for (const { m: mesh, seats } of this.crowd) {
        seats.forEach((s, i) => {
          const hop = Math.abs(Math.sin(time * (2 + this.cheer * 6) + s.beat)) * (0.03 + 0.3 * Math.min(1, this.cheer));
          m.compose(at.set(s.x, s.y + hop, s.z), q.setFromAxisAngle(up, s.turn + Math.sin(time * 0.8 + s.beat) * 0.12), size.setScalar(s.size)); mesh.setMatrixAt(i, m);
          for (const x of [-0.075, 0.075]) this.eyes.setMatrixAt(k++, e.makeTranslation(x, 0.61, 0.19).premultiply(m));
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
      this.eyes.instanceMatrix.needsUpdate = true;
    }
  };
}

/* What stays the same wherever a match is played: the court, net, name board, crowd, umpire and light.
 * The scenery around it is in places.js. */
{
  const BM = globalThis.BM, T = THREE, C = BM.COURT;
  // The hall gets new colours for each cup.
  const HALLS = [
    { floor: '#dd5c3f', wall: '#4a1430', step: '#6d2142', board: '#fff3df', letters: '#4a1430', glow: '#ffd9b8' },
    { floor: '#2f7fb0', wall: '#143a50', step: '#1f536e', board: '#f2f7f8', letters: '#143a50', glow: '#d9f0ff' },
    { floor: '#b3202f', wall: '#3d0a14', step: '#631523', board: '#ffd23f', letters: '#5b0f1b', glow: '#ffe6a8' },
  ];

  BM.Arena = class {
    constructor(scene) {
      const { put, ball, paint } = BM.shapes; this.scene = scene; this.title = 'Animal Smash'; this.cheer = 0; this.wind = 0; this.sets = {}; this.look = BM.LOOKS.hall; this.stage = new T.Group(); scene.add(this.stage); // `stage` is everything around the court, which can be turned round
      const flat = (w, d, mat, x, y, z) => { const m = put(scene, new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat, x, y, z); m.receiveShadow = true; return m; };
      this.floor = paint('#fff', { roughness: 0.9 }); flat(70, 70, this.floor, 0, 0, 0);

      // Each half of the mat has a paw print in the middle and a soft pool of light.
      const mat = BM.picture(512, 1326, (g, w, h) => {
        g.fillStyle = this.look.mat; g.fillRect(0, 0, w, h);
        const s = w / 5.38, light = g.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, h * 0.62); light.addColorStop(0, 'rgba(255,255,230,.17)'); light.addColorStop(1, 'rgba(0,20,40,.2)'); g.fillStyle = light; g.fillRect(0, 0, w, h);
        if (this.look.style === 'grass') { g.fillStyle = 'rgba(190,255,120,.13)'; for (let i = 0; i < 14; i += 2) g.fillRect(0, i * h / 14, w, h / 14); }
        if (this.look.style === 'night') { const r = BM.random(12); g.fillStyle = 'rgba(255,240,190,.8)'; for (let i = 0; i < 150; i++) { g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 3, 0, 7); g.fill(); } }
        for (const f of [-1, 1]) { g.save(); g.translate(w / 2, h / 2 + f * 3.9 * s); g.scale(f * 1.05, f * 1.05); g.fillStyle = 'rgba(255,255,255,.085)'; g.beginPath(); g.ellipse(0, 26, 52, 42, 0, 0, 7); g.fill(); for (const [x, y, r] of [[-58, -22, 20], [-22, -52, 22], [22, -52, 22], [58, -22, 20]]) { g.beginPath(); g.ellipse(x, y, r, r * 1.25, x / 160, 0, 7); g.fill(); } g.restore(); }
      });
      flat(C.halfWidth * 2 + 0.2, C.halfLength * 2 + 0.2, new T.MeshStandardMaterial({ map: mat, roughness: 0.75 }), 0, 0.012, 0);
      const line = new T.MeshBasicMaterial({ color: '#fdfdf6' }), W = 0.055, mark = (w, d, x, z) => put(scene, new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), line, x, 0.017, z);
      for (const s of [1, -1]) {
        mark(W, C.halfLength * 2 + W, s * C.halfWidth, 0); mark(C.halfWidth * 2 + W, W, 0, s * C.halfLength); mark(C.halfWidth * 2, W, 0, s * C.shortLine);
        mark(W, C.halfLength - C.shortLine, 0, s * (C.halfLength + C.shortLine) / 2);
      }

      // Net
      const cords = BM.picture(64, 64, g => { g.strokeStyle = 'rgba(40,16,26,.8)'; g.lineWidth = 7; g.strokeRect(0, 0, 64, 64); }); cords.wrapS = cords.wrapT = T.RepeatWrapping; cords.repeat.set(72, 10);
      const wide = C.posts * 2; put(scene, new T.PlaneGeometry(wide, 0.76), new T.MeshBasicMaterial({ map: cords, transparent: true, side: T.DoubleSide, depthWrite: false }), 0, C.net - 0.4, 0);
      this.tape = put(scene, new T.BoxGeometry(wide, 0.075, 0.03), paint('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.25 }), 0, C.net - 0.037, 0); this.tape.castShadow = true;
      const post = paint('#ffd23f'); for (const s of [1, -1]) { put(scene, new T.CylinderGeometry(0.04, 0.04, 1.58, 14), post, s * C.posts, 0.79, 0).castShadow = true; put(scene, new T.CylinderGeometry(0.16, 0.2, 0.09, 18), post, s * C.posts, 0.045, 0).castShadow = true; }

      // Barriers a metre outside the lines, in the style of each place
      const cover = BM.picture(256, 128, (g, w, h) => {
        const { fence, board, letters } = this.look, r = BM.random(6);
        if (fence === 'stripes') { g.fillStyle = '#fff3df'; g.fillRect(0, 0, w, h); g.fillStyle = '#e5533d'; for (const x of [0, 2]) g.fillRect(x * w / 4, 0, w / 4, h); }
        else if (fence === 'ice') { g.fillStyle = '#c4e2ff'; g.fillRect(0, 0, w, h); g.strokeStyle = '#86aee6'; g.lineWidth = 5; g.strokeRect(0, 0, w, h); g.strokeRect(-w / 2, h / 2, w, h / 2); g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < 7; i++) { const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 22, y - 18); g.stroke(); } }
        else if (fence === 'logs') { for (let i = 0; i < 6; i++) { const x = i * w / 6, f = g.createLinearGradient(x, 0, x + w / 6, 0); f.addColorStop(0, '#5d3b20'); f.addColorStop(0.45, '#b98a4d'); f.addColorStop(1, '#5d3b20'); g.fillStyle = f; g.fillRect(x, 0, w / 6, h); g.strokeStyle = 'rgba(60,34,16,.5)'; g.lineWidth = 2; for (let k = 0; k < 3; k++) { const a = x + 8 + r() * 26, y = r() * h * 0.6; g.beginPath(); g.moveTo(a, y); g.lineTo(a, y + 30); g.stroke(); } } }
        else { g.fillStyle = board; g.fillRect(0, 0, w, h); g.fillStyle = letters; g.fillRect(0, 0, 5, h); g.fillRect(w - 5, 0, 5, h); g.beginPath(); g.ellipse(w / 2, h / 2 + 16, 24, 19, 0, 0, 7); g.fill(); for (const a of [-1, -0.35, 0.35, 1]) { g.beginPath(); g.ellipse(w / 2 + a * 29, h / 2 - 18 + Math.abs(a) * 12, 9, 12, a / 2, 0, 7); g.fill(); } }
      });
      const fence = new T.Group(), front = new T.MeshStandardMaterial({ map: cover, roughness: 0.85 }), X = C.halfWidth + C.barrier + 0.06, Z = C.halfLength + C.barrier + 0.06, high = 0.5; this.pad = paint('#fff', { roughness: 0.7 });
      for (const s of [1, -1]) {
        for (let i = 0; i < 14; i++) put(fence, new T.BoxGeometry(Z / 7, high, 0.1), front, s * X, high / 2, -Z + (i + 0.5) * Z / 7, [0, Math.PI / 2, 0]);
        for (let i = 0; i < 7; i++) put(fence, new T.BoxGeometry(X / 3.5, high, 0.1), front, -X + (i + 0.5) * X / 3.5, high / 2, s * Z);
        put(fence, new T.BoxGeometry(0.17, 0.09, Z * 2 + 0.17), this.pad, s * X, high + 0.03, 0); put(fence, new T.BoxGeometry(X * 2, 0.09, 0.17), this.pad, 0, high + 0.03, s * Z);
      }
      fence.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); BM.weld(fence); scene.add(fence);

      // The name board behind the far end
      this.boards = BM.picture(2048, 128, (g, w, h) => {
        const { board, letters } = this.look; g.fillStyle = board; g.fillRect(0, 0, w, h); g.fillStyle = letters; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = '60px "Lilita One", sans-serif';
        const at = [0.165, 0.5, 0.835]; ['Animal Smash', this.title, 'Animal Smash'].forEach((t, i) => g.fillText(t, w * at[i], h / 2 + 4));
        for (const f of [0.29, 0.71, 0.03, 0.97]) { const x = w * f; g.beginPath(); g.ellipse(x, h / 2 + 12, 20, 16, 0, 0, 7); g.fill(); for (const a of [-1, -0.35, 0.35, 1]) { g.beginPath(); g.ellipse(x + a * 24, h / 2 - 16 + Math.abs(a) * 10, 8, 10, a / 2, 0, 7); g.fill(); } }
      });
      this.sign = new T.MeshBasicMaterial({ map: this.boards }); put(this.stage, new T.PlaneGeometry(13.6, 0.85), this.sign, 0, 0.42, -9.4);

      // The crowd: two kinds of animal in ten colours. Each place says where they sit.
      const r = BM.random(4), fan = new T.Group(), plain = paint('#ffffff', { roughness: 0.95 }), most = 240;
      put(fan, ball(0.2, 0.26, 0.17, 8), plain, 0, 0.22, 0); put(fan, ball(0.2, 0.19, 0.19, 9), plain, 0, 0.58, 0.02);
      const shapes = [fan, fan.clone()]; for (const s of [1, -1]) { put(shapes[0], ball(0.075, 0.075, 0.04, 5), plain, s * 0.15, 0.75, 0); put(shapes[1], ball(0.05, 0.16, 0.03, 5), plain, s * 0.09, 0.83, 0, [0, 0, -s * 0.2]); }
      const colours = ['#f08a3c', '#fff3df', '#b8794a', '#8c97a8', '#ffd23f', '#fb7f97', '#7cc04f', '#5a3a2e', '#6fb3e0', '#e5533d'];
      this.crowd = shapes.map(shape => { BM.weld(shape); const m = new T.InstancedMesh(shape.children[0].geometry, plain, most); for (let i = 0; i < most; i++) m.setColorAt(i, new T.Color(colours[Math.floor(r() * colours.length)])); m.frustumCulled = false; this.stage.add(m); return m; });
      this.eyes = new T.InstancedMesh(new T.SphereGeometry(0.032, 5, 3), new T.MeshBasicMaterial({ color: '#1b1518' }), most * 4); this.eyes.frustumCulled = false; this.stage.add(this.eyes);

      // The umpire: an owl on a tall chair
      const u = new T.Group(), wood = paint('#fff3df'), brown = paint('#7a4b2e'), ink = paint('#1b1518', { roughness: 0.3 }), beak = paint('#f2932c');
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(u, new T.CylinderGeometry(0.03, 0.035, 1.65, 8), wood, x * 0.24, 0.8, z * 0.24, [z * 0.06, 0, -x * 0.06]);
      put(u, new T.BoxGeometry(0.5, 0.06, 0.5), wood, 0, 1.6, 0); put(u, new T.BoxGeometry(0.06, 0.55, 0.5), wood, -0.25, 1.9, 0);
      put(u, ball(0.22, 0.28, 0.21), brown, 0, 1.88, 0); put(u, ball(0.24, 0.2, 0.21), brown, 0, 2.2, 0); put(u, ball(0.15, 0.2, 0.15), wood, 0.09, 1.86, 0);
      for (const s of [1, -1]) { put(u, ball(0.04, 0.085, 0.085), wood, 0.19, 2.22, s * 0.085); put(u, ball(0.03, 0.045, 0.045), ink, 0.222, 2.22, s * 0.08); put(u, new T.ConeGeometry(0.06, 0.16, 10), brown, 0.02, 2.4, s * 0.15, [s * 0.4, 0, 0]); }
      put(u, new T.ConeGeometry(0.035, 0.1, 10), beak, 0.25, 2.15, 0, [0, 0, -1.9]); u.position.set(-4.15, 0, 0); BM.weld(u); this.stage.add(u); this.owl = u;

      // Light
      scene.fog = new T.Fog('#4a1430', 26, 46); this.sky = new T.HemisphereLight('#fff6ea', '#8a4a50', 1.5); scene.add(this.sky);
      const sun = new T.DirectionalLight('#fff2dc', 2.5); sun.position.set(-4.5, 13, 5.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 9.5, bottom: -9.5, near: 2, far: 26 }); sun.shadow.radius = 3; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02; scene.add(sun); this.sun = sun;
      this.dress(0); this.update(0, 0);
    }

    /* Moves the court to a place, in a court colour won as a prize if there is one. Scenery is built the first time it is needed. */
    dress(cup, title = 'Animal Smash', venue = 'hall', color = '') {
      const won = BM.prize('court', color); this.title = title;
      const look = this.look = { ...BM.LOOKS[venue], ...(venue === 'hall' ? HALLS[cup] : {}), ...(won ? { mat: won.color, style: won.id } : {}) };
      if (!this.sets[venue]) { const set = this.sets[venue] = BM.SCENERY[venue](); this.stage.add(set.group); }
      for (const k in this.sets) this.sets[k].group.visible = k === venue;
      const set = this.set = this.sets[venue]; if (set.tint) set.tint(look);
      this.pad.color.set({ pads: look.letters, stripes: '#ffd23f', ice: '#ffffff', logs: '#7dbb3f' }[look.fence]);
      this.floor.color.set(look.floor); this.scene.fog.color.set(look.wall); this.scene.background = look.sky ? (set.sky = set.sky || BM.picture(4, 256, (g, w, h) => { const f = g.createLinearGradient(0, 0, 0, h); look.sky.forEach((c, i) => f.addColorStop(i / (look.sky.length - 1), c)); g.fillStyle = f; g.fillRect(0, 0, w, h); })) : new T.Color(look.wall);
      this.sky.groundColor.set(look.floor); this.sky.color.set(look.glow).lerp(new T.Color('#fff'), 0.6); this.sky.intensity = look.soft || 1.5; this.sun.color.set(look.sun || '#fff2dc'); this.sun.intensity = look.hard || 2.5;
      this.crowd.forEach((m, w) => { m.seats = set.seats.filter((_, i) => i % 2 === w).slice(0, 240); m.count = m.seats.length; }); this.eyes.count = this.crowd[0].count * 2 + this.crowd[1].count * 2;
      BM.lettering();
    }

    /* With two players the scenery casts no shadows, so that both pictures can share one set of them. */
    plain(on) { this.stage.traverse(o => { if (on) { o.userData.cast = o.castShadow; o.castShadow = false; } else if ('cast' in o.userData) { o.castShadow = o.userData.cast; delete o.userData.cast; } }); }

    /* The scenery is only built behind the far end, so to look the other way it is turned to stand there. */
    turn(round, time) { this.stage.rotation.y = round ? Math.PI : 0; if (this.set.move) this.set.move(time, 0, round ? -this.wind : this.wind); }

    /* The crowd sways, and jumps about when `cheer` is up. */
    update(time, dt) {
      this.cheer = Math.max(0, this.cheer - dt * 0.55); this.owl.rotation.y = Math.sin(time * 0.7) * 0.25;
      const m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), at = new T.Vector3(), size = new T.Vector3(), e = new T.Matrix4(); let k = 0;
      for (const mesh of this.crowd) {
        mesh.seats.forEach((s, i) => {
          const hop = Math.abs(Math.sin(time * (2 + this.cheer * 6) + s.beat)) * (0.03 + 0.3 * Math.min(1, this.cheer));
          m.compose(at.set(s.x, s.y + hop, s.z), q.setFromAxisAngle(up, s.turn + Math.sin(time * 0.8 + s.beat) * 0.12), size.setScalar(s.size)); mesh.setMatrixAt(i, m);
          for (const x of [-0.075, 0.075]) this.eyes.setMatrixAt(k++, e.makeTranslation(x, 0.61, 0.19).premultiply(m));
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
      this.eyes.instanceMatrix.needsUpdate = true;
      if (this.set.move) this.set.move(time, dt, this.wind);
    }
  };
}

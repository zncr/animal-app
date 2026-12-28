/* Turns a match into moving pictures: camera, poses, shuttle, the ring to run to and other signs. With two
 * people on one phone it draws the court twice, once from each end, the far player's half upside down. */
{
  const BM = globalThis.BM, T = THREE, C = BM.COURT;
  const YOU = '#ffd23f', FOE = '#3d7bf0', calm = matchMedia('(prefers-reduced-motion: reduce)');
  BM.TEAM = [[YOU, '#c43a26'], [FOE, '#fff3df']];
  // The glow of each special move.
  const GLOW = { fox: '#ff9d3c', panda: '#b06bff', kangaroo: '#ff5a2c', cheetah: '#ffe14d', penguin: '#8fe3ff', elephant: '#ff7ab0', flamingo: '#ff8fc4', frog: '#a8f04f' };
  const ease = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));
  const V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0);

  BM.Show = class {
    constructor(canvas) {
      this.canvas = canvas;
      const r = this.gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: true });
      r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.NoToneMapping;
      this.scene = new T.Scene(); this.camera = new T.PerspectiveCamera(40, 1, 0.1, 80);
      this.time = 0; this.shake = 0; this.cast = []; this.view = 'home'; this.duo = false; this.close = null; this.drift = [0, 0]; this.marks = [0, 1].map(() => ({ goal: { x: 0, z: 0, age: 9 }, aim: { x: 0, z: 0, age: 9 } })); this.sharp = Math.min(devicePixelRatio || 1, 2);
      this.faces = this.portraits();
      this.arena = new BM.Arena(this.scene); this.signs(); this.confetti();
    }

    /* A picture of every animal and trophy, for the menus. */
    portraits() {
      const out = {}, r = this.gl, s = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 0.1, 20), key = new T.DirectionalLight('#fff', 2.4); key.position.set(-2, 3, 4);
      s.add(key, new T.HemisphereLight('#fff', '#e0a090', 1.7)); r.setPixelRatio(1); r.setSize(192, 192, false); r.setClearColor(0, 0);
      const snap = (thing, y, far) => { s.add(thing); cam.position.set(0.35 * far / 3, y + 0.05 * far, far); cam.lookAt(0, y, 0); r.render(s, cam); const url = this.canvas.toDataURL(); s.remove(thing); return url; };
      for (const id in BM.ANIMALS) { const a = BM.animal(id, ...BM.TEAM[0]); a.arms.forEach(x => { x.visible = false; }); out[id] = snap(a.root, a.headY * 1.2 + (id === 'kangaroo' ? 0.16 : id === 'flamingo' ? -0.06 : 0.03), id === 'elephant' ? 2.9 : id === 'kangaroo' ? 2.8 : 2.2); }
      for (const { id, kind, color } of BM.PRIZES) if (kind !== 'court') { const g = new T.Group(); if (kind === 'hat') { const h = BM.hat(id); h.rotation.y = -0.4; g.add(h); } else { const k = BM.racket(color); k.rotation.z = -0.5; g.add(k); } out[kind + id] = snap(g, kind === 'hat' ? { party: 0.2, bobble: 0.14, crown: 0.13, cap: 0.08 }[id] : 0.27, kind === 'hat' ? 1.25 : 1.75); if (kind === 'racket') g.position.x = 0; }
      ['#c9793a', '#cfd8df', '#ffc72e'].forEach((c, i) => { out[BM.CUPS[i].id] = snap(BM.trophy(c), 0.52, 3); });
      return out;
    }

    signs() {
      const flat = (g, color, opacity = 1) => { const m = new T.Mesh(g.rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); m.position.y = 0.02; m.renderOrder = 2; return m; };
      this.spot = new T.Group(); this.spotFill = flat(new T.CircleGeometry(0.44, 36), YOU, 0.4); this.spotEdge = flat(new T.RingGeometry(0.4, 0.48, 40), YOU); this.closing = flat(new T.RingGeometry(0.95, 1.05, 48), '#ffffff');
      this.spot.add(this.spotFill, this.spotEdge, this.closing); this.spot.visible = false;
      this.feet = flat(new T.RingGeometry(0.36, 0.42, 36), YOU, 0.75);
      this.goal = flat(new T.RingGeometry(0.14, 0.2, 24), YOU, 0); this.aim = new T.Group(); this.aim.add(flat(new T.RingGeometry(0.3, 0.37, 30), YOU), flat(new T.CircleGeometry(0.09, 20), YOU)); this.aim.visible = false;
      // Where a serve may land, and the target in practice
      this.box = flat(new T.PlaneGeometry(C.halfWidth, C.halfLength - C.shortLine), YOU, 0.3); this.box.renderOrder = 1; this.box.visible = false;
      this.target = new T.Group(); this.target.add(flat(new T.RingGeometry(0.88, 1, 48), '#ffffff'), flat(new T.CircleGeometry(0.88, 40), '#e5533d', 0.75), flat(new T.RingGeometry(0.4, 0.56, 36), '#ffffff'), flat(new T.CircleGeometry(0.16, 20), '#ffffff')); this.target.children.forEach((c, i) => { c.renderOrder = i === 1 ? 2 : 3; }); this.target.visible = false;
      this.shade = flat(new T.CircleGeometry(0.13, 20), '#0a2a20', 0.6); this.birdie = BM.birdie();
      const n = this.long = 16, g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 8), 4));
      const ix = []; for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix);
      this.trail = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false })); this.trail.frustumCulled = false; this.past = [];
      this.burst = new T.Mesh(new T.CircleGeometry(0.5, 24), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: BM.picture(128, 128, c => { c.translate(64, 64); c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 20; i++) { const r = i % 2 ? 26 : 62, a = i / 20 * Math.PI * 2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); }) })); this.burst.visible = false; this.burstAge = 9;
      this.auras = [0, 1].map(() => { const g = new T.Group(); g.add(flat(new T.RingGeometry(0.5, 0.6, 40), '#ffffff', 0.9), flat(new T.CircleGeometry(0.5, 32), '#ffffff', 0.3)); g.visible = false; return g; });
      this.wave = flat(new T.RingGeometry(0.86, 1, 56), '#ffffff'); this.wave.visible = false; this.waveAge = 9;
      this.ice = flat(new T.PlaneGeometry(C.halfWidth * 2 + 0.2, C.halfLength), '#ffffff', 0); this.ice.position.y = 0.0148; this.ice.renderOrder = 1; this.ice.visible = false;
      this.ice.material.map = BM.picture(256, 330, (c, w, h) => { c.fillStyle = '#bfeaff'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineCap = 'round'; const r = BM.random(21); for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * h, l = 20 + r() * 70; c.lineWidth = 1 + r() * 4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y - l * 0.7); c.stroke(); } });
      this.tongue = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 1, 10).translate(0, 0.5, 0), new T.MeshBasicMaterial({ color: '#ff6f91' })); this.tongue.add(new T.Mesh(new T.SphereGeometry(0.1, 14, 10), this.tongue.material)); this.tongue.visible = false;
      const star = new T.Shape(); for (let i = 0; i < 10; i++) { const q = i % 2 ? 0.045 : 0.11, a = i / 10 * Math.PI * 2; star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * q, Math.cos(a) * q); }
      this.dizzy = new T.Group(); for (let i = 0; i < 4; i++) this.dizzy.add(new T.Mesh(new T.ShapeGeometry(star), new T.MeshBasicMaterial({ color: YOU, side: T.DoubleSide }))); this.dizzy.visible = false;
      // Dust from a sprinter's feet
      this.dust = new T.InstancedMesh(new T.SphereGeometry(0.12, 8, 6), new T.MeshBasicMaterial({ color: '#fff6e6', transparent: true, opacity: 0.8, depthWrite: false }), 28); this.dust.frustumCulled = false; this.dust.visible = false; this.puffs = [...Array(28)].map(() => ({ age: 9, x: 0, z: 0, up: 0 })); this.kick = [0, 0]; this.nextPuff = 0;
      // Stamina bars over the players' heads, and sweat when they are worn out
      const bar = (color, w, h, order) => { const m = new T.Mesh(new T.PlaneGeometry(w, h).translate(w / 2, 0, 0), new T.MeshBasicMaterial({ color, depthTest: false, transparent: true, toneMapped: false })); m.position.x = -w / 2; m.renderOrder = order; return m; };
      this.bars = [0, 1].map(() => { const g = new T.Group(); g.add(bar('#360c22', 0.98, 0.2, 8), bar('#7be05a', 0.9, 0.12, 9)); g.visible = false; return g; });
      const drop = new T.MeshBasicMaterial({ color: '#9fdcff' }); this.sweat = [0, 1].map(() => { const g = new T.Group(); for (let i = 0; i < 4; i++) g.add(new T.Mesh(new T.SphereGeometry(0.05, 8, 6).scale(0.8, 1.3, 0.8), drop)); g.visible = false; return g; });
      this.game = new T.Group(); this.game.add(this.dust, ...this.bars, ...this.sweat, this.spot, this.feet, this.goal, this.aim, this.box, this.target, this.shade, this.birdie, this.trail, this.burst, ...this.auras, this.wave, this.ice, this.tongue, this.dizzy); this.scene.add(this.game); this.game.visible = false;
    }

    confetti() {
      const n = 260, m = this.paper = new T.InstancedMesh(new T.PlaneGeometry(0.07, 0.11), new T.MeshBasicMaterial({ side: T.DoubleSide }), n), r = BM.random(2);
      this.bits = [...Array(n)].map((_, i) => { m.setColorAt(i, new T.Color(['#ffd23f', '#e5533d', '#3d7bf0', '#fff3df', '#fb7f97', '#5bb136'][i % 6])); return { x: (r() - 0.5) * 5, y: r() * 5, z: (r() - 0.5) * 3.4, s: 0.5 + r() * 0.7, a: r() * 6 }; });
      m.frustumCulled = false; m.visible = false; this.scene.add(m);
    }

    /* --- what is on stage --- */
    clear() { this.cast.forEach(a => this.scene.remove(a.root)); this.cast = []; if (this.prize) { this.scene.remove(this.prize); this.prize = null; } this.game.visible = false; this.paper.visible = false; this.close = null; if (this.duo) { this.duo = false; this.arena.plain(false); this.resize(); } }
    actor(id, team, kit) { const a = BM.animal(id, ...BM.TEAM[team], kit); a.dir = V(-0.15, 0.8, 0.5).normalize(); a.off = V(0.6, -0.7, 0.3).normalize(); a.step = 0; a.yaw = team ? 0 : Math.PI; this.scene.add(a.root); this.cast.push(a); return a; }
    pose(id, sad = false, kit = {}, team = 0) { this.clear(); this.sad = sad; this.view = 'home'; const a = this.actor(id, team, kit); a.yaw = 0; this.turn = -0.35; this.popped = this.time; }
    podium(id, cup, kit) {
      this.pose(id, false, kit); this.view = 'prize'; this.prize = BM.trophy(['#c9793a', '#cfd8df', '#ffc72e'][cup]); this.prize.scale.setScalar(1.15); this.scene.add(this.prize); this.paper.visible = true; this.arena.cheer = 5;
    }
    start(match, kit) {
      this.clear(); this.view = 'match'; this.match = match; this.duo = !!match.duo; match.players.forEach((p, i) => this.actor(p.animal, i, i ? {} : kit)); this.game.visible = true; this.past = []; this.drift = [0, 0]; for (const k of this.marks) k.goal.age = k.aim.age = 9;
      this.might = this.next = ''; this.waveAge = 9; this.ice.material.opacity = 0; if (this.duo) { this.arena.plain(true); this.resize(); }
    }
    /* The slow-motion replay, seen from low down behind whoever hit the shot. */
    replay(who, hit) { this.close = who === null ? null : { who, x: hit.x, z: hit.z, look: null }; this.past = []; this.burstAge = 9; this.shake = 0; this.resize(); }
    get split() { return this.duo && !this.close; }

    resize(panel) {
      const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight; this.w = w; this.h = h; this.panel = panel || this.panel || { below: 0, right: 0 };
      this.gl.setPixelRatio(this.sharp); this.gl.setSize(w, h, false); this.tall = this.split ? h / 2 : h; // the height of each player's picture
      this.camera.aspect = w / this.tall; this.camera.clearViewOffset(); this.frame();
    }

    /* Moves the camera back until the whole court, and some air above it, is on screen. */
    frame() {
      const cam = this.camera, h = this.tall, half = this.split, tall = this.w < h && !half, pitch = (half ? 36 : tall ? 46 : 37) * Math.PI / 180, look = V(0, tall ? 0.35 : half ? 0 : 0.7, tall ? 0 : half ? 1.5 : 0.5); cam.up.copy(UP); cam.fov = half ? 48 : tall ? 33 : 30; cam.updateProjectionMatrix();
      const edge = C.halfWidth + 0.22, must = [V(edge, 0, C.halfLength + 0.25), V(-edge, 0, C.halfLength + 0.25), V(edge, 0, -C.halfLength), V(0, half ? 1.9 : 2.6, -C.halfLength), V(C.halfWidth + C.barrier + 0.1, 0.3, tall || half ? 2.6 : 0), ...(tall || half ? [] : [V(0, 0, C.halfLength + C.barrier)])], v = V(0, 0, 0), top = half ? 0.8 : 1 - 2 * (tall ? 74 : 14) / h, low = tall ? 76 / h * 2 - 1 : -0.97; // clear of the score, the tips and the star
      for (let d = half ? 5 : 8; d < 60; d += 0.25) {
        cam.position.set(look.x, look.y + Math.sin(pitch) * d, look.z + Math.cos(pitch) * d); cam.lookAt(look); cam.updateMatrixWorld();
        if (must.every(p => { v.copy(p).project(cam); return Math.abs(v.x) < 0.985 && v.y > low && v.y < top; })) break;
      }
      this.home = cam.position.clone(); this.look = look; if (this.close) { cam.fov = this.w < h ? 50 : 36; cam.updateProjectionMatrix(); }
      this.scene.fog.near = this.home.length() + 8; this.scene.fog.far = this.home.length() + 34;
    }

    /* --- one picture --- */
    update(dt, playing) {
      this.time += dt; const cam = this.camera;
      if (this.view === 'match') {
        const m = this.match; this.actors(dt); this.objects(dt, playing); this.shake = Math.max(0, this.shake - dt * 4);
        m.players.forEach((p, n) => { this.drift[n] = ease(this.drift[n], p.side * (p.x * 0.1 + m.shuttle.x * 0.06), 3, dt); });
      }
      else {
        const a = this.cast[0], prize = this.view === 'prize', t = this.time - this.popped, hop = this.sad ? 0 : prize ? Math.abs(Math.sin(t * 5)) * 0.22 : Math.max(0, Math.sin(Math.min(1, t * 2.6) * Math.PI)) * 0.22;
        this.turn = ease(this.turn, prize ? 0 : 0.28 + Math.sin(this.time * 0.6) * 0.35, 3, dt); a.root.position.set(prize ? -0.55 : 0, hop, 0); a.root.rotation.y = this.turn; a.body.scale.y = 1 + Math.sin(this.time * 2.4) * 0.012; a.head.rotation.z = Math.sin(this.time * (this.sad ? 2 : 1.1)) * (this.sad ? 0.03 : 0.06); a.head.rotation.x = this.sad ? 0.34 : 0; a.body.rotation.x = this.sad ? 0.12 : 0; a.tail.rotation.y = Math.sin(this.time * 2.2) * 0.25;
        this.point(a.arms[0], prize ? V(-0.35, 0.9, 0.2) : this.sad ? V(-0.35, -0.9, 0.3) : V(-0.62, 0.55, 0.55)); this.point(a.arms[1], prize ? V(0.45, 0.85, 0.2) : V(0.6, -0.75, 0.25)); if (this.prize) { this.prize.position.set(0.62, 0, 0.1); this.prize.rotation.y = this.time * 0.7; }
        const { below, right } = this.panel, room = this.h - below - 70, zoom = Math.max(4.4, 2.9 * this.h / Math.max(150, room)); cam.fov = 40; cam.updateProjectionMatrix();
        cam.position.set(0, 1.5, zoom); cam.lookAt(0, 0.98, 0); cam.setViewOffset(this.w, this.h, right / 2, below / 2 - 30, this.w, this.h);
      }
      this.arena.wind = this.view === 'match' ? this.match.air.wind : 0.5; this.arena.update(this.time, dt);
      if (this.paper.visible) { const m = new T.Matrix4(), e = new T.Euler(), q = new T.Quaternion(), one = V(1, 1, 1); this.bits.forEach((b, i) => { b.y -= b.s * dt; if (b.y < 0) b.y += 5; m.compose(V(b.x + Math.sin(this.time + b.a) * 0.2, b.y, b.z), q.setFromEuler(e.set(this.time * 2 + b.a, b.a, this.time * 3 * b.s)), one); this.paper.setMatrixAt(i, m); }); this.paper.instanceMatrix.needsUpdate = true; }
      this.draw(dt);
    }

    /* Draws the scene: once, or once for each player with the far player's picture at the top and upside down. */
    draw(dt) {
      const { gl, w, h, arena } = this;
      if (this.view !== 'match') { if (arena.stage.rotation.y) arena.turn(false, this.time); gl.render(this.scene, this.camera); return; }
      if (!this.split) { const who = this.close ? this.close.who : 0; if (this.close || arena.stage.rotation.y) arena.turn(who === 1, this.time); this.film(who, dt); this.facing(who); gl.render(this.scene, this.camera); return; }
      gl.setScissorTest(true);
      for (const who of [1, 0]) { const y = who ? h / 2 : 0; gl.setViewport(0, y, w, h / 2); gl.setScissor(0, y, w, h / 2); arena.turn(who === 1, this.time); this.film(who, 0); gl.shadowMap.autoUpdate = who === 1; this.facing(who); gl.render(this.scene, this.camera); }
      gl.setScissorTest(false); gl.setViewport(0, 0, w, h); gl.shadowMap.autoUpdate = true;
    }

    point(arm, dir) { arm.quaternion.setFromUnitVectors(UP, dir.normalize()); }

    actors(dt) {
      const m = this.match, s = m.shuttle;
      m.players.forEach((p, n) => {
        const a = this.cast[n], v = Math.hypot(p.vx, p.vz), run = Math.min(1, v / 3), face = n ? 0 : Math.PI, f = p.side; // f: +1 looks up the court
        const ended = m.state === 'point' || m.state === 'over', won = ended && m.server === n, sad = ended && !won, age = m.time - m.since;
        let hop = won ? Math.abs(Math.sin(this.time * 7)) * 0.2 * Math.min(1, age * 3) : 0;
        a.yaw = ease(a.yaw, face - f * Math.max(-0.7, Math.min(0.7, p.vx * 0.13)), 12, dt);
        a.step += v * dt * (a.hop ? 3.1 : 4.4);
        const swing = Math.sin(a.step) * 0.95 * run; if (a.hop) hop += Math.abs(swing) * 0.16;
        a.root.position.set(p.x, p.y + hop, p.z); a.root.rotation.y = a.yaw;
        const air = p.y > 0.02; a.legs[0].rotation.x = air ? 0.75 : swing; a.legs[1].rotation.x = air ? -0.5 : a.hop ? swing : -swing;
        a.body.position.y = air ? 0 : Math.abs(Math.cos(a.step)) * 0.035 * run - (v < 0.4 && !ended ? 0.012 + Math.sin(this.time * 5 + n) * 0.012 : 0);
        const lean = sad ? 0.3 : 0.1 + Math.max(0, 0.6 - p.energy) * 0.35 + run * (p.dash ? 0.38 : 0.12) * Math.sign(-f * p.vz || 1); a.body.rotation.x = ease(a.body.rotation.x, lean, 9, dt); a.body.rotation.z = ease(a.body.rotation.z, 0, 9, dt);
        a.head.rotation.x = ease(a.head.rotation.x, sad ? 0.5 : s.y > 2.4 && !ended ? -0.35 : 0, 7, dt); a.tail.rotation.y = Math.sin(this.time * 3 + n + a.step) * (0.16 + run * 0.25);

        const long = p.timed === 'flamingo' ? 1.75 : 1; a.arms[0].scale.y = ease(a.arms[0].scale.y, long, 10, dt); a.arms[0].scale.x = a.arms[0].scale.z = 1 + (a.arms[0].scale.y - 1) * 0.35;
        if (p.stun > 0) { a.head.rotation.z = Math.sin(this.time * 14) * 0.2; a.body.rotation.z = Math.sin(this.time * 9) * 0.12; } else a.head.rotation.z = 0;

        // A lunge for a low shuttle: one leg far forward, body down, turned towards the shuttle, and held for a moment.
        const hit = p.swing, after = hit && !hit.miss ? m.time - hit.at : 9, soon = m.state === 'rally' && s.last !== p.id && s.path && s.path.pts[Math.min(s.path.pts.length - 1, s.i + 14)], reach = soon && Math.hypot(soon.x - p.x, soon.z - p.z);
        const down = !air && !ended && after < 0.42 ? hit.low || 0 : !air && soon && soon.y < 0.95 && soon.z * f > 0 && reach < 2 ? Math.min(1, (1 - soon.y) / 0.6) : 0;
        a.down = ease(a.down || 0, down, down > (a.down || 0) ? 20 : 7, dt);
        if (a.down > 0.02) {
          const l = a.down, at = after < 0.42 ? hit : soon || p, side = Math.atan2(at.x - p.x, at.z - p.z), turn = Math.atan2(Math.sin(side - face), Math.cos(side - face)), tall = a.height / 1.7;
          a.root.rotation.y += Math.max(-0.95, Math.min(0.95, turn)) * l * 0.8; a.root.position.y -= 0.17 * l * tall;
          a.legs[0].rotation.x += (-1.05 - a.legs[0].rotation.x) * l; a.legs[1].rotation.x += (0.95 - a.legs[1].rotation.x) * l; a.body.rotation.x += (0.62 - a.body.rotation.x) * l; a.head.rotation.x += (-0.42 - a.head.rotation.x) * l;
        }

        // The racket arm: ready, drawn back as the shuttle arrives, at the shuttle on contact, then through.
        const w = p.swing, since = w ? m.time - w.at : 9, want = V(-0.15, 0.72, 0.62); let rate = 12;
        const mine = m.state === 'rally' && s.last !== p.id && s.path, near = mine && Math.hypot(s.x - p.x, s.y - 1.1, s.z - p.z) < 4.2;
        if (won) want.set(-0.25 + Math.sin(this.time * 9) * 0.25, 1, 0.1); else if (sad) want.set(-0.2, -0.9, 0.35);
        else if (a.down > 0.25) want.set(-0.25, -0.12, 0.95); else if (p.wait || near) want.set(-0.35, 0.72, -0.62);
        if (m.state === 'serve' && m.server === n) want.set(-0.35, -0.45, -0.55);
        if (since < 0.5) {
          const arm = a.arms[0], from = arm.getWorldPosition(V(0, 0, 0)), hitAt = V(w.x, w.y, w.z).sub(from).applyQuaternion(a.body.getWorldQuaternion(new T.Quaternion()).invert()).normalize();
          if (since < 0.05) { want.copy(hitAt); rate = 200; if (hitAt.x * 1 > -0.2) a.body.rotation.z = -hitAt.x * 0.25; if (a.down < 0.25) a.body.rotation.x = hitAt.y > 0.5 ? 0.28 : 0.4; }
          else if (since < 0.28) { want.copy(hitAt.y > 0 ? V(0.75, -0.35, 0.6) : a.down > 0.25 ? V(0.1, 0.5, 0.86) : V(0.35, 0.85, 0.5)); rate = 18; }
        }
        a.dir.lerp(want.normalize(), 1 - Math.exp(-rate * dt)); if (a.dir.lengthSq() < 0.02) a.dir.set(0, 0.2, 1); a.dir.normalize(); this.point(a.arms[0], a.dir.clone());
        const off = won ? V(0.3, 1, 0.1) : sad ? V(0.25, -1, 0.2) : near || p.wait ? V(0.25, 0.85, 0.5) : V(0.62, -0.4 - swing * 0.3, 0.55 + swing * 0.4);
        if (m.state === 'serve' && m.server === n) off.set(0.05, 0.02, 1);
        a.off.lerp(off.normalize(), 1 - Math.exp(-10 * dt)); if (a.off.lengthSq() < 0.02) a.off.set(0, 0, 1); a.off.normalize(); this.point(a.arms[1], a.off.clone());
      });
    }

    objects(dt, playing) {
      const m = this.match, s = m.shuttle, b = this.birdie;
      b.position.set(s.x, Math.max(0.06, s.y), s.z);
      const next = s.path && s.path.pts[s.i + 1], way = next ? V(next.x - s.x, next.y - s.y, next.z - s.z) : s.path ? null : V(0, 1, 0);
      if (way && way.lengthSq() > 1e-7) b.quaternion.slerp(new T.Quaternion().setFromUnitVectors(UP, way.normalize()), Math.min(1, dt * 22));
      this.shade.position.set(s.x, 0.016, s.z); this.shade.scale.setScalar(1.7 - Math.min(1, s.y / 7)); this.shade.material.opacity = 0.62 - Math.min(0.35, s.y * 0.05);
      if (playing && (!this.close || (this.beat = (this.beat || 0) + 1) % 3 === 0)) { this.past.unshift(b.position.clone()); this.past.length = Math.min(this.past.length, this.long); }
      this.powers(dt);
      for (const k of this.marks) { k.goal.age += dt; k.aim.age += dt; }
      const t = m.target; this.target.visible = !!t && m.state !== 'point'; if (t) { this.target.position.set(t.x, 0.004, t.z); this.target.scale.setScalar(t.r); }
      this.burstAge += dt; this.burst.visible = this.burstAge < 0.16; if (this.burst.visible) { this.burst.scale.setScalar(this.burstSize * (0.5 + this.burstAge * 5)); this.burst.material.opacity = 1 - this.burstAge * 5; }
      this.arena.tape.position.z = Math.sin(this.time * 60) * Math.max(0, 0.05 - (this.time - (this.netHit ?? -9)) * 0.12);
    }

    /* What depends on who is looking: signs meant for that player, and flat things that must face them. */
    facing(who) {
      const m = this.match, s = m.shuttle, b = this.birdie, cam = this.camera, you = m.players[who], k = you.mark, { goal, aim } = this.marks[who];
      b.scale.setScalar(Math.max(1, cam.position.distanceTo(b.position) * (this.w < this.tall ? 0.085 : 0.075) * Math.min(1.5, 700 / this.tall)));
      const pos = this.trail.geometry.attributes.position, col = this.trail.geometry.attributes.color, might = GLOW[this.might], hot = s.kind === 'smash' || !!might, side = V(0, 0, 0), tint = new T.Color(might || (hot ? '#ffd23f' : '#ffffff'));
      for (let i = 0; i < this.long; i++) {
        const p = this.past[Math.min(i, this.past.length - 1)] || b.position, q = this.past[Math.min(i + 1, this.past.length - 1)] || p; side.copy(q).sub(p); if (side.lengthSq() < 1e-6) side.set(0, 0.001, 0);
        side.cross(V(0, 0, 0).copy(cam.position).sub(p)).normalize().multiplyScalar((might ? 0.24 : hot ? 0.15 : 0.085) * (1 - i / this.long));
        pos.setXYZ(i * 2, p.x + side.x, p.y + side.y, p.z + side.z); pos.setXYZ(i * 2 + 1, p.x - side.x, p.y - side.y, p.z - side.z); const o = s.path ? (hot ? 0.8 : 0.45) * (1 - i / this.long) : 0;
        col.setXYZW(i * 2, tint.r, tint.g, tint.b, o); col.setXYZW(i * 2 + 1, tint.r, tint.g, tint.b, o);
      }
      pos.needsUpdate = col.needsUpdate = true;

      // The ring shrinks onto the spot as the shuttle comes down to hitting height.
      this.spot.visible = !!k && m.state === 'rally' && s.last === 1 - who;
      if (this.spot.visible) {
        const left = Math.max(0, k.at - m.time), out = k.out && m.level.d < 0.5, color = out ? this.arena.look.out : YOU; this.spot.position.set(k.x, 0, k.z);
        this.closing.scale.setScalar(0.45 + left * 1.25); this.closing.material.opacity = left ? 0.95 : Math.max(0, 1 - (m.time - k.at) * 3); this.spotFill.material.color.set(color); this.spotEdge.material.color.set(color); this.spotFill.material.opacity = left ? 0.35 : 0.85;
      }
      this.feet.visible = !this.close; this.feet.position.set(you.x, 0.018, you.z); this.feet.scale.setScalar(1 - Math.min(0.4, you.y * 0.5));
      this.goal.position.set(goal.x, 0.02, goal.z); this.goal.material.opacity = Math.max(0, 0.9 - goal.age * 1.6); this.goal.scale.setScalar((goal.big ? 1.8 : 1) + goal.age * (goal.big ? 3 : 1.5));
      this.aim.visible = aim.age < 0.9 && !this.close; this.aim.position.set(aim.x, 0, aim.z); this.aim.children.forEach(o => { o.material.opacity = Math.max(0, 1 - aim.age * 1.1); }); this.aim.children[0].scale.setScalar(1.5 - Math.min(0.5, aim.age * 3));
      // Your serve: the box it has to land in lights up.
      this.box.visible = m.state === 'serve' && m.server === who && !!m.ready;
      if (this.box.visible) { this.box.position.set(m.box * C.halfWidth / 2, 0.0145, -you.side * (C.shortLine + C.halfLength) / 2); this.box.material.opacity = 0.38 + 0.17 * Math.sin(this.time * 5); }
      this.burst.quaternion.copy(cam.quaternion);
      m.players.forEach((p, n) => {
        const b = this.bars[n], e = p.energy; b.visible = e < 0.985 && m.state !== 'over' && !this.close; if (!b.visible) return;
        b.position.set(Math.max(-2.7, Math.min(2.7, p.x)), p.y + this.cast[n].height + 0.34, p.z); b.quaternion.copy(cam.quaternion); b.scale.setScalar(cam.position.distanceTo(b.position) / this.home.length() * (n === who ? 1 : 0.95)); b.children[1].scale.x = Math.max(0.001, e); b.children[1].material.color.set(e > 0.6 ? '#7be05a' : e > 0.3 ? '#ffb02e' : '#ff5540');
      });
      this.dizzy.children.forEach(o => o.quaternion.copy(cam.quaternion));
    }

    /* Special moves: a glow under whoever has one going, ice, the stomp, the tongue and seeing stars. */
    powers(dt) {
      const m = this.match; let ice = 0;
      m.players.forEach((p, n) => {
        const g = this.auras[n], on = p.armed || p.timed; g.visible = !!on && m.state !== 'over'; if (!on) return;
        const beat = 1 + Math.sin(this.time * 9) * 0.08; g.position.set(p.x, 0, p.z); g.scale.setScalar((p.timed === 'flamingo' ? p.reach / 0.6 : 1.25) * beat); g.children.forEach(c => c.material.color.set(GLOW[on])); g.children[0].material.opacity = p.timed === 'flamingo' ? 0.35 : 0.9; g.children[1].material.opacity = p.timed === 'flamingo' ? 0.1 : 0.34;
        if (p.timed === 'penguin') { ice = Math.min(0.72, p.left * 1.5); this.ice.position.z = -p.side * C.halfLength / 2; }
      });
      this.ice.material.opacity = ease(this.ice.material.opacity, ice, 8, dt); this.ice.visible = this.ice.material.opacity > 0.01;
      this.waveAge += dt; this.wave.visible = this.waveAge < 0.6; if (this.wave.visible) { this.wave.scale.setScalar(0.4 + this.waveAge * 16); this.wave.material.opacity = 1 - this.waveAge / 0.6; }
      m.players.forEach((p, n) => {
        const a = this.cast[n], wet = this.sweat[n]; wet.visible = p.energy < 0.4 && m.state !== 'over';
        if (wet.visible) wet.children.forEach((d, i) => { const t = (this.time * 1.3 + i * 0.25) % 1, w = i * 1.57 + 0.6; d.position.set(p.x + Math.cos(w) * (0.22 + t * 0.32), p.y + a.height * 0.86 + t * 0.5 - t * t * 0.85, p.z + Math.sin(w) * (0.22 + t * 0.32)); d.scale.setScalar(1 - t * 0.6); });
      });
      m.players.forEach((p, n) => {
        if (!p.dash || p.y > 0 || Math.hypot(p.vx, p.vz) < 1.2 || (this.kick[n] += dt) < 0.04) return;
        this.kick[n] = 0; Object.assign(this.puffs[this.nextPuff++ % 28], { age: 0, x: p.x - p.vx * 0.05 + (Math.random() - 0.5) * 0.3, z: p.z - p.vz * 0.05 + (Math.random() - 0.5) * 0.3, up: 0.1 + Math.random() * 0.25 });
      });
      this.dust.visible = this.puffs.some(f => f.age < 0.45);
      if (this.dust.visible || dt) { const at = new T.Matrix4(); this.puffs.forEach((f, i) => { f.age += dt; const t = Math.min(1, f.age / 0.45), r = Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)) * 1.15; this.dust.setMatrixAt(i, at.makeScale(r, r * 0.8, r).setPosition(f.x, 0.08 + t * f.up, f.z)); }); this.dust.instanceMatrix.needsUpdate = true; }
      const dazed = m.players.find(p => p.stun > 0); this.dizzy.visible = !!dazed; if (dazed) { const top = this.cast[dazed.id].height + 0.12; this.dizzy.children.forEach((s, i) => { const a = this.time * 5 + i * 1.57; s.position.set(dazed.x + Math.cos(a) * 0.36, dazed.y + top + Math.sin(a * 2) * 0.03, dazed.z + Math.sin(a) * 0.36); }); }
      const licker = m.players.find(p => p.swing && p.swing.tongue && m.time - p.swing.at < 0.24); this.tongue.visible = !!licker;
      if (licker) { const w = licker.swing, from = this.cast[licker.id].head.getWorldPosition(V(0, 0, 0)); from.z -= licker.side * 0.2; from.y += 0.05; const way = V(w.x, w.y, w.z).sub(from), t = (m.time - w.at) / 0.24, far = Math.max(0.05, way.length() * (t < 0.35 ? 1 : 1.54 * (1 - t))); this.tongue.position.copy(from); this.tongue.quaternion.setFromUnitVectors(UP, way.normalize()); this.tongue.scale.set(1, far, 1); this.tongue.children[0].position.y = 1; this.tongue.children[0].scale.set(1, 1 / far, 1); }
    }
    /* Somebody ran into the barrier. */
    crash(e) { this.burst.position.set(e.x, 0.55, e.z); this.burstAge = 0; this.burstSize = e.hard ? 1.6 : 0.8; this.burst.material.color.set('#fff3df'); if (e.hard) this.shake = Math.max(this.shake, 1.6); }
    /* A special move leaves the racket. */
    unleash(e) {
      const p = this.match.players[e.who]; this.next = e.animal; if (e.animal !== 'elephant' && e.animal !== 'kangaroo') return;
      this.wave.position.set(p.x, 0.021, p.z); this.wave.material.color.set(GLOW[e.animal]); this.waveAge = 0; this.shake = e.animal === 'elephant' ? 3 : 2;
    }
    showGoal(x, z, who = 0, big = false) { this.marks[who].goal = { x, z, big, age: 0 }; }
    showAim(x, z, who = 0) { this.marks[who].aim = { x, z, age: 0 }; }
    contact(e) { this.might = this.next || ''; this.next = ''; this.burst.position.set(e.x, e.y, e.z); this.burstAge = 0; this.burstSize = this.might ? 2.3 : e.kind === 'smash' ? 1.7 : 0.7 + e.q * 0.3; this.burst.material.color.set(GLOW[this.might] || (e.kind === 'smash' ? '#ffd23f' : '#ffffff')); this.past = []; if (e.kind === 'smash') this.shake = Math.max(this.shake, 1); }

    /* Points the camera for one player: from behind their end, or close in for a replay. */
    film(who, dt = 0) {
      const cam = this.camera, f = who ? -1 : 1, c = this.close;
      if (c) {
        const s = this.match.shuttle, lean = c.x > 0 ? -1 : 1, at = V(s.x * 0.45 + c.x * 0.4, Math.max(0.9, Math.min(1.9, s.y * 0.45 + 0.5)), s.z * 0.6 + (c.z - f * 3) * 0.4); c.look = c.look || at; c.look.lerp(at, 1 - Math.exp(-3.5 * dt));
        cam.up.copy(UP); cam.position.set(c.x * 0.75 + lean * 1.7, 2.5, c.z + f * 5.6); cam.lookAt(c.look); return;
      }
      const j = calm.matches ? 0 : this.shake * 0.09, d = this.drift[who];
      cam.up.set(0, f, 0); cam.position.set(f * (this.home.x + d + Math.sin(this.time * 91) * j), this.home.y + Math.cos(this.time * 77) * j, f * this.home.z); cam.lookAt(f * (this.look.x + d * 0.75), this.look.y, f * this.look.z);
    }

    /* A point on the glass to a spot on the floor as player `who` sees it, and back again. */
    floorAt(px, py, who = 0) {
      this.film(who); this.camera.updateMatrixWorld(); const y = this.split && !who ? py - this.h / 2 : py;
      const ray = new T.Raycaster(); ray.setFromCamera(new T.Vector2(px / this.w * 2 - 1, 1 - y / this.tall * 2), this.camera); const { origin: o, direction: d } = ray.ray, f = who ? -1 : 1;
      const t = d.y < -0.02 ? -o.y / d.y : 60; return { x: o.x + d.x * t, z: f * Math.max(-12, f * (o.z + d.z * t)) };
    }
    glass(x, y, z, who = 0) { this.film(who); this.camera.updateMatrixWorld(); const v = V(x, y, z).project(this.camera); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.tall + (this.split && !who ? this.h / 2 : 0) }; }
  };
}

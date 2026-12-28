/* Prizes for winning cups: hats, rackets and court colours. The Bronze Cup opens one, Silver two and Gold
 * three, in the order they are listed. The list itself knows nothing about the screen; the hats at the
 * bottom are only built in a browser. */
{
  const BM = globalThis.BM;
  BM.PRIZES = [
    { id: 'cap', kind: 'hat', name: 'Cap' }, { id: 'mint', kind: 'racket', name: 'Mint racket', color: '#35d6a0' }, { id: 'pink', kind: 'court', name: 'Pink court', color: '#cf4f88' },
    { id: 'party', kind: 'hat', name: 'Party hat' }, { id: 'candy', kind: 'racket', name: 'Candy racket', color: '#ff6fb1' }, { id: 'grass', kind: 'court', name: 'Grass court', color: '#3f8a38' },
    { id: 'bobble', kind: 'hat', name: 'Bobble hat' }, { id: 'ice', kind: 'racket', name: 'Ice racket', color: '#7fe0ff' }, { id: 'purple', kind: 'court', name: 'Purple court', color: '#6b41b5' },
    { id: 'crown', kind: 'hat', name: 'Crown' }, { id: 'gold', kind: 'racket', name: 'Gold racket', color: '#ffc72e' }, { id: 'night', kind: 'court', name: 'Night court', color: '#23204a' },
  ];
  BM.prize = (kind, id) => BM.PRIZES.find(p => p.kind === kind && p.id === id);
  /* How many prizes a list of cup wins has opened. Used for saves from before there were prizes. */
  BM.opened = trophies => Math.min(BM.PRIZES.length, trophies.reduce((n, won, cup) => n + won.length * (cup + 1), 0));
  /* The new prizes for winning `cup` when `had` are open already. */
  BM.winPrizes = (had, cup) => BM.PRIZES.slice(had, had + cup + 1);

  if (globalThis.THREE) {
    const T = THREE, { put, ball, paint } = BM.shapes;
    // Where a hat sits on each head: height, size, and how far forward.
    const HEADS = { fox: [0.2, 0.95, -0.01], panda: [0.235, 1.1, -0.02], kangaroo: [0.2, 0.68, 0.01], cheetah: [0.19, 0.95, -0.01], penguin: [0.225, 1, -0.01], elephant: [0.225, 1.1, -0.01], flamingo: [0.095, 0.6, 0.03], frog: [0.175, 0.88, -0.03] };
    const HATS = {
      cap(g) { const c = paint('#e5533d'), w = paint('#fff3df'); put(g, new T.SphereGeometry(0.19, 24, 12, 0, 6.3, 0, 1.6), c); put(g, ball(0.15, 0.016, 0.15), w, 0, 0.012, 0.19); put(g, ball(0.025), w, 0, 0.19, 0); },
      party(g) {
        const m = paint('#fff', { map: BM.picture(128, 64, (c, w, h) => { ['#3d7bf0', '#ffd23f', '#e5533d', '#ffd23f'].forEach((k, i) => { c.fillStyle = k; c.fillRect(0, i * h / 4, w, h / 4 + 1); }); }) });
        put(g, new T.ConeGeometry(0.14, 0.38, 24), m, 0, 0.18, 0); put(g, ball(0.045), paint('#fb7f97'), 0, 0.38, 0);
      },
      bobble(g) { const c = paint('#3d7bf0'), w = paint('#fffaf0'); put(g, new T.SphereGeometry(0.185, 24, 12, 0, 6.3, 0, 1.6).scale(1, 1.15, 1), c); put(g, new T.TorusGeometry(0.18, 0.04, 10, 28).rotateX(Math.PI / 2), w, 0, 0.02, 0); put(g, ball(0.07), w, 0, 0.255, 0); },
      crown(g) { const c = new T.MeshStandardMaterial({ color: '#ffc72e', metalness: 0.4, roughness: 0.25, emissive: '#ffb300', emissiveIntensity: 0.2, side: T.DoubleSide }), red = paint('#e5533d'); put(g, new T.CylinderGeometry(0.18, 0.155, 0.1, 28, 1, true), c, 0, 0.06, 0); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; put(g, new T.ConeGeometry(0.05, 0.12, 4), c, Math.sin(a) * 0.17, 0.155, Math.cos(a) * 0.17); put(g, ball(0.022), red, Math.sin(a) * 0.175, 0.225, Math.cos(a) * 0.175); } },
    };
    BM.hat = (id, animal) => { const g = new T.Group(); HATS[id](g); if (animal) { const [y, s, z] = HEADS[animal]; g.position.set(0, y, z); g.scale.setScalar(s); g.rotation.x = -0.05; } return g; };
  }
}

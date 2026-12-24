// The view: from the map to the screen and back, from every side and at every zoom. Nothing here needs a browser.
const test = require('node:test'),
  assert = require('node:assert'),
  GT = require('./load.js');
require('../js/render.js');

const N = GT.N,
  V = N + 1; // squares and corners along one side of the map
// Land with hills, a hollow and a pond, the same every time.
function hills() {
  GT.R = GT.rng(5);
  GT.newGame({ biome: 'park', seed: 77, mode: 'sandbox', name: 'Test' });
  const W = GT.W;
  for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) W.h[y * V + x] = 2 + Math.sin(x * 0.21) * 1.1 + Math.cos(y * 0.17) * 0.9;
  W.rev++;
  return W;
}
const look = (x, y, z, r) => {
  Object.assign(GT.view, { w: 1280, h: 800, x, y, z, r });
};

test('from the map to the screen and back, on sloping land, from all four sides', () => {
  const W = hills();
  let seen = 0;
  for (let r = 0; r < 4; r++)
    for (const z of [0.35, 1, 2.5]) {
      look(48, 48, z, r);
      for (let y = 6.3; y < N - 6; y += 3.7)
        for (let x = 6.1; x < N - 6; x += 3.3) {
          if (GT.hiddenAt(x, y) > 0) continue;
          const s = GT.toScreen(x, y),
            p = GT.fromScreen(s.x, s.y);
          seen++;
          assert.ok(
            GT.dist(p.x, p.y, x, y) < 0.12,
            `side ${r}, zoom ${z}: (${x.toFixed(1)}, ${y.toFixed(1)}) came back as (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`,
          );
        }
    }
  assert.ok(seen > 4000, `only ${seen} places could be seen`);
});

test('what the view looks at is in the middle of the screen, and higher things are higher up', () => {
  hills();
  for (let r = 0; r < 4; r++) {
    look(40.5, 52.5, 1, r);
    const s = GT.toScreen(40.5, 52.5);
    assert.ok(Math.abs(s.x - 640) < 0.01 && Math.abs(s.y - 400) < 0.01);
    const up = GT.toScreen(40.5, 52.5, GT.heightAt(GT.W, 40.5, 52.5) + 1);
    assert.ok(Math.abs(s.y - up.y - 40) < 0.01 && Math.abs(s.x - up.x) < 0.01);
  }
});

test('a square is twice as wide as it is high on the screen, at any zoom and from any side', () => {
  const W = hills();
  W.h.fill(2);
  W.rev++;
  for (let r = 0; r < 4; r++)
    for (const z of [0.5, 1, 2]) {
      look(48, 48, z, r);
      const c = [
          [50, 50],
          [51, 50],
          [51, 51],
          [50, 51],
        ].map(p => GT.toScreen(p[0], p[1])),
        xs = c.map(p => p.x),
        ys = c.map(p => p.y);
      assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - 64 * z) < 0.01);
      assert.ok(Math.abs(Math.max(...ys) - Math.min(...ys) - 32 * z) < 0.01);
    }
});

test('turning goes round in four steps and keeps the middle', () => {
  hills();
  GT.settings = Object.assign({}, GT.settings, { motion: false });
  look(30, 60, 1, 0);
  const seen = [];
  for (let i = 0; i < 4; i++) {
    seen.push(GT.view.r);
    GT.turn(1);
    assert.ok(Math.abs(GT.view.x - 30) < 0.01 && Math.abs(GT.view.y - 60) < 0.01);
  }
  assert.deepEqual(seen.slice().sort(), [0, 1, 2, 3]);
  assert.equal(GT.view.r, seen[0]);
});

test('zooming keeps the place under the finger, and stays within its limits', () => {
  hills();
  GT.S.demo = true; // land that floats by itself, as on the title page
  GT.settings = Object.assign({}, GT.settings, { motion: false });
  for (let r = 0; r < 4; r++) {
    look(48, 48, 1, r);
    const a = GT.fromScreen(800, 300);
    GT.zoomBy(1.4, 800, 300);
    const b = GT.toScreen(a.x, a.y);
    assert.ok(Math.hypot(b.x - 800, b.y - 300) < 6, `side ${r}: moved by ${Math.hypot(b.x - 800, b.y - 300).toFixed(1)}`);
    for (let i = 0; i < 20; i++) GT.zoomBy(2, 640, 400);
    assert.ok(GT.view.z <= 2.5 + 1e-9);
    for (let i = 0; i < 20; i++) GT.zoomBy(0.5, 640, 400);
    assert.ok(GT.view.z >= 0.35 - 1e-9);
  }
});

test('dragging moves the land with the finger and never loses it', () => {
  hills();
  GT.S.demo = true; // land that floats by itself, as on the title page
  for (let r = 0; r < 4; r++) {
    look(48, 48, 1, r);
    const W = GT.W;
    W.h.fill(2);
    W.rev++;
    const a = GT.fromScreen(640, 400);
    GT.panBy(50, 20);
    const s = GT.toScreen(a.x, a.y);
    assert.ok(Math.abs(Math.abs(s.x - 640) - 50) < 1 && Math.abs(Math.abs(s.y - 400) - 20) < 1);
    for (let i = 0; i < 60; i++) GT.panBy(400, 300);
    assert.ok(GT.view.x >= -8 && GT.view.x <= N + 8 && GT.view.y >= -8 && GT.view.y <= N + 8);
  }
});

test('a hill hides the ground behind it, and nothing is hidden on level land', () => {
  const W = hills();
  W.h.fill(1);
  W.rev++;
  look(48, 48, 1, 0);
  assert.ok(!(GT.hiddenAt(45, 45) > 0));
  for (let y = 48; y <= 53; y++) for (let x = 48; x <= 53; x++) W.h[y * V + x] = 7;
  W.rev++;
  assert.ok(GT.hiddenAt(46.5, 46.5) > 0, 'just behind the hill');
  assert.ok(!(GT.hiddenAt(58, 58) > 0), 'in front of the hill');
  GT.view.r = 2;
  assert.ok(!(GT.hiddenAt(46.5, 46.5) > 0), 'seen from the other side');
});

test('with country round the land the camera goes past the edge, further out, and comes home', () => {
  GT.newGame({ biome: 'park', seed: 7 });
  const G = GT.region(GT.W), t = G.towns[3];
  GT.settings = Object.assign({}, GT.settings, { motion: false });
  for (let r = 0; r < 4; r++) {
    look(48, 48, 1, r);
    assert.ok(!GT.awayFromHome());
    GT.look(t.x, t.y, 0.5, 0);
    assert.ok(GT.awayFromHome());
    assert.equal(GT.fromScreen(640, 400), null, 'nothing can be built there');
    const p = GT.outAt(900, 250), q = GT.toScreen(p.x, p.y);
    assert.ok(Math.hypot(q.x - 900, q.y - 250) < 4);
    GT.panBy(50, 20);
    const s = GT.toScreen(p.x, p.y);
    assert.ok(Math.hypot(s.x - q.x - 50, s.y - q.y - 20) < 1);
    for (let i = 0; i < 80; i++) GT.panBy(900, 700);
    assert.ok(Math.abs(GT.view.x - 48) <= GT.FAR + 1 && Math.abs(GT.view.y - 48) <= GT.FAR + 1);
    for (let i = 0; i < 20; i++) GT.zoomBy(0.5, 640, 400);
    assert.equal(GT.view.z, GT.FAR_ZOOM);
    assert.ok(GT.comeHome(0));
    assert.ok(!GT.awayFromHome() && !GT.comeHome(0));
  }
});

// Turns the company into a list of things that stand on the map, for land/view3d.js.
import { N } from '../land/data.js';
import { X, Y } from '../land/geology.js';
import { cellOf, buyer, RIVAL, stageOf, see } from './company.js';

// How each rank looks: which model, how many, how big. A higher rank must be plain to see from the air.
const GRID = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0], [2, 1]], LOOK = {
  tank: [null, ['tank', 1, .55], ['tank', 2, .62], ['tank', 4, .66], ['tank', 4, .92], ['tank', 6, 1]], clean: [null, ['sep', 1, .7], ['sep', 2, .74], ['sep', 2, 1.02], ['refine', 1, 1], ['refine', 1, 1.45]],
  out: [null, ['pump', 1, .5], ['pump', 2, .5], ['pump', 1, .8], ['pump', 2, .8], ['pump', 2, 1.1]], camp: [null, null, ['office', 1, .55], ['office', 1, .8], ['office', 2, .8], ['office', 4, .82]] }, PUMP = [['head', 1], ['jack', .62], ['jack', .84], ['jack', 1.1], ['esp', .95], ['esp', 1.25]], SIZE = { 3: 'p6', 4: 'p12', 5: 'p24' };
const CAMP = [-6.6, .5];
export function scene(g, sel, go) {
  const items = [], sites = [], pipes = [], nodes = [], flow = { nodes: {}, pipes: {} }, tags = [], scans = [], spot = (p, q) => { const i = cellOf(p, q); return [X(i), Y(i), i]; };
  for (const p of g.plots) {
    const tag = (text, cls, o = {}) => tags.push({ id: 'p' + p.id, i: p.i, text, cls: cls + (sel === p.id ? ' sel' : ''), y: 4, go: () => go(p.id), ...o });
    if (p.scanning) scans.push({ id: p.id, i: p.i, kind: p.scanning.level > 1 ? 'vibro' : 'jeep' });
    if (p.owner === 0) { for (const b of (g.round?.over ? [] : p.by || [])) if (g.day >= b.from && g.day <= b.to) scans.push({ id: 'v' + p.id + b.who, i: p.i + 3, kind: 'jeep' }); tag(p.scanning ? `${p.name}: scanning` : p.lot ? `${p.name}: ${p.scan ? `${Math.round(see(g, p).chance * 100)}% chance` : 'rumour'}` : `${p.name}: sale in ${Math.max(0, p.sale - g.day)} days`, 'sale'); continue; }
    if (p.owner > 1) { const [x, y, i] = spot(p, 5); sites.push({ key: 'r' + p.id, i, r: .9, track: true }); items.push({ id: 'r' + p.id, model: p.theirs ? 'derrick' : p.result === 'oil' ? 'jack' : 'cap', x, y, s: p.theirs ? .9 : .8, tint: p.result === 'oil' ? RIVAL[p.owner - 2].colour : undefined }); tag(`${p.name}: ${RIVAL[p.owner - 2].name}`, 'rival', { near: 90 }); continue; }
    const jobs = p.jobs.filter(j => j.start != null), at = what => jobs.find(j => j.what === what);
    for (const w of p.wells) { const [x, y, i] = spot(p, w.slot); sites.push({ key: 'w' + w.id, i, r: 1, track: true }); const j = p.jobs.find(j => j.what === 'pump' && j.well === w.id && j.start != null); items.push(w.state === 'drilling' ? { id: 'w' + w.id, model: g.rig > 1 ? 'derrick' : 'cable', x, y, s: .92 } : w.state === 'dry' ? { id: 'w' + w.id, model: 'cap', x, y } : j && !w.pump ? { id: 'w' + w.id, stage: stageOf(j), x, y, s: .72 } : { id: 'w' + w.id, model: PUMP[w.pump][0], x, y, s: PUMP[w.pump][1], on: w.rate > 0 }); if (j && w.pump) items.push({ id: 'j' + j.id, stage: stageOf(j), x: x + 1.3, y: y + .3, s: .4 }); }
    if (p.hole) { const [x, y, i] = spot(p, p.hole.slot); sites.push({ key: 'h' + p.id + p.hole.slot, i, r: 1, track: true }); items.push({ id: 'h' + p.id, model: g.rig > 1 ? 'derrick' : 'cable', x, y, s: .92, on: false }); }
    const site = at('site'); for (const key of ['tank', 'clean', 'out', 'camp']) {
      const [cx, cy] = key === 'camp' ? [X(p.i) + CAMP[0], Y(p.i) + CAMP[1]] : spot(p, key), i = Math.round(cy) * N + Math.round(cx), L = LOOK[key][p.parts[key]], j = at(key); if (site && key !== 'camp') { sites.push({ key: key + p.id, i, r: 1.2, track: key === 'out' }); items.push({ id: key + p.id, stage: stageOf(site), x: cx, y: cy, s: .7 }); }
      if (L) { sites.push({ key: key + p.id + p.parts[key], i, r: 1.1 + L[1] * .25, track: key === 'out' }); for (let n = 0; n < L[1]; n++) { const [a, b] = GRID[n]; items.push({ id: key + p.id + n, model: L[0], x: cx + (a - (L[1] > 1 ? .5 : 0)) * 1.75 * Math.max(.72, L[2]), y: cy + b * 1.7 * Math.max(.72, L[2]), s: L[2], on: (p.rate || 0) > 0 }); } }
      if (j) items.push({ id: 'j' + j.id, stage: stageOf(j), x: cx + (key === 'camp' ? 0 : .2), y: cy + 3, s: .82 });
    }
    if (p.pipe) { pipes.push({ id: p.id, path: p.pipe.path, kind: 'oil', size: SIZE[p.parts.out] || 'p6' }); flow.pipes[p.id] = { flow: p.soldToday || 0 }; } else if (p.parts.out) { nodes.push({ id: p.id, i: cellOf(p, 'out'), key: 'tank' }); flow.nodes['n' + p.id] = { truck: g.hold ? 0 : (p.soldToday || 0) > 1 ? Math.max(200, p.soldToday * 2) : 0, to: buyer(g, p.buyer).name }; }
    const first = jobs[0]; tag(p.hole ? `${p.name}: rig waiting for you` : first ? `${p.name}: building, ${Math.max(1, first.days - first.done)} days left` : p.rate > 1 ? `${p.name}: ${Math.round(p.rate).toLocaleString('en-GB')} barrels a day` : p.name, 'mine');
  }
  return { items, sites, pipes, nodes, flow, tags, scans, day: g.day };
}
// Outlines on the ground: white for land on offer, warmer where the scans look good; yours in red; rivals in their colours.
export function paint(g, sel) {
  return (x, s) => { for (const p of g.plots) { const a = (X(p.i) - 7) * s, b = (Y(p.i) - 7) * s, w = 14.5 * s, h = 14 * s, c = p.owner === 1 ? '#ffae3b' : p.owner > 1 ? RIVAL[p.owner - 2].colour : '#ffffff'; if (p.owner === 0 && p.scan) { const q = see(g, p).chance; x.fillStyle = q > .5 ? `rgba(255,170,50,${(q - .5) * .7})` : `rgba(120,150,170,${(.5 - q) * .5})`; x.fillRect(a, b, w, h); } if (p.owner === 0) x.setLineDash([16, 9]); x.lineWidth = sel === p.id ? 2.6 : 1.8; x.strokeStyle = c; x.strokeRect(a, b, w, h); x.setLineDash([]); } };
}

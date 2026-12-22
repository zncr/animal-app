/* A career as a file: packed up to keep, and checked before it is let back in. A copy may have come from
 * someone else or been changed on the way, so nothing in it is trusted until it has been through here. */
(function (root) {
  'use strict';
  const RM = root.RM, APP = 'pit-wall-manager', V = 1, SHORT = 'PITWALL1:';
  const COL = /^#[0-9a-f]{3,8}$/i, bad = why => { throw new Error(why); }, odd = 'This is not a career from this game.', hurt = 'This copy is damaged or incomplete, so it was not loaded.';

  RM.packCareer = (S, race, when) => JSON.stringify({ app: APP, v: V, saved: when, season: S, race: race || null });
  RM.careerFile = S => `pit-wall-${(S.teams[S.team].name.normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'team').toLowerCase()}-season-${S.year + S.past}-race-${Math.min(S.rounds, S.round + 1)}.json`;

  // Text from the file ends up on the page, so it may not carry mark-up. The only tag the game writes itself is <b>.
  const plain = s => s.replace(/<(?!\/?b>)|"/g, '').replace(/(<\/?b)?>/g, (m, tag) => tag ? m : '');
  const tidy = (v, deep) => {
    if (typeof v === 'string') return plain(v); if (!v || typeof v !== 'object') return v; if (deep > 12) bad(hurt); if (Array.isArray(v)) return v.map(q => tidy(q, deep + 1));
    const o = {}; for (const k of Object.keys(v)) if (k !== '__proto__') o[plain(k)] = tidy(v[k], deep + 1); return o;
  };
  const whole = v => Number.isInteger(v) && v >= 0;

  // Reads a copy. Returns { season, race, saved }, or throws an Error that says in plain words what is wrong.
  RM.readCareer = function (text) {
    let q; try { q = JSON.parse(String(text).trim()); } catch (e) { bad(/^\s*\{/.test(text) ? hurt : odd); }
    if (!q || q.app !== APP) bad(odd); if (!(q.v <= V)) bad('This copy was made by a newer version of the game. Reload the page and try again.');
    q = tidy(q, 0); const S = q.season, P = S && S.P; if (!S || !P || !P.people || !S.W || !S.tally) bad(hurt);
    if (!Number.isFinite(S.seed) || !Number.isFinite(S.money) || !whole(S.year) || !whole(S.past) || !whole(S.round) || !whole(S.rounds) || S.round > S.rounds || S.rounds > 30 || !S.founded || !whole(S.team) || S.team > 9) bad(hurt);
    for (const [k, n] of [['teams', 10], ['dev', 10], ['bank', 10]]) if (!Array.isArray(S[k]) || S[k].length !== n || S[k].some(v => v === null || v === undefined)) bad(hurt);
    if (!Array.isArray(P.seats) || P.seats.length !== 20 || P.seats.some(k => !P.people[k] || !Number.isFinite(P.people[k].skill))) bad(hurt);
    if (!Array.isArray(S.results) || S.results.length !== S.round || S.results.some(r => !r || !Array.isArray(r.order) || r.order.length !== 20 || !Array.isArray(r.out))) bad(hurt);
    for (const t of S.teams) if (!t.name || !COL.test(t.col) || !COL.test(t.alt)) bad(hurt);
    const R = q.race; return { season: S, race: R && R.f && R.seed === S.seed && R.round === S.round && Array.isArray(R.f.cars) && R.f.cars.length === 20 ? R : null, saved: typeof q.saved === 'string' ? q.saved.slice(0, 40) : '' };
  };

  /* For copying as text, about a quarter of the size. Where the browser cannot squeeze it stays as it is. */
  const through = async (bytes, S) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(S)).arrayBuffer());
  RM.squeeze = async function (text) {
    if (!root.CompressionStream) return text; const b = await through(new TextEncoder().encode(text), new CompressionStream('deflate')); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return SHORT + btoa(s);
  };
  RM.expand = async function (text) {
    const s = String(text).replace(/^\uFEFF/, '').trim(); if (!s.startsWith(SHORT)) return s; if (!root.DecompressionStream) bad('This browser is too old to read a copied career. Try a saved file.');
    try { return new TextDecoder().decode(await through(Uint8Array.from(atob(s.slice(SHORT.length).replace(/\s+/g, '')), c => c.charCodeAt(0)), new DecompressionStream('deflate'))); } catch (e) { return bad(hurt); }
  };
})(typeof window !== 'undefined' ? window : globalThis);

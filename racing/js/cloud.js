/* The automatic backup. Inside Claude the game keeps one copy of the career online, in a place only the
 * player can read, so that it is there on their other devices too. One rule comes before everything else:
 * no copy is replaced, here or online, unless the other one already holds what it says or the player chose.
 *
 * Every save online carries a new `stamp`. This device remembers the last stamp it wrote or took over, and
 * a sum of the career as it was then. Another stamp online means another device has saved since; another
 * sum here means something has happened on this one. Only when both are so does the player have to choose. */
(function (root) {
  'use strict';
  const RM = root.RM, SOON = 4000, GAP = 20000, AGAIN = [15000, 60000, 300000], LONG = 10000, MOST = 250000;
  const sum = s => { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
  // The same career always gives the same sum, in whatever order its parts were put together.
  const flat = v => JSON.stringify(v, (k, q) => { if (!q || typeof q !== 'object' || Array.isArray(q)) return q; const o = {}; for (const n of Object.keys(q).sort()) o[n] = q[n]; return o; }), print = own => sum(flat(own.core));
  const within = (p, ms) => new Promise((ok, no) => { const t = setTimeout(() => no({ code: 'late' }), ms); Promise.resolve(p).then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); no(e); }); });

  /* `io` is what the page lends it: find() gives the online document or null, on() is the switch, copy() packs
   * the career up as { text, core } or gives null (core: what is compared, without the time), take(q) puts a copy in its place, place() says what the player
   * is doing ('start', 'free' or 'busy'), ask() shows the choice, taken(q) and tell() keep the screen up to date,
   * mark(v) reads or keeps the memory of this device.
   * States: none (cannot be done here), off, look, saving, saved, idle (will save when something changes), hold (will
   * ask at a better moment), ask, late (out of reach, trying again), full, and odd (the online copy cannot be used). */
  RM.cloud = function (io) {
    const C = { state: 'none', at: 0, pair: null, why: '' }, set = io.set || setTimeout, clear = io.clear || clearTimeout, now = io.now || Date.now; let doc = null, m = io.mark() || {}, busy = false, again = false, timer = 0, sent = 0, looked = 0, miss = 0;
    const be = s => { C.state = s; io.tell(); }, note = q => { m = Object.assign({}, m, q); io.mark(m); }, time = f => Date.parse(f && f.at) || 0;
    const plan = ms => { clear(timer); timer = set(() => { timer = 0; C.sync(); }, ms); };

    const fetch = async () => { const s = await within(doc.get(), LONG); if (s.metadata && s.metadata.fromCache) throw { code: 'late' }; looked = now(); return s.exists ? s.data() : null; };      // what this device remembers of it does not count
    const read = async f => { if (!(f.v <= 1) || typeof f.text !== 'string') throw new Error('The online copy was made by a newer version of the game. Reload the page and try again.'); return RM.readCareer(await RM.expand(f.text)); };
    const take = (q, f, had) => { if (!io.take(q)) { C.why = 'The online copy could not be opened, so nothing was changed.'; return be('odd'); } const own = io.copy(); note({ stamp: f.stamp, sum: own ? print(own) : '', trying: [] }); C.at = time(f); C.pair = null; be('saved'); io.taken(q, had); };

    async function once() {
      let far = await fetch();
      for (const [stamp, was] of m.trying || []) if (far && far.stamp === stamp) note({ stamp, sum: was, trying: [] });      // a save that seemed to fail did arrive
      if (m.erase) { if (far && far.stamp === m.stamp) { await within(doc.delete(), LONG); far = null; } note({ erase: false, stamp: '', sum: '', trying: [] }); }
      if (far && far.stamp !== m.stamp) {
        let q; try { q = await read(far); } catch (e) { C.why = /\.$/.test(e.message) && !/</.test(e.message) ? e.message : 'The online copy could not be read, so it was left alone.'; return be('odd'); }
        const own = io.copy(), h = own && print(own), where = io.place();
        if (own && h === sum(flat([q.season, q.race]))) note({ stamp: far.stamp, sum: h });      // the same career twice
        else {
          const spare = !own || (!!m.stamp && h === m.sum); if (spare && where === 'start') return take(q, far, !!own);
          if (where === 'busy' || !own) return be('hold'); C.pair = { q, far, spare }; be('ask'); return io.ask();
        }
      }
      const own = io.copy(), h = own && print(own); if (!own) return be('idle');
      if (h === m.sum && m.stamp) { C.at = time(far); return be(far ? 'saved' : 'idle'); }      // nothing new. If it was deleted from another device, wait until this career is played again
      be('saving'); const text = await RM.squeeze(own.text); if (text.length > MOST) return be('full');
      const stamp = now().toString(36) + Math.random().toString(36).slice(2, 12); note({ trying: (m.trying || []).slice(-3).concat([[stamp, h]]) });
      await within(doc.set({ v: 1, stamp, at: new Date(now()).toISOString(), text }), LONG); note({ stamp, sum: h, trying: [] }); C.at = sent = now(); be('saved');
    }
    // One look and at most one save at a time.
    C.sync = async () => {
      if (!doc || !io.on() || C.pair) return; if (busy) { again = true; return; } busy = true; clear(timer); timer = 0;
      try { await once(); miss = 0; } catch (e) {
        const k = e && e.code; if (k === 'revoked' || k === 'not_granted' || k === 'capability_disabled' || k === 'permission_denied') { doc = null; be('none'); }
        else { be(k === 'quota_exceeded' ? 'full' : 'late'); plan(AGAIN[Math.min(miss++, 2)]); }
      }
      busy = false; if (again) { again = false; if (!timer) plan(SOON); }
    };
    C.start = async () => {
      if (!io.may) return; be(io.on() ? 'look' : 'off'); const slow = setTimeout(() => { if (!doc) be('none'); }, LONG); doc = await Promise.resolve(io.find()).catch(() => null); clearTimeout(slow);
      if (!doc) return be('none'); if (!io.on()) return be('off'); be('look'); return C.sync();
    };
    C.touch = () => { if (doc && io.on() && !C.pair && !timer) plan(Math.max(SOON, GAP - (now() - sent))); };      // something was saved here
    C.flush = () => { if (timer && !miss) C.sync(); };                      // the page is about to go out of sight
    C.wake = () => { if (doc && (C.state === 'hold' || now() - looked > 10000)) return C.sync(); };      // back in sight, or at a good moment to ask
    C.turn = () => { clear(timer); timer = 0; C.pair = null; if (!doc) return; if (!io.on()) return be('off'); be('look'); return C.sync(); };
    C.pick = async there => {
      const p = C.pair; if (!p) return; if (!there) { C.pair = null; note({ stamp: p.far.stamp, sum: '' }); return C.sync(); }
      try { const f = await fetch(); if (f && f.stamp !== p.far.stamp) { p.q = await read(f); p.far = f; } } catch (e) { /* out of reach: the copy already read will do */ } take(p.q, p.far, p.spare);
    };
    C.replace = async () => { if (!doc || busy) return; try { const f = await fetch(); note({ stamp: f ? f.stamp : '', sum: '' }); } catch (e) { return be('late'); } return C.sync(); };      // the online copy is no use: write over it, as asked
    C.wipe = () => { C.pair = null; if (m.stamp) note({ erase: true }); if (io.on()) return C.sync(); };
    C.erase = async () => { if (!doc) return false; try { await within(doc.delete(), LONG); note({ stamp: '', sum: '', trying: [], erase: false }); return true; } catch (e) { return false; } };
    return C;
  };
  RM.cloud.sum = sum;
})(typeof window !== 'undefined' ? window : globalThis);

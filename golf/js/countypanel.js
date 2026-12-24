/* The county map: towns, roads, the neighbours and how far people come. Drawn as one picture whose places can be tapped (county.js). */
(function () {
  'use strict';
  const GT = globalThis.GT,
    P = GT.panels,
    safe = GT.safe,
    { V, A, m, btn, beep, oops } = P.parts;
  const w = 340,
    h = 290,
    X0 = w / 2,
    Y0 = h / 2 + 2,
    INK = '#1c2b33';
  const count = n => Math.round(n).toLocaleString('en-US');
  const LAND = { park: ['#a6d873', '#8cc75c', '#c9e58f'], links: ['#c9d683', '#b4c56b', '#e5dfa0'], desert: ['#f0cf93', '#e3b873', '#f7e2b4'], mountain: ['#a3cf8c', '#84b873', '#c4dda6'] };
  const SEASON = [null, ['#e6d264', 0.18], ['#d9973f', 0.3], ['#ffffff', 0.5]];
  // Near places are spread out and far ones drawn in, so that all fit. Not to scale, and the map says so.
  const out = miles => 50 + 92 * Math.min(1, Math.log(Math.max(1, miles) / 3) / Math.log(42 / 3));
  function spot(W, q) {
    const r = out(q.miles);
    let x = Math.cos(q.turn) * r * 1.04;
    if (W.biome === 'links' && x > 0) x *= 0.74; // the sea is on that side
    return [X0 + x, Y0 + Math.sin(q.turn) * r * 0.8];
  }
  const f = v => v.toFixed(1);
  const blob = (x, y, rx, ry, fill, more) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}" ${more || ''}/>`;
  function house(x, y, s, wall, roof) {
    return `<path d="M${f(x - s)} ${f(y)}v${f(-s * 1.1)}h${f(s * 2)}v${f(s * 1.1)}z" fill="${wall}"/><path d="M${f(x - s * 1.25)} ${f(y - s * 1.05)}L${f(x)} ${f(y - s * 2.2)}L${f(x + s * 1.25)} ${f(y - s * 1.05)}z" fill="${roof}"/>`;
  }
  function tower(x, y, s, high, wall) {
    let q = `<path d="M${f(x - s)} ${f(y)}v${f(-high)}h${f(s * 2)}v${f(high)}z" fill="${wall}"/><path d="M${f(x)} ${f(y)}v${f(-high)}h${f(s)}v${f(high)}z" fill="#1c2b33" opacity=".12"/>`;
    for (let k = 3; k < high - 2; k += 4) q += `<path d="M${f(x - s * 0.55)} ${f(y - k)}h${f(s * 1.1)}" stroke="#fff6c9" stroke-width="1.5" stroke-dasharray="1.6 1.4"/>`;
    return q;
  }
  // The more people, the more houses, and tall ones in the middle once it is a city.
  function town(t, x, y, i) {
    const r = GT.rng(GT.hash(t.name + i)),
      n = Math.round(Math.max(4, Math.min(34, (Math.log10(t.people) - 2.5) * 11))),
      R = 5 + Math.sqrt(n) * 3.1,
      L = [];
    for (let k = 0; k < n; k++) {
      const a = k * 2.4,
        d = Math.sqrt((k + 0.4) / n) * R;
      L.push([x + Math.cos(a) * d, y + Math.sin(a) * d * 0.62, k, r()]);
    }
    L.sort((a, b) => a[1] - b[1]);
    const ROOF = ['#d8654a', '#c4553c', '#e08a4f', '#8a6a9a', '#5f87a8'],
      WALL = ['#fff6e0', '#f7e3c0', '#ffffff', '#f3d9c4'];
    let q = blob(x, y + 1, R + 6, R * 0.62 + 5, '#1c2b33', 'opacity=".1"');
    for (const [a, b, k, z] of L) {
      if (t.size === 3 && k < n * 0.4) q += tower(a, b, 3.4, 12 + z * 16 - k * 0.4, ['#b9cfdc', '#d8dee6', '#9fb9cc'][(z * 3) | 0]);
      else if (t.size === 2 && k < 4) q += tower(a, b, 3, 9 + z * 5, '#e6d6c0');
      else if (k === 0) q += `<path d="M${f(a - 2)} ${f(b)}v-9l2-7l2 7v9z" fill="#e9e2d2" stroke="#8a8f98" stroke-width=".6"/>`;
      else q += house(a, b, 2.7 + z * 0.6, WALL[(z * 97) % 4 | 0], ROOF[(z * 61) % 5 | 0]);
    }
    return { svg: q, R };
  }
  // Names go below their place, or above or beside it when another name or the player's own club is in the way.
  function labels(L, taken) {
    let q = '';
    for (const o of L) {
      const wide = o.text.length * (o.small ? 2.6 : 3.1) + 3,
        tall = o.small ? 5 : 6;
      let best = null;
      for (const [dx, dy] of [[0, o.down], [0, -o.up], [wide * 0.5, o.down + 3], [-wide * 0.5, o.down + 3], [wide * 0.6, -o.up], [-wide * 0.6, -o.up], [0, o.down + 11]]) { // prettier-ignore
        const x = Math.max(wide + 3, Math.min(w - wide - 3, o.x + dx)),
          y = Math.max(tall + 3, Math.min(h - tall - 1, o.y + dy)),
          hit = taken.reduce((a, b) => a + Math.max(0, Math.min(x + wide, b[2]) - Math.max(x - wide, b[0])) * Math.max(0, Math.min(y + tall, b[3]) - Math.max(y - tall, b[1])), 0);
        if (!best || hit < best.hit - 4) best = { x, y, hit };
        if (!hit) break;
      }
      taken.push([best.x - wide, best.y - tall, best.x + wide, best.y + tall]);
      q += `<text x="${f(best.x)}" y="${f(best.y + tall * 0.6)}" text-anchor="middle" class="${o.small ? 'cs' : 'cn'}">${safe(o.text)}</text>`;
    }
    return `<g pointer-events="none">${q}</g>`;
  }
  const road = (x, y, k) => {
    const mx = (X0 + x) / 2 + (y - Y0) * 0.12 * (k % 2 ? 1 : -1),
      my = (Y0 + y) / 2 - (x - X0) * 0.12 * (k % 2 ? 1 : -1);
    return `M${X0} ${Y0}Q${f(mx)} ${f(my)} ${f(x)} ${f(y)}`;
  };
  function backdrop(W) {
    const r = GT.rng(GT.hash(W.seed + '.map')),
      C = LAND[W.biome] || LAND.park,
      s = W.biome === 'desert' ? null : SEASON[GT.season()];
    let q = `<rect width="${w}" height="${h}" fill="${C[0]}"/>`;
    for (let k = 0; k < 20; k++) {
      const x = r() * w,
        y = r() * h,
        a = 16 + r() * 30,
        b = 9 + r() * 16;
      q += `<path d="M${f(x - a)} ${f(y)}L${f(x - a * 0.2)} ${f(y - b)}L${f(x + a)} ${f(y - b * 0.2)}L${f(x + a * 0.25)} ${f(y + b)}z" fill="${C[1 + (k % 2)]}" opacity=".5"/>`;
    }
    if (W.biome === 'links') q += `<path d="M${w} 0H${w - 52}C${w - 20} 60 ${w - 74} 110 ${w - 40} 170S${w - 66} 270 ${w - 34} ${h}H${w}z" fill="#f3e2b2"/><path d="M${w} 0H${w - 42}C${w - 11} 60 ${w - 64} 110 ${w - 31} 170S${w - 56} 270 ${w - 25} ${h}H${w}z" fill="#4fb9e4"/>`;
    else if (W.biome !== 'desert') {
      const a = 40 + r() * 90,
        d = `M${f(a)} -5C${f(a + 60)} 70 ${f(a - 50)} 130 ${f(a + 20)} 190S${f(a + 70)} 280 ${f(a + 30)} ${h + 5}`;
      q += `<path d="${d}" fill="none" stroke="#3f9fd0" stroke-width="8"/><path d="${d}" fill="none" stroke="#7fd0ec" stroke-width="5"/>`;
    }
    for (let k = 0; k < (W.biome === 'mountain' ? 9 : W.biome === 'desert' ? 4 : 2); k++) {
      const x = r() * w,
        y = 24 + r() * (h - 30),
        z = 12 + r() * 14;
      if (Math.hypot(x - X0, y - Y0) < 50) continue;
      q += `<path d="M${f(x - z)} ${f(y)}L${f(x)} ${f(y - z * 1.3)}L${f(x + z)} ${f(y)}z" fill="${W.biome === 'desert' ? '#cf9254' : '#8b9a94'}"/><path d="M${f(x)} ${f(y - z * 1.3)}L${f(x + z)} ${f(y)}H${f(x + z * 0.1)}z" fill="#1c2b33" opacity=".14"/>`;
      if (W.biome !== 'desert') q += `<path d="M${f(x - z * 0.32)} ${f(y - z * 0.88)}L${f(x)} ${f(y - z * 1.3)}L${f(x + z * 0.32)} ${f(y - z * 0.88)}L${f(x)} ${f(y - z * 0.72)}z" fill="#fff"/>`;
    }
    const tree = W.biome === 'desert' ? '#6f9a5a' : ['#58a53f', '#3f8f3a', '#d9822f', '#7d8f7a'][GT.season()];
    for (let k = 0; k < 46; k++) {
      const x = r() * (W.biome === 'links' ? w - 80 : w),
        y = r() * h;
      q += blob(x, y + 2, 3.6, 1.5, INK, 'opacity=".15"') + blob(x, y - 1.6, 3, 3.6, tree);
    }
    return q + (s ? `<rect width="${w}" height="${h}" fill="${s[0]}" opacity="${s[1]}"/>` : '');
  }
  let kept = { key: '', svg: '' }; // the land under it all, which seldom changes
  function map(W, sel) {
    const C = GT.county(W),
      R = GT.rivals(W),
      key = `${W.id}.${W.seed}.${GT.season()}`,
      T = C.towns.map((t, i) => ({ t, i, at: spot(W, t) })),
      L = C.clubs.map((c, i) => ({ c: R.clubs[i], i, at: spot(W, c) })),
      half = GT.whereFrom(W, C.last || C.week).half;
    if (kept.key !== key) kept = { key, svg: backdrop(W) };
    let q = kept.svg;
    const roads = T.map(p => [road(...p.at, p.i), p.t.road]).concat(L.map(p => [road(...p.at, p.i + 1), false]));
    for (const [d, big] of roads) q += `<path d="${d}" fill="none" stroke="#8d8266" stroke-width="${big ? 7 : 4.4}"/>`;
    for (const [d, big] of roads) q += `<path d="${d}" fill="none" stroke="${big ? '#ffe9a8' : '#fbf3dc'}" stroke-width="${big ? 4.8 : 2.8}"/>`;
    if (half) q += `<ellipse cx="${X0}" cy="${Y0}" rx="${f(out(half) + 12)}" ry="${f((out(half) + 12) * 0.8)}" fill="#ff5a4f" fill-opacity=".07" stroke="#ff5a4f" stroke-width="2.2" stroke-dasharray="7 6"/>`;
    const things = [],
      names = [],
      taken = [];
    for (const p of T) {
      const [x, y] = p.at,
        d = town(p.t, x, y, p.i),
        on = sel === 't' + p.i;
      things.push([y, `<g data-act="place" data-v="t${p.i}" role="button" tabindex="0" aria-label="${safe(p.t.name)}"><circle cx="${f(x)}" cy="${f(y)}" r="24" fill="transparent"/>${on ? blob(x, y, d.R + 10, d.R * 0.62 + 10, '#ffd23f', 'opacity=".75"') : ''}${d.svg}${GT.postersOn(W, p.i) ? `<g transform="translate(${f(x + d.R)} ${f(y - 16)})"><path d="M0 12V0" stroke="${INK}" stroke-width="1.6"/><rect x="-7" y="-8" width="14" height="10" rx="2" fill="#ff5a4f" stroke="${INK}" stroke-width="1.4"/><path d="M-4 -3.500h8" stroke="#fff" stroke-width="1.8"/></g>` : ''}</g>`]);
      names.push({ x, y, text: p.t.name, down: d.R * 0.62 + 11, up: d.R * 0.62 + (p.t.size === 3 ? 30 : 13) });
      taken.push([x - d.R, y - d.R * 0.5, x + d.R, y + d.R * 0.5]);
    }
    for (const p of L) {
      const [x, y] = p.at,
        on = sel === 'c' + p.i;
      things.push([y, `<g data-act="place" data-v="c${p.i}" role="button" tabindex="0" aria-label="${safe(p.c.name)}"><circle cx="${f(x)}" cy="${f(y)}" r="24" fill="transparent"/>${on ? blob(x, y, 19, 13, '#ffd23f', 'opacity=".75"') : ''}${blob(x, y + 1, 13, 6, '#4f9a3f')}${blob(x - 2, y, 7, 3.2, '#b9ec78')}<path d="M${f(x)} ${f(y)}v-19" stroke="${INK}" stroke-width="1.8"/><path d="M${f(x)} ${f(y - 19)}l12 4l-12 4.500z" fill="${safe(p.c.a)}" stroke="${INK}" stroke-width="1.200"/></g>`]);
      names.push({ x, y, text: p.c.name, small: true, down: 13, up: 26 });
      taken.push([x - 9, y - 18, x + 10, y + 4]);
    }
    for (const p of GT.plots ? GT.plots(W) : []) {
      const [x, y] = spot(W, GT.plotWay(p)),
        on = sel === p.key;
      things.push([y, `<g data-act="place" data-v="${p.key}" role="button" tabindex="0" aria-label="${safe(p.site ? p.site.name : p.lot.name + ', for sale')}"><circle cx="${f(x)}" cy="${f(y)}" r="20" fill="transparent"/>${on ? blob(x, y, 19, 13, '#ffd23f', 'opacity=".75"') : ''}${p.site ? `${blob(x, y + 1, 14, 7, '#3f8a45')}${blob(x - 2, y, 8, 3.6, '#c5f088')}<path d="M${f(x)} ${f(y)}v-20" stroke="${INK}" stroke-width="2"/><path d="M${f(x)} ${f(y - 20)}l13 4-13 5z" fill="${GT.clubLook().a}" stroke="${INK}" stroke-width="1"/>` : `<path d="M${f(x - 9)} ${f(y)}v-16M${f(x + 9)} ${f(y)}v-16" stroke="#7d5a3c" stroke-width="2.4"/><rect x="${f(x - 13)}" y="${f(y - 19)}" width="26" height="11" rx="2" fill="#ff5a4f" stroke="${INK}" stroke-width="1"/><text x="${f(x)}" y="${f(y - 11)}" text-anchor="middle" style="font:800 6.6px Grandstander,sans-serif;fill:#fffaf0">SALE</text>`}</g>`]);
      if (p.site) names.push({ x, y, text: p.site.name, small: true, down: 14, up: 27 });
      taken.push([x - 13, y - 19, x + 13, y + 3]);
    }
    things.push([Y0, `<g data-act="place" data-v="" role="button" tabindex="0" aria-label="${safe(W.name)}">${blob(X0, Y0 + 2, 22, 11, '#3f8a45')}${blob(X0 - 3, Y0 + 1, 12, 5.5, '#c5f088')}${house(X0 + 13, Y0 + 3, 5.5, '#fff6e0', '#0f7c78')}<path d="M${X0 - 3} ${Y0}v-30" stroke="${INK}" stroke-width="2.6"/><path d="M${X0 - 3} ${Y0 - 30}l19 6.500l-19 7z" fill="#ff5a4f" stroke="${INK}" stroke-width="1.800"/></g>`]);
    taken.push([X0 - 20, Y0 - 30, X0 + 22, Y0 + 10]);
    names.unshift({ x: X0, y: Y0, text: 'You', down: 19, up: 38 });
    things.sort((a, b) => a[0] - b[0]);
    return `<div class="county"><svg viewBox="0 0 ${w} ${h}" role="group" aria-label="Map of the county">${q}${things.map(t => t[1]).join('')}${labels(names, taken)}</svg></div>`;
  }

  const stars = n => `${GT.plural(n, 'star')}`;
  const fly = sel => (GT.lookAtPlace ? btn('flyto', sel, 'Take me there', 'small') : '');
  function card(W, sel) {
    const C = GT.county(W),
      R = GT.rivals(W),
      k = +String(sel).slice(1);
    if (sel && sel[0] === 't' && C.towns[k]) {
      const t = C.towns[k],
        up = t.people / t.from - 1,
        S = GT.townShare(W, t),
        who = S.map((v, i) => ({ v, i, name: i ? R.clubs[i - 1].name : 'You' })).sort((a, b) => b.v - a.v).slice(0, 3),
        why = GT.posterWhyNot(W, k),
        on = GT.postersOn(W, k),
        gain = GT.posterGain(W, k),
        now = (C.last || C.week).n[k];
      return `<div class="top1"><div class="split"><h3>${safe(t.name)}</h3>${fly(sel)}</div><p>A ${GT.TOWN_SIZES[t.size].name} of ${count(t.people)} people, ${t.miles} miles away${t.road ? ' on the new road' : ''}.${up > 0.02 ? ` It has grown by ${Math.round(up * 100)}% since you opened.` : ''}</p>
        <p><b>${GT.plural(now, 'visitor')}</b> came from here ${C.last ? 'last week' : 'so far this week'}.</p>
        <p class="dim">Where its golfers like to play best: ${who.map(q => `${q.i ? safe(q.name) : '<b>you</b>'} ${Math.round(q.v * 100)}%`).join(', ')}.</p>
        ${on ? `<p class="up"><b>Your posters are up until ${GT.DAYS[GT.weekday(C.ads[k])]}.</b></p>` : `<div class="wrap">${btn('posters', k, `Put up posters for a week, ${m(GT.posterCost(W, k))}`, 'small main', why)}</div><p class="dim"><small>${why ? why : gain >= 0.5 ? `Brings about ${GT.plural(Math.max(1, Math.round(gain)), 'more visitor')} a day, if there are tee times for them.` : 'Hardly anybody comes from here yet, so posters would do little.'}</small></p>`}</div>`;
    }
    if (sel && sel[0] === 'p') {
      const p = GT.plotFor(W, sel);
      if (!p) return '';
      if (p.site) {
        const s = p.site,
          i = GT.S.sites.indexOf(s);
        return `<div class="top1"><div class="split"><h3>${safe(s.name)}</h3>${fly(sel)}</div><p>Your course: ${stars(s.stars)}, ${GT.plural(s.holes.length, 'hole')}. ${s.away && s.away.net ? `It makes about ${m(s.away.net)} a day while you are here.` : s.holes.length ? 'It earns nothing while you are here.' : 'It is still a field with a shed.'}</p><div class="wrap">${btn('gosite', i, 'Go there', 'small main')}</div><p class="dim"><small>A manager runs the course you are not at, and keeps a fifth of what it makes.</small></p></div>`;
      }
      const q = p.lot,
        why = GT.lotWhyNot(W, q),
        t = C.towns[q.town],
        by = Math.round((q.by - 1) * 100);
      return `<div class="top1"><div class="split"><h3>${safe(q.name)}</h3>${fly(sel)}</div><p>Land for sale by ${safe(t.name)}, a ${GT.TOWN_SIZES[t.size].name} of ${count(t.people)} people. ${safe(q.line)}</p>
        <p><b>${by > 2 ? `About ${by}% more visitors` : by < -2 ? `About ${-by}% fewer visitors` : 'As many visitors'}</b> than ${by > 2 || by < -2 ? '' : 'at '}your first course${by > 2 || by < -2 ? ' would get' : ''}, because of who lives nearby.</p>
        <div class="wrap">${btn('buylot', q.k, `Open a second course, ${m(GT.lotPrice(W, q))}`.replace('a second', GT.S.sites.length > 1 ? 'another' : 'a second'), 'main', why)}</div>${why ? `<p class="dim"><small>${why}</small></p>` : ''}
        <p class="dim"><small>You start again with a shed and a field, but the money is shared. A manager runs the course you are not at, and keeps a fifth.</small></p></div>`;
    }
    if (sel && sel[0] === 'c' && C.clubs[k]) {
      const c = R.clubs[k],
        cheap = c.fee < W.fee;
      return `<div class="top1"><div class="split"><h3>${safe(c.name)}</h3>${fly(sel)}</div><p>${stars(c.stars)}, ${GT.plural(c.holes, 'hole')}, ${C.clubs[k].miles} miles away. A hole costs ${m(c.fee)}, and yours costs ${m(W.fee)}.</p><p class="dim">${W.stars < 2 ? 'They leave a new club alone until it has two stars.' : c.stars > W.stars && cheap ? 'Better known and cheaper, so some people go there instead.' : c.stars > W.stars ? 'They have more stars, so some people go there instead.' : cheap ? 'They are cheaper, so some people go there instead.' : 'You are ahead of them.'}${c.work ? ' They are building something.' : ''}</p>${GT.isOpen('rivals') ? `<div class="wrap">${btn('league', '', 'The league', 'small')}</div>` : ''}</div>`;
    }
    const q = GT.whereFrom(W, C.last || C.week);
    return `<p>${q.all ? `Half of your visitors ${C.last ? 'last week' : 'this week'} came from within <b>${Math.round(q.half)} miles</b>, inside the dotted line.` : 'Open a hole, and you will see here where people come from.'} Tap a town, a club or land for sale to see more.</p>`;
  }
  V.county = {
    up: 'club',
    title: () => 'The county',
    tabs: () => [['main', 'Map'], ['from', 'Where people come from']],
    main() {
      const W = GT.W,
        sel = P.data.sel || '';
      return `${map(W, sel)}${card(W, sel)}<p class="dim"><small>Towns grow by themselves, and faster near a well-known club. This map is not to scale. To see the real places, zoom out from your course and keep going.</small></p>`;
    },
    from() {
      const W = GT.W,
        C = GT.county(W),
        now = GT.whereFrom(W, C.week),
        old = C.last && GT.whereFrom(W, C.last),
        most = Math.max(1, ...now.rows.map(q => q.n), ...(old ? old.rows.map(q => q.n) : []));
      if (!now.all && !old) return '<p class="lead">Nobody has come yet. Open a hole, and this page shows how far people travel to play it.</p>';
      const q = old || now;
      return `<div class="big"><div><b>${count(now.all)}</b><span>visitors this week</span></div><div><b>${q.half ? Math.round(q.half) : 0}</b><span>miles that half came within</span></div><div><b>${C.best ? count(C.best.miles) : 0}</b><span>miles, the furthest so far</span></div></div>
        ${C.best ? `<p>The longest journey was from ${safe(C.best.name)}.</p>` : ''}
        <section><h3>This week</h3><div class="from">${now.rows.map(p => `<div><span>${safe(p.name)}<small>${p.miles === null ? '' : `${p.miles} miles`}</small></span><span class="meter"><i style="width:${((p.n / most) * 100).toFixed(1)}%"></i></span><b class="num">${count(p.n)}</b>${old ? `<small class="num dim">${count(old.rows.find(z => z.key === p.key).n)}</small>` : ''}</div>`).join('')}</div>${old ? '<p class="dim"><small>The small numbers are last week.</small></p>' : ''}</section>
        <p class="dim">More stars and a better name bring people from further away. From three stars they come from all over the country.</p>`;
    },
  };
  // Opened by a tap on the big map: go straight to what was tapped.
  GT.on('panel', name => {
    if (name === 'county' && P.data.sel) setTimeout(() => { const e = document.querySelector('#panel .top1'); if (e) e.scrollIntoView({ block: 'nearest' }); }, 60); // prettier-ignore
  });
  A.place = v => {
    P.data.sel = P.data.sel === v ? '' : v;
    beep('tap');
    P.refresh();
    const e = document.querySelector('#panel .top1');
    if (P.data.sel && e) e.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  A.flyto = v => {
    beep('tap');
    if (GT.phone()) P.close();
    GT.lookAtPlace(v);
  };
  // The big map and the card of a place at once, or only the card on a phone, with its own button to fly there.
  A.seeplot = v => {
    P.open('county', { sel: v });
    if (!GT.phone()) GT.lookAtPlace(v);
  };
  // After buying, or from the page about a course: look at it, or go there.
  A.buylot = v => {
    const W = GT.W,
      q = GT.lots(W)[+v];
    GT.ask(`Buy ${q.name}?`, `${m(GT.lotPrice(W, q))} for a shed and a field by ${GT.county(GT.rootOf(W)).towns[q.town].name}. You can go back and forth between your courses, and see one from the other.`, 'Buy it', () => {
      const r = GT.buyLot(W, q.k);
      if (!r.ok) return oops(r.why);
      beep('star');
      P.refresh();
      setTimeout(() => GT.ask(`${q.name} is yours`, `Do you want to go there now and build the first hole? A manager will look after ${W.name}. You can come back at any time.`, 'Go there', () => A.gosite(r.i)), 60);
    });
  };
  // To another course. In the same country one flies over from the one to the other.
  A.gosite = v => {
    const from = GT.nearOf(GT.W) || { x: 0, y: 0 },
      home = GT.rootOf(GT.W),
      { x, y, z } = GT.view,
      r = GT.goSite(+v);
    P.close();
    if (!r.ok) return oops(r.why);
    const W = GT.W;
    if (GT.rootOf(W) !== home) return;
    const to = GT.nearOf(W) || { x: 0, y: 0 };
    GT.follow = null;
    GT.look(x + from.x - to.x, y + from.y - to.y, Math.min(z, 0.16), 0);
    const h = W.holes[0],
      p = h ? h.line[h.line.length >> 1] : { x: W.gate.x, y: W.gate.y - 14 };
    GT.look(p.x, p.y, GT.view.w < 700 ? 0.5 : 0.7, 2200);
  };
  A.posters = v => {
    const r = GT.putPosters(GT.W, +v);
    if (!r.ok) return oops(r.why);
    beep('cash');
    P.refresh();
  };
  document.getElementById('panel').addEventListener('keydown', e => {
    const g = (e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('svg [data-act="place"]');
    if (!g) return;
    e.preventDefault();
    A.place(g.dataset.v);
  });
})();

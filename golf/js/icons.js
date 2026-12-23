/* Small pictures for buttons, drawn as SVG so they stay sharp. GT.icon(name) gives the markup. */
(function () {
  'use strict';
  const GT = globalThis.GT, C = { ink: '#1c2b33', coral: '#ff5a4f', sun: '#ffd23f', teal: '#0f7c78', green: '#4fb34a', dark: '#2f7d3a', sky: '#8fd6f5', white: '#fff', wood: '#b9773f', pink: '#ff8fab', mist: '#cfdcd6' };
  const p = (d, f, more) => `<path d="${d}" fill="${f || 'none'}" ${more || ''}/>`, line = (d, w, c) => p(d, 'none', `stroke="${c || C.ink}" stroke-width="${w || 2.5}" stroke-linecap="round" stroke-linejoin="round"`), dot = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
  const I = {
    build: p('M4 25q12-6 24 0v3H4z', C.green) + line('M14 25V5', 2.5) + p('M15 5l12 4.5L15 14z', C.coral) + dot(21, 23.5, 2.6, C.white),
    club: p('M3 15L16 5l13 10z', C.coral) + p('M6 15h20v12H6z', C.white) + p('M13 19h6v8h-6z', C.teal) + p('M8 18h3.5v4H8zM20.500 18H24v4h-3.500z', C.sky) + line('M3 15L16 5l13 10', 2.2),
    golfers: dot(11, 9, 5, '#f2b48c') + p('M6 8a5 5 0 0 1 10 0l3 .6H6z', C.sun) + p('M4 27c0-8 3-11 7-11s7 3 7 11z', C.teal) + dot(23, 13, 4, '#8d5a3b') + p('M19 12a4 4 0 0 1 8 0z', C.coral) + p('M19 27c0-6 1.500-9 4-9s5.500 3 5.500 9z', C.pink),
    events: p('M9 5h14v7c0 5-3 8-7 8s-7-3-7-8z', C.sun) + line('M9 7H4c0 5 2 7 5.500 7.500M23 7h5c0 5-2 7-5.500 7.500', 2.2) + p('M14.500 20h3v4h-3z', C.ink) + p('M10 24h12v3H10z', C.wood) + p('M12 7h2.500v8c-1.500-1-2.500-3-2.500-5z', '#fff3b8'),
    play: line('M8 4l11 17', 2.8) + p('M18 20l5.500-2.500c2 1.500 1.500 5-.5 6l-5.500 2.500z', C.mist, `stroke="${C.ink}" stroke-width="1.800"`) + dot(10, 24.500, 3.6, C.white) + `<circle cx="10" cy="24.500" r="3.600" fill="none" stroke="${C.ink}" stroke-width="1.600"/>`,
    hole: line('M12 27V4', 2.5) + p('M13 4l12 5-12 5z', C.coral) + `<ellipse cx="14" cy="27" rx="9" ry="2.600" fill="${C.green}"/>`,
    ground: p('M3 22q7-8 13-4t13-4v13H3z', C.green) + p('M3 26q8-5 14-2t12-2v5H3z', C.dark) + line('M20 4l5 5-8 8-5 1 1-5z', 2) + p('M20 4l5 5-8 8-4-4z', C.sun),
    plants: p('M14.500 18h3v10h-3z', C.wood) + dot(16, 12, 8.500, C.dark) + dot(13.500, 9.500, 5, C.green),
    house: p('M4 14L16 5l12 9z', C.teal) + p('M7 14h18v13H7z', C.sun) + p('M13 19h6v8h-6z', C.wood),
    land: line('M9 28V6M23 28V6', 2.6) + p('M5 7h22v12H5z', C.white, `stroke="${C.ink}" stroke-width="2"`) + p('M5 7h22v5H5z', C.coral) + line('M9 15.500h14', 2, C.ink),
    menu: line('M6 9h20M6 16h20M6 23h20', 3.2), close: line('M8 8l16 16M24 8L8 24', 3.4), back: line('M19 7l-9 9 9 9', 3.4), check: line('M6 17l7 7L26 9', 3.8),
    pause: p('M9 7h5v18H9zM18 7h5v18h-5z', 'currentColor'), one: p('M11 7l13 9-13 9z', 'currentColor'), two: p('M5 8l10 8-10 8zM16 8l10 8-10 8z', 'currentColor'), four: p('M2 9l8.500 7L2 23zM11.500 9l8.500 7-8.500 7zM21 9l8.500 7-8.500 7z', 'currentColor'),
    left: line('M12 9H8a1 1 0 0 0-1 1v0M7 10a11 11 0 1 1-1 9', 2.8) + line('M12 4L6.500 9.500 12 14', 2.8), right: `<g transform="translate(32 0) scale(-1 1)">${line('M7 10a11 11 0 1 1-1 9', 2.8)}${line('M12 4L6.500 9.500 12 14', 2.8)}</g>`,
    plus: line('M16 7v18M7 16h18', 3.4), minus: line('M7 16h18', 3.4), layers: p('M16 5l12 6-12 6L4 11z', C.sun, `stroke="${C.ink}" stroke-width="2" stroke-linejoin="round"`) + line('M4 16.500l12 6 12-6M4 21.500l12 6 12-6', 2.2),
    undo: line('M10 6L4.500 11.500 10 17M5 11.500h13a8 7 0 0 1 0 14h-6', 3), turn: line('M25 9a11 11 0 1 0 2 8M26 4v6h-6', 3), find: line('M20 20l7 7', 3.6) + `<circle cx="14" cy="14" r="8" fill="none" stroke="${C.ink}" stroke-width="3"/>`,
    sun: dot(16, 16, 7, C.sun) + line('M16 3v3M16 26v3M3 16h3M26 16h3M7 7l2 2M23 23l2 2M25 7l-2 2M9 23l-2 2', 2.4, '#f0a500'), cloud: dot(12, 18, 6, '#dfe9ee') + dot(20, 16, 7, '#eef4f7') + p('M7 24h18a4 4 0 0 0 0-8H9a4 4 0 0 0-2 8z', '#eef4f7'),
    rain: dot(12, 13, 5.500, '#b9c9d2') + dot(20, 12, 6, '#c9d6dd') + p('M7 18h18a4 4 0 0 0 0-7H9z', '#c9d6dd') + line('M10 22l-2 5M17 22l-2 5M24 22l-2 5', 2.4, '#3d9bd6'), storm: dot(12, 12, 5.500, '#7f909b') + dot(20, 11, 6, '#8d9ea8') + p('M7 17h18a4 4 0 0 0 0-7H9z', '#8d9ea8') + p('M17 17l-5 7h4l-2 6 7-9h-4l3-4z', C.sun),
    fog: line('M5 10h20M8 16h20M4 22h20', 3, '#c4d2d8'), frost: line('M16 4v24M5.500 10l21 12M26.500 10l-21 12', 2.4, '#7cc4e8'), snow: dot(12, 12, 5.500, '#dbe6ec') + dot(20, 11, 6, '#e8f0f4') + p('M7 17h18a4 4 0 0 0 0-7H9z', '#e8f0f4') + [[10, 23], [17, 25], [24, 23]].map(q => dot(q[0], q[1], 1.900, '#fff')).join(''),
    star: p('M16 3l4 8.500 9 1.200-6.600 6.400L24 28l-8-4.500L8 28l1.600-8.900L3 12.700l9-1.200z', C.sun, `stroke="${C.ink}" stroke-width="1.800" stroke-linejoin="round"`), nostar: p('M16 3l4 8.500 9 1.200-6.600 6.400L24 28l-8-4.500L8 28l1.600-8.900L3 12.700l9-1.200z', 'rgba(255,255,255,.28)', `stroke="${C.ink}" stroke-opacity=".45" stroke-width="1.800" stroke-linejoin="round"`),
    happy: dot(16, 16, 12, C.sun) + dot(11.500, 13, 1.900, C.ink) + dot(20.500, 13, 1.900, C.ink) + line('M10 19q6 6 12 0', 2.4), fine: dot(16, 16, 12, C.sun) + dot(11.500, 13, 1.900, C.ink) + dot(20.500, 13, 1.900, C.ink) + line('M11 21h10', 2.4), cross: dot(16, 16, 12, '#ff9a8f') + dot(11.500, 14, 1.900, C.ink) + dot(20.500, 14, 1.900, C.ink) + line('M10 22q6-5 12 0M8.500 9.500l5 2M23.500 9.500l-5 2', 2.2),
    raise: p('M3 25q13-16 26 0z', C.green) + line('M16 14V4M12 8l4-4 4 4', 2.8), lower: p('M3 14h6q7 12 14 0h6v12H3z', C.green) + line('M16 3v11M12 10l4 4 4-4', 2.8), flat: p('M3 17h26v9H3z', C.green) + line('M6 11h20M6 7v8M26 7v8', 2.6), clear: line('M7 26l12-12', 3.4, C.wood) + p('M17 6q9-2 10 9-5-4-10-3z', C.mist, `stroke="${C.ink}" stroke-width="2" stroke-linejoin="round"`),
    lock: p('M7 14h18v13H7z', C.sun, `stroke="${C.ink}" stroke-width="2"`) + line('M11 14v-4a5 5 0 0 1 10 0v4', 2.6), book: p('M6 5h17a3 3 0 0 1 3 3v19H9a3 3 0 0 1-3-3z', C.teal) + p('M9 23h17v4H9a2 2 0 0 1 0-4z', C.white) + line('M11 10h10M11 14h7', 2.2, C.white), news: p('M5 6h22v20H5z', C.white, `stroke="${C.ink}" stroke-width="2"`) + line('M9 11h14M9 16h6M9 21h6M19 16h4v5h-4z', 2),
    target: `<circle cx="16" cy="16" r="10" fill="none" stroke="${C.ink}" stroke-width="2.600"/>` + dot(16, 16, 3, C.coral) + line('M16 2v6M16 24v6M2 16h6M24 16h6', 2.6), staff: dot(16, 9, 5, '#f2b48c') + p('M9 8a7 5 0 0 1 14 0l3 1H6z', C.dark) + p('M7 28c0-9 4-12 9-12s9 3 9 12z', C.green),
  };
  GT.icon = (name, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 32 32" aria-hidden="true">${I[name] || ''}</svg>`;
  GT.starRow = n => Array.from({ length: 5 }, (_, i) => GT.icon(i < n ? 'star' : 'nostar')).join('');
  GT.face = mood => GT.icon(mood >= 62 ? 'happy' : mood >= 38 ? 'fine' : 'cross');
})();

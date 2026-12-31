/* The expedition map, drawn as a floor plan (3D copy only): rooms, doors and passages on parchment, with the warband's faces
   where they stand, their footsteps behind them, and the boss wherever it was last seen fleeing to.
   game.js calls window.expPlanHTML() from expMapHTML(). A new expedition without a plan here still gets one, built from the old layout.
   PLANS: every room is [x, y, wide, high] on a 400-wide sheet. Rooms joined by a road must face each other, so the passage runs straight. */
const PLANS = {
  frozencourt: { h: 520, style: 'castle', rooms: {
    start: [145, 458, 110, 50, 'gate'], c1: [116, 366, 168, 68, 'yard'], c2: [14, 376, 78, 54, 'racks'], c5: [14, 288, 78, 58, 'beds'],
    c3: [308, 300, 78, 112, 'pews'], c4: [128, 280, 144, 60, 'stairs'], dead1: [86, 190, 86, 68, 'rubble', 'round'], rune1: [218, 198, 136, 58, 'books'],
    lair1: [160, 106, 172, 68, 'pillars'], vault: [18, 110, 112, 58, 'coins'], ambush: [10, 24, 78, 62, 'tombs'], lair2: [110, 16, 154, 66, 'trees'], lair3: [298, 10, 92, 78, 'throne'] } },
  proving: { h: 548, style: 'crypt', rooms: {
    start: [24, 12, 116, 50, 'gate'], c1: [168, 12, 132, 78, 'yard'], c2: [318, 54, 74, 62, 'coins'], c3: [56, 112, 136, 60, 'tombs'], c4: [214, 140, 154, 70, 'water'],
    dead1: [294, 232, 96, 60, 'rubble'], rune1: [138, 238, 128, 54, 'books'], lair1: [18, 316, 184, 70, 'pews'], vault: [230, 316, 114, 56, 'waterchest'],
    ambush: [302, 398, 88, 54, 'tombs'], lair2: [104, 412, 170, 52, 'water'], lair3: [110, 488, 158, 50, 'throne'] } },
  rustgut: { h: 546, style: 'mine', rooms: {
    start: [268, 12, 112, 50, 'gate'], c1: [58, 14, 182, 68, 'rails'], c2: [12, 104, 88, 56, 'coins'], c3: [148, 110, 190, 62, 'water'], c4: [66, 196, 168, 66, 'gears'],
    dead1: [272, 200, 104, 52, 'water'], rune1: [16, 286, 116, 54, 'books'], lair1: [160, 284, 194, 68, 'gears'], vault: [290, 376, 98, 56, 'coins'],
    ambush: [218, 460, 172, 48, 'lava'], lair2: [56, 380, 200, 60, 'lava'], lair3: [40, 466, 148, 70, 'lava'] } },
};
const INK = { castle: '#22384f', crypt: '#3b2a1c', mine: '#43261a' };
const R1 = (n) => Math.round(n * 10) / 10;

/* A cave wall wanders; a built wall does not. The wobble comes from the room's own place, so it never changes between looks. */
function outline([x, y, w, h, , shape], style) {
  if (shape === 'round') return `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}"/>`;
  if (style !== 'mine') return `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`;
  const pts = [], n = 22, cx = x + w / 2, cy = y + h / 2;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 1 / Math.pow(Math.abs(c) ** 5 + Math.abs(s) ** 5, .2), wob = .95 + .05 * Math.sin(i * 5.3 + x + y);
    pts.push([cx + c * k * w / 2 * wob, cy + s * k * h / 2 * wob]);
  }
  const mid = (a, b) => `${R1((a[0] + b[0]) / 2)} ${R1((a[1] + b[1]) / 2)}`;
  return `<path d="M${mid(pts[n - 1], pts[0])}${pts.map((p, i) => `Q${R1(p[0])} ${R1(p[1])} ${mid(p, pts[(i + 1) % n])}`).join('')}Z"/>`;
}

/* The straight passage between two rooms that face each other: its two ends, or an elbow when they do not. */
function road(a, b) {
  const [ax, ay, aw, ah] = a, [bx, by, bw, bh] = b, x0 = Math.max(ax, bx), x1 = Math.min(ax + aw, bx + bw), y0 = Math.max(ay, by), y1 = Math.min(ay + ah, by + bh);
  if (x1 - x0 >= 14) { const x = (x0 + x1) / 2; return ay < by ? [[x, ay + ah], [x, by]] : [[x, ay], [x, by + bh]]; }
  if (y1 - y0 >= 14) { const y = (y0 + y1) / 2; return ax < bx ? [[ax + aw, y], [bx, y]] : [[ax, y], [bx + bw, y]]; }
  return [[ax + aw / 2, ay + ah / 2], [bx + bw / 2, ay + ah / 2], [bx + bw / 2, by + bh / 2]];
}
const line = (pts) => 'M' + pts.map((p) => `${R1(p[0])} ${R1(p[1])}`).join('L');

// What stands in each room, kept to the walls so the name stays clear.
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const FURNISH = {
  gate: (x, y, w, h) => `<path d="M${x + w / 2 - 14} ${y + 5}h28M${x + w / 2 - 14} ${y + h - 5}h28" stroke-dasharray="3 3"/>`,
  yard: (x, y, w, h) => [[12, 12], [w - 12, 12], [12, h - 12], [w - 12, h - 12]].map(([a, b]) => `<circle cx="${x + a}" cy="${y + b}" r="4.5"/>`).join('') + `<rect x="${x + 22}" y="${y + 6}" width="${w - 44}" height="${h - 12}" stroke-dasharray="2 4"/>`,
  racks: (x, y, w, h) => many(5, (i) => `<path d="M${x + 12 + i * (w - 24) / 4} ${y + 3}v9m-2.5-3h5"/>`) + `<path d="M${x + 8} ${y + h - 6}h${w - 16}" stroke-width="3"/>`,
  beds: (x, y, w) => many(4, (i) => `<rect x="${x + 6 + i * (w - 12) / 4}" y="${y + 4}" width="${(w - 12) / 4 - 4}" height="10" rx="1.5"/>`),
  pews: (x, y, w, h) => many(Math.floor((h - 16) / 9), (i) => `<path d="M${x + 5} ${y + 9 + i * 9}h${w * .13}M${x + w - 5} ${y + 9 + i * 9}h${-w * .13}" stroke-width="2.4"/>`),
  stairs: (x, y, w, h) => many(6, (i) => `<path d="M${x + 5 + i * 4.5} ${y + 5}v${h - 10}M${x + w - 5 - i * 4.5} ${y + 5}v${h - 10}"/>`),
  rubble: (x, y, w, h) => many(9, (i) => { const a = i * 2.4, q = .34 + .08 * (i % 3); return `<path d="M${R1(x + w / 2 + Math.cos(a) * w * q)} ${R1(y + h / 2 + Math.sin(a) * h * q)}l5 -3 4 4 -3 5 -6 -1z"/>`; }),
  books: (x, y, w, h) => `<rect x="${x + 5}" y="${y + 3}" width="${w - 10}" height="6"/>` + many(Math.floor((w - 14) / 6), (i) => `<path d="M${x + 9 + i * 6} ${y + 3}v6"/>`) + `<rect x="${x + 4}" y="${y + 16}" width="6" height="${h - 24}"/><rect x="${x + w - 10}" y="${y + 16}" width="6" height="${h - 24}"/>`,
  pillars: (x, y, w, h) => many(5, (i) => `<circle cx="${x + 14 + i * (w - 28) / 4}" cy="${y + 9}" r="4"/><circle cx="${x + 14 + i * (w - 28) / 4}" cy="${y + h - 9}" r="4"/>`),
  coins: (x, y, w, h) => [[8, 8], [13, 12], [w - 9, 9], [w - 14, 13], [9, h - 9], [w - 9, h - 9], [w - 15, h - 8]].map(([a, b]) => `<circle cx="${x + a}" cy="${y + b}" r="2.6" class="gold"/>`).join(''),
  tombs: (x, y, w, h) => many(Math.floor((w - 8) / 18), (i) => `<path d="M${x + 7 + i * 18} ${y + 15}v-7a4.5 4.5 0 0 1 9 0v7z"/>`) + many(Math.floor((w - 8) / 18), (i) => `<rect x="${x + 7 + i * 18}" y="${y + h - 9}" width="9" height="5"/>`),
  trees: (x, y, w, h) => [[12, 12], [30, 8], [w - 12, 13], [w - 32, 8], [11, h - 12], [w - 12, h - 11], [w - 29, h - 8], [28, h - 8]].map(([a, b], i) => `<path d="M${x + a} ${y + b}m0 -7l5 9h-10zM${x + a} ${y + b + 2}v4" class="${i % 2 ? '' : 'leaf'}"/>`).join(''),
  throne: (x, y, w) => `<path d="M${x + w / 2 - 7} ${y + 14}V${y + 5}l3.5 3 3.5 -5 3.5 5 3.5 -3v9z" class="gold"/><path d="M${x + w / 2 - 15} ${y + 17}h30M${x + w / 2 - 19} ${y + 20}h38"/>`,
  water: (x, y, w, h) => many(4, (r) => { const yy = y + 8 + r * (h - 16) / 3; return `<path class="wet" d="M${x + 7} ${R1(yy)}${many(Math.floor((w - 14) / 14), () => 'q3.5 -4 7 0t7 0')}"/>`; }),
  rails: (x, y, w, h) => `<path d="M${x + 10} ${y + h - 13}h${w - 20}M${x + 10} ${y + h - 7}h${w - 20}"/>` + many(Math.floor((w - 24) / 9), (i) => `<path d="M${x + 13 + i * 9} ${y + h - 16}v12"/>`),
  gears: (x, y, w, h) => [[17, 16, 9], [w - 18, h - 17, 10], [w - 17, 14, 6]].map(([a, b, r]) => `<circle cx="${x + a}" cy="${y + b}" r="${r}" stroke-dasharray="3 2" stroke-width="3"/><circle cx="${x + a}" cy="${y + b}" r="${r * .4}"/>`).join(''),
  lava: (x, y, w, h) => `<path class="hot" d="M${x + 12} ${y + 9}q${w * .2} 8 ${w * .4} 0t${w * .4} 0M${x + 12} ${y + h - 8}q${w * .2} -8 ${w * .4} 0t${w * .4} 0"/>`,
};
FURNISH.waterchest = (...a) => FURNISH.water(...a) + FURNISH.coins(...a);

const MARK = {      // what waits there: 20x20, centred on 0,0
  combat: '<path d="M-7 -7L6 6M7 -7L-6 6" class="blade"/><path d="M2.5 7.5L7.5 2.5M-2.5 7.5L-7.5 2.5M5.5 5.5L8 8M-5.5 5.5L-8 8" class="hilt"/>',
  treasure: '<path d="M-8 -1V6H8V-1zM-8 -1q0 -6 4 -6h8q4 0 4 6z" class="chest"/><rect x="-1.8" y="-2.6" width="3.6" height="4.4" class="lock"/>',
  looted: '<path d="M-8 0V6H8V0zM-8 -1L-6 -8H6L8 -1" class="chest open"/>',
  rune: '<path d="M0 -8L7 0 0 8 -7 0z" class="rune"/><path d="M0 -4.5V4.5M0 -1L3 -3.6M0 1.6L-3 -1" class="cut"/>',
  boss: '<path d="M-8 6L-9 -4 -4 0 0 -8 4 0 9 -4 8 6z" class="crown"/>',
  start: '<path d="M-6 7V-1a6 6 0 0 1 12 0V7z" class="arch"/>',
  deadend: '<path d="M-6 -6L6 6M6 -6L-6 6" class="cross"/>',
};

function fallback(e) {      // an expedition nobody has drawn yet: rooms placed by the game's own layout
  const { pos, rowCount } = expMapLayout(e), h = rowCount * 78, rooms = {};
  for (const id in pos) rooms[id] = [R1(pos[id].x * 4 - 55), R1(pos[id].y / 100 * h - 25), 110, 50, 'yard'];
  return { h, style: 'crypt', rooms };
}

window.expPlanHTML = (e, s, blockedCap) => {
  const plan = PLANS[e.id] && Object.keys(e.chambers).every((id) => PLANS[e.id].rooms[id]) ? PLANS[e.id] : fallback(e);
  const { h: H, style, rooms } = plan, ch = e.chambers[s.current], held = !!s.pendingRune, ink = INK[style], ids = Object.keys(e.chambers);
  const roads = ids.flatMap((id) => (e.chambers[id].exits || []).filter((x) => rooms[x]).map((x) => ({ id, x, pts: road(rooms[id], rooms[x]) })));
  const shapes = ids.map((id) => outline(rooms[id], style)).join(''), ways = roads.map((r) => `<path d="${line(r.pts)}"/>`).join('');
  const seen = ids.filter((id) => s.visited.has(id)), exits = held ? [] : (ch.exits || []);
  const sealed = (id) => s.visited.has(id) && (s.reentry[id] || 0) >= blockedCap;
  // the road walked so far, room by room, through the doors it went through
  const mid = (id) => [rooms[id][0] + rooms[id][2] / 2, rooms[id][1] + rooms[id][3] / 2], walk = [...s.path, s.current];
  let steps = '';
  for (let i = 1; i < walk.length; i++) {
    const a = walk[i - 1], b = walk[i], r = roads.find((q) => q.id === a && q.x === b) || roads.find((q) => q.id === b && q.x === a);
    if (r) steps += `<path d="${line([mid(a), ...(r.id === a ? r.pts : [...r.pts].reverse()), mid(b)])}"/>`;
  }
  const doors = roads.filter((r) => r.pts.length === 2).map((r) => {
    const across = r.pts[0][0] === r.pts[1][0], go = r.id === s.current && exits.includes(r.x) && !sealed(r.x);
    return r.pts.map(([x, y]) => `<rect class="door${go ? ' go' : ''}" x="${R1(x - (across ? 7 : 2))}" y="${R1(y - (across ? 2 : 7))}" width="${across ? 14 : 4}" height="${across ? 4 : 14}"/>`).join('');
  }).join('');
  const bossAt = s.boss?.slain ? null : s.boss?.loc || e.bossStart;
  const furniture = ids.map((id) => { const [x, y, w, h, kind] = rooms[id]; return (FURNISH[kind] || (() => ''))(x, y, w, h); }).join('');
  const svg = `<svg viewBox="0 0 400 ${H}" aria-hidden="true" style="--ink:${ink}">
    <defs><pattern id="xhatch" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 9L9 0M-2 2L2 -2M7 11L11 7M1 3l3 3" stroke="${ink}" stroke-width=".8" opacity=".55"/></pattern>
      <pattern id="xgrid" width="11" height="11" patternUnits="userSpaceOnUse"><path d="M11 0H0V11" fill="none" stroke="${ink}" stroke-width=".5" opacity=".2"/></pattern></defs>
    <g class="rock">${shapes}<g class="way">${ways}</g></g>
    <g class="wall">${shapes}<g class="way">${ways}</g></g>
    <g class="floor">${shapes}<g class="way">${ways}</g></g>
    <g class="lit">${seen.map((id) => outline(rooms[id], style)).join('')}</g>
    <g class="grid">${shapes}</g><g class="stuff">${furniture}</g>
    <g class="now">${outline(rooms[s.current], style)}</g><g class="next">${exits.filter((id) => !sealed(id)).map((id) => outline(rooms[id], style)).join('')}</g>
    ${doors}<g class="steps">${steps}</g></svg>`;
  const party = expMembers().map((u) => `<img src="battle3d/faces/${u.id}.webp" alt="" class="${(s.carry[u.id]?.hp ?? 1) <= 0 ? 'down' : ''}">`).join('');
  const cells = ids.map((id) => {
    const [x, y, w, h] = rooms[id], c = e.chambers[id], here = id === s.current, shut = sealed(id), open = exits.includes(id) && !shut;
    const done = s.cleared.has(id) || (c.type === 'treasure' && s.looted.has(id)), boss = id === bossAt && !here;
    const what = here ? 'the warband stands here' : boss ? `${MONSTERS[e.boss].name} is here` : shut ? 'sealed, already re-entered' : open && s.visited.has(id) ? 'back through here' : expTypeLabel(c.type);
    const sign = here ? `<span class="xparty">${party}</span>` : boss ? `<img class="xboss" src="characters/monsters/${e.boss}.svg" alt="">`
      : `<svg class="xmark" viewBox="-10 -10 20 20" aria-hidden="true">${c.type === 'treasure' && done ? MARK.looted : MARK[c.type] || ''}${done && c.type !== 'treasure' ? '<path d="M-8 1L-2 7 9 -7" class="tick"/>' : ''}</svg>`;
    return `<button type="button" class="xroom${here ? ' here' : ''}${open ? ' go' : ''}${done ? ' done' : ''}" style="left:${x / 4}%;top:${y / H * 100}%;width:${w / 4}%;height:${h / H * 100}%" title="${what}" aria-label="${c.name}: ${what}"${open ? ` data-exp="${id}"` : ' disabled'}>${sign}<span class="xname">${c.name.replace(/^(The|A) /, '')}</span></button>`;
  }).join('');
  const key = (m, t) => `<span><svg viewBox="-10 -10 20 20" aria-hidden="true">${MARK[m]}</svg>${t}</span>`;
  // once it is on the page, bring the room they stand in into view: the sheet can be taller than its panel
  requestAnimationFrame(() => { const box = document.querySelector('.xmap'), at = box?.querySelector('.xroom.here'), card = box?.closest('.card'); if (at && card && box.dataset.at !== s.current) { box.dataset.at = s.current; const a = at.getBoundingClientRect(), c = card.getBoundingClientRect(); if (a.top < c.top || a.bottom > c.bottom - 60) card.scrollTop += a.top - c.top - c.height * .45; } });
  return `<div class="xmap ${style}" style="aspect-ratio:400/${H}">${svg}${cells}</div>
    <div class="xkey">${key('combat', 'fight')}${key('treasure', 'treasure')}${key('rune', 'rune')}${key('boss', 'boss lair')}${key('deadend', 'dead end')}<span><i></i>your steps</span></div>`;
};

/* THE THINGS THAT FLY - every projectile of the game as a small 3D object, built from plain shapes.
   Names are the game's own kinds (PROJ_ATTACK / PROJ_SKILL in game.js). Everything points along +Z, the way it travels.
   Sizes are in champion units: a champion stands about 5 tall. */
import * as THREE from 'three';

const kept = new Map();
const keep = (key, make) => { if (!kept.has(key)) kept.set(key, make()); return kept.get(key); };
const solid = (c) => keep(`s${c}`, () => new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
const metal = (c) => keep(`m${c}`, () => new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: .25, flatShading: true }));
const bright = (c, a = 1) => keep(`b${c}${a}`, () => new THREE.MeshBasicMaterial({ color: c, transparent: a < 1, opacity: a, depthWrite: a === 1, fog: false }));
const light = (c, a) => keep(`l${c}${a}`, () => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: a, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }));
export const softDot = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const halo = (c, size, a = .8) => {
  const s = new THREE.Sprite(keep(`h${c}${a}`, () => new THREE.SpriteMaterial({ map: softDot, color: c, opacity: a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
  s.scale.setScalar(size);
  return s;
};

const geo = (key, make) => keep(`g${key}`, make);
const put = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
const rod = (r0, r1, len, n = 8) => geo(`rod${r0},${r1},${len},${n}`, () => new THREE.CylinderGeometry(r1, r0, len, n).rotateX(Math.PI / 2));   // r0 at the tail, r1 at the nose
const ball = (r, d = 1) => geo(`ball${r},${d}`, () => new THREE.IcosahedronGeometry(r, d));
const orb = (r) => geo(`orb${r}`, () => new THREE.SphereGeometry(r, 16, 12));
const slab = (w, h, d) => geo(`slab${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const hoop = (r, t) => geo(`hoop${r},${t}`, () => new THREE.TorusGeometry(r, t, 8, 28));       // faces the way it flies
const all = (...parts) => { const g = new THREE.Group(); g.add(...parts.flat(Infinity)); return g; };
const mark = (o, d) => Object.assign(o, { userData: { ...o.userData, ...d } });                // flick, spin, flap: see animate()
const streak = (c, r, len, a = .5) => put(rod(.001, r, len, 6), light(c, a), 0, 0, -len / 2);
const stretch = (o, x, y, z) => { o.scale.set(x, y, z); return o; };

/* ---------- families ---------- */
const arrow = (tip, vane, shaft = '#8a5a32', len = 2.3, ...more) => all(put(rod(.05, .05, len, 6), solid(shaft)),
  stretch(put(rod(.17, .001, .5, 4), metal(tip), 0, 0, len / 2 + .2), 1, .5, 1),
  [0, 1, 2].map((i) => { const f = put(geo('vane', () => new THREE.BoxGeometry(.03, .24, .5).translate(0, .14, 0)), solid(vane), 0, 0, -len / 2 + .3); f.rotation.z = i * 2.094; return f; }),
  streak('#ffffff', .05, len * 1.1, .22), more);
const bolt = (tip, vane, ...more) => { const g = arrow(tip, vane, '#6b4630', 1.35, ...more); g.children[0].scale.set(1.5, 1.5, 1); return g; };
const spear = (shaft, head, band, len = 3.6, ...more) => all(put(rod(.06, .06, len, 7), solid(shaft)),
  stretch(put(rod(.24, .001, .85, 4), metal(head), 0, 0, len / 2 + .35), 1, .42, 1), put(rod(.1, .1, .22, 7), solid(band), 0, 0, len / 2 - .12), streak('#ffffff', .07, len * .8, .2), more);
const round = (shell, nose, r, len, ...more) => all(put(rod(r, r, len, 12), metal(shell)), put(rod(r, .02, len * .6, 12), metal(nose), 0, 0, len * .8), more);
const flame = (r, len, hot = '#fff1a0', cool = '#ff7a1d') => [mark(put(rod(.001, r, len, 9), light(cool, .85), 0, 0, -len / 2), { flick: .35 }), mark(put(rod(.001, r * .55, len * .6, 9), light(hot, .95), 0, 0, -len * .3), { flick: .35 })];
const glow = (core, c, r) => all(put(orb(r * .55), bright(core)), put(orb(r), light(c, .5)), mark(halo(c, r * 5), { flick: .1 }));
const beam = (core, c, len, r = .07) => all(put(rod(r * .5, r * .5, len, 6), bright(core)), put(rod(.01, r * 1.7, len * 1.15, 8), light(c, .75)), stretch(halo(c, 1.1, .7), 1.1, 1.1, 1));
const wick = (x, y, z) => all(put(rod(.035, .035, .4, 5), solid('#c9b28a'), x, y, z), mark(halo('#ffb347', 1), { flick: .35 }), mark(put(ball(.1, 0), bright('#fff1a0')), { flick: .35 }));
const lit = (x, y, z) => { const g = wick(0, 0, 0); g.position.set(x, y, z); g.children[0].position.z = -.2; g.rotation.x = -Math.PI / 2; return g; };
const pot = (body, band, r = .42, ...more) => all(put(ball(r, 2), solid(body)), put(geo(`neck${r}`, () => new THREE.CylinderGeometry(r * .5, r * .62, r * .7, 10)), solid(body), 0, r * .95, 0), put(geo(`band${r}`, () => new THREE.TorusGeometry(r * .96, .05, 6, 18).rotateX(Math.PI / 2)), solid(band)), more);
const fire = (r, core = '#fff1a0', mid = '#ffb347', cool = '#ff5a1f') => all(put(ball(r * .62, 1), bright(core)), mark(put(ball(r * .85, 1), light(mid, .7)), { flick: .15, spin: 5 }), flame(r * .95, r * 5, mid, cool), mark(halo(cool, r * 6), { flick: .15 }));
const rings = (c, sizes, thick = .06) => all(sizes.map((s, i) => mark(put(hoop(s, thick), light(c, .95), 0, 0, -i * .34), { beat: i })), halo(c, sizes[0] * 3.2, .45));
const voidball = (r, core = '#0a0812', rim = '#8a5ad6') => all(put(orb(r * .7), bright(core)), mark(put(ball(r, 1), light(rim, .6)), { flick: .12, spin: 4 }), mark(put(hoop(r * 1.25, .035), light(rim, .9)), { spin: 6, tilt: 1 }), halo(rim, r * 5.5, .85));
const skull = (r, bone = '#e9e4d8') => all(stretch(put(ball(r, 2), solid(bone)), .92, 1, 1.05), put(slab(r * .95, r * .55, r * .7), solid(bone), 0, -r * .85, r * .35),
  [-1, 1].map((s) => put(ball(r * .25, 1), bright('#15121d'), s * r * .38, r * .02, r * .85)), put(slab(r * .12, r * .3, .06), bright('#15121d'), 0, -r * .82, r * .72));
const heartShape = () => geo('heart', () => { const s = new THREE.Shape(); s.moveTo(0, -.5); s.bezierCurveTo(-.95, .15, -.55, .75, 0, .32); s.bezierCurveTo(.55, .75, .95, .15, 0, -.5); return new THREE.ExtrudeGeometry(s, { depth: .16, bevelSize: .06, bevelThickness: .06, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -.08); });
const note = (c, twin) => { const m = metal(c), head = (x) => { const h = stretch(put(ball(.2, 2), m, x, -.42, 0), 1.25, .9, .8); h.rotation.z = .35; return h; }, stem = (x) => put(slab(.07, 1, .07), m, x, .1, 0);
  return twin ? all(head(-.4), head(.32), stem(-.2), stem(.52), put(slab(.79, .16, .08), m, .16, .56, 0), halo(c, 2.4, .5)) : all(head(-.12), stem(.1), (() => { const f = put(slab(.36, .12, .07), m, .25, .46, 0); f.rotation.z = -.7; return f; })(), halo(c, 2.4, .5)); };
const wave = (c, r, n, amp, knob) => all(Array.from({ length: n }, (_, i) => mark(put(ball(r * (.6 + .4 * (i / n)), 1), solid(c), 0, 0, (i - n) * r * 1.15), { snake: [i, amp] })), knob || []);

/* ---------- every kind ----------
   make: the object. mode is only for the ones the game never turns. trail: [colour, size, gap between puffs, glowing?].
   lamp: the colour it throws on the ground. */
const FIRE = ['#ff8a2a', .75, .3, true], SMOKE = ['#a9a6a2', .8, .4, false], SPARK = ['#ffd166', .3, .45, true];
export const KINDS = {
  // arrows and bolts
  arrow: { make: () => arrow('#c9d1de', '#e6e1d3') },
  swiftarrow: { make: () => arrow('#e6eef8', '#a8d06b', '#8a5a32', 2.3, streak('#ffffff', .1, 4.6, .35)) },
  hawkarrow: { make: () => arrow('#ffd166', '#ffd166', '#e0a83c', 2.5, halo('#ffd166', 1.8, .6)), trail: ['#ffd166', .35, .4, true], lamp: '#ffd166' },
  venomarrow: { make: () => arrow('#8ce05a', '#3f7a4f'), trail: ['#8ce05a', .32, .5, true] },
  toxarrow: { make: () => arrow('#9a4ad0', '#5a1f7a', '#3a2a3a', 2.3, stretch(halo('#b07ae0', 1.4, .7), 1.4, 1.4, 1)), trail: ['#b07ae0', .4, .4, true] },
  thorn: { make: () => arrow('#8ce05a', '#9ac46b', '#4c7a2a', 2.3, [0, 1, 2, 3].map((i) => { const t = put(rod(.09, .001, .34, 4), solid('#9ac46b'), Math.cos(i * 2) * .1, Math.sin(i * 2) * .1, i * .4 - .6); t.rotation.set(-1.1 * Math.sin(i * 2), 1.1 * Math.cos(i * 2), 0); return t; })), trail: ['#8ce05a', .28, .7, true] },
  xbolt: { make: () => bolt('#8ce05a', '#9ac46b') },
  venombolt: { make: () => bolt('#8ce05a', '#3f7a4f', (() => { const h = halo('#8ce05a', 1.5, .8); h.position.z = .8; return h; })()), trail: ['#8ce05a', .42, .32, true], lamp: '#8ce05a' },
  // spears and blades
  spear: { make: () => spear('#7a5434', '#c9d1de', '#8a5a32') },
  javelin: { make: () => spear('#7a5434', '#c9d1de', '#c0303f', 3.9, streak('#ff6a5a', .12, 3.4, .3)) },
  dart: { make: () => spear('#3a2a1a', '#e0242f', '#e0242f', 1.6), trail: ['#e0242f', .28, .5, true] },
  kunai: { make: () => all(stretch(put(rod(.24, .001, 1.3, 4), metal('#9aa8be'), 0, 0, .55), 1, .35, 1), put(rod(.07, .07, .7, 6), solid('#2a2a33'), 0, 0, -.4), put(geo('kring', () => new THREE.TorusGeometry(.17, .045, 6, 14).rotateY(Math.PI / 2)), metal('#5d6780'), 0, 0, -.9), streak('#c8a8ff', .08, 2.4, .35)) },
  lightsword: { make: () => all(put(geo('blade', () => new THREE.CylinderGeometry(.001, .25, 3.1, 4).rotateX(Math.PI / 2).scale(.28, 1, 1)), bright('#a8ffd0'), 0, 0, 1.05), put(geo('aura', () => new THREE.CylinderGeometry(.01, .36, 3.5, 6).rotateX(Math.PI / 2).scale(.5, 1, 1)), light('#6ef0a8', .45), 0, 0, 1.1),
    put(slab(.14, 1, .16), metal('#d9b44a'), 0, 0, -.55), put(rod(.08, .08, .75, 7), solid('#7a5a2a'), 0, 0, -.95), put(ball(.13, 1), metal('#d9b44a'), 0, 0, -1.35), stretch(halo('#6ef0a8', 2, .2), 2, 2, 1)), trail: ['#3fae78', .22, .7, true], lamp: '#6ef0a8' },
  axe: { make: () => all(put(slab(.12, 1.9, .12), solid('#8a5a32')), put(geo('axehead', () => new THREE.CylinderGeometry(.62, .3, .12, 3).rotateX(Math.PI / 2).rotateY(Math.PI / 2)), metal('#c9d1de'), 0, .72, .32)) },
  caltrop: { make: () => all([[0, 1, 0], [.94, -.33, 0], [-.47, -.33, .82], [-.47, -.33, -.82]].map(([x, y, z]) => { const c = put(geo('spike', () => new THREE.ConeGeometry(.1, .6, 5).translate(0, .3, 0)), metal('#9aa3b5')); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z)); return c; })) },
  shard: { make: () => all(stretch(put(geo('ice', () => new THREE.OctahedronGeometry(.42)), keep('ice', () => new THREE.MeshLambertMaterial({ color: '#aee4f5', emissive: '#4fa8c8', emissiveIntensity: .6, flatShading: true }))), .75, .75, 2.4), halo('#aee4f5', 2.6, .5)), trail: ['#d8f6ff', .38, .4, true], lamp: '#8adcff' },
  icelance: { make: () => all(...[[0, 0, 1], [.2, .12, .5], [-.17, -.14, .55]].map(([x, y, k]) => stretch(put(geo('lanceice', () => new THREE.OctahedronGeometry(.5).scale(.42, .42, 3.4)), keep('lanceice', () => new THREE.MeshLambertMaterial({ color: '#c4ecff', emissive: '#3f9fd8', emissiveIntensity: .7, flatShading: true })), x, y, (k - 1) * 1.1), k, k, k)), streak('#dff6ff', .16, 4.4, .5), halo('#8fd8ff', 1.7, .55)), trail: ['#bfeaff', .4, .32, true], lamp: '#8fd8ff' },
  frostmote: { make: () => all(...[0, 1, 2].map((i) => { const b = put(slab(1.15, .1, .1), bright('#e8f9ff')); b.rotation.z = i * Math.PI / 3; return b; }), put(ball(.2, 1), bright('#ffffff')), halo('#8fd8ff', 1.8, .8)), trail: ['#bfeaff', .34, .4, true], lamp: '#8fd8ff' },
  // gunpowder and steel
  bullet: { make: () => all(round('#ffe9a8', '#fff6d8', .12, .4), streak('#ffd166', .13, 2.2, .7), halo('#ffd166', 1.1, .8)) },
  silver: { make: () => all(round('#dfe6f2', '#ffffff', .12, .45), streak('#ffffff', .12, 3, .6), halo('#ffffff', .9, .6)), trail: ['#c9c6c2', .35, .6, false] },
  tracer: { make: () => all(round('#ffd166', '#ffffff', .11, .5), streak('#ffd166', .15, 4.6, .85), halo('#ffd166', 1.4, .9)), lamp: '#ffd166' },
  slug: { make: () => all(round('#b8460f', '#fff6c2', .24, .5), streak('#ff9a2e', .3, 2.4, .8), halo('#ff7a2f', 2, .8)), trail: SMOKE, lamp: '#ff9a2e' },
  ricochet: { make: () => all(round('#eef2f8', '#ffffff', .12, .4), streak('#9fdcff', .14, 3.2, .8), halo('#9fdcff', 1.4, .8)), trail: SPARK },
  rivet: { make: () => round('#c9ccd8', '#7d8597', .13, .45) },
  pellets: { make: () => all([[0, 0, 0], [.34, .28, -.1], [-.3, .3, .15], [.25, -.32, .1], [-.32, -.24, -.2], [.02, .5, -.3]].map(([x, y, z]) => put(ball(.12, 1), bright('#ffe9a8'), x, y, z)), streak('#ffd166', .4, 1.6, .3), halo('#ffd166', 1.8, .6)) },
  shell: { make: () => round('#8a8f9c', '#d98a3a', .27, .85, put(rod(.29, .29, .12, 12), metal('#d98a3a'), 0, 0, -.3)), trail: SMOKE },
  rocket: { make: () => all(round('#d4d8e2', '#e0455a', .27, 1.4), [0, 1, 2, 3].map((i) => { const f = put(geo('rfin', () => new THREE.BoxGeometry(.05, .4, .45).translate(0, .36, 0)), solid('#5d6780'), 0, 0, -.5); f.rotation.z = i * Math.PI / 2; return f; }), flame(.24, 1.5).map((f) => { f.position.z -= .7; return f; }), halo('#ff8a1d', 2.2, .7)), trail: SMOKE, lamp: '#ff8a1d' },
  missile: { make: () => all(round('#6b7a5a', '#e8ecf4', .19, 1.5), [0, 1, 2, 3].map((i) => { const f = put(geo('mfin', () => new THREE.BoxGeometry(.04, .28, .35).translate(0, .26, 0)), solid('#454d61'), 0, 0, -.6); f.rotation.z = i * Math.PI / 2; return f; }), streak('#ffffff', .16, 3.6, .55)), trail: SPARK },
  flak: { make: () => all(put(rod(.32, .32, .75, 10), metal('#7d8597')), put(rod(.34, .34, .2, 10), solid('#f0a73a')), put(rod(.32, .08, .3, 10), metal('#454d61'), 0, 0, .5), halo('#ffb347', 1.6, .6)), trail: ['#ffb347', .4, .4, true] },
  bomb: { make: () => all(put(ball(.46, 2), solid('#33343f')), put(geo('bcap', () => new THREE.CylinderGeometry(.14, .16, .2, 8)), solid('#8a826e'), 0, .5, 0), lit(0, .85, 0)), trail: ['#c4bfb8', .5, .5, false], lamp: '#ffb347' },
  keg: { make: () => all(stretch(put(geo('keg', () => new THREE.LatheGeometry([[0, -.55], [.36, -.55], [.47, 0], [.36, .55], [0, .55]].map(([x, y]) => new THREE.Vector2(x, y)), 12)), solid('#b07a46')), 1.1, 1.1, 1.1), [-.35, .35].map((y) => put(geo('kband', () => new THREE.TorusGeometry(.47, .05, 6, 16).rotateX(Math.PI / 2)), metal('#454d61'), 0, y, 0)), lit(0, .95, 0)), trail: ['#c4bfb8', .5, .5, false], lamp: '#ffb347' },
  firepot: { make: () => pot('#b0603a', '#e8a548', .42, lit(0, .75, 0)), trail: FIRE, lamp: '#ff8a1d' },
  napalm: { make: () => pot('#8a4a2a', '#ff8a1d', .45, lit(0, .8, 0), mark(halo('#ff5a1f', 2.4, .6), { flick: .2 })), trail: FIRE, lamp: '#ff7a1d' },
  molotov: { make: () => all(put(geo('bottle', () => new THREE.CylinderGeometry(.27, .27, .8, 12)), solid('#2c3a34'), 0, -.15, 0), put(geo('bneck', () => new THREE.CylinderGeometry(.09, .25, .45, 10)), solid('#2c3a34'), 0, .45, 0), put(geo('blabel', () => new THREE.CylinderGeometry(.28, .28, .22, 12)), solid('#e0455a'), 0, -.1, 0), lit(0, .85, 0)), trail: FIRE, lamp: '#ff8a1d' },
  flash: { make: () => all(put(ball(.32, 1), solid('#e8e4d8')), put(ball(.14, 0), solid('#8a5a32'), 0, .34, 0), halo('#fff6c2', 1.8, .7)), trail: ['#fff6c2', .3, .5, true] },
  // fire
  fire: { make: () => fire(.38), trail: FIRE, lamp: '#ff7a2f' },
  ember: { make: () => fire(.22), trail: FIRE, lamp: '#ff7a2f' },
  fireball: { make: () => fire(.52), trail: FIRE, lamp: '#ff7a2f' },
  flare: { make: () => all(put(ball(.2, 1), bright('#ffffff')), streak('#ffb347', .3, 3.6, .85), halo('#ffb347', 2.6)), trail: SPARK, lamp: '#ffb347' },
  meteor: { make: () => all(mark(put(ball(.6, 0), solid('#4a2f2c')), { spin: 3 }), mark(put(ball(.63, 1), light('#ff6a1f', .4)), { flick: .1 }), flame(.62, 3), halo('#ff5a1f', 4)), trail: ['#ff7a1d', 1.1, .3, true], lamp: '#ff6a1f' },
  // storm and light
  spark: { make: () => all(beam('#ffffff', '#7fe3ff', 1.2, .1), mark(put(ball(.22, 0), light('#7fe3ff', .9), 0, 0, .5), { flick: .5 })), trail: ['#7fe3ff', .3, .35, true], lamp: '#7fe3ff' },
  plasma: { make: () => all(glow('#ffffff', '#3f8aff', .5), mark(put(hoop(.62, .03), light('#9fe7ff', .9)), { spin: 7, tilt: 1 })), trail: ['#6fb5ff', .6, .35, true], lamp: '#6fb5ff' },
  greenball: { make: () => glow('#ffffff', '#67d08a', .52), trail: ['#8effb0', .5, .4, true], lamp: '#67d08a' },
  laser: { make: () => beam('#f2fff2', '#8be28b', 2.6, .07), lamp: '#8be28b' },
  beam: { make: () => beam('#ffffff', '#6cf0a0', 4.2, .06), lamp: '#6cf0a0' },
  redbeam: { make: () => beam('#ffffff', '#e25050', 4.2, .07), lamp: '#e25050' },
  lightray: { make: () => beam('#ffffff', '#e8d26a', 3, .1), lamp: '#e8d26a' },
  prismlance: { make: () => all(['#ff8a8a', '#e8d26a', '#8aefaa', '#8ac8ff', '#c8a8ff'].map((c, i) => put(rod(.03, .13, .8, 6), light(c, 1), 0, 0, i * .7 - 1.8)), put(rod(.14, .001, .6, 6), bright('#ffffff'), 0, 0, 1.6), halo('#ffffff', 2, .5)), trail: ['#d8c8ff', .35, .4, true], lamp: '#ffffff' },
  glareshot: { make: () => glow('#ffffff', '#ffe98a', .42), trail: ['#fff2b0', .5, .4, true], lamp: '#ffe98a' },
  starfire: { make: () => glow('#ffffff', '#6ef0a8', .42), trail: ['#6ef0a8', .5, .4, true], lamp: '#6ef0a8' },
  orb: { make: (c) => glow('#ffffff', c || '#9fe08a', .4), trail: ['', .5, .4, true], lamp: '' },
  attuneg: { make: () => glow('#ffffff', '#6b74c8', .38), trail: ['#8a94ff', .4, .4, true], lamp: '#6b74c8' },
  attunel: { make: () => glow('#ffffff', '#e8d26a', .38), trail: ['#e8d26a', .4, .4, true], lamp: '#e8d26a' },
  attunev: { make: () => voidball(.34), trail: ['#8a5ad6', .4, .4, true], lamp: '#8a5ad6' },
  gravbolt: { make: () => voidball(.36, '#2a2440', '#6b74c8'), trail: ['#6b74c8', .4, .4, true] },
  // sea and song
  bubble: { make: () => all(put(orb(.42), keep('bubble', () => new THREE.MeshPhongMaterial({ color: '#8fe0f5', transparent: true, opacity: .45, shininess: 160, specular: '#ffffff', depthWrite: false }))), put(orb(.08), bright('#ffffff'), .16, .2, .2), put(orb(.17), light('#bff3ff', .5), -.45, .35, -.5), put(orb(.12), light('#bff3ff', .5), .4, -.3, -.8), halo('#8fe0f5', 1.7, .45)), trail: ['#bff3ff', .25, .6, true] },
  pearl: { make: () => all(put(orb(.36), keep('pearl', () => new THREE.MeshPhongMaterial({ color: '#f6ecf2', emissive: '#6a5866', shininess: 120, specular: '#ffffff' }))), halo('#f2c6d8', 2, .7)), trail: ['#f2c6d8', .35, .45, true], lamp: '#f2c6d8' },
  inkball: { make: () => all(mark(put(ball(.42, 1), solid('#4a3370')), { flick: .18, spin: 3 }), put(ball(.13, 1), solid('#4a3370'), .2, .25, -.55), put(ball(.09, 1), solid('#4a3370'), -.2, -.1, -.85), put(orb(.08), bright('#cdb8f0'), .14, .24, .2)), trail: ['#4a3370', .4, .4, false] },
  inkcloud: { make: () => all([[0, 0, 0, .5], [.45, .12, -.2, .36], [-.42, -.1, .1, .4], [.05, .4, -.1, .32], [.1, -.35, .2, .3]].map(([x, y, z, r]) => mark(put(ball(r, 1), solid('#4a3370'), x, y, z), { flick: .12 }))), trail: ['#3a2a5a', .8, .3, false] },
  inkjet: { make: () => wave('#4b3d6e', .24, 9, .26), trail: ['#4b3d6e', .35, .5, false] },
  note: { make: () => note('#e8fbff'), trail: ['#bff3ff', .35, .5, true] },
  heartnote: { make: () => { const h = put(heartShape(), metal('#ff7ab0'), -.4, .05, 0); h.scale.setScalar(.8); const n = note('#ff9ac8'); n.position.x = .45; return all(h, n); }, trail: ['#ff9ac8', .35, .5, true] },
  dirge: { make: () => note('#7fa8c8', true), trail: ['#4a5a9a', .5, .45, true] },
  heart: { make: () => { const h = put(heartShape(), metal('#ff5a9a')); h.scale.setScalar(1.35); return all(mark(h, { flick: .06 }), halo('#ff7ab0', 3.4, .6)); }, trail: ['#ff9ac8', .4, .5, true], lamp: '#ff7ab0' },
  sonicpulse: { make: () => rings('#5fcad1', [.5, .38, .26]), lamp: '#5fcad1' },
  thrum: { make: () => { const g = rings('#5fcad1', [.62, .5]); g.scale.y = .55; return g; }, lamp: '#5fcad1' },
  discordwave: { make: () => rings('#5fcad1', [.8, .62, .45, .28], .05), lamp: '#5fcad1' },
  // wood and wing
  vine: { make: () => wave('#4c9a28', .16, 12, .24, put(ball(.3, 1), solid('#8a5a32'), 0, 0, .1)), trail: ['#7ac74f', .25, .7, false] },
  leaf: { make: () => mark(stretch(put(geo('leaf', () => new THREE.OctahedronGeometry(.45)), solid('#7ac74f')), .7, .12, 1.3), { spin: 9 }) },
  bird: { make: () => all(stretch(put(ball(.3, 2), solid('#8fd36a')), .8, .8, 1.7), put(ball(.21, 2), solid('#a8e084'), 0, .14, .5), put(rod(.08, .001, .28, 5), solid('#e8c23a'), 0, .12, .78), [-1, 1].map((s) => put(ball(.045, 1), bright('#15121d'), s * .16, .2, .6)),
    [-1, 1].map((s) => { const w = mark(new THREE.Group(), { flap: s }); w.position.set(s * .16, .12, .05); const f = put(geo('wing', () => new THREE.BoxGeometry(1.05, .05, .55).translate(.52, 0, 0)), solid('#5fa846')), tip = put(geo('wtip', () => new THREE.BoxGeometry(.5, .04, .34).translate(1.2, 0, -.1)), solid('#9fe08a')); f.scale.x = tip.scale.x = s; w.add(f, tip); return w; }),
    put(slab(.3, .05, .5), solid('#4f9a3a'), 0, .02, -.7)), trail: ['#9fe08a', .25, .7, true] },
  firefly: { make: () => all(stretch(put(ball(.17, 1), solid('#33402f')), 1, 1, 1.4), put(ball(.12, 1), solid('#222b20'), 0, .02, .28), put(orb(.17), bright('#d2ffdd'), 0, 0, -.28), mark(halo('#8ee6a0', 2.2, .9), { flick: .3 }), [-1, 1].map((s) => { const w = mark(new THREE.Group(), { flap: s }); w.add(put(geo(`fly${s}`, () => new THREE.BoxGeometry(.5, .02, .22).translate(s * .27, 0, 0)), light('#eaf6ee', .7))); return w; })), trail: ['#8ee6a0', .4, .35, true], lamp: '#8ee6a0' },
  // blood, bone and hexes
  hexorb: { make: () => all(voidball(.4, '#3a0f50', '#b05ae8'), put(orb(.12), bright('#e8ffd0'), 0, 0, .3)), trail: ['#b07ae0', .55, .35, true], lamp: '#b07ae0' },
  bloodbolt: { make: () => all(stretch(put(ball(.24, 2), metal('#e0242f')), 1, 1, 1.9), streak('#e0242f', .24, 2.8, .8), put(ball(.1, 1), metal('#a01520'), .12, .1, -.9), halo('#e0242f', 1.8, .7)), trail: ['#c01a26', .32, .4, false], lamp: '#e0242f' },
  bloodbones: { make: () => all([[0, 0, 0, .3], [.35, .25, -.3, 1.4], [-.35, .1, .2, 2.4], [.1, -.35, .1, -.6]].map(([x, y, z, r]) => { const b = all(put(rod(.08, .08, .9, 6), solid('#e9e4d8')), put(ball(.14, 1), solid('#e9e4d8'), 0, 0, -.45), put(rod(.1, .001, .3, 5), solid('#b3202e'), 0, 0, .55)); b.position.set(x, y, z); b.rotation.set(r, r * 1.7, 0); return b; })), trail: ['#b3202e', .25, .5, false] },
  skullshot: { make: () => all(skull(.46), halo('#9fe8b4', 1.9, .45)), trail: ['#9fe8b4', .4, .45, true] },
  pyreskull: { make: () => all(skull(.46), flame(.5, 2.4, '#eaffe4', '#5ac864').map((f) => { f.position.z -= .1; return f; }), halo('#8ce05a', 2.8, .7)), trail: ['#8ce05a', .7, .3, true], lamp: '#8ce05a' },
  hand: { make: () => all(stretch(put(ball(.34, 1), metal('#e0645a')), 1, .5, 1.1), [-1.5, -.5, .5, 1.5].map((i) => put(rod(.08, .05, .55, 6), metal('#ff9c84'), i * .15, 0, .5)), halo('#e0645a', 2.4)), trail: ['#e0645a', .5, .4, true], lamp: '#e0645a' },
  voidbolt: { make: () => voidball(.36), trail: ['#8a5ad6', .5, .35, true], lamp: '#8a5ad6' },
  voidlance: { make: () => all(voidball(.42), put(rod(.3, .001, 1.5, 6), light('#8a5ad6', .8), 0, 0, .9), streak('#8a5ad6', .35, 2.6, .6)), trail: ['#8a5ad6', .6, .3, true], lamp: '#8a5ad6' },
  voidgyre: { make: () => all(voidball(.36), [0, 1].map((i) => mark(put(hoop(.7 + i * .2, .05), light('#8a5ad6', .9)), { spin: i ? -8 : 8, tilt: i + 1 }))), trail: ['#8a5ad6', .5, .35, true], lamp: '#8a5ad6' },
  // skills the drawn game sends as a plain glowing ball, given the shape their description asks for (see LOOKS)
  cinders: { make: () => all([[0, 0, .3, .2], [.4, .25, 0, .15], [-.4, .2, .1, .17], [.3, -.3, -.2, .13], [-.3, -.28, .2, .15], [.05, .5, -.3, .12]].map(([x, y, z, q]) => mark(put(ball(q, 0), bright(q > .16 ? '#ffd27a' : '#ff8a2a'), x, y, z), { flick: .4 })), halo('#ff7a2f', 2.8, .6)), trail: ['#ff7a2a', .5, .3, true], lamp: '#ff7a2f' },
  tarpot: { make: () => pot('#5a4030', '#2a1c14', .46, put(ball(.27, 1), solid('#1c140f'), 0, .62, 0), [[.3, .3, .3], [-.35, .1, .25], [.1, .2, -.42]].map(([x, y, z]) => stretch(put(ball(.12, 1), solid('#1c140f'), x, y, z), 1, 2, 1))), trail: ['#2a1c14', .4, .35, false] },
  blastcap: { make: () => all(put(ball(.62, 2), solid('#7a2a22')), put(geo('capring', () => new THREE.TorusGeometry(.62, .07, 6, 20).rotateX(Math.PI / 2)), metal('#d9b44a')), put(geo('bigcap', () => new THREE.CylinderGeometry(.2, .24, .24, 10)), metal('#d9b44a'), 0, .66, 0), lit(0, 1.05, 0)), trail: FIRE, lamp: '#ffb347' },
  fireshell: { make: () => all(round('#6a4a3a', '#ff9a3a', .29, .9), flame(.36, 2.2), mark(halo('#ff6a1f', 2.8, .8), { flick: .15 })), trail: FIRE, lamp: '#ff7a2f' },
  flamelance: { make: () => all(put(rod(.12, .001, 2, 6), bright('#fff1a0'), 0, 0, .8), mark(put(rod(.3, .001, 2.6, 8), light('#ff8a2a', .8), 0, 0, .7), { flick: .12 }), flame(.34, 2.6), halo('#ff5a1f', 2.6, .7)), trail: FIRE, lamp: '#ff7a2f' },
  water: { make: () => all(mark(put(ball(.42, 2), keep('water', () => new THREE.MeshPhongMaterial({ color: '#4fb0d8', emissive: '#1c5a7a', transparent: true, opacity: .85, shininess: 140, specular: '#ffffff', flatShading: true }))), { flick: .16, spin: 3 }), [[.3, .25, -.6, .15], [-.28, .1, -.8, .12], [.05, -.3, -.7, .13], [.1, .3, -1.1, .09]].map(([x, y, z, q]) => put(ball(q, 1), solid('#8fd8f2'), x, y, z)), halo('#8adcff', 2, .5)), trail: ['#a8e4f8', .4, .3, true], lamp: '#6fc6e4' },
  salt: { make: () => all([[0, 0, .1, .3], [.35, .2, -.2, .2], [-.3, .25, 0, .22], [.1, -.35, -.1, .2], [-.25, -.2, -.4, .16]].map(([x, y, z, q], i) => { const c = put(geo(`salt${q}`, () => new THREE.BoxGeometry(q, q, q)), metal('#eef4f8'), x, y, z); c.rotation.set(i, i * 2, i * 3); return c; }), halo('#e8f4ff', 2, .5)), trail: ['#eef6ff', .25, .3, true] },
  tidenote: { make: () => all(note('#d8f6ff', true), put(orb(.95), keep('bubble', () => new THREE.MeshPhongMaterial({ color: '#8fe0f5', transparent: true, opacity: .45, shininess: 160, specular: '#ffffff', depthWrite: false })))), trail: ['#8fe0f5', .4, .4, true], lamp: '#6fc6e4' },
  deepnote: { make: () => { const n = note('#7a6ad8', true); n.scale.setScalar(1.35); return all(n, halo('#4a3aa8', 3.6, .6)); }, trail: ['#5a4ac0', .6, .4, true], lamp: '#6a5ad8' },
  tentacle: { make: () => all(Array.from({ length: 12 }, (_, i) => mark(put(ball(.14 + .02 * (11 - i), 1), solid('#6a4a9a'), 0, 0, (i - 11) * .27), { snake: [i, .3] })), Array.from({ length: 5 }, (_, i) => mark(put(ball(.09, 1), solid('#e3c8f0'), .22, 0, (i * 2 - 10) * .27), { snake: [i * 2 + 1, .3] })), put(rod(.15, .02, .5, 6), solid('#6a4a9a'), 0, 0, .25)), trail: ['#4b3d6e', .3, .6, false] },
  bone: { make: () => all(put(rod(.1, .1, 1.1, 7), solid('#e9e4d8')), [-1, 1].flatMap((e) => [-1, 1].map((x) => put(ball(.17, 1), solid('#e9e4d8'), x * .12, 0, e * .58))), halo('#9fe8b4', 1.6, .35)), trail: ['#cfe8d4', .3, .5, true] },
  bonedart: { make: () => all(put(rod(.2, .001, 1.9, 5), solid('#f0ebdc'), 0, 0, .3), put(ball(.2, 1), solid('#d8d0bc'), 0, 0, -.7), streak('#9fe8b4', .18, 2.4, .5), halo('#9fe8b4', 1.7, .45)), trail: ['#9fe8b4', .3, .4, true], lamp: '#8ee6a0' },
  rot: { make: () => all(mark(put(ball(.4, 1), solid('#6f8a3a')), { flick: .2, spin: 2 }), [[.3, .2, .1], [-.25, .3, -.1], [.05, -.35, .15]].map(([x, y, z]) => put(ball(.15, 1), bright('#b8e05a'), x, y, z)), halo('#a8d84a', 2, .5)), trail: ['#8aa83a', .5, .3, false], lamp: '#a8d84a' },
  ghosthand: { make: () => all(stretch(put(ball(.38, 1), light('#8ee6a0', .85)), 1, .5, 1.15), [-1.5, -.5, .5, 1.5].map((i) => put(rod(.09, .03, .75, 6), light('#c8ffd4', .9), i * .17, 0, .65)), put(rod(.05, .09, .5, 6), light('#c8ffd4', .9), -.45, -.05, .2), put(rod(.001, .3, 1.8, 8), light('#5ac880', .6), 0, 0, -1), halo('#8ee6a0', 2.6, .6)), trail: ['#8ee6a0', .55, .35, true], lamp: '#8ee6a0' },
  ghostskull: { make: () => all(skull(.46, '#cfe8c8'), put(ball(.56, 2), light('#8ce05a', .3)), flame(.42, 2.2, '#eaffe4', '#5ac864'), halo('#8ce05a', 2.4, .55)), trail: ['#8ce05a', .5, .35, true], lamp: '#8ce05a' },
  soul: { make: (c) => all(put(orb(.24), bright('#ffffff')), mark(put(ball(.38, 1), light(c || '#a8c8ff', .7)), { flick: .2 }), Array.from({ length: 7 }, (_, i) => mark(put(ball(.26 - i * .03, 1), light(c || '#a8c8ff', .6 - i * .06), 0, 0, -.28 * (i + 1)), { snake: [i, .08 + i * .04] })), halo(c || '#a8c8ff', 2.4, .6)), trail: ['', .4, .4, true], lamp: '' },
  bloodclaw: { make: () => all([-.32, 0, .32].map((x, i) => { const c = put(geo('claw', () => new THREE.TorusGeometry(.75, .09, 5, 14, 2).rotateY(Math.PI / 2).scale(.6, 1, 1)), metal('#e0242f'), x, -.35, -.35 - Math.abs(i - 1) * .15); return c; }), halo('#e0242f', 2.4, .6)), trail: ['#c01a26', .35, .3, false], lamp: '#e0242f' },
  bloodcloud: { make: () => all([[0, 0, 0, .5], [.45, .1, -.25, .36], [-.42, -.08, .05, .4], [.05, .4, -.15, .32], [.1, -.32, .15, .3]].map(([x, y, z, q]) => mark(put(ball(q, 1), bright('#a01a2a', .7), x, y, z), { flick: .14 })), halo('#e0242f', 2.8, .45)), trail: ['#a01a2a', .9, .3, false], lamp: '#c0303f' },
  holy: { make: () => all(put(orb(.3), bright('#ffffff')), put(orb(.44), light('#ffe28a', .7)), mark(all(Array.from({ length: 8 }, (_, i) => { const q = put(rod(.07, .001, .55, 4), light('#ffe9a8', .95), Math.cos(i * Math.PI / 4) * .75, Math.sin(i * Math.PI / 4) * .75, 0); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4), 0)); return q; })), { spin: 2.5 }), halo('#ffd98a', 3.4, .7)), trail: ['#ffe9a8', .5, .4, true], lamp: '#ffe28a' },
  bramble: { make: () => all(wave('#3f7a2a', .17, 12, .24), Array.from({ length: 6 }, (_, i) => mark(put(geo('bthorn', () => new THREE.ConeGeometry(.08, .42, 4).translate(0, .28, 0)), solid('#c8d88a'), 0, 0, (i * 2 - 11) * .195), { snake: [i * 2 + 1, .24] })), put(rod(.2, .001, .6, 5), solid('#c8d88a'), 0, 0, .35)), trail: ['#7ac74f', .28, .6, false] },
  // Sawtooth's thrown disk: flat, spinning
  saw: { make: () => { const disc = mark(new THREE.Group(), { whirl: 26 }); disc.add(put(geo('disc', () => new THREE.CylinderGeometry(1.1, 1.1, .1, 24)), metal('#c9d1de')), put(geo('dhub', () => new THREE.CylinderGeometry(.35, .35, .2, 12)), solid('#f0a73a')), ...Array.from({ length: 14 }, (_, i) => { const t = put(geo('tooth', () => new THREE.ConeGeometry(.17, .42, 3).rotateZ(-Math.PI / 2 - .5).translate(1.2, 0, 0)), metal('#8a93a5')); t.rotation.y = i / 14 * Math.PI * 2; return t; })); return all(disc); }, trail: SPARK },
};

/* What each skill throws, where the game only says "a glowing ball" (or a flame, or a bullet). The look only:
   arc or straight stays the game's, except for LOBS below. */
export const LOOKS = {
  'Cinder Spray': 'cinders', 'Sticky Tar': 'tarpot', 'Blastcap': 'blastcap', 'Incendiary Shell': 'fireshell',
  'Flame Lance': 'flamelance', 'Backdraft': 'fireball', 'Draw the Ember': 'flare', 'Condenser Burst': 'water',
  'Drowning Chorus': 'tidenote', 'Abyssal Note': 'deepnote', 'Hollow the Throat': 'dirge',
  'Ink Whip': 'tentacle', 'Crushing Grip': 'tentacle', 'Eight Arms': 'tentacle', 'Abyssal Ink': 'inkball',
  'Riptide Crash': 'water', 'Undertow Grasp': 'water', 'Salt the Reef': 'salt',
  'Bone Dart': 'bonedart', 'Marrow Pierce': 'bonedart', 'Charnel Volley': 'bone', 'Rib-Splitter': 'bone', 'Rot Shot': 'rot', 'Grip of the Grave': 'ghosthand', 'Charnel Tide': 'ghostskull',
  'Wither': 'hexorb', 'Open the Vein': 'bloodclaw', 'Blood Fog': 'bloodcloud', 'Soul Siphon': 'soul',
  "Ancestors' Rebuke": 'ghostskull', 'Bind the Breath': 'soul', 'Thornlash': 'bramble', 'Grasping Roots': 'bramble',
  'Ice Lance': 'icelance', 'Frost Touch': 'frostmote',
  'Censure': 'holy', 'Dawnbreak': 'holy', 'Dissonance': 'discordwave',
};
/* Two the game leaves flat only because it has no entry for them: Vashka's other spears all arc, and so do Howitzer's other shells.
   They are lobbed here in the drawing alone. The game's rules still count them as straight, so a barrier or a fence still turns a single one aside
   (and against such a mark it is drawn flat). */
export const LOBS = { 'Hobbling Cast': { arc: 'curve', lift: 320 }, 'Incendiary Shell': { arc: 'curve' } };
export const FACES_YOU = /^(note|heartnote|dirge|tidenote|deepnote|heart)$/;      // drawn upright, like the game's music notes

export function makeShot(kind, color) {
  const def = KINDS[kind] || KINDS.orb, body = def.make(color), root = new THREE.Group(), own = (c) => (c === '' ? color || '#9fe08a' : c);
  body.traverse((o) => { if (o.isMesh && !o.material.transparent) o.castShadow = true; o.frustumCulled = false; o.userData.size = o.scale.clone(); });
  root.add(body);
  const trail = def.trail && { color: own(def.trail[0]), size: def.trail[1], gap: def.trail[2], glow: def.trail[3] };
  return { root, body, trail, lamp: def.lamp == null ? null : own(def.lamp), known: !!KINDS[kind] };
}
export function animate(body, t) {
  body.traverse((o) => {
    const d = o.userData;
    if (d.flick) o.scale.copy(d.size).multiplyScalar(1 - d.flick / 2 + Math.random() * d.flick);
    if (d.spin) { o.rotation.z = t * d.spin; if (d.tilt) o.rotation.x = d.tilt * 1.1 + t * 1.3; }
    if (d.whirl) o.rotation.y = t * d.whirl;
    if (d.flap) o.rotation.z = d.flap * (.25 + Math.sin(t * 26) * .75);
    if (d.beat != null) o.scale.copy(d.size).multiplyScalar(1 + Math.sin(t * 18 - d.beat) * .14);
    if (d.snake) o.position.y = Math.sin(t * 16 - d.snake[0] * .8) * d.snake[1];
  });
}

/* THE SKILL EFFECTS - fire, auras, shields, beams, waves, slashes and the props some skills put up, all as solid 3D things.

   game.js still decides when an effect starts, where it is and how long it lasts: it adds a page element, or puts a class on
   the fighter's card, exactly as in the drawn game. battle3d.css hides those drawings, and this file shows a 3D thing instead:
     - BURSTS    a flash on one body (burst() in game.js)
     - STAGE     something over the field (a wave, a beam, a slash)
     - auras()   whatever a status keeps going on a body for as long as it lasts

   Everything is drawn by "stamping" simple shapes afresh each frame. One draw call per shape and surface, however many there are.
   Sizes are in champion units (S): a champion stands about 5 tall. */
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), X = V(1, 0, 0), Z = V(0, 0, 1), TAU = Math.PI * 2;
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const spread = (r) => (Math.random() - .5) * 2 * r;
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const tones = new Map();
const tone = (c) => { if (c.isColor) return c; if (!tones.has(c)) tones.set(c, new THREE.Color(c)); return tones.get(c); };

/* ---------- shapes: each about 1 across, or 1 tall and standing on Y ---------- */
const flat = (g) => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f; };
const cut = (draw, depth, bevel = .04) => { const s = new THREE.Shape(); draw(s); return flat(new THREE.ExtrudeGeometry(s, { depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, -depth / 2)); };
const poly = (pts) => (s) => { pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); };
const SHAPES = {
  ball: () => new THREE.SphereGeometry(.5, 14, 10),
  rock: () => flat(new THREE.IcosahedronGeometry(.5, 0)),
  dome: () => flat(new THREE.IcosahedronGeometry(.5, 2)),
  tongue: () => new THREE.LatheGeometry([[0, -.18], [.2, -.1], [.3, .06], [.27, .24], [.17, .48], [.08, .72], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 10),
  drop: () => new THREE.LatheGeometry([[0, -.5], [.24, -.4], [.32, -.18], [.22, .08], [.08, .34], [0, .5]].map(([x, y]) => new THREE.Vector2(x, y)), 9),
  spike: () => flat(new THREE.ConeGeometry(.5, 1, 5).translate(0, .5, 0)),
  crystal: () => flat(new THREE.LatheGeometry([[0, 0], [.32, .12], [.4, .62], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 5)),
  shard: () => flat(new THREE.TetrahedronGeometry(.6)),
  bar: () => new THREE.BoxGeometry(1, 1, 1),
  rod: () => new THREE.CylinderGeometry(.5, .5, 1, 10, 1, true),
  post: () => new THREE.CylinderGeometry(.5, .5, 1, 10),
  shaft: () => new THREE.CylinderGeometry(.36, .5, 1, 20, 1, true).translate(0, .5, 0),
  cone: () => new THREE.ConeGeometry(.5, 1, 18, 1, true).translate(0, -.5, 0),                      // point at the start, mouth one unit down
  hoop: () => new THREE.TorusGeometry(.5, .028, 6, 40).rotateX(Math.PI / 2),
  band: () => new THREE.TorusGeometry(.5, .075, 8, 36).rotateX(Math.PI / 2),
  link: () => new THREE.TorusGeometry(.32, .1, 5, 10).scale(1, 1.5, 1),
  disc: () => new THREE.SphereGeometry(.5, 18, 8).scale(1, .12, 1),
  mound: () => flat(new THREE.SphereGeometry(.5, 9, 5, 0, TAU, 0, Math.PI / 2)),
  plus: () => cut(poly([[-.16, -.5], [.16, -.5], [.16, -.16], [.5, -.16], [.5, .16], [.16, .16], [.16, .5], [-.16, .5], [-.16, .16], [-.5, .16], [-.5, -.16], [-.16, -.16]]), .24),
  star: () => cut(poly(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? .2 : .5, a = i / 10 * TAU + Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r]; })), .14),
  heart: () => cut((s) => { s.moveTo(0, -.5); s.bezierCurveTo(-.95, .1, -.5, .7, 0, .28); s.bezierCurveTo(.5, .7, .95, .1, 0, -.5); }, .2, .06),
  leaf: () => cut(poly([[0, -.5], [.24, -.12], [.18, .22], [0, .5], [-.18, .22], [-.24, -.12]]), .03, .01),
  wing: () => cut(poly([[0, 0], [.32, .26], [.56, .29], [.95, .2], [.8, .07], [.83, -.04], [.68, -.02], [.67, -.14], [.53, -.09], [.48, -.24], [.37, -.14], [.22, -.19], [.15, -.07]]), .02, .008),
  coffin: () => cut(poly([[-.2, 0], [.2, 0], [.34, .7], [.2, 1], [-.2, 1], [-.34, .7]]), .26, .03),
  arc: () => {                                                      // a blade's sweep: a crescent, thick in the middle and sharp at both ends
    const n = 22, pos = [], at = (i, side, up) => { const k = i / n, a = (k - .5) * 2.5, w = Math.sin(k * Math.PI) ** .8, r = side ? 1 : 1 - .34 * w; return [Math.sin(a) * r, Math.cos(a) * r, up * .07 * w * (side ? 0 : 1)]; };
    for (let i = 0; i < n; i++) for (const up of [1, -1]) { const a = at(i, 0, up), b = at(i, 1, up), c = at(i + 1, 0, up), d = at(i + 1, 1, up); pos.push(...a, ...(up > 0 ? [...b, ...c] : [...c, ...b]), ...b, ...(up > 0 ? [...d, ...c] : [...c, ...d])); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  },
  surf: () => {                                                     // a breaking wave, seen from its end: it runs along +X and is 1 wide (Z)
    const back = [[-1, 0], [-.7, .16], [-.42, .44], [-.18, .76], [.04, .95], [.26, 1], [.44, .9], [.5, .74], [.42, .68]], front = [[.3, .74], [.16, .66], [.1, .48], [.14, .26], [.28, .08], [.4, 0]];
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([...back, ...front].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 1, steps: 9, bevelEnabled: false }).translate(0, 0, -.5), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i); p.setY(i, y * (1 - Math.abs(z) ** 3 * 4.5) * (1 + Math.sin(z * 17) * .1)); p.setX(i, p.getX(i) + Math.sin(z * 11 + 1) * .2 * y - z * z * 1.2); }      // uneven along its crest, lower and further back at the ends
    return flat(g);
  },
};

/* ---------- surfaces ----------
   hot    lit from within: pale where it faces you, its own colour at the rim. Fire, energy, blades of light.
   halo   the glow around something hot. Adds light.
   glass  clear in the middle, bright at the rim. Shields, bubbles, light shafts.
   mist   soft-edged and shaded from above. Smoke, steam, fog.
   lit    ordinary solid, lit by the scene and casting a shadow. Iron, wood, rock, drops. */
const vertex = `
  attribute vec4 aTone; varying vec4 vTone; varying vec3 vN, vV; varying float vUp;
  void main() {
    mat3 m = mat3(instanceMatrix);
    vec3 n = m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])));
    vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.);
    vN = normalMatrix * n; vUp = normalize(n).y; vV = -p.xyz; vTone = aTone;
    gl_Position = projectionMatrix * p;
  }`;
const inks = {
  hot: 'vec3 core = pow(vTone.rgb + .002, vec3(.42)) * 1.08; gl_FragColor = vec4(mix(vTone.rgb, core, smoothstep(.45, 1., f)), vTone.a * smoothstep(0., .3, f));',
  halo: 'gl_FragColor = vec4(vTone.rgb, vTone.a * f * f * f);',
  glass: 'gl_FragColor = vec4(mix(vTone.rgb, vec3(1.), pow(1. - f, 6.) * .4), vTone.a * (.05 + .6 * pow(1. - f, 2.4)));',
  mist: 'gl_FragColor = vec4(vTone.rgb * (.68 + .4 * vUp), vTone.a * smoothstep(0., .9, f));',
};
const surface = (kind) => new THREE.ShaderMaterial({
  vertexShader: vertex, transparent: true, depthWrite: false, side: kind === 'glass' ? THREE.DoubleSide : THREE.FrontSide,
  blending: kind === 'halo' || kind === 'glass' ? THREE.AdditiveBlending : THREE.NormalBlending,
  fragmentShader: `varying vec4 vTone; varying vec3 vN, vV; varying float vUp; void main() { float f = abs(dot(normalize(vN), normalize(vV))); ${inks[kind]}\n#include <colorspace_fragment>\n }`,
});

export function makeEffects({ arena, scene, camera, heroes, field, groundAt, seenAt, pxPerUnit, unitDepth, unitScale, nearest, strikeBolt, cloneRig, isOn, thrift }) {
  const now = () => performance.now() / 1000, pace = () => speedNow();
  const wide = () => field().W, tall = () => field().H;

  /* ---------- stamping ---------- */
  const MOST = 420, sheets = new Map(), mats = {}, shapes = {};
  const M = new THREE.Matrix4(), size = V(), noTurn = new THREE.Quaternion();
  function sheet(shape, kind) {
    const id = `${shape}|${kind}`;
    if (sheets.has(id)) return sheets.get(id);
    const g = (shapes[shape] ||= SHAPES[shape]()).clone();
    mats[kind] ||= kind === 'lit' ? new THREE.MeshLambertMaterial({ flatShading: true }) : surface(kind);
    const mesh = new THREE.InstancedMesh(g, mats[kind], MOST);
    const colour = new THREE.InstancedBufferAttribute(new Float32Array(MOST * (kind === 'lit' ? 3 : 4)), kind === 'lit' ? 3 : 4);
    if (kind === 'lit') { mesh.instanceColor = colour; mesh.castShadow = true; } else g.setAttribute('aTone', colour);
    for (const a of [mesh.instanceMatrix, colour]) a.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.renderOrder = { lit: 0, mist: 2, hot: 3, glass: 4, halo: 5 }[kind];
    scene.add(mesh);
    const s = { mesh, colour, kind, n: 0 };
    sheets.set(id, s);
    return s;
  }
  function stamp(shape, kind, at, turn, sx, sy, sz, color, alpha = 1) {
    const s = sheet(shape, kind);
    if (s.n >= MOST || alpha <= .004) return;
    s.mesh.setMatrixAt(s.n, M.compose(at, turn || noTurn, size.set(Math.max(sx, 1e-4), Math.max(sy, 1e-4), Math.max(sz, 1e-4))));
    const c = tone(color);
    if (s.kind === 'lit') s.colour.setXYZ(s.n++, c.r, c.g, c.b); else s.colour.setXYZW(s.n++, c.r, c.g, c.b, alpha);
  }
  const span = V(), mid = V(), lean = new THREE.Quaternion();
  function rod(kind, a, b, r, color, alpha = 1, shape = 'rod') {       // a straight piece from a to b
    span.subVectors(b, a);
    const len = span.length();
    if (len < 1e-5) return;
    stamp(shape, kind, mid.addVectors(a, b).multiplyScalar(.5), lean.setFromUnitVectors(UP, span.multiplyScalar(1 / len)), r * 2, len * 1.02, r * 2, color, alpha);
  }
  function wire(pts, r, color, { from = 0, to = 1, glow = 1, alpha = 1, taper = 0 } = {}) {      // a bright cord along points, or part of it
    const n = pts.length - 1;
    for (let i = 0; i < n; i++) {
      if ((i + 1) / n <= from || i / n >= to) continue;
      const w = r * (1 - taper * i / n);
      rod('hot', pts[i], pts[i + 1], w, color, alpha);
      if (glow) rod('halo', pts[i], pts[i + 1], w * 2.8, color, alpha * .55 * glow);
    }
  }
  const spin = (axis, a) => new THREE.Quaternion().setFromAxisAngle(axis, a);
  const twist = new THREE.Quaternion(), turned = (axis, a) => twist.setFromAxisAngle(axis, a);
  const glowAt = (at, r, color, alpha = .6) => stamp('ball', 'halo', at, null, r * 2, r * 2, r * 2, color, alpha);

  /* ---------- small things that fly off, and die ---------- */
  const bits = [];
  const CURVES = {
    pop: (k) => [Math.min(1, k / .12) * (1 - k * k), 1],
    flame: (k) => [Math.min(1, .35 + k / .22) * (1 - k) ** .75, 1 - k * k * k],
    puff: (k) => [.4 + .6 * Math.sqrt(k) + k * .25, (1 - k) ** 1.2],
    hold: (k) => [Math.min(1, k / .1) * Math.min(1, (1 - k) / .25), 1],
    fade: (k) => [1, 1 - k * k],
  };
  function bit(shape, kind, at, o) {
    if (bits.length > (thrift() ? 420 : 900)) return;
    bits.push({ shape, kind, p: at.clone(), v: o.v || V(), g: o.g || 0, drag: o.drag || 0, born: now() + (o.wait || 0), life: o.life || .5, r: o.r || .5, sy: o.long || 1, sx: o.wide || 1, c: tone(o.c || '#fff'),
      c2: o.c2 ? tone(o.c2) : null, a: o.a ?? 1, curve: CURVES[o.curve || 'pop'], aim: o.aim, q: new THREE.Quaternion(), axis: V(spread(1), spread(1), spread(1)).normalize(), w: o.spin ?? 0, off: rand(TAU), floor: o.floor, land: o.land });
  }
  const blend = new THREE.Color(), way = V();
  function flyBits(t, dt) {
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i], k = (t - b.born) / b.life;
      if (k < 0) continue;
      if (k >= 1) { bits[i] = bits.at(-1); bits.pop(); continue; }
      b.v.y -= b.g * dt;
      if (b.drag) b.v.multiplyScalar(Math.max(0, 1 - b.drag * dt));
      b.p.addScaledVector(b.v, dt);
      if (b.floor != null && b.p.y < b.floor) { b.p.y = b.floor; if (b.land) b.land(b.p); bits[i] = bits.at(-1); bits.pop(); continue; }
      const [s, a] = b.curve(k), r = b.r * s;
      if (b.aim === 'go') { if (b.v.lengthSq() > 1e-6) b.q.setFromUnitVectors(UP, way.copy(b.v).normalize()); }
      else if (b.aim === 'you') { b.q.copy(camera.quaternion); if (b.w) b.q.multiply(turned(Z, Math.sin(t * b.w + b.off) * .5)); }
      else if (b.aim === 'up') b.q.copy(turned(Z, Math.sin(t * 13 + b.off) * .22));
      else if (b.w) b.q.setFromAxisAngle(b.axis, b.off + t * b.w);
      stamp(b.shape, b.kind, b.p, b.q, r * b.sx, r * b.sy, r * b.sx, b.c2 ? blend.copy(b.c).lerp(b.c2, k) : b.c, b.a * a);
    }
  }
  const out = (sp, up = 0) => V(spread(1), spread(1), spread(1)).normalize().multiplyScalar(sp).setY(0).add(V(0, spread(sp) + up, 0));
  const FIRE = ['#ff7a08', '#ff5a04', '#ff9c10'];
  const flame = (at, S, { r = 1, up = 2.6, life = .55, c, c2, push } = {}) => bit('tongue', 'hot', at, { v: V(spread(.35 * S), rand(.7, 1.2) * up * S, spread(.35 * S)).add(push || V()), life: rand(.75, 1.2) * life, r: r * S * rand(.75, 1.2), long: 1.35, c: c || pick(FIRE), c2: c2 || '#c81400', curve: 'flame', aim: 'up' });
  const smoke = (at, S, { r = 1.2, up = 1.2, side = .8, life = .9, c = '#b9b8c2', a = .5, wait = 0, push } = {}) => bit('ball', 'mist', at, { v: V(spread(side * S), rand(.5, 1.1) * up * S, spread(side * S)).add(push || V()), drag: 1.6, life: life * rand(.8, 1.25), r: r * S * rand(.75, 1.25), c, a, curve: 'puff', wait });
  const ember = (at, S, c = '#ffb02e', sp = 7, o = {}) => bit('bar', 'hot', at, { v: out(sp * S * rand(.5, 1), sp * .25 * S), g: 9 * S, life: rand(.25, .5), r: .11 * S, long: 6, c, aim: 'go', ...o });
  const chunk = (at, S, c = '#6b6058', sp = 6, floor = 0) => bit('rock', 'lit', at, { v: out(sp * S * rand(.5, 1), sp * .7 * S), g: 22 * S, life: rand(.5, .9), r: rand(.2, .42) * S, c, spin: rand(6, 14), floor, curve: 'hold' });
  const splat = (at, r, c, life = 1.2) => bit('disc', 'lit', at.clone().setY(at.y + .02), { life, r, c, curve: 'hold' });
  const drip = (at, S, c, { sp = 5, up = 3, r = .32, floor, stain = true, g = 20, v } = {}) => bit('drop', 'lit', at, { v: v || V(spread(sp * S), rand(.3, 1.1) * up * S, spread(sp * S * .7)), g: g * S, life: 1.4, r: r * S * rand(.6, 1.2), long: 1.3, c, aim: 'go', curve: 'hold', floor, land: stain ? (p) => splat(p, r * S * 2, c, .9) : null });
  const crown = (n, fn) => { for (let i = 0; i < n; i++) { const a = (i + rand(.6)) / n * TAU; fn(V(Math.cos(a), 0, Math.sin(a)), i, a); } };

  /* ---------- things with a life of their own: step(k, t, dt) until time is up, or the game takes its element away ---------- */
  const shows = [];
  const show = (life, step, el, last) => shows.push({ born: now(), life, step, el, last });
  function runShows(t, dt) {
    for (let i = shows.length - 1; i >= 0; i--) {
      const s = shows[i], k = (t - s.born) / s.life;
      if (k >= 1 || (s.el && !s.el.isConnected)) { shows.splice(i, 1); s.last?.(); continue; }
      s.step(Math.max(0, k), t, dt);
    }
  }
  const ring = (at, S, { from = .5, to = 3, life = .6, c = '#fff', rise = 0, shape = 'hoop', kind = 'hot', turn = null, thick = 1, a = 1, follow } = {}) => { const p = at.clone(); show(life, (k) => {
    if (follow) p.copy(follow());
    const r = lerp(from, to, 1 - (1 - k) ** 2) * 2 * S, q = mid2.copy(p).setY(p.y + rise * S * k);
    stamp(shape, kind, q, turn, r, 2 * S * thick, r, c, a * (1 - k * k));
    stamp(shape, 'halo', q, turn, r, 5 * S * thick, r, c, .5 * a * (1 - k));
  }); };
  const mid2 = V();
  const flash = (at, r, c, life = .16) => { const p = at.clone(); show(life, (k) => { stamp('ball', 'hot', p, null, r * (1 + k), r * (1 + k), r * (1 + k), c, 1 - k); glowAt(p, r * 1.7 * (1 + k * .5), c, .8 * (1 - k)); }); };
  const rays = (at, S, n, c, long = 2.2, life = .3) => { const p = at.clone(), dirs = Array.from({ length: n }, () => V(spread(1), spread(1), spread(.6)).normalize()); show(life, (k) => { for (const d of dirs) stamp('spike', 'hot', way.copy(p).addScaledVector(d, S * .4), lean.setFromUnitVectors(UP, d), .22 * S * (1 - k), long * S * Math.min(1, k * 4) * (1 - k * .4), .22 * S * (1 - k), c, 1 - k); }); };

  /* light thrown by the biggest thing going on */
  const lamp = new THREE.PointLight('#fff', 0, 30, 1.4);
  scene.add(lamp);
  let want = 0;
  const shine = (at, c, power) => { if (power > want) { want = power; lamp.color.set(c); lamp.position.copy(at); } };
  const blaze = (at, c, power, life) => { const p = at.clone(); show(life, (k) => shine(p, c, power * (1 - k))); };

  /* ---------- where a fighter is ---------- */
  const spare = V();
  function on(u) {
    const h = heroes.get(u), S = unitScale(u);
    let foot;
    if (h) foot = h.root.position.clone().setY(h.root.position.y + (h.lift > -1 ? h.model.position.y * h.root.scale.y : 0));
    else { const b = stageBox(u); if (!b || !b.w) return null; foot = groundAt(b.x, b.feet, V()); }
    const high = h ? h.height * h.root.scale.y : 5 * S;
    return { u, h, S, foot, high, ground: h ? h.root.position.y : foot.y, up: (k) => foot.clone().setY(foot.y + high * k), chest: foot.clone().setY(foot.y + high * .55), head: foot.clone().setY(foot.y + high * .95) };
  }
  const front = (b, k = .9) => b.chest.clone().add(spare.subVectors(camera.position, b.chest).setY(0).normalize().multiplyScalar(k * b.S));      // just before the body, toward the player
  const boneAt = (h, re, fallback) => { h.marks ||= {}; const id = String(re); if (!(id in h.marks)) { h.marks[id] = null; h.model.traverse((o) => { if (o.isBone && !h.marks[id] && re.test(o.name)) h.marks[id] = o; }); } return h.marks[id] ? h.marks[id].getWorldPosition(V()) : fallback.clone(); };
  // A few dozen spots on the skin that move with the body, so fire sits on a shoulder and a wound bleeds from an arm.
  function skin(h) {
    if (h.skin) return h.skin;
    const all = [];
    h.model.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const g = o.geometry.attributes, every = Math.max(1, Math.floor(g.position.count / 90));
      for (let i = 0; i < g.position.count; i += every) { const b = g.skinIndex.getX(i), bone = o.skeleton.bones[b]; if (/weapon|shield|cape|bow|string|arrow/i.test(bone.name)) continue; all.push({ bone, at: V().fromBufferAttribute(g.position, i).applyMatrix4(o.bindMatrix).applyMatrix4(o.skeleton.boneInverses[b]) }); }
    });
    const start = [...String(h.u.uid)].reduce((n, c) => n * 31 + c.charCodeAt(0) >>> 0, 7);      // the same fighter always burns in the same places
    return (h.skin = Array.from({ length: Math.min(28, all.length) }, (_, i) => all[(start + i * 7919) % all.length]));
  }
  const onSkin = (b, i = Math.floor(rand(28))) => { const s = b.h && skin(b.h); return s?.length ? s[i % s.length].at.clone().applyMatrix4(s[i % s.length].bone.matrixWorld) : b.up(rand(.2, .9)).add(V(spread(.7 * b.S), 0, spread(.5 * b.S))); };

  const outside = (b, i) => { const p = onSkin(b, i), d = spare.set(p.x - b.foot.x, 0, p.z - b.foot.z).addScaledVector(Z, .5 * b.S); return p.add(d.normalize().multiplyScalar(.28 * b.S)); };

  /* ---------- BURSTS ---------- */
  const mote = (at, S, c, o = {}) => bit('ball', 'hot', at, { v: V(spread(.8 * S), rand(1, 2.6) * S, spread(.8 * S)), life: rand(.5, .9), r: rand(.12, .26) * S, c, ...o });
  const bubble = (b, c, { big = 1, life = .85, a = .9 } = {}) => show(life, (k) => {      // a cut-crystal shell that snaps up round the body
    const c0 = on(b.u)?.up(.5) || b.up(.5), s = (1 - (1 - Math.min(1, k * 4)) ** 3) * (1 + Math.sin(k * 20) * .015) * big, r = Math.max(b.high * 1.3, 5.6 * b.S) * s, f = a * Math.min(1, (1 - k) * 2.5);
    stamp('dome', 'glass', c0, turned(UP, k * 1.2), r, r, r, c, f);
    stamp('ball', 'halo', c0, null, r * 1.02, r * 1.02, r * 1.02, c, f * .16);
  });
  const BURSTS = {
    hit(b, at) { flash(at, .8 * b.S, '#ffe9b0', .14); for (let i = 0; i < 7; i++) ember(at, b.S, '#ffdf8a', 9); ring(at, b.S, { from: .2, to: 1.5, life: .22, c: '#fff4d0', turn: camera.quaternion.clone().multiply(spin(X, Math.PI / 2)), thick: .6 }); },
    fire(b, at) {
      flash(at, 1.7 * b.S, '#ff8a1e', .2); blaze(at, '#ff8a2a', 130, .55);
      for (let i = 0; i < 16; i++) { const d = V(spread(1), rand(-.3, .8), spread(1)).normalize(); flame(at.clone().addScaledVector(d, .7 * b.S), b.S, { r: 1.35, up: 2.2, life: .6, push: d.multiplyScalar(3.2 * b.S) }); }
      for (let i = 0; i < 9; i++) ember(at, b.S, '#ffb02e', 9);
      for (let i = 0; i < 5; i++) smoke(at, b.S, { c: '#4a4348', a: .5, r: 1.5, up: 3, wait: .12 + i * .04 });
    },
    heal(b) {
      crown(9, (d, i) => bit('plus', 'hot', b.foot.clone().addScaledVector(d, 1.5 * b.S).setY(b.foot.y + rand(.1, .4) * b.high), { v: V(-d.z * 1.1 * b.S, rand(2, 3.4) * b.S, d.x * 1.1 * b.S), life: rand(.8, 1.1), r: rand(.45, .75) * b.S, c: '#3fe07a', aim: 'you', wait: i * .03, curve: 'hold' }));
      ring(b.foot, b.S, { from: 1.5, to: 1.9, life: .9, c: '#4fe88a', rise: 4.6 }); ring(b.foot, b.S, { from: .6, to: 2.8, life: .6, c: '#8cf5b0', thick: .5 });
      for (let i = 0; i < 12; i++) mote(b.foot.clone().add(V(spread(1.6 * b.S), rand(2) * b.S, spread(1.2 * b.S))), b.S, '#8cf5b0', { v: V(0, rand(2, 4) * b.S, 0) });
      blaze(b.chest, '#58f090', 45, .8);
    },
    shield(b) { bubble(b, '#6db4ff'); ring(b.foot, b.S, { from: 1, to: 3, life: .5, c: '#9fd0ff' }); blaze(b.chest, '#7fbcff', 40, .7); },
    heroic(b) { bubble(b, '#3a8cff', { big: 1.12, life: 1, a: 1.2 }); crown(8, (d) => bit('spike', 'hot', b.foot.clone().addScaledVector(d, 2.2 * b.S), { life: .7, r: .5 * b.S, long: 5, c: '#4a9aff', wait: .05 })); ring(b.foot, b.S, { from: 1, to: 4, life: .7, c: '#5aa8ff', shape: 'band' }); blaze(b.chest, '#4a9aff', 80, .9); },
    buff(b) {
      for (let i = 0; i < 3; i++) setTimeout(() => ring(b.foot, b.S, { from: 1.9, to: 1.5, life: .6, c: '#ffb52e', rise: 5 }), i * 120);
      crown(8, (d) => bit('spike', 'hot', b.foot.clone().addScaledVector(d, 1.5 * b.S), { v: V(0, rand(4, 6.5) * b.S, 0), life: rand(.5, .8), r: .36 * b.S, long: 1.8, c: '#ffc24a' }));
      blaze(b.chest, '#ffb84a', 45, .7);
    },
    curse(b) {
      crown(10, (d, i) => { smoke(b.foot.clone().addScaledVector(d, 2.2 * b.S).setY(b.foot.y + rand(.1, .9) * b.high), b.S, { c: '#8a46c8', a: .5, r: 1.2, side: .2, push: d.clone().multiplyScalar(-2.4 * b.S) }); if (i % 2) bit('spike', 'hot', b.head.clone().addScaledVector(d, .9 * b.S).setY(b.head.y + 1.2 * b.S), { v: V(0, -5.5 * b.S, 0), life: .5, r: .3 * b.S, long: 3, c: '#b45cf0', aim: 'go' }); });
      ring(b.foot, b.S, { from: 3, to: .8, life: .5, c: '#a050e0' });
    },
    mana(b, at) { for (let i = 0; i < 16; i++) drip(onSkin(b), b.S, pick(['#3a7bff', '#6fb8ff', '#2a5ae0']), { sp: 2.2, up: 2.5, floor: b.ground, r: .4 }); flash(at, 1.1 * b.S, '#4a8cff', .2); },
    roar(b, at) { const q = spin(Z, Math.PI / 2); for (let i = 0; i < 3; i++) setTimeout(() => ring(at, b.S, { from: .4, to: 3.2, life: .5, c: '#ff4a3a', turn: q, shape: 'band', thick: .5 }), i * 110); ring(b.foot, b.S, { from: .8, to: 4, life: .6, c: '#ff5a44' }); for (let i = 0; i < 6; i++) smoke(b.foot, b.S, { c: '#9a8a80', side: 4, up: .5, a: .35 }); },
    grave(b) {
      crown(9, (d) => flame(b.foot.clone().addScaledVector(d, rand(.8, 1.8) * b.S), b.S, { r: 2, up: 1.5, life: .7, c: '#1fc864', c2: '#0a6a48' }));
      ring(b.foot, b.S, { from: .6, to: 3, life: .6, c: '#58f09a' });
      for (let i = 0; i < 4; i++) { const a = rand(TAU); bit('ball', 'hot', b.up(.2).add(V(Math.cos(a) * 1.3 * b.S, 0, Math.sin(a) * b.S)), { v: V(-Math.sin(a) * 2 * b.S, 3.2 * b.S, Math.cos(a) * 2 * b.S), life: .8, r: .55 * b.S, long: 1.8, c: '#8cffc0', aim: 'go' }); }
      blaze(b.chest, '#4af08a', 60, .6);
    },
    smoke(b) { crown(9, (d) => smoke(b.foot.clone().addScaledVector(d, .7 * b.S).setY(b.foot.y + .4 * b.S), b.S, { r: 1.7, side: .5, up: 1.3, a: .6, c: pick(['#c9c5c0', '#a8a4a4']), push: d.clone().multiplyScalar(3 * b.S) })); for (let i = 0; i < 4; i++) chunk(b.foot, b.S, '#7a6a58', 5, b.ground); },
    gravity(b, at) {
      for (let i = 0; i < 3; i++) setTimeout(() => ring(at, b.S, { from: 3.4, to: .2, life: .45, c: '#7a86f0', turn: spin(X, .5 - i * .5) }), i * 80);
      const p = at.clone(); show(.6, (k) => { const r = 1.6 * b.S * Math.sin(k * Math.PI); stamp('ball', 'lit', p, null, r, r, r, '#0c0a1c'); stamp('ball', 'glass', p, null, r * 1.5, r * 1.5, r * 1.5, '#7a86f0', 1); });
      for (let i = 0; i < 12; i++) { const d = V(spread(1), spread(1), spread(1)).normalize(); bit('shard', 'hot', at.clone().addScaledVector(d, 3 * b.S), { v: d.multiplyScalar(-6.5 * b.S), life: .42, r: .3 * b.S, c: '#a8b0ff', spin: 9 }); }
    },
    light(b, at) { flash(at, 1.9 * b.S, '#ffd86a', .3); rays(at, b.S, 12, '#ffe08a', 3.2, .45); for (let i = 0; i < 10; i++) mote(at, b.S, '#ffe9a0'); blaze(at, '#ffe08a', 110, .5); },
    flash(b, at) { flash(at, 2.2 * b.S, '#fff6d8', .28); rays(at, b.S, 10, '#ffffff', 3.4, .35); blaze(at, '#ffffff', 130, .35); },
    sound(b, at) { const q = spin(Z, Math.PI / 2); for (let i = 0; i < 4; i++) setTimeout(() => ring(at, b.S, { from: .3, to: 2.6, life: .5, c: '#3fd0dc', turn: q, thick: .6 }), i * 80); },
    void(b, at) {
      const p = at.clone(); show(.7, (k) => { const r = 2.3 * b.S * Math.sin(Math.min(1, k * 1.4) * Math.PI); stamp('ball', 'lit', p, null, r, r, r, '#08050f'); stamp('dome', 'glass', p, turned(UP, k * 6), r * 1.35, r * 1.35, r * 1.35, '#8a4af0', 1); });
      for (let i = 0; i < 14; i++) { const d = V(spread(1), spread(1), spread(1)).normalize(); bit('shard', 'hot', at.clone().addScaledVector(d, .6 * b.S), { v: d.multiplyScalar(rand(4, 7) * b.S), life: .5, r: .36 * b.S, c: '#a060ff', spin: 10, wait: .15 }); }
    },
    rift(b, at) { BURSTS.void(b, at); rays(at, b.S, 9, '#d8c0ff', 3, .4); },
    flak(b, at) { flash(at, 1.2 * b.S, '#ffb02e', .15); for (let i = 0; i < 12; i++) ember(at, b.S, pick(['#ffd166', '#ff9a2e']), 11); for (let i = 0; i < 6; i++) chunk(at, b.S, '#5d6780', 8, b.ground); for (let i = 0; i < 6; i++) smoke(at, b.S, { c: '#5a5868', a: .6, r: 1.4, side: 2 }); blaze(at, '#ffa040', 70, .3); },
    ink(b, at) { for (let i = 0; i < 18; i++) drip(at, b.S, pick(['#1c1230', '#33225a', '#120b20']), { sp: 5, up: 5, r: .5, floor: b.ground }); for (let i = 0; i < 4; i++) smoke(at, b.S, { c: '#2c2048', a: .7, side: 1.4 }); },
    splash(b, at) { for (let i = 0; i < 20; i++) drip(at.clone().setY(b.foot.y + rand(.1, .5) * b.high), b.S, pick(['#3aa4e8', '#8fdcff', '#d8f6ff']), { sp: 5.5, up: 8, r: .4, floor: b.ground, stain: false }); ring(b.foot, b.S, { from: .6, to: 3.2, life: .6, c: '#5ac4f0', shape: 'band', thick: .5 }); for (let i = 0; i < 4; i++) smoke(b.foot, b.S, { c: '#d8f2ff', a: .4, side: 2, up: 1.6 }); },
    ice(b, at) {
      crown(8, (d) => bit('crystal', 'hot', b.foot.clone().addScaledVector(d, rand(.9, 1.7) * b.S), { life: rand(.5, .7), r: rand(.7, 1.1) * b.S, long: rand(2, 3.4), c: '#5ac0f0', curve: 'hold' }));
      for (let i = 0; i < 12; i++) bit('shard', 'hot', at, { v: out(8 * b.S, 2 * b.S), g: 16 * b.S, life: rand(.4, .7), r: rand(.25, .5) * b.S, c: '#a8e8ff', spin: 12 });
      for (let i = 0; i < 5; i++) smoke(at, b.S, { c: '#dcf4ff', a: .4, side: 1.6 }); flash(at, 1.3 * b.S, '#a8e8ff', .16); blaze(at, '#9fe0ff', 60, .3);
    },
    shock(b, at) { const t = now(); for (let i = 0; i < 3; i++) strikeBolt(b.head.clone().add(V(spread(1.6 * b.S), rand(2) * b.S, spread(b.S))), b.foot.clone().add(V(spread(1.2 * b.S), rand(1.5) * b.S, spread(b.S))), .1 * b.S, t + .24 + i * .08); for (let i = 0; i < 9; i++) ember(at, b.S, '#7fd8ff', 9); },
    blood(b, at) { for (let i = 0; i < 16; i++) drip(at.clone().add(V(spread(.4 * b.S), spread(.6 * b.S), spread(.3 * b.S))), b.S, pick(['#8e0c18', '#6a0810', '#b01424']), { sp: 5, up: 5, floor: b.ground }); flash(at, .7 * b.S, '#ff4050', .12); },
    spark(b, at) { for (let i = 0; i < 12; i++) ember(at, b.S, '#ffe08a', 11); flash(at, .7 * b.S, '#fff0b0', .12); },
  };
  function burstOn(el, u) {
    const b = u && on(u);
    if (!b) return;
    const kind = [...el.classList].find((c) => c.startsWith('burst-'))?.slice(6);
    (BURSTS[kind] || BURSTS.hit)(b, front(b));
  }

  /* ---------- STAGE: what the game lays over the field ---------- */
  const px = (el, k) => parseFloat(el.style[k]) || 0;
  const drawn = (el) => { const r = el.getBoundingClientRect(), f = arena.getBoundingClientRect(); return { x: r.left + r.width / 2 - f.left, y: r.top + r.height / 2 - f.top, bottom: r.bottom - f.top, w: r.width, h: r.height }; };
  const theirs = (x, y) => { const u = nearest(x, y); return u && on(u); };
  const at3 = (x, y, near = .9) => { const b = theirs(x, y), S = b?.S || 1; return { p: seenAt(x, y, (b ? unitDepth(b.u) : 36) - near * S, V()), S, b }; };
  const lifeOf = (el, or) => { const a = el.getAnimations?.({ subtree: true }).map((x) => +x.effect?.getComputedTiming().endTime).filter((n) => n > 0 && n < 6000); return a?.length ? Math.max(...a) / 1000 : or / pace(); };
  const angleOf = (el) => +(el.style.transform.match(/rotate\((-?[\d.]+)/)?.[1] || 0) * Math.PI / 180;
  const pairs = {};                                       // who is beaming at whom: told by battle3d.js just before the game draws it

  function groundRing(el, run) {
    const at = groundAt(px(el, 'left'), px(el, 'top'), V()), R = px(el, 'width') / 2 / pxPerUnit(at), S = unitScale(nearest(px(el, 'left'), px(el, 'top')) || {}) || 1, life = lifeOf(el, .8);
    let owed = 0;
    show(life, (k, t, dt) => {
      const r = R * .9 * (1 - (1 - k) ** 1.7);
      owed += dt * (thrift() ? 90 : 190);
      for (; owed > 1; owed--) { const a = rand(TAU), d = V(Math.cos(a), 0, Math.sin(a) * .8); run.each(at.clone().addScaledVector(d, r), d, S, k); }
      run.step?.(at, r, S, k);
    });
  }
  const crescent = (p, S, c, { angle = 0, tilt = .5, r = 2.4, from = -1.4, to = .8, life = .34, flip = 1 } = {}) => {      // one cut: the blade's path sweeps round, then thins away
    const face = camera.quaternion.clone(), q = new THREE.Quaternion();
    show(life, (k) => { q.copy(face).multiply(turned(Z, angle)).multiply(turned(X, tilt)).multiply(turned(Z, flip * -lerp(from, to, 1 - (1 - k) ** 2.5))); const f = Math.min(1, (1 - k) * 1.6), w = r * S * (.85 + k * .25); stamp('arc', 'hot', p, q, w, w, 3 * S * (1 - k * .6), c, f); stamp('arc', 'halo', p, q, w * 1.07, w * 1.07, 7 * S, c, f * .7); });
  };
  function gash(el, c = '#ff2a1c') {                         // a straight cut hanging in the air across a body
    const x = px(el, 'left') + px(el, 'width') / 2, { p, S } = at3(x, px(el, 'top')), a = angleOf(el), len = px(el, 'width') / pxPerUnit(p) * .62;
    const d = V(Math.cos(a), -Math.sin(a), .25).normalize(), q = new THREE.Quaternion().setFromUnitVectors(UP, d), life = lifeOf(el, .9);
    show(life, (k) => { const s = Math.min(1, k / .1), f = Math.min(1, (1 - k) / .3); for (const e of [1, -1]) { const turn = e > 0 ? q : lean.copy(q).multiply(turned(X, Math.PI)); stamp('spike', 'hot', p, turn, .3 * S * f, len * s, .16 * S * f, c, f); } rod('halo', way.copy(p).addScaledVector(d, -len * s * .8), mid2.copy(p).addScaledVector(d, len * s * .8), .42 * S * f, c, .7 * f); }, el);
    for (let i = 0; i < 6; i++) ember(p, S, '#ff6a4a', 8);
    for (let i = 0; i < 6; i++) drip(p, S, '#b01422', { sp: 4, up: 4, floor: 0 });
  }
  const linePts = (line) => (line.getAttribute('points') || '').trim().split(/\s+/).map((s) => s.split(',').map(Number)).filter((p) => p.length === 2 && p.every(Number.isFinite));
  function curveOf(path, n = 26) {                          // the points of a drawn curve, each at the right depth between its two ends
    const len = path.getTotalLength(), a = path.getPointAtLength(0), b = path.getPointAtLength(len), da = depthNear(a), db = depthNear(b);
    return Array.from({ length: n + 1 }, (_, i) => { const q = path.getPointAtLength(len * i / n); return seenAt(q.x, q.y, lerp(da, db, i / n), V()); });
  }
  const depthNear = (q) => { const u = nearest(q.x, q.y); return ((u && unitDepth(u)) ?? 36) - .5; };
  const skyAbove = (p, S) => p.clone().setY(p.y + 26 * Math.max(S, .8));

  function sawBlade(p, q, r, t, c = '#aeb6c4') {
    const s = lean.copy(q).multiply(turned(UP, t * 26));
    stamp('post', 'lit', p, s, r * 1.7, r * .12, r * 1.7, c); stamp('post', 'lit', p, s, r * .6, r * .24, r * .6, '#e0a83c');
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, d = V(Math.cos(a), 0, Math.sin(a)).applyQuaternion(s); stamp('spike', 'lit', way.copy(p).addScaledVector(d, r * .8), new THREE.Quaternion().setFromUnitVectors(UP, d), r * .26, r * .34, r * .1, '#e4e9f2'); }
  }
  function drill(a, b, r, t) {                               // a screw from a to its point at b
    const d = V().subVectors(b, a), len = d.length(); if (len < .01) return; d.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, d);
    stamp('spike', 'lit', a, q, r * 1.7, len, r * 1.7, '#aeb6c4');
    for (let i = 0; i < 9; i++) { const k = i / 9, w = r * (1 - k) * 1.15; stamp('band', 'lit', way.copy(a).addScaledVector(d, len * k), lean.copy(q).multiply(turned(UP, t * 30 + i)).multiply(turned(X, .32)), w * 2, w * 2, w * 2, i % 2 ? '#e0a83c' : '#69707e'); }
  }
  function ironCross(foot, q, S, big = 1) {                  // Mordrek's grave cross: foot in the ground, arms up
    const arm = (x, y, w, h) => stamp('bar', 'lit', V(x * S * big, y * S * big, 0).applyQuaternion(q).add(foot), q, w * S * big, h * S * big, .42 * S * big, '#4c5666');
    arm(0, 2.9, .55, 6); arm(0, 4.3, 2.7, .55);
    for (const [x, y] of [[0, 6], [-1.45, 4.3], [1.45, 4.3]]) stamp('rock', 'lit', V(x * S * big, y * S * big, 0).applyQuaternion(q).add(foot), q, .85 * S * big, .85 * S * big, .6 * S * big, '#6d7a8e');
    glowAt(V(0, 4.3 * S * big, .3 * S).applyQuaternion(q).add(foot), .75 * S * big, '#58f09a', .9);
  }
  const RITES = [-.34, .34];
  function coffin(p, q, S) {
    stamp('coffin', 'lit', p, q, 4.4 * S, 5.4 * S, 4.4 * S, '#4a3426'); stamp('coffin', 'lit', V(0, .35 * S, .5 * S).applyQuaternion(q).add(p), q, 3.7 * S, 4.6 * S, 2 * S, '#6b4c36');
    stamp('bar', 'lit', V(0, 3 * S, 1.02 * S).applyQuaternion(q).add(p), q, .26 * S, 1.9 * S, .16 * S, '#a8b4a8'); stamp('bar', 'lit', V(0, 3.4 * S, 1.02 * S).applyQuaternion(q).add(p), q, 1.1 * S, .26 * S, .16 * S, '#a8b4a8');
    glowAt(V(0, 2.8 * S, 0).applyQuaternion(q).add(p), 3.4 * S, '#48e088', .28);
  }
  function laser(el, color, warm) {
    const pair = pairs.beam || {}, a = pair.u && on(pair.u), b = pair.t && on(pair.t);
    if (!a || !b || !a.h) return;
    const life = lifeOf(el, 1), started = now(); let owed = 0;
    show(life, (k, t, dt) => {
      const A = on(a.u), B = on(b.u); if (!A || !B) return;
      const s = clamp((k - .1) / .76, 0, 1), f = Math.min(1, Math.min(k / .1, (1 - k) / .1)), from = boneAt(A.h, /^head/, A.head).add(spare.subVectors(B.head, A.head).normalize().multiplyScalar(.6 * A.S)), to = B.up(lerp(.97, .04, s)).add(spare.subVectors(from, B.chest).setY(0).normalize().multiplyScalar(.5 * B.S));
      const w = .17 * A.S * f * (1 + Math.sin(t * 60) * .12);
      rod('hot', from, to, w, color); rod('halo', from, to, w * 3.6, color, .8); glowAt(to, 1.1 * B.S * f, color, .9); stamp('ball', 'hot', to, null, .7 * B.S * f, .7 * B.S * f, .7 * B.S * f, color); shine(to, color, 70 * f);
      for (owed += dt * 40; owed > 1; owed--) warm ? ember(to, B.S, '#ff7a5a', 7) : mote(to, B.S, '#8cf5b0');
    });
  }

  const STAGE = {
    firewave: (el) => groundRing(el, { each: (p, d, S) => { flame(p, S, { r: rand(1.5, 2.6), up: .7, life: .5, push: d.clone().multiplyScalar(3 * S) }); if (Math.random() < .15) smoke(p, S, { c: '#3c3438', a: .4, up: 3 }); if (Math.random() < .12) ember(p, S); }, step: (at, r, S, k) => { stamp('band', 'hot', at, null, r * 2, 2.4 * S, r * 1.6, '#ff6a10', 1 - k); shine(at.clone().setY(2 * S), '#ff7a20', 170 * (1 - k)); } }),
    slamwave: (el) => groundRing(el, { each: (p, d, S, k) => { smoke(p, S, { c: '#b8ab98', a: .7 * (1 - k * .5), r: 1.7, up: 1, side: .4, life: .6, push: d.clone().multiplyScalar(2 * S) }); if (Math.random() < .22) chunk(p, S, pick(['#7a6c5a', '#5e564c']), 4); }, step: (at, r, S, k) => { stamp('band', 'mist', at, null, r * 2, 3.4 * S, r * 1.6, '#d8ccb8', .8 * (1 - k)); stamp('hoop', 'hot', way.copy(at).setY(at.y + .1), null, r * 2, 2 * S, r * 1.6, '#ffe8c0', .8 * (1 - k)); } }),
    punchring(el) { const x = px(el, 'left') + px(el, 'width') / 2, y = px(el, 'top') + px(el, 'height') / 2, { p, S } = at3(x, y, .4), r = px(el, 'height') / 2 / pxPerUnit(p) / S; ring(p, S, { from: r * .2, to: r * 1.1, life: lifeOf(el, .36), c: '#ffe0a0', turn: spin(Z, Math.PI / 2), shape: 'band', thick: .6 }); flash(p, S, '#fff0c8', .14); for (let i = 0; i < 6; i++) ember(p, S, '#ffe0a0', 9); },
    gravegust(el) {
      const x = px(el, 'left'), y = px(el, 'top'), w = px(el, 'width'), h = px(el, 'height'), d = +el.style.getPropertyValue('--gust-dir') || 1, life = lifeOf(el, 1.6), a = groundAt(x, y + h * .9, V()), b = groundAt(x + w, y + h * .9, V()), S = theirs(x + w / 2, y + h / 2)?.S || 1; let owed = 0;
      show(life, (k, t, dt) => { const s = d > 0 ? k : 1 - k; for (owed += dt * (thrift() ? 70 : 150); owed > 1; owed--) { const p = a.clone().lerp(b, clamp(s + spread(.16), 0, 1)).add(V(0, rand(.2, 4.6) * S, spread(3.4 * S))); if (Math.random() < .55) smoke(p, S, { c: '#3fd880', a: .42, r: 2.2, side: .4, up: .5, life: .7, push: V(d * 5 * S, 0, 0) }); else bit('ball', 'hot', p, { v: V(d * rand(8, 13) * S, spread(1.5 * S), 0), life: .45, r: .16 * S, long: 8, c: '#7dffb4', aim: 'go' }); } shine(way.copy(a).lerp(b, s).setY(3 * S), '#4af08a', 55); });
    },
    steamjet(el) { const d = /180/.test(el.style.rotate) ? -1 : 1, { p, S } = at3(px(el, 'left'), px(el, 'top') + 9, .4), len = px(el, 'width') / pxPerUnit(p), life = lifeOf(el, .76); let owed = 0; show(life * .8, (k, t, dt) => { for (owed += dt * 130; owed > 1; owed--) smoke(p.clone(), S, { c: '#f4f8fc', a: .75, r: 1.1, side: .5, up: .3, life: .45, push: V(d * len * 2.6, 0, 0) }); }); },
    steamcloud(el) { const x = px(el, 'left'), y = px(el, 'top'), w = px(el, 'width'), h = px(el, 'height'), life = lifeOf(el, 1.85), b = theirs(x + w / 2, y + h / 2), S = b?.S || 1; let owed = 0; show(life * .6, (k, t, dt) => { for (owed += dt * (thrift() ? 50 : 110); owed > 1; owed--) { const q = groundAt(x + rand(.12, .88) * w, y + rand(.45, .95) * h, V()); smoke(q.setY(q.y + rand(.3, 3.4) * S), S, { c: '#eef4fa', a: .5, r: 2.8, side: .8, up: 1.1, life: life * .45 }); } }); },
    watersweep(el) {
      const x = px(el, 'left'), w = px(el, 'width'), y = px(el, 'top') + px(el, 'height'), d = +el.style.getPropertyValue('--sweep-dir') || 1, life = lifeOf(el, .82);
      const a = groundAt(x + w * .04, y - 14, V()), b = groundAt(x + w * .96, y - 14, V()), S = theirs(x + w / 2, y - 30)?.S || 1, q = d > 0 ? noTurn : spin(UP, Math.PI), deep = 15 * S; let owed = 0;
      show(life, (k, t, dt) => {
        const s = d > 0 ? k : 1 - k, p = a.clone().lerp(b, s), up = Math.sin(Math.min(1, k * 1.25 + .1) * Math.PI) ** .6, h = 3.7 * S * up;
        p.z -= deep * .2;
        stamp('surf', 'lit', p, q, 3 * S, h, deep, '#2f8ede'); stamp('surf', 'lit', mid2.copy(p).add(V(-d * .9 * S, 0, .3 * S)), q, 3.6 * S, h * .72, deep * 1.06, '#5cb8ee');
        for (owed += dt * (thrift() ? 80 : 170); owed > 1; owed--) { const f = p.clone().add(V(d * rand(.2, 1.7) * S, h * rand(.8, 1.05), spread(deep * .42))); if (Math.random() < .7) smoke(f, S, { c: '#f2fbff', a: .85, r: .95, side: .8, up: .3, life: .4, push: V(d * 4 * S, 0, 0) }); else drip(f, S, pick(['#8fdcff', '#d8f6ff']), { v: V(d * rand(4, 9) * S, rand(1, 5) * S, spread(2 * S)), r: .3, floor: 0, stain: false }); }
      });
    },
    slashArc(el, u) { const b = u && on(u); if (!b) return; const f = el.classList.contains('flip') ? -1 : 1, p = front(b, 1.1); crescent(p, b.S, '#7fd0ff', { r: 3, flip: f, angle: f * -.5, tilt: .55, life: lifeOf(el, .34) * 1.15 }); for (let i = 0; i < 8; i++) ember(p, b.S, '#d8f0ff', 9); },
    'clone-slash': (el) => gash(el), 'twin-x-slash': (el) => gash(el), 'matrix-slash': (el) => gash(el),
    sawRip(el, u) { const b = u && on(u); if (!b) return; const up = el.classList.contains('up'), full = lifeOf(el, .8), cut = parseFloat(el.firstElementChild?.style.animationDuration) / 1000 || full * .4, n = 11, pts = Array.from({ length: n + 1 }, (_, i) => front(b, 1).setY(b.foot.y + b.high * (1.04 - i / n)).add(V((i % 2 ? .22 : -.22) * b.S, 0, 0))); if (up) pts.reverse(); let owed = 0; show(full, (k, t, dt) => { const s = Math.min(1, k * full / cut), f = Math.min(1, (1 - k) / .35); wire(pts, .13 * b.S * f, '#ff9a2e', { to: s, alpha: f }); if (s < 1) for (owed += dt * 80; owed > 1; owed--) ember(pts[Math.floor(s * n)], b.S, '#ffc24a', 10); }); },
    ricospark(el) { const { p, S } = at3(px(el, 'left'), px(el, 'top')); BURSTS.spark({ S }, p); },
    'muzzle-fire'(el) { const d = /-1/.test(el.style.transform) ? -1 : 1, { p, S } = at3(px(el, 'left'), px(el, 'top'), .2), q = spin(Z, -d * Math.PI / 2); show(lifeOf(el, .26), (k) => { const s = Math.sin(Math.min(1, k * 1.6 + .2) * Math.PI); stamp('tongue', 'hot', p, q, 2 * S * s, 2.6 * S * s, 2 * S * s, '#ff7a14', 1); stamp('tongue', 'hot', p, q, S * s, 1.6 * S * s, S * s, '#ffd24a', 1); shine(p, '#ffb050', 90 * s); }); for (let i = 0; i < 7; i++) ember(p, S, '#ffd070', 6, { v: V(d * rand(5, 12) * S, spread(3 * S), spread(2 * S)) }); },
    'muzzle-smoke'(el) { const { p, S } = at3(px(el, 'left'), px(el, 'top'), .2); smoke(p, S, { c: '#cfcac4', a: .5, r: 1, life: 1, up: .8 }); },
    stormflash(el) { const b = theirs(parseFloat(el.style.getPropertyValue('--fx')), parseFloat(el.style.getPropertyValue('--fy'))); if (!b) return; blaze(b.chest, '#9fdcff', 260, .3); flash(b.chest, 2.4 * b.S, '#8fd2ff', .2); ring(b.foot, b.S, { from: .5, to: 4, life: .45, c: '#8fd2ff' }); for (let i = 0; i < 14; i++) ember(b.chest, b.S, '#a8e4ff', 12); },
    // From the end of the musket she is really holding to the head of the one she is aiming at.
    lasersight(el) {
      const u = [...heroes.keys()].find((x) => x.laserEl === el);
      show(1e4, (k, t) => {
        const mark = u?.aimShot && unitBy(u.aimShot.target), A = u && on(u), B = mark && mark.hp > 0 && on(mark);
        if (!A?.h || !B || el.style.visibility === 'hidden') return;
        const from = A.h.muzzle('slug', B.foot), to = B.h ? boneAt(B.h, /^head/, B.head) : B.head.clone();
        if (!from) return;
        to.y += .3 * B.S;
        to.add(spare.subVectors(from, to).normalize().multiplyScalar(.55 * B.S));
        rod('hot', from, to, .035 * A.S, '#ff2a2a', .9); rod('halo', from, to, .12 * A.S, '#ff2a2a', .5);
        stamp('ball', 'hot', to, null, .3 * B.S, .3 * B.S, .3 * B.S, '#ff3a3a', .8 + Math.sin(t * 9) * .2); glowAt(to, .5 * B.S, '#ff3030', .8);
      }, el);
    },
    graveshine(el) { const a = parseFloat(el.style.transform.match(/rotate\((-?[\d.]+)/)?.[1] || 0) * Math.PI / 180, x = px(el, 'left'), y = px(el, 'top'), w = px(el, 'width'), A = at3(x, y, .2), B = at3(x + Math.cos(a) * w, y + Math.sin(a) * w, 0), d = V().subVectors(B.p, A.p), len = d.length(), q = new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), d.normalize()), r = 2.8 * B.S; show(lifeOf(el, 1), (k, t) => { const f = smoothstep(k, .25, .5) * (1 - smoothstep(k, .7, 1)); for (const [s, o] of [[2, .5], [1.2, .6], [.5, .8]]) stamp('cone', 'halo', A.p, q, r * s, len * 1.12, r * s, '#58f09a', o * f); glowAt(A.p, 1.3 * A.S * f, '#8cffc0', 1); if (f > .5) { flame(B.p.clone().add(V(spread(1.4 * B.S), spread(2 * B.S), 0)), B.S, { c: '#2fd070', c2: '#0a6a48', r: .7 }); shine(B.p, '#4af08a', 70 * f); } }); },
    ropebind(el, u) { show(3e4, (k, t) => { const b = u && on(u); if (!b) return; for (let i = 0; i < 3; i++) { const p = b.up(.42 + i * .14), w = (2.5 - Math.abs(i - 1) * .2) * b.S, q = turned(Z, Math.sin(t * 5 + i) * .1); stamp('band', 'hot', p, q, w, 3 * b.S, w * .85, '#c0203a', 1); stamp('band', 'halo', p, q, w, 8 * b.S, w * .85, '#ff3050', .4); } }, el); },
    'rites-drop'(el) { const u = allUnits().find((x) => String(x.uid) === el.dataset.on), n = arena.querySelectorAll(`.rites-drop[data-on="${el.dataset.on}"]`).length - 1, life = lifeOf(el, .4), born = now(); show(3e4, (k, t) => { const b = u && on(u); if (!b) return; const s = Math.min(1, (t - born) / life); ironCross(b.foot.clone().add(V((n % 2 ? -1.6 : 1.6) * b.S, 22 * b.S * (1 - s * s) - .3 * b.S, .9 * b.S)), turned(Z, RITES[(n + 1) % 2]).clone(), b.S, 1.05); }, el); },
    grindSparks(el) { const d = el.classList.contains('west') ? 1 : -1; let owed = 0; show(3e4, (k, t, dt) => { const { p, S } = at3(px(el, 'left'), px(el, 'top')); for (owed += dt * 75; owed > 1; owed--) ember(p, S, pick(['#ffd070', '#ff9a2e']), 9, { v: V(d * rand(4, 11) * S, rand(1, 8) * S, spread(3 * S)) }); shine(p, '#ffb050', 50); }, el); },
    drillTrack(el) { if (el.previousElementSibling?.classList.contains('drillTrack')) return; const b = el.firstElementChild; show(3e4, (k, t) => { const w = px(el, 'width'), west = Math.abs(parseFloat(el.style.rotate) || 0) > 1 ? -1 : 1, x = px(el, 'left'), y = px(el, 'top') + px(el, 'height') / 2, s = clamp(1 + (parseFloat(getComputedStyle(b).translate) || 0) / w, 0, 1), A = at3(x, y, .1), B = theirs(x + west * w * .7, y); const z = B ? unitDepth(B.u) : 36; drill(seenAt(x, y, z, V()), seenAt(x + west * w * s, y, z, V()), .42 * A.S, t); }, el); },
    drillExit(el) { const { p, S } = at3(px(el, 'left'), px(el, 'top')); flash(p, 1.3 * S, '#ffd070', .15); for (let i = 0; i < 12; i++) ember(p, S, '#ffd070', 11); for (let i = 0; i < 6; i++) chunk(p, S, '#9aa3b0', 7); },
    ucut(el) { const saw = el.classList.contains('saw'), x = px(el, 'left'), y = px(el, 'top') + px(el, 'height'), g = groundAt(x, y, V()), S = theirs(x, y - 20)?.S || 1, q = spin(X, Math.PI / 2), rise = (k) => smoothstep(k, 0, .32) * (1 - smoothstep(k, .62, 1)); show(lifeOf(el, .62), (k, t, dt) => { const s = rise(k); if (saw) sawBlade(g.clone().setY(lerp(-2.4, 2.2, s) * S), q, 2.1 * S, t); else drill(g.clone().setY(-.4), g.clone().setY(5 * S * s + .02), .8 * S, t); if (Math.random() < dt * 50) ember(g, S, '#ffc060', 9); if (Math.random() < dt * 30) chunk(g, S, '#6a5a48', 6); }); },
    ucutDust(el) { const g = groundAt(px(el, 'left'), px(el, 'top'), V()), S = theirs(px(el, 'left'), px(el, 'top') - 20)?.S || 1; crown(7, (d) => smoke(g, S, { c: '#a8957c', a: .55, r: 1.3, push: d.clone().multiplyScalar(3 * S) })); },
    bloodDrop(el) { const k = el.getAnimations()[0]?.effect.getKeyframes().map((f) => f.transform.match(/-?[\d.]+(?=px)/g)?.map(Number)); if (!k?.[0]) return; const { p, S } = at3(k[0][0], k[0][1], .5), d = Math.sign(k.at(-1)[0] - k[0][0]); drip(p, S, pick(['#8e0c18', '#6a0810']), { v: V(d * rand(2, 9) * S, rand(1, 6) * S, spread(3 * S)), floor: 0, r: .36 }); },
    'kh-shed'(el) { const k = el.getAnimations()[0]?.effect.getKeyframes().map((f) => f.transform.match(/-?[\d.]+(?=px)/g)?.map(Number)); if (!k?.[0]) return; const { p, S } = at3(k[0][0], k[0][1], .6), life = lifeOf(el, .7), u = pxPerUnit(p); bit('heart', 'hot', p, { v: V((k.at(-1)[0] - k[0][0]) / u / life, (k[0][1] - k.at(-1)[1]) / u / life, spread(S)), life, r: rand(.5, .85) * S, c: pick(['#ff3a8a', '#ff6bb5', '#e0245e']), aim: 'you', spin: 6, curve: 'hold' }); },
    sxFlicker(el) { const { p, S } = at3(px(el, 'left'), px(el, 'top'), .3); show(.34, (k, t) => { for (const s of [1, -1]) stamp('wing', 'lit', p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s > 0 ? Math.sin(k * 18) * .9 : Math.PI - Math.sin(k * 18) * .9, .3)), 4.2 * S * (1 - k * .5), 4.2 * S * (1 - k * .5), 4 * S, '#5a2a70'); }); for (let i = 0; i < 10; i++) ember(p, S, '#ff5ab0', 8); for (let i = 0; i < 4; i++) smoke(p, S, { c: '#4a2060', a: .5, life: .5 }); },
    sxWing(el) { const f = el.getAnimations()[0]?.effect.getKeyframes()[0]?.transform.match(/-?[\d.]+/g)?.map(Number); if (!f) return; const { p, S } = at3(f[0], f[1], .5), d = Math.sign(f[3]) || 1; show(lifeOf(el, .24) * 1.2, (k) => { const s = smoothstep(k, 0, .75), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(.3, d > 0 ? 0 : Math.PI, lerp(1.9, -.5, s))); stamp('wing', 'lit', p, q, 6.4 * S, 6.4 * S, 5 * S, '#6a3480'); }); crescent(p.clone().add(V(d * 1.4 * S, 0, .3)), S, '#ff4aa8', { r: 3, flip: d, angle: -d * .9, life: .32 }); },
    'flak-cloud'(el) {
      const x = parseFloat(el.style.left) / 100 * wide(), y = parseFloat(el.style.top) / 100 * tall(), p = seenAt(x, y, 34, V()), S = 1.05;
      const balls = Array.from({ length: 16 }, (_, i) => ({ o: V(spread(3), spread(1.1), spread(1.4)), r: rand(1.5, 2.8), hot: i > 10, d: i * .025, w: rand(1, 2.4) })); let went = 0, owed = 0;
      flash(p, 4 * S, '#ffd070', .22); ring(p, S, { from: .5, to: 4.6, life: .4, thick: .6, c: '#ffc060', turn: camera.quaternion.clone().multiply(spin(X, Math.PI / 2)) }); blaze(p, '#ffa040', 160, .5); for (let i = 0; i < 26; i++) ember(p, S, pick(['#ffd166', '#ff8f1e']), 15); for (let i = 0; i < 10; i++) chunk(p, S, '#5d6780', 10);
      show(3e4, (k, t, dt) => {
        const gone = el.classList.contains('fc-gone'), flare = el.classList.contains('fc-flare'); if (gone && !went) went = t; const f = went ? Math.max(0, 1 - (t - went) / .7) : 1, age = k * 3e4;
        for (const b of balls) { const s = clamp((age - b.d) / .22, 0, 1), r = b.r * S * s * (1 + Math.sin(t * b.w) * .06) * (went ? 1.4 - f * .4 : 1), q = way.copy(b.o).multiplyScalar(s).add(p); const lick = .5 + Math.sin(t * (9 + b.w * 5) + b.w * 9) * .16; b.hot ? stamp('ball', 'hot', q, null, r * lick, r * lick, r * lick, '#ff6a08', f * (flare ? 1 : .9)) : stamp('ball', 'mist', q, null, r, r, r, '#5c5866', .85 * f); }
        if (!went && Math.random() < dt * 34) flame(p.clone().add(V(spread(2.4), spread(.8), .8)), S, { r: 1.7, up: 1.6, life: .5 });
        if (!went) for (owed += dt * 8; owed > 1; owed--) ember(p.clone().add(V(spread(3), -1, 0)), S, '#ffb02e', 3);
        shine(p, '#ff9a3a', 45 * f);
      }, el);
    },
    coffinfly(el) { show(3e4, (k, t) => { const r = drawn(el), b = theirs(r.x, r.y), S = (b?.S || 1) * .62; coffin(seenAt(r.x, r.y, (b ? unitDepth(b.u) : 36) - 1, V()).add(V(0, -2.7 * S, 0)), turned(Z, Math.sin(t * 8) * .15).clone(), S); if (Math.random() < .5) flame(seenAt(r.x, r.y, 35, V()), S, { c: '#2fd070', c2: '#0a6a48', r: .8, up: .8 }); }, el); },
    cloneflit: (el) => ghost(el), matrixclone: (el) => ghost(el),
    revWrenches(el) { show(3e4, (k, t) => { for (const w of el.children) { const { p, S } = at3(px(w, 'left'), px(w, 'top'), 1.3), side = +w.style.getPropertyValue('--s') || 1, q = turned(Z, side * (Math.sin(t * 13) * .45)).clone(), end = V(-side * 1.7 * S, 0, 0).applyQuaternion(q).add(p); rod('lit', p, end, .16 * S, '#b8c0cc', 1, 'post'); stamp('band', 'lit', p, lean.copy(q).multiply(turned(X, Math.PI / 2)), .8 * S, 1.6 * S, .8 * S, '#d8dee8'); if (Math.random() < .1) ember(p, S, '#ffd070', 6); } }, el); },
  };
  // A champion's shadow double (Ryuunosuke): his own 3D body, dark and see-through, striking where the game puts the drawing.
  function ghost(el) {
    const u = allUnits().find((x) => x.id === 'ryuunosuke' && heroes.get(x)), h = u && heroes.get(u);
    if (!h) return;
    const body = cloneRig(h.model), mat = new THREE.MeshLambertMaterial({ color: '#1c1630', emissive: '#5a1420', transparent: true, opacity: 0, flatShading: true }), root = new THREE.Group();
    body.traverse((o) => { if (o.isMesh) { o.material = Array.isArray(o.material) ? o.material.map(() => mat) : mat; o.frustumCulled = false; } });
    body.position.set(0, 0, 0); body.visible = true;
    root.add(body); scene.add(root);
    const mixer = new THREE.AnimationMixer(body), clip = h.acts.attack?.getClip();
    if (clip) { const a = mixer.clipAction(clip); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.timeScale = 1.2 * pace(); a.play(); }
    let last = null; root.scale.copy(h.root.scale);
    const d0 = facing(u);
    show(6, (k, t, dt) => { const r = drawn(el), p = groundAt(r.x, r.bottom, root.position), going = last == null ? 0 : r.x - last; last = r.x; body.rotation.y = (Math.abs(going) > .5 ? Math.sign(going) : -d0) * 1.35; mat.opacity = Math.min(.8, +getComputedStyle(el).opacity); mixer.update(dt); if (Math.random() < dt * 24) smoke(p.clone().add(V(spread(h.root.scale.y), rand(3) * h.root.scale.y, 0)), h.root.scale.y, { c: '#2a1c44', a: .5, life: .5 }); }, el,
      () => { scene.remove(root); mat.dispose(); body.traverse((o) => o.skeleton?.dispose()); });
  }
  /* Lines the game draws as an svg: lightning, beams, shafts of light, Vesper's blood rite. */
  const BEAMS = { water: ['#3aa4e8', false], hellfire: ['#ff5a14', true], bloodlink: ['#c01830', false] };
  function bolt(el) {
    const c = el.classList;
    if (c.contains('storm')) {
      if (c.contains('revarcs')) { const r = theirs(...(linePts(el.querySelector('polyline')) || [[0, 0]])[0]); let next = 0; show(8, (k, t) => { const b = r && on(r.u); if (!b || t < next) return; next = t + .09; for (let i = 0; i < 2; i++) { const a = rand(TAU), e = a + rand(.8, 1.5), y = rand(.15, .8), at = (q, h) => b.up(h).add(V(Math.cos(q) * 1.9 * b.S, 0, Math.sin(q) * 1.6 * b.S)); strikeBolt(at(a, y), at(e, y + spread(.3)), .05 * b.S, t + .12); } }, el); return; }
      const pts = linePts(el.querySelector('polyline') || el); let a = pts[0], b = pts.at(-1), next = 0;
      show(8, (k, t) => { const line = el.querySelector('.sb-body'); if (!line || t < next) return; const p = linePts(line); a = p[0]; b = p.at(-1); if (!a || !b) return; next = t + .11; const A = at3(a[0], a[1], .3), B = at3(b[0], b[1], .3); strikeBolt(A.p, B.p, (c.contains('hard') ? .26 : .15) * B.S, t + .11); glowAt(A.p, 1.4 * A.S, '#8fd2ff', 1); }, el);
      return;
    }
    const life = lifeOf(el, .9);
    if (c.contains('backwash')) {
      const pts = linePts(el.querySelector('polyline')), a = pts[0], b = pts.at(-1), da = depthNear({ x: a[0], y: a[1] }), db = depthNear({ x: b[0], y: b[1] }), [col, hot] = BEAMS[['hellfire', 'bloodlink'].find((n) => c.contains(n)) || 'water'], S = theirs(...b)?.S || 1;
      const line = pts.map(([x, y], i) => seenAt(x, y, lerp(da, db, i / (pts.length - 1)), V()));
      show(life, (k, t) => { const s = Math.min(1, k / .45), f = Math.min(1, (1 - k) / .4), live = line.map((p, i) => p.clone().add(V(0, Math.sin(i * .9 - t * 26) * .18 * S, Math.cos(i * .9 - t * 26) * .3 * S))); wire(live, .26 * S * f, col, { to: s, alpha: f }); const tip = live[Math.floor(s * (live.length - 1))]; if (k < .7) { const p = pick(live.slice(0, Math.max(1, Math.floor(s * live.length)))); hot ? flame(p, S, { r: .8, up: 2 }) : drip(p, S, col, { sp: 1.5, up: 1.5, r: .26, floor: 0, stain: false }); } glowAt(tip, 1.2 * S * f, col, .9); shine(tip, col, 60 * f); }, el);
      return;
    }
    const mid = (poly) => { const p = linePts(poly); return [p.reduce((n, q) => n + q[0], 0) / p.length, Math.max(...p.map((q) => q[1]))]; };
    if (c.contains('sacredlight') || c.contains('torrent')) {
      const holy = c.contains('sacredlight'), [x, y] = mid(el.querySelector('polygon')), b = theirs(x, y - 20); if (!b) return;
      const { S, foot } = b, col = holy ? '#ffd45a' : '#d01428', top = skyAbove(foot, S), land = holy ? .22 : .26; let owed = 0;
      show(life, (k, t, dt) => {
        const s = Math.min(1, k / land), f = Math.min(1, (1 - k) / .28), low = lerp(top.y, foot.y, s), h = top.y - low, p = way.copy(foot).setY(low);
        if (holy) { for (const [w, a] of [[5.2, .32], [3.4, .34], [1.6, .45]]) stamp('shaft', 'halo', p, turned(UP, t * .6), w * S, h, w * S, col, a * f); stamp('shaft', 'glass', p, null, 4.4 * S, h, 4.4 * S, col, .55 * f); }
        else { stamp('shaft', 'hot', p, turned(UP, t * 7), 2.3 * S * f, h, 2.3 * S * f, col, .95 * f); stamp('shaft', 'halo', p, null, 5.4 * S, h, 5.4 * S, '#ff2038', .8 * f); }
        if (s >= 1) { const r = (holy ? 5.4 : 6.4) * S * Math.min(1, (k - land) * 5); stamp('disc', 'halo', foot, null, r, 1.2 * S, r * .8, col, .9 * f); stamp('hoop', 'hot', foot, null, r, 2 * S, r * .8, col, .8 * f); shine(b.up(.7), col, 90 * f); }
        if (k < .75) for (owed += dt * (holy ? 26 : 60); owed > 1; owed--) { const q = foot.clone().add(V(spread(1.6 * S), 0, spread(1.2 * S))); holy ? bit('ball', 'hot', q.setY(foot.y + rand(1, 9) * S), { v: V(0, -1.4 * S, 0), life: .7, r: .2 * S, c: '#ffe9a0' }) : drip(q.setY(lerp(low, top.y, rand(.4))), S, '#b01020', { v: V(0, -14 * S, 0), floor: foot.y, r: .5 }); }
      }, el);
      return;
    }
    if (c.contains('pillar')) {
      const o = el.querySelector('.rt-orb'), x = +o.getAttribute('cx'), y = +o.getAttribute('cy'), { p, S } = at3(x, y, .2);
      show(life, (k, t) => { const s = Math.min(1, k / .45), f = Math.min(1, (1 - k) / .5), h = 26 * S * s; stamp('shaft', 'hot', p, turned(UP, t * 9), 1.7 * S * f, h, 1.7 * S * f, '#e01830', f); stamp('shaft', 'halo', p, null, 4 * S, h, 4 * S, '#ff2038', .8 * f); stamp('ball', 'hot', p, null, 2.6 * S * (1 - s), 2.6 * S * (1 - s), 2.6 * S * (1 - s), '#ff3048', 1); shine(p, '#ff2a3a', 140 * f); drip(p.clone().add(V(spread(S), rand(4) * S, 0)), S, '#b01020', { sp: 4, up: 5, floor: 0 }); }, el);
      return;
    }
    if (c.contains('gather')) {
      const lines = [...el.querySelectorAll('.rt-body')].map((q) => curveOf(q)), o = el.querySelector('.rt-orb'), { p, S } = at3(+o.getAttribute('cx'), +o.getAttribute('cy'), .8);
      show(life, (k, t) => { const to = Math.min(1, k / .45), from = Math.max(0, (k - .62) / .38); for (const l of lines) { wire(l, .3 * S, '#c01428', { from, to }); if (k < .9) drip(l[Math.floor(lerp(from, to, Math.random()) * (l.length - 1))], S, '#a01020', { sp: .6, up: .5, r: .28, floor: 0 }); } const r = (.5 + 2.3 * k) * S * (1 + Math.sin(t * 16) * .05); stamp('ball', 'hot', p, null, r, r, r, '#d01428', 1); stamp('dome', 'glass', p, turned(UP, t * 4), r * 1.5, r * 1.5, r * 1.5, '#ff3048', .8); glowAt(p, r * 1.5, '#ff2038', .7); shine(p, '#ff2a3a', 90 * k); }, el);
    }
  }

  const isBeam = (el) => el.style.marginTop === '-30px' && el.style.clipPath;
  function adopt(el) {
    if (el.nodeType !== 1 || el.adopted || !isOn() || document.hidden) return;
    const c = el.classList;
    el.adopted = true;
    if (c.contains('burst')) { const card = el.closest('.unit'); return burstOn(el, card && allUnits().find((u) => actorEl(u) === card)); }
    if (c.contains('bolt')) return bolt(el);
    for (const name of c) if (STAGE[name]) { const card = el.closest('.unit'); return STAGE[name](el, card && allUnits().find((u) => actorEl(u) === card)); }
    if (el.parentElement !== arena || c.length) return;
    if (isBeam(el)) { el.style.visibility = 'hidden'; const green = /103/.test(el.style.background || el.style.backgroundImage); return laser(el, green ? '#30e070' : '#ff2a2a', !green); }
    if (el.style.borderRadius === '50%' && el.style.width === '28px') { el.style.visibility = 'hidden'; const g = groundAt(px(el, 'left'), px(el, 'top'), V()); BURSTS.flak({ S: theirs(px(el, 'left'), px(el, 'top'))?.S || 1, ground: 0 }, g.setY(.4)); }
  }
  new MutationObserver((list) => { for (const m of list) for (const el of m.addedNodes) try { adopt(el); } catch (e) { complain(e); } }).observe(arena, { childList: true, subtree: true });
  const told = new Set(), complain = (e) => { if (!told.has(e.message)) { told.add(e.message); console.error('3D effect:', e); } };

  /* ---------- auras: what a status keeps going on a body ---------- */
  const every = (h, name, rate, dt, fn) => { const o = (h.owed ||= {}); o[name] = Math.min(4, (o[name] || 0) + dt * rate * (thrift() ? .5 : 1)); for (; o[name] >= 1; o[name]--) fn(); };
  const since = (h, name, live, t) => { const s = (h.since ||= {}); if (!live) { s[name] = 0; return 0; } return t - (s[name] ||= t); };
  const orbit = (b, a, r, y, flatten = .8) => b.foot.clone().add(V(Math.cos(a) * r * b.S, y * b.S, Math.sin(a) * r * b.S * flatten));
  const swirl = (b, t, n, r, y, c, w, { long = 9, a = .9, speed = 5 } = {}) => { for (let i = 0; i < n; i++) for (let j = 0; j < long; j++) { const q = t * speed + i / n * TAU - j * .13, s = w * b.S * (1 - j / long); stamp('ball', 'hot', orbit(b, q, r, y + Math.sin(q * 1.5 + i) * .25), null, s, s, s, c, a * (1 - j / long)); } };
  const vines = new WeakMap();
  function fence(b, f, t, age) {                             // Barrow's graveyard railing, planted before the body it protects
    const s = 1 - (1 - Math.min(1, age / .7)) ** 3, o = b.foot.clone().setY(b.ground).add(V(f * 2.1 * b.S, 0, .5 * b.S)), y0 = lerp(-4.4, 0, s) * b.S, turn = spin(UP, -f * .55), at = (x, y, z = 0) => V(x * b.S, y * b.S, z * b.S).applyQuaternion(turn).add(o).add(V(0, y0, 0));
    for (let i = 0; i < 5; i++) { const x = (i - 2) * .72; stamp('post', 'lit', at(x, 1.9), turn, .2 * b.S, 3.8 * b.S, .2 * b.S, '#4c5666'); stamp('spike', 'lit', at(x, 3.75), turn, .5 * b.S, .85 * b.S, .3 * b.S, '#7de8a0'); glowAt(at(x, 4.1), .5 * b.S, '#48e088', .5); }
    for (const y of [.9, 3.1]) stamp('bar', 'lit', at(0, y), turn, 3.5 * b.S, .2 * b.S, .2 * b.S, '#5c6878');
    for (let i = 0; i < 6; i++) stamp('mound', 'lit', V((i - 2.5) * .7 * b.S, -.05, ((i % 2) * .5 - .2) * b.S).applyQuaternion(turn).add(o), turn, 1.3 * b.S, 1.1 * b.S, 1.2 * b.S, '#4a3a2c');
    if (age < .5) chunk(o, b.S, '#5a4836', 5);
  }
  function bunker(b, f, t, age, breaking) {                  // Bulwark-7 folded shut inside his anchor rig
    const S = b.S * 1.25, shake = breaking ? spread(.12 * S) : 0, drop1 = Math.max(0, 1 - age / .35), o = b.foot.clone().setY(b.ground).add(V(shake, 0, 0)), P = (x, y, z) => V(x * S, y * S, z * S).add(o);
    for (const s of [1, -1]) { stamp('bar', 'lit', P(s * 1.15, 1.75 + drop1 * 3, .1), turned(Z, s * .26), .5 * S, 3.6 * S, 2.7 * S, '#566178'); stamp('bar', 'lit', P(s * 1.42, 1.2 + drop1 * 3, .1), turned(Z, s * .26), .3 * S, 1.3 * S, 2.9 * S, '#7c89a2'); }
    stamp('bar', 'lit', P(0, 3.3 + drop1 * 4, .1), null, 1.9 * S, .5 * S, 2.8 * S, '#69758c'); stamp('bar', 'lit', P(0, 1.6 + drop1 * 3, .9), null, 1.9 * S, 2.9 * S, .4 * S, '#475066');
    stamp('bar', 'hot', P(0, 2.1 + drop1 * 3, 1.15), null, 1.3 * S, .28 * S, .1 * S, '#ff9a1e', breaking ? rand(.3, 1) : .7 + Math.sin(t * 2.6) * .3); stamp('bar', 'halo', P(0, .22, 1.35), null, 3.8 * S, .5 * S, .5 * S, '#ffa030', .9); stamp('bar', 'hot', P(0, .2, 1.35), null, 3.2 * S, .12 * S, .12 * S, '#ff9a1e', .6 + Math.sin(t * 2.6) * .4);
    for (let i = 0; i < 4; i++) { const s = Math.max(0, 1 - Math.max(0, age - .1 - i * .07) / .2), p = P((i - 1.5) * 1.15, .75 + s * 2.4, 1.5); stamp('post', 'lit', p, null, .3 * S, 1.3 * S, .3 * S, '#434c5e'); stamp('bar', 'lit', p.clone().setY(p.y + .6 * S), null, .6 * S, .2 * S, .6 * S, '#f0a73a'); }
    if (breaking) { ember(P(spread(1.4), rand(.5, 3), 1.3), S, '#ffb040', 6); if (Math.random() < .4) chunk(P(spread(1.4), 2, 1), S, '#69758c', 6); }
    else if (age < .5 && Math.random() < .5) smoke(o, S, { c: '#a89a88', a: .5, side: 3 });
  }
  const BLOOD = ['#8e0c18', '#6a0810'];
  function auras(h, el, t, dt) {
    const c = el.classList, b = on(h.u), tint = h.tint ||= new THREE.Color();
    tint.setRGB(0, 0, 0);
    if (!b) return;
    const S = b.S, f = facing(h.u), has = (n) => c.contains(n), fallen = h.fallen || h.u.hp <= 0;
    const glow = (r, g, k) => { tint.r += r; tint.g += g; tint.b += k; };
    // the props
    const box = since(h, 'box', has('boxed'), t), dug = since(h, 'dug', has('buried'), t), shut = since(h, 'shut', has('bunkered') || has('breaking'), t), held = since(h, 'fence', has('fenced') && !fallen, t);
    if (has('boxed')) { const s = Math.max(0, 1 - box / .35); coffin(b.foot.clone().setY(b.ground + s * s * 4 * S), noTurn, S * (1 - s * .15)); every(h, 'box', 5, dt, () => flame(b.foot.clone().add(V(spread(1.8 * S), 0, .8 * S)), S, { c: '#2fd070', c2: '#0a6a48', r: .7, up: 2 })); }
    if (has('buried')) { const s = Math.min(1, dug / .5), p = b.foot.clone().setY(b.ground - .05); stamp('mound', 'lit', p, null, 5.2 * S * s, 3 * S * s, 4 * S * s, '#54412f'); for (let i = 0; i < 7; i++) { const a = i * 2.4; stamp('rock', 'lit', p.clone().add(V(Math.cos(a) * 2 * S * s, .25 * S, Math.sin(a) * 1.5 * S * s)), turned(UP, i), .9 * S * s, .7 * S * s, .8 * S * s, i % 2 ? '#6a543c' : '#46372a'); } if (dug < .6) chunk(p, S, '#6a543c', 6); every(h, 'dug', 3, dt, () => flame(p.clone().add(V(spread(1.6 * S), .8 * S, S)), S, { c: '#2fd070', c2: '#0a6a48', r: .55, up: 1.6 })); }
    if (has('bunkered') || has('breaking')) bunker(b, f, t, shut, has('breaking')); else if (h.wasShut) { for (let i = 0; i < 14; i++) chunk(b.chest, S, pick(['#69758c', '#475066']), 8); BURSTS.smoke(b); }
    h.wasShut = has('bunkered') || has('breaking');
    if (has('pinned')) { for (const [i, a] of RITES.entries()) ironCross(b.foot.clone().setY(b.ground).add(V((i ? 1.6 : -1.6) * S, -.3 * S, .9 * S)), turned(Z, a).clone(), S, 1.05); every(h, 'pin', 6, dt, () => mote(b.foot.clone().add(V(spread(2 * S), 0, spread(S))), S, '#58f09a')); }
    if (held) fence(b, f, t, held);
    if (fallen || !h.model.visible) return;
    const wet = has('st-soaked');
    if (has('st-burn')) {
      const k = wet ? .5 : 1, w = .5 + Math.sin(t * 17 + h.u.uid?.length) * .5;
      every(h, 'burn', 66, dt, () => { const i = Math.floor(rand(11)); flame(outside(b, i), S, { r: (i % 3 ? 1.05 : 1.6) * k, up: 3, life: .48 }); });
      every(h, 'burnSmoke', 4, dt, () => smoke(b.up(rand(.8, 1.05)).add(V(spread(.6 * S), 0, 0)), S, { c: '#38343a', a: .42, r: .9, up: 3, side: .3 }));
      every(h, 'burnSpark', 5, dt, () => ember(onSkin(b), S, '#ffb02e', 2.5, { g: -3 * S, life: .6 }));
      glow(.16 + w * .06, .045 + w * .02, 0); shine(front(b, 1.6), '#ff8226', (26 + w * 14) * k);
    }
    if (has('st-poison')) { every(h, 'poison', 15, dt, () => bit('ball', 'glass', onSkin(b), { v: V(spread(.4 * S), rand(1, 2.2) * S, spread(.3 * S)), life: rand(.6, 1.1), r: rand(.3, .65) * S, c: '#8ee83a', curve: 'hold' })); every(h, 'poisonMist', 12, dt, () => smoke(orbit(b, rand(TAU), 1.2, rand(.2, 2.6)), S, { c: '#6fb52c', a: .3, r: 1.5, up: .6, side: .4 })); every(h, 'poisonDrop', 3, dt, () => drip(onSkin(b), S, '#7ac82e', { sp: .3, up: 0, r: .3, floor: b.ground })); glow(.02, .09, 0); }
    if (has('st-bleed')) { every(h, 'bleed', 9, dt, () => drip(onSkin(b, Math.floor(rand(5)) * 3), S, pick(BLOOD), { sp: .5, up: .8, r: .34, floor: b.ground })); glow(.06, 0, 0); }
    if (wet) { every(h, 'soak', 10, dt, () => drip(onSkin(b), S, pick(['#5ab4f0', '#a8e0ff']), { sp: .3, up: 0, r: .26, floor: b.ground, stain: false })); every(h, 'ripple', 1.4, dt, () => ring(b.foot.clone().add(V(spread(S), .04, spread(.6 * S))), S, { from: .15, to: 1, life: .6, c: '#8fd0f8', thick: .3, a: .7 })); }
    if (has('st-stun') || has('bashed')) { const top = boneAt(h, /^head/, b.head), y = Math.max(top.y + 1.1 * S, b.head.y); for (let i = 0; i < 4; i++) { const a = t * 3.4 + i / 4 * TAU, p = V(top.x + Math.cos(a) * 1.3 * S, y + Math.sin(a) * .22 * S, top.z + Math.sin(a) * 1.1 * S); stamp('star', 'hot', p, spin(UP, t * 5 + i), .75 * S, .75 * S, .75 * S, '#ffc21e'); glowAt(p, .55 * S, '#ffd040', .5); } stamp('hoop', 'hot', V(top.x, y, top.z), turned(X, .17), 2.6 * S, 1.6 * S, 2.2 * S, '#ffd040', .55); }
    const root = since(h, 'roots', has('st-roots'), t);
    if (has('st-roots')) {
      if (!vines.has(h)) vines.set(h, Array.from({ length: 7 }, (_, i) => ({ a: i / 7 * TAU + rand(.4), w: rand(1.2, 2.2) * (i % 2 ? 1 : -1), h: rand(1.6, 2.9) })));
      for (const v of vines.get(h)) { const s = 1 - (1 - Math.min(1, root / .55)) ** 2, n = 7; let last = null; for (let i = 0; i <= n; i++) { const k = i / n, q = b.foot.clone().setY(b.ground).add(V(Math.cos(v.a + k * v.w) * lerp(1.9, .85, k) * S, k * v.h * s * S - .1, Math.sin(v.a + k * v.w) * lerp(1.6, .75, k) * S)); q.x += Math.sin(t * 1.7 + i + v.a) * .05 * S; if (last) { rod('lit', last, q, lerp(.21, .05, k) * S, i % 2 ? '#5a7a34' : '#4c6a2c', 1, 'post'); if (i % 2) stamp('spike', 'lit', q, turned(Z, v.a), .22 * S, .5 * S, .22 * S, '#8a6a3c'); else if (s > .6) stamp('leaf', 'lit', q, new THREE.Quaternion().setFromEuler(new THREE.Euler(v.a, i, 1)), .8 * S, .8 * S, .8 * S, '#7cc04a'); } last = q; } }
      if (root < .5) every(h, 'dirt', 30, dt, () => chunk(b.foot, S, '#5a4836', 4, b.ground));
    }
    if (has('st-taunt')) { const p = b.foot.clone().setY(b.ground + .06), w = 1 + Math.sin(t * 5) * .06; stamp('band', 'hot', p, null, 5.2 * S * w, 1.4 * S, 4.2 * S * w, '#ff3a1e'); stamp('band', 'halo', p, null, 5.2 * S * w, 5 * S, 4.2 * S * w, '#ff3a1e', .5); for (let i = 0; i < 8; i++) { const a = t * .8 + i / 8 * TAU, d = V(-Math.cos(a), .5, -Math.sin(a)).normalize(); stamp('spike', 'hot', orbit(b, a, 2.7 * w, .1), lean.setFromUnitVectors(UP, d), .5 * S, 1.1 * S, .5 * S, '#ff5a2a'); } glow(.05, .01, 0); }
    if (has('st-stride')) { swirl(b, t, 2, 1.9, .4, '#6fd88a', .45, { speed: 4, long: 13 }); every(h, 'stride', 2.5, dt, () => bit('leaf', 'lit', orbit(b, rand(TAU), 1.8, .3), { v: V(-f * rand(1, 3) * S, rand(1, 2.4) * S, spread(S)), life: 1, r: .5 * S, c: '#7cc85a', spin: 6, curve: 'hold' })); }
    if (has('hastened')) { swirl(b, t, 3, 2.1, .5, '#2aa0ff', .62, { speed: 8, long: 14 }); every(h, 'haste', 12, dt, () => bit('ball', 'hot', b.foot.clone().add(V(spread(1.4 * S), rand(.2, 3) * S, spread(S))), { v: V(-f * rand(6, 10) * S, 0, 0), life: .28, r: .12 * S, long: 10, c: '#6fd0ff', aim: 'go' })); }
    if (has('misted')) { every(h, 'mist', 15, dt, () => { const a = rand(TAU); smoke(orbit(b, a, rand(.7, 1.7), rand(.1, 2.6)), S, { c: pick(['#a02838', '#701424']), a: .42, r: 1.9, up: .4, side: .2, life: 1.3, push: V(-Math.sin(a) * 1.3 * S, 0, Math.cos(a) * S) }); }); glow(.1, 0, .015); }
    if (has('weakened')) { every(h, 'weak', 12, dt, () => { const a = rand(TAU); smoke(orbit(b, a, rand(.9, 1.8), rand(.1, 2.8)), S, { c: pick(['#7a40c8', '#52248e']), a: .4, r: 1.7, up: .3, side: .2, life: 1.2, push: V(-Math.sin(a) * 1.1 * S, 0, Math.cos(a) * .9 * S) }); }); every(h, 'weakDrop', 4, dt, () => bit('spike', 'hot', orbit(b, rand(TAU), 1.5, rand(3, 5)), { v: V(0, -2.6 * S, 0), life: .8, r: .3 * S, long: 2, c: '#a060f0', aim: 'go' })); glow(.03, 0, .09); }
    if (has('blinded')) { const e = boneAt(h, /^head/, b.head); every(h, 'blind', 9, dt, () => bit('star', 'hot', e.clone().add(V(spread(.9 * S), spread(.6 * S) + .3 * S, .7 * S)), { life: .5, r: rand(.35, .7) * S, c: '#ffe98a', aim: 'you', spin: 8 })); stamp('band', 'mist', e.clone().setY(e.y + .3 * S), turned(X, .1), 1.9 * S, 5 * S, 1.7 * S, '#1c1826', .75); }
    if (has('mending')) every(h, 'mend', 4.5, dt, () => bit('plus', 'hot', orbit(b, rand(TAU), 1.3, rand(.3, 2)), { v: V(0, rand(1.4, 2.4) * S, 0), life: 1.3, r: rand(.4, .65) * S, c: '#3fe07a', aim: 'you', spin: 2, curve: 'hold' }));
    if (has('empowered') || has('frenzied')) { const wild = has('frenzied'), hands = [boneAt(h, /^(hand|forearm)[._]?(l|L)|^hand/, b.up(.45)), boneAt(h, /^(hand|forearm)[._]?(r|R)|^weapon/, b.up(.45))]; for (const p of hands) { glowAt(p, (wild ? 1.5 : 1.15) * S * (1 + Math.sin(t * (wild ? 18 : 5)) * .14), '#ff1c1c', .8); every(h, 'fist', wild ? 17 : 11, dt, () => flame(p.clone().add(V(spread(.3 * S), 0, spread(.3 * S))), S, { r: wild ? .95 : .75, up: 2.4, life: .4, c: '#ff2a1a', c2: '#8a0410' })); } if (wild) ring3(b, t, '#ff2030'); glow(wild ? .14 : .06, 0, .005); }
    if (has('charmed')) for (const [y, w, d] of [[2.4, 3.3, 1], [.5, 3, -1]]) { const p = b.foot.clone().setY(b.foot.y + y * S), q = turned(UP, 0); stamp('band', 'hot', p, q, w * S, 1.3 * S, w * .86 * S, '#28d858'); stamp('band', 'halo', p, q, w * S, 5 * S, w * .86 * S, '#3dff78', .45); for (let i = 0; i < 3; i++) stamp('shard', 'hot', orbit(b, d * t * 2 + i / 3 * TAU, w / 2, y, .86), spin(UP, t * 4), .5 * S, .5 * S, .5 * S, '#8cffb0'); }
    if (has('leaking')) { every(h, 'leak', 9, dt, () => drip(onSkin(b), S, pick(['#2a5ae8', '#4a8cff']), { sp: .3, up: 0, r: .34, floor: b.ground })); const w = 4 * S * (1 + Math.sin(t * 2.5) * .05); stamp('disc', 'mist', b.foot.clone().setY(b.ground + .05), null, w, .6 * S, w * .8, '#1e4ed8', .8); every(h, 'leakUp', 3, dt, () => bit('ball', 'glass', orbit(b, rand(TAU), 1.2, .1), { v: V(0, 1.2 * S, 0), life: 1, r: .4 * S, c: '#5a9cff', curve: 'hold' })); glow(0, .01, .07); }
    if (has('disarmed')) { const p = boneAt(h, /^(hand|forearm)[._]?(r|R)|^hand/, b.up(.45)); stamp('band', 'hot', p, spin(X, 1.1 + Math.sin(t * 2) * .2), 1.5 * S, 1.6 * S, 1.5 * S, '#b85a1e', .9); every(h, 'disarm', 4, dt, () => bit('shard', 'lit', p, { v: V(spread(1.4 * S), S, spread(S)), g: 8 * S, life: .7, r: .26 * S, c: '#8a8f9a', spin: 8 })); }
    if (has('grudge')) { every(h, 'grudge', 40, dt, () => flame(outside(b), S, { r: 1, up: 2.6, life: .5, c: '#ff1020', c2: '#70000e' })); ring3(b, t, '#ff1c2c'); glow(.24, 0, .01); shine(b.chest, '#ff2030', 34); }
    if (has('undying')) { every(h, 'undying', 20, dt, () => { const a = rand(TAU); flame(orbit(b, a, rand(1, 1.6), 0), S, { r: 1.05, up: 4, life: .8, c: '#26c868', c2: '#07503a' }); }); ring3(b, t, '#48e088'); shine(b.chest, '#48f08c', 22); }
    const heat = parseFloat(el.style.getPropertyValue('--heat-glow')) || 0;
    if (heat > .35) { every(h, 'heat', heat * 9, dt, () => ember(onSkin(b), S, '#ff8a1e', 1.8, { g: -4 * S, life: .7, long: 2 })); every(h, 'heatSteam', heat * 5, dt, () => smoke(b.up(rand(.75, 1)), S, { c: '#d8d4d0', a: .3, r: .8, up: 3, side: .5 })); if (heat > .8) every(h, 'heatFire', 14, dt, () => flame(onSkin(b), S, { r: .7, up: 2.6, life: .4 })); }
  }
  const ring3 = (b, t, c) => { const w = 3.7 * b.S * (1 + Math.sin(t * 4) * .05), p = mid2.copy(b.foot).setY(b.ground + .06); stamp('hoop', 'hot', p, null, w, 1.8 * b.S, w * .82, c, .9); stamp('band', 'halo', p, null, w, 4 * b.S, w * .82, c, .4); };

  /* ---------- what stays on the ground, or strung between two fighters ---------- */
  function standing(t, dt) {
    const fires = arena.querySelectorAll(':scope > .gfire > .gf');
    fires.forEach((el, i) => {                              // Molotov's fire: each tongue the game deals is a small blaze that dies down and flares up again
      const g = el.spot && el.spotW === wide() ? el.spot : (el.spotW = wide(), el.spot = groundAt(parseFloat(el.style.left) / 100 * wide(), parseFloat(el.style.top) / 100 * tall(), V())), s = (+el.style.getPropertyValue('--gs') || 1) * clamp((t - (el.lit ||= t + i * .045)) / .4, 0, 1), w = s * (.62 + .38 * Math.sin(t * 2.2 + i % 3 * 2.1)) * 1.15;
      for (let j = 0; j < 3; j++) { const a = j * 2.1 + i, p = g.clone().add(V(Math.cos(a) * .42 * s, .1, Math.sin(a) * .4 * s)), r = w * (j ? .9 : 1.35); stamp('tongue', 'hot', p, turned(Z, Math.sin(t * 9 + a * 3) * .16), r, r * (1.35 + Math.sin(t * 14 + a * 5) * .22), r, j ? '#ff7a12' : '#ff5206'); }
      stamp('disc', 'halo', g, null, 4 * w, .6, 3.2 * w, '#ff6a14', .55);
      if (Math.random() < dt * .8) ember(g, 1, '#ffb02e', 2.5, { g: -3, life: .8 });
      if (Math.random() < dt * .5) smoke(g.clone().setY(1.6), 1, { c: '#38343a', a: .35, up: 2.4 });
    });
    if (fires.length) shine(fires[Math.floor(fires.length / 2)].spot.clone().setY(1.6), '#ff7a20', 60 + Math.sin(t * 15) * 12);
    for (const el of arena.querySelectorAll(':scope > .ucground:not(.sink) > .ucg')) {      // Undercut's blades, up and down in three waves
      const w = +el.style.getPropertyValue('--uw') || 0, k = ((t / 2.4 + w / 3) % 1 + 1) % 1, s = +el.style.getPropertyValue('--us') || 1;
      if (k > .33) { el.spot = null; continue; }
      const g = el.spot ||= groundAt(parseFloat(el.style.left) / 100 * wide(), parseFloat(el.style.top) / 100 * tall(), V()), up = smoothstep(k, 0, .07) * (1 - smoothstep(k, .24, .32));
      if (el.classList.contains('saw')) sawBlade(way.copy(g).setY(lerp(-1.2, .1, up) * s).clone(), spin(X, Math.PI / 2), 1.15 * s, t);
      else if (el.classList.contains('drill')) drill(g.clone().setY(-.1), g.clone().setY(2.1 * s * up + .02), .42 * s, t);
      else for (const x of [-.5, 0, .5]) stamp('spike', 'lit', V(g.x + x * s, -.05, g.z), turned(Z, -x * .3), .6 * s, (x ? 1.2 : 1.9) * s * up, .6 * s, '#aeb6c4');
      if (k < .08 && Math.random() < dt * 25) chunk(g, .7, '#6a5a48', 4);
    }
    const vein = arena.querySelector('#bloodTethers');      // Morwenna's veins, from her to everyone she mends
    if (vein) for (const path of vein.querySelectorAll('.tv-body')) {
      const d = path.getAttribute('d'); if (!d) continue;
      if (path.was !== d) { path.was = d; path.line = curveOf(path, 18); }
      const l = path.line; wire(l, .13, '#b01830', { glow: .8 });
      for (let i = 0; i < 4; i++) { const k = (t * .7 + i / 4) % 1 * (l.length - 1), j = Math.floor(k), p = mid2.copy(l[j]).lerp(l[Math.min(j + 1, l.length - 1)], k - j); stamp('ball', 'hot', p, null, .52, .52, .52, '#ff4a60'); }
      for (const p of [l[0], l.at(-1)]) { const r = .8 + Math.sin(t * 5.7) * .15; stamp('ball', 'hot', p, null, r, r, r, '#d02840'); glowAt(p, r, '#ff3050', .6); }
    }
    for (const el of arena.querySelectorAll(':scope > .bloodcloud')) {      // Vesper's thrown blood, churning in the sky over whoever it is meant for
      if (el.style.visibility !== 'visible') continue;
      const x = parseFloat(el.style.left), w = theirs(x, tall() * .5), S = 1, age = clamp((t - (el.lit ||= t)) / .5, 0, 1), c = seenAt(x, tall() * .1, w ? unitDepth(w.u) : 36, V());
      el.at = el.at ? el.at.lerp(c, Math.min(1, dt * 6)) : c;
      for (let i = 0; i < 11; i++) {
        const a = i * 2.4 + t * .5, far = i ? .7 + (i % 4) * .55 : 0, r = (i ? 1.5 + (i % 3) * .5 : 2.7) * age * (1 + Math.sin(t * 2.6 + i * 1.9) * .1);
        stamp('ball', 'lit', V(el.at.x + Math.cos(a) * far * 1.5 * S, el.at.y + Math.sin(i * 1.7 + t * .8) * .32, el.at.z + Math.sin(a) * far * .7), null, r, r * .74, r, i % 3 ? '#7a0c1a' : '#a01426');
      }
      stamp('ball', 'halo', el.at, null, 7.5 * age, 4 * age, 6 * age, '#e0203a', .4 + Math.sin(t * 4) * .08);
      if (Math.random() < dt * 9) drip(V(el.at.x + spread(1.8), el.at.y - .9, el.at.z + spread(.8)), S, '#a01024', { v: V(), floor: 0 });
    }
    for (const a of allUnits()) {                            // the chain from Tharos's anchor to whoever it holds
      const h = a.attach === 'anchor' && a.hp > 0 && unitBy(a.hostUid); if (!h || h.hp <= 0) continue;
      const A = on(a), B = on(h); if (!A || !B) continue;
      const p0 = A.up(.87), p1 = B.up(.4).add(V(-facing(h) * .7 * B.S, 0, -.3 * B.S)), len = p0.distanceTo(p1), n = clamp(Math.round(len / (.55 * B.S)), 4, 40), at = (k) => p0.clone().lerp(p1, k).add(V(0, -Math.sin(k * Math.PI) * len * .16, 0));
      for (let i = 0; i < n; i++) { const k = (i + .5) / n, p = at(k), d = at(Math.min(1, k + .02)).sub(at(Math.max(0, k - .02))).normalize(); if (p.y < .15) p.y = .15; stamp('link', 'lit', p, new THREE.Quaternion().setFromUnitVectors(UP, d).multiply(turned(UP, i % 2 ? Math.PI / 2 : 0)), .75 * B.S, .75 * B.S, .75 * B.S, i % 2 ? '#7a8496' : '#98a3b6'); }
    }
  }

  function frame(dt) {
    const t = now();
    want = 0;
    for (const s of sheets.values()) s.n = 0;
    const safe = (fn) => { try { fn(); } catch (e) { complain(e); } };
    for (const h of heroes.values()) { const el = h && actorEl(h.u); if (el) safe(() => auras(h, el, t, dt)); }
    safe(() => standing(t, dt));
    safe(() => runShows(t, dt));
    safe(() => flyBits(t, dt));
    for (const s of sheets.values()) {
      s.mesh.count = s.n;
      s.mesh.visible = s.n > 0;
      if (!s.n) continue;
      for (const a of [s.mesh.instanceMatrix, s.colour]) { a.clearUpdateRanges(); a.addUpdateRange(0, s.n * a.itemSize); a.needsUpdate = true; }
    }
    lamp.intensity = want > lamp.intensity ? want : Math.max(want, lamp.intensity - dt * 500);
  }
  function clear() { bits.length = 0; for (const s of shows.splice(0)) s.last?.(); for (const s of sheets.values()) { s.n = s.mesh.count = 0; s.mesh.visible = false; } lamp.intensity = 0; }
  // Every surface is made ready before the first blow, so the first fire doesn't cost a stutter.
  function warm(renderer) { for (const kind of ['hot', 'halo', 'glass', 'mist', 'lit']) { const s = sheet('ball', kind); s.mesh.visible = true; } renderer.compile(scene, camera); }
  return { frame, clear, warm, pairs, bits, shows, sheets, BURSTS, STAGE, on, get lamp() { return lamp; } };
}

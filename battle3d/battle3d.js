/* BURIZZA IN 3D - a drawing layer over the real game.
   game.js is untouched and still decides everything: whose turn it is, what lands, who falls. It also still moves its own
   page elements about (running in, leaping, being knocked back). This file watches those elements and stands a 3D
   champion on the same spot, then plays the matching Blender animation when the game asks for a swing, a shot or a spell.
   Anyone without a 3D model keeps the game's own drawing. */
import * as THREE from 'three';
import { GLTFLoader } from './vendor/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from './vendor/addons/utils/SkeletonUtils.js';
import { makeShot, animate, softDot, LOOKS, LOBS, FACES_YOU } from './shots.js';
import { makeEffects } from './effects.js';
import { makeRunes } from './runes.js';
import { dress, grainOn } from './finish.js';

const HERE = new URL('.', import.meta.url).href;
const book = await (await fetch(`${HERE}champions.json`)).json();
// monsters.json: monsters, bosses, totems and other summoned things. tall: how much of their square they fill; from: the bone their magic leaves; turn: how far a standing stone faces away from the player.
const INFO = { ...await (await fetch(`${HERE}monsters.json`)).json(), ...Object.fromEntries(book.champions.map((c) => [c.id, c])) };
const { clamp, lerp } = THREE.MathUtils;
const arena = document.querySelector('#arena');
const canvas = document.createElement('canvas');
canvas.id = 'stage3d';
arena.prepend(canvas);

/* ---------- renderer, camera, light ---------- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene();
const skyArt = document.createElement('canvas');      // repainted when the weather or the ground changes
skyArt.width = 4; skyArt.height = 128;
scene.background = new THREE.CanvasTexture(skyArt);
scene.background.colorSpace = THREE.SRGBColorSpace;
scene.fog = new THREE.Fog('#34303d', 55, 170);
const FOV = 26, HORIZON = .05, EYE = 10;              // HORIZON: how far down the field the skyline sits (0 = top edge)
const camera = new THREE.PerspectiveCamera(FOV, 2, 1, 260);
const TAN = Math.tan(FOV / 2 * Math.PI / 180);
camera.position.set(0, EYE, 0);
camera.rotation.x = -Math.atan((.5 - HORIZON) * 2 * TAN);
const hemi = new THREE.HemisphereLight('#ffffff', '#6a655c', 2.7);
const key = new THREE.DirectionalLight('#fff0d8', 2.6);
key.position.set(-18, 34, -8);
key.target.position.set(0, 0, -36);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -36, right: 36, top: 34, bottom: -34, near: 1, far: 100 });
key.shadow.bias = -.001;
key.shadow.normalBias = .05;
const rim = new THREE.DirectionalLight('#ff9a3c', 1.3);
rim.position.set(8, 14, -80);
rim.target.position.set(0, 0, -30);
scene.add(hemi, key, key.target, rim, rim.target);

/* ---------- the four battlefields ---------- */
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const between = (a, b) => a + rnd() * (b - a);
const lit = (color, o = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...o });
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function scatter(group, geo, mat, spots, colors) {     // one draw call per kind, however many there are
  const im = new THREE.InstancedMesh(geo, mat, spots.length);
  spots.forEach((s, i) => {
    im.setMatrixAt(i, M.compose(P.set(s.x, s.y || 0, s.z), Q.setFromAxisAngle(UP, s.turn || 0), S.set(s.w, s.h, s.d || s.w)));
    if (colors) im.setColorAt(i, new THREE.Color(colors[i % colors.length]));
  });
  im.frustumCulled = false;
  im.receiveShadow = true;
  group.add(im);
  return im;
}
const box = (w, h, d, y = h / 2) => new THREE.BoxGeometry(w, h, d).translate(0, y, 0);
const back = (n, near, far, make) => Array.from({ length: n }, (_, i) => { const z = -between(near, far); return { x: between(-1, 1) * -z * .62, z, turn: rnd() * 6, ...make(i) }; });

function speckled(base, spots) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = spots[i % spots.length]; g.globalAlpha = .3;
    g.beginPath(); g.ellipse(rnd() * 512, rnd() * 512, between(2, 14), between(1, 7), rnd() * 3, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(7, 7);
  t.anisotropy = 8;
  return t;
}
function flagstones() {                                // a castle floor: cut slabs, some of them iced over
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 512;
  seed = 11;
  g.fillStyle = '#2f3a48'; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 8; y++) for (let x = -1; x < 8; x++) {
    const px = x * 64 + (y % 2) * 32;
    g.fillStyle = ['#566476', '#5f6e81', '#4d5a6b', '#66768a'][Math.floor(rnd() * 4)]; g.fillRect(px + 1.5, y * 64 + 1.5, 61, 61);
    if (rnd() < .3) { g.fillStyle = 'rgba(190,225,245,.3)'; g.beginPath(); g.ellipse(px + 32, y * 64 + 32, between(12, 28), between(8, 22), rnd() * 3, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(15, 15); t.anisotropy = 8;
  return t;
}
const soils = {
  forest: speckled('#3d5434', ['#33482c', '#4a6239', '#574c35', '#62553b']),
  village: speckled('#6a5842', ['#5b4a37', '#78654b', '#54603a', '#80704f']),
  ruins: speckled('#565a5e', ['#4a4e54', '#64686a', '#4c5648', '#6d6f6c']),
  cave: speckled('#4c443e', ['#413a35', '#584e46', '#373230', '#61564b']),
  castle: flagstones(),
};
const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 200).rotateX(-Math.PI / 2).translate(0, 0, -80), new THREE.MeshLambertMaterial());
ground.receiveShadow = true;
scene.add(ground);
const water = new THREE.Mesh(new THREE.PlaneGeometry(260, 200).rotateX(-Math.PI / 2).translate(0, .04, -80),
  new THREE.MeshLambertMaterial({ color: '#4f7f9c', transparent: true, opacity: 0, depthWrite: false }));
scene.add(water);

const FIELDS = {
  forest(g) {
    const trees = back(110, 74, 135, () => ({ w: between(1.5, 2.6), h: between(1.6, 3) }));
    for (const side of [-1, 1]) for (let i = 0; i < 7; i++) { const z = -between(46, 72); trees.push({ x: side * (-z * .46 + between(1, 7)), z, w: between(1.2, 1.8), h: between(1.3, 2), turn: rnd() * 6 }); }
    const greens = ['#3d6a48', '#305a3a', '#4a7548', '#3a5c48'];
    for (const [r, h, y] of [[1.9, 3, 2.3], [1.5, 2.6, 3.9], [1, 2.3, 5.3]]) scatter(g, new THREE.ConeGeometry(r, h, 7).translate(0, y, 0), lit('#fff'), trees, greens);
    scatter(g, new THREE.CylinderGeometry(.25, .36, 1.4, 6).translate(0, .7, 0), lit('#5a4130'), trees);
    scatter(g, new THREE.DodecahedronGeometry(1), lit('#7d7a72'), back(26, 24, 78, () => ({ y: .1, w: between(.4, 1.3), h: between(.3, .9) })));
    const blade = new THREE.ConeGeometry(.12, .8, 3).translate(0, .4, 0);
    scatter(g, blade, lit('#fff'), back(700, 20, 85, () => ({ w: between(.7, 1.6), h: between(.5, 1.2) })), ['#56763f', '#668646', '#476535', '#848c48']);
  },
  village(g) {
    const homes = Array.from({ length: 9 }, (_, i) => ({ x: (i - 4) * 14 + between(-2, 2), z: -between(80, 100), w: between(1, 1.35), h: between(1, 1.4), turn: between(-.35, .35) }));
    scatter(g, box(8, 5, 6), lit('#fff'), homes, ['#c9b28c', '#b89b78', '#d3c09c']);
    const roof = new THREE.CylinderGeometry(0, 6.2, 4, 4, 1).rotateY(Math.PI / 4).translate(0, 7, 0);
    scatter(g, roof, lit('#fff'), homes, ['#8a4a36', '#6f4334', '#94593a']);
    scatter(g, box(1, 1.3, .2, 2.6).translate(-2, 0, 3.02), new THREE.MeshBasicMaterial({ color: '#ffc56a' }), homes);
    scatter(g, box(1, 1.3, .2, 2.6).translate(2, 0, 3.02), new THREE.MeshBasicMaterial({ color: '#ffc56a' }), homes);
    const posts = Array.from({ length: 42 }, (_, i) => ({ x: (i - 20.5) * 2.4, z: -72, w: 1, h: between(.9, 1.1) }));
    scatter(g, box(.3, 2.2, .3), lit('#6b4c33'), posts);
    scatter(g, box(2.4, .22, .16, 1.6), lit('#7a583b'), posts);
    scatter(g, box(2.4, .22, .16, .8), lit('#7a583b'), posts);
    scatter(g, new THREE.CylinderGeometry(.8, .8, 1.7, 10).translate(0, .85, 0), lit('#8a6240'), [[-27, -55], [-28.8, -56], [28, -56], [30, -58], [26.4, -58]].map(([x, z]) => ({ x, z, w: 1.1, h: 1.1 })));
    scatter(g, new THREE.DodecahedronGeometry(1), lit('#8b8478'), back(24, 24, 72, () => ({ y: .02, w: between(.3, .8), h: between(.12, .3) })));
  },
  ruins(g) {
    const cols = Array.from({ length: 15 }, (_, i) => ({ x: (i - 7) * 7.6 + between(-1, 1), z: -between(74, 90), w: between(1, 1.3), h: i % 3 ? between(.35, .8) : between(1.1, 1.5) }));
    scatter(g, new THREE.CylinderGeometry(1, 1.15, 9, 9).translate(0, 4.5, 0), lit('#fff'), cols, ['#8d9096', '#7b7f87', '#9a9b98']);
    scatter(g, box(3.2, 1, 3.2), lit('#74777e'), cols.map((c) => ({ ...c, h: 1 })));
    const graves = back(26, 58, 84, () => ({ w: between(.8, 1.3), h: between(.8, 1.4), turn: between(-.4, .4) }));
    scatter(g, box(1.3, 2, .4), lit('#6e727a'), graves);
    scatter(g, new THREE.DodecahedronGeometry(1), lit('#7e8187'), back(46, 24, 80, () => ({ w: between(.3, 1.3), h: between(.2, .8) })));
    const bare = back(16, 88, 120, () => ({ w: between(1, 1.8), h: between(1, 1.7) }));
    scatter(g, new THREE.ConeGeometry(.6, 11, 5).translate(0, 5.5, 0), lit('#3c3a40'), bare);
    scatter(g, new THREE.ConeGeometry(.25, 5, 4).rotateZ(-.9).translate(2, 6, 0), lit('#3c3a40'), bare);
  },
  cave(g) {
    const wall = Array.from({ length: 34 }, (_, i) => ({ x: (i - 16.5) * 4.6, z: -between(82, 94), w: between(4, 6), h: between(9, 17), y: 2, turn: rnd() * 6 }));
    scatter(g, new THREE.DodecahedronGeometry(1), lit('#fff'), wall, ['#6a5f58', '#5c524c', '#776a60']);
    scatter(g, new THREE.ConeGeometry(1, 4, 6).translate(0, 2, 0), lit('#74685e'), back(34, 60, 82, () => ({ w: between(.5, 1.5), h: between(.5, 1.7) })));
    scatter(g, new THREE.DodecahedronGeometry(1), lit('#6d625a'), back(34, 24, 78, () => ({ w: between(.3, 1.1), h: between(.2, .7) })));
    scatter(g, new THREE.OctahedronGeometry(1).translate(0, .8, 0), new THREE.MeshBasicMaterial({ color: '#fff' }), back(12, 64, 80, () => ({ w: between(.3, .6), h: between(.9, 2) })), ['#8fe0c8', '#ffc27a', '#a8b8ff']);
  },
  // The frozen half of Direhold: a pillared hall with tall blue windows, banners, candles and ice coming down from the roof.
  castle(g) {
    const stone = lit('#fff'), greys = ['#66758a', '#5b697d', '#708096'], glow = (c) => new THREE.MeshBasicMaterial({ color: c });
    scatter(g, box(150, 46, 3), stone, [{ x: 0, z: -96, w: 1, h: 1 }], ['#4a5769']);
    const bays = Array.from({ length: 9 }, (_, i) => (i - 4) * 15);
    scatter(g, box(5, 12, .5, 7), stone, bays.map((x) => ({ x, z: -94.2, w: 1.1, h: 1 })), ['#364254']);
    scatter(g, new THREE.CylinderGeometry(2.75, 2.75, .5, 18, 1, false, 0, Math.PI * 2).rotateX(Math.PI / 2).translate(0, 19, 0), stone, bays.map((x) => ({ x, z: -94.2, w: 1, h: 1 })), ['#364254']);
    scatter(g, box(3.9, 11.2, .5, 7.3), glow('#fff'), bays.map((x) => ({ x, z: -93.9, w: 1, h: 1 })), ['#8fc4e6', '#a9d6f0', '#7fb6dc']);
    scatter(g, new THREE.CylinderGeometry(1.95, 1.95, .5, 18).rotateX(Math.PI / 2).translate(0, 18.5, 0), glow('#fff'), bays.map((x) => ({ x, z: -93.9, w: 1, h: 1 })), ['#a9d6f0', '#8fc4e6']);
    scatter(g, box(.35, 13.4, .7, 7.2), stone, bays.map((x) => ({ x, z: -93.7, w: 1, h: 1 })), ['#364254']);
    for (const y of [10, 13.4, 16.8]) scatter(g, box(3.9, .3, .7, y), stone, bays.map((x) => ({ x, z: -93.7, w: 1, h: 1 })), ['#364254']);
    const cols = Array.from({ length: 10 }, (_, i) => ({ x: (i - 4.5) * 15, z: -84, w: 1, h: 1 }));
    scatter(g, new THREE.CylinderGeometry(1.35, 1.5, 30, 12).translate(0, 15, 0), stone, cols, greys);
    scatter(g, box(4.2, 1.5, 4.2), stone, cols, ['#57657a']);
    scatter(g, box(3.6, 1, 3.6, 1.5), stone, cols, ['#6a7a90']);
    const cloth = lit('#fff'); cloth.side = THREE.DoubleSide;
    const flag = new THREE.Shape([[-1.5, 0], [1.5, 0], [1.5, -8], [0, -9.6], [-1.5, -8]].map(([x, y]) => new THREE.Vector2(x, y)));
    scatter(g, new THREE.ShapeGeometry(flag).translate(0, 17, 1.75), cloth, cols.map((c) => ({ ...c })), ['#3b6d99', '#2f5a82']);
    scatter(g, new THREE.OctahedronGeometry(.8).translate(0, 12.8, 1.95), glow('#d6f1ff'), cols.map((c) => ({ ...c, w: .9 })));
    scatter(g, new THREE.ConeGeometry(.42, 5, 6).rotateX(Math.PI).translate(0, -2.5, 0), glow('#fff'), Array.from({ length: 46 }, () => ({ x: between(-70, 70), y: between(19, 25), z: -between(83, 91), w: between(.6, 1.7), h: between(.5, 1.7) })), ['#9fd0ea', '#bfe4f6', '#86bcdc']);
    const shards = back(26, 62, 82, () => ({ w: between(.5, 1.4), h: between(.5, 1.8), turn: between(-.3, .3) }));
    scatter(g, new THREE.ConeGeometry(.8, 3.6, 5).translate(0, 1.6, 0), lit('#fff'), shards, ['#a6d8f0', '#c6e8f8', '#8cc4e2']);
    const stands = [-34, -22, 22, 34, -46, 46].map((x, i) => ({ x, z: i > 3 ? -58 : -72, w: 1, h: 1 }));
    scatter(g, new THREE.CylinderGeometry(.12, .5, 5, 7).translate(0, 2.5, 0), lit('#38424f'), stands);
    scatter(g, box(2.6, .2, .3, 4.9), lit('#38424f'), stands);
    for (const dx of [-1.15, 0, 1.15]) {
      scatter(g, new THREE.CylinderGeometry(.16, .16, .9, 7).translate(dx, 5.5, 0), lit('#e8eef4'), stands);
      scatter(g, new THREE.ConeGeometry(.17, .7, 6).translate(dx, 6.3, 0), glow('#8fdcff'), stands);
    }
    scatter(g, new THREE.DodecahedronGeometry(1), stone, back(30, 24, 78, () => ({ w: between(.2, .8), h: between(.12, .4) })), ['#7b8a9c', '#b9d6e6', '#66758a']);
  },
};
const grounds = {};
const tint = new THREE.Color(), white = new THREE.Color('#fff');
let fieldName = '', skyText = '';
function syncField() {
  const name = arena.dataset.wx === 'cave' ? (arena.dataset.dg === 'castle' ? 'castle' : 'cave') : FIELDS[arena.dataset.field] ? arena.dataset.field : 'forest';
  if (name !== fieldName) {
    fieldName = name;
    if (!grounds[name]) { seed = 7; grounds[name] = new THREE.Group(); FIELDS[name](grounds[name]); scene.add(grounds[name]); }
    for (const k in grounds) grounds[k].visible = k === name;
    ground.material.map = soils[name];
    ground.material.needsUpdate = true;
  }
  // The sky, the weather and the dungeon's own colours all come from the game's style sheet.
  const css = getComputedStyle(arena), sky = css.getPropertyValue('--sky-now').trim(), text = `${name}|${sky}|${arena.dataset.wx}`;
  if (text === skyText) return;
  skyText = text;
  try { tint.set(sky); } catch { tint.set('#2a2943'); }
  const hue = tint.clone(), top = Math.max(hue.r, hue.g, hue.b, .01);
  hue.multiplyScalar(1 / top);
  hemi.color.copy(white).lerp(hue, .3);
  rim.color.set('#ff9a3c').lerp(hue, arena.dataset.wx === 'cave' ? .9 : .45);
  const wx = arena.dataset.wx;
  // An evening sky: the game's own colour above, warming (or not, in bad weather) down to the skyline.
  const warm = { cave: 0, storm: .08, rain: .15, mist: .2, pall: .15, dusk: .2, starfall: .15, moon: .35, sun: .85 }[wx] ?? .6;
  const high = tint.clone().multiplyScalar(arena.dataset.wx === 'cave' ? 1 : 2.2), low = high.clone().lerp(white, .12).lerp(new THREE.Color('#f0a45c'), warm);
  const g = skyArt.getContext('2d'), s = g.createLinearGradient(0, 0, 0, 30);
  s.addColorStop(0, `#${high.getHexString()}`); s.addColorStop(1, `#${low.getHexString()}`);
  g.fillStyle = s; g.fillRect(0, 0, 4, 128);
  scene.background.needsUpdate = true;
  scene.fog.color.copy(low).lerp(high, .35);
  key.intensity = { cave: 2.7, storm: 2.3, moon: 2.5, dusk: 2.3, starfall: 2.4, rain: 2.6, mist: 2.6, sun: 4.2 }[wx] ?? 3.6;
  water.material.opacity = { storm: .5, rain: .26 }[wx] || 0;
  water.visible = water.material.opacity > 0;
}

/* ---------- from the game's flat field to the 3D ground ---------- */
let W = 1, H = 1;
const ray = new THREE.Vector3();
function groundAt(px, py, out) {                       // the spot on the ground seen at this point of the field
  ray.set(px / W * 2 - 1, 1 - Math.max(py / H, HORIZON + .1) * 2, .5).unproject(camera).sub(camera.position);
  return out.copy(camera.position).addScaledVector(ray, -EYE / ray.y);
}
const look = new THREE.Vector3();
const pxPerUnit = (p) => H / (2 * TAN * Math.max(1, look.subVectors(p, camera.position).dot(camera.getWorldDirection(P))));

/* ---------- a champion ---------- */
const loader = new GLTFLoader(), files = new Map();
const fileFor = (id) => { if (!files.has(id)) files.set(id, loader.loadAsync(`${HERE}models/${id}.glb`)); return files.get(id); };
const discGeo = new THREE.RingGeometry(.78, 1, 40).rotateX(-Math.PI / 2);
const now = () => performance.now() / 1000, dark = new THREE.Color(0);
const tumble = new THREE.Quaternion(), sideways = new THREE.Vector3(1, 0, 0);
const pace = () => speedNow();
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3();

class Hero {
  constructor(u, info, gltf) {
    Object.assign(this, { u, info, yaw: 0, act: null, move: null, step: 0, until: 0, lift: 0, size: 1, flash: 0, fallen: false, px: null, runT: 0 });
    this.root = new THREE.Group();
    this.model = cloneRig(gltf.scene);
    this.root.add(this.model);
    this.mats = [];
    const own = new Map(), at = new THREE.Vector3();
    const ys = [];
    this.model.updateMatrixWorld(true);
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      const swap = (m) => { if (!own.has(m)) { const c = dress(m.clone()); own.set(m, c); this.mats.push({ m: c, glow: c.emissive?.clone(), power: c.emissiveIntensity }); } return own.get(m); };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
      if (info.stands || !o.isSkinnedMesh) return;
      const g = o.geometry.attributes, bones = o.skeleton.bones.map((b) => b.name);
      for (let i = 0; i < g.position.count; i += 3) if (/^(head|chest|neck|hips|spine)/.test(bones[g.skinIndex.getX(i)])) ys.push(at.fromBufferAttribute(g.position, i).y);
    });
    const top = info.stands || ys.sort((a, b) => a - b)[Math.floor(ys.length * .96)] || 4;     // the tip of a plume or a horn doesn't count
    this.height = top;
    this.build = info.tall || clamp(top / 4.9, .92, 1.14);          // big champions stay bigger, within reason
    this.mixer = new THREE.AnimationMixer(this.model);
    this.acts = Object.fromEntries(gltf.animations.map((c) => [c.name, this.mixer.clipAction(c)]));
    // Loose pieces some animations throw (an arrow, a bomb). The game draws its own shot flying to the real target, so
    // a thrown piece disappears once it has left the hand.
    this.loose = [];
    this.model.traverse((o) => {
      if (!o.isBone || /^(root|hips|spine|chest|neck|head|hand|forearm|upper|shoulder|foot|shin|thigh|wing|jaw|tail|cape|shield|string|limb|bow)/i.test(o.name)) return;
      if (o.children.some((c) => c.isBone)) return;
      this.loose.push({ bone: o, home: o.position.clone(), scale: o.scale.clone() });
    });
    this.saw = this.acts.ripsaw && this.model.getObjectByName('weapon');
    this.sawSize = 1;
    this.disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    this.disc.position.y = .08;
    this.root.add(this.disc);
    scene.add(this.root);
    this.play('idle', { loop: true, fade: 0 });
    this.mixer.update(Math.random() * 2);
  }
  play(name, { loop = false, fade = .12, speed = 1, from = 0 } = {}) {
    const a = this.acts[name];
    if (!a) return 0;
    a.reset().setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    a.clampWhenFinished = true;
    a.timeScale = speed;
    a.time = from;
    if (this.act && this.act !== a) { this.act.fadeOut(fade); a.fadeIn(fade); }
    a.play();
    this.act = a;
    this.until = loop ? 0 : now() + (a.getClip().duration - from) / speed;
    return a.getClip().duration / speed;
  }
  ownMove(sk) { return sk ? Object.values(this.info.moves).find((x) => x.name === sk.name) || this.info.moves[sk.id] : null; }
  moveFor(sk) { return this.ownMove(sk) || this.info.moves.attack; }
  /* Swing, shoot or cast. Answers with the seconds until the blow lands. A skill that hits several times asks again
     for each hit: while its animation still has hits to come, the answer is the wait until the next one. */
  perform(sk, { fresh = false, quick = 1, at = null } = {}) {
    if (this.fallen) return 0;
    const move = this.moveFor(sk), clip = this.acts[move.anim];
    if (!clip) return 0;
    const hits = move.at.map((f) => f / 24), t = now();
    if (at) this.faceTo(at);
    if (this.move === move && this.act === clip && t < this.until && this.step < hits.length) {
      const due = this.began + hits[this.step] / this.speed - t;
      if (due > -.25) { this.step++; return Math.max(.02, due); }
    }
    // Long wind-ups are hurried along so a battle keeps its rhythm; short ones keep their own time.
    const again = this.move === move && t - this.began < 4 && fresh;     // a flurry: skip most of the wind-up
    const from = again ? Math.max(0, hits[0] - .34) : 0;
    const windup = clamp(hits[0] - from, .12, again ? .34 : .85) * quick / pace();
    this.speed = Math.max(.6, (hits[0] - from) / windup);
    this.play(move.anim, { fade: again ? .05 : .1, speed: this.speed, from });
    this.move = move;
    this.began = t - from / this.speed;
    this.step = 1;
    this.lastHit = this.began + hits.at(-1) / this.speed;
    return windup;
  }
  // Where a shot leaves them: the piece this move throws (an arrow, a pot), a singer's mouth, Orin's eyes, or the business end of the
  // weapon - of all its points, the one furthest forward and up.
  muzzle(kind, toward) {
    this.root.updateWorldMatrix(true, true);
    const bone = (re) => { let b = null; this.model.traverse((o) => { if (!b && o.isBone && re.test(o.name)) b = o; }); return b; };
    const own = this.thrownPiece();
    if (own) return (own.bone.position.distanceTo(own.home) > 1.6 ? own.bone.parent : own.bone).getWorldPosition(new THREE.Vector3());
    if (/note|dirge|redbeam/.test(kind)) return bone(/^head/)?.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, this.root.scale.y * .5, 0));
    const w = (this.info.from && bone(new RegExp(`^${this.info.from}$`))) || bone(/^weapon$/) || bone(/^hand_?R/i);
    if (!w) return null;
    const ahead = toward.clone().sub(this.root.position).setY(0).normalize(), at = new THREE.Vector3();
    let best = null, top = -Infinity;
    for (const p of this.pointsOn(w)) {
      at.copy(p).applyMatrix4(w.matrixWorld);
      const score = at.dot(ahead) + at.y * (this.info.from ? 0 : .6);
      if (score > top) { top = score; best = at.clone(); }
    }
    return best || w.getWorldPosition(new THREE.Vector3());
  }
  pointsOn(bone) {                                      // some of the model's points on this bone, in the bone's own space
    this.points ||= new Map();
    if (this.points.has(bone)) return this.points.get(bone);
    const out = [];
    this.model.traverse((o) => {
      const i = o.isSkinnedMesh ? o.skeleton.bones.indexOf(bone) : -1;
      if (i < 0) return;
      const g = o.geometry.attributes;
      for (let v = 0; v < g.position.count; v += 2) if (g.skinIndex.getX(v) === i) out.push(new THREE.Vector3().fromBufferAttribute(g.position, v).applyMatrix4(o.bindMatrix).applyMatrix4(o.skeleton.boneInverses[i]));
    });
    this.points.set(bone, out);
    return out;
  }
  thrownPiece() {                                       // the loose piece that leaves the body first in this move, if any does
    const clip = this.act?.getClip();
    if (!clip) return null;
    this.throws ||= new Map();
    if (!this.throws.has(clip)) {
      let found = null, first = Infinity;
      for (const l of this.loose) {
        if (/^(spark|steam)/.test(l.bone.name)) continue;      // Orin's sparks are not what he shoots
        const tr = clip.tracks.find((k) => k.name === `${l.bone.name}.position`);
        if (!tr) continue;
        for (let i = 0; i < tr.times.length && tr.times[i] < first; i++) {
          if (Math.hypot(tr.values[i * 3] - l.home.x, tr.values[i * 3 + 1] - l.home.y, tr.values[i * 3 + 2] - l.home.z) > 1.6) { found = l; first = tr.times[i]; }
        }
      }
      this.throws.set(clip, found);
    }
    return this.throws.get(clip);
  }
  // Patchwork's wrench: the game has no shot of its own for it, so the one in his hand crosses the field, end over end.
  throwAt(target, sec) {
    const piece = this.loose.find((l) => l.bone.name === 'wrench');
    if (!piece || !target) return 0;
    this.model.updateWorldMatrix(true, true);
    this.flight = { ...piece, target, sec, began: now(), from: piece.bone.getWorldPosition(new THREE.Vector3()), turn: piece.bone.quaternion.clone() };
    return sec;
  }
  carry(t) {
    const { bone, scale, target, sec, began, from, turn } = this.flight, k = (t - began) / sec;
    if (k >= 1) { bone.quaternion.copy(turn); bone.scale.setScalar(.0001); this.flight = null; return; }
    const to = target.root.position.clone();
    to.y += target.height * .6 * target.root.scale.y;
    const at = from.clone().lerp(to, k);
    at.y += Math.sin(k * Math.PI) * this.height * .12 * this.root.scale.y;
    this.root.updateWorldMatrix(true, true);
    bone.position.copy(bone.parent.worldToLocal(at));
    bone.quaternion.copy(turn).multiply(tumble.setFromAxisAngle(sideways, k * Math.PI * 5));
    bone.scale.copy(scale);
  }
  hurt(hard) {
    this.flash = hard ? .75 : .45;
    if (this.fallen || (this.move && now() < this.until)) return;        // never cut its own swing short
    this.play('hit', { fade: .05, speed: pace() });
  }
  faceTo(t) { if (t && t !== this.u) { if (this.aim !== t) this.aimAt = null; this.aim = t; this.aimT = now() + 1.2; } }
  // Which way the head looks through a clip, frame by frame, measured from straight ahead. Some stand or swing twisted
  // (Tharos, Vesper), and the model has to be turned by that much for them to look at their target.
  look(act) {
    this.looks ||= new Map();
    const clip = act?.getClip();
    if (!clip) return { all: [0], mid: 0, spins: false };
    if (this.looks.has(clip)) return this.looks.get(clip);
    let mesh = null, head = null;
    this.model.traverse((o) => { if (o.isSkinnedMesh && !head) { head = o.skeleton.bones.find((b) => /^head$/i.test(b.name)); if (head) mesh = o; } });
    const all = [];
    if (head) {
      const chain = [], rest = new THREE.Quaternion().setFromRotationMatrix(mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(head)]), q = new THREE.Quaternion(), one = new THREE.Quaternion(), way = new THREE.Vector3();
      for (let b = head; b && b !== this.model; b = b.parent) { const track = clip.tracks.find((k) => k.name === `${b.name}.quaternion`); chain.unshift(track ? track.createInterpolant() : b.quaternion.clone()); }
      for (let f = 0, last = 0; f <= clip.duration * 24; f++) {
        q.identity();
        for (const c of chain) q.multiply(c.evaluate ? one.fromArray(c.evaluate(f / 24)) : c);
        way.set(0, 0, 1).applyQuaternion(q.multiply(rest));
        if (Math.hypot(way.x, way.z) > .35) last = Math.atan2(way.x, way.z);      // looking straight up or down says nothing
        all.push(last);
      }
    }
    if (!all.length) all.push(0);
    const found = { all, mid: [...all].sort((a, b) => a - b)[all.length >> 1], spins: Math.max(...all) - Math.min(...all) > 3.4 };
    this.looks.set(clip, found);
    return found;
  }
  // How far to turn the model back so the face stays on the target. A swing may still carry the head up to 30 degrees
  // off, and a full spin is left alone.
  // Mara's musket lies straight ahead of the model in every one of her moves, though her head and shoulders are turned to sight along it.
  gunner() { return this.acts.powderaim && ![this.acts.idle, this.acts.run, this.acts.hit, this.acts.fall].includes(this.act); }
  darting() { return this.act === this.acts.danceofknives; }     // Seraxa: the game jumps her from one side of the mark to the other, and her animation turns too. Only the mark counts.
  twist() {
    const own = this.look(this.acts.idle).mid;
    if (!this.act || this.act === this.acts.idle || this.act === this.acts.run) return own;
    const { all, spins } = this.look(this.act), here = all[Math.min(all.length - 1, Math.round(this.act.time * 24))];
    if (this.darting()) return here;
    if (spins) return own;
    const off = here - own;
    return own + Math.sign(off) * Math.max(0, Math.abs(off) - .52);
  }
  leave() {
    scene.remove(this.root);
    this.mixer.stopAllAction();
    this.mats.forEach(({ m }) => m.dispose());
    this.disc.material.dispose();
    this.model.traverse((o) => o.skeleton?.dispose());
    actorEl(this.u)?.classList.remove('has3d');
  }
  sync(el, frame, dt) {
    const u = this.u, t = now(), cls = el.classList, body = el.querySelector('.body');
    if (!cls.contains('has3d')) cls.add('has3d');
    const r = el.getBoundingClientRect(), bs = getComputedStyle(body), half = body.offsetWidth;
    let x = r.left + r.width / 2 - frame.left, y = r.bottom - frame.top, up = 0;
    // The game's own hops and knock-backs are written on the body; carry them over (its idle bob is under 3px).
    if (bs.transform !== 'none' && !cls.contains('down')) { const m = bs.transform.match(/-?[\d.e-]+/g).map(Number); if (m.length === 6) { x += m[4]; if (Math.abs(m[5]) > 3) up = -m[5]; } }
    // A run or a leap arcs through the air: keep the feet's shadow on the straight line and lift the body off it.
    const dash = el.getAnimations().find((a) => a.playState === 'running' && !(a instanceof CSSTransition) && !(a instanceof CSSAnimation));
    if (dash) {
      const k = dash.effect.getKeyframes?.() || [], p = dash.effect.getComputedTiming().progress;
      if (k.length > 2 && k[0].translate && p != null) {
        const y0 = parseFloat(k[0].translate.split(' ')[1]) || 0, y1 = parseFloat(k.at(-1).translate.split(' ')[1]) || 0;
        const here = parseFloat(getComputedStyle(el).translate.split(' ')[1]) || 0, line = lerp(y0, y1, p);
        if (here < line) { up += line - here; y += line - here; }
      }
    }
    groundAt(x, y, this.root.position);
    const ppu = pxPerUnit(this.root.position);
    const small = cls.contains('latched') ? .7 : cls.contains('gripping') ? .55 : 1;
    this.size = lerp(this.size, small, Math.min(1, dt * 8));
    const s = half * 1.01 * this.build * this.size / this.height / ppu;
    this.root.scale.setScalar(s);
    const lift = cls.contains('aloft') ? 14 : cls.contains('buried') ? -this.height * 1.15 : 0;
    this.lift = lerp(this.lift, lift, Math.min(1, dt * (lift ? 6 : 9)));
    this.model.position.y = this.lift + up / ppu / s;

    const seen = +bs.opacity * +getComputedStyle(el).opacity;
    this.model.visible = seen > .3 && !/\b(boxed|apart|bunkered|breaking|lee)\b/.test(el.className) && this.lift < 12;

    // running, facing, falling, standing back up
    const vx = this.px == null ? 0 : (x - this.px) / Math.max(dt, .004);
    this.px = x;
    if (Math.abs(vx) > half * 1.1 && !cls.contains('down')) { this.runT = t + .09; this.runDir = Math.sign(vx); }
    const running = t < this.runT, busy = t < this.until;
    const sights = u.aimShot && this.acts.powderaim;                    // Mara, waiting to let Powder Shot off: down on one knee, musket up, until it goes
    const down = cls.contains('down') && u.hp <= 0;
    if (down && !this.fallen) { this.fallen = true; this.move = null; this.play('fall', { fade: .08, speed: Math.min(1.4, pace()) }); }
    else if (!down && this.fallen) { this.fallen = false; this.play('idle', { loop: true, fade: .5 }); }
    if (!this.fallen) {
      const swinging = busy && this.move && t < this.lastHit + .12;
      if (running && !swinging) { if (this.act !== this.acts.run) { this.move = null; this.play('run', { loop: true, speed: 1.25, fade: .08 }); } }
      else if (!busy && sights) { if (this.act !== sights) { this.move = null; this.play('powderaim', { fade: .2, from: .5 }); } }
      else if (!busy && this.act !== this.acts.idle) { this.move = null; this.play('idle', { loop: true, fade: .22 }); }
    }
    if (sights) { const mark = unitBy(u.aimShot.target); if (mark && this.aim !== mark) this.faceTo(mark); }      // whatever else goes on, she keeps it on her mark
    const west = doing.has(u) || busy || t < this.aimT ? cls.contains('lookW') : u.side === 'e';      // the game leaves them turned to whoever they last helped: once it is done, back to the enemy
    let yaw = (west ? -1 : 1) * (this.info.turn ?? 1.2);                    // turned a little toward the player
    const seenFrom = Math.atan2(camera.position.x - this.root.position.x, camera.position.z - this.root.position.z);
    if (this.info.turn == null) yaw += seenFrom;      // the same little for everyone: near the edge of the field the camera sees them from the front
    const darting = this.darting() && busy && this.aim;
    if (running && !darting) yaw = this.runDir * 1.35;
    else if (this.info.turn == null && this.aim && (t < this.aimT || doing.has(u) || sights || (busy && this.move))) {      // for as long as the skill lasts
      const at = heroes.get(this.aim), me = this.root.position, sk = doing.get(u)?.sk;
      const all = (sk?.o?.aoe || sk?.target === 'allEnemies') && this.aim.side !== u.side && !(t < this.pickedT) ? [...heroes].filter(([x, h]) => h && x.side !== u.side && x.hp > 0 && !x.inert) : [];
      if (all.length > 1) { this.aimAt = new THREE.Vector3(); for (const [, h] of all) this.aimAt.addScaledVector(h.root.position, 1 / all.length); }     // a blow at everyone goes at the middle of them
      else if (at) (this.aimAt ||= new THREE.Vector3()).copy(at.root.position);
      if (this.aimAt && Math.hypot(this.aimAt.x - me.x, this.aimAt.z - me.z) > .4) yaw = clamp(Math.atan2(this.aimAt.x - me.x, (this.aimAt.z - me.z) * .6), -2.7, 2.7);
      const across = this.aimAt ? this.aimAt.x - me.x : 0;                // a target across the field, nearer the camera: still seen from the side, not from the front
      if (across > 3) yaw = Math.max(yaw, Math.min(yaw + .3, seenFrom + .8)); else if (across < -3) yaw = Math.min(yaw, Math.max(yaw - .3, seenFrom - .8));
    }
    if (this.aimAt && !running && !this.fallen && this.gunner()) yaw = Math.atan2(this.aimAt.x - this.root.position.x, this.aimAt.z - this.root.position.z);     // it is the musket that points at them
    else if (this.info.turn == null) yaw -= this.fallen ? 0 : this.twist();
    this.yaw += Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) * (darting ? 1 : Math.min(1, dt * 12));
    this.model.rotation.y = this.yaw;

    // glow: a white flash when hit, red as a machine overheats, green while undying, blue when frozen
    const frozen = cls.contains('frozen'), heat = parseFloat(el.style.getPropertyValue('--heat-glow')) || 0;
    this.flash = Math.max(0, this.flash - dt * 3);
    const undying = cls.contains('undying');
    for (const { m, glow, power } of this.mats) {
      if (!glow) continue;
      const f = this.flash;
      const c = this.tint || dark;                           // the light its fire, poison or fury throws on it (effects.js)
      m.emissive.setRGB(glow.r * power + f + heat * .3 + c.r, glow.g * power + f + heat * .06 + (undying ? .22 : 0) + (frozen ? .12 : 0) + c.g, glow.b * power + f + (undying ? .08 : 0) + (frozen ? .3 : 0) + c.b);
      m.emissiveIntensity = 1;
    }
    // the ring underfoot: gold for whoever is acting, red or green for a target you can pick
    const mark = cls.contains('targetable') ? (cls.contains('ally') ? '#6cc28a' : '#ff8a6b') : cls.contains('acting') ? '#e8a548' : null;
    this.disc.material.opacity = mark ? (cls.contains('targetable') ? .65 + Math.sin(t * 6) * .3 : .85) : 0;
    this.disc.visible = !!mark;
    if (mark) this.disc.material.color.set(mark);
    this.disc.scale.setScalar(this.height * .38);

    this.mixer.update(frozen && !this.fallen ? 0 : dt);
    // Rip Saw: the blade swells to nearly twice its size for the two cuts, as it does in the drawn game.
    if (this.saw) {
      const big = this.move?.anim === 'ripsaw' && t < this.lastHit + .15 ? 1.7 : 1;
      this.sawSize = lerp(this.sawSize, big, Math.min(1, dt * 14));
      this.saw.scale.setScalar(this.sawOut ? .0001 : this.sawSize);
    }
    for (const { bone, home, scale } of this.loose) {
      const gone = this.move && bone.position.distanceTo(home) > (t < this.sentT ? .25 : 1.6);     // sentT: the real shot has just taken its place
      if (gone) bone.scale.setScalar(.0001);
      else if (bone.scale.x < .001) bone.scale.copy(scale);
    }
    if (this.flight) this.carry(t);
  }
}

/* ---------- who is on the field ---------- */
const heroes = new Map();       // the game's unit -> its Hero, or null while the model loads
const modelFor = (u) => INFO[artOf(u)];
function muster() {
  const here = on && state.screen === 'battle' ? allUnits() : [], set = new Set(here);
  for (const [u, h] of heroes) if (!set.has(u)) { h?.leave(); heroes.delete(u); }
  for (const u of here) {
    if (heroes.has(u) || !modelFor(u)) continue;
    heroes.set(u, null);
    for (const sk of skillsOf(u) || []) if (INFO[sk.summon]) fileFor(sk.summon).catch(() => {});     // whoever they may call up is ready to appear at once
    fileFor(artOf(u)).then((g) => { if (heroes.has(u) && !heroes.get(u)) heroes.set(u, new Hero(u, modelFor(u), g)); })
      .catch((e) => { console.warn(`3D model for ${u.name} did not load, keeping the drawing`, e); failed.add(artOf(u)); drawInstead(); });
  }
}

/* ---------- the game's own drawing calls, answered in 3D ----------
   These are plain global functions in game.js, so putting a new one in their place reaches every caller. Each new one
   still resolves at the moment the blow lands, which is all the rules wait for. */
const game = window, doing = new WeakMap();            // doing: the skill (and target) each unit is in the middle of
const heroOf = (u) => (on && !document.hidden ? heroes.get(u) : null);
const pause = (sec) => new Promise((r) => setTimeout(r, sec * 1000));
const wrap = (name, make) => { const old = game[name]; if (typeof old !== 'function') { console.warn(`game.js has no ${name} any more`); return; } game[name] = make(old); };
const current = (u, sk) => sk || doing.get(u)?.sk;
const markOf = (u, tg) => tg || doing.get(u)?.t || null;

// The words and numbers over a fighter's head. battle3d.css makes them big; here the ones that call out a double attack, a counter or a
// miss are marked so they can stand out, several at once are spaced for the bigger letters, and none runs off the side of the field.
const CALLS = { 'Double Attack!': 'twice', 'Counter!': 'back', 'Riposte!': 'back', Miss: 'gone' };
wrap('float', (old) => function (u, text, kind) {
  old(u, text, kind);
  if (!on) return;
  const all = document.querySelectorAll(`#u-${u.uid} .upic > .float`), el = all[all.length - 1];
  if (!el || el.textContent !== String(text)) return;
  if (CALLS[text]) el.classList.add('call', CALLS[text]);
  if (all.length > 1) el.style.marginTop = `${(all.length - 1) * (arena.clientWidth < 700 ? 20 : 30)}px`;
  const a = arena.getBoundingClientRect(), b = el.getBoundingClientRect(), k = b.width / (el.offsetWidth || 1) || 1;
  const off = b.left < a.left + 4 ? a.left + 4 - b.left : b.right > a.right - 4 ? a.right - 4 - b.right : 0;
  if (off) el.style.marginLeft = `${parseFloat(el.style.marginLeft || 0) + off / k}px`;
  const low = a.top + (innerHeight < 541 ? 62 : 34) - b.top;                // clear of the weather pill and the buttons along the top
  if (low > 0) el.style.marginTop = `${parseFloat(el.style.marginTop || 0) + low / k}px`;
});

// The Salvage Bot shoots from where it stands, with the Scrapbot's beam, instead of walking up to its target. Changed here, for the 3D game only.
SUMMONS.deathbot.role = 'ranged';
PROJ_ATTACK.deathbot = PROJ_SKILL['Overload Burst'] = PROJ_ATTACK.scrapbot;

// The drawn champions' animation clips are hidden in 3D, so don't download and decode them. The game copes without a clip
// already. They are fetched after all if a model fails to load or the player switches back to the drawn field.
const failed = new Set(), in3d = (u) => on && !!modelFor(u) && !failed.has(artOf(u));
wrap('animImgHTML', (old) => (u) => (in3d(u) ? '' : old(u)));
wrap('prefetchClips', (old) => function () { if (!allUnits().some((u) => in3d(u))) return old(); });
const drawInstead = () => { if (state.screen === 'battle') attachClips(); };
// The game turns everyone toward what they are about to act on, the nearest foe for an area skill. The model turns with them.
wrap('faceTarget', (old) => function (u, t) { heroOf(u)?.faceTo(t); return old(u, t); });
wrap('doAction', (old) => async function (u, sk, t) {
  doing.set(u, { sk, t });
  try { return await old(u, sk, t); } finally { doing.delete(u); }
});
// Some blows land outside anyone's turn (Riven's blades, a lit bottle): remember what is being thrown there too.
wrap('damageSkill', (old) => async function (u, t, sk) {
  const mine = !doing.has(u);
  if (mine) doing.set(u, { sk, t });
  try { return await old(u, t, sk); } finally { if (mine) doing.delete(u); }
});
// Powder Shot goes off on someone else's turn: say what is being fired, and at whom.
wrap('fireAim', (old) => async function (u) {
  const { sk, target } = u.aimShot, t = unitBy(target);
  doing.set(u, { sk, t: t?.hp > 0 ? t : null });
  try { return await old(u); } finally { doing.delete(u); }
});
wrap('strikePose', (old) => async function (u, fresh = false, sk = null, quick = 1, tg = null) {
  const h = heroOf(u);
  if (!h) return old(u, fresh, sk, quick, tg);
  if (tg) h.pickedT = now() + 1;                        // one of several, struck in turn: look at that one
  const sec = h.perform(current(u, sk), { fresh, quick, at: markOf(u, tg) });
  const art = sk && (WEAPON_STRIKES[`${u.id}:${sk.name}`] || (sk.id === 'attack' && WEAPON_STRIKES[u.id]));
  if (art?.shine && tg) graveShine(u, tg, sec * 1000 / art.hit, art.hit);
  if (art?.laser && tg) headLaser(u, tg, sec * 1000 / art.hit, art.hit);
  await pause(sec);
});
wrap('aimPose', (old) => async function (u, sk = null) {
  const h = heroOf(u);
  if (!h) return old(u, sk);
  await pause(h.perform(current(u, sk), { fresh: true, at: markOf(u) }));
});
wrap('castPose', (old) => async function (u, clip = false, sk = null) {
  const h = heroOf(u), s = current(u, sk);
  if (h && s?.o?.aim && h.acts.powderaim) { h.faceTo(markOf(u)); h.play('powderaim'); return pause(.55 / pace()); }      // Powder Shot is only aimed now; it is fired turns later
  if (!h || !(clip || h.ownMove(s))) return old(u, clip, sk);     // a guard or a potion: the game's small hop
  await pause(h.perform(s, { at: markOf(u) }));
  if (h.move?.anim === 'throwawrench') await pause(h.throwAt(heroOf(markOf(u)), .3 / pace()));
});
// Tharos's lunge has its leap in the animation, so the game's own hop would lift him twice.
wrap('leapPose', (old) => async function (u) { if (heroOf(u)?.moveFor(current(u)).anim !== 'tridentlunge') return old(u); });
wrap('ripSawSwing', (old) => async function (u, i, sk, tg) {
  if (!heroOf(u)) return old(u, i, sk, tg);
  await strikePose(u, false, sk, 1, tg);
  return true;
});
wrap('knock', (old) => function (t, crit) { heroOf(t)?.hurt(crit); return old(t, crit); });
// Skills with a show of their own: the champion performs alongside it.
for (const name of ['revUpFx', 'undercutStoop', 'discSawThrow', 'drillStab', 'doubleSlam', 'groundSlam', 'tridentRaise', 'tridentSlam', 'stoopDive',
  'kissHeart', 'deadfallLift', 'twinSlashSkill', 'bloodPillar', 'wingStrike', 'danceEnd', 'beginShadowMatrix', 'raiseRitual', 'playClip',
  'bunkerSkill', 'burrowSkill', 'limbShearGrind', 'aimVolley'])
  wrap(name, (old) => function (u, ...rest) {
    const h = heroOf(u);
    if (h && !(name === 'playClip' && rest[0] === 'load') && !(h.move === h.moveFor(current(u)) && now() < h.until)) h.perform(current(u), { at: markOf(u) });
    return old(u, ...rest);
  });

/* ---------- what flies ----------
   The game still launches every shot, times it and decides its path: lobbed on an arc ('arc'), or straight at them. Here
   the page element it moves is hidden, and a 3D object (shots.js) follows the same path at the right depth, from the
   shooter's own weapon to the body it is meant for. */
const flying = [], puffs = [], forward = new THREE.Vector3(), aimed = new THREE.Vector3(), eyeUp = new THREE.Vector3(0, 1, 0);
const STRAIGHT = 1.6;                                  // straight shots cross in under a fifth of a second in the drawn game: too quick to see a solid thing go by
const depthOf = (p) => aimed.subVectors(p, camera.position).dot(camera.getWorldDirection(forward));
function seenAt(px, py, depth, out = new THREE.Vector3()) {      // the point this deep into the scene, behind this spot on the field
  out.set(px / W * 2 - 1, 1 - py / H * 2, .5).unproject(camera).sub(camera.position);
  return out.multiplyScalar(depth / out.dot(camera.getWorldDirection(forward))).add(camera.position);
}
const onField = (p) => { const v = p.clone().project(camera); return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H }; };
const footing = new THREE.Vector3();
function unitDepth(u) {
  const h = heroes.get(u);
  if (h) return depthOf(h.root.position);
  const b = stageBox(u);
  return b && b.w ? depthOf(groundAt(b.x, b.feet, footing)) : null;
}
const unitScale = (u) => { const h = heroes.get(u); if (h) return h.root.scale.y * h.height / 5; const b = stageBox(u), d = unitDepth(u); return b && d ? b.h * 2 * TAN * d / H / 5 : 1; };
function nearest(x, y) {
  let best = null, far = Infinity;
  for (const u of allUnits()) { const b = stageBox(u), d = b && b.w ? Math.hypot(b.x - x, b.top + b.h / 2 - y) : Infinity; if (d < far) { far = d; best = u; } }
  return best;
}
// The game's own keyframes for this element, as points across the field.
function pathOf(el) {
  const anim = el.getAnimations().find((a) => !(a instanceof CSSAnimation) && a.effect?.getKeyframes().length > 1);     // not the style sheet's pulse
  if (!anim) return null;
  const pts = anim.effect.getKeyframes().map((k) => {
    const [x, y] = ((k.translate && k.translate !== 'none' ? k.translate : k.transform) || '').match(/-?[\d.]+(?=px)/g)?.map(Number) || [0, 0];
    return { x, y: y || 0, k: k.computedOffset };
  });
  return { anim, pts };
}
function along(pts, k, out) {
  let i = 1;
  while (i < pts.length - 1 && pts[i].k < k) i++;
  const a = pts[i - 1], b = pts[i], f = (k - a.k) / ((b.k - a.k) || 1);
  return seenAt(lerp(a.x, b.x, f), lerp(a.y, b.y, f), lerp(a.d, b.d, f), out);
}
function launch(el, { kind, color, by, from, to, tumble, upright, flat }) {
  const path = pathOf(el);
  if (!path) return;
  el.flies = true;
  const { pts } = path, a = pts[0], b = pts.at(-1), near = by || nearest(b.x, b.y);
  const falls = !by && !flat && kind !== 'heart';                  // shrapnel and meteors come down on the ground
  for (const p of pts) p.d = null;
  if (falls) a.d = b.d = depthOf(groundAt(b.x, b.y, footing));
  else if (flat) for (const p of pts) p.d = unitDepth(nearest(p.x, p.y)) ?? 36;
  else { a.d = from ?? unitDepth(nearest(a.x, a.y)) ?? 36; b.d = (to && unitDepth(to)) ?? unitDepth(nearest(b.x, b.y)) ?? a.d; }
  for (const p of pts) p.d ??= lerp(a.d, b.d, p.k);
  const shot = makeShot(kind, color);
  shot.root.scale.setScalar((near ? unitScale(near) : 1) * 1.15);
  shot.root.visible = false;
  scene.add(shot.root);
  flying.push({ ...shot, kind, el, ...path, tumble, upright, flat, sized: kind === 'heart', born: now(), last: null, owed: 0 });
}
const lamp = new THREE.PointLight('#fff', 0, 26, 1.4);
scene.add(lamp);

/* trails and landings: soft dots, reused */
function puff(at, color, size, glowing, { life = .45, drift = 0, rise = 0, scale = 1 } = {}) {
  let p = puffs.find((q) => q.end < 0);
  if (!p) {
    if (puffs.length >= 260) return;
    p = { s: new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot, transparent: true, depthWrite: false, fog: false })), v: new THREE.Vector3() };
    puffs.push(p);
    scene.add(p.s);
  }
  p.s.position.copy(at);
  p.s.material.color.set(color);
  p.s.material.blending = glowing ? THREE.AdditiveBlending : THREE.NormalBlending;
  p.s.visible = true;
  p.v.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(drift * 2 * scale);
  p.v.y += rise * scale;
  Object.assign(p, { size: size * scale, glowing, born: now(), end: now() + life });
}
function drop(f) {
  const { root, last, trail, lamp: c } = f, scale = root.scale.x;
  root.removeFromParent();
  if (last) for (let i = 0; i < 9; i++) puff(last, trail?.color || c || '#e6e1d3', .55, trail ? trail.glow : !!c, { life: .4, drift: 5, scale });
}
function clearSky() {
  for (const f of flying.splice(0)) f.root.removeFromParent();
  for (const p of puffs) { p.end = -1; p.s.visible = false; }
  for (const s of swords) s.root.visible = false;
  for (const s of storms.splice(0)) s.mesh.removeFromParent();
  lamp.intensity = 0;
  effects.clear();
}
const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), step = new THREE.Vector3();
function fly(frame, dt) {
  const t = now();
  for (const el of arena.querySelectorAll(':scope > .proj, :scope > .discSaw, :scope > .kissheart')) if (!el.flies) {
    if (el.matches('.discSaw')) launch(el, { kind: 'saw', flat: true });
    else if (el.matches('.kissheart')) launch(el, { kind: 'heart', upright: true });
    else launch(el, { kind: el.matches('.fireball') ? 'fireball' : [...el.classList].find((c) => c.startsWith('proj-'))?.slice(5) || 'orb' });
  }
  let bulb = null;
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i], k = f.anim.effect.getComputedTiming().progress;
    if (!f.el.isConnected) { drop(f); flying.splice(i, 1); continue; }
    if (k == null) { f.root.visible = false; continue; }
    f.root.visible = true;
    along(f.pts, k, f.root.position);
    if (f.flat) f.root.rotation.set(.42, 0, 0);                    // the saw: lying flat, tipped a little toward the player
    else if (f.upright) { f.root.quaternion.copy(camera.quaternion); f.body.rotation.z = Math.sin(t * 9) * .22; f.body.rotation.y = Math.sin(t * 5) * .5; }
    else {
      along(f.pts, Math.max(0, k - .015), p0); along(f.pts, Math.min(1, k + .015), p1);
      f.root.lookAt(step.subVectors(p1, p0).add(f.root.position));
      if (f.tumble) f.body.rotation.x = k * Math.PI * 4;
    }
    animate(f.body, t - f.born);
    if (f.trail) {                                    // puffs by distance flown, so a slow frame leaves no gaps
      const s = f.root.scale.x, from = f.last || f.root.position, run = from.distanceTo(f.root.position), gap = f.trail.gap * s * .6;
      for (f.owed += run; f.owed > gap; f.owed -= gap) puff(p0.lerpVectors(f.root.position, from, Math.min(1, f.owed / (run || 1))), f.trail.color, f.trail.size, f.trail.glow, { drift: .35, rise: f.trail.glow ? .2 : .7, scale: s });
    }
    f.last = (f.last || new THREE.Vector3()).copy(f.root.position);
    if (f.lamp) bulb = f;
  }
  lamp.intensity = bulb ? 60 : Math.max(0, lamp.intensity - dt * 400);
  if (bulb) { lamp.color.set(bulb.lamp); lamp.position.copy(bulb.root.position); }
  for (const h of heroes.values()) if (h?.saw) h.sawOut = flying.some((f) => f.flat);
  for (const p of puffs) {
    if (p.end < 0) continue;
    const k = (t - p.born) / (p.end - p.born);
    if (k >= 1) { p.end = -1; p.s.visible = false; continue; }
    p.s.position.addScaledVector(p.v, dt);
    p.s.scale.setScalar(p.size * (p.glowing ? 1 - k * .7 : .6 + k * .9));
    p.s.material.opacity = (1 - k) * (p.glowing ? .85 : .5);
  }
  crackle(t);
  hangSwords(frame);
}

/* Riven's blades while they are not being thrown: hung over his shoulder, standing as his barrier, stuck in a body, drifting
   home. Each drawn blade is found where it is on the page, and a 3D one laid along it from hilt to point. */
const swords = [], tail = new THREE.Vector3(), tip = new THREE.Vector3();
function hangSwords(frame) {
  let n = 0;
  for (const svg of arena.querySelectorAll('.volley svg, .barrier svg, .strayBlades svg, .lodged-sword svg, .bladeMark svg')) {
    if (svg.closest('.gone')) continue;
    const m = svg.getScreenCTM(), box = svg.viewBox.baseVal;
    if (!m || !box.width) continue;
    const px = (x, y) => [m.a * x + m.c * y + m.e - frame.left, m.b * x + m.d * y + m.f - frame.top];
    const [x0, y0] = px(0, box.height / 2), [x1, y1] = px(box.width, box.height / 2);
    const host = svg.closest('.unit'), owner = host ? allUnits().find((u) => actorEl(u) === host) : allUnits().find((u) => u.maxSwords && u.hp > 0);
    const depth = ((owner && unitDepth(owner)) ?? 36) - .9;
    seenAt(x0, y0, depth, tail); seenAt(x1, y1, depth, tip);
    const s = swords[n] ||= (() => { const o = makeShot('lightsword'); scene.add(o.root); return o; })();
    n++;
    s.root.visible = true;
    s.root.scale.setScalar(tail.distanceTo(tip) / 4);
    s.root.position.lerpVectors(tail, tip, .36);
    s.root.lookAt(step.subVectors(tip, tail).add(s.root.position));
  }
  for (; n < swords.length; n++) swords[n].root.visible = false;
}

/* Lightning: a jagged ribbon that finds a new way across every few hundredths of a second. */
const storms = [];
let span = null;                                       // the two ends of the bolt shoot() is about to ask for
function strikeBolt(a, b, width, until) {
  const mesh = new THREE.Group();
  for (const [c, w, o] of [['#4fb4ff', 1, .55], ['#ffffff', .34, 1]]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 6 * 48), 3).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    m.frustumCulled = false;
    m.userData.w = width * w;
    mesh.add(m);
  }
  scene.add(mesh);
  storms.push({ mesh, a, b, width, until, next: 0 });
}
function jagged(a, b, n, wild) {
  return Array.from({ length: n + 1 }, (_, i) => { const p = new THREE.Vector3().lerpVectors(a, b, i / n); if (i && i < n) p.add(step.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(wild * 2)); return p; });
}
function crackle(t) {
  for (let i = storms.length - 1; i >= 0; i--) {
    const s = storms[i];
    if (t > s.until) { s.mesh.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); s.mesh.removeFromParent(); storms.splice(i, 1); continue; }
    lamp.color.set('#7fc8ff'); lamp.intensity = 90; lamp.position.lerpVectors(s.a, s.b, .6);
    if (t < s.next) continue;
    s.next = t + .05;
    const main = jagged(s.a, s.b, 11, s.width * 2.6), runs = [main];
    for (let j = 0; j < 3; j++) { const from = main[2 + Math.floor(Math.random() * 8)]; runs.push(jagged(from, from.clone().add(new THREE.Vector3(Math.random() - .5, Math.random() - .7, Math.random() - .5).multiplyScalar(s.width * 22)), 4, s.width * 1.6)); }
    for (const m of s.mesh.children) {
      const pos = m.geometry.attributes.position;
      let v = 0;
      for (const [j, run] of runs.entries()) for (let q = 1; q < run.length; q++) {
        const A = run[q - 1], B = run[q], w = m.userData.w * (j ? .45 : 1);
        const side = p1.subVectors(B, A).cross(p0.subVectors(camera.position, A)).normalize().multiplyScalar(w);
        for (const [P0, sg] of [[A, 1], [A, -1], [B, 1], [B, 1], [A, -1], [B, -1]]) pos.setXYZ(v++, P0.x + side.x * sg, P0.y + side.y * sg, P0.z + side.z * sg);
      }
      m.geometry.setDrawRange(0, v);
      pos.needsUpdate = true;
    }
    puff(s.b, '#9fdcff', 1.6, true, { life: .15, scale: s.width * 6 });
  }
}

const wait3d = (sec) => pause(sec / pace());
wrap('shoot', (old) => async function (u, t, p, spread) {
  if (!on || document.hidden || reduced) return old(u, t, p, spread);
  const h = heroes.get(u), sk = current(u), o = sk?.o || {};
  if (h && clubbing(sk)) return;                       // Pistol Whip: the blow itself, not a bullet
  const launched = h && !p.from && !p.bounceFrom;
  // Several shots at one mark (Swift Arrows, Eight Arms): each leaves as its own draw of the animation lets go.
  if (launched && o.hits > 1 && sk.target === 'enemy') {
    if (h.firing === h.began && h.move && h.step < h.move.at.length) {
      const frame = h.move.at[h.step++] / 24, due = h.began + frame / h.speed - now();
      if (due > 0) await pause(Math.min(due, .9));
      else if (due < -.12) {                           // the last shot was still in the air when this one's moment passed: swing again from just before it
        const from = Math.max(0, frame - .1 * h.speed);
        h.play(h.move.anim, { fade: .05, speed: h.speed, from });
        h.began = now() - from / h.speed;
        h.lastHit = h.began + h.move.at.at(-1) / 24 / h.speed;
        await pause(.1);
      }
    }
    h.firing = h.began;
  }
  const flight = send(old, u, t, p, spread, h, sk);
  // Two strikes across the whole line (Mortar Walk, Charnel Volley): the drawn game throws once and hits twice. Here a second round follows the first.
  if (launched && o.hits > 1 && o.aoe) {
    const more = [];
    for (let i = 1; i < o.hits; i++) more.push(wait3d(.2 * i).then(() => { if (on && t.hp > 0) return send(old, u, t, p, spread, h, sk); }));
    await Promise.all(more);
  }
  return flight;
});
function send(old, u, t, p, spread, h, sk) {
  if (LOBS[sk?.name] && !has(t, 'protected') && !has(t, 'barrier')) p = { ...p, ...LOBS[sk.name] };
  const mark = heroes.get(t), shot = { ...p };
  const kind = LOOKS[sk?.name] || p.kind, bare = p.kind === 'bolt';
  let from = null;
  if (h && !p.from && !p.bounceFrom) {
    const at = h.muzzle(kind, mark ? mark.root.position : groundAt(W / 2 + facing(u) * W / 2, H / 2, new THREE.Vector3()));
    if (at) {
      shot.from = onField(at);
      if (p.arc) {                                                     // a raised staff can leave a lob no room to rise: let it go from further down
        const b = stageBox(u), room = Math.min(p.lift || 140, 110) / 2 + ARC_CEILING_MARGIN;
        if (b) shot.from.y = Math.max(shot.from.y, Math.min(room, b.top + b.h * .45));
      }
      from = depthOf(at);
      h.sentT = now() + .5;
      if (MUZZLE[u.id]) muzzleFlash({ ...shot.from }, facing(u));      // the game's own flash, moved to the real barrel
    }
  }
  if (!p.arc && !p.wander) shot.flight = (p.flight || 1) * STRAIGHT;
  from ??= unitDepth(p.bounceFrom || u);
  span = { from, to: unitDepth(t) ?? from, size: unitScale(u) };
  const landing = old(u, t, shot, spread);             // runs as far as its first wait, so its element is on the page now
  span = null;
  const el = arena.lastElementChild;
  if (!bare && el?.classList.contains('proj') && !el.flies) launch(el, { kind, color: p.color, by: u, from, to: t, tumble: p.arc === true, upright: p.upright || FACES_YOU.test(kind) });
  return landing;
}
// Mara's Pistol Whip is a blow with the musket's butt. She is a shooter, so the game has her "fire" it from where she stands;
// here she runs in, clubs them and runs home. Nothing about the hit changes.
const clubbing = (sk) => sk?.name === 'Pistol Whip', outing = new Map();
wrap('aimPose', (old) => async function (u, sk = null) {
  const s = current(u, sk), t = markOf(u);
  if (heroOf(u) && clubbing(s) && t && !reduced && !outing.has(u)) outing.set(u, await dashTo(u, [t]));
  return old(u, sk);
});
wrap('damageSkill', (old) => async function (u, t, sk) {
  try { return await old(u, t, sk); } finally {
    if (outing.has(u)) { const trip = outing.get(u); outing.delete(u); if (trip && u.hp > 0) await dashBack(u, trip); }
  }
});
wrap('zap', (old) => async function (from, to) {
  if (!on || document.hidden || !span) return old(from, to);
  const sec = beat(300) / 1000;
  strikeBolt(seenAt(from.x, from.y, span.from), seenAt(to.x, to.y, span.to), .16 * span.size, now() + sec);
  await pause(sec);
});

/* ---------- fire, auras, beams, waves: see effects.js ---------- */
const effects = makeEffects({ arena, scene, camera, heroes, groundAt, seenAt, pxPerUnit, unitDepth, unitScale, nearest, strikeBolt, cloneRig, field: () => ({ W, H }), isOn: () => on && state.screen === 'battle', thrift: () => given > 0 });
for (const name of ['headLaser', 'weldBeam']) wrap(name, (old) => function (u, t, ...rest) { effects.pairs.beam = { u, t }; return old(u, t, ...rest); });

/* ---------- the loop ---------- */
let on = (() => { try { return localStorage.getItem('burizza3d') !== '0'; } catch { return true; } })();
let last = 0, frames = 0, fps = 0, fpsAt = 0;
/* Keep it smooth: if two seconds go by at under 28 pictures a second, give something up - first the surface grain, then sharpness. */
let turn = false, spent = -2, seen = 0, given = 0;        // the first two seconds are loading, not drawing
function ease(dt) {
  if (given > 2) return;
  spent += dt;
  if (spent < 0) return;
  seen++;
  if (spent < 2) return;
  if (seen < 56) {
    given++;
    if (given === 1) grainOn.value = 0;
    else { renderer.setPixelRatio(Math.min(renderer.getPixelRatio(), given === 2 ? 1 : .8)); W = 0; }
  }
  spent = seen = 0;
}
function tick(ms) {
  requestAnimationFrame(tick);
  const dt = Math.min(.1, (ms - last) / 1000 || 0);
  last = ms;
  try { muster(); } catch (e) { if (!tick.told) { tick.told = true; console.error(e); } return; }
  if (!on || state.screen !== 'battle') return;
  const frame = arena.getBoundingClientRect();
  if (!frame.width) return;
  if (frame.width !== W || frame.height !== H) {
    W = frame.width; H = frame.height;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  syncField();
  for (const h of heroes.values()) { const el = h && actorEl(h.u); if (el) h.sync(el, frame, dt); }
  try { fly(frame, dt); } catch (e) { if (!fly.told) { fly.told = true; console.error(e); } }
  effects.frame(dt);
  try { runes.frame(dt); } catch (e) { if (!runes.told) { runes.told = true; console.error(e); } }
  renderer.shadowMap.needsUpdate = (turn = !turn);       // shadows move at half speed: nobody sees it, and they cost as much as the picture
  renderer.render(scene, camera);
  ease(dt);
  frames++;
  if (ms - fpsAt > 1000) { fps = Math.round(frames * 1000 / (ms - fpsAt)); frames = 0; fpsAt = ms; }
}

const btn = document.createElement('button');
Object.assign(btn, { type: 'button', className: 'speedBtn', id: 'btn3d', textContent: '3D', title: 'Switch between 3D and the drawn battlefield' });
document.querySelector('.fieldCtrls').prepend(btn);
function show(v) {
  on = v;
  arena.classList.toggle('on3d', v);
  btn.setAttribute('aria-pressed', v);
  if (!v) { drawInstead(); clearSky(); }
}
btn.onclick = () => { show(!on); try { localStorage.setItem('burizza3d', on ? '1' : '0'); } catch { /* not saved, still switched */ } };
show(on);
effects.warm(renderer);
const runes = makeRunes({ scene, heroes, seenAt, pxPerUnit, field: () => ({ W, H }), isOn: () => on && state.screen === 'battle' });
requestAnimationFrame(tick);
window.B3D = { effects, runes, heroes, flying, storms, swords, scene, camera, renderer, THREE, INFO, get fps() { return fps; }, get on() { return on; } };   // for testing

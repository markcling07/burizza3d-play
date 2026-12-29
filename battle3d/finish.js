/* What the champions are made of. The models (battle3d/tools/enhance.py) name each surface - metal, cloth, skin, fur... -
   and this file gives each its look: a grain drawn here on small canvases (so there is nothing to download), laid over the
   model from whichever side it faces so it never stretches, plus a sky for metal to mirror and a soft light along the outline.
   A material with any other name (the monsters') is left alone. */
import * as THREE from 'three';

const N = 256;
let seed = 5;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/* Every grain is a height map: mid grey is flat, lighter is raised. Drawn so that it repeats without a seam. */
function grain(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, N, N);
  const wrap = (r, fn) => (x, y, ...a) => { for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) if (x + dx > -r && x + dx < N + r && y + dy > -r && y + dy < N + r) fn(x + dx, y + dy, ...a); };
  draw(g, wrap);
  // keep the slope in red and green and the height in blue, so the light can be bent without comparing neighbouring pixels on screen
  const im = g.getImageData(0, 0, N, N), d = im.data, h = Float32Array.from({ length: N * N }, (_, i) => d[i * 4]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    d[i] = 128 + (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * .8;
    d[i + 1] = 128 - (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * .8;      // the picture's down is the texture's up
    d[i + 2] = h[y * N + x];
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const tone = (v, a) => `rgba(${v},${v},${v},${a})`;
const blobs = (n, r0, r1, a) => (g, wrap) => { const dot = wrap(r1, (x, y, r, v) => { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, tone(v, a)); s.addColorStop(1, tone(v, 0)); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); }); for (let i = 0; i < n; i++) dot(rnd() * N, rnd() * N, r0 + rnd() * (r1 - r0), rnd() < .5 ? 0 : 255); };
const strokes = (n, len, w, a, slope = 0) => (g, wrap) => { const s = wrap(len, (x, y, l, v, k) => { g.strokeStyle = tone(v, a); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + k * 6, y + l / 2, x + slope * l + k * 3, y + l); g.stroke(); }); for (let i = 0; i < n; i++) s(rnd() * N, rnd() * N, len * (.4 + rnd() * .6), rnd() < .5 ? 0 : 255, rnd() - .5); };
const scratch = (n, len, a) => (g, wrap) => { const s = wrap(len, (x, y, l, t, v) => { g.strokeStyle = tone(v, a); g.lineWidth = .9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(t) * l, y + Math.sin(t) * l); g.stroke(); }); for (let i = 0; i < n; i++) s(rnd() * N, rnd() * N, len * (.2 + rnd() * .8), rnd() * 6.3, rnd() < .6 ? 0 : 255); };
const GRAINS = {
  metal: () => grain((g, w) => { blobs(90, 12, 50, .2)(g, w); scratch(22, 34, .28)(g, w); }),
  cloth: () => grain((g, w) => { blobs(50, 24, 80, .2)(g, w); for (let i = 0; i < N; i += 2) { g.fillStyle = tone(i % 4 ? 255 : 0, .07); g.fillRect(i, 0, 1, N); g.fillRect(0, i, N, 1); } }),
  leather: () => grain((g, w) => { blobs(700, 3, 9, .24)(g, w); blobs(40, 16, 50, .2)(g, w); scratch(16, 30, .3)(g, w); }),
  skin: () => grain((g, w) => { blobs(500, 2, 6, .08)(g, w); blobs(50, 16, 50, .13)(g, w); }),
  scale: () => grain((g, w) => { const s = 12.8; for (let r = 21; r >= -1; r--) for (let q = -1; q <= 21; q++) { const x = q * s + (r & 1 ? s / 2 : 0), y = r * s; const k = g.createRadialGradient(x, y + 2, 1, x, y, s * .7); k.addColorStop(0, tone(150, 1)); k.addColorStop(.7, tone(134, 1)); k.addColorStop(1, tone(100, 1)); g.fillStyle = k; g.beginPath(); g.arc(x, y, s * .62, 0, 7); g.fill(); } blobs(60, 14, 50, .3)(g, w); }),
  hair: () => grain((g, w) => { strokes(700, 110, 1.6, .22)(g, w); strokes(120, 120, 4, .16)(g, w); }),
  fur: () => grain((g, w) => { strokes(1500, 24, 1.8, .28, .25)(g, w); blobs(50, 14, 40, .2)(g, w); }),
  wood: () => grain((g, w) => { strokes(340, 150, 1.8, .2)(g, w); strokes(60, 120, 4, .22)(g, w); blobs(10, 6, 16, .4)(g, w); }),
  bone: () => grain((g, w) => { blobs(200, 3, 9, .13)(g, w); scratch(20, 26, .3)(g, w); }),
  stone: () => grain((g, w) => { blobs(600, 3, 14, .26)(g, w); blobs(40, 20, 60, .3)(g, w); scratch(10, 60, .5)(g, w); }),
};
// size: tiles per stud. bump: how deep the grain is. tint: how far it lightens and darkens the colour. sky: how much sky it mirrors. rim: light along the outline.
const SURFACE = {
  metal: { grain: 'metal', size: .55, bump: 0.5, tint: 0.12, sky: 0.62, rim: .25 },
  paint: { grain: 'metal', size: .5, bump: 0.5, tint: 0.2, sky: 0.5, rim: .22 },
  rubber: { grain: 'leather', size: .8, bump: .3, tint: .16, sky: .45, rim: .3 },
  skin: { grain: 'skin', size: .7, bump: 0.5, tint: 0.1, sky: 0.3, rim: .34 },
  scale: { grain: 'scale', size: 0.95, bump: 0.5, tint: 0.3, sky: 0.45, rim: .32 },
  fur: { grain: 'fur', size: .6, bump: .9, tint: .5, sky: .25, rim: .35 },
  hair: { grain: 'hair', size: .75, bump: .8, tint: .42, sky: 0.3, rim: .3 },
  bone: { grain: 'bone', size: .7, bump: .5, tint: .2, sky: .4, rim: .22 },
  wood: { grain: 'wood', size: .6, bump: .7, tint: .42, sky: .3, rim: .2 },
  stone: { grain: 'stone', size: .5, bump: 1, tint: .4, sky: .2, rim: .18 },
  leather: { grain: 'leather', size: .75, bump: 0.8, tint: .3, sky: 0.3, rim: .25 },
  cloth: { grain: 'cloth', size: 1, bump: 0.5, tint: 0.16, sky: 0.2, rim: .3 },
  gem: { sky: 0.8, rim: .2 },
};
const drawn = {};
const grainFor = (n) => (drawn[n] ||= GRAINS[n]());

/* The sky they mirror: dusk above, warm along the skyline, two bright clouds and dark ground. Worked out in the shader
   rather than read from a picture, which is several times cheaper on a phone. Rougher surfaces see it more blurred. */
const SKY = `
 vec3 skyAt(vec3 d, float rough) {
  float soft = .06 + rough * .9;
  vec3 up = mix(vec3(.95,.78,.6), vec3(.5,.62,.9), smoothstep(-rough * .3, .55 + rough * .4, d.y));
  vec3 c = mix(vec3(.12,.1,.1), up, smoothstep(-.1 - rough * .9, .04 + rough * .9, d.y));
  float dim = 1. / (1. + rough * rough * 14.);
  c += vec3(1.,.96,.88) * dim * (4. * smoothstep(.955 - soft, .955 + soft * .12, dot(d, vec3(-.557,.658,.506))) + 2.2 * smoothstep(.94 - soft, .94 + soft * .12, dot(d, vec3(.734,.508,.452))));
  return c;
 }`;
const SHINE = `#include <lights_fragment_maps>
 irradiance += PI * skyPower * skyAt(inverseTransformDirection(geometryNormal, viewMatrix), 1.);
 radiance += skyPower * skyAt(inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix), material.roughness);`;

// Where a point sits on the model at rest, and how that rest pose is turned toward the camera now that the bones have moved it.
const VERT = ['#include <skinnormal_vertex>', `#include <skinnormal_vertex>
 vRest = position; vRestN = normal;
 #ifdef USE_SKINNING
  mat3 now3 = normalMatrix * mat3(skinMatrix);
 #else
  mat3 now3 = normalMatrix;
 #endif
 vRx = now3[0]; vRy = now3[1]; vRz = now3[2];`];
const TINT = `#include <color_fragment>
 vec3 gw = abs(vRestN), slope; int side = gw.x > gw.y && gw.x > gw.z ? 0 : gw.y > gw.z ? 1 : 2;      // one look, from the side it faces most
 vec2 at = side == 0 ? vRest.zy : side == 1 ? vRest.xz : vRest.xy;
 vec3 px = dFdx(vRest), py = dFdy(vRest);                                                               // how fine to read it: worked out here, or the joins would show
 vec3 grainAt = vec3(.5);
 if (grainOn > .5) grainAt = textureLod(grainMap, at * grainSize, .5 * log2(max(dot(px, px), dot(py, py)) * grainSize * grainSize * 65536. + 1e-6)).rgb; vec2 lean = grainAt.rg - .5;
 slope = side == 0 ? vec3(0., lean.y, lean.x) : side == 1 ? vec3(lean.x, 0., lean.y) : vec3(lean, 0.);
 diffuseColor.rgb *= 1. + (grainAt.b - .5) * 2. * grainTint;`;
const BUMP = `#include <normal_fragment_maps>
 { vec3 g3 = (vRx * slope.x + vRy * slope.y + vRz * slope.z) * grainBump; normal = normalize(normal - (g3 - normal * dot(g3, normal))); }`;
const RIM = `#include <emissivemap_fragment>
 totalEmissiveRadiance += diffuseColor.rgb * rimPower * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.) * (.6 + .4 * normal.y);`;

/* The grain is the dearest part to draw, so a slow device can go without it: set grainOn.value to 0. */
export const grainOn = { value: 1 };

/* Give one material its surface. Call it on the copy a champion will wear: three.js does not carry shader changes over to clones. */
export function dress(m) {
  const s = SURFACE[m.name];
  if (!s) return m;
  const map = s.grain && grainFor(s.grain);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { rimPower: { value: s.rim }, skyPower: { value: s.sky }, grainOn, grainMap: { value: map }, grainSize: { value: s.size }, grainTint: { value: s.tint }, grainBump: { value: s.bump * 2.2 } });
    sh.fragmentShader = `uniform float rimPower, skyPower;\n${sh.fragmentShader}`.replace('void main() {', `${SKY}\nvoid main() {`).replace('#include <lights_fragment_maps>', SHINE).replace('#include <emissivemap_fragment>', RIM);
    if (!map) return;
    sh.vertexShader = `varying vec3 vRest, vRestN, vRx, vRy, vRz;\n${sh.vertexShader}`.replace(...VERT);
    sh.fragmentShader = `varying vec3 vRest, vRestN, vRx, vRy, vRz; uniform sampler2D grainMap; uniform float grainOn, grainSize, grainTint, grainBump;\n${sh.fragmentShader}`.replace('#include <color_fragment>', TINT).replace('#include <normal_fragment_maps>', BUMP);
  };
  m.customProgramCacheKey = () => (map ? 'burizza-grain' : 'burizza-rim');
  return m;
}

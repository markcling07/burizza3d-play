/* The expedition's runes as real stones (3D copy only). Three hover over the field while the warband chooses; the one that is kept hangs
   there until somebody is named, flies to them, and then circles its bearer for the rest of the expedition.
   The words and the clicks stay in the game's own rune pane: each stone simply hangs where that pane leaves a gap for it (.runeart). */
import * as THREE from 'three';

const TALL = 2.3;                                        // a stone's height before scaling
export function makeRunes({ scene, heroes, seenAt, pxPerUnit, field, isOn }) {
  const stones = new Map();                              // "offer:might" or "elowen:might" -> stone
  const parts = new Map(), v = new THREE.Vector3(), small = new THREE.Vector3();
  let t = 0;

  function slab(n) {                                     // a hand-cut slab: an uneven outline, thick, with broken edges
    let s = n * 97 + 13; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const pts = [[-.52, -1.02], [.05, -1.14], [.6, -.94], [.74, -.3], [.66, .42], [.44, 1.02], [-.12, 1.15], [-.6, .86], [-.76, .12], [-.68, -.52]]
      .map(([x, y]) => new THREE.Vector2(x + (r() - .5) * .16, y + (r() - .5) * .16));
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: .3, bevelEnabled: true, bevelThickness: .16, bevelSize: .13, bevelSegments: 2, steps: 1 }).translate(0, 0, -.15).toNonIndexed();
    const p = g.attributes.position, seen = new Map();
    for (let i = 0; i < p.count; i++) {                  // chip the corners, the same way for every face that shares one
      const k = [p.getX(i), p.getY(i), p.getZ(i)].map((q) => q.toFixed(2)).join();
      if (!seen.has(k)) seen.set(k, [r() - .5, r() - .5, r() - .5]);
      const d = seen.get(k), flat = Math.abs(p.getZ(i)) > .3 ? .02 : .07;
      p.setXYZ(i, p.getX(i) + d[0] * .07, p.getY(i) + d[1] * .07, p.getZ(i) + d[2] * flat);
    }
    g.computeVertexNormals();
    return g;
  }
  function paint(size, draw) {
    const c = document.createElement('canvas'); c.width = size[0]; c.height = size[1]; draw(c.getContext('2d'));
    const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; return x;
  }
  const grain = paint([256, 256], (g) => {               // rock: blotches, pits with a lit lip, and a few cracks
    let s = 4242; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    g.fillStyle = '#b4b0ac'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i++) { g.fillStyle = r() < .5 ? 'rgba(60,56,62,.16)' : 'rgba(255,250,240,.17)'; g.beginPath(); g.ellipse(r() * 256, r() * 256, 8 + r() * 26, 5 + r() * 15, r() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 420; i++) { const x = r() * 256, y = r() * 256, d = .7 + r() * 2.1; g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + d * .6, y + d * .6, d, d); g.fillStyle = 'rgba(34,30,38,.55)'; g.beginPath(); g.arc(x, y, d, 0, 7); g.fill(); }
    for (let i = 0; i < 8; i++) { let x = r() * 256, y = r() * 256, a = r() * 6; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 7; j++) { a += (r() - .5) * 1.3; x += Math.cos(a) * 13; y += Math.sin(a) * 13; g.lineTo(x, y); } g.strokeStyle = 'rgba(26,22,30,.6)'; g.lineWidth = 1.6; g.stroke(); }
  });
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(.42, .42);
  function kit(key) {                                    // shape, mark and glow of one rune, made once
    if (parts.has(key)) return parts.get(key);
    const [color, mark] = RUNE_GLYPH[key] || RUNE_GLYPH.might, c = new THREE.Color(color);
    const glyph = paint([256, 320], (g) => {
      g.scale(8, 8); g.lineCap = g.lineJoin = 'round'; const p = new Path2D(mark);
      g.strokeStyle = '#120c10'; g.lineWidth = 5; g.stroke(p);
      g.shadowColor = color; g.shadowBlur = 26; g.strokeStyle = color; g.lineWidth = 3.4; g.stroke(p); g.stroke(p);
      g.shadowBlur = 0; g.strokeStyle = '#fffdf2'; g.lineWidth = 1.7; g.stroke(p);
    });
    const glow = paint([128, 128], (g) => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, `${color}cc`); r.addColorStop(.45, `${color}44`); r.addColorStop(1, `${color}00`); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    const k = {
      body: slab(EXP_RUNE_KEYS.indexOf(key) + 1),
      stone: new THREE.MeshLambertMaterial({ map: grain, color: c.clone().lerp(new THREE.Color('#4a4a55'), .2), emissive: c, emissiveIntensity: .07, flatShading: true, fog: false }),
      face: new THREE.MeshBasicMaterial({ map: glyph, transparent: true, depthWrite: false, fog: false }),
      halo: new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
      chip: new THREE.OctahedronGeometry(.13),
    };
    parts.set(key, k); return k;
  }
  const plane = new THREE.PlaneGeometry(1.42, 1.78);
  function make(key) {
    const k = kit(key), root = new THREE.Group(), body = new THREE.Group(), chips = new THREE.Group();
    const mesh = new THREE.Mesh(k.body, k.stone); mesh.castShadow = true; body.add(mesh);
    for (const side of [1, -1]) { const f = new THREE.Mesh(plane, k.face); f.position.z = side * .345; if (side < 0) f.rotation.y = Math.PI; body.add(f); }
    const halo = new THREE.Sprite(k.halo); halo.scale.setScalar(4.4); halo.position.z = -.5; halo.renderOrder = -1;
    for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(k.chip, k.stone), a = i * 1.257; c.position.set(Math.cos(a) * 1.35, Math.sin(i * 2.3) * .8, Math.sin(a) * 1.1); c.scale.setScalar(.6 + (i % 3) * .35); c.rotation.set(i, i * 2, 0); chips.add(c); }
    root.add(halo, body, chips); scene.add(root);
    return { key, root, body, chips, halo, at: new THREE.Vector3(), size: 0, born: t, seed: EXP_RUNE_KEYS.indexOf(key) * 1.7 };
  }
  const drop = (id) => { const s = stones.get(id); if (s) { scene.remove(s.root); stones.delete(id); } };
  const near = (dt, speed) => 1 - Math.exp(-dt * speed);

  // the gap the pane leaves for this stone, as a place in the scene close to the camera
  function gap(el) {
    const r = el.getBoundingClientRect(), f = document.querySelector('#arena').getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const k = field().W / f.width, at = seenAt((r.left + r.width / 2 - f.left) * k, (r.top + r.height / 2 - f.top) * k, 12);
    return { at, size: Math.min(r.height * .74, r.width * .98) * k / pxPerUnit(at) / TALL };
  }

  function frame(dt) {
    t += dt;
    const s = state.mode === 'expedition' ? state.exp : null, ov = document.querySelector('#overlay'), sel = s?.pendingRune;
    const shown = isOn() && !!sel && !ov.hidden && !s.sheet;
    ov.classList.toggle('stones', shown);
    clock(sel);
    if (!isOn()) { for (const id of [...stones.keys()]) drop(id); return; }
    const want = new Set();
    if (sel) for (const key of sel.offer) {
      const id = `offer:${key}`; if (sel.kept && sel.kept !== key) continue;
      want.add(id);
      const el = ov.querySelector(sel.kept ? '.runeheld .runeart' : `[data-rune="${key}"] .runeart`), g = shown && el && gap(el);
      if (!g) { if (stones.has(id)) stones.get(id).root.visible = false; continue; }
      let q = stones.get(id);
      if (!q) { q = make(key); stones.set(id, q); q.at.copy(g.at); q.at.y -= .8; }
      q.root.visible = true;
      const hot = !sel.kept && el.closest('button')?.matches(':hover, :focus-visible');
      q.at.lerp(g.at, near(dt, 7)); q.size += (g.size * (hot ? 1.16 : 1) - q.size) * near(dt, 8);
      pose(q, hot ? 1 : .5, g.size * .09);
    }
    // worn: circling whoever carries it, at the shoulder, in front and then behind
    for (const u of s ? state.teams.p : []) {
      if (u.summon) continue;
      const own = s.runes?.[u.id] || [], h = heroes.get(u);
      own.forEach((key, i) => {
        const id = `${u.id}:${key}`; want.add(id);
        let q = stones.get(id);
        if (!q) { q = stones.get(`offer:${key}`); if (q) { stones.delete(`offer:${key}`); q.fly = .75; } else q = make(key); stones.set(id, q); }
        q.root.visible = !!h && u.hp > 0; if (!q.root.visible) return;
        const k = h.root.scale.y * h.height, a = t * 1.25 + i * Math.PI * 2 / own.length;
        v.set(h.root.position.x + Math.cos(a) * k * .42, h.root.position.y + k * .66, h.root.position.z + Math.sin(a) * k * .34);
        q.fly = Math.max(0, (q.fly || 0) - dt);
        if (q.fly || q.size) q.at.lerp(v, q.fly ? near(dt, 6) : near(dt, 14)); else q.at.copy(v);
        q.size += (k * .15 / TALL - q.size) * near(dt, q.fly ? 5 : 9);
        q.chips.visible = !!q.fly; pose(q, q.fly ? 6 : 1.4, k * .025);
      });
    }
    // left behind: the two that were not kept lose their light and fall
    for (const [id, q] of stones) if (!want.has(id)) {
      if (!s || !id.startsWith('offer:') || !q.root.visible) { drop(id); continue; }
      q.fall = (q.fall || 0) + dt; q.at.y -= q.fall * 9 * dt; q.size *= 1 - Math.min(.9, dt * 2.2); q.halo.visible = false; pose(q, 5, 0);
      if (q.fall > .9) drop(id);
    }
  }
  function pose(q, spin, bob) {
    q.root.position.copy(q.at); q.root.position.y += Math.sin(t * 1.7 + q.seed) * bob;
    q.root.scale.setScalar(Math.max(.0001, q.size));
    // sways rather than spins, so its mark can always be read; it only turns right round in flight
    q.body.rotation.set(Math.sin(t * 1.1 + q.seed) * .1, spin > 4 ? q.body.rotation.y + .22 : Math.sin(t * .9 + q.seed) * .38, Math.sin(t * .8 + q.seed) * .06);
    q.chips.rotation.y = t * .8 + q.seed; q.halo.scale.setScalar(4.2 + Math.sin(t * 2.4 + q.seed) * .35 + (spin === 1 ? .9 : 0));
  }

  // the map (and its clock) stands aside while stones are up, so the time left is written on the pane too
  function clock(sel) {
    const pane = sel && document.querySelector('.runepane .expRunes'); if (!pane || !state.exp.deadline) return;
    let el = pane.querySelector('.rtime'); if (!el) { el = document.createElement('p'); el.className = 'rtime'; pane.querySelector('h4').after(el); }
    if (document.querySelector('#overlay.stones:not(.casketopen)') && !pane.parentNode.querySelector('.rquit')) {   // leaving is always allowed, and its usual button is on the hidden map
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn tiny rquit'; b.textContent = 'Abandon the expedition'; b.onclick = () => window.expAbandon(); pane.parentNode.append(b);
    }
    const txt = document.querySelector('#expTimerTxt')?.textContent || ''; if (el.textContent !== txt) el.textContent = txt;
  }

  const old = window.expRuneFly;                         // the drawn stone's flight: the real one makes it now
  window.expRuneFly = (u, key, a, done) => (isOn() ? setTimeout(done, 650) : old(u, key, a, done));
  return { frame, stones };
}

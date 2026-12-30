/* Sound effects (3D copy only). Every sound is made here in code: there are no audio files and there is no music.
   RECIPES says how each one is built, LOUD how loud it plays. The hooks further down tie them to the game's own calls,
   so a sound falls on the moment the blow lands. This file loads before battle3d.js on purpose: it then sits under the
   3D shoot(), which is what lets go of each arrow. What the 3D field replaces outright is hooked once it has loaded. */
const KEY = 'burizza3d.sound', game = window;
let on = true;
try { on = localStorage.getItem(KEY) !== '0'; } catch { /* not readable: sound on */ }

/* ---------- making the sounds ---------- */
const RATE = 44100;
let grain = null;                                          // one second of noise, the same every time
const noiseIn = (c) => {
  if (!grain) { grain = new Float32Array(RATE); let s = 7; for (let i = 0; i < RATE; i++) { s = (s * 16807) % 2147483647; grain[i] = s / 1073741823.5 - 1; } }
  const b = c.createBuffer(1, RATE, RATE);
  b.getChannelData(0).set(grain);
  return b;
};
const kit = (c) => {
  const nb = noiseIn(c);
  const env = (g, t, dur, vol, rise) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); };
  return {
    // a note that slides from f0 to f1
    tone(type, f0, f1, t, dur, vol, rise = .004) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      env(g, t, dur, vol, rise); o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur);
    },
    // a hiss or thump: noise through a filter that slides from f0 to f1
    hiss(type, f0, f1, q, t, dur, vol, rise = .003) {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = nb; s.loop = true; f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      env(g, t, dur, vol, rise); s.connect(f).connect(g).connect(c.destination); s.start(t, (t * 3.7) % .8); s.stop(t + dur);
    },
  };
};
const ring = (k, t, notes, dur, vol) => { for (const [i, f] of notes.entries()) k.tone('sine', f, f * .997, t, dur * (1 - i * .16), vol / (i + 1)); };   // struck metal

const RECIPES = {
  tap: [.09, (k) => { k.tone('sine', 620, 420, 0, .06, .8, .002); k.hiss('highpass', 3000, 3000, .5, 0, .02, .15); }],
  no: [.2, (k) => { k.tone('triangle', 210, 190, 0, .08, .8); k.tone('triangle', 165, 150, .09, .1, .8); }],
  turn: [.5, (k) => { ring(k, 0, [660, 1320], .3, .5); ring(k, .1, [990, 1980], .38, .5); }],
  // blows, by what lands them
  blade: [.32, (k) => { k.hiss('bandpass', 5200, 2200, 1.1, 0, .12, .9); ring(k, .004, [2350, 3710, 5230], .28, .16); k.tone('sine', 190, 70, 0, .12, .7); }],
  blunt: [.34, (k) => { k.tone('sine', 170, 44, 0, .26, 1); k.hiss('lowpass', 1500, 260, .8, 0, .13, .9); k.hiss('bandpass', 900, 500, 2, 0, .05, .5); }],
  shot: [.24, (k) => { k.hiss('bandpass', 1900, 700, 1.2, 0, .09, .9); k.tone('sine', 240, 80, 0, .14, .8); }],
  crit: [.6, (k) => { k.tone('sine', 150, 34, 0, .45, 1); k.hiss('lowpass', 3800, 220, .7, 0, .28, .9); k.hiss('bandpass', 6200, 2600, .9, 0, .16, .6); ring(k, .01, [1480, 2620], .5, .16); }],
  flame: [.55, (k) => { k.hiss('lowpass', 2600, 300, .8, 0, .5, .9, .02); k.tone('sine', 130, 45, 0, .3, .8); k.hiss('highpass', 3500, 2500, .5, .05, .3, .12, .03); }],
  shock: [.42, (k) => { for (const [t, f] of [[0, 5200], [.045, 3600], [.1, 4700], [.17, 2800]]) k.hiss('bandpass', f, f * .5, .8, t, .09, .9, .001); k.tone('sawtooth', 980, 90, 0, .22, .3); k.tone('sine', 120, 42, 0, .3, .6); }],
  arcane: [.5, (k) => { k.tone('triangle', 880, 210, 0, .34, .55); k.tone('sine', 1320, 330, .015, .4, .4); k.tone('sine', 140, 60, 0, .2, .6); k.hiss('bandpass', 2600, 900, 1.5, 0, .2, .25); }],
  holy: [.75, (k) => { ring(k, 0, [784, 1175, 1568, 2349], .7, .4); k.tone('sine', 170, 70, 0, .18, .6); k.hiss('highpass', 5000, 7000, .5, 0, .3, .08, .02); }],
  splash: [.45, (k) => { k.hiss('bandpass', 1500, 420, .9, 0, .36, .9, .008); k.tone('sine', 300, 720, .05, .09, .35); k.tone('sine', 420, 980, .15, .08, .25); }],
  tick: [.14, (k) => { k.hiss('bandpass', 1300, 600, 2.5, 0, .08, .7); k.tone('sine', 210, 120, 0, .1, .6); }],
  miss: [.26, (k) => { k.hiss('bandpass', 700, 2600, 1.6, 0, .22, .9, .07); }],
  clink: [.3, (k) => { ring(k, 0, [1760, 2790, 4430], .28, .5); k.hiss('highpass', 4000, 4000, .5, 0, .03, .3); }],
  // shots leaving
  bow: [.26, (k) => { k.tone('triangle', 330, 150, 0, .1, .8); k.hiss('bandpass', 2400, 4800, 2, .02, .16, .4, .03); }],
  hurl: [.3, (k) => { k.hiss('bandpass', 420, 1500, 1.5, 0, .24, .9, .06); }],
  gun: [.4, (k) => { k.hiss('lowpass', 7000, 500, .6, 0, .16, 1, .001); k.tone('sine', 210, 48, 0, .18, .9, .001); k.hiss('lowpass', 900, 200, .7, .05, .3, .22); }],
  cannon: [.75, (k) => { k.tone('sine', 120, 30, 0, .6, 1, .002); k.hiss('lowpass', 2200, 140, .7, 0, .5, .9, .002); }],
  laser: [.34, (k) => { k.tone('sawtooth', 1900, 260, 0, .24, .5); k.tone('sine', 2700, 420, 0, .28, .5); }],
  fire: [.42, (k) => { k.hiss('bandpass', 380, 1300, .8, 0, .36, .9, .07); k.hiss('lowpass', 700, 300, .8, 0, .3, .5, .03); }],
  orb: [.42, (k) => { k.tone('sine', 300, 760, 0, .34, .6, .04); k.tone('triangle', 452, 1130, .03, .34, .3, .05); }],
  chime: [.5, (k) => { ring(k, 0, [1047, 2093], .3, .5); ring(k, .08, [1397, 2794], .36, .4); }],
  cast: [.55, (k) => { k.tone('sine', 262, 523, 0, .45, .5, .1); k.tone('sine', 392, 784, .06, .42, .35, .1); k.hiss('highpass', 3000, 6000, .5, .05, .4, .07, .15); }],
  // help and harm
  heal: [.85, (k) => { for (const [i, f] of [523, 659, 784, 1047].entries()) ring(k, i * .075, [f, f * 2], .48, .4); }],
  shield: [.6, (k) => { ring(k, 0, [392, 587, 1175], .55, .5); k.hiss('bandpass', 1200, 3200, 1.4, 0, .22, .3, .06); }],
  buff: [.5, (k) => { ring(k, 0, [587, 1175], .26, .5); ring(k, .09, [880, 1760], .36, .5); }],
  debuff: [.5, (k) => { k.tone('triangle', 466, 220, 0, .24, .6); k.tone('triangle', 349, 147, .1, .34, .6); }],
  stun: [.6, (k) => { for (let i = 0; i < 4; i++) k.tone('sine', i % 2 ? 1320 : 1660, i % 2 ? 1300 : 1640, i * .085, .2, .5 - i * .08); k.tone('sine', 190, 60, 0, .16, .6); }],
  roar: [.7, (k) => { k.tone('sawtooth', 130, 62, 0, .6, .55, .06); k.tone('sawtooth', 137, 58, 0, .6, .45, .06); k.hiss('bandpass', 520, 240, 1.2, 0, .6, .8, .06); }],
  grave: [.8, (k) => { k.tone('sine', 147, 98, 0, .75, .7, .12); k.tone('sine', 220, 139, .04, .7, .4, .12); k.hiss('bandpass', 900, 300, 3, 0, .7, .4, .2); }],
  fall: [.8, (k) => { k.tone('triangle', 294, 73, 0, .5, .6, .01); k.tone('sine', 110, 34, .22, .5, 1, .004); k.hiss('lowpass', 900, 140, .7, .22, .34, .8, .004); }],
};
// How strong the loudest moment of each one is (0 to 1). Anything not named here is .12.
const LOUD = { tap: .05, no: .06, turn: .08, tick: .05, miss: .06, bow: .08, hurl: .07, orb: .07, cast: .06, chime: .07, debuff: .08, buff: .08, cannon: .15, blunt: .14, crit: .2, fall: .15, roar: .14, grave: .1 };

const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext, Live = window.AudioContext || window.webkitAudioContext;
const made = new Map();
export const names = Object.keys(RECIPES);
export function build(name) {                              // draws a sound once, evens out its loudness, and keeps it
  if (!made.has(name)) made.set(name, (async () => {
    const [sec, draw] = RECIPES[name], c = new Offline(1, Math.ceil(sec * RATE), RATE);
    draw(kit(c));
    const buf = await c.startRendering(), d = buf.getChannelData(0), win = RATE * .04 | 0;
    let top = 0, peak = 0;
    for (let i = 0; i < d.length; i += win / 2) { let s = 0; for (let j = i; j < Math.min(i + win, d.length); j++) { s += d[j] * d[j]; peak = Math.max(peak, Math.abs(d[j])); } top = Math.max(top, Math.sqrt(s / win)); }
    const by = Math.min((LOUD[name] || .12) / (top || 1), .8 / (peak || 1)), end = Math.min(d.length, 400);
    for (let i = 0; i < d.length; i++) d[i] *= by;
    for (let i = 0; i < end; i++) d[d.length - 1 - i] *= i / end;      // never ends on a click
    return buf;
  })());
  return made.get(name);
}

/* ---------- playing them ---------- */
let ctx = null, out = null;
const ready = new Map(), last = new Map(), live = new Set();
// Phones only let a page make sound after a tap, and stop it when a call comes in or the page is put away: every tap makes sure it is running.
export function wake() {
  if (!on || !Live) return;
  if (!ctx) {
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch { /* older phones */ }     // leaves the player's own music playing
    try { ctx = new Live(); } catch { return; }
    const lid = ctx.createDynamicsCompressor();            // holds a crowd of blows down to a sensible level
    lid.threshold.value = -14; lid.ratio.value = 8; lid.attack.value = .003; lid.release.value = .16;
    out = ctx.createGain(); out.gain.value = .9;
    out.connect(lid).connect(ctx.destination);
    (async () => { for (const n of names) { try { ready.set(n, await build(n)); } catch (e) { console.warn(`sound ${n} could not be made`, e); } } })();
  }
  if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
}
export const state3d = () => ({ on, ctx: ctx?.state || null, ready: ready.size, live: live.size });
const SMALL = new Set(['tick', 'buff', 'debuff', 'heal', 'miss', 'cast']);
export const heard = [];                                   // the last few sounds, for checking
export function play(name, at = null, { gap = 70, vol = 1 } = {}) {
  if (!on || document.hidden) return;
  const t = performance.now();
  if (t - (last.get(name) ?? -1e9) < gap) return;          // the same thing happening to five foes at once is one sound
  if (live.size >= (SMALL.has(name) ? 4 : 9)) return;      // in a crowded moment the blows are heard and the small things give way
  last.set(name, t);
  heard.push([Math.round(t), name]); if (heard.length > 400) heard.shift();
  const buf = ready.get(name);
  if (!buf || ctx?.state !== 'running') return;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = buf; g.gain.value = vol;
  if (at) s.playbackRate.value = .95 + Math.random() * .1; // no two blows quite alike
  let tail = s.connect(g);
  if (at && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = at.side === 'e' ? .3 : -.3; tail = tail.connect(p); }
  tail.connect(out);
  live.add(s); s.onended = () => live.delete(s);
  s.start();
}

/* ---------- the moments ---------- */
const wrap = (name, make) => { const old = game[name]; if (typeof old !== 'function') { console.warn(`game.js has no ${name} any more`); return; } game[name] = make(old); };
// A sound must never stop a fight: whatever goes wrong here stays here.
const safe = (fn) => { try { if (state.screen === 'battle') fn(); } catch (e) { if (!safe.told) { safe.told = true; console.error('sound', e); } } };
const doing = new WeakMap();                               // the skill each unit is using, to tell fire from steel
const BLADES = new Set(['sword', 'rapier', 'axe', 'dagger', 'spear', 'trident', 'saw']);
const ELEMENT = { fire: 'flame', lightning: 'shock', holy: 'holy' };
const magicOf = (u, sk) => {
  const o = sk?.o || {};
  return ELEMENT[o.element] || ((o.fx || []).some(([id]) => id === 'burn') ? 'flame' : isMagic(o) ? (u?.faction === 'tide' ? 'splash' : 'arcane') : null);
};
const blowOf = (u, sk) => magicOf(u, sk) || (u?.role === 'ranged' ? 'shot' : BLADES.has(lookOf(artOf(u))?.weapon) ? 'blade' : 'blunt');
const LEAVES = [
  ['bow', /arrow|xbolt|thorn|silver/], ['hurl', /spear|javelin|axe|kunai|shard|molotov|keg|vine|bomb|sword|blade|bottle|stone|rock|wrench|bone/],
  ['cannon', /shell|rocket|missile|meteor|flak/], ['gun', /bullet|slug|tracer|ricochet|pellets/], ['laser', /laser|beam|plasma|lance|ray|glare/],
  ['fire', /fire|napalm|pyre/], ['splash', /ink|pearl|venom|water|bubble/], ['chime', /note|sonic|thrum|discord/],
];
const leaving = (kind) => LEAVES.find(([, re]) => re.test(kind))?.[0] || 'orb';

wrap('knock', (old) => function (t, crit) {
  safe(() => { const by = unitBy(t.lastHitBy); play(blowOf(by, by && doing.get(by)), t); if (crit) play('crit', t); });
  return old(t, crit);
});
wrap('dodgeHop', (old) => function (t) { safe(() => play('miss', t)); return old(t); });
wrap('shoot', (old) => function (u, t, p, spread) { safe(() => { if (p.kind !== 'bolt') play(leaving(p.kind), p.bounceFrom || u); }); return old(u, t, p, spread); });
const BURSTS = { heal: 'heal', fire: 'flame', shock: 'shock', shield: 'shield', splash: 'splash', roar: 'roar', grave: 'grave', curse: 'debuff', light: 'holy', buff: 'buff', heroic: 'buff' };
wrap('burst', (old) => function (u, kind) { safe(() => { if (BURSTS[kind]) play(BURSTS[kind], u, { gap: 160 }); }); return old(u, kind); });
wrap('float', (old) => function (u, text, kind) {
  safe(() => {
    if (kind === 'heal') play('heal', u, { gap: 600, vol: .7 });
    else if (kind === 'dot') play('tick', u, { gap: 120 });
    else if (text === 'Glances off' || text === 'Deflected' || text === 'Untouched') play('clink', u);
  });
  return old(u, text, kind);
});
const STUNS = new Set(['stun', 'bash', 'stagger', 'overheat']), GUARDS = new Set(['guard', 'shield', 'ward', 'protected', 'barrier', 'bunker', 'immune', 'bloodward']);
wrap('addFx', (old) => function (u, id, turns, value, quiet) {
  const had = !!has(u, id), r = old(u, id, turns, value, quiet);
  if (!quiet && !had) safe(() => { if (has(u, id)) play(STUNS.has(id) ? 'stun' : GUARDS.has(id) ? 'shield' : FX[id].kind === 'bad' ? 'debuff' : FX[id].kind === 'good' ? 'buff' : 'tick', u, { gap: 220 }); });
  return r;
});
wrap('fell', (old) => function (v, by) { const was = v.felled, r = old(v, by); if (!was && v.felled) safe(() => play('fall', v, { gap: 120 })); return r; });
let phase = '';
wrap('render', (old) => function () {
  const now = state.screen === 'battle' ? state.phase : '';
  if (now !== phase) { phase = now; if (now === 'choose') safe(() => play('turn', null, { gap: 400 })); }
  return old();
});
addEventListener('DOMContentLoaded', () => {               // battle3d.js answers these itself, so listen on top of it
  wrap('doAction', (old) => async function (u, sk, t) { doing.set(u, sk); try { return await old(u, sk, t); } finally { doing.delete(u); } });
  wrap('damageSkill', (old) => async function (u, t, sk) { const mine = !doing.has(u); if (mine) doing.set(u, sk); try { return await old(u, t, sk); } finally { if (mine) doing.delete(u); } });
  wrap('castPose', (old) => function (u, clip = false, sk = null) { safe(() => play('cast', u, { gap: 200 })); return old(u, clip, sk); });
  wrap('zap', (old) => function (from, to) { safe(() => play('shock')); return old(from, to); });
});

/* ---------- taps, and the button ---------- */
for (const e of ['pointerup', 'touchend', 'keydown']) addEventListener(e, wake, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else if (on) ctx.resume().catch(() => {}); });
addEventListener('click', (e) => {
  if (!e.isTrusted) return;                                // the game pressing its own buttons
  wake();
  const b = e.target.closest?.('button, a[href], summary, select, [role="button"], [data-k], [data-place]');
  if (b && !b.classList.contains('soundBtn')) play(b.matches(':disabled, [aria-disabled="true"]') ? 'no' : 'tap');
}, true);

const cone = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.500z" fill="currentColor"/>';
const ICON = { true: `${cone}<path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.300a8 8 0 0 1 0 11.400"/></g></svg>`, false: `${cone}<path d="M16 9.500l5 5M21 9.500l-5 5"/></g></svg>` };
const make = (cls) => Object.assign(document.createElement('button'), { type: 'button', className: cls });
const both = [make('soundBtn speedBtn'), make('soundBtn townSide')];
const show = () => { for (const b of both) { b.innerHTML = ICON[on]; b.title = on ? 'Sound is on. Tap to mute' : 'Sound is off. Tap to turn it on'; b.setAttribute('aria-label', b.title); b.classList.toggle('mute', !on); } };
export function setOn(v) {
  on = v;
  if (!TEST_MODE) try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* not kept, still switched */ }
  if (on) { wake(); setTimeout(() => play('tap'), 60); } else ctx?.suspend().catch(() => {});       // suspending cuts off anything still ringing
  show();
}
for (const b of both) b.addEventListener('click', () => setOn(!on));
document.querySelector('.fieldCtrls')?.prepend(both[0]);
document.getElementById('townHud')?.append(both[1]);
show();

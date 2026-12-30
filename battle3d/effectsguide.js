/* The Effects tab of the Game mechanics guide (3D copy only): every buff, debuff and special state, what it does, who has it
   and what is worth knowing. The meanings are written here from game.js's own rules (numbers it keeps in a constant are read
   from it); who has an effect is worked out from the champions' skills, so it follows them when they change. */
const pc = (x) => `${Math.round(x * 100)}%`;
const FACES = new URL('faces/', import.meta.url).href;

// id: [group, what it does, good to know]. A turn means the affected fighter's own turn unless it says "on the field".
const T = {
  burn: ['bad', 'Takes fire damage at the start of each of their turns.', ['An Ash Storm makes Burn deal 50% more, a Downpour 50% less.', 'Shields, Guard and Defense do not lessen it.']],
  poison: ['bad', 'Takes damage at the start of each of their turns.', ['Shields, Guard and Defense do not lessen it.', 'With Debilitating Venom, Faelan makes poisoned enemies deal 15% less damage.', 'With Crawling Venom, it hops to another enemy when a poisoned one dies.']],
  bleed: ['bad', 'Loses HP at the start of each of their turns.', ['Champions who run on Heat and the Pale Host cannot bleed.', 'Shields, Guard and Defense do not lessen it.']],
  shock: ['bad', 'Current runs through them while they are held. It only does 1 damage at the start of a turn.', ['The hold (Stunned) that comes with it is the real danger.']],
  stun: ['bad', 'Frozen on the speed bar for about one round: no turn at all.', ['It breaks a shot or throw that is still being prepared, like Powder Shot or Molotov.', 'Binding Chord holds longer: half a round more for every one of Shazrak\'s stones standing.']],
  bash: ['bad', 'Knocked off the speed bar: no turn until it wears off.', ['It counts every turn taken on the field, whoever takes it.', 'Seismic Toss only works on a Bashed enemy.', 'It breaks a shot or throw that is still being prepared.']],
  stagger: ['bad', 'Stumbles along the speed bar for about a round and a half, stopping and starting, so their turn comes later.', ['Fighters who float cannot be Staggered.']],
  slow: ['bad', 'Moves along the speed bar at 60% speed and dodges a little less.', ['Wind at the Back removes it.', 'It never touches Mordrek (The Slow March).']],
  fear: ['bad', `Thrown back ${pc(FEAR_BACK / TRACK)} of the speed bar at once. They still act, just later.`, ['Being pushed back is the whole effect: the mark itself soon fades.', 'Howitzer and Mordrek cannot be pushed back.']],
  flee: ['bad', 'Runs back to the start of the speed bar, step by step, and cannot act until the fear ends.', ['It counts every turn taken on the field, whoever takes it.', 'Howitzer and Mordrek refuse it.'], 'Afraid (fleeing)'],
  rites: ['bad', 'Pinned under two iron crosses: cannot act until Mordrek\'s next turn.', ['It ends at once if Mordrek falls.']],
  airborne: ['bad', 'Thrown into the air: takes no turn, but nothing can hit them until they land.', ['It counts every turn taken on the field, whoever takes it.', 'Your warband cannot reach them either, so use the time on someone else.']],
  rooted: ['bad', 'Held in place but not stunned: still takes turns, but cannot cross the field. Melee attacks are shut off.', ['Guard, ranged attacks and spells cast on the spot still work.', 'Tharos\'s anchor can be attacked and broken to free them early.']],
  silence: ['bad', 'Can only use Attack and Guard.', ['It breaks a shot or skill that is still being prepared, like Powder Shot or Shadow Matrix.']],
  choke: ['bad', 'If they use a skill, they are Silenced on their next turn.', ['Attack and Guard are safe to use.']],
  disarmed: ['bad', 'Cannot use Attack. Skills and Guard still work.', ['It lasts while Orin holds on. Orin lets go if he falls.']],
  clamped: ['bad', `Orin is holding on and grinding: ${pc(ORIN_GRIP_DMG)} of his Attack in damage every time anyone takes a turn.`, ['Knock Orin out to stop it.']],
  weaken: ['bad', 'Deals 30% less damage.', ['It does not lower their healing.']],
  sunder: ['bad', 'Loses 40% of their Defense.', ['Attacks that ignore armor gain nothing from it.']],
  exposed: ['bad', 'Takes 25% more damage from hits.', ['Mara and Vaun are Exposed while they hold their aim.', 'It does not raise Burn, Poison or Bleed.']],
  deathmark: ['bad', `Takes ${pc(RYUU_MARK_BONUS)} more damage from Ryuunosuke only, and his shadow clone goes for them.`, ['The rest of the warband gains nothing from it.']],
  hex: ['bad', 'All healing received is halved, including lifesteal and Regen.', ['With Withering Curse, Morwenna\'s side deals 15% more damage to Hexed enemies.', 'Liesl\'s healing ignores it.', 'The Pale Host already get only half from most healing, so a Hexed one usually gets a quarter.']],
  blind: ['bad', 'Attacks miss 35% more often.', ['Attacks that cannot miss still land.', 'When the sky turns to Clear Skies, every Blind lifts at once.']],
  soaked: ['bad', 'Takes 30% more lightning damage. Champions who run on Heat lose all of it and cannot build more.', ['Every hit from a Tideborn soaks its target.', 'In a Downpour, a Thunderstorm or the Sunken Crypt, everyone counts as Soaked.']],
  leak: ['bad', `Loses ${MANA.leakPerAction} MP every time they act.`, ['Even Attack and Guard cost them.', 'It does nothing to a champion without mana.']],
  leaden: ['bad', 'Skill cooldowns stop counting down.', ['It hurts most right after they have used their best skills.']],
  toll: ['bad', `Their next skill also costs ${pc(TOLL_PCT)} of their current HP. That uses up the mark.`, ['Attack and Guard are free.', 'It never takes the last point of HP.']],
  overheat: ['bad', 'The machine shuts down: frozen on the speed bar for about one round.', ['It happens by itself at 100 Heat.', 'Cleansing does not remove it. Being Soaked or venting Heat beforehand prevents it.']],
  unblessed: ['bad', 'No new buff takes hold on them.', ['Dispel also tears off the buffs they already have.', 'It counts every turn taken on the field, whoever takes it.']],

  shield: ['good', 'Takes 50% less damage from hits.', ['It does not add up with Spirit Ward: only the stronger one counts. Guard does add to it.', 'It does not stop Burn, Poison or Bleed.', 'Some attacks ignore shields, like Piercing Shot and Chain Surge.']],
  ward: ['good', 'Takes 60% less damage from hits.', ['It does not add up with Shielded: only the stronger one counts. Guard does add to it.', 'Attacks that ignore shields ignore this too.']],
  guard: ['good', 'Takes 50% less damage from hits until their next turn.', ['It costs nothing.', 'It works together with Shielded and Spirit Ward.']],
  empower: ['good', 'Deals 30% more damage.', []],
  enraged: ['good', 'Deals 35% more damage.', [`Bosses become Enraged below ${pc(BOSS_ENRAGE_AT)} HP and stay that way.`]],
  haste: ['good', 'Moves along the speed bar 40% faster and dodges a little more.', []],
  regen: ['good', 'Heals at the start of each of their turns.', ['Hexed halves it.']],
  evade: ['good', 'Every attack that can miss will miss.', ['Attacks that cannot miss still land.', 'It does not stop Burn, Poison or Bleed.']],
  immune: ['good', 'New debuffs do not take hold.', ['Debuffs they already had stay, unless the skill also cleanses.', 'It does not stop overheating.']],
  taunt: ['good', 'Enemies must aim their single-target attacks at them.', ['Area attacks still hit everyone.', 'Good on a tank who is Shielded or Guarding.']],
  provoke: ['good', 'Works like Taunting, but lasts for a number of attacks instead of turns.', ['Attacks that miss count too.']],
  thorns: ['good', 'Sends 40% of the damage of each hit back to the attacker.', ['It works against ranged attackers too.']],
  link: ['good', 'A third of the damage from each hit is shared out among their living teammates.', ['With no teammate left, it does nothing.']],
  bloodpact: ['good', 'Each hit Malgrath takes is split evenly between him and every living ally.', ['It lasts for 3 hits, not turns.', 'Dispel cannot remove it.']],
  bloodward: ['good', 'Morwenna takes half of each hit meant for an ally.', ['It lasts for 3 hits, not turns. Hits on Morwenna are not shared.', 'Dispel cannot remove it.']],
  bloodchannel: ['good', `At the start of each of her turns, Morwenna pays ${pc(CRIMSON_MEND_PCT)} of her max HP and every ally is healed ${pc(CRIMSON_MEND_PCT)} of theirs.`, ['Paying for it never knocks her out.']],
  shieldbearer: ['good', `Stands in front of an ally and takes every single-target hit meant for them. Half the time the shield stops ${pc(BEARER_BLOCK)} of it.`, ['Area attacks and lobbed shots still reach the ally.']],
  protected: ['good', 'Stands behind an iron fence: melee attacks cannot reach them and straight shots bounce off.', ['Area attacks and lobbed shots still hit.', 'A melee ally behind the fence cannot attack out past it.', 'If every enemy is fenced, melee attackers break through.']],
  barrier: ['good', 'Riven\'s swords hang in front of him: no melee attack can pick him out and straight shots bounce off.', ['He takes one sword back each turn. When the last one returns, the wall is gone.', 'Area attacks and lobbed shots still hit.']],
  bunker: ['good', `Sealed in and anchored: shots glance off and melee does ${pc(BUNKER_MELEE_DR)} less, but Bulwark-7 can only stand up or Guard.`, ['One ally at a time can take cover inside.', 'Sawtooth\'s Undercut comes up from below and still hurts.']],
  sheltered: ['good', 'Inside Bulwark-7\'s bunker: nothing can reach them. They can only Guard or step out.', ['Their Burn, Poison and other timers stand still while they are inside.', 'It ends when the bunker does.']],
  cloak: ['good', 'Hidden in smoke: nothing can target him, not even area attacks.', ['His shadow clone keeps striking.']],
  dry: ['good', 'Cannot be given Soaked, and any Soaked they had is gone.', ['Rain and other wet places still count them as Soaked.', 'It counts as a buff, but Drekka puts it on enemies along with Burn.']],

  undying: ['special', 'Should be down, but stands on 1 HP and keeps fighting. The next damage of any kind ends it.', ['It happens once per battle. Mordrek can carry a passive that lets him take two.', 'No healing reaches them while it lasts.', 'Burn, Poison or Bleed is enough to finish them.']],
  grudge: ['special', 'Krug should be down, but holds on until the next turn anyone takes. Then he throws his axe through every enemy and falls.', ['Nothing can stop him before the throw.', 'Once per battle.']],
  coffin: ['special', 'Sealed away: nothing can target them and area attacks miss, but they cannot act or be healed.', ['It counts every turn taken on the field, whoever takes it.', 'From level 5 it cleanses them as they step out, and from level 10 they step out Shielded.']],
  burrowed: ['special', 'Underground for one round: nothing can target him and area attacks pass over.', ['Sawtooth\'s Undercut can still reach him.']],
  veiled: ['special', 'Just called back from the fallen: nothing can touch them until their next turn.', ['They cannot be healed or given buffs until then either.']],
  aiming: ['special', 'Holding a shot that goes off a little later, whoever\'s turn it is.', ['They are Exposed while they aim.', 'Silence, Stun, Bash or a coffin makes them lose the shot.']],
  windup: ['special', 'A boss is preparing a big attack. It lands on the boss\'s next turn.', ['Guard, shields and wards are the answer.']],
  bolted: ['special', 'Riding on an ally\'s back: no single-target attack can pick him out.', ['Area attacks still hit him.', 'He drops off if the ally falls.']],
  patchrig: ['special', 'Patchwork is on their back and heals them each time anyone takes a turn, 4 times in all.', []],
  ridden: ['special', `Orin is on their back: they jump ${pc(ORIN_RIDE_PUSH / TRACK)} further along the speed bar on each of their turns.`, ['Orin follows up on their attacks.']],
  attached: ['special', 'Something is fixed onto them, like an anchor or a jellyfish. The mark itself does nothing; what is attached does.', ['Attack the attached thing to break it off.', 'Cleansing does not remove it.']],
};
const ALIAS = { evade: 'evade dodge', immune: 'immunity immune', flee: 'fear', fear: 'fear', haste: 'haste fast', hex: 'healing', leak: 'mp mana', sunder: 'armor defense', ward: 'shield', bash: 'bash', dry: 'wet' };
const GROUPS = [['all', 'All'], ['good', 'Buffs'], ['bad', 'Debuffs'], ['special', 'Special']];
const KIND = { good: 'Buff', bad: 'Debuff', special: 'Special' };

/* ---------- who has it, read off the skills ---------- */
const kit = (c) => [...c.skills, ...[c.passive, ...[c.passiveAlt || []].flat(), c.nature].filter(Boolean)];
// Effects a skill lays without naming them in its list: how the rules in game.js apply them.
function hidden(s, o) {
  const l = [];
  if (o.stun || o.swordBurst || o.reshHold) l.push('stun');
  if (o.reshHold) l.push('shock');
  if (o.aim) l.push('aiming', 'exposed*');
  if (o.bodyguard) l.push('shieldbearer');
  if (o.latch) l.push('bolted', 'patchrig');
  if (o.ride) l.push('bolted', 'ridden');
  if (o.grip) l.push('disarmed', 'clamped');
  if (o.pin) l.push('rites');
  if (o.splashBash) l.push('bash');
  if (o.groundFire) l.push('burn');
  if (o.recall) l.push('bleed');
  if (o.inkvanish) l.push('blind', 'evade');
  if (o.guardian) l.push('ward');
  if (o.grudge === 1) l.push('grudge');
  if (s.kind === 'anchor') l.push('rooted', 'attached');
  if (s.kind === 'jelly') l.push('attached');
  if (s.kind === 'coffin') l.push('coffin');
  if (s.kind === 'burrow') l.push('burrowed');
  if (s.kind === 'bunker') l.push('bunker', 'sheltered');
  if (s.kind === 'summon' && /'taunt'/.test(String(SUMMONS[s.summon]?.onSpawn))) l.push('taunt');
  return l;
}
function found(s) {
  const got = new Map(), o = { ...s, ...s.o };
  const scan = (x, own, d) => {
    if (!x || typeof x !== 'object' || d > 6) return;
    if (Array.isArray(x)) { if (typeof x[0] === 'string' && FX[x[0]] && typeof x[1] === 'number') got.set(x[0], own && FX[x[0]].kind === 'bad' ? 'self' : got.get(x[0]) || ''); else x.forEach((y) => scan(y, own, d + 1)); return; }
    for (const k in x) if (k !== 'look') scan(x[k], own || k === 'selfFx', d + 1);
  };
  scan(s, false, 0);
  for (const h of hidden(s, o)) { const [id, how] = h.split('*'); if (!got.has(id)) got.set(id, how === '' ? 'self' : ''); }
  return got;
}
const vsOf = (s) => { const o = { ...s, ...s.o }; return [o.bonusVs, o.vs?.fx, o.critVs?.fx].filter(Boolean); };
let BOOK;
function book() {
  if (BOOK) return BOOK;
  BOOK = Object.fromEntries(Object.keys(T).map((id) => [id, { who: [], any: [], foes: [], hurts: [], proof: [] }]));
  const add = (id, key, who, name) => { const l = BOOK[id]?.[key]; if (!l) return; const row = l.find((r) => r.who === who); if (!row) l.push({ who, names: [name] }); else if (!row.names.includes(name)) row.names.push(name); };
  for (const c of ROSTER) for (const s of kit(c)) {
    for (const [id, how] of found(s)) add(id, 'who', c, how === 'self' ? `${s.name} (on self)` : s.name);
    for (const id of vsOf(s)) add(id, 'hurts', c, s.name);
    for (const id of s.immune || []) add(id, 'proof', c, s.name);
    if (s.fireproof) add('burn', 'proof', c, s.name);
  }
  for (const s of [...Object.values(NEUTRAL_SKILLS), ...Object.values(GENERIC_PASSIVES)]) for (const [id] of found(s)) BOOK[id]?.any.push(s.name);
  for (const m of Object.values(MONSTERS)) for (const s of [...(m.skills || []), m.passive, m.telegraph?.skill].filter(Boolean)) for (const [id] of found(s)) if (BOOK[id] && !BOOK[id].foes.includes(m.name)) BOOK[id].foes.push(m.name);
  return BOOK;
}
const removers = () => ROSTER.map((c) => [shortName(c), c.skills.filter((s) => s.o?.cleanse).map((s) => s.name)]).filter(([, l]) => l.length).map(([n, l]) => `${n} (${l.join(', ')})`).join(', ');

/* ---------- drawing it ---------- */
let group = 'all', query = '';
const rowHTML = (r) => `<li><img src="${FACES}${r.who.id}.webp" alt="" loading="lazy"><span><b>${shortName(r.who)}</b> ${r.names.map(escHTML).join(', ')}</span></li>`;
const plain = (l) => l.map((r) => `${shortName(r.who)} (${r.names.map(escHTML).join(', ')})`).join(', ');
const nameOf = (id) => T[id][3] || FX[id].label;
const EVERYONE = { guard: 'Everyone, with the Guard action.', undying: 'Every Pale Host champion.', overheat: 'Champions who run on Heat, on themselves.', soaked: 'Every Tideborn champion, with every hit.', veiled: 'The Vigil Candle item.', windup: 'Bosses.', unblessed: '' };
function cardHTML(id) {
  const [g, what, tips] = T[id], b = book()[id], few = b.who.length > 4 ? 3 : 4, more = b.who.slice(few);
  const who = [
    EVERYONE[id] ? `<p>${EVERYONE[id]}</p>` : '',
    b.who.length ? `<ul>${b.who.slice(0, few).map(rowHTML).join('')}</ul>` : '',
    more.length ? `<details><summary>Show ${more.length} more</summary><ul>${more.map(rowHTML).join('')}</ul></details>` : '',
    b.any.length ? `<p><b>Any champion can learn</b> ${b.any.map(escHTML).join(', ')}</p>` : '',
    b.foes.length ? `<p><b>Monsters</b> ${b.foes.map(escHTML).join(', ')}</p>` : ''].join('');
  const know = [...tips, b.hurts.length ? `Stronger against it: ${plain(b.hurts)}.` : '', b.proof.length ? `Cannot be affected: ${plain(b.proof)}.` : ''].filter(Boolean);
  return `<div class="entry fxCard" data-g="${g}" data-find="${escHTML(`${nameOf(id)} ${ALIAS[id] || ''}`.toLowerCase())}">
    <h4><span class="fxPic">${fxIco(id)}</span>${nameOf(id)} <span class="fxKind ${g}">${KIND[g]}</span></h4><p class="fxWhat">${what}</p>
    ${who ? `<h5>Who has it</h5>${who}` : ''}${know.length ? `<h5>Good to know</h5><ul class="fxTips">${know.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}</div>`;
}
function effectsHTML() {
  const ids = Object.keys(T).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  return `<div class="fxBar"><input type="search" class="fxFind" placeholder="Search an effect, champion or skill" aria-label="Search effects" autocomplete="off" autocapitalize="off" spellcheck="false" value="${escHTML(query)}">
      <div class="filters" role="group" aria-label="Kind of effect">${GROUPS.map(([k, n]) => `<button class="fbtn" type="button" data-fxg="${k}" aria-pressed="${k === group}">${n}</button>`).join('')}</div></div>
    <p class="note fxHow"><b>Removing them:</b> cleansing takes off every debuff except Overheated: ${removers()}, or the Purifying Salts item. Dispel strips an enemy's buffs, except the special ones, Blood Pact and Blood Ward.</p>
    <div class="codex fxList">${ids.map(cardHTML).join('')}</div><p class="note fxNone" role="status" hidden>No effect matches that. Try a shorter word.</p>`;
}
function sift(root) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean), cards = [...root.querySelectorAll('.fxCard')];
  const inGroup = (c) => group === 'all' || c.dataset.g === group;
  const hit = (c, text) => words.every((w) => text.includes(w));
  // An effect's own name comes first; only when no name fits is the rest of the card searched (a champion, a skill).
  const byName = words.length && cards.some((c) => hit(c, c.dataset.find));
  let n = 0;
  for (const c of cards) {
    const ok = inGroup(c) && (!words.length || hit(c, byName ? c.dataset.find : c.textContent.toLowerCase()));
    c.hidden = !ok; n += ok;
    const d = c.querySelector('details');
    if (d) d.open = !!(ok && words.length && !byName && hit(d, d.textContent.toLowerCase()));
  }
  root.querySelector('.fxNone').hidden = n > 0;
  root.querySelector('.fxHow').hidden = words.length > 0;
}

const was = window.codexHTML;
window.codexHTML = function codexHTML() {
  const html = was(), at = html.indexOf('</div><div class="codex">');       // the end of the row of tabs
  if (at < 0) return html;
  const on = state.codex === 'effects', tab = `<button class="fbtn" type="button" data-k="codex:effects" aria-pressed="${on}">Effects</button>`;
  if (!on) return html.slice(0, at) + tab + html.slice(at);
  setTimeout(() => document.querySelectorAll('.fxList').forEach((l) => sift(l.parentElement)));
  return `${html.slice(0, at).replaceAll('aria-pressed="true"', 'aria-pressed="false"')}${tab}</div><div class="fxBook">${effectsHTML()}</div>`;
};
document.addEventListener('input', (ev) => { if (!ev.target.matches?.('.fxFind')) return; query = ev.target.value.trim(); sift(ev.target.closest('.fxBook')); });
document.addEventListener('click', (ev) => {
  const b = ev.target.closest?.('[data-fxg]');
  if (!b) return;
  group = b.dataset.fxg;
  const root = b.closest('.fxBook');
  root.querySelectorAll('[data-fxg]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  sift(root);
});
document.addEventListener('keydown', (ev) => { if (ev.target.matches?.('.fxFind') && ev.key !== 'Escape') ev.stopPropagation(); }, true);      // typing is not a battle shortcut

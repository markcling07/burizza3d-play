/* Copy your save (3D copy only): the home screen app keeps its own save, apart from the browser's, so this carries one across as a code you
   copy in one and paste in the other. Nothing leaves the phone. Bringing a save in asks first, and keeps the one it replaced so it can be put back. */
const HEAD = 'BURIZZA1', KEPT = SAVE_KEY + '.replaced';
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const sum = (s) => { let a = 1, b = 0; for (let i = 0; i < s.length; i++) { a = (a + s.charCodeAt(i)) % 65521; b = (b + a) % 65521; } return (b * 65536 + a).toString(36); };
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const toText = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function pack(p) {
  let bytes = new TextEncoder().encode(JSON.stringify(p)), kind = 'p';
  try { bytes = await through(bytes, new CompressionStream('deflate-raw')); kind = 'z'; } catch { /* an older phone: longer code, same save */ }
  const body = toText(bytes);
  return [HEAD, kind, body, sum(body)].join('.');
}
// Text in a save ends up on the page, so nothing that could be read as markup comes in with one.
const tidy = (v, deep = 0) => {
  if (deep > 12) throw new Error('bad');
  if (typeof v === 'string') return v.replace(/[<>"&`]/g, '');
  if (Array.isArray(v)) return v.map((x) => tidy(x, deep + 1));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== '__proto__').map(([k, x]) => [tidy(k), tidy(x, deep + 1)]));
  return v;
};
async function unpack(text) {
  const code = text.replace(/\s+/g, '');
  if (!code) throw new Error('Paste your code in the box first.');
  if (!code.startsWith(HEAD + '.')) throw new Error('That isn’t a Burizza save code. Copy it again and paste all of it.');
  const [, kind, body, check] = code.split('.');
  if (!body || code.length > 2e6 || sum(body) !== check) throw new Error('Part of that code is missing. Copy it again and paste all of it.');
  let p;
  try {
    let bytes = toBytes(body);
    if (kind === 'z') bytes = await through(bytes, new DecompressionStream('deflate-raw'));
    p = tidy(JSON.parse(new TextDecoder().decode(bytes)));
  } catch { throw new Error('This phone couldn’t read that code. Nothing was changed.'); }
  const n = (v) => Number.isFinite(v) && v >= 0;
  if (!p || !n(p.gold) || !n(p.level) || p.level < 1 || p.level > LEVEL_CAP || !n(p.xp) || !p.hero || !charById(p.hero.id) || !Array.isArray(p.recruits) || !p.recruits.every((id) => charById(id)))
    throw new Error('That save can’t be used in this version of the game. Nothing was changed.');
  return p;
}
const nameOf = (p) => (p?.hero ? `${cleanName(p.hero.name) || shortName(charById(p.hero.id))}, level ${p.level || 1}, ${p.gold} gold` : 'no champion yet');
const stored = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };

// Put a save in place and start again from it. The running game must not write its own over the top on the way out.
function swap(next) {
  const was = localStorage.getItem(SAVE_KEY);
  try {
    if (was) localStorage.setItem(KEPT, was);
    localStorage.setItem(SAVE_KEY, JSON.stringify(next));
  } catch {
    try { if (was) localStorage.setItem(SAVE_KEY, was); } catch { /* it is still there: a failed write changes nothing */ }
    throw new Error('This browser wouldn’t store the save. Nothing was changed.');
  }
  TEST_MODE = true;
  location.reload();
}

const dlg = el('dialog', { className: 'confirmDlg saveDlg' });
dlg.setAttribute('aria-labelledby', 'saveDlgT');
document.body.append(dlg);
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
const btn = (text, cls, fn) => { const b = el('button', { type: 'button', className: `btn ${cls}`, textContent: text }); b.addEventListener('click', fn); return b; };
const title = (t) => el('h2', { id: 'saveDlgT', textContent: t });
const say = (note, text, bad) => { note.textContent = text; note.classList.toggle('bad', !!bad); };

function sure(head, text, yes, go) {
  const note = el('p', { className: 'saveSay' }); note.setAttribute('role', 'status');
  dlg.replaceChildren(title(head), el('p', { textContent: text }), note,
    el('div', { className: 'btns' }, btn('Cancel', '', () => open()), btn(yes, 'primary', () => { try { go(); } catch (e) { say(note, e.message, true); } })));
}
async function open(bring) {
  const mine = profile.hero ? await pack(profile) : null;      // made ready now: a phone only lets a tap copy straight away
  const kept = stored(KEPT), note = el('p', { className: 'saveSay' }); note.setAttribute('role', 'status');
  const box = el('textarea', { rows: 3, placeholder: 'Paste your code here', autocomplete: 'off', spellcheck: false });
  box.setAttribute('aria-label', 'Save code'); box.setAttribute('autocapitalize', 'off');
  const copy = btn('Copy my save', 'primary', async () => {
    try { await navigator.clipboard.writeText(mine); say(note, 'Copied. Now open Burizza where you want your save, open this same panel there, and paste it.'); }
    catch { box.value = mine; box.focus(); box.select(); say(note, 'Your browser blocked copying. The code is in the box: select all of it and copy it yourself.', true); }
  });
  const load = btn('Bring it in', mine ? '' : 'primary', async () => {
    try {
      const p = await unpack(box.value);
      sure('Use this save?', profile.hero ? `${nameOf(p)} will replace the save here (${nameOf(profile)}). You can put the old one back afterwards.` : `You’ll carry on as ${nameOf(p)}.`, profile.hero ? 'Replace' : 'Use it', () => swap(p));
    } catch (e) { say(note, e.message, true); }
  });
  const undo = kept?.hero ? btn('Put back the old save', 'ghost', () => sure('Put back the old save?', `${nameOf(kept)} comes back. The save here now (${nameOf(profile)}) is kept in its place, so you can switch again.`, 'Put it back', () => swap(kept))) : '';
  dlg.replaceChildren(title('Copy your save'),
    ...(mine && !bring ? [el('p', { textContent: `Here: ${nameOf(profile)}. Copy it to carry on in the home screen app or another browser.` }), el('div', { className: 'btns' }, copy)] : []),
    el('p', { textContent: 'Have a code from another Burizza? Paste it here.' }), box, note,
    el('div', { className: 'btns' }, undo, btn('Close', '', () => dlg.close()), load));
  if (!dlg.open) dlg.showModal();
}

// One button in the village beside the purse, and one for a brand new start, where there is no champion yet.
if (!TEST_MODE && !NET.on) {
  const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2"/></g></svg>';
  const town = el('button', { type: 'button', className: 'sideBtn townSide saveBtn', innerHTML: icon, title: 'Copy your save' });
  town.setAttribute('aria-label', 'Copy your save');
  town.addEventListener('click', () => open());
  document.getElementById('townHud')?.append(town);
  const first = btn('I already have a save', 'saveFirst', () => open(true));
  document.querySelector('#selectScreen .trayNote')?.after(first);
  const show = () => { first.hidden = !!profile.hero; };
  new MutationObserver(show).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
  document.getElementById('beginBtn')?.addEventListener('click', () => setTimeout(show));
  show();
}

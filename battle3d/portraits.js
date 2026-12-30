/* Champions' icons (3D copy only): a portrait of their own 3D model wherever the game shows a small face - the turn bar, champion
   select, the village and the menus. The pictures are taken by battle3d/tools/portraits/booth.cjs into faces/.
   The big full-body drawings stay, and so do faces with no portrait (monsters). */
const HERE = new URL('faces/', import.meta.url).href;
const FOLK = new Set('aelira aldous arclight automatonx barrow bulwark cadris drekka durgan elowen faelan garrick gorehound grubble hesk hilda howitzer krug liesl malgrath mara maren mogra mordrek mortessa morwenna octavia patchwork risen riven rushbot ryuunosuke sawtooth scrapbot seraphine seraxa shazrak tharos vashka vaun vesper warboar wren zulkan'.split(' '));
const GLOW = { mech: '#d99a3a', cog: '#d98a3a', orc: '#c8702e', human: '#4f7fd0', stone: '#6fa648', tide: '#35a5a5', crimson: '#b83248', undead: '#4f9c62', riftborn: '#7a68c8', stray: '#a83c48' };
const SMALL = '.tok > .face, .hmini, .faces > span, .slot .mini, .wpic, .wpick, .invWho button, .bmPic, .pickStrip .mini, .cname .mini, .dgparty .mini, .lwho .mini, .hbtn .mini, .inv .mini, .dmini .mini';
const kin = { warboar: 'orc', scrapbot: 'mech', rushbot: 'mech', risen: 'undead' };

function dress(img) {
  const id = img.dataset.id, home = img.parentElement;
  if (img.dataset.face || !FOLK.has(id) || !home?.matches(SMALL)) return;
  const drawn = img.getAttribute('src');
  img.dataset.face = '1';
  img.addEventListener('error', () => { img.src = drawn; home.classList.remove('face3d'); }, { once: true });      // no picture: the drawing comes back
  home.classList.add('face3d');
  home.style.setProperty('--glow', GLOW[charById(id)?.faction || kin[id]] || '#8a7a60');
  img.src = `${HERE}${id}.webp`;
}
const sweep = (el) => { if (el.nodeType !== 1) return; if (el.matches('img.art')) dress(el); else el.querySelectorAll('img.art').forEach(dress); };
new MutationObserver((l) => { for (const m of l) m.addedNodes.forEach(sweep); }).observe(document.body, { childList: true, subtree: true });
sweep(document.body);

/* Fits the game to what a sideways phone really shows (3D copy only).
   A browser's own bars can lie over the page: Chrome on an iPhone keeps a toolbar on top and a column of buttons on the right, while the
   page is still told it has the whole screen, so the edges of the battle went under them. Here the free area is measured, the layout is held
   to it (--fitW / --fitH, used in battle3d.css), and a battle on a short screen is also zoomed out, so there is room for everything. */
const ROOM = 345;                       // a battle wants to be this tall; a shorter view is zoomed out until it is
const MOST = .72;                       // ...but never smaller than this
const meta = document.querySelector('meta[name="viewport"]'), plain = meta.content, root = document.documentElement;
const sideways = matchMedia('(orientation: landscape)'), touch = matchMedia('(pointer: coarse)');
const next = (ms) => new Promise((r) => setTimeout(r, ms));
const phone = () => touch.matches && Math.min(screen.width, screen.height) <= 540;
const seen = () => [innerWidth, innerHeight, visualViewport?.scale || 1];
let free = null, zoom = 1, after = null, busy = false, again = false, timer = 0;

// The free area at the phone's own size, in its own points.
function measure() {
  const long = Math.max(screen.width, screen.height), short = Math.min(screen.width, screen.height), v = visualViewport;
  const pinched = v && v.scale > 1.02;
  let w = v && !pinched ? Math.min(innerWidth, v.width) : innerWidth, h = v && !pinched ? Math.min(innerHeight, v.height) : innerHeight;
  if (/CriOS/.test(navigator.userAgent) && !navigator.standalone) {                // told it has the whole screen: take Chrome's bars off by hand
    if (w > long - 45) w = long - 56;
    if (h > short - 45) h = short - 51;
  }
  return { w, h, page: innerWidth };
}
async function fit(fresh) {
  if (busy) { again = true; return; }
  busy = true;
  try {
    const on = phone() && sideways.matches;
    if (fresh || !on || !free) {
      if (meta.content !== plain) { meta.content = plain; await next(120); }
      free = on ? measure() : null; zoom = 1;
    }
    const want = on && document.body.dataset.screen === 'battle' ? Math.max(MOST, Math.min(1, free.h / ROOM)) : 1;
    if (on && Math.abs(want - zoom) > .01) {
      const wide = Math.round(free.page / want);
      meta.content = want === 1 ? plain : `width=${wide}, initial-scale=${(free.page / wide).toFixed(4)}, viewport-fit=cover`;
      await next(120);
      zoom = want === 1 || Math.abs(innerWidth - wide) > wide * .03 ? 1 : want;      // the browser wouldn't zoom: only fit
      if (zoom === 1) meta.content = plain;
    }
    root.classList.toggle('fitted', on);
    if (on) {
      root.style.setProperty('--fitW', `${Math.floor(free.w / zoom)}px`);
      root.style.setProperty('--fitH', `${Math.floor(free.h / zoom)}px`);
      scrollTo(0, 0);
    }
    await next(60);
    after = seen();
  } finally {
    busy = false;
    if (again) { again = false; check(); }
  }
}
// Turned, or a browser bar came or went: measure again. (A pinch, and our own zooming, are not that.)
function check() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (busy) { again = true; return; }
    const now = seen(), on = phone() && sideways.matches;
    if (on === !!free && after && Math.abs(now[0] - after[0]) < 8 && Math.abs(now[1] - after[1]) < 8) return;
    if (on && after && Math.abs(now[2] - after[2]) > .02 && Math.abs(now[0] / now[1] - after[0] / after[1]) < .02) return;
    fit(true);
  }, 250);
}
addEventListener('resize', check);
visualViewport?.addEventListener('resize', check);
sideways.addEventListener('change', check);
let screenWas = document.body.dataset.screen;
new MutationObserver(() => { if (document.body.dataset.screen !== screenWas) { screenWas = document.body.dataset.screen; fit(); } }).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
fit(true);

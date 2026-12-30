/* The Landscape button (3D copy only): goes full screen and holds the phone sideways, even when its rotation lock is on.
   Browsers only allow that from a tap and in full screen, and iPhones don't allow it at all: there, and on a computer,
   the button is not shown. One sits in the village beside the purse, one in the battle's toolbar. */
const root = document.documentElement, turn = screen.orientation;
const can = document.fullscreenEnabled && root.requestFullscreen && typeof turn?.lock === 'function' && matchMedia('(pointer: coarse)').matches;
if (can) {
  const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="10.5" width="19" height="10" rx="2"/><path d="M8 7a6 6 0 0 1 9-3M17.6 1.2 17.4 4.4 14.2 4.2"/></g></svg>';
  const make = (cls) => Object.assign(document.createElement('button'), { type: 'button', className: cls, innerHTML: icon });
  const both = [make('sideBtn speedBtn'), make('sideBtn townSide')];
  document.querySelector('.fieldCtrls')?.prepend(both[0]);
  document.getElementById('townHud')?.append(both[1]);
  const note = Object.assign(document.createElement('div'), { className: 'sideNote', hidden: true });
  note.setAttribute('role', 'status');
  document.body.append(note);
  let timer = 0;
  const say = (text) => { note.textContent = text; note.hidden = false; clearTimeout(timer); timer = setTimeout(() => { note.hidden = true; }, 5000); };
  const show = () => {
    const full = !!document.fullscreenElement;
    for (const b of both) { b.setAttribute('aria-pressed', full); b.title = full ? 'Leave landscape' : 'Play in landscape'; b.setAttribute('aria-label', b.title); }
  };
  let busy = false;
  const press = async () => {
    if (busy) return;
    busy = true;
    try {
      if (document.fullscreenElement) { turn.unlock(); await document.exitFullscreen(); return; }
      await root.requestFullscreen({ navigationUI: 'hide' });
      await turn.lock('landscape');
    } catch {                                              // refused: back to how it was, and say what does work
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      say('This browser can’t turn the game. Turn on Auto-rotate, then tilt your phone.');
    } finally { busy = false; }
  };
  for (const b of both) b.addEventListener('click', press);
  document.addEventListener('fullscreenchange', show);     // the phone's own Back gesture leaves full screen too
  show();
}

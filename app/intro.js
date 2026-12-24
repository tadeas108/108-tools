'use strict';
// Start screen: a 10 s loop that was rendered with this app's own effects. It is a video, so it keeps playing smoothly while the
// depth model loads. The name of the effect on screen follows the video's clock.
{
  const v = document.getElementById('intro'), box = document.getElementById('fx'), LENGTH = 10;
  // [name, second at which it takes over]
  const SHOW = [['Depth map', .56], ['Colour flow', 1.42], ['Depth scan', 2.36], ['Light waves', 3.36], ['Blur', 4.24], ['Fog', 5.2], ['Fog chiller', 6.08], ['Relight', 6.98], ['Lens flare', 7.9], ['Halation', 8.84], ['', 9.66]];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, F = .16;
  const names = still ? [] : SHOW.slice(0, -1).map(([name, from], i) => {
    const e = document.createElement('span'), to = SHOW[i + 1][1], at = t => Math.min(1, Math.max(0, t / LENGTH)); e.textContent = name; box.append(e);
    const a = e.animate([{ opacity: 0, offset: 0 }, { opacity: 0, offset: at(from - F) }, { opacity: 1, offset: at(from + F) }, { opacity: 1, offset: at(to - F) }, { opacity: 0, offset: at(to + F) }, { opacity: 0, offset: 1 }], { duration: LENGTH * 1000, iterations: Infinity });
    a.pause(); return a;
  });
  const sync = () => { const t = v.currentTime * 1000; for (const a of names) { if (Math.abs((a.currentTime ?? 0) % (LENGTH * 1000) - t) > 60) a.currentTime = t; if (v.paused || v.readyState < 3) a.pause(); else if (a.playState !== 'running') a.play(); } };
  for (const e of ['playing', 'waiting', 'pause', 'seeked']) v.addEventListener(e, sync);
  const timer = setInterval(sync, 500), wait = ms => new Promise(ok => setTimeout(ok, ms));
  // Capture, because a missing file reports its error on <source>.
  const event = name => new Promise(ok => v.addEventListener(name, ok, { once: true, capture: true }));
  // Painting the page for the first time and waking the graphics card stop all drawing for up to a second. It is over when a request
  // for the card is answered at once. Until then the still picture shows, which is the film's first frame.
  const calm = async () => { for (let i = 0; i < 20; i++) { const t = performance.now(); await navigator.gpu?.requestAdapter(); if (performance.now() - t < 15) return; } };
  const film = still ? null : Promise.race([v.readyState > 3 || event('canplaythrough'), event('error'), wait(6000)]).then(calm).then(() => v.play()).catch(() => { });
  DM.intro = {
    /** Settles once the loop plays, so loading the much larger model does not starve it. Never waits long. */
    ready: Promise.race([film, wait(2500)]),
    stop() { clearInterval(timer); for (const a of names) a.cancel(); v.pause(); v.replaceChildren(); v.removeAttribute('src'); v.load(); v.remove(); box.remove(); },
  };
}

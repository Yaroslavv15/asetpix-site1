// The hero's film strip: it comes in from the right edge, runs behind the three prints, falls out of the first screen
// and slips behind the picture of the next block. On a narrow screen it is one wave behind the prints.
// On opening it unrolls down to the edge of the first screen; when the next block comes up, the rest falls, turns to the right
// and the same roll opens into the big frame there (bigframe.js).
// The frames start as stills; small copies of the reels (video/film-*.mp4, cut to the frame) take their place once the
// page has loaded (not with data saving on).
import { film, through } from './film.js?v=12';
import { bigFrame } from './bigframe.js?v=10';

const hero = document.querySelector('.sj-hero'), canvas = hero?.querySelector('.sj-film'), pile = hero?.querySelector('.sj-pile');
const shade = hero?.querySelector('.sj-film-shade'), next = document.querySelector('.sj-course__pic');

if (canvas && pile) {
  const img = src => Object.assign(new Image(), { src });
  const sources = [img('video/reel-1.jpg'), img('img/coopidon-480.jpg'), img('video/reel-2.jpg'), img('img/heder2-720.jpg'), img('video/reel-3.jpg'), img('video/reel-4.jpg')];
  const reels = { 0: 1, 2: 2, 4: 3, 5: 4 };
  let path = () => [0, 0], big = null, falls = false, long = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, wide = () => pile.offsetWidth * .25;

  // every measure is taken from the prints and the next picture, so the film stays with them on any screen
  const place = () => {
    const h = hero.getBoundingClientRect(), p = pile.getBoundingClientRect(), n = next?.getBoundingClientRect();
    const P = { x: p.left - h.left, y: p.top - h.top, w: pile.offsetWidth, h: pile.offsetHeight };
    const N = n && { x: n.left - h.left, y: n.top - h.top, w: n.width, h: n.height };
    // the first screen has its text beside the prints from 900 px on: there the film must never go to the left, it falls.
    // long: the next block is still one column, so the film falls past its text on the right, down to the frame under it
    const beside = innerWidth >= 900 && N && N.y > P.y;
    falls = beside && N.x > P.x - P.w * .1;
    long = beside && !falls;
    const at = (a, b) => [P.x + a * P.w, P.y + b * P.h];
    let pts, box;
    if (falls) {
      const end = h.height, low = N.y - end, w = wide();   // the hero's bottom edge, and how far under it the next picture starts
      // the big frame's top left corner, and the line across its middle: the strip comes down behind its left end, turns to
      // the right there, and its roll is where the frame opens from
      const c = big?.corner() || { x: 0, y: 0, h: w * 3 }, C = { x: N.x + c.x, y: N.y + c.y }, mid = C.y + c.h / 2, tip = C.x + w * 2.05;
      big?.from({ x: tip - w * .07 - N.x, y: mid - N.y, h: w });
      pts = [[tip, mid], [C.x + w * 1.66, mid - w * .012], [C.x + w * 1.27, mid - w * .14], [C.x + w * .93, mid - w * .48], [C.x + w * .7, mid - w * 1.15], [Math.min(C.x + w * .5, at(.02, 0)[0]), Math.max(end + low * .3, C.y - w * 1.1)],
        at(-.05, 1.12), at(.02, .8), at(.2, .56), at(.45, .52), at(.72, .5), at(.95, .34), at(1.12, .3), at(1.6, .46), at(2.2, .3)];
      const left = P.x - P.w * .34;
      box = { left, top: 0, width: h.width - left, height: mid + w };
    } else if (long) {
      const end = h.height, low = N.y - end, w = wide(), X = Math.max(N.x + N.w * .66, h.width * .72);
      pts = [[X - w * .3, N.y + w * 1.5], [X - w * .1, N.y + w * .3], [X + w * .15, end + low * .7], [X, end + low * .38], [P.x + P.w * .3, end + Math.min(low * .14, w * .8)],
        at(-.02, 1.08), at(.02, .8), at(.2, .56), at(.45, .52), at(.72, .5), at(.95, .34), at(1.12, .3), at(1.6, .46), at(2.2, .3)];
      const left = P.x - P.w * .3;
      box = { left, top: 0, width: h.width - left, height: N.y + w * 1.8 };
    } else {
      pts = [at(-1.6, .06), at(-1.1, .26), at(-.72, .52), at(-.34, .62), at(0, .46), at(.34, .36), at(.66, .46), at(1, .62), at(1.34, .52), at(1.72, .24), at(2.1, .1), at(2.6, .24)];
      box = { left: 0, top: P.y - P.h * .1, width: h.width, height: P.h * 1.25 };
    }
    if (!falls) big?.from(null);
    for (const c of [canvas, shade]) Object.assign(c.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    const line = through(pts.map(([x, y]) => [x - box.left, y - box.top]));
    path = t => line(t, 1, 1);
  };

  const start = () => {
    const pic = next?.querySelector('img');
    if (pic) { pic.loading = 'eager'; big = bigFrame(next, { img: pic, side: sources[1] }); }
    place();
    const strip = film(canvas, { sources, shade, path: t => path(t), height: wide, shown: still ? 1 : 0, speed: 34, twist: t => .4 * Math.sin(t * Math.PI * 3 + .4) });
    let wait = 0;
    const again = () => { cancelAnimationFrame(wait); wait = requestAnimationFrame(() => { place(); strip.lay(); }); };
    const ro = new ResizeObserver(again);
    [hero, pile, next].forEach(e => e && ro.observe(e));

    if (still) big?.show(); else open(strip);
    if (!still && !navigator.connection?.saveData) {
      const load = () => Object.entries(reels).forEach(([i, n]) => {
        const v = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto', src: `video/film-${n}.mp4` });
        v.addEventListener('loadeddata', () => strip.swap(i, v), { once: true });
        v.load();
      });
      const idle = () => (window.requestIdleCallback || (f => setTimeout(f, 600)))(load);
      document.readyState === 'complete' ? idle() : addEventListener('load', idle, { once: true });
    }
  };
  // the unrolling, in two falls: to the bottom of the screen on opening, the rest when the next block is in view
  const open = strip => {
    const root = document.documentElement;
    const ready = root.classList.contains('intro-on') ? new Promise(r => root.addEventListener('sj-open', r, { once: true })) : Promise.resolve();
    ready.then(() => {
      const passed = scrollY > innerHeight * .5;
      strip.reveal(falls || long ? strip.reach(Math.min(hero.offsetHeight, innerHeight) + wide() * .7) : 1, passed ? 0 : 1700);
    });
    if (!big) return;
    const seen = (el, threshold) => new Promise(done => new IntersectionObserver((e, io) => {
      if (e.some(x => x.isIntersecting)) { io.disconnect(); done(); }
    }, { threshold }).observe(el));
    const after = ms => new Promise(r => setTimeout(r, ms));
    // the rest of the strip, at an even pace whatever its length; it reaches its end at the speed the big frame starts with
    const fall = () => strip.reveal(1, Math.min(1500, Math.max(750, strip.ahead() * 1.5)), falls ? big.pace() : 0);
    if (long) Promise.all([ready, seen(next.parentElement, .12)]).then(fall);
    const come = Promise.all([ready, seen(next, .16), Promise.race([big.ready, after(2500)])]);
    come.then(() => falls ? fall() : 0).then(() => big.play());
  };
  (document.fonts?.ready || Promise.resolve()).then(start);
}

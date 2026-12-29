// "Что вы получите": three steps and one window.
// On a computer (1024px and wider) the block stands still while the page scrolls past it: the scroll picks the step,
// the step lights up and the window beside it changes. A click on a step scrolls to it. In the first window one reel
// is open and the other three are narrow; the pointer or the keyboard opens another.
// On a phone, on a low screen and under reduced motion the steps simply stand one under another, each with its picture.
// The reels are short silent loops: a file loads when its window comes near and plays only while it is on screen.
const section = document.getElementById('benefits');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

if (section) {
  const steps = [...section.querySelectorAll('.get__step')];
  const clips = [...section.querySelectorAll('.clip')];
  const videos = clips.map(c => c.querySelector('video'));
  const wide = matchMedia('(min-width: 1024px) and (min-height: 640px)');
  let at = 0, live = false, near = false;

  // ---- the reels
  const shown = new Set();
  const sync = () => videos.forEach(v => {
    const on = near && !still && !document.hidden && shown.has(v) && (!live || at === 0);
    if (on && !v.src) v.src = v.dataset.src;
    if (on) v.play().catch(() => {}); else if (!v.paused) v.pause();
  });
  new IntersectionObserver(es => { near = es[0].isIntersecting; sync(); }, { rootMargin: '200px 0px' }).observe(section);
  const eye = new IntersectionObserver(es => {
    es.forEach(e => e.isIntersecting ? shown.add(e.target) : shown.delete(e.target));
    sync();
  }, { threshold: 0.2 });
  videos.forEach(v => eye.observe(v));
  document.addEventListener('visibilitychange', sync);

  const open = clip => clips.forEach(c => c.classList.toggle('is-open', c === clip));
  clips.forEach(c => {
    c.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') open(c); });
    c.addEventListener('focusin', () => open(c));
  });

  // ---- the steps
  const go = i => {
    at = i;
    steps.forEach((s, n) => {
      s.classList.toggle('is-on', n === i);
      s.querySelector('.get__go').toggleAttribute('aria-current', n === i);
      s.querySelector('.get__pic').inert = live && n !== i;
      // without the window there is nothing to switch: the title is only a title
      s.querySelector('.get__go').tabIndex = live ? 0 : -1;
    });
    sync();
  };
  const room = () => section.offsetHeight - innerHeight;
  let raf = 0;
  const read = () => {
    raf = 0;
    if (!live) return;
    const p = Math.min(1, Math.max(0, -section.getBoundingClientRect().top / room()));
    section.style.setProperty('--p', p.toFixed(4));
    const i = Math.min(steps.length - 1, Math.floor(p * steps.length));
    if (i !== at) go(i);
  };
  const ask = () => { if (!raf) raf = requestAnimationFrame(read); };
  const mode = () => {
    live = wide.matches && !still;
    section.classList.toggle('is-live', live);
    go(live ? at : 0);
    read();
  };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  wide.addEventListener('change', mode);
  steps.forEach((s, i) => s.querySelector('.get__go').addEventListener('click', () => {
    if (!live) return;
    const top = section.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top + room() * (i + 0.5) / steps.length, behavior: 'smooth' });
  }));
  mode();
}

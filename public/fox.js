// The Aset Pix fox walks along the header: it crosses the bar, stops to look around, turns and walks on.
// On a computer it walks only up to the "Оставить заявку" button and never goes behind it. On a phone the bar is
// too full to walk along, so the fox stands still in the gap between the name and the button (hidden if there is no
// gap wide enough). A click (or Enter) on the fox stops it and starts it again; under reduced motion it stands still.
const fox = document.querySelector('.fox');
const lane = document.querySelector('.fox-lane');

if (fox && lane) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const phone = matchMedia('(max-width: 639px)');
  const logo = document.querySelector('.nav__bar .nav__logo');
  const cta = document.querySelector('.nav__bar .nav__actions .btn');
  const SPEED = 70; // px a second
  const GAP = 14;   // px kept clear before the button
  let x = 0, dir = 1, target = 0, paused = false, restUntil = 0, last = 0, raf = 0;

  // the farthest the fox's left edge may go: up to the button, never under it
  const span = () => {
    const laneLeft = lane.getBoundingClientRect().left;
    const end = cta && cta.offsetParent ? cta.getBoundingClientRect().left - laneLeft - GAP : lane.clientWidth;
    return Math.max(0, Math.min(lane.clientWidth, end) - fox.offsetWidth);
  };
  const pickTarget = () => {
    const w = span();
    // walk at least a third of the way, to the other side of where it stands
    const min = w / 3;
    target = dir > 0 ? Math.min(w, x + min + Math.random() * (w - x - min > 0 ? w - x - min : 0))
                     : Math.max(0, x - min - Math.random() * (x - min > 0 ? x - min : 0));
  };
  const place = () => {
    fox.style.setProperty('--fox-x', `${Math.round(x)}px`);
    fox.dataset.dir = dir > 0 ? 'right' : 'left';
  };
  const rest = ms => {
    restUntil = performance.now() + ms;
    fox.classList.remove('is-walking');
    fox.classList.add('is-resting');
  };
  const tick = now => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    if (paused) return;
    if (now < restUntil) return;
    if (!fox.classList.contains('is-walking')) {
      fox.classList.remove('is-resting');
      fox.classList.add('is-walking');
    }
    const w = span();
    if (x > w) { x = w; dir = -1; }
    x += SPEED * dt * dir;
    if ((dir > 0 && x >= target) || (dir < 0 && x <= target)) {
      x = target;
      if (x >= w - 1) dir = -1; else if (x <= 1) dir = 1; else dir = Math.random() < 0.5 ? -dir : dir;
      place();
      pickTarget();
      rest(1400 + Math.random() * 1800);
      return;
    }
    place();
  };

  // phone: stand in the middle of the free gap between the name and the button
  const sit = () => {
    cancelAnimationFrame(raf);
    fox.classList.remove('is-walking');
    fox.classList.add('is-resting', 'is-sitting');
    const laneLeft = lane.getBoundingClientRect().left;
    const from = logo ? logo.getBoundingClientRect().right - laneLeft : 0;
    const to = cta ? cta.getBoundingClientRect().left - laneLeft : lane.clientWidth;
    const room = to - from;
    fox.hidden = room < fox.offsetWidth + 8;
    x = from + (room - fox.offsetWidth) / 2; dir = 1; place();
  };

  const start = () => {
    fox.hidden = false;
    fox.classList.remove('is-sitting');
    if (phone.matches) { sit(); return; }
    if (still.matches) { cancelAnimationFrame(raf); x = span() * 0.18; place(); fox.classList.add('is-resting'); return; }
    x = 0; dir = 1; place(); pickTarget();
    cancelAnimationFrame(raf); last = 0; raf = requestAnimationFrame(tick);
  };

  fox.addEventListener('click', () => {
    if (phone.matches) return;
    paused = !paused;
    fox.setAttribute('aria-pressed', String(paused));
    fox.setAttribute('aria-label', paused ? 'Лиса Aset Pix: продолжить прогулку' : 'Лиса Aset Pix: остановить прогулку');
    if (paused) { fox.classList.remove('is-walking'); fox.classList.add('is-resting'); }
    else { restUntil = 0; }
  });
  addEventListener('resize', () => {
    if (phone.matches) { sit(); return; }
    x = Math.min(x, span()); pickTarget(); place();
  });
  phone.addEventListener?.('change', start);
  still.addEventListener?.('change', start);
  // the name's font changes its width once it loads, so the phone gap is measured again then
  (document.fonts?.ready || Promise.resolve()).then(start);
}

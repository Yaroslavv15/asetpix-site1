// The page's own motion, beside the kit's: what the client asked for after their reference.
// - Course: the statement lights up by the scroll (the kit's word-highlight moment); on a desktop the pointer sings it
//   too, karaoke-like: the word under the pointer and every word before it turn white.
// - Tools: each name grows a little as it passes the middle of the screen.
// - Order: the peeking fox's eyes follow the pointer.
// Under reduced motion none of it runs: everything stands in its resting state.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// one scroll loop for everything that follows the scroll
const onScroll = [];
let raf = 0;
const frame = () => { raf = 0; onScroll.forEach(fn => fn()); };
const ask = () => { if (!raf) raf = requestAnimationFrame(frame); };
if (!still) { addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); }

// course: karaoke under the pointer
const course = document.querySelector('#course');
const statement = course?.querySelector('.mo-wh__text');
if (statement && finePointer && !still) {
  statement.addEventListener('pointerover', e => {
    const word = e.target.closest?.('.mo-w');
    if (!word || !statement.contains(word)) return;
    const words = [...statement.querySelectorAll('.mo-w')];
    const at = words.indexOf(word);
    words.forEach((w, i) => w.classList.toggle('is-sung', i <= at));
    course.classList.add('is-singing');
  });
  statement.addEventListener('pointerleave', () => course.classList.remove('is-singing'));
}

// tools: a name in the middle of the screen is up to 14% larger
const tools = [...document.querySelectorAll('#tools .sj-list li')];
if (tools.length && !still) {
  onScroll.push(() => {
    const mid = innerHeight / 2;
    for (const li of tools) {
      const r = li.getBoundingClientRect();
      const t = 1 - clamp(Math.abs(r.top + r.height / 2 - mid) / mid);
      li.style.setProperty('--grow', (1 + 0.14 * t * t).toFixed(3));
    }
  });
}

// hero on a touch screen: the prints, already a little fanned, open wider over the first half screen of scroll
const pile = document.querySelector('.sj-pile');
if (pile && !finePointer && !still) {
  onScroll.push(() => {
    const p = clamp(scrollY / (innerHeight * 0.45));
    pile.style.setProperty('--fan', (1 - Math.pow(1 - p, 2)).toFixed(3));
  });
}

// order: the fox's eyes follow the pointer
const fox = document.querySelector('[data-eyes]');
if (fox && finePointer && !still) {
  const eyes = [...fox.querySelectorAll('.peek-eye')];
  let x = 0, y = 0, look = 0;
  const turn = () => {
    look = 0;
    for (const eye of eyes) {
      const r = eye.getBoundingClientRect();
      const dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy) || 1, k = clamp(d / 240);
      eye.style.setProperty('--ex', (dx / d * k * 15).toFixed(2));
      eye.style.setProperty('--ey', (dy / d * k * 11).toFixed(2));
    }
  };
  addEventListener('pointermove', e => { x = e.clientX; y = e.clientY; if (!look) look = requestAnimationFrame(turn); }, { passive: true });
}

frame();

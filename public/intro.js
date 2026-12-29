// The opening (the client asked for it after atmos.earth, made our own way): "Aset Pix" fills the screen, holds,
// then moves back into its place in the hero, while the cream veil over the page fades. A click, a key or the
// wheel finishes it at once. The head line sets html.intro-on only without reduced motion and without a #hash,
// and takes it off after 4.5 s whatever happens here.
const root = document.documentElement;
const intro = document.querySelector('.intro');

// 'sj-open' tells the hero's film that the page is coming into view (hero.js)
const open = () => root.dispatchEvent(new Event('sj-open'));
const end = () => { root.classList.remove('intro-on'); intro?.remove(); open(); };

if (!intro || !root.classList.contains('intro-on')) {
  intro?.remove();
} else {
  const word = intro.querySelector('.intro__word');
  const veil = intro.querySelector('.intro__bg');
  const target = document.querySelector('.sj-word');
  const run = () => {
    if (!target || scrollY > 20) { end(); return; }
    // the words' own box (the paragraph itself runs the container's full width)
    const box = target.getBoundingClientRect();
    const range = document.createRange(); range.selectNodeContents(target);
    const t = range.getBoundingClientRect();
    const r = { left: t.left, width: t.width, top: box.top, height: box.height };
    Object.assign(word.style, {
      left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`,
      fontSize: getComputedStyle(target).fontSize,
    });
    const s = Math.min((innerWidth * 0.96) / r.width, (innerHeight * 0.9) / r.height);
    const dx = innerWidth / 2 - (r.left + r.width / 2), dy = innerHeight / 2 - (r.top + r.height / 2);
    const full = `translate(${dx}px, ${dy}px) scale(${s})`;
    const T = 2300;
    const move = word.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${s * 1.18})`, opacity: 0, filter: 'blur(14px)', easing: 'cubic-bezier(.2,.7,.2,1)' },
      { transform: full, opacity: 1, filter: 'blur(0px)', offset: 0.3 },
      { transform: full, offset: 0.48, easing: 'cubic-bezier(.75,0,.2,1)' },
      { transform: 'none', opacity: 1, filter: 'blur(0px)' },
    ], { duration: T, fill: 'forwards' });
    veil.animate([{ opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], { duration: T, fill: 'forwards' });
    setTimeout(open, T * .74);
    move.finished.then(end, end);
    const skip = () => { move.finish(); veil.getAnimations().forEach(a => a.finish()); };
    addEventListener('pointerdown', skip, { once: true });
    addEventListener('keydown', skip, { once: true });
    addEventListener('wheel', skip, { once: true, passive: true });
  };
  (document.fonts?.ready || Promise.resolve()).then(() => requestAnimationFrame(run));
}

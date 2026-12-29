// A film strip that bends and runs, with live video in its frames. Drawn on a 2D canvas: the flat strip (frames, dark
// base, light holes) is painted once per tick, then laid along a curve in thin slices, darker where it turns away.
//   film(canvas, { sources, path, height, speed })
//   sources: <video> and <img> elements; path(t, w, h): the middle line, t from 0 to 1; height(w, h): the strip's height
// shade: a second canvas under this one; the strip's soft shadow is drawn there once per layout, never per frame.
// shown: how much of the strip is out at the start, 0 to 1, counted from the path's end; reveal(to, ms) unrolls the rest,
// its roll at the tip (bare film, like the roll the big frame opens from); it takes over the speed of a move under way and
// ends at `pace` px a ms, so what follows can go on at that speed; ahead(): how many px are still rolled up; reach(y): how much must be out for the tip to be at that height.
// Returns { play, pause, running, lay, swap(i, element), reveal, reach }. It rests off screen, in a hidden tab, and stands still under reduced motion.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function film(canvas, { sources, path, height, speed = 46, twist = () => 0, hole = '#ffeedd', shade = null, shown = 1 }) {
  const ctx = canvas.getContext('2d');
  const H = 260, FW = 214, GAP = 16, BAR = 36, P = sources.length * (FW + GAP);
  const make = () => Object.assign(document.createElement('canvas'), { width: P + 12, height: H });   // 12 px more: the start again, so the join never shows
  const strip = make(), dark = make(), s = strip.getContext('2d'), d = dark.getContext('2d');
  const HOLE = 23;   // P is a whole number of holes: 230 px a frame, 10 holes

  d.fillStyle = '#0c0603'; d.fillRect(0, 0, P + 12, H);

  // everything that never changes (the base, its light edge, the holes) is painted once, with a window cut out for each
  // frame; a tick only lays the pictures down and this mask over them
  const mask = make(), m = mask.getContext('2d'), fh = H - BAR * 2, at = i => i * (FW + GAP) + GAP / 2;
  m.fillStyle = '#1b110b'; m.fillRect(0, 0, P + 12, H);
  m.fillStyle = 'rgb(255 196 140 / .10)'; m.fillRect(0, 0, P, 1.5); m.fillRect(0, H - 1.5, P, 1.5);
  m.fillStyle = hole;
  for (let x = HOLE / 2; x < P; x += HOLE) for (const y of [11, H - 11 - 15]) { m.beginPath(); m.roundRect(x - 6, y, 12, 15, 3); m.fill(); }
  m.globalCompositeOperation = 'destination-out';
  sources.forEach((_, i) => { m.beginPath(); m.roundRect(at(i), BAR, FW, fh, 7); m.fill(); });

  // bare film, for the roll: the base and the holes, no pictures
  const bare = make(), b = bare.getContext('2d'); b.fillStyle = '#1b110b'; b.fillRect(0, 0, P + 12, H); b.drawImage(mask, 0, 0);

  const paint = () => {
    s.fillStyle = '#35221a'; s.fillRect(0, 0, P + 12, H);
    sources.forEach((el, i) => {
      const w = el.videoWidth || el.naturalWidth, h = el.videoHeight || el.naturalHeight;
      if (!w || (el.tagName !== 'IMG' && el.readyState < 2)) return;
      const k = Math.max(FW / w, fh / h), sw = FW / k, sh = fh / k;
      s.drawImage(el, (w - sw) / 2, (h - sh) * (el.dataset.y ?? .35), sw, sh, at(i), BAR, FW, fh);
    });
    s.drawImage(mask, 0, 0);
    s.drawImage(strip, 0, 0, 12, H, P, 0, 12, H);
  };

  let W = 0, Hh = 0, pts = [], off = 0, last = 0, raf = 0, on = !still, seen = false;
  let out = shown, move = null;
  const tip = () => Math.min(pts.length - 1, Math.round((1 - out) * (pts.length - 1)));
  // the shadow: the strip's middle line stroked outside the picture, so only its blurred shadow falls inside
  const cast = () => {
    if (!shade || pts.length < 2) return;
    const k = move ? .25 : .5, c = shade.getContext('2d'), far = W * 3, from = tip();
    shade.width = Math.round(W * k); shade.height = Math.round(Hh * k);
    const h = height(W, Hh) * k;
    c.lineWidth = h * .9; c.lineJoin = 'round'; c.strokeStyle = '#000';
    c.shadowColor = 'rgb(80 34 8 / .42)'; c.shadowBlur = h * .2; c.shadowOffsetX = far; c.shadowOffsetY = h * .14;
    if (out <= 0) return;
    c.beginPath(); for (let i = from; i < pts.length; i++) c[i > from ? 'lineTo' : 'moveTo'](pts[i][0] * k - far, pts[i][1] * k); c.stroke();
  };
  const lay = () => {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 1.75);
    W = canvas.offsetWidth; Hh = canvas.offsetHeight;
    if (!W || !r) return;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(Hh * dpr); canvas.dpr = dpr;
    // the curve cut into equal lengths
    const raw = Array.from({ length: 601 }, (_, i) => path(i / 600, W, Hh)), step = Math.max(3, height(W, Hh) / 45);
    pts = []; let run = 0, want = 0;
    for (let i = 1; i < raw.length; i++) {
      const [x0, y0] = raw[i - 1], [x1, y1] = raw[i], l = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
      while (want <= run + l) { const k = (want - run) / l; pts.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, a, (i - 1 + k) / 600]); want += step; }
      run += l;
    }
    pts.step = step; cast();
  };
  const draw = () => {
    const h = height(W, Hh), k = H / h, st = pts.step, dpr = canvas.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (out <= 0) return;
    const from = tip();
    for (let i = from; i < pts.length; i++) {
      const [x, y, a, t] = pts[i], tw = twist(t), hh = h * Math.cos(tw);
      // on a bend the slices spread apart at the outer edge: each is drawn wide enough to reach the next
      const turn = i + 1 < pts.length ? Math.abs(Math.atan2(Math.sin(pts[i + 1][2] - a), Math.cos(pts[i + 1][2] - a))) : 0;
      const c = Math.cos(a) * dpr, n = Math.sin(a) * dpr;
      ctx.setTransform(c, n, -n, c, x * dpr, y * dpr);
      let sx = ((i * st - off) * k) % P; if (sx < 0) sx += P;
      const sw = Math.min((st + 1.2 + turn * hh * .6) * k, P + 12 - sx), dw = sw / k;
      ctx.drawImage(strip, sx, 0, sw, H, 0, -hh / 2, dw, hh);
      const shade = Math.min(.62, Math.abs(Math.sin(tw)) * .8 + Math.max(0, Math.sin(a)) * .35);
      if (shade > .02) { ctx.globalAlpha = shade; ctx.drawImage(dark, sx, 0, sw, H, 0, -hh / 2, dw, hh); ctx.globalAlpha = 1; }
    }
    // the roll at the tip, seen from the side: thinner as the strip runs off it
    if (out < 1) {
      const [x, y, a] = pts[from], r = h * (.13 + .15 * Math.sqrt(1 - out)), n = 16, c = Math.cos(a) * dpr, v = Math.sin(a) * dpr;
      ctx.setTransform(c, v, -v, c, x * dpr, y * dpr);
      for (let j = 0; j < n; j++) {
        const t0 = -Math.PI / 2 + Math.PI * j / n, t1 = t0 + Math.PI / n, x0 = Math.sin(t0) * r - r * .4, dw = Math.sin(t1) * r - r * .4 - x0 + .7;
        const sx = (((from * st - off - t0 * r) * k * 1.0) % P + P) % P, sw = Math.max(1, Math.min((t1 - t0) * r * k, P + 12 - sx));
        ctx.drawImage(bare, sx, 0, sw, H, x0, -h * .515, dw, h * 1.03);
      }
      // round, with the light on it: the same light as on the big frame's roll
      const g = ctx.createLinearGradient(-r * 1.4, 0, r * .6, 0);
      [[0, 'rgb(10 5 2 / .8)'], [.5, 'rgb(10 5 2 / .1)'], [.7, 'rgb(255 217 168 / .2)'], [1, 'rgb(10 5 2 / .5)']].forEach(s => g.addColorStop(...s));
      ctx.fillStyle = g; ctx.fillRect(-r * 1.4, -h * .515, r * 2 + .7, h * 1.03);
    }
  };
  let painted = 0;
  const tick = now => {
    raf = 0;
    // 30 pictures a second are enough for a strip this slow
    if (!move && on && seen && now - last < 30) { raf = requestAnimationFrame(tick); return; }
    const real = now - last, dt = Math.min(60, real); last = now;
    if (on) off += speed * dt / 1000;
    if (move) {
      move.t += Math.min(250, real); const k = Math.min(1, move.t / move.ms), m = move;
      const e = m.v0 * k + (3 - 2 * m.v0 - m.v1) * k * k + (m.v0 + m.v1 - 2) * k ** 3, was = out;
      out = m.from + (m.to - m.from) * e;
      m.speed = (out - was) / Math.max(1, Math.min(250, real));
      if (k === 1) move = null;
      cast(); if (k === 1) m.done();
    }
    if (now - painted > 40 || !on) { paint(); painted = now; }   // the reels run at 24 frames a second
    draw();
    if (on && seen && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const go = () => {
    const run = on && seen && !document.hidden;
    sources.filter(e => e.tagName === 'VIDEO').forEach(v => run ? v.play().catch(() => {}) : v.pause());
    if (!raf && W) { last = performance.now() - 34; raf = requestAnimationFrame(tick); }
  };
  new IntersectionObserver(e => { seen = e[0].isIntersecting; go(); }).observe(canvas);
  // a new size empties the canvas: it is drawn again at once, or the strip would blink
  const relay = () => { lay(); if (W) { paint(); draw(); } painted = 0; go(); };
  new ResizeObserver(relay).observe(canvas);
  document.addEventListener('visibilitychange', go);
  sources.forEach(e => e.addEventListener(e.tagName === 'IMG' ? 'load' : 'loadeddata', go));
  return { play() { on = true; go(); }, pause() { on = false; go(); }, get running() { return on; }, lay: relay, swap(i, el) { sources[i] = el; go(); },
    reach(y) { let i = pts.length - 1; while (i > 0 && pts[i][1] < y) i--; return pts.length ? 1 - i / (pts.length - 1) : 1; },
    ahead: () => (1 - out) * Math.max(0, pts.length - 1) * (pts.step || 0),
    reveal(to, ms, pace = 0) {
      if (to <= out) return Promise.resolve();
      if (still || !on || !ms) { out = to; move = null; relay(); return Promise.resolve(); }
      const all = (to - out) * Math.max(1, pts.length - 1) * pts.step, v = x => Math.min(2.4, Math.max(0, x));
      return new Promise(done => { move = { from: out, to, ms, t: 0, done, v0: v((move?.speed || 0) * ms / (to - out)), v1: v(pace * ms / all) }; go(); });
    } };
}

/** A smooth path through a few points given as shares of the canvas: [[x, y], …]. */
export function through(points) {
  const p = [points[0], ...points, points.at(-1)], n = points.length - 1;
  return (t, w, h) => {
    const u = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(u), f = u - i, [a, b, c, d] = p.slice(i, i + 4);
    const m = j => .5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f ** 3);
    return [m(0) * w, m(1) * h];
  };
}

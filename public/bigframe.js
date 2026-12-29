// The big film frame of the course block: the falling strip opens into it. One picture on a bent, waving piece of film,
// drawn on a 2D canvas in thin upright slices, with real holes. Used by hero.js only.
//   bigFrame(box, { img, side }) -> { ready, corner(), from(spot), pace(ms), play(ms), show(), lay() }
//   box: the picture's own element (its <img> stays in the page for readers and as the fallback); side: the frame before.
// from({ x, y, h }): where its roll starts, in the box: the left edge, the middle, the height. That is the end of the falling
// strip, so the strip's own roll goes on and opens into the picture. Without a strip it rolls in from the screen's left edge.
// play() unrolls it; pace(ms): the speed it starts with, px a ms; show() has it there at once.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export function bigFrame(box, { img, side }) {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'sj-big-film' });
  canvas.setAttribute('aria-hidden', 'true');
  box.append(canvas); box.classList.add('is-film');
  const ctx = canvas.getContext('2d', { willReadFrequently: false });
  let g = null, tex = null, base = null, p = 0, raf = 0, photo = null, spot = null;

  const TAIL = .3;   // how much of the length comes round behind the right edge

  // the flat film, painted once per layout: base, pictures, edge print, holes cut right through
  const flat = () => {
    const S = g.S, h = g.h * S, w = Math.ceil(g.len * (1 + TAIL) * S), bar = h * .125;
    const make = () => Object.assign(document.createElement('canvas'), { width: w, height: Math.ceil(h) });
    const cut = c => {
      const pitch = h * .066, hw = pitch * .52, hh = h * .05;
      c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
      for (let x = pitch * .3; x < w; x += pitch) for (const y of [bar * .5, h - bar * .5 - hh * .72]) { c.beginPath(); c.roundRect(x, y - (y < h / 2 ? hh * .28 : 0), hw, hh, hh * .24); c.fill(); }
      c.globalCompositeOperation = 'source-over';
    };
    const ground = c => { c.fillStyle = '#1b110b'; c.fillRect(0, 0, w, h); };
    const picture = (el, x, wd, py) => {
      const iw = el?.naturalWidth, ih = el?.naturalHeight, y = bar, ht = h - bar * 2;
      c.save(); c.beginPath(); c.roundRect(x, y, wd, ht, h * .018); c.clip();
      c.fillStyle = '#3a2317'; c.fillRect(x, y, wd, ht);
      if (iw) { const k = Math.max(wd / iw, ht / ih), sw = wd / k, sh = ht / k; c.drawImage(el, (iw - sw) / 2, (ih - sh) * py, sw, sh, x, y, wd, ht); }
      c.restore();
    };
    const L = g.len * S;
    base = make(); const b = base.getContext('2d'); ground(b); cut(b);
    tex = make(); const c = tex.getContext('2d'); ground(c);
    picture(side, -L * .5, L * .585, .4); picture(photo, L * .102, L * .868, .5); picture(side, L * .988, L * .6, .4);
    // the name along the edge, where film has its print
    c.fillStyle = '#d98a45'; c.font = `600 ${h * .021}px Onest, sans-serif`; c.textBaseline = 'middle';
    for (const [x, y] of [[.2, .017], [.62, .017], [.36, .984], [.8, .984]]) c.fillText('ASETPIX', L * x, h * y);
    cut(c);
  };

  // where every point of the film's length lies on the screen
  let laid = '';
  const lay = () => {
    const w = box.offsetWidth, H = box.offsetHeight;
    if (!w || !H) return;
    // the same measures again: nothing to paint anew
    const now = [w, H, innerWidth, devicePixelRatio, box.getBoundingClientRect().left, !!spot, side?.complete].join();
    if (now === laid) return; laid = now;
    const wide = innerWidth >= 900, left = wide ? w * .1 : 10, W = w + left + (wide ? 0 : 6), A = W * .034;
    const h = Math.min(H - A * 2 - W * .05, W * .84), S = Math.min(devicePixelRatio || 1, 2) * (W > 1100 ? .75 : 1);
    // the turn of the film: it comes round from behind on the left and goes back on the right
    const turn = q => q < .1 ? 1.25 * (1 - q / .1) ** 1.4 : q > .86 ? 1.5 * ((q - .86) / .14) ** 1.7 : 0;
    const N = 280, xs = [0]; for (let i = 1; i <= N; i++) xs.push(xs[i - 1] + Math.cos(turn((i - .5) / N)));
    const len = W * N / xs[N], pts = xs.map((x, i) => { const u = x / xs[N]; return { u, x: u * W, turn: turn(i / N), y: A * (1 + Math.cos(Math.PI * clamp((u - .12) / .74, -.16, 1.19))), lean: u < .24 ? h * .07 * (1 - u / .24) ** 2 : 0 }; });
    const pad = 30, edge = Math.max(0, box.getBoundingClientRect().left - left), padL = spot ? pad : Math.max(pad, Math.min(edge, 400));
    g = { W, h, A, S, len, N, pts, left, pad, padL, edge, w: W + pad + padL, H: h + A * 2 + W * .05 + pad * 2 };
    Object.assign(canvas.style, { left: `${-left - padL}px`, top: `${-pad}px`, width: `${g.w}px`, height: `${g.H}px` });
    canvas.width = Math.round(g.w * S); canvas.height = Math.round(g.H * S);
    flat(); draw(); soon();
  };

  // one upright slice of the film, its top left at x, y; it reaches a little under the next one, at the same scale
  const slice = (src, sx, sw, x, y, slope, lean, dw, h) => {
    const S = g.S, wide = dw + .8; ctx.setTransform(S, slope * S, lean / h * S, S, (x + g.padL) * S, (y + g.pad) * S);
    sw = Math.min(sw * Math.min(4, wide / Math.max(dw, .01)), src.width - sx);
    if (sw > 0) ctx.drawImage(src, sx, 0, sw, src.height, 0, 0, wide, h);
  };
  // light and shadow over what is drawn already (never in the holes): stops are [share of the width, colour]
  const wash = (stops, w, x = 0) => {
    const S = g.S, m = ctx.createLinearGradient(x, 0, x + w, 0);
    stops.forEach(([at, c]) => m.addColorStop(clamp(at), c));
    ctx.setTransform(S, 0, 0, S, g.padL * S, g.pad * S); ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = m;
    ctx.fillRect(-g.padL, -g.pad, x + w + g.padL, g.H); ctx.globalCompositeOperation = 'source-over';
  };
  const DARK = v => `rgb(10 5 2 / ${v})`, LIT = v => `rgb(255 217 168 / ${v})`;

  // the roll's first place: the end of the strip, or just off the screen's left edge
  const start = () => {
    const { h, pts, left, edge, W } = g;   // the left edge, the middle, the size
    return spot ? { s: spot.h / h, x: spot.x + left, y: spot.y } : { s: .62, x: -edge - W * .14, y: pts[0].y + h / 2 };
  };

  const draw = () => {
    if (!g || !tex) return;
    const { W, h, S, len, N, pts } = g, dl = len / N;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (p <= 0) return;
    // it leaves the strip at the strip's own place and size, and opens to its full size as it runs
    // size. The roll's side grows first, the strip's side later: the film widens like something that comes nearer
    const o = start(), soft = t => t * t * (3 - 2 * t), late = soft(clamp((p - .16) / .56)), soon = soft(clamp(p / .5));
    const front = Math.round(N * clamp(p / .82)), back = clamp((p - .82) / .18);
    const s0 = o.s + (1 - o.s) * late, s1 = o.s + (1 - o.s) * soon, ox = o.x * (1 - late), y0 = pts[0].y + h / 2, mid = o.y + (y0 - o.y) * late;
    const SC = [], X = [], Y = [];
    for (let i = 0; i <= front; i++) {
      SC[i] = s0 + (s1 - s0) * soft(front ? i / front : 0);
      X[i] = i ? X[i - 1] + (pts[i].x - pts[i - 1].x) * (SC[i] + SC[i - 1]) / 2 : ox;
      Y[i] = mid + (pts[i].y + h / 2 - y0) * SC[i] - h / 2 * SC[i];   // the top edge
    }
    const span = front ? (X[front] - ox) / pts[front].u : W;   // the whole width, as wide as it would be at this size
    // the end of the film, back behind the right edge and lower
    if (back > 0) {
      const E = pts[N], T = W * .34, D = W * .075, n = 110;
      const px = f => E.x - 1 - T * (1 - Math.cos(f * Math.PI / 2)), py = f => E.y + D * Math.sin(f * Math.PI / 2);
      for (let i = n - 1; i >= 0; i--) {
        const f0 = i / n * back, f1 = (i + 1) / n * back, dw = Math.max(.02, px(f0) - px(f1));
        slice(base, (len + (1 - f1) * len * TAIL) * S, (f1 - f0) * len * TAIL * S, px(f1), py(f1), clamp((py(f0) - py(f1)) / dw, -3, 0), 0, dw, h);
      }
      wash([[0, DARK(.1)], [.7, DARK(.12)], [1, DARK(.6)]], W);
    }
    for (let i = 0; i < front; i++) {
      const dx = Math.max(.01, X[i + 1] - X[i]);
      slice(tex, i * dl * S, dl * S, X[i], Y[i], clamp((Y[i + 1] - Y[i]) / dx, -1, 1), pts[i].lean * late * SC[i], dx, h * SC[i]);
    }
    // darker where it turns away, a soft light on the bends
    const k = late;   // the left edge lies flat at first: there it is still the strip
    wash([[0, DARK(.66 * k)], [.045, DARK(.4 * k)], [.1, DARK(.2 * k)], [.15, DARK(0)], [.86, DARK(0)], [.95, DARK(.16)], [.985, DARK(.45)], [1, DARK(.7)]], span, ox);
    wash([[.12, LIT(0)], [.2, LIT(.13)], [.28, LIT(0)], [.82, LIT(0)], [.89, LIT(.1)], [.95, LIT(0)]], span, ox);
    // the light that catches on the edges at the bends
    ctx.setTransform(S, 0, 0, S, g.padL * S, g.pad * S);
    if (front > 2) for (const low of [0, 1]) {
      const m = ctx.createLinearGradient(ox, 0, ox + span, 0), at = low ? [.16, .62] : [.24, .84];
      m.addColorStop(0, 'rgb(255 190 90 / .12)'); m.addColorStop(at[0], 'rgb(255 214 130 / .95)'); m.addColorStop((at[0] + at[1]) / 2, 'rgb(255 180 90 / .1)'); m.addColorStop(at[1], 'rgb(255 222 150 / .95)'); m.addColorStop(1, 'rgb(255 180 90 / .1)');
      ctx.strokeStyle = m; ctx.lineWidth = 1.6;
      ctx.beginPath(); for (let i = 0; i <= front; i += 2) ctx[i ? 'lineTo' : 'moveTo'](X[i] + low * pts[i].lean * late * SC[i], Y[i] + low * h * SC[i]); ctx.stroke();
    }
    // the roll it runs off, until it is all laid out
    const left = 1 - clamp(p / .9);
    if (left > 0) {
      const e = pts[front], s = SC[front], ex = X[front], ey = Y[front], r = W * (.02 + .055 * Math.sqrt(left)) * s, n = 26, spin = front * dl;
      for (let i = 0; i < n; i++) {
        const t0 = -Math.PI / 2 + Math.PI * i / n, t1 = t0 + Math.PI / n, x0 = Math.sin(t0) * r, x1 = Math.sin(t1) * r;
        const sx = ((spin + (t0 + 2) * r) % len) * S;
        slice(base, sx, (t1 - t0) * r * S, ex + x0 + r * .5, ey - h * s * .012, 0, e.lean * late * s, x1 - x0, h * s * 1.024);
      }
      const c = ex + r * .5, y = ey - h * s * .012, m = ctx.createLinearGradient(c - r, 0, c + r, 0);
      m.addColorStop(0, DARK(.5)); m.addColorStop(.3, LIT(.2)); m.addColorStop(.5, DARK(.1)); m.addColorStop(1, DARK(.8));
      ctx.setTransform(S, 0, 0, S, g.padL * S, g.pad * S); ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = m;
      ctx.fillRect(c - r, y, r * 2 + e.lean, h * s * 1.024); ctx.globalCompositeOperation = 'source-over';
    }
  };

  const POW = 2.3;
  const play = (ms = 1900) => new Promise(done => {
    if (p >= 1) { done(); return; }
    // the first picture is drawn at once: the strip has just put its own roll away
    let t = 0, last = performance.now(); cancelAnimationFrame(raf); p = .001; draw();
    const step = now => {
      t += clamp(now - last, 0, 250); last = Math.max(last, now);
      const k = clamp(t / ms); p = k < 1 ? .001 + .999 * (1 - (1 - k) ** POW) : 1;
      draw();
      if (k < 1) raf = requestAnimationFrame(step); else done();
    };
    raf = requestAnimationFrame(step);
  });

  // a plain copy of the file the browser picked: the page's own image counts its size in screen points, not in its pixels
  let ok; const ready = new Promise(r => { ok = r; });
  // hidden passes before the show, after every new painting of the film, so the first real one does not stutter
  // (each is read back, or the browser would put the work off); one at a time, so the opening is not held up
  const PASS = [.001, .02, .3, .6, .9, 1];
  let due = 0;
  function warm(i = 0) {
    if (p > 0) { if (!i) draw(); return; }
    p = PASS[i]; draw(); ctx.getImageData(0, 0, 1, 1); p = 0; draw();
    if (PASS[i + 1]) due = setTimeout(warm, 50, i + 1);
  }
  function soon() { clearTimeout(due); due = setTimeout(warm, 60); }
  const pick = () => { if (!img.currentSrc) { ok(); return; } const c = new Image(); c.src = img.currentSrc; c.decode().then(() => { photo = c; if (g) { flat(); clearTimeout(due); warm(); } ok(); }, ok); };
  img.complete ? pick() : img.addEventListener('load', pick, { once: true });
  let wait = 0;
  new ResizeObserver(() => { cancelAnimationFrame(wait); wait = requestAnimationFrame(lay); }).observe(box);
  if (side && !side.complete) side.addEventListener('load', lay, { once: true });
  lay();
  return { ready, play, lay, show() { p = 1; draw(); }, corner: () => g ? { x: -g.left, y: g.pts[0].y, h: g.h } : { x: 0, y: 0, h: 0 },
    from(at) { const was = !spot; spot = at; if (was !== !at) lay(); }, pace: (ms = 1900) => g ? g.W * start().s * POW / .82 / ms : 0 };
}

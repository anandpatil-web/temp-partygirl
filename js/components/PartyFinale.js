import { ShimmerField } from '../engine/ShimmerField.js';

/**
 * PartyFinale — the party end of the shop section.
 *
 *  · a horizontal polaroid carousel (scroll-snap, Previous / Next, 01 / 10)
 *    over a softly glinting mosaic-tile wall
 *  · the finale: a mirror ball lowers in on its string as you arrive, turning,
 *    throwing specks of light across the room over the black shimmer
 *
 * Canvases only animate while they are on screen.
 */
export class PartyFinale {
  constructor(root) {
    this.root = root;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.carousel(root.querySelector('.party'));
    this.studio(root.querySelector('.studio'));
    this.mosaic = new Mosaic(root.querySelector('.party__mosaic'));
    const fin = root.querySelector('.ballroom');
    this.finale = fin;
    this.shimmer = new ShimmerField(fin, { className: 'ball__shimmer', band: 1.1, intensity: 0.8 });
    fin.prepend(this.shimmer.canvas);
    this.ball = new MirrorBall(fin.querySelector('.ball__mirror'));
    this.lights = new Specks(fin.querySelector('.ball__lights'), this.ball);

    // animate only what is visible
    this.on = { party: false, ballroom: false };
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      this.on[e.target.classList.contains('party') ? 'party' : 'ballroom'] = e.isIntersecting;
      if (e.target.classList.contains('ballroom')) this.shimmer.set(e.isIntersecting, 1);
    }), { rootMargin: '10% 0px' });
    io.observe(root.querySelector('.party'));
    io.observe(fin);
    const loop = (now) => {
      if (this.on.party) this.mosaic.tick(now);
      if (this.on.ballroom) { this.ball.tick(now); this.lights.tick(now); this.shimmer.tick(now); }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    addEventListener('resize', () => { this.mosaic.resize(); this.lights.resize(); this.ball.resize(); });
  }

  carousel(sec) {
    const track = sec.querySelector('.party__track');
    const items = [...track.children];
    const count = sec.querySelector('.party__count b');
    const btns = sec.querySelectorAll('[data-step]');
    let idx = 0;
    const at = () => {
      const mid = track.scrollLeft + track.clientWidth * 0.5;
      let best = 0, bd = 1e9;
      items.forEach((li, i) => { const c = li.offsetLeft + li.offsetWidth / 2; const d = Math.abs(c - mid); if (d < bd) { bd = d; best = i; } });
      return best;
    };
    const update = () => {
      idx = at();
      count.textContent = String(idx + 1).padStart(2, '0');
      items.forEach((li, i) => li.classList.toggle('is-current', i === idx));
      btns[0].disabled = idx === 0;
      btns[1].disabled = idx === items.length - 1;
    };
    const go = (i) => {
      const li = items[Math.max(0, Math.min(items.length - 1, i))];
      track.scrollTo({ left: li.offsetLeft - (track.clientWidth - li.offsetWidth) / 2, behavior: this.reduced ? 'auto' : 'smooth' });
    };
    btns.forEach((b) => b.addEventListener('click', () => go(idx + Number(b.dataset.step))));
    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(idx + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx - 1); }
    });
    let raf = 0;
    track.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); }, { passive: true });
    update();
  }

  /** Look Studio picker: choosing a piece swaps the lens and points the button at that piece's try-on. */
  studio(sec) {
    if (!sec) return;
    const lensImg = sec.querySelector('.studio__piece');
    const mode = sec.querySelector('.studio__mode');
    const go = sec.querySelector('.studio__go');
    sec.querySelectorAll('.studio__pick').forEach((b) => b.addEventListener('click', () => {
      sec.querySelectorAll('.studio__pick').forEach((x) => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      lensImg.classList.remove('is-in'); void lensImg.offsetWidth;
      lensImg.src = b.dataset.img;
      lensImg.classList.add('is-in');
      mode.textContent = `${b.dataset.surface === 'hand' ? 'Hand' : 'Face'} try-on`;
      go.href = b.dataset.url;
      go.textContent = `Try on ${b.dataset.name}`;
    }));
  }

  /** The ball lowers in on its string as the finale arrives; the copy settles under it. */
  animate(gsap, ScrollTrigger) {
    const fin = this.finale;
    const ball = fin.querySelector('.ball__ball');
    if (this.reduced) return;
    gsap.fromTo(ball, { yPercent: -150 }, {
      yPercent: 0, ease: 'none',
      scrollTrigger: { trigger: fin, start: 'top 95%', end: 'top top', scrub: 0.6 },
    });
    gsap.fromTo(fin.querySelectorAll('.ball__copy h3 > span, .ball__ctas'), { autoAlpha: 0, y: 40 }, {
      autoAlpha: 1, y: 0, stagger: 0.12, duration: 1.2, ease: 'power3.out',
      scrollTrigger: { trigger: fin, start: 'top 45%', toggleActions: 'play none none reverse' },
    });
    gsap.fromTo(fin.querySelector('.ball__floor'), { autoAlpha: 0 }, {
      autoAlpha: 1, ease: 'none',
      scrollTrigger: { trigger: fin, start: 'top 60%', end: 'top 10%', scrub: true },
    });
    ScrollTrigger.refresh();
  }
}

/** A wall of small mirror tiles in warm greys; a few catch the light at a time. */
class Mosaic {
  constructor(canvas) { this.c = canvas; this.ctx = canvas.getContext('2d'); this.last = 0; this.resize(); }
  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = this.c.clientWidth || innerWidth, h = this.c.clientHeight || innerHeight;
    this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr);
    this.dpr = dpr; this.w = w; this.h = h;
    const s = w < 700 ? 13 : 16;
    this.s = s;
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    this.tiles = [];
    for (let y = 0; y < h + s; y += s) for (let x = 0; x < w + s; x += s) {
      this.tiles.push({ x: x + (rnd() - 0.5) * 1.5, y: y + (rnd() - 0.5) * 1.5, b: 0.16 + Math.pow(rnd(), 1.8) * 0.5, sp: 0.3 + rnd() * 1.4, ph: rnd() * 6.28, warm: rnd() });
    }
  }
  tick(now) {
    if (now - this.last < 45) return;
    this.last = now;
    const { ctx, s } = this;
    const t = now / 1000;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#040404';
    ctx.fillRect(0, 0, this.w, this.h);
    // a slow diagonal sweep of light across the wall
    const sweep = ((t * 0.08) % 1.6) - 0.3;
    for (const p of this.tiles) {
      const d = Math.abs((p.x / this.w + p.y / this.h) * 0.5 - sweep);
      const glint = Math.max(0, 1 - d * 9) * 0.55;
      const tw = 0.5 + 0.5 * Math.sin(t * p.sp + p.ph);
      const v = Math.min(1, p.b * (0.55 + 0.45 * tw) + glint * p.b * 2.2);
      // silver to graphite
      const k = Math.round(34 + v * (p.warm > 0.5 ? 175 : 150));
      const r = k, g = k, b = Math.min(255, k + 3);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(p.x + 0.8, p.y + 0.8, s - 1.6, s - 1.6);
    }
    // keep the wall low-key behind the photos
    const fade = ctx.createLinearGradient(0, 0, 0, this.h);
    fade.addColorStop(0, 'rgba(4,4,4,.82)'); fade.addColorStop(0.35, 'rgba(4,4,4,.35)');
    fade.addColorStop(0.7, 'rgba(4,4,4,.35)'); fade.addColorStop(1, 'rgba(4,4,4,.9)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, this.w, this.h);
  }
}

/** A turning mirror ball: rows of facets lit from the upper left, the odd one flashing white. */
class MirrorBall {
  constructor(canvas) { this.c = canvas; this.ctx = canvas.getContext('2d'); this.rot = 0; this.prev = 0; this.resize(); }
  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const size = this.c.clientWidth || 260;
    this.c.width = this.c.height = Math.round(size * dpr);
    this.size = size; this.dpr = dpr;
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    this.rows = 22;
    this.facets = [];
    for (let i = 0; i < this.rows; i++) {
      const lat0 = -Math.PI / 2 + (i / this.rows) * Math.PI, lat1 = lat0 + Math.PI / this.rows;
      const n = Math.max(6, Math.round(44 * Math.cos((lat0 + lat1) / 2)));
      for (let j = 0; j < n; j++) this.facets.push({ lat0, lat1, lon0: (j / n) * Math.PI * 2, lon1: ((j + 1) / n) * Math.PI * 2, tint: rnd(), spark: rnd() });
    }
  }
  tick(now) {
    const dt = Math.min(0.05, (now - (this.prev || now)) / 1000);
    this.prev = now;
    this.rot += dt * 0.35;
    const { ctx, size } = this;
    const R = size * 0.46, cx = size / 2, cy = size / 2;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    // the body of the ball
    const body = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
    body.addColorStop(0, '#555555'); body.addColorStop(1, '#0b0b0b');
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.fill();
    const L = [-0.45, -0.55, 0.7]; // light direction (towards viewer, upper left)
    const P = (lat, lon) => {
      const x = Math.cos(lat) * Math.sin(lon + this.rot), y = Math.sin(lat), z = Math.cos(lat) * Math.cos(lon + this.rot);
      return [cx + x * R, cy + y * R, x, y, z];
    };
    const t = now / 1000;
    for (const f of this.facets) {
      const mlat = (f.lat0 + f.lat1) / 2, mlon = (f.lon0 + f.lon1) / 2;
      const c = P(mlat, mlon);
      if (c[4] <= 0.02) continue; // back side
      const g = 0.012; // grout between tiles
      const a = P(f.lat0 + g, f.lon0 + g), b = P(f.lat0 + g, f.lon1 - g), d = P(f.lat1 - g, f.lon1 - g), e = P(f.lat1 - g, f.lon0 + g);
      const lam = Math.max(0, c[2] * L[0] + c[3] * L[1] + c[4] * L[2]);
      const flash = Math.pow(Math.max(0, Math.sin(t * 2.2 + f.spark * 40 + mlon * 3)), 40) * (f.spark > 0.82 ? 1 : 0);
      let v = 0.12 + lam * 0.75 * (0.6 + 0.4 * f.tint) + flash;
      v *= 0.55 + 0.45 * c[4]; // darker towards the rim
      v = Math.min(1, v);
      const r = Math.round(38 + v * 217), gg = r, bb = Math.min(255, r + 4);
      ctx.fillStyle = `rgb(${r},${gg},${bb})`;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(d[0], d[1]); ctx.lineTo(e[0], e[1]); ctx.closePath(); ctx.fill();
    }
    // a soft bloom where the light lands
    const bloom = ctx.createRadialGradient(cx - R * 0.38, cy - R * 0.42, 0, cx - R * 0.38, cy - R * 0.42, R * 0.6);
    bloom.addColorStop(0, 'rgba(255,255,255,.32)'); bloom.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = bloom;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.fill();
  }
}

/** Specks of light the ball throws across the room, drifting as it turns. */
class Specks {
  constructor(canvas, ball) { this.c = canvas; this.ctx = canvas.getContext('2d'); this.ball = ball; this.last = 0; this.resize(); }
  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = this.c.clientWidth || innerWidth, h = this.c.clientHeight || innerHeight;
    this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr);
    this.dpr = dpr; this.w = w; this.h = h;
    let seed = 5;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    this.sp = Array.from({ length: w < 700 ? 46 : 80 }, () => ({ lon: rnd() * 6.28, y: 0.08 + rnd() * 0.84, r: 1.2 + rnd() * 2.6, a: 0.35 + rnd() * 0.65, ph: rnd() * 6.28 }));
  }
  tick(now) {
    if (now - this.last < 33) return;
    this.last = now;
    const { ctx, w, h } = this;
    const t = now / 1000;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    for (const s of this.sp) {
      const ang = s.lon + this.ball.rot;
      const z = Math.cos(ang);
      if (z < -0.2) continue;
      const x = w * (0.5 + Math.sin(ang) * 0.62);
      const a = s.a * Math.min(1, (z + 0.2) * 1.4) * (0.7 + 0.3 * Math.sin(t * 3 + s.ph));
      const g = ctx.createRadialGradient(x, s.y * h, 0, x, s.y * h, s.r * 4);
      g.addColorStop(0, `rgba(255,255,255,${a.toFixed(3)})`); g.addColorStop(0.3, `rgba(225,225,225,${(a * 0.45).toFixed(3)})`); g.addColorStop(1, 'rgba(225,225,225,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, s.y * h, s.r * 4, 0, 6.2832); ctx.fill();
    }
  }
}

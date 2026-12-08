/**
 * ShimmerField — the Disco Diva "black shimmer": a dot-matrix of tiny lights
 * on pure black, like a mirrorball's reflections on a wall. Grey-to-white dots
 * on an even grid, brightest through the middle band and fading to black at
 * the top and bottom; each dot twinkles on its own slow phase.
 *
 * Canvas 2D, throttled to ~30 fps, and it only animates while visible.
 */
export class ShimmerField {
  constructor(container, { spacing = 19, radius = 1.9, band = 0.62, intensity = 1, className = '' } = {}) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = `shimmer ${className}`;
    this.canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    Object.assign(this, { spacing, radius, band, intensity });
    this.visible = false;
    this.last = 0;
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.dpr = dpr;
    // one seeded value per dot: base brightness, twinkle speed and phase
    const cols = Math.ceil(w / this.spacing) + 1;
    const rows = Math.ceil(h / this.spacing) + 1;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    this.dots = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * this.spacing + (r % 2 ? 0 : 0);
        const y = r * this.spacing;
        // vertical band mask, softly irregular so the field looks like scattered light, not a gradient
        const v = 1 - Math.abs((y / h) - 0.5) / (this.band / 2 + 0.0001);
        const mask = Math.max(0, Math.min(1, v * 1.15)) * (0.55 + 0.45 * rnd());
        if (mask < 0.04) continue;
        this.dots.push({ x, y, base: mask * (0.12 + 0.55 * Math.pow(rnd(), 2.2)), sp: 0.4 + rnd() * 1.6, ph: rnd() * 6.283, hot: rnd() > 0.965 });
      }
    }
    this.drawn = false;
  }

  /** Show / hide (with the CSS opacity transition) and animate only while shown. */
  set(on, level = 1) {
    this.canvas.style.opacity = on ? String(level) : '0';
    this.visible = on;
  }

  tick(now = performance.now()) {
    if (!this.visible) return;
    if (now - this.last < 33) return; // ~30 fps is plenty for a twinkle
    this.last = now;
    const { ctx, dpr } = this;
    const t = now / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (const d of this.dots) {
      const tw = 0.5 + 0.5 * Math.sin(t * d.sp + d.ph);
      let a = d.base * (0.35 + 0.65 * tw) * this.intensity;
      if (d.hot) a = Math.min(1, a + 0.45 * Math.pow(tw, 6)); // the odd dot catches the ball
      if (a < 0.02) continue;
      const g = Math.round(150 + 105 * Math.min(1, a * 1.4));
      ctx.fillStyle = `rgba(${g},${g},${g},${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, this.radius * (0.75 + 0.35 * tw), 0, 6.2832);
      ctx.fill();
    }
  }
}

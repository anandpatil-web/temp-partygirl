/**
 * LoopRenderer — dance clips that play forward naturally while their layer is
 * live (they are performance, not scrubbed frames). One <video> per clip,
 * preloaded; only the live one plays.
 */
export class LoopRenderer {
  constructor(stage, layers) {
    this.videos = new Map();
    for (const l of layers) {
      if (this.videos.has(l.src)) continue;
      const v = document.createElement('video');
      v.className = 'loop';
      v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
      v.setAttribute('playsinline', '');
      v.setAttribute('aria-hidden', 'true');
      v.src = l.src;
      stage.appendChild(v);
      this.videos.set(l.src, v);
    }
    this.active = null;
    this.frozen = false;
  }

  update(layer) {
    const next = layer ? this.videos.get(layer.src) : null;
    if (next !== this.active) {
      if (this.active) { this.active.pause(); this.active.style.opacity = '0'; }
      if (next) { next.style.opacity = '1'; if (!this.frozen) next.play().catch(() => {}); }
      this.active = next;
    }
  }

  freeze() { this.frozen = true; this.active?.pause(); }
  unfreeze() { this.frozen = false; this.active?.play().catch(() => {}); }
}

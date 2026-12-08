import { clamp } from '../lib/geometry.js';

/**
 * FrameScrubber — the same contract as ScrollVideo, but the picture is a numbered
 * image sequence drawn to a <canvas>. Phones seek <video> slowly (a hundred ms or
 * more per seek), which is what makes scroll-scrubbing look jittery there; drawing
 * an already-decoded frame is instant, so every scroll step lands exactly.
 *
 * All frames are fetched once (as compressed blobs); only a small window of
 * decoded bitmaps around the playhead is kept, so memory stays low.
 */
export class FrameScrubber {
  constructor(container, video, { startAt = 0 } = {}) {
    const f = video.frames;
    this.cfg = video;
    this.fps = f.fps || 25;
    this.count = f.count;
    this.url = (i) => `${f.dir}${String(i + 1).padStart(4, '0')}.${f.ext}`;
    this.duration = this.count / this.fps;
    this.target = this.current = this.presentedTime = startAt;
    this.frozen = false;
    this.hasRVFC = true; // presentedTime is exact
    this.variant = video.variants.find((v) => v.when === 'portrait') || video.variants[0];

    const el = document.createElement('canvas');
    el.className = 'scroll-video';
    el.width = f.w; el.height = f.h;
    el.setAttribute('aria-hidden', 'true');
    container.prepend(el);
    this.el = el;
    this.ctx = el.getContext('2d', { alpha: false });

    this.blobs = new Array(this.count);
    this.bitmaps = new Map(); // idx → ImageBitmap (LRU by insertion)
    this.pending = new Set();
    this.shown = -1;
    this.maxBitmaps = 36;
    this.ready = this._load(Math.min(this.count - 1, Math.round(startAt * this.fps)));
  }

  async _load(first) {
    const fetchOne = async (i) => {
      try { const r = await fetch(this.url(i)); this.blobs[i] = await r.blob(); } catch { /* retried on demand */ }
    };
    await fetchOne(first);
    await this._bitmap(first);
    this._draw(first);
    // the rest in the background, nearest the playhead first, a handful at a time
    const order = [...Array(this.count).keys()].sort((a, b) => Math.abs(a - first) - Math.abs(b - first));
    let k = 0;
    const worker = async () => { while (k < order.length) { const i = order[k++]; if (!this.blobs[i]) await fetchOne(i); } };
    Promise.all([worker(), worker(), worker(), worker()]);
    return this.variant;
  }

  async _bitmap(i) {
    if (this.bitmaps.has(i)) return this.bitmaps.get(i);
    if (!this.blobs[i]) return null;
    if (this.pending.has(i)) return null;
    this.pending.add(i);
    try {
      const bm = await createImageBitmap(this.blobs[i]);
      this.bitmaps.set(i, bm);
      this._trim();
      return bm;
    } catch { return null; } finally { this.pending.delete(i); }
  }

  _trim() {
    if (this.bitmaps.size <= this.maxBitmaps) return;
    const keep = this._last ?? this.shown;
    // drop the decoded frames farthest from the playhead
    const far = [...this.bitmaps.keys()].sort((a, b) => Math.abs(b - keep) - Math.abs(a - keep));
    while (this.bitmaps.size > this.maxBitmaps) { const k = far.shift(); this.bitmaps.get(k)?.close?.(); this.bitmaps.delete(k); }
  }

  _draw(i) {
    const bm = this.bitmaps.get(i);
    if (!bm) return false;
    this.ctx.drawImage(bm, 0, 0, this.el.width, this.el.height);
    this.shown = i;
    this.presentedTime = i / this.fps;
    return true;
  }

  setTarget(t) { this.target = t; }
  freeze() { this.frozen = true; }
  unfreeze() { this.frozen = false; }
  stopPlayback() {}

  tick() {
    if (this.frozen) return;
    this.current = this.target;
    const want = clamp(Math.round(this.current * this.fps), 0, this.count - 1);
    // decode a window around the playhead, in the direction of travel
    const dir = want >= (this._last ?? want) ? 1 : -1;
    this._last = want;
    for (let k = 0; k <= 10; k++) {
      const i = clamp(want + dir * k, 0, this.count - 1);
      if (!this.bitmaps.has(i)) this._bitmap(i);
    }
    if (want === this.shown) return;
    if (this._draw(want)) return;
    // not decoded yet: show the nearest frame we do have (no blank flashes)
    let best = -1, bd = 1e9;
    for (const i of this.bitmaps.keys()) { const d = Math.abs(i - want); if (d < bd) { bd = d; best = i; } }
    if (best >= 0 && best !== this.shown) this._draw(best);
  }
}

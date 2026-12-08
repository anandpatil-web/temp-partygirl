import { clamp } from '../lib/geometry.js';

/**
 * ScrollVideo — a full-bleed <video> whose frame is driven by a target time
 * (never by playback). Interpolates toward the target, issues at most one seek
 * at a time, and uses requestVideoFrameCallback (where supported) to know
 * which frame is actually on screen, so overlays can stay glued to it.
 *
 *   const sv = new ScrollVideo(stageEl, videoConfig);
 *   await sv.ready;            // metadata loaded, first frame decoded
 *   sv.setTarget(seconds);     // every tick
 *   sv.presentedTime           // media time of the frame on screen
 */
export class ScrollVideo {
  constructor(container, video, { lerp = 0.2, startAt = 0 } = {}) {
    this.cfg = video;
    this.lerp = lerp;
    this.target = startAt;
    this.current = startAt;
    this.presentedTime = startAt;
    this.frozen = false;
    this.seekSamples = [];
    this.onVariantChange = null;

    const el = document.createElement('video');
    el.className = 'scroll-video';
    el.muted = true;
    el.defaultMuted = true;
    el.playsInline = true;
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');
    el.preload = 'auto';
    el.poster = video.poster;
    el.disablePictureInPicture = true;
    el.setAttribute('aria-hidden', 'true');
    el.tabIndex = -1;
    container.prepend(el);
    this.el = el;

    this.hasRVFC = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
    this.frameReady = true;
    this._seekStart = 0;

    el.addEventListener('seeking', () => { this._seekStart = performance.now(); });
    el.addEventListener('seeked', () => {
      const dt = performance.now() - this._seekStart;
      this.seekSamples.push(dt);
      if (this.seekSamples.length > 16) this.seekSamples.shift();
      if (!this.hasRVFC) { this.presentedTime = el.currentTime; this.frameReady = true; }
      this._maybeDowngrade();
    });
    if (this.hasRVFC) {
      const onFrame = (_now, meta) => {
        this.presentedTime = meta.mediaTime;
        this.frameReady = true;
        el.requestVideoFrameCallback(onFrame);
      };
      el.requestVideoFrameCallback(onFrame);
    }

    this.variant = this._pickVariant();
    this.ready = this._load(this.variant, startAt);
  }

  /** Which encode suits the stage: portrait crop, 1080 or 720. */
  _pickVariant() {
    const w = innerWidth, h = innerHeight;
    const v = this.cfg.variants;
    const force = new URLSearchParams(location.search).get('variant');
    if (force) return v.find((x) => x.id === force) ?? v[v.length - 1];
    if (w / h < 1) return v.find((x) => x.when === 'portrait');
    const conn = navigator.connection || {};
    const big = w * Math.min(devicePixelRatio || 1, 2) > 1600 && !conn.saveData && (navigator.hardwareConcurrency || 8) > 4;
    return v.find((x) => x.when === (big ? 'large' : 'default'));
  }

  _load(variant, atTime = 0) {
    const el = this.el;
    return new Promise((resolve, reject) => {
      const fail = () => reject(new Error(`video failed: ${variant.src}`));
      el.addEventListener('error', fail, { once: true });
      el.addEventListener('loadedmetadata', () => {
        this.duration = el.duration;
        el.currentTime = clamp(atTime, 0, el.duration - 0.05);
      }, { once: true });
      // First frame decoded → we can show it in place of the poster.
      el.addEventListener('loadeddata', () => {
        el.removeEventListener('error', fail);
        resolve(variant);
      }, { once: true });
      el.src = variant.src;
      el.load();
    });
  }

  /** If seeks are consistently slow on the 1080 encode, drop to 720 at the same time. */
  _maybeDowngrade() {
    if (this.variant.id !== '1080' || this.seekSamples.length < 10 || this._switching) return;
    const avg = this.seekSamples.reduce((a, b) => a + b, 0) / this.seekSamples.length;
    if (avg < 160) return;
    const lighter = this.cfg.variants.find((x) => x.when === 'default');
    if (!lighter) return;
    this._switching = true;
    console.info(`[ScrollVideo] avg seek ${avg.toFixed(0)}ms on 1080 → switching to ${lighter.id}`);
    this.seekSamples = [];
    this.variant = lighter;
    this._load(lighter, this.current).then(() => {
      this._switching = false;
      this.onVariantChange?.(lighter);
    });
  }

  /** Call on resize: switch to/from the portrait crop when orientation flips. */
  checkOrientation() {
    const next = this._pickVariant();
    if ((next.when === 'portrait') === (this.variant.when === 'portrait')) return;
    this.variant = next;
    this._load(next, this.current).then(() => this.onVariantChange?.(next));
  }

  setTarget(t) { this.target = t; }
  freeze() { this.stopPlayback(); this.frozen = true; }
  unfreeze() { this.frozen = false; }

  /**
   * Real playback from the current frame up to `to` (forward only), then hold.
   * Smoother than seeking frame by frame. While it plays, `current` follows
   * the frame on screen and seeks are suspended. Resolves when it stops.
   */
  playTo(to, rate = 1) {
    this.stopPlayback();
    const el = this.el;
    return new Promise((resolve) => {
      this.playing = true;
      this._resolvePlay = resolve;
      el.playbackRate = rate;
      const watch = () => {
        if (!this.playing) return;
        const now = this.hasRVFC ? this.presentedTime : el.currentTime;
        this.current = Math.max(this.current, now);
        if (el.currentTime >= to - 0.5 / (this.cfg.fps || 25) || el.ended) {
          this._finishPlay(to);
          return;
        }
        this._playRaf = requestAnimationFrame(watch);
      };
      el.play().then(() => { this._playRaf = requestAnimationFrame(watch); })
        .catch(() => this._finishPlay(null)); // playback refused → caller falls back to scrubbing
    });
  }

  _finishPlay(to) {
    const el = this.el;
    cancelAnimationFrame(this._playRaf);
    el.pause();
    el.playbackRate = 1;
    if (to != null) {
      el.currentTime = to;
      this.current = this.target = this.presentedTime = to;
    }
    this.playing = false;
    const r = this._resolvePlay;
    this._resolvePlay = null;
    r?.(to != null);
  }

  stopPlayback() {
    if (!this.playing) return;
    const t = this.el.currentTime;
    this._finishPlay(null);
    this.current = this.target = t;
  }

  /** Advance one tick: interpolate and, if the decoder is free, seek. */
  tick() {
    if (this.frozen || this.playing || !this.duration) return;
    const d = this.target - this.current;
    this.current = Math.abs(d) < 0.002 ? this.target : this.current + d * this.lerp;
    const el = this.el;
    const frame = 1 / (this.cfg.fps || 25);
    const want = clamp(this.current, 0, this.duration - 0.04);
    if (!el.seeking && this.frameReady && Math.abs(el.currentTime - want) >= frame * 0.5) {
      this.frameReady = false;
      el.currentTime = want;
      // Safety: if no frame callback arrives (some browsers skip identical frames), release the lock.
      clearTimeout(this._unlock);
      this._unlock = setTimeout(() => { this.frameReady = true; }, 250);
    }
  }

  avgSeekMs() {
    const s = this.seekSamples;
    return s.length ? s.reduce((a, b) => a + b, 0) / s.length : 0;
  }
}

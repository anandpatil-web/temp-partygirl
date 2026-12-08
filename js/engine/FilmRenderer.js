import { ScrollVideo } from '../components/ScrollVideo.js';
import { FrameScrubber } from '../components/FrameScrubber.js';
import { makeCoverMapper } from '../lib/geometry.js';
import { clamp, key, keyVec } from './keys.js';

/**
 * FilmRenderer — the campaign footage, scrubbed. One <video> serves every
 * film layer: each layer maps its own window of master time onto a window of
 * film time (slow motion when the window is longer), with its own framing.
 * Hard cuts snap the decoder; until the new frame is presented the video is
 * hidden, so a cut reads as a cut, never as a smear through the film.
 */
export class FilmRenderer {
  constructor(stage, video) {
    this.stage = stage;
    this.source = video.source;
    // phones: draw a pre-extracted image sequence (instant), desktop: scrub the <video>
    const touch = matchMedia('(pointer: coarse)').matches || innerWidth / innerHeight < 1;
    const forced = new URLSearchParams(location.search).get('scrub');
    const useFrames = video.frames && (forced ? forced === 'frames' : touch);
    this.sv = useFrames ? new FrameScrubber(stage, video, { startAt: 0 }) : new ScrollVideo(stage, video, { lerp: 1, startAt: 0 });
    this.el = this.sv.el;
    this.el.classList.add('film');
    this.isolate = document.createElement('div');
    this.isolate.className = 'film-isolate';
    stage.appendChild(this.isolate);
    this.layer = null;
    this.matrix = { s: 1, tx: 0, ty: 0, mirror: false };
    this.ready = this.sv.ready;
  }

  /** Source point (0–1) → stage px through cover fit + this layer's framing. */
  mapper() {
    const W = this.stage.clientWidth, H = this.stage.clientHeight;
    const base = makeCoverMapper(this.source, this.sv.variant.region, W, H, 1e5);
    const { s, tx, ty, mirror } = this.matrix;
    return (x, y) => {
      const p = base(x, y);
      if (!p) return null;
      let px = p[0] * s + tx;
      const py = p[1] * s + ty;
      if (mirror) px = W - px;
      if (px < 12 || py < 12 || px > W - 12 || py > H - 12) return null;
      return [px, py];
    };
  }

  update(layer, u) {
    const el = this.el;
    if (!layer) {
      if (this.layer) { el.style.opacity = '0'; this.isolate.style.opacity = '0'; this.layer = null; }
      return;
    }
    const [i0, i1] = layer.src;
    const target = i0 + (i1 - i0) * u;
    if (layer !== this.layer) {
      // a cut: jump straight to the new shot and hide until it is on screen
      this.sv.current = this.sv.target = target;
      this.pendingCut = true;
      this.layer = layer;
    }
    this.sv.setTarget(target);
    this.sv.tick();
    if (this.pendingCut && Math.abs(this.sv.presentedTime - target) < 0.12) this.pendingCut = false;

    // framing
    const W = this.stage.clientWidth, H = this.stage.clientHeight;
    const narrow = W / H < 1;
    const base = makeCoverMapper(this.source, this.sv.variant.region, W, H, 1e5);
    let s = 1, tx = 0, ty = 0;
    const f = keyVec(layer.frame, u);
    if (f) {
      const [fs, fx, fy, cx, cy] = f;
      const p0 = base(fx, fy);
      // on a tall screen the frame is already ~1.5× enlarged; keep push-ins to a quarter so the 1280 footage stays sharp
      s = narrow ? 1 + (fs - 1) * 0.25 : fs;
      tx = (narrow ? 0.5 : cx) * W - p0[0] * s;
      ty = cy * H - p0[1] * s;
      if (narrow || fs >= 1.0) ({ tx, ty } = this.coverClamp(base, s, tx, ty, W, H, !narrow && cx !== fx));
    } else if (layer.focus && narrow) {
      const p0 = base(layer.focus[0], layer.focus[1]);
      tx = W / 2 - p0[0];
      ({ tx, ty } = this.coverClamp(base, 1, tx, 0, W, H, false));
    }
    this.matrix = { s, tx, ty, mirror: !!layer.mirror };
    // the element itself is the whole cover-fitted frame (not the viewport), so
    // pans and push-ins move real picture instead of exposing the element's edge
    const tl = base(0, 0), br = base(1, 1);
    const box = `${tl[0].toFixed(1)},${tl[1].toFixed(1)},${(br[0] - tl[0]).toFixed(1)},${(br[1] - tl[1]).toFixed(1)}`;
    if (box !== this._box) {
      this._box = box;
      Object.assign(el.style, {
        left: `${tl[0]}px`, top: `${tl[1]}px`, width: `${br[0] - tl[0]}px`, height: `${br[1] - tl[1]}px`,
        transformOrigin: `${-tl[0]}px ${-tl[1]}px`, objectFit: 'fill',
      });
    }
    el.style.transform = `${layer.mirror ? `translate3d(${W}px,0,0) scale(-1,1) ` : ''}translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${s.toFixed(4)})`;
    // on a cut the previous frame holds for the few ms the decoder needs — no black blink
    el.style.opacity = String(key(layer.alpha, u, 1));
    this.isolate.style.opacity = layer.isolate ? '1' : '0';
  }

  /** Keep the frame covering the stage (no edges showing) unless the composition wants them. */
  coverClamp(base, s, tx, ty, W, H, allowEdges) {
    if (allowEdges) return { tx, ty };
    const tl = base(0, 0), br = base(1, 1);
    const L = tl[0] * s + tx, R = br[0] * s + tx, T = tl[1] * s + ty, B = br[1] * s + ty;
    if (L > 0) tx -= L; else if (R < W) tx += W - R;
    if (T > 0) ty -= T; else if (B < H) ty += H - B;
    return { tx, ty };
  }

  freeze() { this.sv.freeze(); }
  unfreeze() { this.sv.unfreeze(); }
  get presented() { return this.sv.hasRVFC ? this.sv.presentedTime : this.el.currentTime; }
}

export const _clamp = clamp;

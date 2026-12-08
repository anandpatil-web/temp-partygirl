export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (t) => t * t * (3 - 2 * t);

/**
 * Maps a point in the SOURCE frame (0–1) to stage pixels for a video variant
 * displayed with object-fit: cover (centred). The variant may show only a
 * region of the source frame (the portrait encode is a centre crop).
 * Returns null when the point is outside what is on screen.
 */
export function makeCoverMapper(source, region, stageW, stageH, margin = 0) {
  const vw = region.w * source.w;
  const vh = region.h * source.h;
  const s = Math.max(stageW / vw, stageH / vh);
  const ox = (stageW - vw * s) / 2;
  const oy = (stageH - vh * s) / 2;
  return (x, y) => {
    const px = (x - region.x) * source.w * s + ox;
    const py = (y - region.y) * source.h * s + oy;
    if (px < -margin || py < -margin || px > stageW + margin || py > stageH + margin) return null;
    return [px, py];
  };
}

/** Inverse of the above, for the editor: stage px → source 0–1. */
export function makeCoverUnmapper(source, region, stageW, stageH) {
  const vw = region.w * source.w;
  const vh = region.h * source.h;
  const s = Math.max(stageW / vw, stageH / vh);
  const ox = (stageW - vw * s) / 2;
  const oy = (stageH - vh * s) / 2;
  return (px, py) => [(px - ox) / s / source.w + region.x, (py - oy) / s / source.h + region.y];
}

/** Piecewise-linear position along [t, x, y] keyframes. */
export function positionAt(keyframes, t) {
  const k = keyframes;
  if (!k.length) return null;
  if (t <= k[0][0]) return [k[0][1], k[0][2]];
  for (let i = 1; i < k.length; i++) {
    if (t <= k[i][0]) {
      const [ta, xa, ya] = k[i - 1];
      const [tb, xb, yb] = k[i];
      const f = (t - ta) / (tb - ta || 1);
      return [xa + (xb - xa) * f, ya + (yb - ya) * f];
    }
  }
  const l = k[k.length - 1];
  return [l[1], l[2]];
}

/** 0→1→0 visibility for a [start, end] window with a fade at each end. */
export function windowVisibility(t, start, end, fade) {
  if (t < start || t > end) return 0;
  return smooth(Math.min(clamp((t - start) / fade), clamp((end - t) / fade)));
}

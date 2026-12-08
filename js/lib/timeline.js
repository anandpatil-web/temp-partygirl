/**
 * Non-linear scroll ↔ video-time mapping built from the persona's pacing
 * segments. Each segment spends `vh` of scroll on its slice of the video, so
 * product macros can get more physical scroll than transitional footage.
 */
export function buildTimeline(pacing, viewportH) {
  const scale = pacing.scale ?? 1;
  const segs = [];
  const startTime = pacing.startAt ?? 0;
  let t = startTime;
  let px = 0;
  for (const s of pacing.segments) {
    const len = (s.vh * scale * viewportH) / 100;
    segs.push({ t0: t, t1: s.to, px0: px, px1: px + len });
    t = s.to;
    px += len;
  }
  const videoPx = px;
  const finalePx = ((pacing.finaleVh ?? 0) * scale * viewportH) / 100;
  const endTime = t;

  return {
    videoPx,
    finalePx,
    totalPx: videoPx + finalePx,
    startTime,
    endTime,
    /** video seconds at a scroll offset (px into the pinned track) */
    timeAt(scrollPx) {
      if (scrollPx <= 0) return startTime;
      if (scrollPx >= videoPx) return endTime;
      for (const s of segs) {
        if (scrollPx <= s.px1) return s.t0 + ((scrollPx - s.px0) / (s.px1 - s.px0)) * (s.t1 - s.t0);
      }
      return endTime;
    },
    /** scroll offset (px into the track) at which a video time is shown */
    scrollAt(time) {
      if (time <= startTime) return 0;
      for (const s of segs) {
        if (time <= s.t1) return s.px0 + ((time - s.t0) / (s.t1 - s.t0)) * (s.px1 - s.px0);
      }
      return videoPx;
    },
    /** 0→1 progress through the finale hold after the last video frame */
    finaleAt(scrollPx) {
      return finalePx ? Math.min(1, Math.max(0, (scrollPx - videoPx) / finalePx)) : 0;
    },
  };
}

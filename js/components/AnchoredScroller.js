/**
 * AnchoredScroller — the pinned film as an intro plus a few long flows.
 *
 *  - On load the film plays its intro by itself and holds on the first stop.
 *  - Each scroll gesture (wheel, trackpad flick, swipe, ↓ / PageDown / Space)
 *    lets the film flow in real time to the next pause and hold there.
 *  - Scrolling again while it flows speeds it on to that pause; scrolling up
 *    rewinds to the previous pause.
 *  - Tapping a hotspot mid-flow holds the film right there.
 *  - From the last pause, one gesture plays to the end and runs the finale;
 *    the next gesture hands over to normal scrolling (Shop Her Look).
 *
 * The page scroll always mirrors the frame on screen, so the progress bar,
 * chapter markers and the rest of the page stay in sync.
 */
export class AnchoredScroller {
  constructor({ sv, st, lenis, gsap, getTimeline, pacing, isBlocked, onIntroDone }) {
    Object.assign(this, { sv, st, lenis, gsap, getTimeline, isBlocked, onIntroDone });
    this.pacing = pacing;
    this.index = 0;
    this.busy = false;
    this.engaged = true;
    this.following = false;
    this.lastWheel = 0;
    this.touchY = null;
    this.interrupt = null; // 'hold' | { to: index } while a flow is being cut short
    this.buildStops();

    addEventListener('wheel', (e) => this.onWheel(e), { passive: false, capture: true });
    addEventListener('keydown', (e) => this.onKey(e), { capture: true });
    addEventListener('touchstart', (e) => { this.touchY = e.touches[0].clientY; }, { passive: true });
    addEventListener('touchmove', (e) => { if (this.engaged && !this.isBlocked()) e.preventDefault(); }, { passive: false });
    addEventListener('touchend', (e) => this.onTouchEnd(e), { passive: true });

    lenis.stop();
  }

  buildStops() {
    const tl = this.getTimeline();
    const P = this.pacing;
    this.stops = [
      ...[...P.anchors].sort((a, b) => a.t - b.t).map((a) => ({ kind: 't', t: a.t, px: tl.scrollAt(a.t), intro: !!a.intro })),
      ...(P.finaleStops ?? [1]).map((f) => ({ kind: 'f', f, px: tl.videoPx + f * tl.finalePx })),
    ];
  }

  get rel() { return window.scrollY - this.st.start; }
  get last() { return this.stops.length - 1; }
  setScroll(px) { this.lenis.scrollTo(this.st.start + px, { immediate: true, force: true }); }

  /** Play the intro on load (only if the page opened on the first frame). */
  playIntro() {
    const i = this.stops.findIndex((s) => s.intro);
    if (i <= 0 || this.index !== 0 || this.rel > 2) { this.onIntroDone?.(); return; }
    this._introTimer = setTimeout(async () => {
      if (this.index !== 0 || this.busy) return;
      await this.goTo(i);
      this.onIntroDone?.();
    }, (this.pacing.introDelay ?? 0.6) * 1000);
  }

  /* ── input ── */
  gesture(dir) {
    if (!dir) return;
    if (this.busy) {
      // mid-flow: scroll on = hurry to the pause, scroll back = rewind
      if (this.following && dir > 0) this.sv.el.playbackRate = Math.max(this.sv.el.playbackRate, this.pacing.skipRate ?? 2.6);
      if (this.following && dir < 0) { this.interrupt = { to: this.prevIndex(this.flowFrom) }; this.sv.stopPlayback(); }
      return;
    }
    if (dir > 0 && this.index === this.last) { this.release(); return 'release'; }
    if (dir > 0) this.goTo(this.index + 1);
    else this.goTo(this.prevIndex(this.index));
  }

  /** Previous stop from a position: the stop we are past, or the one before it if we are on it. */
  prevIndex(i) {
    return this.rel > this.stops[i].px + 2 ? i : Math.max(0, i - 1);
  }

  onWheel(e) {
    if (this.isBlocked()) return;
    const now = performance.now();
    const fresh = now - this.lastWheel > 170; // a new gesture, not the inertia tail of the last one
    this.lastWheel = now;
    if (!this.engaged) return; // in the shop section: normal scrolling
    const dir = Math.sign(e.deltaY);
    if (dir > 0 && !this.busy && this.index === this.last) { this.release(); return; } // let this one scroll the page
    e.preventDefault();
    e.stopImmediatePropagation();
    if (Math.abs(e.deltaY) < 3 || !fresh) return;
    this.gesture(dir);
  }

  onTouchEnd(e) {
    if (this.touchY == null || this.isBlocked()) return;
    const dy = this.touchY - e.changedTouches[0].clientY;
    this.touchY = null;
    if (!this.engaged || Math.abs(dy) < 28) return;
    if (this.gesture(Math.sign(dy)) === 'release') this.lenis.scrollTo(this.st.end + innerHeight * 0.5, { duration: 1 });
  }

  onKey(e) {
    if (!this.engaged || this.isBlocked()) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    const onControl = e.target.closest?.('button, a');
    let dir = 0;
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey && !onControl)) dir = 1;
    if (e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey && !onControl)) dir = -1;
    if (e.key === 'Home' && !this.busy) { e.preventDefault(); this.goTo(0, { jump: true }); return; }
    if (!dir) return;
    e.preventDefault();
    if (this.gesture(dir) === 'release') this.lenis.scrollTo(this.st.end + innerHeight * 0.6, { duration: 1 });
  }

  /* ── movement ── */
  async goTo(i, { jump = false } = {}) {
    if (i < 0 || i > this.last) return;
    if (i === this.index && Math.abs(this.rel - this.stops[i].px) < 1) return;
    const fromPx = this.rel;
    const fromT = this.getTimeline().timeAt(fromPx);
    const to = this.stops[i];
    const P = this.pacing;
    this.flowFrom = this.index;
    this.busy = true;
    this.index = i;
    this.setResting(false);
    document.body.classList.add('is-stepping');

    const forward = to.px > fromPx + 1;
    if (!jump && forward) {
      // 1) let the film flow (real playback) up to the stop, or to its last frame for the finale
      const endT = to.kind === 't' ? to.t : this.getTimeline().endTime;
      if (endT > fromT + 0.02) {
        const rate = Math.max(P.playbackRate ?? 1, (endT - fromT) / (P.maxStepSeconds ?? 14));
        this.following = true;
        const ok = await this.sv.playTo(endT, rate);
        this.following = false;
        if (!ok) {
          if (this.interrupt === 'hold') { this.interrupt = null; return this.settle(this.flowFrom, false); }
          if (this.interrupt?.to != null) { const back = this.interrupt.to; this.interrupt = null; this.busy = false; return this.goTo(back); }
          await this.tweenTo(this.getTimeline().scrollAt(endT), (endT - fromT) / rate, 'none');
        }
      }
      // 2) finale: the closing type plays through on its own
      if (to.kind === 'f') await this.tweenTo(to.px, P.finaleSeconds ?? 5.5, 'none');
    } else {
      const span = Math.abs(this.getTimeline().timeAt(to.px) - fromT);
      const dur = jump ? 1.4 : to.kind === 'f' || this.stops[this.flowFrom]?.kind === 'f'
        ? Math.min(2.4, 1 + span / (P.reverseRate ?? 2.2))
        : Math.min(3.2, Math.max(0.8, span / (P.reverseRate ?? 2.2)));
      await this.tweenTo(to.px, dur, 'power2.inOut');
    }
    this.settle(i, true);
  }

  /** Arrived (or held mid-flow): sync scroll to the frame and accept input again. */
  settle(i, snap) {
    if (snap) this.setScroll(this.stops[i].px);
    else this.setScroll(this.getTimeline().scrollAt(this.sv.current));
    this.index = i;
    this.busy = false;
    document.body.classList.remove('is-stepping');
    document.body.classList.toggle('is-at-stop', this.engaged);
    this._rest = setTimeout(() => this.setResting(true), 2400);
  }

  setResting(on) {
    clearTimeout(this._rest);
    document.body.classList.toggle('is-resting', on && this.engaged && !this.busy);
    document.body.classList.toggle('is-at-stop', !this.busy && this.engaged);
  }

  /** A hotspot was tapped mid-flow: hold the film on this frame. */
  hold() {
    if (this.following) { this.interrupt = 'hold'; this.sv.stopPlayback(); }
  }

  tweenTo(px, duration, ease) {
    const proxy = { px: this.rel };
    const prevLerp = this.sv.lerp;
    this.sv.lerp = 0.55; // keep the frame tight to the tween
    return new Promise((resolve) => {
      this.gsap.to(proxy, {
        px, duration, ease,
        onUpdate: () => this.setScroll(proxy.px),
        onComplete: () => { this.sv.lerp = prevLerp; resolve(); },
      });
    });
  }

  /** Jump (no playback) to any video time — explore drawer, chapter markers — and hold there. */
  async jumpToTime(t) {
    if (this.busy) return;
    this.engage();
    const tl = this.getTimeline();
    const px = tl.scrollAt(t);
    let i = 0;
    this.stops.forEach((s, k) => { if (s.px <= px + 1) i = k; });
    this.busy = true;
    this.setResting(false);
    await this.tweenTo(px, 1.4, 'power2.inOut');
    this.index = i;
    this.busy = false;
    this.setResting(false);
  }
  jumpToPx(px) { return this.jumpToTime(this.getTimeline().timeAt(px)); }

  /** Called every tick by the experience. */
  tick() {
    if (this.following) { this.setScroll(this.getTimeline().scrollAt(this.sv.current)); return; }
    // Came back up from the shop section into the film → re-engage on the finale stop.
    if (!this.engaged && this.rel < this.stops[this.last].px - 2) {
      this.engage();
      this.index = this.last;
      this.busy = false;
      this.goTo(this.last, { jump: true });
    }
  }

  release() {
    this.engaged = false;
    this.setResting(false);
    this.lenis.start();
  }

  engage() {
    if (this.engaged) return;
    this.engaged = true;
    this.lenis.stop();
  }

  rebuild() {
    this.buildStops();
    if (this.engaged && !this.busy) this.setScroll(this.stops[this.index].px);
  }

  /** Start at the nearest stop (e.g. after a resize or restored scroll). */
  snapNearest() {
    const r = this.rel;
    if (r > this.stops[this.last].px + 1) { this.release(); return; }
    let best = 0;
    this.stops.forEach((s, i) => { if (Math.abs(s.px - r) < Math.abs(this.stops[best].px - r)) best = i; });
    this.index = best;
    this.setScroll(this.stops[best].px);
  }
}

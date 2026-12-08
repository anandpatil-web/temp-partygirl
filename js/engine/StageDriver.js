/**
 * StageDriver — owns master time T and moves it, in two modes.
 *
 * Scroll mode (default)
 *  - the intro plays itself to the first hold
 *  - each scroll gesture lets the film flow in real time to the next hold;
 *    scrolling again mid-flow hurries it on, scrolling up rewinds to the
 *    previous hold (deterministic: every layer is a function of T)
 *  - from the last hold the next gesture hands over to normal page scrolling
 *  - music, once switched on, plays continuously on its own — it never seeks
 *    or reverses with the picture
 *
 * Play Film mode
 *  - the soundtrack becomes the clock: T = audio.currentTime, so cuts land on
 *    the beats they were placed on. Pause or any scroll returns to Scroll mode
 *    exactly where the film is.
 *
 * The page scroll position always mirrors T (track px = T / total), so the
 * scrollbar, chapter markers and the shop section stay consistent.
 */
export class StageDriver {
  constructor({ total, holds, music, st, lenis, gsap, trackPx, isBlocked, onModeChange }) {
    Object.assign(this, { total, holds, music, st, lenis, gsap, isBlocked, onModeChange });
    this.getTrackPx = trackPx;
    this.T = 0;
    this.mode = 'scroll';
    this.engaged = true;
    this.tween = null;
    this.flowFrom = 0;
    this.holdIndex = -1; // index of the hold we are resting on (or just past)
    this.lastWheel = 0;
    this.touchY = null;
    this.scrubTarget = null;
    this.scrubbing = false;
    this.touchScrubbed = false;

    this.audio = new Audio(music.src);
    this.audio.preload = 'auto';
    this.audio.volume = 0.85;
    this.soundOn = false;
    // the soundtrack can be shorter than the film (the dance intro adds a bar):
    // when it ends, the picture plays on in real time to the brand card
    this.audio.addEventListener('ended', () => {
      if (this.mode !== 'film') return;
      this.stopFilm(false);
      this.flowTo(this.total - 0.01, null, () => { this.holdIndex = this.holds.length - 1; });
    });

    addEventListener('wheel', (e) => this.onWheel(e), { passive: false, capture: true });
    addEventListener('keydown', (e) => this.onKey(e), { capture: true });
    addEventListener('touchstart', (e) => { this.touchY = e.touches[0].clientY; this.lastTouchY = this.touchY; this.touchScrubbed = false; }, { passive: true });
    addEventListener('touchmove', (e) => {
      if (!(this.engaged && !this.isBlocked())) return;
      e.preventDefault();
      const y = e.touches[0].clientY;
      const dy = (this.lastTouchY ?? y) - y;
      this.lastTouchY = y;
      if (this.canScrub(dy)) { this.scrub(dy * 1.4); this.touchScrubbed = true; }
    }, { passive: false });
    addEventListener('touchend', (e) => this.onTouchEnd(e), { passive: true });
    lenis.stop();
  }

  /* ── time ↔ scroll ── */
  get rel() { return window.scrollY - this.st.start; }
  pxAt(T) { return (T / this.total) * this.getTrackPx(); }
  mirror() { this.lenis.scrollTo(this.st.start + this.pxAt(this.T), { immediate: true, force: true }); }

  /** Called every frame. */
  tick() {
    if (this.mode === 'film') { this.T = Math.min(this.total - 0.01, this.audio.currentTime); this.mirror(); return; }
    if (this.tween) return; // while the film is engaged the page scroll is not touched per frame (it is synced at rest)
    if (this.scrubbing) {
      const r = this.scrubRange();
      this.T += (this.scrubTarget - this.T) * 0.14;
      if (Math.abs(this.scrubTarget - this.T) < 0.003) {
        this.T = this.scrubTarget; this.scrubbing = false;
        document.body.classList.remove('is-flowing');
        document.body.classList.add('is-holding');
        this.mirror();
      }
      return;
    }
    // scrolled back up from the shop into the film → re-engage at the end
    if (!this.engaged) {
      // only re-engage after she has really scrolled on into the shop (a touch bounce at the hand-over must not pull her back)
      if (this.rel > this.pxAt(this.total) + innerHeight * 0.3) this._armed = true;
    }
    if (!this.engaged && this._armed && this.rel < this.pxAt(this.total) - 2) {
      this._armed = false;
      this.engage();
      this.holdIndex = this.holds.length - 1;
      this.T = this.total - 0.01;
      this.flowTo(this.total - 0.01, 0.6);
    }
    if (!this.engaged) this.T = Math.min(this.total - 0.01, Math.max(0, (this.rel / this.getTrackPx()) * this.total));
  }

  /** Beat pulse 0–1 from the music (for subtle rhythm in the climax), 0 when silent. */
  beat() {
    if (this.audio.paused) return 0;
    const t = this.audio.currentTime - this.music.firstBeat;
    const ph = ((t / (60 / this.music.bpm)) % 1 + 1) % 1;
    return Math.exp(-ph * 6);
  }

  /* ── holds & flows ── */
  playIntro(delay = 0.9) {
    const intro = this.holds.findIndex((h) => h.intro);
    if (intro < 0) { this.onModeChange?.('intro-done'); return; } // no autoplay: the scroll drives everything
    setTimeout(() => {
      if (this.T > 0.01 || this.mode !== 'scroll') return;
      this.flowTo(this.holds[intro].t, null, () => { this.holdIndex = intro; this.onModeChange?.('intro-done'); });
    }, delay * 1000);
  }

  /** Animate T to `to`. Real time by default (the film plays at its own speed). */
  flowTo(to, duration = null, done) {
    this.tween?.kill();
    const from = this.T;
    const dist = Math.abs(to - from);
    // real-time flows glide to a stop: full speed, then a gentle deceleration over the last ~0.9 s of picture
    const d = Math.min(0.9, dist * 0.45);
    const realtime = duration == null;
    const dur = realtime ? dist + d : duration;
    const t0 = realtime && dist > 0 ? (dist - d) / dur : 1;
    const settle = (p) => {
      if (p >= 1) return 1;
      if (p <= t0) return (p * dur) / dist;
      const q = (p - t0) / (1 - t0);
      return (dist - d + d * (1 - (1 - q) * (1 - q))) / dist;
    };
    document.body.classList.add('is-flowing');
    document.body.classList.remove('is-holding');
    this.scrubTarget = null; this.scrubbing = false;
    this.flowFrom = from;
    this.realtime = realtime;
    this.tween = this.gsap.to(this, {
      T: to, duration: Math.max(0.01, dur), ease: realtime ? settle : 'power2.inOut',
      onComplete: () => {
        this.tween = null;
        this.mirror();
        document.body.classList.remove('is-flowing');
        document.body.classList.add('is-holding');
        done?.();
      },
    });
  }

  /** The stretch of film (between two holds, the later one marked `scrub`) that follows the scroll instead of playing itself. */
  scrubRange() {
    for (let i = 0; i < this.holds.length; i++) {
      if (!this.holds[i].scrub) continue;
      const a = i > 0 ? this.holds[i - 1].t : 0, b = this.holds[i].t;
      if (this.T >= a - 0.01 && this.T <= b + 0.01) return [a, b];
    }
    return null;
  }

  /** True when a scroll of `dy` should scrub (not at the end it is pushing past). */
  canScrub(dy) {
    if (this.mode !== 'scroll' || this.tween) return false;
    const r = this.scrubRange();
    if (!r) return false;
    const at = this.scrubTarget ?? this.T;
    if (dy > 0 && at >= r[1] - 0.01) return false;
    if (dy < 0 && at <= r[0] + 0.01) return false;
    return true;
  }

  scrub(dy) {
    const [a, b] = this.scrubRange();
    const base = this.scrubTarget ?? this.T;
    this.scrubTarget = Math.max(a, Math.min(b, base + dy / 170));
    if (this.scrubTarget <= a || this.scrubTarget >= b) this.scrubHitAt = performance.now();
    this.scrubbing = true;
    document.body.classList.add('is-flowing');
    document.body.classList.remove('is-holding');
  }

  nextHold() { return this.holds.findIndex((h) => h.t > this.T + 0.01); }
  prevHold() { let i = -1; this.holds.forEach((h, k) => { if (h.t < this.T - 0.01) i = k; }); return i; }

  gesture(dir) {
    if (!dir) return;
    if (this.mode === 'film') { this.stopFilm(false); return; }
    if (this.tween) {
      if (dir > 0 && this.realtime) this.tween.timeScale(2.8); // hurry to the hold
      else if (dir < 0) { const i = this.prevHold(); this.rewindTo(i); }
      return;
    }
    if (dir > 0) {
      const i = this.nextHold();
      if (i < 0) { this.release(); return 'release'; }
      this.flowTo(this.holds[i].t, null, () => { this.holdIndex = i; });
    } else {
      this.rewindTo(this.prevHold());
    }
  }

  rewindTo(i) {
    const to = i >= 0 ? this.holds[i].t : 0;
    this.flowTo(to, Math.min(2.6, Math.max(0.8, (this.T - to) / 2.6)), () => { this.holdIndex = i; });
  }

  /** Hold right here (a piece was tapped mid-flow). The next gesture continues. */
  hold() {
    if (this.tween) { this.tween.kill(); this.tween = null; this.mirror(); document.body.classList.remove('is-flowing'); document.body.classList.add('is-holding'); }
    if (this.mode === 'film') this.stopFilm(false);
  }

  /** Jump (chapter markers, explore list) without playing through. */
  jumpTo(T) {
    if (this.mode === 'film') this.stopFilm(false);
    this.engage();
    this.flowTo(Math.max(0, Math.min(this.total, T)), 1.2);
  }

  /* ── input ── */
  onWheel(e) {
    if (this.isBlocked()) return;
    const now = performance.now();
    const fresh = now - this.lastWheel > 170;
    this.lastWheel = now;
    if (!this.engaged) return;
    const dir = Math.sign(e.deltaY);
    if (dir > 0 && !this.tween && this.mode === 'scroll' && this.nextHold() < 0) { this.release(); return; }
    e.preventDefault();
    e.stopImmediatePropagation();
    if (this.canScrub(e.deltaY)) { this.scrub(e.deltaY); return; }
    if (Math.abs(e.deltaY) < 3 || !fresh || now - (this.scrubHitAt ?? -1e9) < 600) return;
    this.gesture(dir);
  }

  onTouchEnd(e) {
    if (this.touchY == null || this.isBlocked()) return;
    const dy = this.touchY - e.changedTouches[0].clientY;
    this.touchY = null;
    if (!this.engaged || this.touchScrubbed || Math.abs(dy) < 28) return;
    if (this.gesture(Math.sign(dy)) === 'release') this.lenis.scrollTo(this.st.end + innerHeight * 0.5, { duration: 1 });
  }

  onKey(e) {
    if (!this.engaged || this.isBlocked()) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    const onControl = e.target.closest?.('button, a');
    let dir = 0;
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey && !onControl)) dir = 1;
    if (e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey && !onControl)) dir = -1;
    if (e.key === 'Home') { e.preventDefault(); this.jumpTo(0); return; }
    if (!dir) return;
    e.preventDefault();
    if (this.gesture(dir) === 'release') this.lenis.scrollTo(this.st.end + innerHeight * 0.6, { duration: 1 });
  }

  release() {
    this.tween?.kill(); this.tween = null;
    this.scrubbing = false; this.scrubTarget = null;
    this._armed = false;
    this.T = Math.min(this.T, this.total - 0.01);
    this.mirror();
    this.engaged = false;
    document.body.classList.remove('is-flowing', 'is-holding');
    this.lenis.start();
  }

  engage() {
    if (this.engaged) return;
    this.engaged = true;
    this.lenis.stop();
  }

  /** Leave the film and scroll to an anchor below it (finale CTAs). */
  exitTo(selector) {
    this.release();
    this.lenis.scrollTo(selector, { duration: 1.6 });
  }

  /* ── music + Play Film ── */
  setSound(on) {
    this.soundOn = on;
    if (on) { this.audio.muted = false; this.audio.play().catch(() => {}); }
    else if (this.mode === 'film') this.audio.muted = true;
    else this.audio.pause();
    this.onModeChange?.('sound');
  }

  playFilm() {
    this.tween?.kill(); this.tween = null;
    this.engage();
    if (this.T >= this.total - 0.3) this.T = 0;
    this.mode = 'film';
    this.audio.currentTime = this.T;
    this.audio.muted = !this.soundOn && false; // the film plays with its soundtrack
    this.soundOn = true;
    this.audio.play().catch(() => {});
    document.body.classList.add('is-film', 'is-flowing');
    document.body.classList.remove('is-holding');
    this.onModeChange?.('film');
  }

  stopFilm(ended) {
    this.mode = 'scroll';
    if (ended) this.T = this.total - 0.01;
    // music keeps playing as a soundtrack in scroll mode
    document.body.classList.remove('is-film', 'is-flowing');
    document.body.classList.add('is-holding');
    this.mirror();
    this.onModeChange?.('scroll');
  }
}

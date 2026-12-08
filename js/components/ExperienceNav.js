/**
 * ExperienceNav — the persistent, minimal chrome: wordmark (top left),
 * Explore Jewellery + sound toggle (top right), and the opening
 * "Scroll to discover" cue that leaves after the first meaningful scroll.
 */
export class ExperienceNav {
  constructor({ items, onExploreSelect, onSound, onFilm }) {
    this.onSound = onSound;
    this.onFilm = onFilm;
    this.root = document.createElement('header');
    this.root.className = 'chrome';
    this.root.innerHTML = `
      <a class="chrome__mark" href="#top" aria-label="QWEEN — back to the start">QWEEN</a>
      <div class="chrome__right">
        <button type="button" class="chrome__film" aria-pressed="false"><span class="ico" aria-hidden="true"></span><span class="txt">Play film</span></button>
        <button type="button" class="chrome__sound" aria-pressed="false" aria-label="Sound off">
          <span class="bars" aria-hidden="true"><i></i><i></i><i></i></span><span class="txt">Sound</span></button>
        <button type="button" class="chrome__explore" aria-expanded="false" aria-controls="explore">Explore jewellery</button>
      </div>`;
    document.body.appendChild(this.root);

    this.cue = document.createElement('div');
    this.cue.className = 'cue';
    this.cue.innerHTML = `<span>Scroll</span><i aria-hidden="true"></i>`;
    document.body.appendChild(this.cue);

    // Explore drawer: every piece in the film, in order of appearance.
    this.drawer = document.createElement('div');
    this.drawer.className = 'explore';
    this.drawer.id = 'explore';
    this.drawer.setAttribute('role', 'dialog');
    this.drawer.setAttribute('aria-modal', 'true');
    this.drawer.setAttribute('aria-label', 'Explore her jewellery');
    this.drawer.innerHTML = `
      <div class="explore__scrim" data-close></div>
      <div class="explore__panel">
        <div class="explore__head"><p>Her jewellery, in order of appearance</p>
          <button type="button" class="explore__close" data-close aria-label="Close"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8"/></svg></button></div>
        <ol class="explore__list"></ol>
      </div>`;
    document.body.appendChild(this.drawer);
    this.onExploreSelect = onExploreSelect;
    this.setItems(items);

    this.exploreBtn = this.root.querySelector('.chrome__explore');
    this.exploreBtn.addEventListener('click', () => this.openExplore());
    this.drawer.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) this.closeExplore();
      const pick = e.target.closest('[data-pick]');
      if (pick) { this.closeExplore(); this.onExploreSelect(this.items[+pick.dataset.pick]); }
    });
    this.drawer.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.closeExplore(); });

    this.soundBtn = this.root.querySelector('.chrome__sound');
    this.filmBtn = this.root.querySelector('.chrome__film');
    this.soundBtn.addEventListener('click', () => this.onSound?.(this.soundBtn.getAttribute('aria-pressed') !== 'true'));
    this.filmBtn.addEventListener('click', () => this.onFilm?.(this.filmBtn.getAttribute('aria-pressed') !== 'true'));
  }

  setItems(items) {
    this.items = items;
    this.drawer.querySelector('.explore__list').innerHTML = items.map((it, i) => `
      <li><button type="button" data-pick="${i}">
        <img src="${it.product.image}" alt="" loading="lazy">
        <span><em>${it.chapter.number} — ${it.hotspot.label}</em><b>${it.product.name}</b><small>${it.product.category}</small></span>
        <i aria-hidden="true">See it in the film</i>
      </button></li>`).join('');
  }

  openExplore() {
    this.drawer.classList.add('is-open');
    this.exploreBtn.setAttribute('aria-expanded', 'true');
    this.onToggleDrawer?.(true);
    requestAnimationFrame(() => this.drawer.querySelector('.explore__close').focus());
  }
  closeExplore() {
    if (!this.drawer.classList.contains('is-open')) return;
    this.drawer.classList.remove('is-open');
    this.exploreBtn.setAttribute('aria-expanded', 'false');
    this.onToggleDrawer?.(false);
    this.exploreBtn.focus({ preventScroll: true });
  }

  setSound(on) {
    this.soundBtn.setAttribute('aria-pressed', String(on));
    this.soundBtn.setAttribute('aria-label', on ? 'Sound on' : 'Sound off');
  }

  setFilm(on) {
    this.filmBtn.setAttribute('aria-pressed', String(on));
    this.filmBtn.querySelector('.txt').textContent = on ? 'Pause film' : 'Play film';
  }

  update(scrollY) {
    if (!this._cueGone && scrollY > 60) { this._cueGone = true; this.cue.classList.add('is-gone'); }
  }

  setTone(onLight) { this.root.classList.toggle('on-light', onLight); }
}

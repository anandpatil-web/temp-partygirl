/**
 * ProductRevealPanel — the minimal editorial panel a hotspot opens.
 * Desktop: on whichever side of the frame has more negative space, never over
 * the piece. Mobile: a compact bottom sheet with the frame visible above it.
 * The caller freezes the video and locks scroll; this only presents.
 */
export class ProductRevealPanel {
  constructor({ onClose }) {
    this.onClose = onClose;
    this.root = document.createElement('div');
    this.root.className = 'reveal';
    this.root.innerHTML = `
      <div class="reveal__scrim" data-close></div>
      <span class="reveal__focus" aria-hidden="true"></span>
      <aside class="reveal__panel" role="dialog" aria-modal="true" aria-labelledby="reveal-name">
        <button type="button" class="reveal__close" data-close aria-label="Close and return to the film">
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8"/></svg>
        </button>
        <span class="reveal__grab" aria-hidden="true"></span>
        <div class="reveal__scroll">
        <figure class="reveal__media"><img alt="" decoding="async"></figure>
        <div class="reveal__body">
          <p class="reveal__eyebrow"></p>
          <h2 class="reveal__name" id="reveal-name"></h2>
          <p class="reveal__cat"></p>
          <p class="reveal__desc"></p>
          <p class="reveal__price"></p>
          <p class="reveal__placeholder" hidden>Placeholder · catalogue data not connected</p>
          <div class="reveal__ctas">
            <a class="btn btn--solid reveal__view">View product</a>
            <a class="btn btn--line reveal__try">Try on</a>
          </div>
        </div>
        </div>
      </aside>`;
    document.body.appendChild(this.root);
    this.panel = this.root.querySelector('.reveal__panel');
    this.focusRing = this.root.querySelector('.reveal__focus');
    this.root.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) this.close(); });
    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); this.close(); }
      if (e.key === 'Tab') this._trap(e);
    });
    this.isOpen = false;
  }

  /**
   * @param {{label:string}} hotspot
   * @param product products.json entry
   * @param {[number, number]|null} at  viewport px of the piece (to highlight + avoid)
   */
  open(hotspot, product, at, returnFocus) {
    this.returnFocus = returnFocus || document.activeElement;
    const $ = (s) => this.root.querySelector(s);
    $('.reveal__media img').src = product.image;
    $('.reveal__media img').alt = `${product.name}, as worn in the film`;
    $('.reveal__eyebrow').textContent = hotspot.label;
    $('.reveal__name').textContent = product.name;
    $('.reveal__cat').textContent = product.category;
    $('.reveal__desc').textContent = product.description;
    $('.reveal__price').textContent = product.price != null
      ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(product.price)
      : 'Price on request';
    $('.reveal__placeholder').hidden = !product.placeholder;

    const view = $('.reveal__view');
    if (product.url) { view.href = product.url; view.removeAttribute('aria-disabled'); view.textContent = 'View product'; }
    else { view.removeAttribute('href'); view.setAttribute('aria-disabled', 'true'); view.textContent = 'View product · link pending'; }
    const tryOn = $('.reveal__try');
    tryOn.hidden = !product.tryOn?.available;
    if (product.tryOn?.url) tryOn.href = product.tryOn.url;

    const mobile = innerWidth < 760;
    const side = !at ? 'right' : at[0] > innerWidth / 2 ? 'left' : 'right';
    this.root.dataset.layout = mobile ? 'sheet' : side;
    if (at) {
      this.focusRing.style.transform = `translate3d(${at[0]}px, ${at[1]}px, 0)`;
      this.root.style.setProperty('--fx', `${at[0]}px`);
      this.root.style.setProperty('--fy', `${at[1]}px`);
      this.focusRing.hidden = false;
    } else {
      this.focusRing.hidden = true;
    }
    this.root.classList.add('is-open');
    this.isOpen = true;
    requestAnimationFrame(() => this.root.querySelector('.reveal__close').focus({ preventScroll: true }));
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.remove('is-open');
    this.onClose?.();
    this.returnFocus?.focus?.({ preventScroll: true });
  }

  _trap(e) {
    const f = [...this.panel.querySelectorAll('button, a[href], [tabindex="0"]')].filter((x) => !x.hidden && x.offsetParent);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
}

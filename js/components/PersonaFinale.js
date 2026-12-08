import { clamp, smooth } from '../lib/geometry.js';

/**
 * PersonaFinale — after the last frame the footage settles into darkness and
 * the closing type resolves: THE NIGHT IS MINE. → QWEEN / TAKE UP SPACE. → CTAs.
 * Driven by finale progress f (0→1), so it reverses with the scroll.
 */
export class PersonaFinale {
  constructor(container, finale) {
    this.root = document.createElement('div');
    this.root.className = 'finale';
    this.root.innerHTML = `
      <div class="finale__veil"></div>
      <h2 class="finale__night">${finale.lines.map((l) => `<span>${l}</span>`).join('')}</h2>
      <div class="finale__brand">
        <p class="finale__mark">${finale.brand}</p>
        <p class="finale__phil">${finale.philosophy}</p>
      </div>
      <div class="finale__ctas">
        <a class="btn btn--solid" href="${finale.primaryCta.href}">${finale.primaryCta.label}</a>
        <a class="btn btn--line" href="${finale.secondaryCta.href}">${finale.secondaryCta.label}</a>
      </div>`;
    container.appendChild(this.root);
    this.veil = this.root.querySelector('.finale__veil');
    this.night = this.root.querySelector('.finale__night');
    this.brand = this.root.querySelector('.finale__brand');
    this.ctas = this.root.querySelector('.finale__ctas');
  }

  update(f) {
    const r = (a, b) => smooth(clamp((f - a) / (b - a)));
    this.root.style.visibility = f > 0 ? 'visible' : 'hidden';
    this.veil.style.opacity = (0.82 * r(0, 0.3)).toFixed(3);
    const n = r(0.06, 0.34) * (1 - r(0.44, 0.56));
    this.night.style.opacity = n.toFixed(3);
    this.night.style.filter = `blur(${(10 * (1 - r(0.06, 0.34)) + 8 * r(0.44, 0.56)).toFixed(2)}px)`;
    const b = r(0.56, 0.74);
    this.brand.style.opacity = b.toFixed(3);
    this.brand.style.transform = `translate3d(0, ${(18 * (1 - b)).toFixed(1)}px, 0)`;
    const c = r(0.7, 0.88);
    this.ctas.style.opacity = c.toFixed(3);
    this.ctas.style.transform = `translate3d(0, ${(14 * (1 - c)).toFixed(1)}px, 0)`;
    this.ctas.style.pointerEvents = c > 0.6 ? 'auto' : 'none';
    return n;
  }
}

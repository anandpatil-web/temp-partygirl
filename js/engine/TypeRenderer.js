import { clamp, smooth, localU, lerp } from './keys.js';

/**
 * TypeRenderer — the campaign statements as performers. Each type layer gets a
 * composition (style) of its own; everything is a function of the layer's
 * local progress u, so reverse scrolling rewinds it exactly.
 *
 *  emerge       PARTY GIRL. — letters condense out of the dark, swell with
 *               her movement, then dissolve forward past the camera
 *  card         a hard typographic cut on black (I AM)
 *  fill         words that fill the frame over darkened macro (THE OCCASION.)
 *  caption      small, exact, beside an isolated piece (MADE TO BE SEEN.)
 *  stack        hard-cut stacked lines, one per beat (NO PLUS ONE.)
 *  travel       one line crossing the frame behind the jewellery (ALL EYES ON ME.)
 *  scale-stack  settles as the camera pulls back (NEVER TOO MUCH.)
 *  flash        beat flashes, optionally mirrored (I KNOW YOU'RE WATCHING.)
 *  settle       letters gather behind the ensemble (MADE TO BE NOTICED.)
 *  brand        the QWEEN lockup + calls to action
 */
export class TypeRenderer {
  constructor(stage, layers, { finale }) {
    this.items = layers.map((layer) => {
      const el = document.createElement('div');
      el.className = `ty ty--${layer.style}${layer.side ? ` ty--${layer.side}` : ''}${layer.layer === 'behind' ? ' ty--behind' : ''}${layer.big ? ' ty--big' : ''}`;
      el.setAttribute('aria-hidden', layer.style === 'brand' ? 'false' : 'true');
      el.innerHTML = this.markup(layer, finale);
      stage.appendChild(el);
      return { layer, el, chars: [...el.querySelectorAll('.ch')], lines: [...el.querySelectorAll('.ln')], words: [...el.querySelectorAll('.wd')], on: false };
    });
    // statements are readable by assistive tech once, in order
    this.sr = document.createElement('p');
    this.sr.className = 'sr-only';
    this.sr.setAttribute('aria-live', 'polite');
    stage.appendChild(this.sr);
  }

  markup(layer, finale) {
    const chars = (s) => [...s].map((c) => `<span class="ch">${c === ' ' ? '&nbsp;' : c}</span>`).join('');
    // capitals that start a word get QWEEN's Exmouth swash, like “𝒟isco 𝒟iva”
    const swash = (s) => s.replace(/(^|[\s\n])([A-Z])/g, '$1<span class="cap">$2</span>');
    const t = layer.text || '';
    switch (layer.style) {
      case 'emerge': {
        const [a, ...rest] = t.split(' ');
        return `<span class="em-a">${chars(a).replace('<span class="ch">', '<span class="ch cap">')}</span><span class="em-b">${swash(rest.join(' '))}</span>`;
      }
      case 'stack':
      case 'scale-stack':
        return t.split('\n').map((l) => `<span class="ln">${swash(l)}</span>`).join('');
      case 'fill':
        return t.split(' ').map((w) => `<span class="wd">${swash(w)}</span>`).join(' ');
      case 'caption':
        return t.split(' ').map((w) => `<span class="wd">${w}</span>`).join(' ');
      case 'travel':
        return `<span class="tr">${swash(t)}</span>`;
      case 'flash':
        return `<span class="fl">${t}</span>${layer.mirror ? `<span class="fl fl--mirror">${t}</span>` : ''}`;
      case 'settle':
        return t.split(' ').map((w) => `<span class="sw">${chars(w).replace(/<span class="ch">([A-Z])<\/span>/, '<span class="ch cap">$1</span>')}</span>`).join(' ');
      case 'brand':
        return `<img class="br-mark" src="media/brand/qween-wordmark.webp" alt="QWEEN">
          <img class="br-tag" src="media/brand/take-up-space.webp" alt="Take up space">
          <div class="br-ctas">
            <a class="cta cta--solid" href="${finale.primaryCta.href}" data-cta="shop">${finale.primaryCta.label}</a>
            <a class="cta cta--line" href="${finale.secondaryCta.href}" data-cta="try">${finale.secondaryCta.label}</a>
          </div>`;
      default: // card
        return swash(t);
    }
  }

  update(T) {
    for (const it of this.items) {
      const u = localU(it.layer, T);
      const on = u >= 0;
      if (on !== it.on) {
        it.on = on;
        it.el.classList.toggle('is-on', on);
        if (on && it.layer.text && this.sr.textContent !== it.layer.text) this.sr.textContent = it.layer.text.replace(/\n/g, ' ');
      }
      if (!on) continue;
      this[`_${it.layer.style.replace('-', '_')}`]?.(it, u);
    }
  }

  _emerge({ el, chars }, u) {
    const n = chars.length;
    chars.forEach((c, i) => {
      const k = smooth(clamp((u - 0.02 - i * 0.035) / 0.28));
      c.style.opacity = k.toFixed(3);
      c.style.filter = k < 0.99 ? `blur(${(14 * (1 - k)).toFixed(1)}px)` : 'none';
      c.style.transform = `translate3d(0, ${(40 * (1 - k)).toFixed(1)}px, 0)`;
    });
    const script = smooth(clamp((u - 0.32) / 0.25));
    el.querySelector('.em-b').style.opacity = script.toFixed(3);
    el.querySelector('.em-b').style.clipPath = script > 0.995 ? 'none' : `inset(-60% ${(100 - script * 100).toFixed(1)}% -60% -30%)`;
    // tracking breathes with her, then the word passes the camera and dissolves
    const out = smooth(clamp((u - 0.84) / 0.16));
    const spread = lerp(0.42, 0.02, smooth(clamp(u / 0.5))) + out * 0.1;
    el.style.setProperty('--trk', `${spread.toFixed(3)}em`);
    el.style.transform = `translate(-50%, -50%) scale(${(1 + 0.05 * u + out * 0.45).toFixed(3)})`;
    el.style.opacity = (1 - out).toFixed(3);
    el.style.filter = out > 0.01 ? `blur(${(out * 18).toFixed(1)}px)` : 'none';
  }

  _card({ el }, u) {
    el.style.transform = `translate(-50%, -50%) scale(${(1 + 0.05 * u).toFixed(3)})`;
  }

  _fill({ words }, u) {
    words.forEach((w, i) => { w.style.opacity = u >= i * 0.22 ? '1' : '0'; });
  }

  _caption({ el, words }, u) {
    const out = smooth(clamp((u - 0.9) / 0.1));
    words.forEach((w, i) => {
      const k = smooth(clamp((u - i * 0.06) / 0.16));
      w.style.opacity = (k * (1 - out)).toFixed(3);
      w.style.letterSpacing = `${lerp(0.6, 0.32, k).toFixed(3)}em`;
    });
    el.style.setProperty('--rule', (smooth(clamp(u / 0.3)) * (1 - out)).toFixed(3));
  }

  _stack({ lines }, u) {
    lines.forEach((l, i) => { l.style.opacity = u >= i * 0.18 && u < 0.97 ? '1' : '0'; });
  }

  _travel({ el }, u) {
    const x = lerp(18, -112, u);
    el.querySelector('.tr').style.transform = `translate3d(${x.toFixed(2)}%, 0, 0)`;
    el.style.opacity = (smooth(clamp(u / 0.06)) * (1 - smooth(clamp((u - 0.9) / 0.1)))).toFixed(3);
  }

  _scale_stack({ el, lines }, u) {
    const k = smooth(clamp(u / 0.75));
    el.style.transform = `translateY(-50%) scale(${lerp(1.55, 1, k).toFixed(3)})`;
    lines.forEach((l, i) => {
      const a = smooth(clamp((u - i * 0.08) / 0.18));
      l.style.opacity = (a * (1 - smooth(clamp((u - 0.92) / 0.08)))).toFixed(3);
    });
  }

  _flash({ el }, u) {
    const punch = 1.1 - 0.1 * smooth(clamp(u * 5));
    el.style.transform = `translate(-50%, -50%) scale(${punch.toFixed(3)})`;
  }

  _settle({ el, chars }, u) {
    const n = chars.length;
    chars.forEach((c, i) => {
      const off = (i - n / 2) * 0.9;
      const k = smooth(clamp((u - 0.05 - Math.abs(i - n / 2) * 0.012) / 0.45));
      c.style.opacity = (k * 0.9).toFixed(3);
      c.style.transform = `translate3d(${(off * (1 - k) * 18).toFixed(1)}px, ${(16 * (1 - k)).toFixed(1)}px, 0)`;
    });
  }

  _brand({ el }, u) {
    const m = smooth(clamp(u / 0.3));
    const t = smooth(clamp((u - 0.22) / 0.28));
    const c = smooth(clamp((u - 0.45) / 0.25));
    el.querySelector('.br-mark').style.cssText = `opacity:${m};transform:translateY(${(12 * (1 - m)).toFixed(1)}px);filter:blur(${(8 * (1 - m)).toFixed(1)}px)`;
    el.querySelector('.br-tag').style.cssText = `opacity:${t};transform:translateY(${(10 * (1 - t)).toFixed(1)}px)`;
    const ctas = el.querySelector('.br-ctas');
    ctas.style.opacity = c.toFixed(3);
    ctas.style.pointerEvents = c > 0.6 ? 'auto' : 'none';
  }
}

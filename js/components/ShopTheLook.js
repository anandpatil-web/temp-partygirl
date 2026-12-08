/**
 * ShopTheLook — the editorial shopping section after the film: two campaign
 * looks, each a large still with its own hotspots, the pieces she wears in it,
 * and look-level CTAs. Product data is whatever products.json says — the
 * prototype ships clearly marked placeholders.
 */
import { PartyFinale } from './PartyFinale.js';

const swash = (t) => t.replace(/(^|\s)([A-Z])/g, '$1<b class="cap">$2</b>');

/** Every piece seen in the looks, once each, as party polaroids — then the mirror-ball finale. */
function partyMarkup(shop, products, money, finale) {
  const ids = [...new Set(shop.looks.flatMap((l) => l.products))].filter((id) => products[id]);
  const n = String(ids.length).padStart(2, '0');
  return `
      <section class="party" aria-labelledby="party-title">
        <canvas class="party__mosaic" aria-hidden="true"></canvas>
        <div class="party__head">
          <p class="eyebrow">Seen on the floor</p>
          <h3 id="party-title">${swash('Every piece')}<br><i>she danced in.</i></h3>
          <div class="party__nav">
            <span class="party__count" aria-live="polite"><b>01</b> / ${n}</span>
            <span class="party__btns">
              <button type="button" class="pill pill--ghost" data-step="-1">Previous</button>
              <button type="button" class="pill pill--ghost" data-step="1">Next</button>
            </span>
          </div>
        </div>
        <ul class="party__track" tabindex="0" aria-label="Pieces seen in the film">
          ${ids.map((id, k) => {
            const p = products[id];
            return `<li class="polaroid" style="--tilt:${[-2.2, 1.6, -1.1, 2.4, -1.8][k % 5]}deg">
              <button type="button" class="polaroid__frame" data-pin="${id}" aria-label="Discover the ${p.name}">
                <span class="polaroid__photo"><img src="${p.image}" alt="" loading="lazy" decoding="async"><span class="polaroid__stamp" aria-hidden="true">QWEEN</span></span>
                <span class="polaroid__cap">${p.name}</span>
              </button>
              <p class="polaroid__meta"><span>${p.category}</span><span>${money(p)}</span>
                ${p.url ? `<a href="${p.url}" target="_blank" rel="noopener">Shop</a>` : ''}</p>
            </li>`;
          }).join('')}
        </ul>
        <p class="party__hint">Swipe through the night — tap a photo to see the piece.</p>
      </section>

      <section class="ballroom" aria-labelledby="finale-title">
        <canvas class="ball__lights" aria-hidden="true"></canvas>
        <div class="ball__floor" aria-hidden="true"></div>
        <div class="ball__ball" aria-hidden="true"><i class="ball__string"></i><canvas class="ball__mirror"></canvas></div>
        <div class="ball__copy">
          <h3 id="finale-title"><span>${swash('See you')}</span><span><i>on the floor?</i></span></h3>
          <div class="ball__ctas">
            <a class="pill pill--gold" href="${finale?.primaryCta?.href ?? '#edit'}">${finale?.primaryCta?.label ?? 'Shop her look'}</a>
            <a class="pill pill--ghost" href="#edit">Back to the edit</a>
          </div>
        </div>
      </section>

      ${studioMarkup(products)}`;
}

/** Make your party look — hands off to the QWEEN Look Studio (virtual try-on on qween.com). */
function studioMarkup(products) {
  const ready = Object.entries(products).filter(([, p]) => p.tryOn?.available && p.tryOn.url);
  if (!ready.length) return '';
  const surf = (p) => (p.tryOn.surface === 'HAND' ? 'hand' : 'face');
  const [, first] = ready[0];
  return `
      <section class="studio" aria-labelledby="studio-title">
        <div class="studio__copy">
          <p class="eyebrow">QWEEN Look Studio</p>
          <h3 id="studio-title">${swash('Make your')}<br><i>party look.</i></h3>
          <p class="studio__lede">Pick a piece, take a photo, and see it on you — the way she wears hers.</p>
          <ol class="studio__steps">
            <li><b>01</b><span>Pick your piece</span></li>
            <li><b>02</b><span>Open your camera or add a photo</span></li>
            <li><b>03</b><span>See your party look, save it, share it</span></li>
          </ol>
        </div>
        <div class="studio__stage">
          <div class="studio__phone" aria-hidden="true">
            <span class="studio__lens"><img class="studio__piece" src="${first.image}" alt=""></span>
            <span class="studio__corners"></span>
            <span class="studio__mode">${surf(first) === 'hand' ? 'Hand' : 'Face'} try-on</span>
            <span class="studio__shutter"></span>
          </div>
          <ul class="studio__picks" aria-label="Pieces you can try on">
            ${ready.map(([id, p], k) => `<li><button type="button" class="studio__pick${k ? '' : ' is-on'}" aria-pressed="${k ? 'false' : 'true'}"
                data-url="${p.tryOn.url}" data-img="${p.image}" data-surface="${surf(p)}" data-name="${p.name}">
                <img src="${p.image}" alt="" loading="lazy"><span>${p.name}</span><em>${surf(p) === 'hand' ? 'Hand' : 'Face'}</em></button></li>`).join('')}
          </ul>
          <a class="pill pill--gold studio__go" href="${first.tryOn.url}" target="_blank" rel="noopener">Try on ${first.name}</a>
          <p class="studio__note">Opens the QWEEN Look Studio on qween.com · your photo stays on your device.</p>
        </div>
      </section>`;
}

export class ShopTheLook {
  constructor(container, { shop, products, onPin, finale }) {
    this.root = document.createElement('section');
    this.root.className = 'shop';
    this.root.id = 'shop';
    this.root.setAttribute('aria-labelledby', 'edit-title');
    const money = (p) => p.price != null
      ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(p.price)
      : 'Price on request';

    this.root.innerHTML = `
      ${shop.edit?.length ? `
      <section class="edit" id="edit" aria-labelledby="edit-title">
        <div class="edit__head" data-reveal>
          <p class="eyebrow">The Party Girl edit</p>
          <h3 id="edit-title">${(shop.editTitle ?? 'Made to be noticed.').replace(/(^|\s)([A-Z])/g, '$1<b class="cap">$2</b>')}</h3>
        </div>
        <ul class="edit__list">
          ${shop.edit.filter((pid) => products[pid]).map((pid, k) => {
            const p = products[pid];
            return `<li class="edit__item" data-reveal style="--d:${k * 0.08}s">
              <button type="button" class="edit__stage" data-pin="${pid}" aria-label="Discover the ${p.name}">
                <img src="${p.image}" alt="" loading="lazy" decoding="async">
              </button>
              <p class="edit__cat">${p.category}</p>
              <h4 class="edit__name">${p.name}</h4>
              <p class="edit__price">${money(p)}</p>
              <div class="edit__ctas">
                ${p.url ? `<a class="btn btn--solid" href="${p.url}" target="_blank" rel="noopener">Shop</a>` : ''}
                ${p.tryOn?.available && p.tryOn.url ? `<a class="btn btn--line" href="${p.tryOn.url}" target="_blank" rel="noopener">Try on</a>` : ''}
              </div>
            </li>`;
          }).join('')}
        </ul>
      </section>` : ''}
      <p class="eyebrow seen-label" data-reveal>Seen in the film</p>
      ${shop.looks.map((look, i) => `
        <article class="look look--${i % 2 ? 'b' : 'a'}" id="${look.id}" aria-labelledby="${look.id}-title">
          <figure class="look__still" data-reveal>
            <img src="${look.image}" alt="The Party Girl in look ${look.number}, ${look.title}" loading="lazy" decoding="async">
            ${look.pins.map(([pid, x, y]) => products[pid] ? `
              <button type="button" class="hs is-on look__pin" style="left:${x * 100}%;top:${y * 100}%"
                data-pin="${pid}" aria-label="Discover the ${products[pid].name}">
                <span class="hs__ring" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M6 1.5v9M1.5 6h9"/></svg></span>
                <span class="hs__label" aria-hidden="true"><em>Look ${look.number}</em><b>${products[pid].name}</b></span>
              </button>` : '').join('')}
          </figure>
          <div class="look__copy" data-reveal>
            <p class="eyebrow">Look ${look.number}</p>
            <h3 id="${look.id}-title">${look.title}</h3>
            <p class="look__note">${look.note}</p>
            <div class="look__ctas">
              <a class="btn btn--solid" href="#${look.id}" aria-disabled="true">Shop this look</a>
              <a class="btn btn--line" href="#${look.id}" aria-disabled="true">Try on this look</a>
            </div>
            <p class="look__pending">Links and try-on connect once catalogue data is mapped.</p>
          </div>
        </article>`).join('')}
      ${partyMarkup(shop, products, money, finale)}
      <footer class="foot">
        <p class="foot__mark">QWEEN</p>
        <p>Take up space.</p>
        <p class="foot__small">Persona prototype · The Party Girl · footage © QWEEN</p>
      </footer>`;
    container.appendChild(this.root);
    this.party = new PartyFinale(this.root);

    this.root.addEventListener('click', (e) => {
      const pin = e.target.closest('[data-pin]');
      if (!pin) return;
      const r = pin.classList.contains('look__pin') ? pin.getBoundingClientRect() : null;
      onPin(pin.dataset.pin, r ? [r.left + r.width / 2, r.top + r.height / 2] : null, pin);
    });
  }
}

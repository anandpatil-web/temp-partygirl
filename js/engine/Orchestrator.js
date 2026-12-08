import { FilmRenderer } from './FilmRenderer.js';
import { LoopRenderer } from './LoopRenderer.js';
import { TypeRenderer } from './TypeRenderer.js';
import { FxRenderer } from './FxRenderer.js';
import { HotspotTracker } from '../components/HotspotTracker.js';
import { createHotspotButton } from '../components/JewelleryHotspot.js';
import { key, localU } from './keys.js';
import { ShimmerField } from './ShimmerField.js';

/**
 * Orchestrator — one persistent full-screen stage, nine scenes composed on it.
 * render(T) is a pure function of master time T: it decides which film shot,
 * dance loop, product choreography, statement and gemstone effect are live,
 * and asks each renderer to draw its state. Scenes never become "sections";
 * they are just windows of time on the same stage.
 *
 * Shopping surfaces are contextual:
 *  - film hotspots only on stable jewellery close-ups in scenes that allow them
 *  - an Explore piece link during isolated product scenes
 *  - every piece discoverable once the ensemble has settled
 */
export class Orchestrator {
  constructor(stage, { scenes, products, hotspots, video, finale, onSelect }) {
    this.stage = stage;
    this.scenes = scenes;
    this.products = products;
    this.onSelect = onSelect;
    this.layers = scenes.flatMap((s) => s.layers.map((l) => Object.assign(l, { scene: s })));
    const of = (type) => this.layers.filter((l) => l.type === type);

    this.film = new FilmRenderer(stage, video);
    this.loops = new LoopRenderer(stage, of('loop'));

    this.backdrop = document.createElement('div');
    this.backdrop.className = 'backdrop';
    this.backdrop.innerHTML = '<i class="bd-void"></i><i class="bd-studio"></i>';
    stage.appendChild(this.backdrop);
    this.black = document.createElement('div');
    this.black.className = 'black-card';
    stage.appendChild(this.black);
    // the Disco Diva black shimmer behind every product moment and black card
    this.shimmer = new ShimmerField(stage, { className: 'shimmer--stage' });

    this.typeLayers = of('type');
    this.typeBehind = new TypeRenderer(stage, this.typeLayers.filter((l) => l.layer === 'behind'), { finale });

    // the 3D stage loads lazily (three.js + models) — see ensureProducts()
    this.productLayers = of('product');
    this.productSlot = document.createElement('div');
    this.productSlot.className = 'product-slot';
    stage.appendChild(this.productSlot);
    this.products3d = null;
    this.fallback = document.createElement('div');
    this.fallback.className = 'product-fallback';
    stage.appendChild(this.fallback);

    this.fx = new FxRenderer(stage);
    this.fxLayers = of('fx');
    this.typeFront = new TypeRenderer(stage, this.typeLayers.filter((l) => l.layer !== 'behind'), { finale });

    // shopping surfaces
    this.tracker = new HotspotTracker(stage, { hotspots, products, fade: 0.12, onSelect: (item) => onSelect({ hotspot: item.h, product: item.product, at: item.pos, el: item.el }) });
    this.explore = document.createElement('button');
    this.explore.type = 'button';
    this.explore.className = 'explore-piece';
    this.explore.innerHTML = '<span class="ep-k">As worn · explore the piece</span><span class="ep-n"></span><i aria-hidden="true">+</i>';
    this.explore.addEventListener('click', () => {
      const id = this.explore.dataset.id;
      onSelect({ hotspot: { label: 'As worn in the film' }, product: products[id], at: this.lastProjected?.[id] ?? null, el: this.explore });
    });
    stage.appendChild(this.explore);
    this.ensembleRoot = document.createElement('div');
    this.ensembleRoot.className = 'ensemble-hotspots';
    stage.appendChild(this.ensembleRoot);
    this.ensembleBtns = {};

    this.sceneIndex = -1;
  }

  /** Load three.js + the GLBs (lazy; called once the intro is under way). */
  async ensureProducts() {
    if (!this.productLayers.length) return null; // no 3D in this cut — three.js never loads
    if (this.products3d || this._loading3d) return this._loading3d;
    this._loading3d = import('./ProductStage.js').then(({ ProductStage }) => {
      this.products3d = new ProductStage(this.productSlot, this.products);
      const ids = [...new Set(this.productLayers.flatMap((l) => l.items.map((i) => i.id)))];
      return Promise.all(ids.map((id) => this.products3d.load(id)));
    }).catch((err) => {
      console.warn('[Orchestrator] 3D unavailable, using product photography', err);
      this.no3d = true;
    });
    return this._loading3d;
  }

  sceneAt(T) {
    let s = this.scenes[0];
    for (const sc of this.scenes) if (T >= sc.start) s = sc;
    return s;
  }

  render(T, { beat = 0, frozen = false } = {}) {
    const scene = this.sceneAt(T);
    const live = (type) => this.layers.filter((l) => l.type === type).map((l) => ({ layer: l, u: localU(l, T) })).filter((x) => x.u >= 0);

    // film: the last-declared live shot wins (cuts)
    const film = live('film').pop();
    if (!frozen) this.film.update(film?.layer ?? null, film?.u ?? 0);
    this.loops.update(live('loop').pop()?.layer ?? null);

    // backdrop + black cards
    const bd = live('backdrop');
    const bdOn = bd.length ? Math.max(...bd.map(({ layer, u }) => key(layer.alpha, u, 1))) : 0;
    this.backdrop.style.opacity = bdOn.toFixed(3);
    this.backdrop.dataset.style = bd[bd.length - 1]?.layer.style ?? 'void';
    const blackOn = live('black').length > 0;
    this.black.style.opacity = blackOn ? '1' : '0';
    const bdStyle = bd[bd.length - 1]?.layer.style;
    this.shimmer.set(bdOn > 0.01 || blackOn, blackOn && !bdOn ? 0.55 : bdStyle === 'studio' ? 0.85 : 1);
    this.shimmer.tick();

    // products
    const prod = live('product');
    let projected = {};
    if (prod.length && !this.products3d && !this.no3d) this.ensureProducts();
    if (this.products3d) projected = this.products3d.update(prod);
    else this.fallbackUpdate(prod);
    this.lastProjected = projected;

    // type + fx
    this.typeBehind.update(T);
    this.typeFront.update(T);
    this.fx.update(this.fxLayers, T, 0); // no transition effects in this cut

    // shopping surfaces
    const filmHot = scene.hotspots && film?.layer.hotspots;
    this.tracker.update(filmHot ? this.film.presented : -1, this.film.mapper(), this.stage.clientWidth);

    // Explore piece: an isolated product layer, or a held film close-up of the piece
    const ex = prod.find(({ layer }) => layer.explore) || (film?.layer.explore ? film : null);
    const exOn = ex && ex.u > 0.18 && ex.u < 0.95;
    this.explore.classList.toggle('is-on', !!exOn);
    if (exOn && this.explore.dataset.id !== ex.layer.explore) {
      this.explore.dataset.id = ex.layer.explore;
      this.explore.querySelector('.ep-n').textContent = this.products[ex.layer.explore].name;
      this.explore.setAttribute('aria-label', `Explore the ${this.products[ex.layer.explore].name}`);
    }
    this.explore.tabIndex = exOn ? 0 : -1;

    const ens = prod.find(({ layer }) => layer.ensemble);
    this.ensembleUpdate(ens && ens.u > (ens.layer.settleAt ?? 0.72) ? ens.layer : null, projected);

    if (this.stage.dataset.scene !== scene.id) {
      this.stage.dataset.scene = scene.id;
      this.stage.classList.toggle('is-energy', !!scene.energy);
    }
    return { scene, film, prod };
  }

  /** Every piece in the settled ensemble gets its own discovery point. */
  ensembleUpdate(layer, projected) {
    const ids = layer ? layer.items.map((i) => i.id) : [];
    for (const [id, btn] of Object.entries(this.ensembleBtns)) {
      if (!ids.includes(id)) { btn.classList.remove('is-on'); btn.tabIndex = -1; }
    }
    for (const id of ids) {
      const p = projected[id];
      if (!p) continue;
      let btn = this.ensembleBtns[id];
      if (!btn) {
        btn = createHotspotButton({
          label: 'Made to be noticed', productName: this.products[id].name,
          onSelect: () => this.onSelect({ hotspot: { label: 'From the Party Girl edit' }, product: this.products[id], at: this.lastProjected?.[id] ?? null, el: btn }),
        });
        this.ensembleRoot.appendChild(btn);
        this.ensembleBtns[id] = btn;
      }
      btn.classList.add('is-on');
      btn.tabIndex = 0;
      btn.style.opacity = '1';
      btn.style.transform = `translate3d(${p[0].toFixed(1)}px, ${(p[1] + this.stage.clientHeight * 0.13).toFixed(1)}px, 0)`;
      btn.classList.toggle('hs--flip', p[0] > this.stage.clientWidth * 0.62);
    }
  }

  /** No WebGL: product photography (real hero cut-outs) with the same timing. */
  fallbackUpdate(prod) {
    if (!this.no3d) { this.fallback.style.opacity = '0'; return; }
    const it = prod[0];
    if (!it) { this.fallback.style.opacity = '0'; return; }
    const item = it.layer.items[0];
    const p = this.products[item.id];
    if (this.fallback.dataset.id !== item.id) { this.fallback.dataset.id = item.id; this.fallback.style.backgroundImage = `url(${p.image})`; }
    this.fallback.style.opacity = '1';
    const s = key(item.s, it.u, 1), x = key(item.x, it.u, 0), ry = key(item.ry, it.u, 0);
    this.fallback.style.transform = `translate3d(${(x * 9).toFixed(1)}vw, 0, 0) scale(${(s * 0.9).toFixed(3)}) scaleX(${Math.cos(ry * 0.5).toFixed(3)})`;
  }

  freeze() { this.film.freeze(); this.loops.freeze(); }
  unfreeze() { this.film.unfreeze(); this.loops.unfreeze(); }
}

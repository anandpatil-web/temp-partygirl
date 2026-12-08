import { positionAt, windowVisibility } from '../lib/geometry.js';
import { createHotspotButton } from './JewelleryHotspot.js';

/**
 * HotspotTracker — places every enabled hotspot on the frame that is actually
 * on screen (presented media time), following its keyframes, through the
 * same object-fit: cover mapping the video uses. A hotspot is hidden outside
 * its shot window or whenever its point leaves the visible frame.
 */
export class HotspotTracker {
  constructor(container, { hotspots, products, fade, onSelect }) {
    this.root = document.createElement('div');
    this.root.className = 'hotspots';
    container.appendChild(this.root);
    this.fade = fade;
    this.onSelect = onSelect;
    this.items = [];
    this.setHotspots(hotspots, products);
  }

  setHotspots(hotspots, products) {
    this.root.replaceChildren();
    this.items = hotspots
      .filter((h) => h.enabled && products[h.productId])
      .map((h) => {
        const product = products[h.productId];
        const item = { h, product, seen: false, pos: null, visible: false };
        item.el = createHotspotButton({
          label: h.label,
          productName: product.name,
          onSelect: () => this.onSelect(item),
        });
        this.root.appendChild(item.el);
        return item;
      });
  }

  /** @param t presented video time; @param map source(0–1) → stage px or null */
  update(t, map, stageW) {
    let any = 0;
    for (const item of this.items) {
      const { h, el } = item;
      let v = windowVisibility(t, h.start, h.end, this.fade);
      const p = v > 0 ? positionAt(h.keyframes, t) : null;
      const px = p ? map(p[0], p[1]) : null;
      if (!px) v = 0;
      if (v <= 0.001) {
        if (item.visible) {
          item.visible = false;
          el.classList.remove('is-on');
          el.tabIndex = -1;
        }
        continue;
      }
      any = Math.max(any, v);
      if (!item.visible) {
        item.visible = true;
        el.classList.add('is-on');
        el.tabIndex = 0;
        if (!item.seen) { item.seen = true; el.classList.add('is-new'); setTimeout(() => el.classList.remove('is-new'), 1600); }
      }
      item.pos = px;
      el.style.opacity = v.toFixed(3);
      el.style.transform = `translate3d(${px[0].toFixed(1)}px, ${px[1].toFixed(1)}px, 0)`;
      // label opens toward the side with more room
      el.classList.toggle('hs--flip', px[0] > stageW * (stageW < 760 ? 0.5 : 0.62));
    }
    return any;
  }

  hide(hidden) { this.root.classList.toggle('is-hidden', hidden); }
}

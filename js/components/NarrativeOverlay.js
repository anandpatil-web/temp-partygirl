import { clamp, smooth } from '../lib/geometry.js';

const ENTER = 0.45; // video seconds
const EXIT = 0.35;

/**
 * NarrativeOverlay — the persona's lines, each shown across its own video-time
 * window with its own entrance/exit. Driven by time, so scrolling back
 * reverses every reveal exactly.
 */
export class NarrativeOverlay {
  constructor(container, chapters, { startTime = 0 } = {}) {
    this.startTime = startTime;
    this.root = document.createElement('div');
    this.root.className = 'narrative';
    this.root.setAttribute('aria-live', 'off');
    container.appendChild(this.root);
    this.items = [];
    this.setChapters(chapters);
  }

  setChapters(chapters) {
    this.root.replaceChildren();
    this.items = [];
    for (const ch of chapters) {
      for (const line of ch.lines) {
        const el = document.createElement('p');
        el.className = `nl nl--${line.size} nl--${line.style} nl--${line.align}`;
        el.style.color = line.color || '';
        el.innerHTML = line.text.split('\n').map((s) => `<span>${escapeHtml(s)}</span>`).join('');
        this.root.appendChild(el);
        this.items.push({ line, el });
      }
    }
    this.layout();
  }

  layout() {
    for (const { line, el } of this.items) {
      // right-aligned lines are anchored by their right edge so they never get squeezed
      if (line.align === 'right') { el.style.left = 'auto'; el.style.right = `${(1 - line.x) * 100}%`; }
      else { el.style.right = 'auto'; el.style.left = `${line.x * 100}%`; }
      el.style.top = `${line.y * 100}%`;
    }
  }

  update(t) {
    for (const { line, el } of this.items) {
      // a line that begins at the very first frame is already on screen at load
      const inV = line.start <= this.startTime + 0.01 ? 1 : smooth(clamp((t - line.start) / ENTER));
      const outV = smooth(clamp((line.end - t) / EXIT));
      const v = t < line.start || t > line.end ? 0 : Math.min(inV, outV);
      if (v <= 0.001) {
        if (el.style.visibility !== 'hidden') { el.style.visibility = 'hidden'; el.style.opacity = '0'; }
        continue;
      }
      const entering = inV < outV;
      const kind = entering ? line.enter : line.exit;
      const r = 1 - v;
      let ty = 0, blur = 0;
      if (kind === 'rise') ty = entering ? 26 * r : -18 * r;
      if (kind === 'blur') { blur = 12 * r; ty = entering ? 10 * r : 0; }
      el.style.visibility = 'visible';
      el.style.opacity = v.toFixed(3);
      el.style.setProperty('--ty', `${ty.toFixed(1)}px`);
      el.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : 'none';
    }
  }

  hide(hidden) { this.root.classList.toggle('is-hidden', hidden); }
}

function escapeHtml(s) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/**
 * HotspotEditor — list, select, add and delete hotspots; edit their window,
 * label, product and keyframes; and edit the assigned product's data.
 * Clicking the frame (handled in editor.js) calls placeKeyframe().
 */
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f2 = (n) => Number(n).toFixed(2);

export class HotspotEditor {
  constructor(root, { S, bus, now, seek }) {
    Object.assign(this, { root, S, bus, now, seek });
    root.addEventListener('click', (e) => this.onClick(e));
    root.addEventListener('change', (e) => this.onChange(e));
    root.addEventListener('input', (e) => { if (e.target.matches('textarea, input[type=text], input[type=url]')) this.onChange(e, true); });
  }

  get sel() { return this.S.hotspots.find((h) => h.id === this.S.selectedHotspot) ?? null; }

  render() {
    const { S } = this;
    const h = this.sel;
    const productOpts = Object.entries(S.products).map(([id, p]) => `<option value="${id}" ${h?.productId === id ? 'selected' : ''}>${id} · ${esc(p.name)}</option>`).join('');
    this.root.innerHTML = `
      <div class="block">
        <div class="row between"><h3>Hotspots <small>${S.hotspots.length}</small></h3><button data-act="add">+ New at playhead</button></div>
        <ol class="list">
          ${[...S.hotspots].sort((a, b) => a.start - b.start).map((x) => `
            <li class="${x.id === S.selectedHotspot ? 'is-sel' : ''} ${x.enabled ? '' : 'is-off'}">
              <button data-act="select" data-id="${x.id}">
                <b>${f2(x.start)}–${f2(x.end)}s</b> <span>${esc(S.products[x.productId]?.name ?? x.productId)}</span>
                <em>${esc(x.label)}${x.enabled ? '' : ' · off'}${x.confidence === 'estimate' ? ' · estimate' : ''}</em>
              </button>
            </li>`).join('')}
        </ol>
      </div>
      ${h ? `
      <div class="block">
        <div class="row between"><h3>${esc(h.id)}</h3>
          <span><button data-act="go-start">⇤ start</button> <button data-act="preview">▶ preview</button> <button data-act="delete" class="danger">Delete</button></span></div>
        <label class="fld"><span>Editorial label</span><input type="text" data-k="label" value="${esc(h.label)}"></label>
        <label class="fld"><span>Product</span><select data-k="productId">${productOpts}</select></label>
        <div class="row">
          <label class="fld"><span>Start (s)</span><input type="number" step="0.04" data-k="start" value="${f2(h.start)}"></label>
          <button data-act="start-now" title="Set start to playhead">= now</button>
          <label class="fld"><span>End (s)</span><input type="number" step="0.04" data-k="end" value="${f2(h.end)}"></label>
          <button data-act="end-now" title="Set end to playhead">= now</button>
        </div>
        <div class="row">
          <label class="chk"><input type="checkbox" data-k="enabled" ${h.enabled ? 'checked' : ''}> Enabled in the experience</label>
          <label class="fld inline"><span>Confidence</span><select data-k="confidence">
            ${['measured', 'estimate'].map((c) => `<option ${h.confidence === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        </div>
        <h4>Keyframes <small>click the frame to add one at the playhead</small></h4>
        <table class="kf"><thead><tr><th>t (s)</th><th>x</th><th>y</th><th></th></tr></thead><tbody>
          ${h.keyframes.map((k, i) => `<tr class="${Math.abs(k[0] - this.now()) < 0.5 / this.S.fps ? 'is-now' : ''}">
            <td><input type="number" step="0.04" data-kf="${i}" data-c="0" value="${f2(k[0])}"></td>
            <td><input type="number" step="0.005" data-kf="${i}" data-c="1" value="${k[1].toFixed(3)}"></td>
            <td><input type="number" step="0.005" data-kf="${i}" data-c="2" value="${k[2].toFixed(3)}"></td>
            <td><button data-act="kf-go" data-i="${i}" title="Go to this frame">go</button> <button data-act="kf-del" data-i="${i}" class="danger" title="Delete">×</button></td>
          </tr>`).join('')}
        </tbody></table>
      </div>
      ${this.productForm(h.productId)}` : '<p class="empty">Select a hotspot, or create one at the playhead.</p>'}`;
  }

  productForm(pid) {
    const p = this.S.products[pid];
    if (!p) return '';
    return `<div class="block">
      <div class="row between"><h3>Product <small>${esc(pid)}</small></h3><button data-act="new-product">+ New product</button></div>
      <label class="chk"><input type="checkbox" data-p="placeholder" ${p.placeholder ? 'checked' : ''}> Placeholder data (shown as such in the experience)</label>
      <label class="fld"><span>Name</span><input type="text" data-p="name" value="${esc(p.name)}"></label>
      <div class="row">
        <label class="fld"><span>Category</span><input type="text" data-p="category" value="${esc(p.category)}"></label>
        <label class="fld"><span>Price (₹, empty = on request)</span><input type="number" data-p="price" value="${p.price ?? ''}"></label>
      </div>
      <label class="fld"><span>Description</span><textarea rows="3" data-p="description">${esc(p.description)}</textarea></label>
      <label class="fld"><span>Image</span><input type="text" data-p="image" value="${esc(p.image)}"></label>
      <label class="fld"><span>Product URL</span><input type="url" data-p="url" value="${esc(p.url ?? '')}" placeholder="https://…"></label>
      <div class="row">
        <label class="fld"><span>Catalogue slug</span><input type="text" data-p="catalogueSlug" value="${esc(p.catalogueSlug ?? '')}"></label>
        <label class="fld"><span>Product code</span><input type="text" data-p="productCode" value="${esc(p.productCode ?? '')}"></label>
      </div>
      <div class="row">
        <label class="chk"><input type="checkbox" data-p="tryOn.available" ${p.tryOn?.available ? 'checked' : ''}> Try-on available</label>
        <label class="fld inline"><span>Surface</span><select data-p="tryOn.surface">
          ${['', 'FACE', 'HAND'].map((s) => `<option value="${s}" ${(p.tryOn?.surface ?? '') === s ? 'selected' : ''}>${s || '—'}</option>`).join('')}</select></label>
      </div>
      <label class="fld"><span>Try-on URL</span><input type="url" data-p="tryOn.url" value="${esc(p.tryOn?.url ?? '')}"></label>
    </div>`;
  }

  placeKeyframe(x, y, { quiet = false } = {}) {
    const h = this.sel;
    if (!h) return;
    const t = Math.round(this.now() * 1000) / 1000;
    const tol = 0.5 / this.S.fps;
    const existing = h.keyframes.find((k) => Math.abs(k[0] - t) < tol);
    if (existing) { existing[1] = x; existing[2] = y; }
    else { h.keyframes.push([t, x, y]); h.keyframes.sort((a, b) => a[0] - b[0]); }
    if (t < h.start) h.start = t;
    if (t > h.end) h.end = t;
    if (!quiet) { this.render(); this.bus.emit(); }
  }

  onClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const { S } = this;
    const h = this.sel;
    const t = Math.round(this.now() * 100) / 100;
    switch (b.dataset.act) {
      case 'select': S.selectedHotspot = b.dataset.id; { const x = this.sel; if (x && (this.now() < x.start || this.now() > x.end)) this.seek(x.start + 0.02); } break;
      case 'add': {
        const id = `hs-${Date.now().toString(36)}`;
        S.hotspots.push({ id, productId: Object.keys(S.products)[0], label: 'New discovery', start: t, end: t + 0.8, enabled: true, confidence: 'measured', keyframes: [] });
        S.selectedHotspot = id;
        break;
      }
      case 'delete': if (h && confirm(`Delete ${h.id}?`)) { S.hotspots = S.hotspots.filter((x) => x !== h); S.selectedHotspot = null; } break;
      case 'start-now': h.start = t; break;
      case 'end-now': h.end = t; break;
      case 'go-start': this.seek(h.start); break;
      case 'preview': this.previewRun(h); return;
      case 'kf-go': this.seek(h.keyframes[+b.dataset.i][0]); break;
      case 'kf-del': h.keyframes.splice(+b.dataset.i, 1); break;
      case 'new-product': {
        const id = `pg-${String(Object.keys(S.products).length + 1).padStart(2, '0')}`;
        S.products[id] = { placeholder: true, name: 'New piece', category: '', description: '', price: null, image: '', url: null, catalogueSlug: null, productCode: null, tryOn: { available: false, surface: null } };
        if (h) h.productId = id;
        break;
      }
      default: return;
    }
    this.render();
    this.bus.emit();
  }

  onChange(e, live = false) {
    const el = e.target;
    const h = this.sel;
    if (!h) return;
    if (el.dataset.k) {
      const k = el.dataset.k;
      h[k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? +el.value : el.value;
    } else if (el.dataset.kf) {
      const kf = h.keyframes[+el.dataset.kf];
      kf[+el.dataset.c] = +el.value;
      if (el.dataset.c === '0') h.keyframes.sort((a, b) => a[0] - b[0]);
    } else if (el.dataset.p) {
      const p = this.S.products[h.productId];
      const path = el.dataset.p.split('.');
      let v = el.type === 'checkbox' ? el.checked : el.value;
      if (el.type === 'number') v = el.value === '' ? null : +el.value;
      if (v === '' && ['url', 'catalogueSlug', 'productCode', 'surface'].includes(path.at(-1))) v = null;
      if (path.length === 2) { p[path[0]] ??= {}; p[path[0]][path[1]] = v; } else p[path[0]] = v;
    } else return;
    if (!live) this.render();
    this.bus.emit();
  }

  /** Play the hotspot's window in real time so its tracking can be checked. */
  previewRun(h) {
    this.seek(h.start);
    const v = document.querySelector('#video');
    const stop = () => { if (v.currentTime >= h.end) { v.pause(); v.removeEventListener('timeupdate', stop); } };
    v.addEventListener('timeupdate', stop);
    setTimeout(() => v.play(), 60);
  }
}

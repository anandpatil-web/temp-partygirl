/**
 * PacingEditor — the non-linear scroll mapping: how much scroll (vh) each
 * slice of the film gets. Shows the total length and the split by section.
 */
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class PacingEditor {
  constructor(root, { S, bus, now, seek }) {
    Object.assign(this, { root, S, bus, now, seek });
    root.addEventListener('change', (e) => this.onChange(e));
    root.addEventListener('click', (e) => this.onClick(e));
  }

  render() {
    const P = this.S.pacing;
    const sc = P.scale ?? 1;
    const total = P.segments.reduce((a, s) => a + s.vh, 0) * sc + (P.finaleVh ?? 0) * sc;
    let prev = P.startAt ?? 0;
    this.root.innerHTML = `
      <div class="block">
        <h3>Scroll pacing <small>total ≈ ${Math.round(total)}vh</small></h3>
        <p class="note">Each row plays the film from the previous “to” up to its own across that much scroll. Give product macros more vh than transitions. Target 800–1200vh.</p>
        <div class="row">
          <label class="fld"><span>Scale ×</span><input type="number" step="0.02" data-g="scale" value="${sc}"></label>
          <label class="fld"><span>Start at (s)</span><input type="number" step="0.04" data-g="startAt" value="${P.startAt ?? 0}"></label>
          <label class="fld"><span>Finale hold (vh)</span><input type="number" step="5" data-g="finaleVh" value="${P.finaleVh ?? 0}"></label>
        </div>
        <table class="kf pacing"><thead><tr><th>from</th><th>to (s)</th><th>vh</th><th>vh / s</th><th>note</th><th></th></tr></thead><tbody>
        ${P.segments.map((s, i) => {
          const from = prev; prev = s.to;
          const rate = (s.vh * sc) / Math.max(0.01, s.to - from);
          return `<tr><td>${from.toFixed(2)}</td>
            <td><input type="number" step="0.04" data-i="${i}" data-k="to" value="${s.to}"></td>
            <td><input type="number" step="5" data-i="${i}" data-k="vh" value="${s.vh}"></td>
            <td><i class="rate" style="--w:${Math.min(100, rate)}%">${rate.toFixed(0)}</i></td>
            <td><input type="text" data-i="${i}" data-k="note" value="${esc(s.note ?? '')}"></td>
            <td><button data-act="del" data-i="${i}" class="danger">×</button></td></tr>`;
        }).join('')}
        </tbody></table>
        <button data-act="add">+ Segment</button>
      </div>
      <div class="block">
        <div class="row between"><h3>Stops <small>${(P.anchors ?? []).length} in the film + ${(P.finaleStops ?? []).length} in the finale</small></h3>
          <button data-act="add-stop">+ Stop at playhead</button></div>
        <p class="note">Anchored scrolling: one scroll gesture plays the film to the next stop and holds. Put a stop on every line you want read and every piece you want tapped (inside the hotspot's window).</p>
        <div class="row">
          <label class="fld"><span>Play speed ×</span><input type="number" step="0.1" data-g="playbackRate" value="${P.playbackRate ?? 1}"></label>
          <label class="fld"><span>Max step (s)</span><input type="number" step="0.1" data-g="maxStepSeconds" value="${P.maxStepSeconds ?? 3.2}"></label>
          <label class="fld"><span>Rewind speed ×</span><input type="number" step="0.1" data-g="reverseRate" value="${P.reverseRate ?? 1.6}"></label>
        </div>
        <table class="kf"><thead><tr><th>t (s)</th><th>note</th><th>gap</th><th></th></tr></thead><tbody>
        ${(P.anchors ?? []).map((a, i, arr) => `<tr>
            <td><input type="number" step="0.04" data-a="${i}" data-k="t" value="${a.t}"></td>
            <td><input type="text" data-a="${i}" data-k="note" value="${esc(a.note ?? '')}"></td>
            <td>${i ? (a.t - arr[i - 1].t).toFixed(1) + 's' : '—'}</td>
            <td><button data-act="stop-go" data-i="${i}">go</button> <button data-act="stop-now" data-i="${i}" title="Move to playhead">= now</button> <button data-act="stop-del" data-i="${i}" class="danger">×</button></td></tr>`).join('')}
        </tbody></table>
        <label class="fld"><span>Finale stops (0–1, comma separated)</span><input type="text" data-g="finaleStops" value="${(P.finaleStops ?? []).join(', ')}"></label>
      </div>`;
  }

  onChange(e) {
    const el = e.target;
    const P = this.S.pacing;
    if (el.dataset.g === 'finaleStops') P.finaleStops = el.value.split(',').map(Number).filter((n) => n > 0 && n <= 1).sort((a, b) => a - b);
    else if (el.dataset.g) P[el.dataset.g] = +el.value;
    else if (el.dataset.a != null) {
      const a = P.anchors[+el.dataset.a];
      a[el.dataset.k] = el.dataset.k === 'note' ? el.value : +el.value;
      P.anchors.sort((x, y) => x.t - y.t);
    }
    else if (el.dataset.i != null) {
      const s = P.segments[+el.dataset.i];
      s[el.dataset.k] = el.dataset.k === 'note' ? el.value : +el.value;
      P.segments.sort((a, b) => a.to - b.to);
    } else return;
    this.render();
    this.bus.emit();
  }

  onClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const P = this.S.pacing;
    if (b.dataset.act === 'add') { const last = P.segments.at(-1); P.segments.push({ to: Math.min(52, (last?.to ?? 0) + 2), vh: 60, note: '' }); }
    if (b.dataset.act === 'del') P.segments.splice(+b.dataset.i, 1);
    const t = Math.round(this.now() * 100) / 100;
    P.anchors ??= [];
    if (b.dataset.act === 'add-stop') { P.anchors.push({ t, note: '' }); P.anchors.sort((x, y) => x.t - y.t); }
    if (b.dataset.act === 'stop-del') P.anchors.splice(+b.dataset.i, 1);
    if (b.dataset.act === 'stop-now') { P.anchors[+b.dataset.i].t = t; P.anchors.sort((x, y) => x.t - y.t); }
    if (b.dataset.act === 'stop-go') { this.seek(P.anchors[+b.dataset.i].t); return; }
    this.render();
    this.bus.emit();
  }
}

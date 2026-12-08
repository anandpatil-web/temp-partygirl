/**
 * ChapterTimelineEditor — chapters and their narrative lines: timing, copy,
 * alignment, position, colour and entrance/exit animation. With a line
 * selected, clicking the frame sets its position.
 */
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f2 = (n) => Number(n).toFixed(2);
const opts = (list, cur) => list.map((x) => `<option ${x === cur ? 'selected' : ''}>${x}</option>`).join('');

export class ChapterTimelineEditor {
  constructor(root, { S, bus, now, seek }) {
    Object.assign(this, { root, S, bus, now, seek });
    root.addEventListener('click', (e) => this.onClick(e));
    root.addEventListener('change', (e) => this.onChange(e));
    root.addEventListener('input', (e) => { if (e.target.matches('textarea, input[type=text], input[type=color]')) this.onChange(e, true); });
  }

  findLine(id) {
    for (const ch of this.S.chapters) { const l = ch.lines.find((x) => x.id === id); if (l) return { ch, l }; }
    return null;
  }

  render() {
    const { S } = this;
    this.root.innerHTML = S.chapters.map((ch, ci) => `
      <div class="block chapter">
        <div class="row">
          <label class="fld w-num"><span>No.</span><input type="text" data-ch="${ci}" data-k="number" value="${esc(ch.number)}"></label>
          <label class="fld grow"><span>Chapter title</span><input type="text" data-ch="${ci}" data-k="title" value="${esc(ch.title)}"></label>
        </div>
        <div class="row">
          <label class="fld"><span>Start (s)</span><input type="number" step="0.04" data-ch="${ci}" data-k="start" value="${f2(ch.start)}"></label>
          <label class="fld"><span>End (s)</span><input type="number" step="0.04" data-ch="${ci}" data-k="end" value="${f2(ch.end)}"></label>
          <button data-act="ch-go" data-ch="${ci}">go</button>
          <button data-act="add-line" data-ch="${ci}">+ line at playhead</button>
        </div>
        ${ch.lines.map((l) => this.lineForm(l)).join('')}
      </div>`).join('');
  }

  lineForm(l) {
    const sel = l.id === this.S.selectedLine;
    return `<div class="line ${sel ? 'is-sel' : ''}" data-line="${l.id}">
      <div class="row between"><button data-act="select-line" data-id="${l.id}" class="linkish">${sel ? '● Placing this line — click the frame' : '○ Select to place on frame'}</button>
        <span><button data-act="line-go" data-id="${l.id}">go</button> <button data-act="del-line" data-id="${l.id}" class="danger">×</button></span></div>
      <label class="fld"><span>Text (new line = line break)</span><textarea rows="2" data-l="${l.id}" data-k="text">${esc(l.text)}</textarea></label>
      <div class="row">
        <label class="fld"><span>Start</span><input type="number" step="0.04" data-l="${l.id}" data-k="start" value="${f2(l.start)}"></label>
        <button data-act="line-start" data-id="${l.id}">= now</button>
        <label class="fld"><span>End</span><input type="number" step="0.04" data-l="${l.id}" data-k="end" value="${f2(l.end)}"></label>
        <button data-act="line-end" data-id="${l.id}">= now</button>
      </div>
      <div class="row">
        <label class="fld"><span>x</span><input type="number" step="0.01" min="0" max="1" data-l="${l.id}" data-k="x" value="${l.x}"></label>
        <label class="fld"><span>y</span><input type="number" step="0.01" min="0" max="1" data-l="${l.id}" data-k="y" value="${l.y}"></label>
        <label class="fld"><span>Align</span><select data-l="${l.id}" data-k="align">${opts(['left', 'center', 'right'], l.align)}</select></label>
        <label class="fld"><span>Colour</span><input type="color" data-l="${l.id}" data-k="color" value="${l.color || '#F3ECE3'}"></label>
      </div>
      <div class="row">
        <label class="fld"><span>Size</span><select data-l="${l.id}" data-k="size">${opts(['display', 'xl', 'l', 'm'], l.size)}</select></label>
        <label class="fld"><span>Style</span><select data-l="${l.id}" data-k="style">${opts(['serif', 'serif-italic', 'sans'], l.style)}</select></label>
        <label class="fld"><span>Enter</span><select data-l="${l.id}" data-k="enter">${opts(['rise', 'blur', 'fade'], l.enter)}</select></label>
        <label class="fld"><span>Exit</span><select data-l="${l.id}" data-k="exit">${opts(['fade', 'rise', 'blur'], l.exit)}</select></label>
      </div>
    </div>`;
  }

  placeSelected(x, y) {
    const f = this.findLine(this.S.selectedLine);
    if (!f) return;
    f.l.x = Math.round(x * 100) / 100;
    f.l.y = Math.round(y * 100) / 100;
    this.render();
    this.bus.emit();
  }

  onClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const { S } = this;
    const t = Math.round(this.now() * 100) / 100;
    const f = b.dataset.id ? this.findLine(b.dataset.id) : null;
    const ch = b.dataset.ch != null ? S.chapters[+b.dataset.ch] : null;
    switch (b.dataset.act) {
      case 'select-line': S.selectedLine = S.selectedLine === b.dataset.id ? null : b.dataset.id; if (S.selectedLine && f) this.seek((f.l.start + f.l.end) / 2); break;
      case 'line-go': this.seek(f.l.start + 0.5); break;
      case 'line-start': f.l.start = t; break;
      case 'line-end': f.l.end = t; break;
      case 'del-line': if (confirm('Delete this line?')) f.ch.lines = f.ch.lines.filter((x) => x !== f.l); break;
      case 'ch-go': this.seek(ch.start); break;
      case 'add-line': {
        const id = `${ch.id}-${Date.now().toString(36)}`;
        ch.lines.push({ id, text: 'New line', start: t, end: t + 2, x: 0.06, y: 0.74, align: 'left', size: 'xl', style: 'serif-italic', color: '#F3ECE3', enter: 'blur', exit: 'fade' });
        ch.lines.sort((a, b2) => a.start - b2.start);
        S.selectedLine = id;
        break;
      }
      default: return;
    }
    this.render();
    this.bus.emit();
  }

  onChange(e, live = false) {
    const el = e.target;
    const val = el.type === 'number' ? +el.value : el.value;
    if (el.dataset.l) {
      const f = this.findLine(el.dataset.l);
      if (!f) return;
      f.l[el.dataset.k] = val;
    } else if (el.dataset.ch != null) {
      this.S.chapters[+el.dataset.ch][el.dataset.k] = val;
    } else return;
    if (!live) this.render();
    this.bus.emit();
  }
}

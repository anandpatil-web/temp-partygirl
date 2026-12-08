import { loadPersona, draftKey } from '../lib/config-loader.js';
import { makeCoverMapper, makeCoverUnmapper, positionAt, windowVisibility } from '../lib/geometry.js';
import { HotspotEditor } from './HotspotEditor.js';
import { ChapterTimelineEditor } from './ChapterTimelineEditor.js';
import { PacingEditor } from './PacingEditor.js';

/**
 * Development-only persona editor. Loads the same config the experience uses
 * (plus any saved draft), lets you scrub frame by frame, place and track
 * hotspots, edit narrative copy and scroll pacing, then export JSON or save a
 * draft that index.html?draft=1 previews.
 */
const $ = (s) => document.querySelector(s);
const slug = 'party-girl';

const data = await loadPersona(slug);
let draft = null;
try { draft = JSON.parse(localStorage.getItem(draftKey(slug)) || 'null'); } catch { /* none */ }

export const S = {
  config: data.config,
  fps: data.config.video.fps,
  source: data.config.video.source,
  chapters: structuredClone(draft?.chapters ?? data.chapters),
  hotspots: structuredClone(draft?.hotspots ?? data.hotspots),
  products: structuredClone(draft?.products ?? data.products),
  pacing: structuredClone(draft?.pacing ?? data.config.pacing),
  aspect: 'source',
  selectedHotspot: null,
  selectedLine: null,
  placing: 'hotspot', // what a click on the frame places: hotspot keyframe | line position
  dirty: false,
};

const video = $('#video');
const frame = $('#frame');
const ovText = $('#ov-text');
const ovHs = $('#ov-hs');
const full = { x: 0, y: 0, w: 1, h: 1 };
video.src = data.config.video.variants.find((v) => v.id === '1080')?.src ?? data.config.video.variants[0].src;

export const bus = {
  listeners: new Set(),
  emit() { this.listeners.forEach((f) => f()); S.dirty = true; renderOverlays(); renderTimeline(); },
  on(f) { this.listeners.add(f); },
};

export const now = () => video.currentTime;
export function seek(t) {
  video.pause();
  video.currentTime = Math.max(0, Math.min(video.duration || 52, t));
}

/* ── tabs ── */
const hotspotEditor = new HotspotEditor($('#tab-hotspots'), { S, bus, now, seek });
const chapterEditor = new ChapterTimelineEditor($('#tab-chapters'), { S, bus, now, seek });
const pacingEditor = new PacingEditor($('#tab-pacing'), { S, bus, now, seek });
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  document.querySelectorAll('.tab').forEach((t) => { t.hidden = t.id !== `tab-${b.dataset.tab}`; });
  S.placing = b.dataset.tab === 'chapters' ? 'line' : 'hotspot';
  $('#mode-hint').textContent = S.placing === 'line'
    ? 'Click the frame to position the selected line (its anchor corner)'
    : 'Click the frame to place a keyframe for the selected hotspot · drag a marker to move it';
  if (b.dataset.tab === 'pacing') pacingEditor.render();
}));

/* ── aspect preview ── */
document.querySelectorAll('[data-aspect]').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('[data-aspect]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  S.aspect = b.dataset.aspect;
  frame.dataset.aspect = S.aspect;
  requestAnimationFrame(renderOverlays);
}));
frame.dataset.aspect = 'source';

function mapper() {
  const w = frame.clientWidth, h = frame.clientHeight;
  return makeCoverMapper(S.source, full, w, h, 2000);
}
function unmapper() {
  return makeCoverUnmapper(S.source, full, frame.clientWidth, frame.clientHeight);
}

/* ── overlays on the frame ── */
function renderOverlays() {
  const t = now();
  const map = mapper();
  const W = frame.clientWidth, H = frame.clientHeight;
  // hotspots
  ovHs.replaceChildren();
  const showAll = $('#show-all').checked;
  for (const h of S.hotspots) {
    const isSel = h.id === S.selectedHotspot;
    if (!isSel && !showAll) continue;
    const inWin = t >= h.start && t <= h.end;
    // keyframe dots (ghosts) for the selected hotspot
    if (isSel) {
      for (const k of h.keyframes) {
        const p = map(k[1], k[2]);
        if (!p) continue;
        const g = document.createElement('i');
        g.className = 'kf-ghost' + (Math.abs(k[0] - t) < 0.5 / S.fps ? ' is-now' : '');
        g.style.transform = `translate(${p[0]}px, ${p[1]}px)`;
        g.title = `${k[0].toFixed(2)} s`;
        ovHs.appendChild(g);
      }
    }
    if (!inWin && !isSel) continue;
    const pos = positionAt(h.keyframes, t);
    if (!pos) continue;
    const p = map(pos[0], pos[1]);
    if (!p) continue;
    const m = document.createElement('button');
    m.type = 'button';
    m.className = 'marker' + (isSel ? ' is-sel' : '') + (inWin ? '' : ' is-out') + (h.enabled ? '' : ' is-off');
    m.style.transform = `translate(${p[0]}px, ${p[1]}px)`;
    m.style.opacity = inWin ? Math.max(0.35, windowVisibility(t, h.start, h.end, S.config.hotspotFade)) : 0.35;
    m.dataset.id = h.id;
    m.innerHTML = `<span>${S.products[h.productId]?.name ?? h.productId}</span>`;
    const offFrame = p[0] < 0 || p[1] < 0 || p[0] > W || p[1] > H;
    if (offFrame) m.classList.add('is-offframe');
    ovHs.appendChild(m);
  }
  // narrative
  ovText.hidden = !$('#show-text').checked;
  ovText.replaceChildren();
  if (!ovText.hidden) {
    for (const ch of S.chapters) for (const l of ch.lines) {
      const sel = l.id === S.selectedLine;
      if (!(t >= l.start && t <= l.end) && !sel) continue;
      const el = document.createElement('p');
      el.className = `pl pl--${l.size} pl--${l.style} pl--${l.align}` + (sel ? ' is-sel' : '') + (t >= l.start && t <= l.end ? '' : ' is-out');
      el.style.color = l.color;
      el.style.top = `${l.y * 100}%`;
      if (l.align === 'right') el.style.right = `${(1 - l.x) * 100}%`; else el.style.left = `${l.x * 100}%`;
      el.textContent = l.text;
      ovText.appendChild(el);
    }
  }
}

/* click to place / drag to move */
let drag = null;
frame.addEventListener('pointerdown', (e) => {
  const r = frame.getBoundingClientRect();
  const px = e.clientX - r.left, py = e.clientY - r.top;
  const marker = e.target.closest('.marker');
  if (marker) {
    S.selectedHotspot = marker.dataset.id;
    hotspotEditor.render();
    drag = { id: marker.dataset.id };
    frame.setPointerCapture(e.pointerId);
    e.preventDefault();
    return;
  }
  if (S.placing === 'line') {
    chapterEditor.placeSelected(px / r.width, py / r.height);
    return;
  }
  const [x, y] = unmapper()(px, py);
  hotspotEditor.placeKeyframe(clamp01(x), clamp01(y));
});
frame.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const r = frame.getBoundingClientRect();
  const [x, y] = unmapper()(e.clientX - r.left, e.clientY - r.top);
  hotspotEditor.placeKeyframe(clamp01(x), clamp01(y), { quiet: true });
  renderOverlays();
});
frame.addEventListener('pointerup', () => { if (drag) { drag = null; hotspotEditor.render(); bus.emit(); } });
const clamp01 = (v) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;

/* ── transport ── */
const fr = () => 1 / S.fps;
$('#play').addEventListener('click', togglePlay);
$('#back-f').addEventListener('click', () => seek(now() - fr()));
$('#fwd-f').addEventListener('click', () => seek(now() + fr()));
$('#back-1s').addEventListener('click', () => seek(now() - 1));
$('#fwd-1s').addEventListener('click', () => seek(now() + 1));
$('#goto').addEventListener('change', (e) => seek(+e.target.value));
function togglePlay() { if (video.paused) video.play(); else video.pause(); }
video.addEventListener('play', () => { $('#play').textContent = 'Pause'; });
video.addEventListener('pause', () => { $('#play').textContent = 'Play'; });
addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select')) return;
  if (e.key === ' ') { e.preventDefault(); togglePlay(); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); seek(now() - (e.shiftKey ? 1 : fr())); }
  if (e.key === 'ArrowRight') { e.preventDefault(); seek(now() + (e.shiftKey ? 1 : fr())); }
});
const tick = () => {
  const t = now();
  $('#time').textContent = `${t.toFixed(2)} s · f ${Math.round(t * S.fps)}`;
  $('#playhead').style.left = `${(t / (video.duration || 52)) * 100}%`;
  renderOverlays();
};
video.addEventListener('timeupdate', tick);
video.addEventListener('seeked', tick);
video.addEventListener('loadedmetadata', () => { renderTimeline(); tick(); });
addEventListener('resize', renderOverlays);
const loop = () => { if (!video.paused) tick(); requestAnimationFrame(loop); };
loop();

/* ── timeline ── */
function renderTimeline() {
  const D = video.duration || 52;
  const pct = (t) => `${(t / D) * 100}%`;
  $('#tl-ch').innerHTML = S.chapters.map((c) => `<span style="left:${pct(c.start)};width:${pct(c.end - c.start)}" title="${c.title}">${c.number} ${c.title}</span>`).join('');
  $('#tl-ln').innerHTML = S.chapters.flatMap((c) => c.lines).map((l) => `<span class="${l.id === S.selectedLine ? 'is-sel' : ''}" style="left:${pct(l.start)};width:${pct(l.end - l.start)}" title="${l.text.replace(/"/g, '&quot;')}"></span>`).join('');
  $('#tl-ch').insertAdjacentHTML('beforeend', (S.pacing.anchors ?? []).map((a) => `<i class="stop" style="left:${pct(a.t)}" title="Stop · ${a.t}s ${a.note ?? ''}"></i>`).join(''));
  $('#tl-hs').innerHTML = S.hotspots.map((h) => `<span class="${h.id === S.selectedHotspot ? 'is-sel' : ''} ${h.enabled ? '' : 'is-off'}" style="left:${pct(h.start)};width:${pct(Math.max(0.05, h.end - h.start))}" title="${h.label}"></span>`).join('');
}
$('#timeline').addEventListener('click', (e) => {
  const r = $('#timeline').getBoundingClientRect();
  seek(((e.clientX - r.left) / r.width) * (video.duration || 52));
});
$('#show-all').addEventListener('change', renderOverlays);
$('#show-text').addEventListener('change', renderOverlays);
bus.on(() => {});

/* ── import / export / draft ── */
function download(name, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2) + '\n'], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const round = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)));
$('#export-hotspots').addEventListener('click', () => download(`${slug}.hotspots.json`, round({ hotspots: S.hotspots })));
$('#export-chapters').addEventListener('click', () => download(`${slug}.chapters.json`, round({ chapters: S.chapters })));
$('#export-products').addEventListener('click', () => download(`${slug}.products.json`, { products: S.products }));
$('#export-pacing').addEventListener('click', () => download(`${slug}.pacing.json`, round({ pacing: S.pacing })));
$('#import').addEventListener('change', async (e) => {
  for (const file of e.target.files) {
    try {
      const j = JSON.parse(await file.text());
      if (j.hotspots) S.hotspots = j.hotspots;
      if (j.chapters) S.chapters = j.chapters;
      if (j.products) S.products = j.products;
      if (j.pacing) S.pacing = j.pacing;
    } catch (err) { alert(`${file.name}: not valid JSON (${err.message})`); }
  }
  e.target.value = '';
  hotspotEditor.render(); chapterEditor.render(); pacingEditor.render(); bus.emit();
});
$('#save-draft').addEventListener('click', () => {
  localStorage.setItem(draftKey(slug), JSON.stringify({ chapters: S.chapters, hotspots: S.hotspots, products: S.products, pacing: S.pacing }));
  S.dirty = false;
  flash('Draft saved — open “Preview draft” to see it in the experience');
});
$('#reset-draft').addEventListener('click', () => {
  if (!confirm('Discard the saved draft and reload the published JSON?')) return;
  localStorage.removeItem(draftKey(slug));
  location.reload();
});
addEventListener('beforeunload', (e) => { if (S.dirty) e.preventDefault(); });

function flash(msg) {
  const f = document.createElement('div');
  f.className = 'flash';
  f.textContent = msg;
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 2600);
}

hotspotEditor.render();
chapterEditor.render();
if (draft) flash('Loaded your saved draft');

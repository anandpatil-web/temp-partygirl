import { ShimmerField } from './engine/ShimmerField.js';

/**
 * Shop her look — the Party Girl's four pieces, as she wears them.
 *
 * Hero: the campaign frame, a headline, and a card for one piece at a time.
 * Tap the card and the camera pushes into the piece on her (the hero zooms
 * toward that piece, then hands over to a slow close-up of it from the film),
 * while the product panel slides in from the left. Arrows move between pieces
 * with a cross-zoom; Back pulls the camera out to the hero again.
 */
const LOOK = [
  // anchor = where the piece sits in the hero frame (0–1); focus = where it sits in its close-up
  { id: 'qw-glitterball-burst', macro: 'studs', anchor: [0.462, 0.545], focus: [0.6, 0.63], zoom: 4.2 },
  { id: 'qw-fireworks-fan', macro: 'fan', anchor: [0.51, 0.665], focus: [0.47, 0.72], zoom: 3.4 },
  { id: 'qw-confetti-cascade', macro: 'cascade', anchor: [0.51, 0.67], focus: [0.57, 0.5], zoom: 3.4 },
  { id: 'qw-cluster-confetti-bangle', macro: 'bangle', anchor: [0.445, 0.955], focus: [0.37, 0.5], zoom: 3.6 },
];
const SRC = { w: 1920, h: 860 };

const $ = (s, r = document) => r.querySelector(s);
const root = $('#look');
const heroBox = $('.lk-hero');
const heroImg = $('.lk-hero img');
const macrosBox = $('.lk-macros');
const ui = $('.lk-hero-ui');
const panel = $('.lk-panel');
const detailNav = $('.lk-detail-nav');
const gsap = window.gsap;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const { products } = await fetch('config/party-girl.products.json', { cache: 'no-cache' }).then((r) => r.json());
const money = (p) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(p);
const swash = (s) => s.replace(/^([A-Z])/, '<b class="cap">$1</b>'); // first capital only

// one looping close-up per piece, preloaded, stacked
const macros = LOOK.map((piece) => {
  const v = document.createElement('video');
  Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto', poster: `media/look/${piece.macro}.webp` });
  v.setAttribute('playsinline', '');
  v.src = `media/look/${piece.macro}.mp4`;
  macrosBox.appendChild(v);
  return v;
});

let featured = 0;   // piece on the hero card
let current = -1;   // piece open in detail (-1 = hero)
let busy = false;

/* ── geometry ──
   The hero is cover-fitted to the whole screen. The close-ups are cover-fitted
   to the detail region: the whole screen on desktop (beside the panel), the
   area above the sheet on phones. */
const narrow = () => innerWidth / innerHeight < 1;
const region = (hero) => ({ W: innerWidth, H: hero || !narrow() ? innerHeight : innerHeight * 0.46 });
function coverBox(hero = false) {
  const { W, H } = region(hero);
  const s = Math.max(W / SRC.w, H / SRC.h);
  const w = SRC.w * s, h = SRC.h * s;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h, W, H };
}
function coverPoint([x, y], hero = false) {
  const b = coverBox(hero);
  return [b.x + x * b.w, b.y + y * b.h];
}
/** Where the worn piece should sit on screen in detail view: right of the panel on desktop, upper half on phones. */
function detailSpot() {
  const W = innerWidth, H = innerHeight;
  if (W / H < 1) return [W / 2, region(false).H * 0.52];
  const pw = panel.getBoundingClientRect().width || Math.min(W * 0.34, 480);
  return [pw + (W - pw) / 2, H * 0.48];
}
/** The element IS the cover-fitted frame, so pans and push-ins move real picture. */
function sizeFrames() {
  const place = (el, b) => Object.assign(el.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px`, transformOrigin: `${-b.x}px ${-b.y}px` });
  place(heroBox, coverBox(true));
  const mb = coverBox(false);
  macros.forEach((v) => place(v, mb));
  macrosBox.style.height = narrow() ? `${mb.H}px` : '100%';
}
/** transform that puts source point `p` at screen point `to`, at scale s; `cover` keeps the frame edge-to-edge in its region */
function placeTransform(p, to, s, cover = false, hero = false) {
  const [px, py] = coverPoint(p, hero);
  let x = to[0] - px * s, y = to[1] - py * s;
  if (cover) {
    const b = coverBox(hero);
    x = Math.min(-b.x * s, Math.max(b.W - (b.x + b.w) * s, x));
    y = Math.min(-b.y * s, Math.max(b.H - (b.y + b.h) * s, y));
  }
  return { x, y, scale: s };
}

/* ── hero card ── */
function renderFeature(i, animate = true) {
  const piece = LOOK[i];
  const p = products[piece.id];
  const set = () => {
    $('.lk-feature__cat').textContent = p.category;
    $('.lk-feature__name').textContent = p.name;
    $('.lk-card img').src = p.image;
    $('.lk-card img').alt = p.name;
    $('.lk-card').setAttribute('aria-label', `See the ${p.name} as she wears it`);
    $('.lk-price').textContent = money(p.price);
    document.querySelectorAll('.lk-count').forEach((c) => { c.textContent = `${String((current >= 0 ? current : i) + 1).padStart(2, '0')} / ${String(LOOK.length).padStart(2, '0')}`; });
  };
  if (!animate || reduce) { set(); return; }
  gsap.to('.lk-card img, .lk-feature__label, .lk-price', { autoAlpha: 0, y: 6, duration: 0.25, onComplete: () => { set(); gsap.to('.lk-card img, .lk-feature__label, .lk-price', { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power2.out' }); } });
}

/* ── detail panel ── */
function renderPanel(i) {
  const p = products[LOOK[i].id];
  $('.lk-p-eyebrow').textContent = `The Party Girl · ${p.category}`;
  $('.lk-p-name').innerHTML = swash(p.name);
  $('.lk-p-desc').textContent = p.description;
  $('.lk-p-tile img').src = p.image;
  $('.lk-p-tile img').alt = p.name;
  $('.lk-shop').href = p.url;
  $('.lk-shop').setAttribute('aria-label', `Shop the ${p.name} on qween.com`);
  $('.lk-p-price').textContent = money(p.price);
  document.querySelectorAll('.lk-count').forEach((c) => { c.textContent = `${String(i + 1).padStart(2, '0')} / ${String(LOOK.length).padStart(2, '0')}`; });
}

function showMacro(i, from) {
  const v = macros[i];
  macros.forEach((m, k) => { if (k !== i) { m.pause(); } });
  v.currentTime = 0;
  v.play().catch(() => {});
  const to = placeTransform(LOOK[i].focus, detailSpot(), 1.08, true);
  return { v, to };
}

/* ── hero → piece: the camera pushes in ── */
function open(i) {
  if (busy || current >= 0) return;
  busy = true;
  current = i;
  renderPanel(i);
  root.dataset.state = 'detail';
  panel.setAttribute('aria-hidden', 'false');
  detailNav.setAttribute('aria-hidden', 'false');
  const piece = LOOK[i];
  const { v, to } = showMacro(i);
  const centre = [innerWidth / 2, innerHeight / 2];
  const push = placeTransform(piece.anchor, centre, piece.zoom, false, true);

  if (reduce) {
    gsap.set(heroBox, { autoAlpha: 0 });
    gsap.set(v, { ...to, autoAlpha: 1 });
    gsap.set(panel, { xPercent: 0, autoAlpha: 1 });
    gsap.set(ui, { autoAlpha: 0 });
    busy = false;
    $('.lk-back').focus();
    return;
  }
  const tl = gsap.timeline({ onComplete: () => { busy = false; $('.lk-back').focus({ preventScroll: true }); } });
  tl.to(ui, { autoAlpha: 0, filter: 'blur(10px)', duration: 0.55, ease: 'power2.in' }, 0)
    .to(heroBox, { ...push, duration: 1.35, ease: 'power2.in' }, 0)
    .to(heroBox, { filter: 'blur(6px)', duration: 0.5, ease: 'power1.in' }, 0.85)
    // the close-up takes over mid-push and settles, continuing the move
    .fromTo(v, { ...placeTransform(piece.focus, centre, 1.45), autoAlpha: 0 },
      { ...to, autoAlpha: 1, duration: 1.15, ease: 'power3.out' }, 0.95)
    .set(heroBox, { autoAlpha: 0 }, 1.6)
    .fromTo(panel, { xPercent: -100, autoAlpha: 1 }, { xPercent: 0, duration: 0.85, ease: 'power3.out' }, 1.45)
    .fromTo('.lk-panel__body > *, .lk-p-bar', { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.06, ease: 'power2.out' }, 1.75)
    .fromTo(detailNav, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, 2.0);
}

/* ── piece → piece: a cross-zoom between close-ups ── */
function step(dir) {
  if (busy || current < 0) return;
  busy = true;
  const from = current;
  const i = (current + dir + LOOK.length) % LOOK.length;
  current = i;
  featured = i;
  const a = macros[from];
  const { v, to } = showMacro(i);
  if (reduce) {
    gsap.set(a, { autoAlpha: 0 }); gsap.set(v, { ...to, autoAlpha: 1 }); renderPanel(i); busy = false; return;
  }
  const tl = gsap.timeline({ onComplete: () => { a.pause(); busy = false; } });
  tl.to(a, { scale: '-=0.12', autoAlpha: 0, filter: 'blur(4px)', duration: 0.7, ease: 'power2.in' }, 0)
    .to('.lk-panel__body > *, .lk-p-bar', { autoAlpha: 0, y: -10, duration: 0.3, stagger: 0.03, ease: 'power1.in' }, 0)
    .add(() => renderPanel(i), 0.38)
    .fromTo(v, { ...placeTransform(LOOK[i].focus, detailSpot(), 1.3, true), autoAlpha: 0, filter: 'blur(4px)' },
      { ...to, autoAlpha: 1, filter: 'blur(0px)', duration: 0.95, ease: 'power3.out' }, 0.3)
    .fromTo('.lk-panel__body > *, .lk-p-bar', { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.55, stagger: 0.05, ease: 'power2.out' }, 0.45);
}

/* ── piece → hero: the camera pulls back out ── */
function back() {
  if (busy || current < 0) return;
  busy = true;
  const i = current;
  featured = i;
  renderFeature(featured, false);
  const v = macros[i];
  const piece = LOOK[i];
  const centre = [innerWidth / 2, innerHeight / 2];
  const done = () => {
    current = -1;
    busy = false;
    v.pause();
    root.dataset.state = 'hero';
    panel.setAttribute('aria-hidden', 'true');
    detailNav.setAttribute('aria-hidden', 'true');
    $('.lk-card').focus({ preventScroll: true });
  };
  if (reduce) { gsap.set(v, { autoAlpha: 0 }); gsap.set(heroBox, { x: 0, y: 0, scale: 1, autoAlpha: 1, filter: 'none' }); gsap.set(panel, { xPercent: -100 }); gsap.set(ui, { autoAlpha: 1, filter: 'none' }); done(); return; }
  gsap.set(heroBox, { ...placeTransform(piece.anchor, centre, piece.zoom, false, true), autoAlpha: 1, filter: 'blur(6px)' });
  const tl = gsap.timeline({ onComplete: done });
  tl.to(detailNav, { autoAlpha: 0, duration: 0.3 }, 0)
    .to(panel, { xPercent: -100, duration: 0.6, ease: 'power3.in' }, 0)
    .to(v, { ...placeTransform(piece.focus, centre, 1.4), autoAlpha: 0, duration: 0.8, ease: 'power2.in' }, 0.2)
    .to(heroBox, { x: 0, y: 0, scale: 1, filter: 'blur(0px)', duration: 1.25, ease: 'power3.out' }, 0.55)
    .to(ui, { autoAlpha: 1, filter: 'blur(0px)', duration: 0.7, ease: 'power2.out' }, 1.15);
}

/* ── wiring ── */
$('.lk-card').addEventListener('click', () => open(featured));
document.querySelectorAll('.lk-feature__nav .lk-arrow').forEach((b) => b.addEventListener('click', () => {
  featured = (featured + Number(b.dataset.dir) + LOOK.length) % LOOK.length;
  renderFeature(featured);
}));
document.querySelectorAll('.lk-detail-nav .lk-arrow').forEach((b) => b.addEventListener('click', () => step(Number(b.dataset.step))));
$('.lk-back').addEventListener('click', back);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && current >= 0) back();
  if (e.key === 'ArrowRight') current >= 0 ? step(1) : (featured = (featured + 1) % LOOK.length, renderFeature(featured));
  if (e.key === 'ArrowLeft') current >= 0 ? step(-1) : (featured = (featured - 1 + LOOK.length) % LOOK.length, renderFeature(featured));
});
// swipe between pieces on touch screens
let sx = null;
addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
addEventListener('touchend', (e) => {
  if (sx == null) return;
  const dx = e.changedTouches[0].clientX - sx; sx = null;
  if (Math.abs(dx) < 50) return;
  if (current >= 0) step(dx < 0 ? 1 : -1); else { featured = (featured + (dx < 0 ? 1 : -1) + LOOK.length) % LOOK.length; renderFeature(featured); }
}, { passive: true });
addEventListener('resize', () => {
  sizeFrames();
  if (current >= 0) gsap.set(macros[current], placeTransform(LOOK[current].focus, detailSpot(), 1.08, true));
});

// the Disco Diva black shimmer behind the panel
const shimmer = new ShimmerField(panel, { className: 'lk-shimmer', band: 0.95, intensity: 0.55, spacing: 17 });
$('.lk-panel__shimmer').remove();
shimmer.set(true, 1);
(function loop() { if (current >= 0) shimmer.tick(); requestAnimationFrame(loop); })();

sizeFrames();
gsap.set(panel, { xPercent: -100 });
gsap.set(macros, { autoAlpha: 0 });
gsap.set(detailNav, { autoAlpha: 0 });
renderFeature(0, false);
{ const c = [innerWidth / 2, innerHeight / 2]; gsap.fromTo(heroBox, placeTransform([0.5, 0.5], c, 1.06, false, true), { x: 0, y: 0, scale: 1, duration: 2.4, ease: 'power2.out' }); }
gsap.fromTo('.lk-title span, .lk-intro, .lk-notes, .lk-feature', { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 1.1, stagger: 0.1, ease: 'power2.out', delay: 0.3 });

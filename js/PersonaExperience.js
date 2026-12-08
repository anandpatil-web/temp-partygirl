import { loadPersona } from './lib/config-loader.js';
import { ProductRevealPanel } from './components/ProductRevealPanel.js';
import { ChapterProgress } from './components/ChapterProgress.js';
import { ExperienceNav } from './components/ExperienceNav.js';
import { ShopTheLook } from './components/ShopTheLook.js';
import { Orchestrator } from './engine/Orchestrator.js';
import { StageDriver } from './engine/StageDriver.js';
import { ShimmerField } from './engine/ShimmerField.js';

/**
 * PersonaExperience — MADE TO BE NOTICED.
 *
 * One pinned full-screen stage (GSAP ScrollTrigger + Lenis), nine scenes
 * composed on it by the Orchestrator from party-girl.scenes.js, and a
 * StageDriver that moves master time T: by scroll gestures (flowing between a
 * few holds) or, in Play Film mode, by the soundtrack itself. The existing
 * product panel, hotspot tracker, chapter progress, explore drawer and shop
 * section are reused as they were.
 */
export async function mountPersonaExperience({ slug = 'party-girl' } = {}) {
  const data = await loadPersona(slug);
  const { config } = data;
  const S = await import(`../config/${slug}.scenes.js`);
  const root = document.documentElement;
  Object.entries(config.palette).forEach(([k, v]) => root.style.setProperty(`--${k}`, v));

  const film = document.querySelector('.film');
  const stage = document.querySelector('.stage');
  const after = document.querySelector('.after');
  const loader = document.querySelector('.loader');
  const params = new URLSearchParams(location.search);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || params.has('static');

  /* ── product panel + scroll lock (shared by stage, drawer and shop) ── */
  let lenis = null;
  let driver = null;
  let orch = null;
  let savedY = 0;
  const panel = new ProductRevealPanel({
    onClose: () => {
      document.body.classList.remove('is-revealing');
      if (lenis) { if (!driver?.engaged) lenis.start(); lenis.scrollTo(savedY, { immediate: true, force: true }); }
      else document.body.style.overflow = '';
      orch?.unfreeze();
    },
  });
  function reveal({ hotspot, product, at, el }) {
    if (!product) return;
    driver?.hold();
    orch?.freeze();
    savedY = window.scrollY;
    if (lenis) lenis.stop(); else document.body.style.overflow = 'hidden';
    document.body.classList.add('is-revealing');
    panel.open(hotspot, product, at, el);
  }

  // the Disco Diva black shimmer behind the shop section (fixed, shown once the film hands over)
  const pageShimmer = new ShimmerField(document.body, { className: 'shimmer--page', band: 0.9, intensity: 0.75 });

  /* ── shop: the final chapter ── */
  const shopSection = new ShopTheLook(after, {
    shop: config.shop,
    products: data.products,
    finale: config.finale,
    onPin: (pid, at, el) => reveal({ hotspot: { label: 'Shop her look' }, product: data.products[pid], at, el }),
  });

  // explore drawer: every isolated piece, in order of appearance on stage
  const exploreItems = [];
  for (const s of S.scenes) for (const l of s.layers) {
    if (l.explore) exploreItems.push({ t: l.at[0] + (l.at[1] - l.at[0]) * 0.55, id: l.explore, label: 'As worn in the film', scene: s });
    if (l.type === 'product' && l.ensemble) l.items.forEach((it) => exploreItems.push({ t: l.at[0] + (l.at[1] - l.at[0]) * 0.9, id: it.id, label: 'Made to be noticed', scene: s }));
  }
  const seen = new Set();
  const items = exploreItems.filter((x) => !seen.has(x.id) && seen.add(x.id)).map((x) => ({
    hotspot: { label: x.label, start: x.t, end: x.t }, product: data.products[x.id], chapter: { number: x.scene.number }, t: x.t,
  }));

  let drawerOpen = false;
  const nav = new ExperienceNav({
    items,
    onExploreSelect: (it) => (driver ? driver.jumpTo(it.t) : reveal({ hotspot: it.hotspot, product: it.product })),
    onSound: (on) => { driver?.setSound(on); nav.setSound(on); },
    onFilm: (on) => { if (!driver) return; if (on) driver.playFilm(); else driver.stopFilm(false); },
  });
  nav.onToggleDrawer = (open) => {
    drawerOpen = open;
    if (open) { driver?.hold(); lenis?.stop(); } else if (lenis && !driver?.engaged) lenis.start();
  };

  if (reduced) return mountStatic();

  /* ── the cinematic stage ── */
  orch = new Orchestrator(stage, {
    scenes: S.scenes,
    products: data.products,
    hotspots: data.hotspots,
    video: config.video,
    finale: config.finale,
    onSelect: reveal,
  });
  try {
    await Promise.race([orch.film.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('video timeout')), 15000))]);
  } catch (err) {
    console.warn('[persona] film unavailable, showing the static story:', err);
    return mountStatic();
  }

  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  gsap.registerPlugin(ScrollTrigger);
  // phones resize the viewport whenever the address bar shows/hides; that must not re-lay the film out mid-scroll
  ScrollTrigger.config({ ignoreMobileResize: true });
  lenis = new window.Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  const trackVh = config.stageVh ?? 1100;
  // a stable screen height: the mobile address bar collapsing must not stretch the scroll track
  let stableW = innerWidth;
  let stableH = Math.max(innerHeight, document.documentElement.clientHeight);
  const trackPx = () => (trackVh / 100) * stableH;
  const st = ScrollTrigger.create({ trigger: film, pin: stage, start: 'top top', end: () => `+=${trackPx()}`, invalidateOnRefresh: true });

  history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  driver = new StageDriver({
    total: S.total, holds: S.holds, music: S.music, st, lenis, gsap, trackPx,
    isBlocked: () => drawerOpen || panel.isOpen,
    onModeChange: (m) => {
      if (m === 'intro-done') document.body.classList.add('intro-done');
      nav.setFilm(driver.mode === 'film');
      nav.setSound(driver.soundOn && !driver.audio.paused);
    },
  });

  const chapters = () => S.scenes.map((s) => ({ id: s.id, number: s.number, title: s.title, start: s.start }));
  const timelineLike = () => ({ scrollAt: (T) => (T / S.total) * trackPx(), totalPx: trackPx(), videoPx: trackPx(), endTime: S.total });
  const progress = new ChapterProgress(document.body, {
    chapters: chapters(), timeline: timelineLike(), finale: false,
    onJump: (T) => driver.jumpTo(T + 0.05),
  });

  // finale CTAs leave the film for the shop section
  stage.addEventListener('click', (e) => {
    const a = e.target.closest('[data-cta]');
    if (!a) return;
    const href = a.getAttribute('href');
    if (!href.startsWith('#')) return; // another page (Shop her look) — let the link go
    e.preventDefault();
    driver.exitTo(href);
  });

  gsap.ticker.add(() => {
    driver.tick();
    const T = driver.T;
    orch.render(T, { beat: driver.beat(), frozen: panel.isOpen });
    progress.update(T / S.total, T, false);
    progress.root.classList.toggle('is-away', !driver.engaged && window.scrollY > st.end - 2);
    nav.update(T > 0.3 ? 100 : 0);
    pageShimmer.set(!driver.engaged, 1);
    pageShimmer.tick();
    if (T > 1.2) orch.ensureProducts(); // bring in three.js + the GLBs once the intro is moving
  });

  addEventListener('resize', () => {
    // height-only changes are the mobile address bar — ignore them; a real resize / rotation re-lays out
    if (innerWidth === stableW) return;
    stableW = innerWidth;
    stableH = Math.max(innerHeight, document.documentElement.clientHeight);
    ScrollTrigger.refresh();
    progress.setChapters(chapters(), timelineLike());
    if (driver.engaged) driver.mirror();
  });

  setupReveals(gsap, ScrollTrigger);
  shopSection.party.animate(gsap, ScrollTrigger);
  loader.classList.add('is-done');
  setTimeout(() => loader.remove(), 1200);
  driver.playIntro(1.0);

  if (params.has('debug')) {
    window.__persona = { driver, orch, st, lenis, S, go: (T) => { driver.tween?.kill(); driver.tween = null; driver.T = T; driver.mirror(); } };
  }

  /* ── static story: reduced motion, or when the film can't play ── */
  function mountStatic() {
    document.body.classList.add('is-static');
    stage.replaceChildren();
    film.classList.add('film--static');
    const statement = (s) => s.layers.filter((l) => l.type === 'type' && l.text).map((l) => l.text.replace(/\n/g, ' ')).join(' ');
    const list = document.createElement('div');
    list.className = 'static-story';
    list.innerHTML = S.scenes.map((s) => {
      const pieces = [...new Set(s.layers.flatMap((l) => (l.explore ? [l.explore] : l.type === 'product' ? l.items.map((i) => i.id) : [])))].filter((id) => data.products[id]);
      return `<section class="sc" aria-labelledby="sc-${s.id}">
        <figure class="sc__still"><img src="media/scenes/${s.id}.webp" alt="" loading="lazy"></figure>
        <div class="sc__copy">
          <p class="eyebrow">${s.number}</p>
          <h2 id="sc-${s.id}">${statement(s) || s.title}</h2>
          ${pieces.length ? `<ul class="sc__pieces">${pieces.map((id) => `<li><button type="button" class="link" data-pid="${id}">
            <img src="${data.products[id].image}" alt="" loading="lazy"><span><em>As worn in the film</em>${data.products[id].name}</span></button></li>`).join('')}</ul>` : ''}
        </div></section>`;
    }).join('') + `<section class="sc sc--finale"><img class="br-mark" src="media/brand/qween-wordmark.webp" alt="QWEEN"><img class="br-tag" src="media/brand/take-up-space.webp" alt="Take up space">
        <div class="br-ctas"><a class="cta cta--solid" href="${config.finale.primaryCta.href}">${config.finale.primaryCta.label}</a>
        <a class="cta cta--line" href="${config.finale.secondaryCta.href}">${config.finale.secondaryCta.label}</a></div></section>`;
    film.appendChild(list);
    list.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pid]');
      if (b) reveal({ hotspot: { label: 'From the Party Girl edit' }, product: data.products[b.dataset.pid], at: null, el: b });
    });
    document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-in'));
    pageShimmer.set(true, 1);
    const loop = () => { pageShimmer.tick(); requestAnimationFrame(loop); };
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) loop(); else { pageShimmer.visible = true; pageShimmer.last = 0; pageShimmer.tick(); }
    loader.classList.add('is-done');
    setTimeout(() => loader.remove(), 1200);
  }
}

function setupReveals(gsap, ScrollTrigger) {
  gsap.utils.toArray('.shop [data-reveal]').forEach((el) => {
    gsap.fromTo(el,
      { autoAlpha: 0, y: 34, filter: 'blur(6px)' },
      {
        autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 1.3, ease: 'power2.out',
        delay: parseFloat(getComputedStyle(el).getPropertyValue('--d')) || 0,
        scrollTrigger: { trigger: el, start: 'top 88%', toggleActions: 'play none none reverse' },
      });
  });
}

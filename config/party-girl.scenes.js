/**
 * MADE TO BE NOTICED — the Party Girl campaign as nine scenes on one stage.
 *
 * Master time T runs 0 → 52 s, the length of the campaign soundtrack, so the
 * same timeline drives Scroll mode (scroll ↔ T) and Play Film mode
 * (T = soundtrack time). Scene and cut boundaries sit on the soundtrack's beat
 * grid: 115 BPM, first beat at 0.078 s → b(n) = 0.078 + n × 0.5217 s.
 *
 * Editing language: clean hard cuts and match cuts only — worn piece → the
 * same piece isolated, matched in position and scale. No light or facet
 * transition effects.
 *
 * Jewellery moments are the film's own close-ups of the pieces she wears,
 * held as beauty shots (isolate) — no 3D renders:
 *   Confetti Cascade Necklace · Cluster Confetti Oval Bangle ·
 *   Glitterball Burst Earrings · Fireworks Fan Necklace
 *
 * Layer types
 *  film     scrubbed campaign footage. src: [in, out] film seconds (slow-mo when
 *           shorter than `at`). frame: [[u, scale, fx, fy, cx, cy]] puts source
 *           point (fx, fy) at viewport (cx, cy) — push-ins, match cuts, pullbacks.
 *           focus: [fx, fy] keeps that point in view on narrow screens.
 *           alpha: [[u, a]]. hotspots: true lets mapped film hotspots appear.
 *           isolate: true darkens everything but the focus (beauty-shot look).
 *  loop     a dance clip that plays forward naturally while the layer is live.
 *  product  QWEEN pieces in the 3D stage; each item has its own choreography.
 *  type     campaign statement; `style` picks one of the compositions.
 *  black    a full-frame black card (typography-led cuts).
 *  backdrop the product environment: void | studio.
 */
const BPM = 115;
const BEAT = 60 / BPM;
const B0 = 0.078;
export const b = (n) => +(B0 + n * BEAT).toFixed(3);

export const music = {
  src: 'media/party-girl-audio.m4a', // ambient only — the film is driven by scroll
  bpm: BPM,
  firstBeat: B0,
  duration: 52,
};

// The dance intro plays itself to "Party Girl." (0 – 7.12 s, clip 0 – 7.08 s). After it the
// scroll-scrubbed clip (only-scroll, 4.8 s) follows at half speed: T = O + 2 × clip time.
const O = 7.38;
const IN = 7.08; // where the scroll clip starts inside the film file
export const total = +(O + 9.6).toFixed(2);
const t = (c) => +(O + c * 2).toFixed(2); // scroll-clip seconds → master time
const f = (c) => +(IN + c).toFixed(2);    // scroll-clip seconds → film-file seconds

export const holds = [
  { t: 7.12, note: 'Dance intro → PARTY GIRL. formed on her close-up', intro: true },
  { t: t(1.6), note: 'Ring on the bar — held', scrub: true },
  { t: t(3.6), note: 'Confetti Cascade Necklace — held', scrub: true },
  { t: +(total - 0.01).toFixed(2), note: 'Ear climber — held, then the shop', scrub: true },
];

export const scenes = [
  /* ── 01 · PARTY GIRL. — the dance intro (plays itself) ─────────── */
  {
    id: 's1', number: '01', title: 'Party Girl', start: 0, end: O,
    hotspots: false,
    layers: [
      { type: 'film', at: [0, O], src: [0, IN], focus: [0.47, 0.36], alpha: [[0, 0], [0.05, 1]] },
      { type: 'type', style: 'emerge', text: 'Party Girl.', at: [4.8, 7.85] },
    ],
  },
  /* ── from here the scroll scrubs the film ─────────────────────── */
  {
    id: 's2', number: '02', title: 'I am the occasion', start: O, end: t(2.0),
    hotspots: true,
    layers: [
      { type: 'film', at: [O, t(1.2)], src: [f(0), f(1.2)], focus: [0.55, 0.4] },
      { type: 'film', at: [t(1.2), t(2.0)], src: [f(1.2), f(2.0)], focus: [0.47, 0.57], hotspots: true, explore: 'pg-05' },
    ],
  },
  {
    id: 's3', number: '03', title: 'Made to be seen', start: t(2.0), end: t(4.2),
    hotspots: true,
    layers: [
      { type: 'film', at: [t(2.0), t(3.0)], src: [f(2.0), f(3.0)], focus: [0.5, 0.45] },
      { type: 'film', at: [t(3.0), t(4.2)], src: [f(3.0), f(4.2)], focus: [0.58, 0.55], hotspots: true, explore: 'qw-confetti-cascade' },
    ],
  },
  {
    id: 's4', number: '04', title: 'All eyes on me', start: t(4.2), end: total,
    hotspots: true,
    layers: [
      { type: 'film', at: [t(4.2), total], src: [f(4.2), f(4.8)], focus: [0.64, 0.37], hotspots: true, explore: 'pg-02',
        // follow the ear cuff as she turns (on a tall screen it stays centred)
        frame: [[0, 1, 0.68, 0.40, 0.68, 0.40], [1, 1, 0.59, 0.33, 0.59, 0.33]] },
    ],
  },
];

/**
 * Asset requirements — what's still missing. The isolated pieces are now the
 * exact pieces she wears; two of them still need 3D models.
 */
export const assetRequirements = [
  { slot: 'Fireworks Fan Necklace (scenes 07, 08)', need: '3D model (GLB)', status: 'product photograph used as a lit plane' },
  { slot: 'Confetti Cascade Necklace (scenes 03, 08)', need: '3D model (GLB)', status: 'product photograph used as a lit plane' },
  { slot: 'Bracelet at 29.8–30.6 s (scene 06)', need: 'Catalogue product + GLB', status: 'film macro used as the isolated beauty shot' },
  { slot: 'Clean campaign export', need: 'Same edit without burned-in subtitles', status: 'subtitles cropped off (loses ~13% of frame)' },
];

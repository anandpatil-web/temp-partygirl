/**
 * Party Girl persona — everything that is specific to this persona lives here
 * or in the three JSON files next to it. The engine (js/) knows nothing about
 * the Party Girl; a new persona (Romantic Rebel, Corporate Girl, It Girl,
 * Main Character…) is a new config + JSON set and a new video.
 */
export default {
  slug: 'party-girl',
  name: 'The Party Girl',
  concept: 'She is the occasion.',

  files: {
    chapters: 'config/party-girl.chapters.json',
    hotspots: 'config/party-girl.hotspots.json',
    products: 'config/party-girl.products.json',
  },

  video: {
    fps: 25,
    duration: 11.88,
    // The experience ends on this frame (the burned-in end card after it is replaced by the finale).
    endAt: 11.88,
    poster: 'media/scenes/s1.webp',
    // Frame every hotspot coordinate is measured against: the 1920×1080 master
    // with the letterbox and the burned-in subtitle band cropped off.
    source: { w: 1920, h: 860 },
    // image sequence of the same film for phones (instant scrubbing); frame n = (n-1)/fps seconds
    frames: { dir: 'media/frames/pf_', ext: 'jpg', count: 297, fps: 25, w: 1280, h: 574 },
    // Encodes of that frame. `region` = which part of the source frame the file shows (0–1).
    variants: [
      // one all-but-intra encode (keyframe every 2 frames) so slow-motion scrubbing stays smooth;
      // narrow screens pan the framing to each shot's focus instead of using a centre crop
      { id: 'film', src: 'media/scenes/party-scroll.mp4', region: { x: 0, y: 0, w: 1, h: 1 }, when: 'default' },
      { id: 'film-p', src: 'media/scenes/party-scroll.mp4', region: { x: 0, y: 0, w: 1, h: 1 }, when: 'portrait' },
      { id: 'film-l', src: 'media/scenes/party-scroll.mp4', region: { x: 0, y: 0, w: 1, h: 1 }, when: 'large' },
    ],
    // Independent ambient soundtrack (never seeked with the scrub). Off by default.
    audio: 'media/party-girl-audio.m4a',
  },

  /**
   * Non-linear scroll pacing. Each segment plays the video from the previous
   * `to` up to its own `to` across `vh` of scroll. Product macro shots get more
   * scroll per second than transitional footage. Multiply everything by `scale`.
   * Rough split: persona 25% · jewellery 35% · dance 15% · final reveals 15% · finale 10%.
   */
  pacing: {
    scale: 0.82,
    // Skip the film's own burned-in title card (0–1.2 s); the page provides its own opening.
    startAt: 1.62,
    segments: [
      { to: 6.56, vh: 150, note: 'Ch01 — establish' },
      { to: 11.44, vh: 100, note: 'Ch02 — entrance' },
      { to: 12.04, vh: 50, note: 'ear climber profile (hotspot)' },
      { to: 13.55, vh: 40 },
      { to: 14.45, vh: 60, note: 'cluster ring (hotspot)' },
      { to: 17.48, vh: 55 },
      { to: 18.10, vh: 40, note: 'dome ring (hotspot)' },
      { to: 19.44, vh: 65, note: 'lariat (hotspot)' },
      { to: 23.80, vh: 70, note: 'Ch04' },
      { to: 25.00, vh: 60, note: 'studs (hotspot)' },
      { to: 29.80, vh: 70, note: 'Ch05' },
      { to: 30.60, vh: 65, note: 'bloom bracelet macro (hotspot)' },
      { to: 33.00, vh: 50 },
      { to: 33.88, vh: 55, note: 'starburst macro (hotspot)' },
      { to: 40.00, vh: 75, note: 'Ch06 — dance, footage dominates' },
      { to: 43.44, vh: 55 },
      { to: 44.44, vh: 60, note: 'ear climber macro (hotspot)' },
      { to: 47.10, vh: 45 },
      { to: 48.90, vh: 65, note: 'final drops (hotspot)' },
    ],
    finaleVh: 120, // video holds on its last frame while the finale type plays

    /**
     * Anchored scrolling. On load the film plays its intro by itself and
     * holds on the first stop. After that, each scroll gesture lets the film
     * flow in real time to the next pause and hold there; the last gesture
     * plays to the end and runs the finale. Scrolling again while it plays
     * speeds it on to the pause; scrolling up rewinds to the previous one.
     * Pauses sit on the strongest jewellery moments (inside their hotspot
     * windows) so there is something to tap when the frame is still.
     * `t` = video seconds. The first anchor is where the page opens.
     */
    anchors: [
      { t: 1.62, note: 'Opening frame' },
      { t: 5.60, note: 'Intro ends — “Like it’s a diagnosis.”', intro: true },
      { t: 14.00, note: 'Pause 1 — cluster ring' },
      { t: 24.40, note: 'Pause 2 — pavé studs' },
      { t: 33.40, note: 'Pause 3 — starburst collar' },
      { t: 43.90, note: 'Pause 4 — ear climber' },
    ],
    finaleStops: [1],
    finaleSeconds: 5.5,  // the finale type plays through on its own after the last frame
    introDelay: 1.6,     // seconds the opening title holds before the intro starts moving
    playbackRate: 1,     // 1 = real speed between pauses
    maxStepSeconds: 14,  // only speed up a step longer than this
    skipRate: 2.6,       // scrolling again mid-flow speeds the film on to the pause
    reverseRate: 2.2,    // scrolling up rewinds this much faster than real time
  },

  hotspotFade: 0.14, // video seconds to fade a hotspot in/out

  palette: {
    midnight: '#07050A',
    burgundy: '#3B0F1F',
    plum: '#2A1430',
    ivory: '#F2F2F0',
    champagne: '#B9B9B9', // soft grey (no gold)
  },

  finale: {
    lines: ['The night', 'is mine.'],
    brand: 'QWEEN',
    philosophy: 'Take up space.',
    primaryCta: { label: 'Shop her look', href: 'look.html' },
    secondaryCta: { label: 'Try on her look', href: '#edit' },
  },

  shop: {
    // real QWEEN Party Girl catalogue pieces, shown first
    // as worn in the film first, then the rest of the Party Girl edit
    edit: ['qw-fireworks-fan', 'qw-confetti-cascade', 'qw-glitterball-burst', 'qw-cluster-confetti-bangle', 'qw-worth-the-wait', 'qw-power-play', 'qw-my-blue-era'],
    editTitle: 'Made to be noticed.',
    eyebrow: 'Shop her look',
    heading: 'Dressed for the night.\nMade to be remembered.',
    body: 'Discover the pieces that define her.',
    looks: [
      {
        id: 'look-01',
        number: '01',
        title: 'The Entrance',
        note: 'Ivory satin, rubies and a little bit of trouble — the look she walks in wearing.',
        image: 'media/looks/look-01.webp',
        // pins on the look still: [productId, x, y] (0–1 of the still)
        pins: [['qw-confetti-cascade', 0.705, 0.26], ['pg-03', 0.25, 0.19]],
        products: ['qw-confetti-cascade', 'pg-02', 'pg-03', 'qw-cluster-confetti-bangle', 'pg-05'],
      },
      {
        id: 'look-02',
        number: '02',
        title: 'After Hours',
        note: 'Lilac fringe for the second half of the night — when she is already onto the next one.',
        image: 'media/looks/look-02.webp',
        pins: [['pg-10', 0.42, 0.22], ['pg-06', 0.47, 0.42]],
        products: ['pg-06', 'qw-glitterball-burst', 'pg-08', 'qw-fireworks-fan', 'pg-10'],
      },
    ],
  },
};

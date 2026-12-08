import { localU } from './keys.js';

/**
 * FxRenderer — the campaign's recurring visual language: gemstone light.
 * One fullscreen fragment shader draws up to four live effects:
 *
 *  1 prism-ring   a faceted (octagonal) ring of light expanding from a gem,
 *                 split into plum / champagne / ivory — the bridge from a piece
 *                 to the neon of the next shot
 *  2 facet-wipe   the frame shatters into dark gem facets with lit edges, then
 *                 the facets clear to reveal the next scene (macro → product)
 *  3 light-sweep  a champagne band of light travelling across the frame
 *  4 flare        a restrained four-point glint on a stone
 *  5 refraction   prism shards radiating from the centre (abstract climax beat)
 *
 * Each effect is a pure function of its own progress, so scrolling back plays
 * it backwards exactly.
 */
const VERT = `attribute vec2 p; varying vec2 v; void main(){ v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `
precision highp float;
varying vec2 v;
uniform vec2 uRes;
uniform float uType[4];
uniform float uP[4];
uniform vec2 uC[4];
uniform float uA[4];
uniform float uBeat;
const float PI = 3.14159265;
const vec3 PLUM = vec3(.62, .32, 1.0);
const vec3 CHAMP = vec3(1.0, .84, .62);
const vec3 IVORY = vec3(1.0, .96, .9);

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 hash2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1,311.7)), dot(p, vec2(269.5,183.3)))) * 43758.5453); }

// distance to a regular N-gon of radius 1 (faceted ring)
float ngon(vec2 q, float N){ float a = atan(q.y, q.x) + PI / N; float r = length(q); float s = 2. * PI / N; return r * cos(PI / N) / cos(mod(a, s) - PI / N); }

vec4 prismRing(vec2 q, float p){
  float R = mix(.02, 1.55, 1. - pow(1. - p, 2.2));
  float w = .006 + .03 * p;
  float d = ngon(q, 8.);
  vec3 col = vec3(0.);
  col += PLUM  * exp(-pow((d - R * .975) / w, 2.));
  col += CHAMP * exp(-pow((d - R) / w, 2.));
  col += IVORY * exp(-pow((d - R * 1.025) / w, 2.)) * .8;
  // softer inner echoes, like ripples through a stone
  col += CHAMP * .35 * exp(-pow((d - R * .72) / (w * 1.6), 2.));
  col += PLUM * .25 * exp(-pow((d - R * .48) / (w * 2.), 2.));
  float a = (1. - p) * smoothstep(0., .08, p);
  return vec4(col * a, max(col.r, max(col.g, col.b)) * a);
}

vec4 facetWipe(vec2 q, float p){
  // voronoi facets
  vec2 g = q * 7.5;
  vec2 i = floor(g), f = fract(g);
  float md = 9., md2 = 9.; vec2 mid = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y));
    vec2 r = o + hash2(i + o) - f;
    float d = dot(r, r);
    if (d < md) { md2 = md; md = d; mid = i + o; } else if (d < md2) { md2 = d; }
  }
  float edge = sqrt(md2) - sqrt(md);
  float rnd = hash(mid);
  // facets close in from the gem outwards (0–.5) then fall away (.5–1)
  float dist = length(q) * .55;
  float on = p < .5 ? step(rnd * .5 + dist * .5, p * 2.) : 1. - step(rnd * .5 + (1. - dist) * .5, (p - .5) * 2.);
  // each facet catches the light at its own angle; only some edges are lit
  float facing = hash(mid + 7.3);
  vec3 base = mix(vec3(.02, .01, .025), vec3(.11, .04, .1), facing * facing) + CHAMP * .05 * smoothstep(.85, 1., facing);
  float lit = step(.55, hash(mid + 3.1));
  float line = smoothstep(.022, .0, edge) * (.25 + .75 * lit);
  vec3 col = base + CHAMP * line * .75 + PLUM * line * .2;
  return vec4(col * on, on);
}

vec4 lightSweep(vec2 q, float p, float ang){
  vec2 dir = vec2(cos(ang), sin(ang));
  float s = dot(q, dir);
  float pos = mix(-1.6, 1.6, p);
  float core = exp(-pow((s - pos) / .035, 2.));
  float glow = exp(-pow((s - pos) / .22, 2.)) * .35;
  float fringe = exp(-pow((s - pos + .05) / .03, 2.)) * .35;
  vec3 col = CHAMP * (core + glow) + PLUM * fringe;
  float a = (core * .85 + glow + fringe * .6) * sin(PI * clamp(p, 0., 1.));
  return vec4(col * a, a);
}

vec4 flare(vec2 q, float p){
  float r = length(q);
  float k = sin(PI * clamp(p, 0., 1.));
  float core = exp(-r * 26.);
  float sx = exp(-abs(q.y) * 140.) * exp(-abs(q.x) * 4.);
  float sy = exp(-abs(q.x) * 140.) * exp(-abs(q.y) * 4.);
  vec3 col = IVORY * core * 1.4 + CHAMP * (sx + sy) * .8;
  float a = clamp((core + (sx + sy) * .6) * k, 0., 1.);
  return vec4(col * k, a);
}

vec4 refraction(vec2 q, float p){
  // light breaking through a cut stone: a few uneven facets, not a sunburst
  float a = atan(q.y, q.x) + p * .5;
  float r = length(q);
  float sector = floor(a * 7. / (2. * PI));
  float h = hash(vec2(sector, 3.));
  float shard = abs(fract(a * 7. / (2. * PI)) - .5);
  float ray = smoothstep(.025 + .03 * h, .0, shard) * smoothstep(.9 + .5 * h, .05, r) * step(.35, h);
  float k = sin(PI * clamp(p, 0., 1.));
  vec3 col = mix(PLUM, CHAMP, h) * ray * .8 + IVORY * exp(-r * 10.) * .45;
  return vec4(col * k, clamp(ray * .7 + exp(-r * 6.) * .3 + .12, 0., 1.) * k);
}

void main(){
  vec2 uv = v;
  float asp = uRes.x / uRes.y;
  vec4 acc = vec4(0.);
  for (int i = 0; i < 4; i++) {
    float t = uType[i];
    if (t < .5) continue;
    vec2 q = (uv - uC[i]) * vec2(asp, 1.);
    vec4 c;
    if (t < 1.5) c = prismRing(q, uP[i]);
    else if (t < 2.5) c = facetWipe(q, uP[i]);
    else if (t < 3.5) c = lightSweep(q, uP[i], uA[i]);
    else if (t < 4.5) c = flare(q, uP[i]);
    else c = refraction(q, uP[i]);
    acc.rgb = c.rgb + acc.rgb * (1. - c.a);
    acc.a = c.a + acc.a * (1. - c.a);
  }
  // a whisper of beat-synced light at the frame edge (climax only)
  if (uBeat > 0.) { float e = smoothstep(.55, 1.05, length((uv - .5) * vec2(asp, 1.))); acc.rgb += PLUM * e * uBeat * .35; acc.a = max(acc.a, e * uBeat * .3); }
  gl_FragColor = acc;
}`;

const TYPES = { 'prism-ring': 1, 'facet-wipe': 2, 'light-sweep': 3, flare: 4, refraction: 5 };

export class FxRenderer {
  constructor(stage) {
    this.stage = stage;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'fx-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    stage.appendChild(this.canvas);
    const gl = this.canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    this.gl = gl;
    if (!gl) return;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = Object.fromEntries(['uRes', 'uType', 'uP', 'uC', 'uA', 'uBeat'].map((n) => [n, gl.getUniformLocation(prog, n)]));
    this.resize();
    addEventListener('resize', () => this.resize());
    this.wasOn = false;
  }

  resize() {
    if (!this.gl) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(this.stage.clientWidth * dpr);
    this.canvas.height = Math.round(this.stage.clientHeight * dpr);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  update(fxLayers, T, beat = 0) {
    const gl = this.gl;
    if (!gl) return;
    const live = fxLayers.map((l) => ({ l, u: localU(l, T) })).filter((x) => x.u >= 0).slice(0, 4);
    if (!live.length && !beat) {
      if (this.wasOn) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); this.wasOn = false; }
      return;
    }
    this.wasOn = true;
    const type = new Float32Array(4), p = new Float32Array(4), c = new Float32Array(8), a = new Float32Array(4);
    live.forEach(({ l, u }, i) => {
      type[i] = TYPES[l.effect] || 0;
      p[i] = u;
      c[i * 2] = l.x ?? 0.5;
      c[i * 2 + 1] = 1 - (l.y ?? 0.5);
      a[i] = l.angle ?? 0;
    });
    gl.uniform2f(this.u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1fv(this.u.uType, type);
    gl.uniform1fv(this.u.uP, p);
    gl.uniform2fv(this.u.uC, c);
    gl.uniform1fv(this.u.uA, a);
    gl.uniform1f(this.u.uBeat, beat);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

'use strict';
// ============================================================
//  core: math, rng, canvas helpers, storage (shared with the pixel version)
// ============================================================
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sgn = v => (v > 0 ? 1 : v < 0 ? -1 : 0);
function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; }
function wrapAng(a) { a %= TAU; return a < 0 ? a + TAU : a; }
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const pick = arr => arr[(Math.random() * arr.length) | 0];
function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };
const easeOutCubic = t => 1 - (1 - t) ** 3;
const easeInCubic = t => t * t * t;
const easeInOut = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function css(r, g, b, a) { return a === undefined || a >= 1 ? `rgb(${r | 0},${g | 0},${b | 0})` : `rgba(${r | 0},${g | 0},${b | 0},${a})`; }
function shade(hex, f) { const [r, g, b] = hexRgb(hex); return css(clamp(r * f, 0, 255), clamp(g * f, 0, 255), clamp(b * f, 0, 255)); }
function mixHex(a, b, t) { const A = hexRgb(a), B = hexRgb(b); return css(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)); }
function newCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
function g2d(c, opts) { const x = c.getContext('2d', opts); x.imageSmoothingEnabled = false; return x; }
function fmtTime(t) {
  if (!isFinite(t) || t < 0) return '-:--.--';
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
}

const Store = {
  key: 'brick-racer-v1',
  data: { car: 0, diff: 0, names: [null, null, null], best: {}, muted: false, music: true, ctrl: 'stick', track: 0, gfxMode: null },
  load(extra) {
    try { const s = localStorage.getItem(this.key); if (s) Object.assign(this.data, JSON.parse(s)); } catch (e) { /* private mode */ }
    if (extra && typeof extra === 'object') { for (const k in this.data) if (extra[k] !== undefined) this.data[k] = extra[k]; }
  },
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch (e) { /* ignore */ } }
};

const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

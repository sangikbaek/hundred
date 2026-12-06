// ============================================================
//  track: spline centreline, baked baseplate map, surfaces,
//  collision distance field, racing line + speed profile
// ============================================================
// world scale: the tracks below are drawn on a 2048x1536 sheet and blown up by WK, so the road is wider and the
// curves gentler compared with the (unchanged) cars
const WK = 2.0625;
const MW = 2048 * WK, MH = 1536 * WK;   // 4224 x 3168
const RH = 40 * WK;     // road half width (px)
const CURB = 7;         // curb width (px)
const SPX = 0.34;       // sprite scale: px per mm
const KOBL = 0.62;      // oblique height factor
const DS = 4;           // centreline sample spacing (px)

const SURF = { GRASS: 0, ROAD: 1, CURB: 2, SAND: 3, WATER: 4, BRIDGE: 5, WALL: 6, LINE: 7, CURBW: 8, DIRT: 9 };

// two tracks; TrackDef points at the one that is loaded
const TRACKS = [
  {
    id: 'meadow', theme: 'meadow', name: '스터드 밸리 서킷', desc: '숲속 바닥판 · 강 위 점프대', seed: 20261202, grav: 720, music: 'race',
    fog: [134, 186, 122], outside: [79, 163, 68],
    ctrl: [
      [470, 1340], [760, 1340], [1050, 1340], [1340, 1340], [1560, 1306], [1700, 1190], [1752, 1030],
      [1690, 905], [1752, 800], [1790, 640], [1772, 470], [1820, 330], [1760, 196], [1640, 168], [1560, 250],
      [1548, 400], [1470, 528], [1330, 590], [1180, 560], [1040, 618], [880, 600], [740, 500], [640, 360],
      [500, 240], [330, 250], [214, 380], [210, 560], [300, 700], [420, 810], [420, 960], [320, 1060],
      [262, 1180], [300, 1296]
    ],
    water: [{ e: [966, 960, 104, 66, 0] }, { e: [372, 520, 92, 120, 0.3] }, { line: [[958, -20], [972, 200], [948, 420], [962, 610], [960, 760], [966, 880]], w: 46 }],
    sand: [
      [[1650, 104], [1810, 84], [1900, 170], [1910, 330], [1868, 380], [1850, 260], [1790, 160]],
      [[1600, 1380], [1720, 1300], [1800, 1180], [1830, 1250], [1760, 1380], [1640, 1420]]
    ],
    tireWalls: [
      [[1700, 70], [1830, 66], [1930, 150], [1950, 330], [1930, 410]],
      [[1870, 1150], [1880, 1290], [1800, 1430]]
    ],
    padsAt: [[960, 1340], [1150, 1340], [228, 470], [1789, 620]],
    rampAt: [1014, 614],
    coinsAt: [[620, 1340, 0], [1250, 1340, -18], [1735, 1080, -14], [1728, 810, 16], [1595, 190, 20], [1420, 556, 0], [820, 560, -16], [420, 236, 14], [236, 650, -16], [380, 900, 18], [278, 1220, 0]],
    startAt: [880, 1340]
  },
  {
    id: 'space', theme: 'space', name: '우주 기지 서킷', desc: '달 바닥판 · 크레이터 · 둥실 점프', seed: 4242, grav: 430, music: 'space',
    fog: [34, 38, 66], outside: [146, 150, 162],
    ctrl: [
      [520, 210], [820, 210], [1120, 210], [1420, 210], [1650, 250], [1810, 390], [1860, 580], [1770, 740],
      [1850, 900], [1840, 1080], [1730, 1240], [1540, 1320], [1260, 1330], [980, 1330], [720, 1320], [480, 1360],
      [300, 1280], [220, 1100], [280, 920], [440, 820], [640, 800], [790, 700], [740, 540], [560, 460],
      [360, 430], [230, 330], [300, 220]
    ],
    water: [{ e: [1270, 760, 300, 215, 0.15] }, { line: [[1190, 960], [1150, 1150], [1122, 1330], [1110, 1570]], w: 56 }],
    sand: [
      [[1600, 92], [1800, 120], [1930, 260], [1962, 430], [1905, 448], [1842, 300], [1700, 186]],
      [[118, 252], [196, 140], [300, 108], [262, 180], [182, 300], [172, 420], [108, 404]]
    ],
    tireWalls: [
      [[1640, 58], [1846, 86], [1996, 250], [2016, 470]],
      [[76, 250], [168, 96], [330, 66]]
    ],
    padsAt: [[1250, 210], [1430, 1325], [236, 1010]],
    rampAt: [1200, 1330],
    coinsAt: [[700, 210, 0], [1560, 230, 14], [1856, 650, -14], [1800, 1010, 12], [980, 1330, 0], [600, 1330, -16], [250, 1180, 12], [500, 820, 0], [760, 620, 14], [430, 440, -12]],
    startAt: [880, 210]
  }
];
for (const d of TRACKS) {
  const P = p => p.map((v, i) => (i < 2 ? v * WK : v));
  d.ctrl = d.ctrl.map(P);
  d.water = d.water.map(w => (w.e ? { e: w.e.map((v, i) => (i < 4 ? v * WK : v)) } : { line: w.line.map(P), w: w.w * WK }));
  d.sand = d.sand.map(s => s.map(P)); d.tireWalls = d.tireWalls.map(s => s.map(P));
  d.padsAt = d.padsAt.map(P); d.rampAt = P(d.rampAt); d.startAt = P(d.startAt);
  d.coinsAt = d.coinsAt.map(c => [c[0] * WK, c[1] * WK, c[2] * WK]);
}
let TrackDef = TRACKS[0];

// colours and patterns per theme
const THEMES = {
  meadow: {
    G: ['#4fa344', '#5db650', '#3e8a37', '#468f3d'], SA: ['#e3c68b', '#efd7a2', '#c9a96c'],
    RD: ['#6d7179', '#777b83', '#5f636b', '#666a72'],
    line: [244, 244, 236], curb: [214, 38, 30], curbW: [246, 246, 240], rim: [170, 178, 186],
    wall(kind, x, y) {
      if (kind === 2) return Math.floor((x + y) / 6) % 2 ? [43, 44, 51] : [232, 232, 224];
      if (kind === 3) return [201, 206, 212];
      return (Math.floor(x / 16) + Math.floor(y / 8)) % 2 ? [217, 58, 44] : [242, 239, 230];
    },
    water(x, y) {
      const w = Math.sin(x * 0.09 + Math.sin(y * 0.05) * 3) + Math.sin(y * 0.11 - x * 0.03);
      return w > 1.55 ? [143, 208, 255] : w > 0.9 ? [63, 151, 230] : w < -1.3 ? [31, 102, 182] : [42, 127, 212];
    },
    bridge(x) { return (x & 3) === 3 ? [107, 60, 34] : Math.floor(x / 4) % 3 === 0 ? [162, 100, 63] : [140, 82, 50]; }
  },
  space: {
    G: ['#9397a3', '#b1b5c0', '#767a87', '#858996'], SA: ['#6b6e7d', '#7b7e8e', '#5b5e6b'],
    RD: ['#2a2e44', '#353a56', '#222537', '#272b40'],
    line: [92, 236, 255], curb: [186, 76, 255], curbW: [236, 240, 255], rim: [96, 226, 255],
    wall(kind, x, y) {
      if (kind === 2) return Math.floor((x + y) / 6) % 2 ? [92, 226, 255] : [228, 240, 255];
      if (kind === 3) return [150, 232, 255];
      return Math.floor((x + y) / 8) % 2 ? [232, 190, 40] : [40, 42, 52];
    },
    water(x, y) {
      // the void: black with stars
      const h = ((x * 73856093) ^ (y * 19349663)) >>> 0;
      if (h % 211 === 0) return [255, 255, 255];
      if (h % 157 === 0) return [130, 160, 255];
      if (h % 389 === 0) return [255, 220, 160];
      const n = 6 + 5 * Math.sin(x * 0.013 + Math.sin(y * 0.009) * 2);
      return [6 + n * 0.6, 7 + n * 0.2, 18 + n];
    },
    bridge(x, y) { return (x & 7) === 0 || (y & 7) === 0 ? [150, 240, 255] : ((x + y) & 15) < 2 ? [90, 180, 220] : [44, 112, 152]; }
  }
};

// closed centripetal Catmull-Rom through the control points
function splineLoop(c, stepLen = 2) {
  const n = c.length, dense = [];
  const d = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  for (let i = 0; i < n; i++) {
    const p0 = c[(i - 1 + n) % n], p1 = c[i], p2 = c[(i + 1) % n], p3 = c[(i + 2) % n];
    const t0 = 0, t1 = t0 + Math.sqrt(d(p0, p1)), t2 = t1 + Math.sqrt(d(p1, p2)), t3 = t2 + Math.sqrt(d(p2, p3));
    const steps = Math.max(8, Math.ceil(d(p1, p2) / stepLen));
    for (let k = 0; k < steps; k++) {
      const tt = t1 + (t2 - t1) * (k / steps);
      const A1 = mix(p0, p1, (tt - t0) / (t1 - t0)), A2 = mix(p1, p2, (tt - t1) / (t2 - t1)), A3 = mix(p2, p3, (tt - t2) / (t3 - t2));
      const B1 = mix(A1, A2, (tt - t0) / (t2 - t0)), B2 = mix(A2, A3, (tt - t1) / (t3 - t1));
      dense.push(mix(B1, B2, (tt - t1) / (t2 - t1)));
    }
  }
  return dense;
}

const Track = {
  pts: null, N: 0, L: 0, startS: 0,
  // ---------- geometry ----------
  build() {
    const dense = splineLoop(TrackDef.ctrl);
    const d = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    // uniform resample by arc length
    const cum = [0];
    for (let i = 1; i <= dense.length; i++) cum.push(cum[i - 1] + d(dense[i - 1], dense[i % dense.length]));
    const total = cum[dense.length];
    const N = Math.round(total / DS);
    const pts = [];
    let j = 0;
    for (let i = 0; i < N; i++) {
      const s = (i / N) * total;
      while (cum[j + 1] < s) j++;
      const u = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
      const p = mix(dense[j], dense[(j + 1) % dense.length], u);
      pts.push({ x: p[0], y: p[1], s: 0, a: 0, k: 0 });
    }
    this.N = N; this.L = total; this.pts = pts;
    // rotate so that index 0 is the start line
    const st = this.nearestIndex(TrackDef.startAt[0], TrackDef.startAt[1]);
    this.pts = pts.slice(st).concat(pts.slice(0, st));
    const P = this.pts;
    for (let i = 0; i < N; i++) {
      const a = P[(i - 1 + N) % N], b = P[(i + 1) % N];
      P[i].a = Math.atan2(b.y - a.y, b.x - a.x);
      P[i].s = (i / N) * total;
    }
    for (let i = 0; i < N; i++) P[i].k0 = angDiff(P[(i - 2 + N) % N].a, P[(i + 2) % N].a) / (4 * (total / N));
    for (let i = 0; i < N; i++) { let s = 0; for (let q = -6; q <= 6; q++) s += P[(i + q + N) % N].k0; P[i].k = s / 13; }
    this.ds = total / N;
  },
  nearestIndex(x, y, pts) {
    pts = pts || this.pts;
    let best = 0, bd = 1e18;
    for (let i = 0; i < pts.length; i++) { const dd = (pts[i].x - x) ** 2 + (pts[i].y - y) ** 2; if (dd < bd) { bd = dd; best = i; } }
    return best;
  },
  // local search around a hint index; returns {i, s, lat, d}
  project(x, y, hint) {
    const P = this.pts, N = this.N;
    let best = hint, bd = 1e18;
    for (let q = -10; q <= 10; q++) {
      const i = (hint + q + N) % N;
      const dd = (P[i].x - x) ** 2 + (P[i].y - y) ** 2;
      if (dd < bd) { bd = dd; best = i; }
    }
    if (bd > 140 * 140) best = this.nearestIndex(x, y);
    const p = P[best];
    const fx = Math.cos(p.a), fy = Math.sin(p.a);
    const dx = x - p.x, dy = y - p.y;
    const along = dx * fx + dy * fy;
    let s = p.s + along;
    if (s < 0) s += this.L; else if (s >= this.L) s -= this.L;
    return { i: best, s, lat: -dx * fy + dy * fx, d: Math.sqrt(bd) };
  },
  at(s) { // interpolated point at arc length s
    const L = this.L, N = this.N;
    s = ((s % L) + L) % L;
    const f = (s / L) * N, i = Math.floor(f) % N, u = f - Math.floor(f);
    const a = this.pts[i], b = this.pts[(i + 1) % N];
    return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), a: a.a + angDiff(a.a, b.a) * u, i };
  },
  sAt(x, y) { return this.pts[this.nearestIndex(x, y)].s; },

  // ---------- baking ----------
  bake(rng) {
    const N = this.N, P = this.pts;
    const tmp = newCanvas(MW, MH), t = tmp.getContext('2d', { willReadFrequently: true });
    const surf = new Uint8Array(MW * MH);
    const read = () => t.getImageData(0, 0, MW, MH).data;
    const pathLoop = (off = 0) => {
      t.beginPath();
      for (let i = 0; i <= N; i++) { const p = P[i % N]; const x = p.x - Math.sin(p.a) * off, y = p.y + Math.cos(p.a) * off; i ? t.lineTo(x, y) : t.moveTo(x, y); }
      t.closePath();
    };
    t.lineJoin = 'round'; t.lineCap = 'round';
    // --- pass A: sand + water
    t.fillStyle = '#ff0000';
    for (const poly of TrackDef.sand) { t.beginPath(); poly.forEach((p, i) => (i ? t.lineTo(p[0], p[1]) : t.moveTo(p[0], p[1]))); t.closePath(); t.fill(); }
    t.fillStyle = '#0000ff'; t.strokeStyle = '#0000ff';
    for (const wa of TrackDef.water) {
      if (wa.e) { const [x, y, rx, ry, rot] = wa.e; t.beginPath(); t.ellipse(x, y, rx, ry, rot, 0, TAU); t.fill(); }
      else { t.lineWidth = wa.w; t.beginPath(); wa.line.forEach((p, i) => (i ? t.lineTo(p[0], p[1]) : t.moveTo(p[0], p[1]))); t.stroke(); }
    }
    let D = read();
    for (let i = 0, q = 0; i < MW * MH; i++, q += 4) {
      if (D[q + 3] < 128) continue;
      if (D[q + 2] > 128) surf[i] = SURF.WATER; else if (D[q] > 128) surf[i] = SURF.SAND;
    }
    // --- pass B: road, edge lines, curbs
    t.clearRect(0, 0, MW, MH);
    const corner = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (Math.abs(P[i].k) > 1 / 175) for (let q = -4; q <= 4; q++) corner[(i + q + N) % N] = 1;
    // curb runs
    t.lineCap = 'butt';
    for (let i = 0; i < N; i++) {
      if (!corner[i] || corner[(i - 1 + N) % N]) continue;
      let j = i; const run = [];
      while (corner[j % N] && run.length < N) { run.push(P[j % N]); j++; }
      const draw = () => { t.beginPath(); run.forEach((p, q) => (q ? t.lineTo(p.x, p.y) : t.moveTo(p.x, p.y))); t.stroke(); };
      t.lineWidth = 2 * (RH + CURB); t.setLineDash([]); t.strokeStyle = '#ffffff'; draw();
      t.setLineDash([9, 9]); t.strokeStyle = '#ff0000'; draw();
    }
    t.setLineDash([]); t.lineCap = 'round';
    t.lineWidth = 2 * RH; t.strokeStyle = '#ffff00'; pathLoop(); t.stroke();
    t.lineWidth = 2 * RH - 5; t.strokeStyle = '#00ff00'; pathLoop(); t.stroke();
    D = read();
    const pal = [[255, 255, 255, SURF.CURBW], [255, 0, 0, SURF.CURB], [255, 255, 0, SURF.LINE], [0, 255, 0, SURF.ROAD]];
    for (let i = 0, q = 0; i < MW * MH; i++, q += 4) {
      if (D[q + 3] < 140) continue;
      let best = 0, bd = 1e9;
      for (let k = 0; k < 4; k++) { const e = (D[q] - pal[k][0]) ** 2 + (D[q + 1] - pal[k][1]) ** 2 + (D[q + 2] - pal[k][2]) ** 2; if (e < bd) { bd = e; best = k; } }
      const cls = pal[best][3];
      if (surf[i] === SURF.WATER) surf[i] = cls === SURF.ROAD || cls === SURF.LINE ? SURF.BRIDGE : SURF.WATER;
      else surf[i] = cls;
    }
    // bridge railings: water right beside the deck
    const rail = [];
    for (let y = 2; y < MH - 2; y++) for (let x = 2; x < MW - 2; x++) {
      const i = y * MW + x;
      if (surf[i] !== SURF.WATER) continue;
      let near = false;
      for (let dy = -3; dy <= 3 && !near; dy++) for (let dx = -3; dx <= 3; dx++) if (surf[i + dy * MW + dx] === SURF.BRIDGE) { near = true; break; }
      if (near) rail.push(i);
    }
    for (const i of rail) surf[i] = SURF.WALL;
    // --- pass C: walls (tyre walls + world border)
    t.clearRect(0, 0, MW, MH);
    t.strokeStyle = '#ffffff'; t.lineWidth = 8;
    for (const line of TrackDef.tireWalls) { t.beginPath(); line.forEach((p, i) => (i ? t.lineTo(p[0], p[1]) : t.moveTo(p[0], p[1]))); t.stroke(); }
    t.lineWidth = 24; t.strokeRect(0, 0, MW, MH);
    D = read();
    const wallKind = new Uint8Array(MW * MH); // 1 border bricks, 2 tyres, 3 railing
    for (let i = 0, q = 0; i < MW * MH; i++, q += 4) {
      if (D[q + 3] < 128) continue;
      if (surf[i] === SURF.ROAD || surf[i] === SURF.LINE || surf[i] === SURF.BRIDGE) continue;
      surf[i] = SURF.WALL;
      const x = i % MW, y = (i / MW) | 0;
      wallKind[i] = x < 14 || y < 14 || x >= MW - 14 || y >= MH - 14 ? 1 : 2;
    }
    for (const i of rail) wallKind[i] = 3;
    this.surf = surf; this.wallKind = wallKind; this.corner = corner;
    tmp.width = 1; tmp.height = 1;
  },

  // compose the final pixel map
  paint(rng, statics) {
    const surf = this.surf, wallKind = this.wallKind, TH = THEMES[TrackDef.theme], space = TrackDef.theme === 'space';
    const map = newCanvas(MW, MH), mc = g2d(map);
    const img = mc.createImageData(MW, MH), D = img.data;
    const G = TH.G.map(hexRgb), SA = TH.SA.map(hexRgb), RD = TH.RD.map(hexRgb);
    const set = (q, c, f = 1) => { D[q] = c[0] * f; D[q + 1] = c[1] * f; D[q + 2] = c[2] * f; D[q + 3] = 255; };
    // large-scale tint noise for the baseplates
    const tint = (x, y) => 0.97 + 0.03 * Math.sin(x * 0.011 + Math.sin(y * 0.007) * 2) + 0.02 * Math.sin(y * 0.013 + x * 0.004);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const i = y * MW + x, q = i * 4, s = surf[i];
      if (s === SURF.WALL) {
        // flat barriers (seen from the chase camera they read as low walls)
        const edge = x === 0 || y === 0 || x === MW - 1 || y === MH - 1 || surf[i - 1] !== SURF.WALL || surf[i + 1] !== SURF.WALL || surf[i - MW] !== SURF.WALL || surf[i + MW] !== SURF.WALL;
        set(q, TH.wall(wallKind[i], x, y), edge ? 0.7 : ((x + y) & 3) === 0 ? 1.06 : 1);
        continue;
      }
      if (s === SURF.GRASS || s === SURF.SAND) {
        const pal = s === SURF.SAND ? SA : G;
        // studs every 8px: 4x4 bump with light top-left and shadow bottom-right
        const sx = x & 7, sy = y & 7;
        let c = pal[0], f = tint(x, y);
        if (sx >= 2 && sx <= 5 && sy >= 2 && sy <= 5) {
          const corner = (sx === 2 || sx === 5) && (sy === 2 || sy === 5);
          if (!corner) c = (sx === 2 || sy === 2) ? pal[1] : (sx === 5 || sy === 5) ? pal[2] : pal[0];
          if (sx === 5 && sy === 5) c = pal[2];
        } else if ((sx === 6 && sy >= 3 && sy <= 6) || (sy === 6 && sx >= 3 && sx <= 6)) {
          c = pal === G ? G[3] : SA[2]; f *= pal === G ? 1 : 1.05;
        }
        // baseplate seams every 256px
        if ((x & 255) === 0 || (y & 255) === 0) f *= 0.9;
        set(q, c, f);
      } else if (s === SURF.WATER) set(q, TH.water(x, y));
      else if (s === SURF.BRIDGE) set(q, TH.bridge(x, y));
      else if (s === SURF.ROAD) {
        // smooth tiles 16px with faint seams + speckle
        let c = RD[0];
        if ((x & 15) === 0 || (y & 15) === 0) c = RD[3];
        const h = ((x * 73856093) ^ (y * 19349663)) >>> 0;
        if ((h & 63) === 1) c = RD[1]; else if ((h & 63) === 2) c = RD[2];
        if (space && (h % 997) === 3) c = [120, 200, 255];
        set(q, c);
      } else if (s === SURF.LINE) set(q, TH.line);
      else if (s === SURF.CURB) set(q, TH.curb);
      else if (s === SURF.CURBW) set(q, TH.curbW);
    }
    // rim where water (or the void) meets land
    for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
      const i = y * MW + x;
      if (surf[i] !== SURF.WATER) continue;
      const n4 = [surf[i - 1], surf[i + 1], surf[i - MW], surf[i + MW]];
      if (n4.some(v => v === SURF.GRASS || v === SURF.SAND)) {
        for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
          const j = (y + dy - 1) * MW + (x + dx - 1);
          if (surf[j] === SURF.WATER) set(j * 4, TH.rim);
        }
      }
    }
    if (space) {
      // moon craters, away from the road
      for (let n = 0; n < 90; n++) {
        const r = 6 + rng() * 22, cx = 30 + rng() * (MW - 60), cy = 30 + rng() * (MH - 60);
        const pr = this.project(cx, cy, this.nearestIndex(cx, cy));
        if (pr.d < RH + r + 10) continue;
        for (let y = Math.floor(cy - r - 2); y <= cy + r + 2; y++) for (let x = Math.floor(cx - r - 2); x <= cx + r + 2; x++) {
          if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
          const i = y * MW + x, sf = surf[i];
          if (sf !== SURF.GRASS && sf !== SURF.SAND) continue;
          const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), q = i * 4;
          if (d > r + 1.5) continue;
          let f;
          if (d > r - 1.5) f = (dx + dy) < 0 ? 1.18 : 0.8;          // rim: lit top-left
          else f = 0.78 + 0.12 * ((dx + dy) / (r * 1.5));             // floor: shaded from the top-left
          D[q] = clamp(D[q] * f, 0, 255); D[q + 1] = clamp(D[q + 1] * f, 0, 255); D[q + 2] = clamp(D[q + 2] * f * 1.02, 0, 255);
        }
      }
    }
    this.img = img;
    mc.putImageData(img, 0, 0);
    // start line checkers + grid
    const P0 = this.pts[0];
    const ca = Math.cos(P0.a), sa = Math.sin(P0.a);
    for (let a = -1; a <= 1; a++) for (let l = -RH + 2; l < RH - 2; l += 4) {
      const along = a * 4, lat = l;
      const cx = P0.x + ca * along - sa * lat, cy = P0.y + sa * along + ca * lat;
      mc.fillStyle = ((Math.floor(l / 4) + a) & 1) ? '#16161c' : '#f6f6f0';
      mc.fillRect(Math.round(cx), Math.round(cy), 4, 4);
    }
    mc.fillStyle = space ? '#7fe6ff' : '#f2f2ea';
    for (let g = 0; g < 6; g++) {
      const along = -26 - g * 26, lat = g % 2 ? 16 : -16;
      const p = this.at(P0.s + along);
      const cx = p.x - Math.sin(p.a) * lat, cy = p.y + Math.cos(p.a) * lat;
      // grid bracket (the start straights run east)
      mc.fillRect(Math.round(cx + 10), Math.round(cy - 9), 2, 19);
      mc.fillRect(Math.round(cx + 2), Math.round(cy - 9), 9, 2);
      mc.fillRect(Math.round(cx + 2), Math.round(cy + 8), 9, 2);
    }
    // flowers on the meadow, pebbles and glowing bits on the moon
    for (let n = 0; n < 900; n++) {
      const x = 20 + rng() * (MW - 40) | 0, y = 20 + rng() * (MH - 40) | 0;
      if (this.surf[y * MW + x] !== SURF.GRASS) continue;
      const pr = this.project(x, y, this.nearestIndex(x, y));
      if (pr.d < RH + 26) continue;
      const col = space ? pick(['#5b5e6b', '#4c4f5c', '#6a6d7a', '#7ff0ff', '#d98cff']) : pick(['#ffe14d', '#ff5a7a', '#ffffff', '#ff9a2e', '#c38bff']);
      const cl = 1 + (rng() * 4 | 0);
      for (let k = 0; k < cl; k++) {
        const fx = x + (rng() * 10 - 5) | 0, fy = y + (rng() * 8 - 4) | 0;
        if (this.surf[fy * MW + fx] !== SURF.GRASS) continue;
        mc.fillStyle = space ? '#3d404c' : '#2f7a2c'; mc.fillRect(fx, fy + 1, 2, 2);
        mc.fillStyle = col; mc.fillRect(fx, fy, 2, 2);
        mc.fillStyle = space ? '#c9cdd8' : '#fff6b0'; mc.fillRect(fx, fy, 1, 1);
      }
    }
    // shadows of static scenery
    for (const o of statics) {
      if (!o.shadow) continue;
      mc.globalAlpha = 0.28;
      mc.drawImage(o.shadow.c, Math.round(o.x - o.shadow.ox), Math.round(o.y - o.shadow.oy));
      mc.globalAlpha = 1;
    }
    return map;
  },

  // collision distance field on a 4px grid (solid = walls, water, scenery footprints)
  buildCollision(statics) {
    const GS = 4, GW = MW / GS, GH = MH / GS;
    const solid = new Uint8Array(GW * GH);
    for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
      let n = 0;
      for (let y = 0; y < GS; y++) for (let x = 0; x < GS; x++) {
        const s = this.surf[(gy * GS + y) * MW + gx * GS + x];
        if (s === SURF.WALL || s === SURF.WATER) n++;
      }
      if (n >= 6) solid[gy * GW + gx] = 1;
    }
    for (const o of statics) {
      if (!o.solid) continue;
      const r = o.solid;
      if (r.r) {
        for (let gy = Math.floor((o.y - r.r) / GS); gy <= Math.ceil((o.y + r.r) / GS); gy++)
          for (let gx = Math.floor((o.x - r.r) / GS); gx <= Math.ceil((o.x + r.r) / GS); gx++) {
            if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) continue;
            if ((gx * GS + 2 - o.x) ** 2 + (gy * GS + 2 - o.y) ** 2 <= r.r * r.r) solid[gy * GW + gx] = 1;
          }
      } else {
        for (let gy = Math.floor((o.y + r.y0) / GS); gy <= Math.floor((o.y + r.y1) / GS); gy++)
          for (let gx = Math.floor((o.x + r.x0) / GS); gx <= Math.floor((o.x + r.x1) / GS); gx++)
            if (gx >= 0 && gy >= 0 && gx < GW && gy < GH) solid[gy * GW + gx] = 1;
      }
    }
    // exact euclidean distance transform (Felzenszwalb)
    const INF = 1e20, n = Math.max(GW, GH);
    const f = new Float64Array(n), dd = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    const grid = new Float64Array(GW * GH);
    for (let i = 0; i < GW * GH; i++) grid[i] = solid[i] ? 0 : INF;
    const edt1 = len => {
      let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < len; q++) {
        let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
        while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
        k++; v[k] = q; z[k] = s; z[k + 1] = INF;
      }
      k = 0;
      for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; dd[q] = (q - v[k]) ** 2 + f[v[k]]; }
    };
    for (let x = 0; x < GW; x++) { for (let y = 0; y < GH; y++) f[y] = grid[y * GW + x]; edt1(GH); for (let y = 0; y < GH; y++) grid[y * GW + x] = dd[y]; }
    for (let y = 0; y < GH; y++) { for (let x = 0; x < GW; x++) f[x] = grid[y * GW + x]; edt1(GW); for (let x = 0; x < GW; x++) grid[y * GW + x] = dd[x]; }
    const dist = new Float32Array(GW * GH);
    for (let i = 0; i < GW * GH; i++) dist[i] = solid[i] ? -2 : Math.sqrt(grid[i]) * GS - 2;
    this.GW = GW; this.GH = GH; this.GS = GS; this.dist = dist; this.solid = solid;
  },
  distAt(x, y) {
    const GS = this.GS, GW = this.GW, GH = this.GH;
    const u = clamp(x / GS - 0.5, 0, GW - 1.001), v = clamp(y / GS - 0.5, 0, GH - 1.001);
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
    const d = this.dist, b = j * GW + i;
    return lerp(lerp(d[b], d[b + 1], fu), lerp(d[b + GW], d[b + GW + 1], fu), fv);
  },
  surfAt(x, y) {
    const xi = x | 0, yi = y | 0;
    if (xi < 0 || yi < 0 || xi >= MW || yi >= MH) return SURF.WALL;
    return this.surf[yi * MW + xi];
  },

  // ---------- racing line ----------
  buildRacingLine() {
    const N = this.N, P = this.pts;
    const off = new Float32Array(N);
    const lim = RH - 13;
    const pos = i => { const p = P[i]; return [p.x - Math.sin(p.a) * off[i], p.y + Math.cos(p.a) * off[i]]; };
    for (const stride of [24, 12, 6, 3, 1]) {
      for (let it = 0; it < 70; it++) {
        for (let i = 0; i < N; i++) {
          const a = pos((i - stride + N) % N), b = pos((i + stride) % N), c = pos(i);
          const mx = (a[0] + b[0]) / 2 - c[0], my = (a[1] + b[1]) / 2 - c[1];
          const p = P[i], nx = -Math.sin(p.a), ny = Math.cos(p.a);
          off[i] = clamp(off[i] + (mx * nx + my * ny) * 0.5, -lim, lim);
        }
      }
    }
    // keep the line off the jump approach edges
    this.rl = [];
    for (let i = 0; i < N; i++) { const [x, y] = pos(i); this.rl.push({ x, y, off: off[i], v: 0, k: 0 }); }
    const R = this.rl;
    for (let i = 0; i < N; i++) {
      const a = R[(i - 3 + N) % N], b = R[i], c = R[(i + 3) % N];
      const a1 = Math.atan2(b.y - a.y, b.x - a.x), a2 = Math.atan2(c.y - b.y, c.x - b.x);
      R[i].k = angDiff(a1, a2) / (Math.hypot(c.x - a.x, c.y - a.y) / 2 + 1e-6);
    }
    for (let i = 0; i < N; i++) { let s = 0; for (let q = -4; q <= 4; q++) s += Math.abs(R[(i + q + N) % N].k); R[i].ka = s / 9; }
  },
  // speed profile for an AI with lateral grip `alat` and braking `brk`
  speedProfile(vmax, alat, brk) {
    const N = this.N, R = this.rl, v = new Float32Array(N);
    for (let i = 0; i < N; i++) v[i] = Math.min(vmax, Math.sqrt(alat / Math.max(R[i].ka, 1e-5)));
    for (let pass = 0; pass < 2; pass++) for (let i = N - 1; i >= 0; i--) {
      const nxt = v[(i + 1) % N];
      v[i] = Math.min(v[i], Math.sqrt(nxt * nxt + 2 * brk * this.ds));
    }
    return v;
  },

  buildMinimap(w, h) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of this.pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    const sc = Math.min((w - 8) / (x1 - x0), (h - 8) / (y1 - y0));
    const ox = (w - (x1 - x0) * sc) / 2 - x0 * sc, oy = (h - (y1 - y0) * sc) / 2 - y0 * sc;
    const c = newCanvas(w, h), m = g2d(c);
    const pass = (col, lw) => {
      m.strokeStyle = col; m.lineWidth = lw; m.lineJoin = 'round'; m.beginPath();
      this.pts.forEach((p, i) => (i ? m.lineTo(p.x * sc + ox, p.y * sc + oy) : m.moveTo(p.x * sc + ox, p.y * sc + oy)));
      m.closePath(); m.stroke();
    };
    pass('#141020', 5); pass('#f4f4ec', 2.2);
    // binarize to keep it crisp
    const id = m.getImageData(0, 0, w, h);
    for (let i = 3; i < id.data.length; i += 4) id.data[i] = id.data[i] > 110 ? 255 : 0;
    m.putImageData(id, 0, 0);
    const p0 = this.pts[0];
    m.fillStyle = '#ffd43c'; m.fillRect(Math.round(p0.x * sc + ox) - 1, Math.round(p0.y * sc + oy) - 3, 2, 6);
    return { c, sc, ox, oy };
  }
};

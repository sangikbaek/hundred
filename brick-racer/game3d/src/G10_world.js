// ============================================================
//  world: car definitions, scenery placement (collision
//  footprints), boost pads, jump ramp, coins
// ============================================================
const CAR_DEFS = [
  { id: 'van', name: '타이거 밴', mine: true, build: buildVan, maxV: 214, acc: 142, turn: 2.5, grip: 7.8, mass: 1.5, rad: 11, coff: 13, eng: [46, 104], drift: 1.0,
    stats: [5, 3, 3, 5], tag: '옆이 뻥 뚫린 줄무늬 기둥 밴', color: '#ffcb22', dark: '#c25a10', desc: '무겁고 빠름! 부딪혀도 끄떡없어요' },
  { id: 'buggy', name: '화이트 썬더', mine: true, build: buildBuggy, maxV: 205, acc: 190, turn: 2.9, grip: 9.4, mass: 1.0, rad: 11, coff: 6, eng: [66, 142], drift: 1.18,
    stats: [4, 5, 5, 2], tag: '미니피규어가 모는 버기', color: '#f4f4ef', dark: '#3b3f4a', desc: '가볍고 날쌘 드리프트 머신' },
  { id: 'train', name: '303 기관차', mine: true, build: buildTrain, maxV: 224, acc: 128, turn: 2.5, grip: 8.0, mass: 1.7, rad: 9, coff: 18, eng: [40, 92], drift: 1.0,
    stats: [5, 2, 3, 5], tag: '시속 303km 레일 화물차', color: '#f2705a', dark: '#6e3ca8', desc: '출발은 느려도 달리면 가장 빠른 기관차' }
];
const KART_DEFS = [
  { id: 'k_red', name: '빨강 로켓', team: 'red', shirt: 'white', helmet: 'red', color: '#da2a1d' },
  { id: 'k_green', name: '초록 터보', team: 'green', shirt: 'lime', helmet: 'dgreen', color: '#2e8f3e' },
  { id: 'k_purple', name: '보라 번개', team: 'purple', shirt: 'pink', helmet: 'purple', color: '#8d47d9' },
  { id: 'k_azure', name: '하늘 제트', team: 'azure', shirt: 'white', helmet: 'blue', color: '#2db4ec' }
].map(k => Object.assign({ build: () => buildKart(C[k.team], C[k.shirt], C[k.helmet]), maxV: 206, acc: 168, turn: 2.75, grip: 8.8, mass: 0.9, rad: 8.5, coff: 4.5, eng: [80, 160], drift: 1.05 }, k));
const ALL_DEFS = CAR_DEFS.concat(KART_DEFS);

function carName(i) {
  const n = Store.data.names && Store.data.names[i];
  return (n && n.trim()) || CAR_DEFS[i].name;
}

const World = {
  statics: [], coins: [], pads: [], ramp: null, flags: [],
  addStatic(kind, x, y, solid, opt = {}) {
    const o = Object.assign({ kind, x, y, solid, yaw: 0, sc: 1, v: 0, rad: 14 }, opt);
    this.statics.push(o);
    return o;
  },
  freeAt(x, y, r, roadGap) {
    if (x < 30 || y < 30 || x > MW - 30 || y > MH - 30) return false;
    for (let a = 0; a < 8; a++) {
      const px = x + Math.cos(a / 8 * TAU) * r * 0.8, py = y + Math.sin(a / 8 * TAU) * r * 0.8;
      if (Track.surfAt(px, py) !== SURF.GRASS) return false;
    }
    const pr = Track.project(x, y, Track.nearestIndex(x, y));
    if (pr.d < RH + roadGap) return false;
    for (const o of this.statics) if ((o.x - x) ** 2 + (o.y - y) ** 2 < (r + (o.rad || 14)) ** 2) return false;
    return true;
  },
  // rectangle footprint helper (axis aligned, centred)
  rect(w, h) { return { x0: -w / 2, y0: -h / 2, x1: w / 2, y1: h / 2 }; },
  buildScenery(rng) {
    this.statics.length = 0;
    const P0 = Track.pts[0];
    const space = TrackDef.theme === 'space';
    // start gantry legs
    const lg = RH + 16;
    this.addStatic('gantryLeg', P0.x, P0.y - lg, { r: 5 }, { rad: 10, hidden: true });
    this.addStatic('gantryLeg', P0.x, P0.y + lg, { r: 5 }, { rad: 10, hidden: true });
    if (space) this.sceneSpace(rng, P0); else this.sceneMeadow(rng, P0);
    // flags along the start straight
    this.flags = [];
    if (!space) for (let x = P0.x - 340; x <= P0.x + 420; x += 76) {
      this.flags.push({ x, y: P0.y + RH + 30, col: ['#da2a1d', '#ffcb22', '#1d63d6', '#2e8f3e', '#ff7a1a'][((x / 76) | 0) % 5], ph: x * 0.1 });
    }
  },
  // billboards on the outside of some corners
  boards(rng, n, kind) {
    let placed = 0;
    for (let i = 7; i < Track.N && placed < n; i += 23) {
      const p = Track.pts[i];
      if (Math.abs(p.k) < 1 / 160) continue;
      const side = p.k > 0 ? -1 : 1, lat = side * (RH + CURB + 46);
      const x = p.x - Math.sin(p.a) * lat, y = p.y + Math.cos(p.a) * lat;
      if (!this.freeAt(x, y, 26, 40)) continue;
      // face the road
      const yaw = Math.atan2(p.y - y, p.x - x);
      this.addStatic(kind, x, y, { r: 6 }, { rad: 30, yaw, v: placed });
      placed++;
      i += 20;
    }
  },
  sceneMeadow(rng, P0) {
    // grandstand north of the start straight, pit garages south of it
    this.addStatic('stand', P0.x - 20, P0.y - RH - 78, this.rect(560, 64), { rad: 0, w: 560, d: 64 });
    this.addStatic('pits', P0.x - 40, P0.y + RH + 92, this.rect(520, 46), { rad: 0, w: 520, d: 46 });
    this.addStatic('tower', P0.x + 300, P0.y + RH + 84, { r: 12 }, { rad: 30 });
    // houses
    const houses = [[600, 1120], [1410, 1170], [1260, 300], [820, 160], [1340, 860], [130, 1440], [1920, 600]];
    houses.forEach(([x, y], i) => {
      x *= WK; y *= WK;
      if (!this.freeAt(x, y, 36, 40)) return;
      const turn = rng() < 0.5;
      this.addStatic('house', x, y, turn ? this.rect(34, 44) : this.rect(44, 34), { rad: 40, v: i, yaw: turn ? Math.PI / 2 : 0 });
    });
    this.boards(rng, 7, 'board');
    // tyre stacks on the inside of tight corners
    for (let i = 0; i < Track.N; i += 9) {
      const p = Track.pts[i];
      if (Math.abs(p.k) < 1 / 95) continue;
      const side = p.k > 0 ? 1 : -1, lat = side * (RH + CURB + 14);
      const x = p.x - Math.sin(p.a) * lat, y = p.y + Math.cos(p.a) * lat;
      if (!this.freeAt(x, y, 8, 18)) continue;
      this.addStatic('tires', x, y, { r: 5 }, { rad: 9, yaw: rng() * TAU });
    }
    // trees: pines in the west, round trees elsewhere, bushes everywhere
    let tries = 0, placed = 0;
    while (placed < Math.min(560, 300 * WK * WK * 0.8) && tries < 20000) {
      tries++;
      const x = 30 + rng() * (MW - 60), y = 30 + rng() * (MH - 60);
      const kind = rng();
      const isPine = x < 760 * WK ? kind < 0.65 : kind < 0.2;
      const isBush = kind > 0.8;
      const r = isBush ? 10 : 15;
      if (!this.freeAt(x, y, r, isBush ? 24 : 38)) continue;
      const v = (rng() * 3) | 0, sc = 0.8 + rng() * 0.5, yaw = rng() * TAU;
      if (isBush) this.addStatic('bush', x, y, null, { rad: r, v, sc, yaw });
      else if (isPine) this.addStatic('pine', x, y, { r: 5 }, { rad: r, v, sc, yaw });
      else this.addStatic('tree', x, y, { r: 6 }, { rad: r, v, sc, yaw });
      placed++;
    }
  },
  sceneSpace(rng, P0) {
    this.addStatic('station', P0.x - 60, P0.y - RH - 82, this.rect(420, 60), { rad: 0, w: 420, d: 60 });
    this.addStatic('launch', 1420 * WK, 470 * WK, { r: 34 }, { rad: 60 });
    const L = [['dome', 1000, 410], ['dome', 1500, 1080], ['dome', 560, 1040], ['dome', 1660, 560], ['ant', 860, 420], ['ant', 1690, 1150], ['ant', 600, 640],
      ['rocket', 390, 1150], ['rocket', 640, 1445], ['dome', 1900, 1450], ['ant', 120, 700]];
    L.forEach(([k, x, y], i) => {
      x *= WK; y *= WK;
      const big = k === 'dome' ? 40 : 20;
      if (!this.freeAt(x, y, big, 40)) return;
      if (k === 'dome') this.addStatic('dome', x, y, { r: 22 }, { rad: 44, v: i });
      else if (k === 'ant') this.addStatic('antenna', x, y, { r: 6 }, { rad: 22, yaw: rng() * TAU });
      else this.addStatic('rocket', x, y, { r: 10 }, { rad: 22 });
      if (k === 'dome') for (let a = 0; a < 2; a++) {
        const ax = x + (a ? 34 : -32), ay = y + 26;
        if (this.freeAt(ax, ay, 6, 30)) this.addStatic('astro', ax, ay, null, { rad: 6, yaw: rng() * TAU });
      }
    });
    this.boards(rng, 6, 'neon');
    // glowing posts on the inside of tight corners
    for (let i = 0; i < Track.N; i += 9) {
      const p = Track.pts[i];
      if (Math.abs(p.k) < 1 / 95) continue;
      const side = p.k > 0 ? 1 : -1, lat = side * (RH + CURB + 14);
      const x = p.x - Math.sin(p.a) * lat, y = p.y + Math.cos(p.a) * lat;
      if (!this.freeAt(x, y, 8, 18)) continue;
      this.addStatic('post', x, y, { r: 4 }, { rad: 9 });
    }
    // moon rocks and crystals
    let tries = 0, placed = 0;
    while (placed < 200 && tries < 9000) {
      tries++;
      const x = 30 + rng() * (MW - 60), y = 30 + rng() * (MH - 60);
      const cry = rng() < 0.24;
      const r = cry ? 12 : 14;
      if (!this.freeAt(x, y, r, 30)) continue;
      const v = (rng() * 3) | 0, sc = 0.7 + rng() * 0.7, yaw = rng() * TAU;
      if (cry) this.addStatic('crystal', x, y, { r: 5 }, { rad: r, v, sc, yaw });
      else this.addStatic('rock', x, y, { r: 7 * sc }, { rad: r, v, sc, yaw });
      placed++;
    }
  },
  setupTrackItems() {
    this.pads = TrackDef.padsAt.map(([x, y]) => {
      const s = Track.sAt(x, y), p = Track.at(s);
      return { s, x: p.x, y: p.y, a: p.a };
    });
    const rs = Track.sAt(TrackDef.rampAt[0], TrackDef.rampAt[1]);
    const len = 64 * SPX;
    const p0 = Track.at(rs - len);
    this.ramp = { s0: rs - len, s1: rs, h: 20 * SPX, x: p0.x, y: p0.y, a: p0.a };
    this.coins = [];
    for (const [x, y, lat] of TrackDef.coinsAt) {
      const s = Track.sAt(x, y);
      for (let k = 0; k < 4; k++) {
        const p = Track.at(s + k * 17);
        this.coins.push({ x: p.x - Math.sin(p.a) * lat, y: p.y + Math.cos(p.a) * lat, on: true, t: 0, ph: k * 0.4 });
      }
    }
  },
  resetItems() { for (const c of this.coins) { c.on = true; c.t = 0; } }
};

// height of the drivable surface (only the jump ramp sticks up)
function groundAt(x, y) {
  const R = World.ramp;
  if (!R) return 0;
  if (Math.abs(x - R.x) > 60 || Math.abs(y - R.y) > 60) return 0;
  const pr = Track.project(x, y, Track.nearestIndex(x, y));
  if (Math.abs(pr.lat) > RH - 2) return 0;
  let ds = pr.s - R.s0;
  if (ds < -Track.L / 2) ds += Track.L;
  if (ds < 0 || ds > R.s1 - R.s0) return 0;
  return R.h * ds / (R.s1 - R.s0);
}

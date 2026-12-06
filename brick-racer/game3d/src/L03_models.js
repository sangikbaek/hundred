// ============================================================
//  models: the two cars from the photos, rival karts, scenery
//  (mm units, +x = front of the car, +y = right side, z up)
// ============================================================

// Car 1 (타이거 밴, photos 3-4; the smoked face with the red + lime row is
// the front): a long open-sided van. Four 2x6 corner pillars of stacked
// bricks (yellow x3, orange, then yellow on the front pair and red on the
// rear pair), a 4-stud open gap on each side, smoked front and rear faces,
// white floor, orange bumpers, dark sport wheels, and a blue | white | blue
// roof that overhangs one stud at each end
function buildVan() {
  const m = new Vox(-74, 74, -36, 36, 76);
  const Y = C.yellow, O = C.orange, R = C.red;
  for (const wx of [-42, 42]) {
    wheel(m, wx, 12, -34, -24, 12, -1, 'gun');
    wheel(m, wx, 12, 24, 34, 12, 1, 'gun');
  }
  m.box(-60, -16, 6.4, 60, 16, 16, C.dgray);                // chassis
  m.box(-54, -24, 9.6, -30, 24, 16, C.dgray);                // axle holders
  m.box(30, -24, 9.6, 54, 24, 16, C.dgray);
  m.box(54, -16, 6.4, 64, 16, 16, O);                        // orange bumpers
  m.box(-64, -16, 6.4, -54, 16, 16, O);
  m.plate(-8, -3, 5, 16, 6, C.white);                        // floor 6x16
  // corner pillars, five bricks each (bottom to top)
  for (const [sx, top] of [[2, Y], [-8, C.bred]]) {        // the red bricks on the rear pillars are the brake lights
    for (const sy of [-3, 1]) {
      [Y, Y, Y, O, top].forEach((c, k) => m.brick(sx, sy, 6 + k * 3, 6, 2, 3, c));
    }
  }
  const fz = k => 19.2 + k * B;
  // front face between the front pillars: white, smoke, lime | red, smoke, smoke
  m.box(56, -8, fz(0), 64, 8, fz(1), C.white);
  m.box(56, -8, fz(1), 64, 8, fz(2), C.smoke);
  m.box(56, -8, fz(2), 64, 0, fz(3), C.lime);
  m.box(56, 0, fz(2), 64, 8, fz(3), C.red);
  m.box(56, -8, fz(3), 64, 8, fz(5), C.smoke);
  // rear face: white base, smoked panels with one white brick
  m.box(-64, -8, fz(0), -56, 8, fz(1), C.white);
  m.box(-64, -8, fz(1), -56, 8, fz(5), C.smoke);
  m.box(-64, -8, fz(3), -56, 0, fz(4), C.white);
  // small headlights on the front bumper (the car has no extra tail lights: see the rear pillars)
  m.box(64, -14, 9, 65.6, -9, 13.8, C.tyel); m.box(64, 9, 9, 65.6, 14, 13.8, C.tyel);
  // roof: blue 4 | white 10 | blue 4
  m.plate(5, -3, 21, 4, 6, C.blue);
  m.plate(-5, -3, 21, 10, 6, C.white);
  m.plate(-9, -3, 21, 4, 6, C.blue);
  m.finishStuds();
  return m;
}

// Car 2: white buggy, black framed smoked doors, minifig driver standing
// at a grey steering post, light-grey dashboard, orange tile on the roof,
// rear rails on white / red round / orange columns, sport wheels
function buildBuggy() {
  const m = new Vox(-58, 52, -36, 36, 78);
  for (const wx of [-27, 27]) {
    wheel(m, wx, 12, -34, -24, 12, -1, 'sport');
    wheel(m, wx, 12, 24, 34, 12, 1, 'sport');
  }
  m.box(-38, -16, 6.4, 38, 16, 16, C.white);
  m.box(-34, -24, 9.6, -20, 24, 16, C.white);
  m.box(20, -24, 9.6, 34, 24, 16, C.white);
  m.plate(-5, -3, 5, 10, 6, C.white);                       // floor 6x10
  m.box(32, -24, 9.6, 40, -16, 16, C.orange); m.box(32, 16, 9.6, 40, 24, 16, C.orange);
  m.box(-40, -24, 9.6, -32, -16, 16, C.orange); m.box(-40, 16, 9.6, -32, 24, 16, C.orange);
  m.box(40, -22, 11, 41.6, -17, 15, C.tyel); m.box(40, 17, 11, 41.6, 22, 15, C.tyel);
  // black window frames with smoked doors on both sides
  for (const s of [-1, 1]) {
    const y0 = s < 0 ? -24 : 20, y1 = s < 0 ? -20 : 24;
    m.box(-32, y0, 19.2, -28, y1, 67.2, C.black); m.box(-4, y0, 19.2, 0, y1, 67.2, C.black);
    m.box(-32, y0, 64, 0, y1, 67.2, C.black); m.box(-32, y0, 19.2, 0, y1, 22.4, C.black);
    m.box(-17, y0, 22.4, -15, y1, 64, C.black);
    m.box(-28, y0, 22.4, -4, y1, 64, C.smoke, true);
    const yo = s < 0 ? -26 : 24;
    m.box(-21, yo, 40, -15, yo + 2, 43.2, C.silver);
  }
  // front posts, smoked panels, dashboard
  m.box(32, -24, 19.2, 40, -16, 67.2, C.black); m.box(32, 16, 19.2, 40, 24, 67.2, C.black);
  m.box(36, -16, 19.2, 40, 16, 44.8, C.smoke);
  m.box(36, -16, 48, 40, 16, 67.2, C.smoke);
  m.plate(3, -3, 14, 3, 6, C.lgray);
  m.box(28, 0, 19.2, 36, 8, 28.8, C.lime);
  // steering post + driver
  m.plate(2, -2, 6, 1, 1, C.black);
  m.cylZ(20, -12, 22.4, 41.6, 3.8, C.lgray);
  minifig(m, 5, -12, 19.2, { legs: C.black, torso: C.red, arms: C.red, reach: true, torsoMark: C.dgray });
  m.brick(2, 1, 6, 1, 2, 3, C.white);
  // rear columns: white brick, red round brick, two orange bricks, white plate, then rails
  for (const s of [-1, 1]) {
    const y0 = s < 0 ? -24 : 16, y1 = y0 + 8;
    m.box(-40, y0, 19.2, -32, y1, 28.8, C.white);
    m.cylZ(-36, (y0 + y1) / 2, 28.8, 38.4, 3.8, C.bred);   // red round bricks = brake lights
    m.box(-40, y0, 38.4, -32, y1, 57.6, C.orange);
    m.box(-40, y0, 57.6, -32, y1, 60.8, C.white);
    m.box(-56, y0, 60.8, -32, y1, 64, C.white);
    m.studList.push([-7, y0 / 8, 3, 1, 64, C.white]);
  }
  m.box(-56, -16, 60.8, -48, 16, 64, C.white);              // rear cross bar
  // roof with orange tile
  m.plate(-5, -3, 21, 10, 6, C.white);
  m.box(-8, -8, 70.4, 8, 8, 73.6, C.orange);
  m.finishStuds();
  return m;
}

// Car 3: the train wagon car (photos 5-8). A long dark-grey baseplate on two bogies, a white / light-grey battery
// box at the front with a see-through "303 km/h" sign and cyan LED lights taped to the corners, a coral wall
// capped by a yellow slab behind it, then plum steps that fall away to the rear
function buildTrain() {
  const m = new Vox(-84, 84, -30, 30, 84);
  for (const wx of [-60, -44, 44, 60]) {
    wheel(m, wx, 8, 19, 25, 8, 1, 'gun');
    wheel(m, wx, 8, -25, -19, 8, -1, 'gun');
  }
  for (const bx of [-52, 52]) m.box(bx - 16, -20, 6, bx + 16, 20, 16, C.black);   // bogies
  m.plate(-10, -3, 5, 20, 6, C.dgray);                                          // 6 x 20 baseplate
  // battery box: light-grey body, white top, sign with a green label, green LED
  m.brick(3, -2, 6, 6, 4, 8, C.lgray, false);
  m.brick(3, -2, 14, 6, 4, 3, C.white);
  m.box(72, -13, 46, 74, 13, 58, C.glass); m.box(74, -13, 51, 75, 13, 56, C.lime);
  m.box(72, -1.5, 36, 73, 1.5, 40, C.lime);
  m.box(76, -22, 19.2, 80, -16, 27, C.tcy); m.box(76, 16, 19.2, 80, 22, 27, C.tcy);   // LED headlights
  // coral wall with the yellow slab on top
  m.brick(-1, -3, 6, 4, 6, 15, C.coral, false);
  m.brick(-2, -3, 21, 6, 6, 3, C.yellow);
  // plum steps down to the back
  m.brick(-5, -3, 6, 4, 6, 12, C.plum);
  m.brick(-7, -3, 6, 2, 6, 9, C.plum);
  m.brick(-9, -3, 6, 2, 6, 6, C.plum);
  m.finishStuds();
  return m;
}

// rival kart (one model, many colours)
function buildKart(team, shirt, helmet) {
  const m = new Vox(-38, 42, -26, 26, 48);
  for (const wx of [-20, 20]) {
    wheel(m, wx, 8, -24, -17, 8, -1, 'kart');
    wheel(m, wx, 8, 17, 24, 8, 1, 'kart');
  }
  m.box(-26, -10, 4.8, 26, 10, 8, C.black);
  m.plate(-3.5, -2, 2.5, 7, 4, team);                        // x -28..28, z 8..11.2
  m.box(28, -10, 8, 36, 10, 11.2, team);
  m.box(28, -6, 11.2, 34, 6, 14.4, team);
  m.box(34, -20, 5, 40, 20, 8, C.black);                     // front wing
  m.box(-12, -16, 11.2, 12, -12, 16, team); m.box(-12, 12, 11.2, 12, 16, 16, team);
  m.box(-16, -8, 11.2, -2, 8, 14.4, C.black);
  m.box(-18, -8, 14.4, -14, 8, 27.2, C.black);
  m.box(-28, -10, 11.2, -18, 10, 20.8, C.dgray);
  m.box(-33, -8, 14, -28, -4, 17.6, C.silver); m.box(-33, 4, 14, -28, 8, 17.6, C.silver);
  m.box(-30, -9, 20.8, -26, -6, 30.4, C.black); m.box(-30, 6, 20.8, -26, 9, 30.4, C.black);
  m.box(-35, -18, 30.4, -23, 18, 33.6, team);
  m.box(12, -6, 18, 14, 6, 25, C.black);
  minifig(m, -8, 0, 14.4, { sit: true, legs: C.dgray, torso: shirt, arms: shirt, reach: true, helmet });
  m.finishStuds();
  return m;
}

// ---------- scenery ----------
function buildTree(seed) {
  const r = makeRng(seed);
  const m = new Vox(-40, 40, -40, 40, 124);
  m.cylZ(0, 0, 0, 40, 6.5, C.brown);
  const layers = [[30, 46, 24], [46, 70, 33], [70, 92, 30], [92, 106, 22], [106, 116, 12]];
  for (const [z0, z1, rad] of layers) {
    m.cylZ(0, 0, z0, z1, rad, (x, y, z) => {
      const d = Math.hypot(x, y);
      if (d > rad) return 0;
      const n = r();
      if (d > rad - 4 && n < 0.06) return C.red;
      return n < 0.18 ? C.dgreen : z > z1 - 4 && n < 0.6 ? C.lgreen : C.green;
    });
  }
  return m;
}
function buildPine(seed) {
  const r = makeRng(seed);
  const m = new Vox(-36, 36, -36, 36, 120);
  m.cylZ(0, 0, 0, 24, 4.5, C.dbrown);
  const layers = [[16, 40, 32], [36, 60, 24], [56, 78, 17], [74, 94, 10], [90, 104, 5]];
  for (const [z0, z1, rad] of layers) {
    m.fill(-rad, -rad, z0, rad, rad, z1, (x, y, z) => {
      const t = (z - z0) / (z1 - z0), rr = rad * (1 - t * 0.55);
      const d = Math.hypot(x, y);
      if (d > rr) return 0;
      return d > rr - 3 && r() < 0.35 ? C.green : C.dgreen;
    });
  }
  return m;
}
function buildBush(seed) {
  const r = makeRng(seed);
  const m = new Vox(-22, 22, -22, 22, 30);
  for (const [z0, z1, rad] of [[0, 9, 18], [9, 17, 16], [17, 23, 11], [23, 27, 6]]) {
    m.cylZ(0, 0, z0, z1, rad, (x, y) => (Math.hypot(x, y) <= rad ? (r() < 0.25 ? C.green : r() < 0.06 ? C.pink : C.lgreen) : 0));
  }
  return m;
}
function buildHouse(wall, roof, door) {
  const m = new Vox(-44, 44, -36, 36, 104);
  m.plate(-5, -4, 0, 10, 8, C.lgray, false);
  for (let k = 0; k < 4; k++) {
    const z0 = P + k * B, z1 = z0 + B;
    m.box(-40, -32, z0, 40, 32, z1, wall);
  }
  // windows & door on the south (+y) face, windows on the sides
  m.box(-30, 30, 3.2, -18, 32.5, 29, door);
  m.box(-28, 30.5, 5, -20, 32.5, 27, C.dbrown);
  m.box(-8, 30, 14, 8, 32.5, 32, C.tblue); m.box(16, 30, 14, 32, 32.5, 32, C.tblue);
  m.box(-1, 30, 14, 1, 32.6, 32, C.white); m.box(23, 30, 14, 25, 32.6, 32, C.white);
  m.box(40, -12, 14, 42, 12, 32, C.tblue); m.box(-42, -12, 14, -40, 12, 32, C.tblue);
  // stepped gable roof along x
  const z0 = P + 4 * B;
  for (let k = 0; k < 12; k++) {
    const half = 38 - k * 3.4;
    if (half <= 2) break;
    m.box(-44, -half, z0 + k * P, 44, half, z0 + (k + 1) * P, k % 3 === 2 ? C.dred : roof);
  }
  m.box(18, -16, z0 + 4 * P, 26, -8, z0 + 14 * P, C.lgray);
  return m;
}
// one short section of the grandstand (several sit side by side, so each
// gets its own depth in the chase camera); fans are little brick people
function buildStandSeg(seed) {
  const m = new Vox(-42, 42, -64, 16, 84);
  const rng = makeRng(seed);
  const shirts = [C.red, C.blue, C.green, C.yellow, C.orange, C.purple, C.white, C.azure, C.pink];
  for (let r = 0; r < 4; r++) {
    const y1 = 16 - r * 20, y0 = y1 - 20, z1 = (r + 1) * 12.8;
    m.box(-40, y0, 0, 40, y1, z1, C.lgray);
    m.box(-40, y1 - 4, z1, 40, y1, z1 + 3.2, r % 2 ? C.blue : C.azure);
    for (let x = -34; x < 36; x += 11) {
      if (rng() < 0.18) continue;
      const cx = x + rng() * 3, cy = y0 + 9, sh = shirts[(rng() * shirts.length) | 0];
      m.box(cx - 4, cy - 3, z1, cx + 4, cy + 3, z1 + 8, sh);
      m.box(cx - 3, cy - 3, z1 + 8, cx + 3, cy + 3, z1 + 14, C.skin);
      const hair = rng();
      if (hair < 0.6) m.box(cx - 3, cy - 3, z1 + 12.8, cx + 3, cy + 3, z1 + 14.4, hair < 0.3 ? C.dbrown : hair < 0.45 ? C.black : C.yellow);
      if (rng() < 0.35) m.box(cx + 4, cy - 1, z1 + 8, cx + 6, cy + 1, z1 + 17, C.skin);
    }
  }
  m.box(-42, -64, 51.2, 42, -60, 76, C.white);
  m.box(-42, -64, 64, 42, -60, 68, C.red);
  return m;
}
function buildGantry(half) {
  const m = new Vox(-16, 16, -half - 12, half + 12, 120);
  for (const s of [-1, 1]) {
    const yc = s * half;
    m.box(-8, yc - 8, 0, 8, yc + 8, 96, C.dgray);
    m.box(-10, yc - 10, 0, 10, yc + 10, 6.4, C.mgray);
  }
  m.fill(-14, -half - 8, 96, 14, half + 8, 112, (x, y, z) => ((Math.floor((y + 400) / 8) + Math.floor((x + 400) / 8) + Math.floor((z - 96) / 8)) % 2 ? C.black : C.white));
  return m;
}
function buildTires() {
  const m = new Vox(-12, 12, -12, 12, 26);
  for (let k = 0; k < 3; k++) {
    m.cylZ(0, 0, k * 8, k * 8 + 7.2, 11, (x, y) => { const d = Math.hypot(x, y); return d <= 11 && d >= 5 ? (k === 1 ? C.red : C.black) : 0; });
  }
  return m;
}
function buildRamp(half) {
  const m = new Vox(0, 64, -half, half, 24);
  m.fill(0, -half, 0, 64, half, 22, (x, y, z) => {
    const top = (x / 64) * 20;
    if (z > top + 1.2) return 0;
    if (x > 60 && z < top + 1.2) return C.black;
    if (z > top - 2.2) return Math.floor((y + x * 0.6 + 400) / 14) % 2 ? C.black : C.yellow;
    return C.dgray;
  });
  return m;
}
function buildStartLights() {
  const m = new Vox(-30, 30, -8, 8, 112);
  m.box(-3, -3, 0, 3, 3, 80, C.dgray);
  m.box(-28, -6, 78, 28, 6, 104, C.black);
  return m;
}

// ---------- space scenery ----------
function buildDome(seed) {
  const m = new Vox(-46, 46, -46, 46, 64);
  m.cylZ(0, 0, 0, 3.2, 45, C.lgray);
  m.fill(-41, -41, 3.2, 41, 41, 45, (x, y, z) => {
    const d = Math.hypot(x, y, z - 3.2);
    if (d > 41) return 0;
    if (z > 16 && z < 23) return C.tblue;
    return (Math.floor(Math.atan2(y, x) / (TAU / 12) + 12) % 2 && z < 16) ? C.white : C.white;
  });
  m.box(-8, 30, 3.2, 8, 44, 20.8, C.dgray);              // airlock door facing south
  m.box(-9, 30, 20.8, 9, 44, 24, C.blue);
  m.cylZ(0, 0, 44, 58, 1.6, C.lgray);                    // antenna with a red light
  m.box(-2, -2, 58, 2, 2, 61, C.tred);
  return m;
}
function buildAntenna() {
  const m = new Vox(-34, 34, -34, 34, 112);
  m.box(-10, -10, 0, 10, 10, 6.4, C.dgray);
  m.cylZ(0, 0, 6.4, 74, 2.6, C.lgray);
  const cx = 4, cz = 82, nx = 0.7071, nz = 0.7071;
  m.fill(-32, -32, 58, 32, 32, 106, (x, y, z) => {
    const rx = x - cx, rz = z - cz;
    const along = rx * nx + rz * nz;
    const px = rx - along * nx, pz = rz - along * nz;
    const rr = Math.hypot(px, y, pz);
    if (rr > 25) return 0;
    const curve = (rr * rr) / 95;
    if (Math.abs(along - curve) < 1.7) return rr < 3.2 ? C.dgray : C.white;
    if (rr < 1.6 && along > curve && along < 16) return C.lgray;   // feed horn arm
    return 0;
  });
  m.box(cx + 10, -1.6, cz + 9, cx + 14, 1.6, cz + 13, C.tred);
  return m;
}
function buildRocket() {
  const m = new Vox(-30, 30, -30, 30, 168);
  m.box(-26, -26, 0, 26, 26, 6.4, C.dgray);
  m.fill(-27, -27, 6.4, 27, 27, 8, (x, y) => (Math.floor((x + y + 400) / 6) % 2 ? C.yellow : C.black));
  m.cylZ(0, 0, 8, 16, 6.5, C.dgray);                                         // engine bell
  m.cylZ(0, 0, 16, 120, 10, (x, y, z) => (Math.hypot(x, y) > 10 ? 0 : (z > 92 && z < 99) || (z > 38 && z < 44) ? C.red : C.white));
  m.box(-3, 7, 100, 3, 11, 107, C.tblue);                                    // window
  m.fill(-10, -10, 120, 10, 10, 152, (x, y, z) => (Math.hypot(x, y) <= 10 * (1 - (z - 120) / 32) ? C.red : 0));
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    m.fill(-26, -26, 14, 26, 26, 46, (x, y, z) => {
      const t = x * dx + y * dy, perp = Math.abs(x * dy - y * dx);
      return perp < 1.8 && t > 8 && t < 10 + (46 - z) * 0.42 ? C.red : 0;
    }, true);
  }
  return m;
}
function buildMoonRock(seed) {
  const r = makeRng(seed);
  const m = new Vox(-32, 32, -32, 32, 40);
  const blobs = [];
  for (let k = 0; k < 4; k++) blobs.push([(r() - 0.5) * 24, (r() - 0.5) * 24, 4 + r() * 10, 9 + r() * 9]);
  m.fill(-30, -30, 0, 30, 30, 36, (x, y, z) => {
    for (const [bx, by, bz, rad] of blobs) {
      if (Math.hypot(x - bx, y - by, (z - bz) * 1.25) <= rad) {
        const n = r();
        return n < 0.12 ? C.dgray : z > bz + rad * 0.35 ? C.lgray : C.mgray;
      }
    }
    return 0;
  });
  return m;
}
function buildCrystal(seed) {
  const r = makeRng(seed);
  const m = new Vox(-26, 26, -26, 26, 72);
  m.fill(-14, -14, 0, 14, 14, 6, (x, y) => (Math.hypot(x, y) < 13 ? C.dgray : 0));
  const col = r() < 0.5 ? C.cryst : C.crystp;
  for (let k = 0; k < 6; k++) {
    const bx = (r() - 0.5) * 16, by = (r() - 0.5) * 16, tx = (r() - 0.5) * 0.5, ty = (r() - 0.5) * 0.5;
    const h = 24 + r() * 42, rad = 5 + r() * 4;
    m.fill(-26, -26, 3, 26, 26, h + 3, (x, y, z) => {
      const cx = bx + tx * z, cy = by + ty * z;
      return Math.hypot(x - cx, y - cy) < rad * (1 - z / (h * 1.12)) ? col : 0;
    });
  }
  return m;
}
function buildAstronaut() {
  const m = new Vox(-16, 16, -16, 16, 48);
  minifig(m, 0, 0, 0, { legs: C.white, torso: C.white, arms: C.white, helmet: C.white, visor: C.gold, torsoMark: C.blue });
  m.box(-9, -6, 18, -4, 6, 30, C.lgray);                   // air pack
  return m;
}
function buildLightPost() {
  const m = new Vox(-12, 12, -12, 12, 52);
  m.box(-6, -6, 0, 6, 6, 3.2, C.dgray);
  m.cylZ(0, 0, 3.2, 40, 2, C.lgray);
  m.box(-4, -4, 40, 4, 4, 47, C.cryst);
  m.box(-5, -5, 47, 5, 5, 48.6, C.dgray);
  return m;
}

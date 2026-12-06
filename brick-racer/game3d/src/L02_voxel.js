// ============================================================
//  voxel bricks: models are built from toy-brick-sized boxes (mm),
//  stored as 2mm x 2mm x 1.6mm voxels (4 per stud, 2 per plate),
//  and rendered into pixel sprites from any angle
// ============================================================
const VX = 2, VZ = 1.6;          // voxel size in mm
const S = 8, P = 3.2, B = 9.6;   // stud, plate, brick in mm
const PAL = [null];
const C = {};
function defCol(name, hex, a = 1) { const [r, g, b] = hexRgb(hex); C[name] = PAL.length; PAL.push({ r, g, b, a, hex }); }
defCol('white', '#f4f4ef'); defCol('lgray', '#a9afb5'); defCol('mgray', '#80868d'); defCol('dgray', '#5d6168');
defCol('black', '#2b2c33'); defCol('yellow', '#ffcb22'); defCol('orange', '#ff7a1a'); defCol('red', '#da2a1d');
defCol('dred', '#9b1d14'); defCol('blue', '#1d63d6'); defCol('dblue', '#1b3a7a'); defCol('azure', '#2db4ec');
defCol('green', '#2e8f3e'); defCol('lgreen', '#5cbc3c'); defCol('dgreen', '#1f6a33'); defCol('lime', '#b9e226');
defCol('brown', '#7c4524'); defCol('dbrown', '#53301a'); defCol('tan', '#e4c891'); defCol('skin', '#ffd43c');
defCol('purple', '#8d47d9'); defCol('pink', '#ff70b0'); defCol('silver', '#e2e7ec'); defCol('teal', '#16a397');
defCol('cream', '#fff1c9'); defCol('navy', '#24306b');
defCol('glass', '#d4f1ff', 0.30); defCol('smoke', '#353a48', 0.58);
defCol('tred', '#ff3b2b', 0.85); defCol('tyel', '#fff07a', 0.9); defCol('tblue', '#7fd8ff', 0.6);
defCol('cryst', '#7ff0ff', 0.72); defCol('crystp', '#d98cff', 0.72); defCol('gold', '#e8b730');
// red parts the builder put at the back of a car: an ordinary red brick that glows when braking
defCol('bred', '#da2a1d');
// colours of the train wagon car: coral wall, plum steps, cyan LED headlights
defCol('coral', '#f2705a'); defCol('plum', '#6e3ca8'); defCol('tcy', '#aeeeff', 0.9);

class Vox {
  static rec3d = false;
  constructor(x0, x1, y0, y1, ztop) {
    this.x0 = x0; this.y0 = y0;
    this.nx = Math.ceil((x1 - x0) / VX); this.ny = Math.ceil((y1 - y0) / VX); this.nz = Math.ceil(ztop / VZ);
    this.v = new Uint8Array(this.nx * this.ny * this.nz);
    this.studList = [];
    // 3D build: remember which primitive set each voxel (bricks become separate pieces with seams),
    // and keep studs and wheels as real geometry instead of voxels
    if (Vox.rec3d) { this.rec3d = true; this.own = new Uint16Array(this.v.length); this.callId = 0; this.wheels = []; this.studs3d = []; }
  }
  inb(i, j, k) { return i >= 0 && j >= 0 && k >= 0 && i < this.nx && j < this.ny && k < this.nz; }
  get(i, j, k) { return this.inb(i, j, k) ? this.v[(k * this.ny + j) * this.nx + i] : 0; }
  put(i, j, k, c, onlyEmpty) {
    if (!this.inb(i, j, k)) return;
    const n = (k * this.ny + j) * this.nx + i;
    if (onlyEmpty && this.v[n]) return;
    this.v[n] = c;
    if (this.own) this.own[n] = this.callId;
  }
  cx(i) { return this.x0 + (i + 0.5) * VX; }
  cy(j) { return this.y0 + (j + 0.5) * VX; }
  cz(k) { return (k + 0.5) * VZ; }
  // fn(x,y,z in mm) -> palette index or 0, evaluated at voxel centres inside the box
  fill(xa, ya, za, xb, yb, zb, fn, onlyEmpty) {
    if (this.own) this.callId++;
    const i0 = Math.ceil((Math.min(xa, xb) - this.x0) / VX - 0.5), i1 = Math.ceil((Math.max(xa, xb) - this.x0) / VX - 0.5) - 1;
    const j0 = Math.ceil((Math.min(ya, yb) - this.y0) / VX - 0.5), j1 = Math.ceil((Math.max(ya, yb) - this.y0) / VX - 0.5) - 1;
    const k0 = Math.ceil(Math.min(za, zb) / VZ - 0.5), k1 = Math.ceil(Math.max(za, zb) / VZ - 0.5) - 1;
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = typeof fn === 'number' ? fn : fn(this.cx(i), this.cy(j), this.cz(k));
      if (c) this.put(i, j, k, c, onlyEmpty);
    }
  }
  box(xa, ya, za, xb, yb, zb, c, onlyEmpty) { this.fill(xa, ya, za, xb, yb, zb, c, onlyEmpty); }
  // brick in stud units (x,y) and plate units (z); studs added at the end where still exposed
  brick(sx, sy, pz, lx, ly, hp, c, studs = true) {
    this.box(sx * S, sy * S, pz * P, (sx + lx) * S, (sy + ly) * S, (pz + hp) * P, c);
    if (studs) this.studList.push([sx, sy, lx, ly, (pz + hp) * P, c]);
  }
  plate(sx, sy, pz, lx, ly, c, studs = true) { this.brick(sx, sy, pz, lx, ly, 1, c, studs); }
  cylZ(cx, cy, za, zb, r, c, onlyEmpty) {
    // 3D build: solid round parts become smooth cylinders
    if (this.rec3d && typeof c === 'number') { this.cyls3d = this.cyls3d || []; this.cyls3d.push({ cx, cy, za, zb, r, c }); return; }
    this.fill(cx - r, cy - r, za, cx + r, cy + r, zb, typeof c === 'function' ? c : (x, y) => ((x - cx) ** 2 + (y - cy) ** 2 <= r * r ? c : 0), onlyEmpty);
  }
  finishStuds() {
    if (this.rec3d) {
      for (const [sx, sy, lx, ly, z, c] of this.studList) {
        for (let a = 0; a < lx; a++) for (let b = 0; b < ly; b++) {
          const cx = (sx + a + 0.5) * S, cy = (sy + b + 0.5) * S;
          const i = Math.round((cx - 1 - this.x0) / VX - 0.5), j = Math.round((cy - 1 - this.y0) / VX - 0.5), k = Math.round(z / VZ);
          if (this.get(i, j, k - 1) !== c || this.get(i, j, k)) continue;
          this.studs3d.push([cx, cy, z, c]);
        }
      }
      this.studList.length = 0;
      return;
    }
    for (const [sx, sy, lx, ly, z, c] of this.studList) {
      for (let a = 0; a < lx; a++) for (let b = 0; b < ly; b++) {
        const cx = (sx + a + 0.5) * S, cy = (sy + b + 0.5) * S;
        const i = Math.round((cx - 1 - this.x0) / VX - 0.5), j = Math.round((cy - 1 - this.y0) / VX - 0.5), k = Math.round(z / VZ) - 1;
        if (this.get(i, j, k) !== c) continue;
        this.box(cx - 2, cy - 2, z, cx + 2, cy + 2, z + VZ, c, true);
      }
    }
    this.studList.length = 0;
  }
}

// ---------- reusable parts ----------
// wheel: axis along y between ya..yb, outer face on side `out` (+1 => yb side)
function wheel(m, cx, cz, ya, yb, r, out, style) {
  if (m.rec3d) { m.wheels.push({ cx, cz, ya, yb, r, out, style }); return; }
  const spokes = style === 'sport' || style === 'gun' ? 10 : 6;
  m.fill(cx - r, ya, cz - r, cx + r, yb, cz + r, (x, y, z) => {
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    if (d > r) return 0;
    const depth = out > 0 ? yb - y : y - ya;
    if (d > r * 0.68) return C.black;
    if (depth < 2.2) {
      if (style === 'gun') {
        if (d > r * 0.6) return C.dgray;
        if (d < r * 0.16) return C.mgray;
        const a = (Math.atan2(dz, dx) + TAU) % (TAU / spokes);
        return a < 0.3 ? C.mgray : C.black;
      }
      if (style === 'sport') {
        if (d > r * 0.58) return C.silver;
        if (d < r * 0.16) return C.dgray;
        const a = (Math.atan2(dz, dx) + TAU) % (TAU / spokes);
        return a < 0.34 ? C.dgray : C.black;
      }
      if (d > r * 0.5) return C.dgray;
      if (d < r * 0.22) return C.lgray;
      const a = (Math.atan2(dz, dx) + TAU) % (TAU / spokes);
      return a < 0.5 ? C.lgray : C.mgray;
    }
    return C.dgray;
  });
}

// minifigure facing +x. (x,y) = hip centre, z = feet (standing) or seat (sitting)
function minifig(m, x, y, z, o) {
  const legs = o.legs || C.blue, hips = o.hips || legs, torso = o.torso || C.red, arms = o.arms || torso, sk = C.skin;
  let tz;
  if (o.sit) {
    m.box(x - 4, y - 7.8, z, x + 4, y + 7.8, z + 3.2, hips);
    m.box(x, y - 7.8, z, x + 14, y - 0.5, z + 6.4, legs); m.box(x, y + 0.5, z, x + 14, y + 7.8, z + 6.4, legs);
    tz = z + 3.2;
  } else {
    m.box(x - 4, y - 7.8, z, x + 4, y - 0.5, z + 11.2, legs); m.box(x - 4, y + 0.5, z, x + 4, y + 7.8, z + 11.2, legs);
    m.box(x - 4, y - 7.8, z, x + 6, y - 0.5, z + 3.2, legs); m.box(x - 4, y + 0.5, z, x + 6, y + 7.8, z + 3.2, legs);
    m.box(x - 4, y - 7.8, z + 11.2, x + 4, y + 7.8, z + 14.4, hips);
    tz = z + 14.4;
  }
  m.box(x - 3.6, y - 7.8, tz, x + 3.6, y + 7.8, tz + 6.4, torso);
  m.box(x - 3.6, y - 6.4, tz + 6.4, x + 3.6, y + 6.4, tz + 12.8, torso);
  if (o.torsoMark) m.box(x + 2.4, y - 3, tz + 3.2, x + 4, y + 3, tz + 9.6, o.torsoMark);
  for (const s of [-1, 1]) {
    const y0 = s < 0 ? y - 10 : y + 7.8, y1 = s < 0 ? y - 7.8 : y + 10;
    if (o.reach) {
      m.box(x - 2, y0, tz + 6.4, x + 2, y1, tz + 11.2, arms);
      m.box(x - 2, y0, tz + 4.8, x + 10, y1, tz + 8, arms);
      m.box(x + 10, y0, tz + 4.8, x + 13, y1, tz + 8, sk);
    } else {
      m.box(x - 2, y0, tz + 2, x + 2, y1, tz + 11.2, arms);
      m.box(x - 1, y0, tz - 1.6, x + 2, y1, tz + 2, sk);
    }
  }
  const hz = tz + 12.8;
  m.box(x - 2, y - 2, hz, x + 2, y + 2, hz + 1.6, sk);
  m.cylZ(x, y, hz + 1.6, hz + 11.2, 5.2, sk);
  m.cylZ(x, y, hz + 11.2, hz + 12.8, 2.6, sk);
  // face: eyes + smile on the +x side
  m.box(x + 3, y - 3.2, hz + 6.4, x + 6, y - 1.2, hz + 8, C.black);
  m.box(x + 3, y + 1.2, hz + 6.4, x + 6, y + 3.2, hz + 8, C.black);
  m.box(x + 3, y - 2.2, hz + 3.2, x + 6, y + 2.2, hz + 4.8, C.black);
  if (o.helmet) {
    const hc = o.helmet;
    m.cylZ(x, y, hz + 3.2, hz + 13.6, 6.4, (xx, yy, zz) => {
      const d = Math.hypot(xx - x, yy - y);
      if (d > 6.4) return 0;
      if (xx - x > 1.5 && zz < hz + 9.6) return 0;
      return hc;
    });
    m.box(x + 3.5, y - 5, hz + 8, x + 6.6, y + 5, hz + 9.6, o.visor || C.black);
  } else if (o.hair) {
    m.cylZ(x, y, hz + 8.6, hz + 12.8, 5.8, o.hair);
    m.fill(x - 6, y - 6, hz + 2, x, y + 6, hz + 9, (xx, yy) => (Math.hypot(xx - x, yy - y) <= 5.8 ? o.hair : 0));
  }
}


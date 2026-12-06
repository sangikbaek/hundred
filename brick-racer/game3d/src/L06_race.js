// ============================================================
//  cars: arcade physics with drift charge, boosts, jumps, coins
// ============================================================
const LAPS = 2;   // the tracks are about twice as long as they used to be
const DIFFS = [
  { name: '쉬움', skill: [0.84, 0.89], rival: 0.9, slot: 2 },
  { name: '보통', skill: [0.91, 0.955], rival: 0.97, slot: 3 },
  { name: '어려움', skill: [0.97, 1.0], rival: 1.02, slot: 5 }
];
const DRIFT_LV = [0.6, 1.35, 2.2];
const BOOST_T = [0, 0.6, 1.0, 1.45];

class Car {
  constructor(def, isPlayer) {
    this.def = def; this.player = isPlayer;
    this.ctrl = { steer: 0, throttle: 0, brake: false, drift: false, driftHit: false, nitroHit: false };
    this.skillBase = 1; this.skill = 1; this.name = def.name;
    this.vprof = null;
  }
  place(s, lat) {
    const p = Track.at(s);
    this.x = p.x - Math.sin(p.a) * lat; this.y = p.y + Math.cos(p.a) * lat; this.h = p.a;
    this.z = 0; this.vx = 0; this.vy = 0; this.vz = 0;
    this.driftOn = false; this.driftDir = 0; this.driftCharge = 0; this.driftLv = 0; this.driftT = 0; this.driftArm = false;
    this.boostT = 0; this.boostLv = 0; this.trickT = 0; this.trick = false; this.spinT = 0; this.spinDir = 1;
    this.hopZ = 0; this.hopV = 0; this.invT = 0; this.coins = 0; this.hitCool = 0; this.slip = 0;
    this.lap = 0; this.cp = 0; this.finished = false; this.finishT = 0; this.lapStart = 0; this.lapTimes = []; this.place_ = 0;
    const pr = Track.project(this.x, this.y, Track.nearestIndex(this.x, this.y));
    this.si = pr.i; this.s = pr.s; this.lat = pr.lat; this.D = this.s - Track.L;
    this.lastS = this.s;
    this.wrongT = 0; this.stuckT = 0; this.revT = 0; this.laneOff = 0; this.laneT = 0; this.offT = 0;
    this.skidPrev = null; this.smokeT = 0; this.gear = 1; this.surf = SURF.ROAD; this.onRamp = false;
    this.rumble = 0; this.launchState = 0; this.burnT = 0; this.airT = 0; this.vis = 1; this.respawnT = 0;
    this.aiDriftT = 0; this.coinFx = 0;
    this.nitro = 0; this.nitroT = 0; this.nitroBig = false; this._landed = 0; this.aiNitroT = 0;
  }
  get speed() { return Math.hypot(this.vx, this.vy); }
  get fwdSpeed() { return this.vx * Math.cos(this.h) + this.vy * Math.sin(this.h); }
  circles() {
    const c = Math.cos(this.h), s = Math.sin(this.h), o = this.def.coff;
    return [[this.x + c * o, this.y + s * o], [this.x - c * o, this.y - s * o]];
  }

  update(dt, race) {
    const d = this.def, inp = this.ctrl;
    if (this.invT > 0) this.invT -= dt;
    if (this.hitCool > 0) this.hitCool -= dt;
    if (this.respawnT > 0) { this.respawnT -= dt; this.z = Math.max(0, this.respawnT * 90); if (this.respawnT <= 0) { this.z = 0; Fx.ring(this.x, this.y, '#ffffff'); } return; }
    // on the ramp the car rides the slope (z > 0) but still counts as on the ground
    const grounded = this.vz <= 0 && (this.z <= 0 || this.onRamp);
    const fx = Math.cos(this.h), fy = Math.sin(this.h);
    let vf = this.vx * fx + this.vy * fy, vr = -this.vx * fy + this.vy * fx;
    const surf = Track.surfAt(this.x, this.y);
    this.surf = surf;
    let topMul = 1, drag = 0, gripMul = 1;
    if (surf === SURF.GRASS) { topMul = 0.5; drag = 0.9; gripMul = 0.85; }
    else if (surf === SURF.SAND) { topMul = 0.36; drag = 2.2; gripMul = 0.75; }
    else if (surf === SURF.CURB || surf === SURF.CURBW) topMul = 0.98;
    const coinMul = 1 + 0.011 * this.coins;
    let top = d.maxV * this.skill * coinMul * topMul;
    if (this.boostT > 0) { top = Math.max(top, d.maxV * this.skill * coinMul * (1.3 + 0.04 * this.boostLv)); this.boostT -= dt; }
    if (this.nitroT > 0) { top = Math.max(top, d.maxV * this.skill * coinMul * (this.nitroBig ? 1.46 : 1.34)); this.nitroT -= dt; if (this.nitroT <= 0) { this.nitroT = 0; this.nitroBig = false; } }
    const boosting = this.boostT > 0 || this.nitroT > 0;
    const canDrive = race.go && !this.finishedLock;
    let alignK = 0;
    if (grounded) {
      this.airT = 0;
      if (this.spinT > 0) {
        this.spinT -= dt;
        vf -= vf * 2.5 * dt;
        this.h += this.spinDir * 11 * dt * Math.min(1, this.spinT * 2 + 0.2);
      } else if (!canDrive) {
        vf -= sgn(vf) * Math.min(Math.abs(vf), 200 * dt);
      } else {
        if (inp.brake) {
          if (vf > 6) vf -= 360 * dt; else vf = Math.max(vf - 160 * dt, -80);
        } else if (inp.throttle > 0) {
          if (vf < top) vf += d.acc * inp.throttle * (1 - 0.5 * Math.max(0, vf) / top) * dt * (vf < 0 ? 2.2 : 1);
        } else vf -= sgn(vf) * Math.min(Math.abs(vf), 70 * dt);
        if (vf > top) vf -= (vf - top) * Math.min(1, (boosting ? 1.2 : 1.8) * dt);
        if (boosting && vf < top) vf = Math.min(top, vf + (this.nitroT > 0 ? (this.nitroBig ? 430 : 340) : 300) * dt);
        // nitro gauge: drifting, flying and simply going flat out all fill it
        if (this.nitroT <= 0 && vf > d.maxV * 0.8 && surf !== SURF.GRASS && surf !== SURF.SAND) this.addNitro(dt * 0.014);
        vf -= vf * drag * 0.35 * dt;
        // drift start / end
        const sp = Math.abs(vf);
        if (inp.drift && !this.driftOn && this.driftArm && Math.abs(inp.steer) > 0.25 && vf > 85 && surf !== SURF.SAND) {
          this.driftOn = true; this.driftDir = sgn(inp.steer); this.driftCharge = 0; this.driftLv = 0; this.driftT = 0; this.driftArm = false;
          this.hopV = 60; Fx.onDriftStart(this);
        }
        if (inp.driftHit) this.driftArm = true;
        if (!inp.drift) this.driftArm = true;
        if (this.driftOn && (!inp.drift || vf < 55)) this.endDrift(true);
        let turn;
        if (this.driftOn) {
          // drift = a controllable carve (0.3x..1.3x the normal lock) + a visual slide angle
          const into = inp.steer * this.driftDir;
          turn = this.driftDir * d.turn * (0.8 + 0.5 * into) * clamp(sp / 90, 0.5, 1.0);
          if (vf > top * 0.97) vf -= (vf - top * 0.97) * dt;
          this.driftT += dt;
          this.driftCharge += dt * (0.75 + 0.55 * Math.max(0, into)) * d.drift * (surf === SURF.GRASS ? 0.5 : 1);
          const lv = this.driftCharge >= DRIFT_LV[2] ? 3 : this.driftCharge >= DRIFT_LV[1] ? 2 : this.driftCharge >= DRIFT_LV[0] ? 1 : 0;
          if (lv > this.driftLv) { this.driftLv = lv; Fx.onDriftLevel(this, lv); }
          if (this.nitroT <= 0) this.addNitro(dt * (0.075 + 0.03 * this.driftLv));
        } else {
          // less steering lock at speed so a tap doesn't throw the car off the road
          const auth = clamp(sp / 50, 0, 1) * (1 - (this.player ? 0.32 : 0.2) * clamp((sp - 120) / 120, 0, 1));
          turn = inp.steer * d.turn * auth * (vf < -2 ? -1 : 1);
        }
        this.h += turn * dt;
      }
      const grip = d.grip * gripMul * (this.spinT > 0 ? 0.25 : this.driftOn ? 0.75 : 1);
      alignK = 1 - Math.exp(-grip * dt);
    } else {
      // airborne
      this.airT += dt;
      if (this.nitroT <= 0 && this.z > 6) this.addNitro(dt * 0.1);
      vf -= vf * 0.05 * dt;
      if (inp.driftHit && !this.trick && this.z > 2 && canDrive) { this.trick = true; this.trickT = 0.42; Fx.onTrick(this); }
    }
    if (this.trickT > 0) this.trickT -= dt;
    if (inp.nitroHit && canDrive && this.respawnT <= 0) this.useNitro();
    const slipT = this.driftOn ? this.driftDir * 0.45 : 0;
    this.slip += (slipT - this.slip) * Math.min(1, dt * (this.driftOn ? 10 : 8));
    this.vx = fx * vf - fy * vr; this.vy = fy * vf + fx * vr;
    if (alignK > 0) {
      // velocity swings toward the heading without bleeding speed (arcade grip), plus light tyre scrub
      const V = Math.hypot(this.vx, this.vy);
      if (V > 0.5) {
        const va = Math.atan2(this.vy, this.vx);
        const sl = angDiff(va, vf >= 0 ? this.h : this.h + Math.PI);
        const na = va + sl * alignK, V2 = V * (1 - Math.min(0.5, Math.abs(sl) * 0.6 * dt));
        this.vx = Math.cos(na) * V2; this.vy = Math.sin(na) * V2;
      }
    }
    this.x += this.vx * dt; this.y += this.vy * dt;
    // hop (cosmetic)
    if (this.hopV !== 0 || this.hopZ > 0) { this.hopZ += this.hopV * dt; this.hopV -= 600 * dt; if (this.hopZ <= 0) { this.hopZ = 0; this.hopV = 0; } }
    // track progress
    const pr = Track.project(this.x, this.y, this.si);
    this.si = pr.i; this.lat = pr.lat;
    const prevS = this.s; this.s = pr.s;
    // jump ramp
    const R = World.ramp;
    const onRampNow = grounded && Math.abs(pr.lat) < RH && pr.s >= R.s0 && pr.s <= R.s1 && this.respawnT <= 0;
    if (onRampNow) { this.z = R.h * (pr.s - R.s0) / (R.s1 - R.s0); this.onRamp = true; }
    else if (this.onRamp) {
      this.onRamp = false;
      if (pr.s > R.s1 && pr.s < R.s1 + 40 && vf > 30) { this.vz = 70 + vf * 0.62; this.z = R.h; this.trick = false; Fx.onLaunch(this); }
      else this.z = 0;
    }
    if (!grounded || this.vz > 0) {
      this.vz -= TrackDef.grav * dt; this.z += this.vz * dt;
      if (this.z <= 0) { this.z = 0; const imp = -this.vz; this.vz = 0; this.land(imp); }
    }
    // lap logic
    let ds = this.s - prevS;
    if (ds < -Track.L / 2) {
      // crossed the line forward
      if (this.lap === 0 || this.cp === 7) { this.lap++; this.cp = 0; race.onLap(this); }
      else ds += Track.L;
    } else if (ds > Track.L / 2) { this.lap--; this.cp = 7; }
    const f = this.s / Track.L;
    if (f > 0.2 && f < 0.4) this.cp |= 1; else if (f > 0.45 && f < 0.65) this.cp |= 2; else if (f > 0.7 && f < 0.92) this.cp |= 4;
    this.D = (this.lap - 1) * Track.L + this.s;
    // wrong-way / off-track timers
    const ta = Track.pts[this.si].a;
    const along = this.vx * Math.cos(ta) + this.vy * Math.sin(ta);
    if (race.go && along < -25 && !this.finished) this.wrongT += dt; else this.wrongT = Math.max(0, this.wrongT - dt * 2);
    if (pr.d > RH + 10) this.offT += dt; else this.offT = 0;
    // boost pads
    if (grounded) for (const p of World.pads) {
      let dsp = pr.s - p.s; if (dsp > Track.L / 2) dsp -= Track.L; else if (dsp < -Track.L / 2) dsp += Track.L;
      if (Math.abs(dsp) < 13 && Math.abs(pr.lat) < 17 && (this.boostT < 0.75 || this.boostLv < 1)) this.boost(0.9, 2, 'pad');
    }
    // coins
    if (this.z < 20 && !this.finished) for (const c of World.coins) {
      if (!c.on) continue;
      if ((c.x - this.x) ** 2 + (c.y - this.y) ** 2 < 15 * 15) { c.on = false; c.t = 9; this.coins = Math.min(10, this.coins + 1); this.addNitro(0.04); Fx.onCoin(this, c); }
    }
  }
  endDrift(award) {
    if (!this.driftOn) return;
    this.driftOn = false;
    const lv = this.driftLv;
    if (award && lv > 0) { this.boost(BOOST_T[lv], lv, 'drift'); this.addNitro(0.035 * lv); }
    this.driftCharge = 0; this.driftLv = 0;
  }
  boost(t, lv, why) {
    const was = this.boostT > 0;
    this.boostT = Math.max(this.boostT, t); this.boostLv = Math.max(lv, was ? this.boostLv : 0);
    const fx = Math.cos(this.h), fy = Math.sin(this.h);
    this.vx += fx * 34; this.vy += fy * 34;
    Fx.onBoost(this, lv, why);
  }
  addNitro(v) { if (this.nitroT <= 0) this.nitro = Math.min(1, this.nitro + v); }
  // tap: a third of the gauge = nitro; a full gauge = one long super nitro
  useNitro() {
    const full = this.nitro >= 0.995;
    if (full) { this.nitro = 0; this.nitroT = 3.1; this.nitroBig = true; }
    else if (this.nitro >= 1 / 3 - 1e-4) { this.nitro = Math.max(0, this.nitro - 1 / 3); this.nitroT += 1.6; }
    else { Fx.onNitroEmpty(this); return false; }
    const fx = Math.cos(this.h), fy = Math.sin(this.h), kick = full ? 70 : 42;
    this.vx += fx * kick; this.vy += fy * kick;
    Fx.onNitro(this, full);
    return true;
  }
  land(imp) {
    this._landed = imp;
    this.trickT = Math.min(this.trickT, 0);
    if (Track.surfAt(this.x, this.y) === SURF.WATER) { Fx.onSplash(this); this.respawn(); return; }
    Fx.onLand(this, imp);
    if (this.trick) { this.trick = false; this.boost(0.85, 2, 'trick'); this.addNitro(0.16); }
  }
  respawn() {
    const p = Track.at(this.s - 30);
    this.x = p.x; this.y = p.y; this.h = p.a; this.vx = this.vy = 0; this.vz = 0; this.z = 40;
    this.respawnT = 0.45; this.invT = 1.6; this.driftOn = false; this.boostT = 0; this.spinT = 0; this.slip = 0; this.nitroT = 0; this.nitroBig = false;
    this.coins = Math.max(0, this.coins - 2);
    this.si = Track.nearestIndex(p.x, p.y);
  }
  hitWall(impact, px, py) {
    if (this.driftOn && impact > 50) this.endDrift(false);
    if (impact > 145 && this.hitCool <= 0) {
      this.hitCool = 0.6;
      const lost = Math.min(this.coins, impact > 210 ? 2 : 1);
      this.coins -= lost;
      Fx.onCoinLoss(this, lost);
    }
    Fx.onHit(this, impact, px, py);
  }
}

// walls via the distance field; cars vs cars as pairs of circles
function collideWalls(car) {
  if (car.z > 7 || car.respawnT > 0) return;
  const r = car.def.rad;
  for (const [cx, cy] of car.circles()) {
    const d = Track.distAt(cx, cy);
    if (d >= r) continue;
    const e = 2;
    const gx = Track.distAt(cx + e, cy) - Track.distAt(cx - e, cy), gy = Track.distAt(cx, cy + e) - Track.distAt(cx, cy - e);
    const gl = Math.hypot(gx, gy);
    if (gl < 1e-4) continue;
    const nx = gx / gl, ny = gy / gl, pen = r - d;
    car.x += nx * pen; car.y += ny * pen;
    const vn = car.vx * nx + car.vy * ny;
    if (vn < 0) {
      car.vx -= 1.35 * vn * nx; car.vy -= 1.35 * vn * ny;
      const tx = -ny, ty = nx, vt = car.vx * tx + car.vy * ty;
      car.vx -= vt * tx * 0.1; car.vy -= vt * ty * 0.1;
      const impact = -vn;
      if (impact > 30) {
        const va = Math.atan2(car.vy, car.vx);
        car.h += angDiff(car.h, va) * 0.12 * clamp(impact / 150, 0, 1);
        car.hitWall(impact, cx - nx * d, cy - ny * d);
      }
    }
  }
}
function collideCars(cars) {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j];
    if (a.invT > 0 || b.invT > 0 || a.respawnT > 0 || b.respawnT > 0) continue;
    if (Math.abs(a.z - b.z) > 9) continue;
    if (Math.abs(a.x - b.x) > 60 || Math.abs(a.y - b.y) > 60) continue;
    const ca = a.circles(), cb = b.circles();
    for (const p of ca) for (const q of cb) {
      const dx = q[0] - p[0], dy = q[1] - p[1], dd = Math.hypot(dx, dy), rr = a.def.rad + b.def.rad - 2;
      if (dd >= rr || dd < 1e-4) continue;
      const nx = dx / dd, ny = dy / dd, pen = rr - dd;
      const ma = a.def.mass, mb = b.def.mass, tot = ma + mb;
      a.x -= nx * pen * (mb / tot); a.y -= ny * pen * (mb / tot);
      b.x += nx * pen * (ma / tot); b.y += ny * pen * (ma / tot);
      const vrel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (vrel < 0) {
        const J = -(1 + 0.45) * vrel / (1 / ma + 1 / mb);
        a.vx -= (J / ma) * nx; a.vy -= (J / ma) * ny;
        b.vx += (J / mb) * nx; b.vy += (J / mb) * ny;
        // a little yaw from off-centre hits
        const tq = (dx * Math.sin(a.h) - dy * Math.cos(a.h)) * 0.0009 * -vrel;
        a.h += tq / ma; b.h -= tq / mb;
        if (-vrel > 35) Fx.onBump(a, b, -vrel, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      }
    }
  }
}

// ============================================================
//  AI driver
// ============================================================
function aiDrive(car, race, dt) {
  const inp = car.ctrl, N = Track.N, RL = Track.rl;
  const v = car.speed;
  inp.driftHit = false; inp.nitroHit = false;
  if (!race.go) { inp.throttle = race.countdown < 0.35 && Math.random() < car.skillBase * 0.02 ? 1 : 0; inp.steer = 0; return; }
  // lane wander + overtaking
  car.laneT -= dt;
  if (car.laneT <= 0) { car.laneOff = (Math.random() * 2 - 1) * 9; car.laneT = 1.5 + Math.random() * 3; }
  const fx = Math.cos(car.h), fy = Math.sin(car.h);
  let avoid = 0;
  for (const o of race.cars) {
    if (o === car) continue;
    const dx = o.x - car.x, dy = o.y - car.y;
    const along = dx * fx + dy * fy, lat = -dx * fy + dy * fx;
    if (along > 0 && along < 60 && Math.abs(lat) < 24) avoid += (lat >= 0 ? -1 : 1) * (1 - along / 60) * 20;
  }
  const look = 24 + v * 0.3;
  const ti = (car.si + Math.round(look / Track.ds)) % N;
  const tp = RL[ti], P = Track.pts[ti];
  const off = clamp(car.laneOff + avoid, -RH + 12 - tp.off, RH - 12 - tp.off);
  const tx = tp.x - Math.sin(P.a) * off, ty = tp.y + Math.cos(P.a) * off;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const err = angDiff(car.h, want);
  inp.steer = clamp(err * 3.0, -1, 1);
  const vi = (car.si + Math.round(14 / Track.ds)) % N;
  const vt = car.vprof[vi] * (car.skill / car.skillBase);
  inp.throttle = v < vt + 4 ? 1 : 0;
  inp.brake = v > vt + 22 && !car.driftOn;
  // drift through the tight stuff
  const kAhead = RL[(car.si + Math.round(30 / Track.ds)) % N].ka;
  if (!car.driftOn && car.aiDriftT <= 0 && kAhead > 1 / 115 && v > 105 && Math.random() < car.skillBase * 0.05) {
    inp.drift = true; inp.driftHit = true;
    car.aiDriftT = 0.7 + Math.random() * 1.0;
  }
  if (car.aiDriftT > 0) {
    car.aiDriftT -= dt;
    if (car.aiDriftT <= 0 || kAhead < 1 / 200) { inp.drift = false; car.aiDriftT = -0.6; }
  } else { inp.drift = false; car.aiDriftT = Math.min(0, car.aiDriftT + dt); }
  // nitro on the straights
  car.aiNitroT -= dt;
  if (car.nitro >= 1 / 3 && car.nitroT <= 0 && car.z <= 0 && v > 110 && car.aiNitroT <= 0) {
    let kmax = 0;
    for (let k = 20; k <= 170; k += 30) kmax = Math.max(kmax, RL[(car.si + Math.round(k / Track.ds)) % N].ka);
    if (kmax < 1 / 240 && Math.random() < 0.6 * car.skillBase) inp.nitroHit = true;
    car.aiNitroT = 0.5 + Math.random() * 1.2;
  }
  // stuck: back out
  if (car.revT > 0) { car.revT -= dt; inp.throttle = 0; inp.brake = true; inp.steer = -inp.steer; return; }
  if (v < 14 && race.go && !car.finished) car.stuckT += dt; else car.stuckT = Math.max(0, car.stuckT - dt);
  if (car.stuckT > 1.2) { car.revT = 0.8; car.stuckT = 0; car.stuckCount = (car.stuckCount || 0) + 1; if (car.stuckCount > 2) { car.respawn(); car.stuckCount = 0; } }
  if (car.offT > 4 || car.wrongT > 2.5) { car.respawn(); car.offT = 0; car.wrongT = 0; }
}

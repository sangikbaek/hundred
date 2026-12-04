// ============================================================
//  cameras: chase cam (speed FOV, drift swing, shake), the
//  start-line crane sweep, finish orbit, TV-style title shots,
//  and the garage turntable for choosing a car
// ============================================================
const Cam = {
  cam: null, focus: { x: 0, y: 0 }, yaw: 0, fov: 60, roll: 0, boostS: 0, zS: 0, pathW: 0,
  pos: new THREE.Vector3(), look: new THREE.Vector3(),
  shot: null, shotT: 0, shotN: 0,
  init() { this.cam = GFX.cam; },
  ground(x, y) {
    if (!World3.ready) return 0;
    return Math.max(0, World3.heightAt(x, y, TrackDef.theme === 'space'));
  },
  // ---------- racing ----------
  snap(car) { this.yaw = car.h; this.zS = car.z; this.boostS = 0; this.roll = 0; this.pathW = 0; this.chase(car, 1 / 60, true); },
  chase(car, dt, snap) {
    const sp = car.speed, top = car.def.maxV;
    // follow where the car is going: while drifting this shows its flank
    let want = sp > 30 ? Math.atan2(car.vy, car.vx) : car.h;
    if (car.fwdSpeed < -10) want = car.h;
    if (car.respawnT > 0) want = car.h;
    const k = snap ? 1 : 1 - Math.exp(-dt * (car.z > 2 ? 2.2 : 4.6));
    this.yaw += angDiff(this.yaw, want) * k;
    const sf = clamp(sp / top, 0, 1.5);
    const boost = car.nitroT > 0 ? (car.nitroBig ? 1 : 0.75) : car.boostT > 0 ? 0.45 : 0;
    this.boostS += (boost - this.boostS) * (snap ? 1 : Math.min(1, dt * 3));
    this.zS += (car.z - this.zS) * (snap ? 1 : Math.min(1, dt * 5));
    // tall cars (the vans) get a higher, slightly longer camera so the road ahead stays in view over the roof
    const tall = clamp(((car.view && car.view.top) || 14) - 14, 0, 16);
    const dist = 54 + sf * 6 + this.boostS * 5 + tall * 0.5, ht = 23 + sf * 2 - this.boostS * 2 + tall;
    this.cd = dist; this.ch = ht;
    const cx = Math.cos(this.yaw), cy = Math.sin(this.yaw);
    let px = car.x - cx * dist, py = car.y - cy * dist;
    // in corners, slide the camera along the road behind the car so it never cuts through the scenery on the inside
    const onRoad = car.respawnT <= 0 && car.fwdSpeed > 20 && Math.abs(angDiff(car.h, Track.pts[car.si].a)) < 1.1 && Math.abs(car.lat) < RH + 30;
    this.pathW += ((onRoad ? 0.6 : 0) - this.pathW) * (snap ? 1 : Math.min(1, dt * 2.5));
    if (this.pathW > 0.01) {
      const ps = Track.at(car.s - dist * 0.97), lat = clamp(car.lat, -RH, RH) * 0.8;
      px = lerp(px, ps.x - Math.sin(ps.a) * lat, this.pathW); py = lerp(py, ps.y + Math.cos(ps.a) * lat, this.pathW);
    }
    const pz = Math.max(ht + this.zS * 0.7, this.ground(px, py) + 6);
    this.pos.set(px, pz, py);
    this.look.set(car.x + cx * 44, 9 + tall * 0.3 + this.zS * 0.9, car.y + cy * 44);
    const fovT = 58 + sf * 9 + this.boostS * 9 + Fx.kick * 6;
    this.fov += (fovT - this.fov) * (snap ? 1 : Math.min(1, dt * 4));
    const rollT = (car.driftOn ? car.driftDir * 0.04 : 0) + car.ctrl.steer * 0.012 * sf;
    this.roll += (rollT - this.roll) * (snap ? 1 : Math.min(1, dt * 4));
    this.focus = car;
  },
  // crane sweep from high in front of the grid down behind the player's car
  intro(car, k) {
    const e = easeInOut(clamp(k, 0, 1));
    this.chase(car, 1 / 60, true);
    const a = car.h + lerp(1.25, Math.PI, e), d = lerp(118, this.cd, e), h = lerp(78, this.ch, e);
    const px = car.x + Math.cos(a) * d, py = car.y + Math.sin(a) * d;
    const lk = new THREE.Vector3(car.x, 6, car.y).lerp(this.look, e);
    this.pos.set(px, Math.max(h, this.ground(px, py) + 6), py);
    this.look.copy(lk);
    this.fov = lerp(46, 58, e); this.roll = 0;
    this.focus = car;
  },
  // slow orbit around the winner
  finish(car, t, dt) {
    const a = car.h + Math.PI - 0.6 - t * 0.35, d = 62, h = 15;
    const px = car.x + Math.cos(a) * d, py = car.y + Math.sin(a) * d;
    const tp = new THREE.Vector3(px, Math.max(h, this.ground(px, py) + 6), py);
    const k = Math.min(1, dt * 2.5);
    this.pos.lerp(tp, k);
    this.look.lerp(new THREE.Vector3(car.x, 7 + car.z * 0.8, car.y), Math.min(1, dt * 6));
    this.fov += (52 - this.fov) * k; this.roll *= 1 - k;
    this.focus = car;
  },
  // ---------- title: TV director ----------
  pickSubject(cars) {
    const stars = cars.filter(c => c.def.mine);
    if (stars.length && Math.random() < 0.6) return pick(stars);
    const lead = cars.slice().sort((a, b) => b.D - a.D);
    return Math.random() < 0.5 ? lead[0] : pick(cars);
  },
  title(cars, dt) {
    this.shotT += dt;
    if (!this.shot || this.shotT > this.shot.dur || !cars.includes(this.shot.car)) this.newShot(cars);
    const S = this.shot, car = S.car, t = this.shotT;
    const cx = Math.cos(car.h), cy = Math.sin(car.h);
    this.yaw += angDiff(this.yaw, car.h) * Math.min(1, dt * 3);
    const yx = Math.cos(this.yaw), yy = Math.sin(this.yaw);
    let px, py, pz, lx, ly, lz, fov;
    if (S.kind === 'side') {
      px = car.x + yx * (10 - t * 4) - yy * S.side * 62; py = car.y + yy * (10 - t * 4) + yx * S.side * 62; pz = 13;
      lx = car.x + yx * 6; ly = car.y + yy * 6; lz = 7; fov = 44;
    } else if (S.kind === 'front') {
      const d = 70 + t * 5;
      px = car.x + yx * d - yy * S.side * 12; py = car.y + yy * d + yx * S.side * 12; pz = 12;
      lx = car.x; ly = car.y; lz = 7; fov = 44;
    } else if (S.kind === 'heli') {
      const a = this.yaw + Math.PI + S.side * (0.7 + t * 0.06);
      px = car.x + Math.cos(a) * 150; py = car.y + Math.sin(a) * 150; pz = 110;
      lx = car.x + cx * 30; ly = car.y + cy * 30; lz = 0; fov = 50;
    } else if (S.kind === 'low') {
      px = car.x - yx * 4 - yy * S.side * 26; py = car.y - yy * 4 + yx * S.side * 26; pz = 3.6;
      lx = car.x + yx * 70; ly = car.y + yy * 70; lz = 9; fov = 64;
    } else {
      // trackside: a fixed camera that pans and zooms as the car passes
      px = S.px; py = S.py; pz = S.pz;
      lx = car.x; ly = car.y; lz = 6;
      const d = Math.hypot(car.x - px, car.y - py);
      fov = clamp(d * 0.16, 14, 58);
      if (t > 1.5 && d > 320) S.dur = Math.min(S.dur, t + 0.3);
    }
    pz = Math.max(pz, this.ground(px, py) + 3);
    this.pos.set(px, pz, py); this.look.set(lx, lz, ly); this.fov = fov; this.roll = 0;
    this.focus = car;
  },
  newShot(cars) {
    const kinds = ['side', 'front', 'heli', 'trackside', 'low'];
    let kind = kinds[this.shotN++ % kinds.length];
    const car = this.pickSubject(cars);
    // close shots only when nobody is right next to the subject
    const crowded = cars.some(o => o !== car && Math.hypot(o.x - car.x, o.y - car.y) < 70);
    if (crowded && (kind === 'low' || kind === 'side' || kind === 'front')) kind = Math.random() < 0.5 ? 'heli' : 'trackside';
    const S = { kind, car, dur: 4.2 + Math.random() * 1.6, side: Math.random() < 0.5 ? -1 : 1 };
    if (kind === 'trackside') {
      const p = Track.at(car.s + 210 + car.speed * 0.8), lat = S.side * (RH + 34);
      S.px = p.x - Math.sin(p.a) * lat; S.py = p.y + Math.cos(p.a) * lat; S.pz = 12; S.dur = 6;
    }
    this.yaw = car.h;
    this.shot = S; this.shotT = 0;
    if (typeof Hud !== 'undefined') Hud.cut();
  },
  // ---------- push to the three.js camera ----------
  apply(cam = this.cam) {
    cam.position.copy(this.pos);
    const s = Fx.shake * 0.22;
    if (s > 0.01) { cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; cam.position.z += (Math.random() - 0.5) * s; }
    cam.lookAt(this.look);
    if (this.roll) cam.rotateZ(this.roll);
    // on a phone held upright, open the vertical angle so the car doesn't fill the narrow screen
    const asp = cam.aspect, fov = asp < 1 ? 2 * Math.atan(Math.tan(this.fov * Math.PI / 360) / Math.pow(asp, 0.6)) * 180 / Math.PI : this.fov;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
};

// ============================================================
//  garage: a dark studio with a turntable for the car select
// ============================================================
const Garage = {
  scene: null, cam: null, views: [], idx: -1, yaw: -0.7, vyaw: 0, pop: 1, built: false,
  build() {
    if (this.built) return;
    const sc = this.scene = new THREE.Scene();
    sc.background = new THREE.Color(0x060914);
    sc.fog = new THREE.Fog(0x060914, 260, 620);
    const env = GFX.pmrem.fromScene(new RoomEnvironment(), 0.04);
    sc.environment = env.texture; sc.environmentIntensity = 0.32;
    this.cam = new THREE.PerspectiveCamera(36, GFX.w / GFX.h, 1, 2000);
    // glossy floor + turntable with a glowing rim
    const floor = new THREE.Mesh(new THREE.CircleGeometry(700, 72).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0b0f1d, roughness: 0.35, metalness: 0.4 }));
    floor.receiveShadow = true; sc.add(floor);
    const tt = new THREE.Mesh(new THREE.CylinderGeometry(56, 58, 3.2, 72), new THREE.MeshStandardMaterial({ color: 0x1a2034, roughness: 0.45, metalness: 0.5 }));
    tt.position.y = 1.6; tt.receiveShadow = true; sc.add(tt);
    this.table = tt;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(57, 0.6, 8, 120).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.95, 0.1) }));
    rim.position.y = 3.25; sc.add(rim);
    // yellow studs around the turntable edge (so it reads as a brick plate)
    const sg = new THREE.CylinderGeometry(2.2, 2.2, 1.6, 16);
    const sm = new THREE.InstancedMesh(sg, new THREE.MeshPhysicalMaterial({ color: 0xffc21a, roughness: 0.3, clearcoat: 0.6 }), 36);
    const mt = new THREE.Matrix4();
    for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU; mt.makeTranslation(Math.cos(a) * 50, 4, Math.sin(a) * 50); sm.setMatrixAt(i, mt); }
    sm.castShadow = true; tt.add(sm); sm.position.y = -1.6;
    this.studRing = sm;
    // a curved wall of giant bricks behind
    const bricks = [], cols = [0x1d63d6, 0xda2a1d, 0xffcb22, 0x2e8f3e, 0x1b2448, 0x232d58];
    const bg = new THREE.BoxGeometry(46, 22, 26);
    const bm = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.05 });
    const rows = 7, perRow = 26;
    const wall = new THREE.InstancedMesh(bg, bm, rows * perRow);
    let n = 0;
    const rng = makeRng(77);
    for (let r = 0; r < rows; r++) for (let i = 0; i < perRow; i++) {
      const a = Math.PI * 0.12 + ((i + (r % 2) * 0.5) / perRow) * Math.PI * 1.25 + Math.PI * 0.05;
      const R = 300;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2);
      mt.compose(new THREE.Vector3(Math.cos(a) * R, 11 + r * 22.6, -Math.sin(a) * R), q, new THREE.Vector3(1, 1, 1));
      wall.setMatrixAt(n, mt);
      const pickC = rng() < 0.16 ? cols[(rng() * 4) | 0] : cols[4 + ((rng() * 2) | 0)];
      wall.setColorAt(n, new THREE.Color(pickC).multiplyScalar(pickC === 0x1b2448 || pickC === 0x232d58 ? 1 : 0.55));
      n++;
    }
    sc.add(wall);
    // lights: warm key, cool rim, soft fill
    const key = new THREE.SpotLight(0xfff1dc, 4.2, 0, 0.42, 0.55, 0);
    key.position.set(-150, 230, 160); key.target.position.set(0, 6, 0);
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005; key.shadow.camera.near = 50; key.shadow.camera.far = 700;
    sc.add(key, key.target);
    const rimL = new THREE.SpotLight(0x5fb6ff, 3.5, 0, 0.5, 0.7, 0);
    rimL.position.set(170, 120, -210); rimL.target.position.set(0, 8, 0);
    sc.add(rimL, rimL.target);
    sc.add(new THREE.HemisphereLight(0x8fa8ff, 0x10121c, 0.35));
    this.built = true;
  },
  fake(def) {
    return { def, x: 0, y: 0, z: 3.2, h: 0, slip: 0, invT: 0, respawnT: 0, fwdSpeed: 0, speed: 0, vz: 0, hopZ: 0, ctrl: { steer: 0, brake: false, throttle: 1 }, driftOn: false, driftDir: 0, trickT: 0, boostT: 0, nitroT: 0, boostLv: 0, player: false };
  },
  show(idx) {
    this.build();
    if (!this.views[idx]) { const v = new CarView(CAR_DEFS[idx]); this.views[idx] = { v, car: this.fake(CAR_DEFS[idx]) }; this.scene.add(v.root); }
    this.views.forEach((o, i) => { if (o) o.v.root.visible = i === idx; });
    if (this.idx !== idx) { this.pop = 0; this.idx = idx; }
  },
  update(dt, t, drag) {
    const o = this.views[this.idx];
    if (!o) return;
    if (drag !== null && drag !== undefined) { this.yaw += drag; this.vyaw = drag / Math.max(dt, 1e-3) * 0.35; }
    else { this.vyaw *= Math.exp(-3 * dt); this.yaw += (0.42 + this.vyaw) * dt; }
    this.pop = Math.min(1, this.pop + dt * 2.4);
    const car = o.car;
    car.h = this.yaw;
    car.ctrl.steer = Math.sin(t * 0.9) * 0.6;
    o.v.update(car, dt, t);
    o.v.shadow.position.y = 0.3;
    const s = 0.55 + 0.45 * easeOutBack(this.pop);
    o.v.root.scale.setScalar(s);
    o.v.root.position.y = 3.2 + (1 - this.pop) * 30;
    this.table.rotation.y = -this.yaw;
    // frame: the car sits left of the info panel (landscape) or above it (portrait)
    const c = this.cam, w = GFX.w, h = GFX.h, portrait = h > w;
    c.aspect = w / h;
    const d = portrait ? 200 : 128;
    c.position.set(Math.cos(0.55) * d, portrait ? 58 : 40, Math.sin(0.55) * d);
    c.lookAt(0, portrait ? 8 : 11, 0);
    if (portrait) c.setViewOffset(w, h, 0, h * 0.17, w, h); else c.setViewOffset(w, h, w * 0.2, 0, w, h);
    c.updateProjectionMatrix();
  }
};

// ============================================================
//  effects: GPU point particles (glowing + smoky), skid marks,
//  shock rings, DOM popups, shake / flash / hit-stop / FOV kick
//  map (x, y) + height z  ->  three (x, z, y)
// ============================================================
const DRIFT_COLS = [null, ['#7fe0ff', '#2f8dff', '#ffffff'], ['#ffd23a', '#ff7a1a', '#fff6c0'], ['#ff7ae6', '#a54bff', '#ffffff']];
const _lin = new Map();
function lin(hex) { let c = _lin.get(hex); if (!c) { c = new THREE.Color(hex); _lin.set(hex, c); } return c; }

// shape: 0 soft puff, 1 glow, 2 square chip
const PTYPES = {
  spark: { add: 1, shape: 1, s0: 2.2, s1: 0.8, hdr: 3.2 },
  flame: { add: 1, shape: 1, s0: 6, s1: 2, hdr: 2.4 },
  star: { add: 1, shape: 1, s0: 5, s1: 2.5, hdr: 3.0 },
  coin: { add: 1, shape: 1, s0: 4, s1: 4, hdr: 2.2 },
  fire: { add: 1, shape: 1, s0: 3.2, s1: 1.2, hdr: 4.0 },
  smoke: { add: 0, shape: 0, s0: 9, s1: 34, a: 0.32 },
  dust: { add: 0, shape: 0, s0: 7, s1: 26, a: 0.5 },
  splash: { add: 0, shape: 0, s0: 4, s1: 9, a: 0.85 },
  debris: { add: 0, shape: 2, s0: 3.2, s1: 3.2, a: 1 },
  confetti: { add: 0, shape: 2, s0: 3.4, s1: 3.4, a: 1 },
  leaf: { add: 0, shape: 2, s0: 2.4, s1: 2.4, a: 1 }
};

class PointPool {
  constructor(max, additive) {
    this.max = max; this.list = [];
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.sz = new Float32Array(max * 2);
    const g = this.geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.aSz = new THREE.BufferAttribute(this.sz, 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos); g.setAttribute('aCol', this.aCol); g.setAttribute('aSz', this.aSz);
    g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 500 } },
      vertexShader: `attribute vec4 aCol; attribute vec2 aSz; uniform float uScale; varying vec4 vCol; varying float vShape;
        void main() {
          vCol = aCol; vShape = aSz.y;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSz.x * uScale / max(1.0, -mv.z), 1.0, 220.0);
        }`,
      fragmentShader: `varying vec4 vCol; varying float vShape;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0; float d = length(p); float a;
          if (vShape > 1.5) a = 1.0 - step(0.72, max(abs(p.x), abs(p.y * 1.6)));
          else if (vShape > 0.5) a = pow(max(0.0, 1.0 - d), 1.7);
          else a = smoothstep(1.0, 0.2, d);
          if (a * vCol.a < 0.004) discard;
          gl_FragColor = vec4(vCol.rgb, vCol.a * a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    this.pts = new THREE.Points(g, this.mat);
    this.pts.frustumCulled = false; this.pts.renderOrder = additive ? 7 : 6;
  }
  add(o) { if (this.list.length < this.max) this.list.push(o); else this.list[(Math.random() * this.max) | 0] = o; return o; }
  update(dt) {
    const L = this.list;
    let n = 0;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      p.life -= dt;
      if (p.life <= 0) { L[i] = L[L.length - 1]; L.pop(); continue; }
      const drag = p.drag;
      p.vx -= p.vx * drag * dt; p.vy -= p.vy * drag * dt; p.vz -= p.vz * (p.zdrag || 0) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.grav) {
        p.vz -= p.grav * dt; p.z += p.vz * dt;
        if (p.z < p.floor) { p.z = p.floor; if (p.bounce) { p.vz = -p.vz * p.bounce; p.vx *= 0.6; p.vy *= 0.6; } else { p.vz = 0; p.vx *= 0.8; p.vy *= 0.8; } }
      } else p.z += p.vz * dt;
      if (p.flutter) { p.vx += Math.sin(p.life * 9 + p.ph) * 40 * dt; p.vy += Math.cos(p.life * 7 + p.ph) * 40 * dt; }
    }
  }
  write() {
    const L = this.list, P = this.pos, C = this.col, S = this.sz;
    const n = Math.min(L.length, this.max);
    for (let i = 0; i < n; i++) {
      const p = L[i], k = 1 - p.life / p.max;
      P[i * 3] = p.x; P[i * 3 + 1] = p.z; P[i * 3 + 2] = p.y;
      let a = p.a0;
      if (p.fade === 1) a *= 1 - k;                                // linear
      else if (p.fade === 2) a *= Math.min(1, k * 6) * (1 - k);    // puff in/out
      else if (p.fade === 3) a *= k < 0.8 ? 1 : (1 - k) * 5;       // solid then gone
      if (p.tw) a *= 0.55 + 0.45 * Math.sin(p.life * 40 + p.ph);
      let r = p.r, g = p.g, b = p.b;
      if (p.r2 !== undefined) { r = lerp(r, p.r2, k); g = lerp(g, p.g2, k); b = lerp(b, p.b2, k); }
      C[i * 4] = r; C[i * 4 + 1] = g; C[i * 4 + 2] = b; C[i * 4 + 3] = a;
      S[i * 2] = lerp(p.s0, p.s1, k); S[i * 2 + 1] = p.shape;
    }
    this.geo.setDrawRange(0, n);
    if (n) { this.aPos.needsUpdate = true; this.aCol.needsUpdate = true; this.aSz.needsUpdate = true; }
  }
  clear() { this.list.length = 0; this.geo.setDrawRange(0, 0); }
}

// skid marks: a ring buffer of flat quads just above the asphalt
const Skids = {
  N: 2600, i: 0, mesh: null, dirty0: -1, dirty1: -1,
  init(scene) {
    const N = this.N;
    this.pos = new Float32Array(N * 12); this.col = new Float32Array(N * 16);
    const idx = new Uint16Array(N * 6);
    for (let k = 0; k < N; k++) { const v = k * 4; idx.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], k * 6); }
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos); g.setAttribute('color', this.aCol); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
    scene.add(this.mesh);
  },
  add(x0, y0, x1, y1, w, c, a) {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
    if (L < 0.5 || L > 30) return;
    const nx = -dy / L * w * 0.5, ny = dx / L * w * 0.5, k = this.i, P = this.pos, C = this.col, h = 0.14;
    const pts = [x0 + nx, y0 + ny, x0 - nx, y0 - ny, x1 + nx, y1 + ny, x1 - nx, y1 - ny];
    for (let v = 0; v < 4; v++) {
      P[k * 12 + v * 3] = pts[v * 2]; P[k * 12 + v * 3 + 1] = h; P[k * 12 + v * 3 + 2] = pts[v * 2 + 1];
      C[k * 16 + v * 4] = c.r; C[k * 16 + v * 4 + 1] = c.g; C[k * 16 + v * 4 + 2] = c.b; C[k * 16 + v * 4 + 3] = a;
    }
    if (this.dirty0 < 0) { this.dirty0 = k; this.dirty1 = k; } else this.dirty1 = k;
    this.i = (k + 1) % this.N;
  },
  flush() {
    if (this.dirty0 < 0) return;
    const a = this.dirty0, b = this.dirty1;
    this.aPos.clearUpdateRanges(); this.aCol.clearUpdateRanges();
    if (b >= a) { this.aPos.addUpdateRange(a * 12, (b - a + 1) * 12); this.aCol.addUpdateRange(a * 16, (b - a + 1) * 16); }
    else {
      this.aPos.addUpdateRange(a * 12, (this.N - a) * 12); this.aCol.addUpdateRange(a * 16, (this.N - a) * 16);
      this.aPos.addUpdateRange(0, (b + 1) * 12); this.aCol.addUpdateRange(0, (b + 1) * 16);
    }
    this.aPos.needsUpdate = true; this.aCol.needsUpdate = true;
    this.dirty0 = this.dirty1 = -1;
  },
  clear() {
    this.col.fill(0); this.pos.fill(0); this.i = 0;
    this.aPos.clearUpdateRanges(); this.aCol.clearUpdateRanges();
    this.aPos.needsUpdate = true; this.aCol.needsUpdate = true;
    this.dirty0 = this.dirty1 = -1;
  }
};
const SKID_ROAD = new THREE.Color(0.012, 0.012, 0.016), SKID_GRASS = new THREE.Color(0.08, 0.06, 0.03), SKID_SAND = new THREE.Color(0.35, 0.25, 0.12);

const Fx = {
  shake: 0, flash: 0, flashCol: new THREE.Color(1, 1, 1), hitstop: 0, kick: 0, ca: 0, lines: 0, coinCombo: 0, coinComboT: 0,
  glow: null, puff: null, rings: [], pops: [],
  init(scene) {
    this.glow = new PointPool(GFX.lite ? 520 : GFX.mobile ? 1100 : 1800, true);
    this.puff = new PointPool(GFX.lite ? 300 : GFX.mobile ? 600 : 1000, false);
    scene.add(this.glow.pts, this.puff.pts);
    Skids.init(scene);
    const rg = new THREE.RingGeometry(0.78, 1, 56); rg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      m.visible = false; m.renderOrder = 8; m.frustumCulled = false;
      scene.add(m);
      this.rings.push({ m, t: 0, dur: 0.5, s0: 1, s1: 10 });
    }
    this.popBox = document.getElementById('pops');
  },
  isP(car) { return !!car && car.player && typeof Game !== 'undefined' && Game.mode === 'race'; },
  near(car) { const f = Cam.focus; return !!car && !!f && Math.abs(car.x - f.x) < 300 && Math.abs(car.y - f.y) < 300; },
  // ---------- particles ----------
  emit(type, x, y, z, vx, vy, vz, life, col, size = 1, extra) {
    const T = PTYPES[type], pool = T.add ? this.glow : this.puff;
    const c = lin(col || '#ffffff'), m = T.hdr || 1;
    const p = { x, y, z, vx, vy, vz, life, max: life, r: c.r * m, g: c.g * m, b: c.b * m, a0: T.a || 1, s0: T.s0 * size, s1: T.s1 * size, shape: T.shape, drag: 2, grav: 0, floor: 0, fade: T.add ? 1 : 2, ph: Math.random() * 9 };
    if (extra) Object.assign(p, extra);
    if (p.col2) { const c2 = lin(p.col2); p.r2 = c2.r * m; p.g2 = c2.g * m; p.b2 = c2.b * m; }
    return pool.add(p);
  },
  burst(x, y, z, n, cols, spd, type = 'spark', life = 0.4, up = 0.6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = spd * (0.4 + Math.random() * 0.8);
      this.emit(type, x, y, z, Math.cos(a) * v, Math.sin(a) * v, (Math.random() * 0.8 + 0.2) * spd * up, life * (0.6 + Math.random() * 0.8), Array.isArray(cols) ? pick(cols) : cols, 1, { grav: 300, drag: 2.4 });
    }
  },
  ring(x, y, col, size = 18, z = 0.6, dur = 0.5) {
    let r = this.rings.find(o => !o.m.visible) || this.rings.reduce((a, b) => (a.t > b.t ? a : b));
    r.m.visible = true; r.t = 0; r.dur = dur; r.s0 = size * 0.25; r.s1 = size * 1.6;
    r.m.material.color.copy(lin(col)).multiplyScalar(2.2);
    r.m.position.set(x, z, y);
  },
  // ---------- per-car geometry helpers ----------
  pose(car) { const a = car.h + car.slip; return [Math.cos(a), Math.sin(a)]; },
  rearWheels(car) {
    const [c, s] = this.pose(car), v = car.view;
    const rx = v ? v.rearX : -(car.def.coff + car.def.rad * 0.55), sd = v ? v.sideZ : car.def.rad * 0.75;
    return [[car.x + rx * c - sd * s, car.y + rx * s + sd * c], [car.x + rx * c + sd * s, car.y + rx * s - sd * c]];
  },
  exhaust(car) {
    const [c, s] = this.pose(car), v = car.view, back = v ? v.tailX : -(car.def.coff + car.def.rad + 1);
    return [car.x + back * c, car.y + back * s];
  },
  popup(text, col, big) {
    if (!this.popBox) return;
    const el = document.createElement('div');
    el.className = 'p' + (big ? ' big' : '');
    el.textContent = text; el.style.color = col || '#ffffff';
    const live = this.pops.filter(p => p.t < 0.5).length;
    el.style.top = (-live * (big ? 52 : 40)) + 'px';
    this.popBox.appendChild(el);
    this.pops.push({ el, t: 0 });
  },
  // ---------- hooks called by the race code ----------
  onDriftStart(car) {
    if (this.isP(car)) Sfx.hop();
    if (this.near(car)) for (const [x, y] of this.rearWheels(car)) this.emit('smoke', x, y, 1, rand(-15, 15), rand(-15, 15), rand(6, 14), 0.5, '#f2f2f2', 0.8);
  },
  onShift(car) {
    const [x, y] = this.exhaust(car);
    for (let i = 0; i < 6; i++) this.emit('flame', x, y, 4 + car.z, rand(-20, 20) - Math.cos(car.h) * 30, rand(-20, 20) - Math.sin(car.h) * 30, rand(-5, 10), 0.16, '#ffd23a', 1, { col2: '#ff3a10', drag: 5 });
  },
  onDriftLevel(car, lv) {
    if (!this.near(car)) return;
    for (const [x, y] of this.rearWheels(car)) this.burst(x, y, 2, 6 + lv * 4, DRIFT_COLS[lv], 80 + lv * 25, 'spark', 0.35);
    if (this.isP(car)) { Sfx.driftLevel(lv); this.kick = Math.max(this.kick, 0.15 * lv); }
  },
  onBoost(car, lv, why) {
    if (this.near(car)) {
      const [x, y] = this.exhaust(car);
      const cols = lv >= 3 ? ['#ffffff', '#ff9af0', '#b86bff'] : lv === 2 ? ['#fff6c0', '#ffd23a', '#ff7a1a'] : ['#ffffff', '#9fe6ff', '#2f8dff'];
      for (let i = 0; i < 12 + lv * 5; i++) {
        const a = car.h + Math.PI + (Math.random() - 0.5) * 0.9, v = 50 + Math.random() * 80;
        this.emit('flame', x, y, 4 + car.z + Math.random() * 3, Math.cos(a) * v + car.vx * 0.3, Math.sin(a) * v + car.vy * 0.3, rand(-5, 15), 0.22 + Math.random() * 0.2, pick(cols), 1 + Math.random(), { drag: 4 });
      }
    }
    if (this.isP(car)) {
      Sfx.boost(lv);
      this.shake = Math.max(this.shake, 1.2 + lv * 0.6);
      this.kick = Math.max(this.kick, 0.35 + 0.15 * lv);
      this.lines = Math.max(this.lines, BOOST_T[Math.max(1, lv)] + 0.25);
      if (lv >= 3) { this.flash = 0.3; this.flashCol.setRGB(1, 0.85, 1); }
      const label = why === 'trick' ? '트릭 부스트!' : why === 'pad' ? null : why === 'rocket' ? null : ['', '부스트!', '슈퍼 부스트!', '울트라 부스트!'][lv];
      if (label) this.popup(label, lv >= 3 ? '#ff9af0' : lv === 2 ? '#ffd23a' : '#9fe6ff', lv >= 2);
    } else if (this.near(car) && why !== 'pad') Sfx.boostFar();
  },
  onNitro(car, big) {
    if (this.near(car)) {
      const [x, y] = this.exhaust(car);
      const cols = big ? ['#ffffff', '#ff9af0', '#b86bff', '#7a5bff'] : ['#ffffff', '#9fe6ff', '#38e1ff', '#2f8dff'];
      for (let i = 0; i < (big ? 46 : 26); i++) {
        const a = car.h + Math.PI + (Math.random() - 0.5) * 1.4, v = 60 + Math.random() * 120;
        this.emit('flame', x, y, 4 + car.z + Math.random() * 4, Math.cos(a) * v + car.vx * 0.2, Math.sin(a) * v + car.vy * 0.2, rand(-10, 30), 0.3 + Math.random() * 0.25, pick(cols), 1.2 + Math.random() * 1.2, { drag: 3 });
      }
      this.ring(car.x, car.y, big ? '#d58cff' : '#38e1ff', big ? 46 : 30, 1.2 + car.z, 0.55);
      if (big) this.ring(car.x, car.y, '#ffffff', 70, 8 + car.z, 0.7);
    }
    if (this.isP(car)) {
      Sfx.nitro(big);
      this.shake = Math.max(this.shake, big ? 4.5 : 2.6);
      this.kick = Math.max(this.kick, big ? 1.25 : 0.85);
      this.ca = Math.max(this.ca, big ? 1.4 : 0.8);
      this.lines = Math.max(this.lines, big ? 3.2 : 1.8);
      this.flash = big ? 0.42 : 0.16; this.flashCol.setRGB(big ? 0.85 : 0.6, big ? 0.6 : 0.95, 1);
      this.popup(big ? '슈퍼 니트로!!' : '니트로!', big ? '#ff9af0' : '#38e1ff', true);
      if (typeof Hud !== 'undefined') Hud.nitroFired(big);
    } else if (this.near(car)) Sfx.boostFar();
  },
  onNitroEmpty(car) {
    if (this.isP(car)) { Sfx.nitroEmpty(); if (typeof Hud !== 'undefined') Hud.nitroDenied(); }
  },
  onTrick(car) {
    this.burst(car.x, car.y, car.z + 8, 14, ['#ffffff', '#ffd23a', '#9fe6ff'], 90, 'star', 0.55);
    if (this.isP(car)) { Sfx.trick(); this.popup('트릭!', '#ffffff', true); }
  },
  onLaunch(car) {
    if (this.near(car)) for (let i = 0; i < 10; i++) this.emit('dust', car.x + rand(-10, 10), car.y + rand(-8, 8), 2, rand(-30, 30), rand(-30, 30), rand(4, 16), 0.6, TrackDef.theme === 'space' ? '#b9bcc8' : '#d9d2c2', 1);
    if (this.isP(car)) { Sfx.launch(); this.kick = Math.max(this.kick, 0.5); }
  },
  onLand(car, imp) {
    if (imp < 40) return;
    if (this.near(car)) {
      const n = Math.min(18, 5 + imp / 18), col = TrackDef.theme === 'space' ? '#c3c6d2' : '#e0d8c8';
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU;
        this.emit('dust', car.x + Math.cos(a) * 12, car.y + Math.sin(a) * 10, 2, Math.cos(a) * 70, Math.sin(a) * 70, rand(5, 20), 0.6, col, 1.1);
      }
      this.ring(car.x, car.y, '#ffffff', 26, 0.8);
    }
    if (this.isP(car)) { Sfx.land(imp); this.shake = Math.max(this.shake, Math.min(6, imp / 40)); }
  },
  onSplash(car) {
    if (TrackDef.theme === 'space') {
      this.burst(car.x, car.y, 6, 30, ['#ffffff', '#7ff0ff', '#d98cff', '#ffe07a'], 130, 'star', 0.8);
      this.ring(car.x, car.y, '#7ff0ff', 34, 1);
      if (this.isP(car) || this.near(car)) Sfx.trick();
      if (this.isP(car)) this.popup('우주로 슝~', '#9fe6ff', true);
      return;
    }
    for (let i = 0; i < 36; i++) {
      const a = Math.random() * TAU, v = rand(20, 100);
      this.emit('splash', car.x, car.y, 2, Math.cos(a) * v, Math.sin(a) * v, rand(90, 220), 0.9, pick(['#ffffff', '#cfefff', '#9fd8ff']), 1.2, { grav: 420, drag: 1, floor: -3, fade: 3 });
    }
    this.ring(car.x, car.y, '#cfefff', 30, -1.5);
    if (this.isP(car) || this.near(car)) Sfx.splash();
    if (this.isP(car)) this.popup('풍덩!', '#9fe6ff', true);
  },
  onCoin(car, c) {
    if (this.near(car)) this.burst(c.x, c.y, 8, 10, ['#ffd23a', '#ffffff', '#fff6a8'], 70, 'star', 0.45);
    if (this.isP(car)) {
      this.coinCombo = this.coinComboT > 0 ? this.coinCombo + 1 : 0; this.coinComboT = 0.8;
      Sfx.coin(this.coinCombo);
      if (typeof Hud !== 'undefined') Hud.coinPulse();
    }
  },
  onCoinLoss(car, n) {
    if (!this.near(car)) return;
    for (let i = 0; i < n * 3; i++) {
      const a = Math.random() * TAU;
      this.emit('coin', car.x, car.y, 10, Math.cos(a) * 80, Math.sin(a) * 80, 150, 1.0, '#ffc62a', 1, { grav: 420, bounce: 0.5, drag: 1, fade: 3 });
    }
  },
  onHit(car, imp, px, py) {
    if (this.near(car)) {
      const n = Math.min(22, 4 + imp / 10);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, v = rand(50, 160);
        this.emit('spark', px, py, 5, Math.cos(a) * v, Math.sin(a) * v, rand(20, 100), rand(0.15, 0.4), pick(['#fff3b0', '#ffd23a', '#ffffff', '#ff9a3a']), 1, { grav: 320, drag: 2.5 });
      }
      if (imp > 110) for (let i = 0; i < 6; i++) {
        const a = Math.random() * TAU;
        this.emit('debris', px, py, 6, Math.cos(a) * 90, Math.sin(a) * 70, 130, 1.0, pick([car.def.color, '#f4f4ef', '#2b2c33', '#da2a1d']), 1, { grav: 480, bounce: 0.45, drag: 1, fade: 3 });
      }
    }
    if (this.isP(car)) {
      Sfx.hit(imp);
      this.shake = Math.max(this.shake, Math.min(7, imp / 28));
      if (imp > 170) this.hitstop = 0.05;
    } else if (this.near(car) && imp > 80) Sfx.hit(imp * 0.5);
  },
  onBump(a, b, imp, x, y) {
    if (this.near(a)) for (let i = 0; i < Math.min(14, imp / 9); i++) {
      const an = Math.random() * TAU, v = rand(40, 130);
      this.emit('spark', x, y, 7, Math.cos(an) * v, Math.sin(an) * v, rand(20, 90), rand(0.12, 0.3), pick(['#ffffff', '#ffd23a']), 1, { grav: 300, drag: 3 });
    }
    if (this.isP(a) || this.isP(b)) { Sfx.bump(imp); this.shake = Math.max(this.shake, Math.min(4, imp / 40)); }
  },
  confetti(car) {
    for (let i = 0; i < 160; i++) {
      const a = Math.random() * TAU, v = rand(40, 170);
      this.emit('confetti', car.x + rand(-20, 20), car.y + rand(-20, 20), 20 + rand(0, 30), Math.cos(a) * v, Math.sin(a) * v, rand(90, 230), rand(2.2, 3.4), pick(['#da2a1d', '#ffcb22', '#1d63d6', '#2e8f3e', '#ff7a1a', '#ffffff', '#ff70b0']), 1, { grav: 140, drag: 1.4, zdrag: 1.2, flutter: 1, floor: 0.4, fade: 3 });
    }
  },
  firework(x, y, z) {
    const cols = pick([['#ffd23a', '#fff6c0'], ['#ff70b0', '#ffffff'], ['#9fe6ff', '#38e1ff'], ['#7dff6a', '#ffffff'], ['#d58cff', '#ffffff']]);
    for (let i = 0; i < 46; i++) {
      const u = Math.random() * 2 - 1, th = Math.random() * TAU, r = Math.sqrt(1 - u * u), v = rand(70, 110);
      this.emit('fire', x, y, z, Math.cos(th) * r * v, Math.sin(th) * r * v, u * v, rand(0.8, 1.3), pick(cols), 1.6, { drag: 1.6, grav: 40, tw: 1 });
    }
    if (this.near({ x, y })) Sfx.firework();
  },
  // ---------- continuous per-car effects ----------
  carTick(car, dt) {
    if (!this.near(car) || car.respawnT > 0) { car.skidPrev = null; return; }
    const sp = car.speed;
    const grounded = car.z <= 0.5;
    const space = TrackDef.theme === 'space';
    const k = Math.min(1, dt * 60);
    if (car.driftOn && grounded) {
      const wh = this.rearWheels(car), lv = car.driftLv;
      for (const [x, y] of wh) {
        if (lv > 0 && Math.random() < 0.9 * k) {
          const a = car.h + Math.PI + (Math.random() - 0.5) * 1.4, v = rand(40, 120);
          this.emit('spark', x, y, 1.2, Math.cos(a) * v, Math.sin(a) * v, rand(30, 100), rand(0.12, 0.3), pick(DRIFT_COLS[lv]), 1, { grav: 380, drag: 2 });
        }
        if (Math.random() < 0.4 * k) this.emit('smoke', x, y, 1.5, rand(-10, 10) + car.vx * 0.1, rand(-10, 10) + car.vy * 0.1, rand(6, 16), rand(0.6, 0.9), space ? '#c8ccd8' : '#eeeeee', 1);
      }
      this.skid(car, wh, SKID_ROAD, 0.55);
    } else if (grounded && car.ctrl.brake && sp > 120 && car.fwdSpeed > 0) {
      this.skid(car, this.rearWheels(car), SKID_ROAD, 0.4);
    } else if (grounded && (car.surf === SURF.GRASS || car.surf === SURF.SAND) && sp > 40) {
      const wh = this.rearWheels(car), sand = car.surf === SURF.SAND;
      if (Math.random() < 0.55 * k) {
        const [x, y] = pick(wh);
        this.emit('dust', x, y, 1.5, rand(-20, 20) - car.vx * 0.15, rand(-20, 20) - car.vy * 0.15, rand(4, 14), 0.6, space ? '#9fa3b2' : sand ? '#e8d2a0' : '#9ccf6a', sand ? 1.2 : 0.8);
        if (!sand && !space && Math.random() < 0.5) this.emit('leaf', x, y, 2, rand(-40, 40), rand(-40, 40), rand(30, 70), 0.6, pick(['#3e8a37', '#5db650', '#2b6b28']), 1, { grav: 260 });
      }
      this.skid(car, wh, sand ? SKID_SAND : SKID_GRASS, 0.35);
    } else car.skidPrev = null;
    // exhaust fire while boosting (the flame mesh does the rest)
    if (car.boostT > 0 || car.nitroT > 0) {
      const [x, y] = this.exhaust(car);
      const cols = car.nitroT > 0 ? (car.nitroBig ? ['#ffffff', '#ffb0f4', '#c86bff'] : ['#ffffff', '#9fe6ff', '#38e1ff']) : car.boostLv >= 3 ? ['#ffffff', '#ffb0f4', '#c86bff'] : car.boostLv === 2 ? ['#fff7b0', '#ffd23a', '#ff7a1a'] : ['#ffffff', '#9fe6ff', '#2f8dff'];
      const n = car.nitroT > 0 ? 3 : 2;
      for (let i = 0; i < n; i++) if (Math.random() < k) {
        const a = car.h + Math.PI + (Math.random() - 0.5) * 0.5, v = rand(40, 100);
        this.emit('flame', x + rand(-1.5, 1.5), y + rand(-1.5, 1.5), car.z + 4 + rand(0, 2), Math.cos(a) * v + car.vx * 0.6, Math.sin(a) * v + car.vy * 0.6, rand(-4, 8), rand(0.1, 0.2), pick(cols), rand(0.8, 1.4), { drag: 5 });
      }
    }
    // burnout smoke on the grid
    if (car.burnT > 0) for (const [x, y] of this.rearWheels(car)) if (Math.random() < 0.6 * k) this.emit('smoke', x, y, 1.5, rand(-20, 20), rand(-20, 20), rand(10, 30), 0.9, '#f2f2f2', 1.2);
  },
  skid(car, wh, col, a) {
    const p = car.skidPrev;
    if (p && Math.abs(p[0][0] - wh[0][0]) < 14 && Math.abs(p[0][1] - wh[0][1]) < 14) {
      for (let k = 0; k < 2; k++) Skids.add(p[k][0], p[k][1], wh[k][0], wh[k][1], car.def.rad * 0.42, col, a);
    }
    car.skidPrev = wh;
  },
  // ---------- frame ----------
  update(dt) {
    this.shake = Math.max(0, this.shake - dt * 16);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.kick = Math.max(0, this.kick - dt * 1.2);
    this.ca = Math.max(0, this.ca - dt * 1.5);
    this.lines = Math.max(0, this.lines - dt);
    this.coinComboT -= dt;
    this.glow.update(dt); this.puff.update(dt);
    for (const r of this.rings) {
      if (!r.m.visible) continue;
      r.t += dt;
      const k = r.t / r.dur;
      if (k >= 1) { r.m.visible = false; continue; }
      const s = lerp(r.s0, r.s1, easeOutCubic(k));
      r.m.scale.set(s, s, s);
      r.m.material.opacity = (1 - k) * 0.9;
    }
    for (let i = this.pops.length - 1; i >= 0; i--) { const p = this.pops[i]; p.t += dt; if (p.t > 1.15) { p.el.remove(); this.pops.splice(i, 1); } }
  },
  // before every render: upload buffers, match point size to the camera
  prepare(cam) {
    const s = (GFX.h * GFX.pr) / (2 * Math.tan((cam.fov * Math.PI) / 360));
    this.glow.mat.uniforms.uScale.value = s; this.puff.mat.uniforms.uScale.value = s;
    this.glow.write(); this.puff.write();
    Skids.flush();
  },
  clear() {
    if (!this.glow) return;
    this.glow.clear(); this.puff.clear(); Skids.clear();
    for (const r of this.rings) r.m.visible = false;
    for (const p of this.pops) p.el.remove();
    this.pops.length = 0;
    this.shake = 0; this.flash = 0; this.kick = 0; this.ca = 0; this.lines = 0; this.hitstop = 0;
  }
};

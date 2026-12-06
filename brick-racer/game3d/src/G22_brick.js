// ============================================================
//  bricks: the voxel models become real plastic pieces.
//  Faces are merged per brick; every quad knows which of its
//  edges is a seam to the next brick, an outer bevel or an inner
//  corner, and the shader draws crisp seams / bevel glints / AO.
// ============================================================
const MM = SPX;   // world units (= old pixels) per mm
const PAL3 = PAL.map(p => (p ? new THREE.Color().setRGB(p.r / 255, p.g / 255, p.b / 255, THREE.SRGBColorSpace) : null));

const EDGE_GLSL = `
varying vec4 vQuad; varying vec4 vEdge;
float lineAA(float d, float w, float px) {
  float a = 1.0 - smoothstep(max(w - px, 0.0), w + px, d);
  return a * clamp(w / px, 0.0, 1.0);
}
void edgeOne(float f, float d, float px, inout float seam, inout float bev, inout float ao) {
  if (f < 0.5) return;
  if (f < 1.5) seam = max(seam, lineAA(d, 0.2, px));
  else if (f < 2.5) bev = max(bev, lineAA(d, 0.42, px));
  else ao = max(ao, 1.0 - smoothstep(0.0, 2.8, d));
}
void brickEdges(inout vec3 col) {
  vec2 fw = max(fwidth(vQuad.xy), vec2(1e-4));
  float seam = 0.0, bev = 0.0, ao = 0.0;
  edgeOne(vEdge.x, vQuad.x, fw.x, seam, bev, ao);
  edgeOne(vEdge.y, vQuad.z - vQuad.x, fw.x, seam, bev, ao);
  edgeOne(vEdge.z, vQuad.y, fw.y, seam, bev, ao);
  edgeOne(vEdge.w, vQuad.w - vQuad.y, fw.y, seam, bev, ao);
  col *= (1.0 - 0.66 * seam) * (1.0 - 0.45 * ao * ao);
  col = mix(col, col * 1.32 + 0.04, bev * 0.6);
}`;
function brickMaterial(params, key) {
  const m = MPhys(Object.assign({ vertexColors: true, roughness: 0.3, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.14 }, params));
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aQuad;\nattribute vec4 aEdge;\nvarying vec4 vQuad;\nvarying vec4 vEdge;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvQuad = aQuad; vEdge = aEdge;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + EDGE_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>\nbrickEdges(diffuseColor.rgb);');
  };
  m.customProgramCacheKey = () => 'brick-' + (key || '');
  return m;
}

const BrickMats = {
  _m: null,
  get() {
    if (this._m) return this._m;
    const m = this._m = {};
    m.brick = brickMaterial({}, 'o');
    m.glass = MPhys({ vertexColors: true, transparent: true, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false });
    m.stud = MPhys({ color: 0xffffff, roughness: 0.3, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.14 });
    m.head = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: true });
    m.head.color.setScalar(1.35);
    m.tail = new THREE.MeshBasicMaterial({ vertexColors: true });
    m.tail.color.setScalar(1.6);
    m.tire = MStd({ color: 0x16161a, roughness: 0.86, metalness: 0, side: THREE.DoubleSide, bumpMap: Tex.tread(), bumpScale: 1.2 });
    m.dish = MStd({ color: 0x101014, roughness: 0.9 });
    m.rim = {
      gun: MStd({ color: 0x4a4e57, roughness: 0.32, metalness: 0.85 }),
      sport: MStd({ color: 0xd8dde4, roughness: 0.22, metalness: 1 }),
      van: MPhys({ color: 0xa9afb5, roughness: 0.3, clearcoat: 0.5 }),
      kart: MPhys({ color: 0xb8bec5, roughness: 0.3, clearcoat: 0.5 })
    };
    return m;
  }
};

// growable typed buffers for one output mesh
class GeoBuf {
  constructor(rgba) { this.p = []; this.n = []; this.c = []; this.q = []; this.e = []; this.i = []; this.rgba = rgba; this.v = 0; }
  quad(P, N, col, a, w, h, fl) {
    const v = this.v;
    for (let k = 0; k < 4; k++) {
      this.p.push(P[k][0], P[k][1], P[k][2]);
      this.n.push(N[0], N[1], N[2]);
      if (this.rgba) this.c.push(col.r, col.g, col.b, a); else this.c.push(col.r, col.g, col.b);
    }
    this.q.push(0, 0, w, h, w, 0, w, h, w, h, w, h, 0, h, w, h);
    for (let k = 0; k < 4; k++) this.e.push(fl[0], fl[1], fl[2], fl[3]);
    this.i.push(v, v + 1, v + 2, v, v + 2, v + 3);
    this.v += 4;
  }
  // append a built-in geometry (cylinders) with one colour and no edge lines
  append(g, col, mat4) {
    const pos = g.attributes.position, nor = g.attributes.normal, base = this.v;
    const vp = new THREE.Vector3(), vn = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mat4);
    for (let k = 0; k < pos.count; k++) {
      vp.fromBufferAttribute(pos, k).applyMatrix4(mat4); vn.fromBufferAttribute(nor, k).applyMatrix3(nm).normalize();
      this.p.push(vp.x, vp.y, vp.z); this.n.push(vn.x, vn.y, vn.z);
      if (this.rgba) this.c.push(col.r, col.g, col.b, 1); else this.c.push(col.r, col.g, col.b);
      this.q.push(50, 50, 100, 100); this.e.push(0, 0, 0, 0);
    }
    const idx = g.index.array;
    for (let k = 0; k < idx.length; k++) this.i.push(base + idx[k]);
    this.v += pos.count;
  }
  build() {
    if (!this.v) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, this.rgba ? 4 : 3));
    g.setAttribute('aQuad', new THREE.Float32BufferAttribute(this.q, 4));
    g.setAttribute('aEdge', new THREE.Float32BufferAttribute(this.e, 4));
    g.setIndex(this.v > 65000 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// voxel model -> { opaque, trans, head, tail } geometries (three axes: 0 = x, 1 = up, 2 = model y)
function meshVoxels(m, scale = MM) {
  const dims = [m.nx, m.nz, m.ny], vs = [VX, VZ, VX], org = [m.x0, 0, m.y0];
  const V = m.v, OWN = m.own || new Uint16Array(V.length);
  const nx = m.nx, ny = m.ny;
  const at = (a, b, c) => (a < 0 || b < 0 || c < 0 || a >= dims[0] || b >= dims[1] || c >= dims[2] ? -1 : (b * ny + c) * nx + a);
  const val = p => { const k = at(p[0], p[1], p[2]); return k < 0 ? 0 : V[k]; };
  const own = p => { const k = at(p[0], p[1], p[2]); return k < 0 ? 0 : OWN[k]; };
  const trans = c => c && PAL[c].a < 1;
  const out = { opaque: new GeoBuf(false), trans: new GeoBuf(true), head: new GeoBuf(false), tail: new GeoBuf(false), brake: new GeoBuf(false) };
  const kindOf = c => (c === C.tyel || c === C.tcy ? out.head : c === C.tred ? out.tail : c === C.bred ? out.brake : trans(c) ? out.trans : out.opaque);
  for (let a = 0; a < 3; a++) {
    const u = (a + 1) % 3, v = (a + 2) % 3, du = dims[u], dv = dims[v];
    const cm = new Uint8Array(du * dv), om = new Uint16Array(du * dv), fm = new Uint8Array(du * dv), seen = new Uint8Array(du * dv);
    for (const s of [-1, 1]) {
      for (let t = 0; t < dims[a]; t++) {
        cm.fill(0); seen.fill(0);
        const pos = [0, 0, 0], q2 = [0, 0, 0];
        for (let qv = 0; qv < dv; qv++) for (let pu = 0; pu < du; pu++) {
          pos[a] = t; pos[u] = pu; pos[v] = qv;
          const c = val(pos);
          if (!c) continue;
          q2[0] = pos[0]; q2[1] = pos[1]; q2[2] = pos[2]; q2[a] += s;
          const cn = val(q2);
          const lightC = c === C.tyel || c === C.tcy || c === C.tred;
          const vis = trans(c) && !lightC ? cn === 0 : cn === 0 || (trans(cn) && cn !== c);
          if (!vis) continue;
          const o = own(pos);
          let fl = 0;
          for (let e = 0; e < 4; e++) {
            const ax = e < 2 ? u : v, sg = e % 2 ? 1 : -1;
            q2[0] = pos[0]; q2[1] = pos[1]; q2[2] = pos[2]; q2[ax] += sg;
            const ca = val(q2);
            q2[a] += s;
            const cb = val(q2);
            let f;
            if (cb && !trans(cb)) f = 3;
            else if (ca) { q2[a] -= s; f = ca !== c || own(q2) !== o ? 1 : 0; }
            else f = 2;
            fl |= f << (e * 2);
          }
          const k = qv * du + pu;
          cm[k] = c; om[k] = o; fm[k] = fl;
        }
        // greedy merge into rectangles with uniform edge kinds
        const F = (k, e) => (fm[k] >> (e * 2)) & 3;
        for (let qv = 0; qv < dv; qv++) for (let pu = 0; pu < du; pu++) {
          const k0 = qv * du + pu;
          if (!cm[k0] || seen[k0]) continue;
          const c = cm[k0], o = om[k0];
          let p1 = pu;
          while (p1 + 1 < du) {
            const kp = qv * du + p1, kn = kp + 1;
            if (seen[kn] || cm[kn] !== c || om[kn] !== o || F(kn, 2) !== F(k0, 2) || F(kn, 3) !== F(k0, 3) || F(kp, 1) || F(kn, 0)) break;
            p1++;
          }
          const fL = F(k0, 0), fR = F(qv * du + p1, 1), fB = F(k0, 2);
          let fT = F(k0, 3), q1 = qv;
          while (q1 + 1 < dv && fT === 0) {
            const row = (q1 + 1) * du;
            let ok = true;
            const top = F(row + pu, 3);
            for (let p = pu; p <= p1 && ok; p++) {
              const kk = row + p;
              if (seen[kk] || cm[kk] !== c || om[kk] !== o || F(kk, 2) !== 0 || F(kk, 3) !== top) ok = false;
              else if (p < p1 && (F(kk, 1) || F(kk + 1, 0))) ok = false;
            }
            if (ok && (F(row + pu, 0) !== fL || F(row + p1, 1) !== fR)) ok = false;
            if (!ok) break;
            q1++; fT = top;
          }
          for (let qq = qv; qq <= q1; qq++) for (let p = pu; p <= p1; p++) seen[qq * du + p] = 1;
          // emit
          const plane = (org[a] + (t + (s > 0 ? 1 : 0)) * vs[a]) * scale;
          const u0 = (org[u] + pu * vs[u]) * scale, u1 = (org[u] + (p1 + 1) * vs[u]) * scale;
          const v0 = (org[v] + qv * vs[v]) * scale, v1 = (org[v] + (q1 + 1) * vs[v]) * scale;
          const mk = (uu, vv) => { const P = [0, 0, 0]; P[a] = plane; P[u] = uu; P[v] = vv; return P; };
          const N = [0, 0, 0]; N[a] = s;
          const corners = s > 0 ? [mk(u0, v0), mk(u1, v0), mk(u1, v1), mk(u0, v1)] : [mk(u0, v0), mk(u0, v1), mk(u1, v1), mk(u1, v0)];
          const w = (p1 - pu + 1) * vs[u], h = (q1 - qv + 1) * vs[v];
          const buf = kindOf(c);
          if (s > 0) buf.quad(corners, N, PAL3[c], PAL[c].a, w, h, [fL, fR, fB, fT]);
          else {
            // reversed winding: swap the roles of u and v so the edge flags still line up
            buf.quad(corners, N, PAL3[c], PAL[c].a, h, w, [fB, fT, fL, fR]);
          }
        }
      }
    }
  }
  // smooth round parts
  if (m.cyls3d) for (const cy of m.cyls3d) {
    const h = cy.zb - cy.za, g = new THREE.CylinderGeometry(cy.r * scale, cy.r * scale, h * scale, GFX.lite ? 10 : 18, 1, false);
    const mt = new THREE.Matrix4().makeTranslation(cy.cx * scale, (cy.za + h / 2) * scale, cy.cy * scale);
    (trans(cy.c) ? out.trans : cy.c === C.bred ? out.brake : out.opaque).append(g, PAL3[cy.c], mt);
    g.dispose();
  }
  return { opaque: out.opaque.build(), trans: out.trans.build(), head: out.head.build(), tail: out.tail.build(), brake: out.brake.build() };
}

// ---------- wheels ----------
const WheelGeo = {
  _c: {},
  tire() {
    if (this._c.tire) return this._c.tire;
    const prof = [[0.62, -0.5], [0.84, -0.5], [0.93, -0.48], [0.985, -0.42], [1.0, -0.32], [1.0, 0.32], [0.985, 0.42], [0.93, 0.48], [0.84, 0.5], [0.62, 0.5]];
    const g = new THREE.LatheGeometry((GFX.lite ? prof.filter((_, i) => i !== 2 && i !== 7) : prof).map(([r, y]) => new THREE.Vector2(r, y)), GFX.lite ? 14 : 30);
    g.rotateX(Math.PI / 2);
    return (this._c.tire = g);
  },
  dish() {
    if (this._c.dish) return this._c.dish;
    const g = new THREE.CircleGeometry(0.64, GFX.lite ? 12 : 24);
    g.translate(0, 0, 0.12);
    return (this._c.dish = g);
  },
  rim(style) {
    const key = 'rim' + style;
    if (this._c[key]) return this._c[key];
    const parts = [];
    const n = style === 'sport' || style === 'gun' ? 10 : 6;
    const seg = GFX.lite ? 14 : 30;
    const lip = new THREE.CylinderGeometry(0.64, 0.64, 0.16, seg, 1, true); lip.rotateX(Math.PI / 2); lip.translate(0, 0, 0.36); parts.push(lip);
    const face = new THREE.RingGeometry(0.52, 0.65, seg, 1); face.translate(0, 0, 0.44); parts.push(face);
    for (let i = 0; i < n; i++) {
      const sp = new THREE.BoxGeometry(0.42, style === 'sport' || style === 'gun' ? 0.07 : 0.13, 0.08);
      sp.translate(0.33, 0, 0.4);
      sp.rotateZ((i / n) * TAU);
      parts.push(sp);
    }
    const hub = new THREE.CylinderGeometry(0.17, 0.19, 0.16, GFX.lite ? 8 : 18); hub.rotateX(Math.PI / 2); hub.translate(0, 0, 0.42); parts.push(hub);
    const g = mergeGeometries(parts.map(p => { const q = p.index ? p.toNonIndexed() : p; q.deleteAttribute('uv'); return q; }));
    return (this._c[key] = g);
  }
};

// ---------- assets per car definition ----------
function carAssets(def) {
  if (def.a3) return def.a3;
  Vox.rec3d = true;
  let m;
  try { m = def.build(); } finally { Vox.rec3d = false; }
  const mesh = meshVoxels(m);
  let rear = 1e9, front = -1e9;
  for (let i = 0; i < m.nx; i++) for (let k = 0; k < m.nz; k++) for (let j = 0; j < m.ny; j++) if (m.v[(k * m.ny + j) * m.nx + i]) { rear = Math.min(rear, m.x0 + i * VX); front = Math.max(front, m.x0 + (i + 1) * VX); }
  def.a3 = { m, mesh, studs: m.studs3d, wheels: m.wheels, rear, front, len: front - rear, w: m.ny * VX };
  return def.a3;
}
const _studGeo = { g: null };
function studGeo() {
  if (_studGeo.g) return _studGeo.g;
  const g = new THREE.CylinderGeometry(2.4 * MM, 2.4 * MM, 1.75 * MM, GFX.lite ? 8 : 14, 1, false);
  g.translate(0, 0.875 * MM, 0);
  return (_studGeo.g = g);
}

const _glow = { m: null };
function M_brakeGlow() {
  if (!_glow.m) { _glow.m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); _glow.m.color.setRGB(1.9, 1.2, 1.2); }
  return _glow.m;
}
// one car on screen: body (leans and pitches), wheels (spin + steer), lights, nitro flame
class CarView {
  constructor(def) {
    const A = carAssets(def), M = BrickMats.get();
    this.def = def;
    this.root = new THREE.Group();
    this.body = new THREE.Group(); this.root.add(this.body);
    const add = (g, mat, shadow, order) => {
      if (!g) return null;
      const me = new THREE.Mesh(g, mat);
      me.castShadow = !!shadow; me.receiveShadow = !!shadow;
      if (order) me.renderOrder = order;
      this.body.add(me);
      return me;
    };
    add(A.mesh.opaque, M.brick, true);
    add(A.mesh.trans, M.glass, false, 2);
    this.headMat = M.head; this.tailMat = M.tail.clone();
    add(A.mesh.head, M.head, false);
    add(A.mesh.tail, this.tailMat, false);
    // the car's own red bricks at the back light up when braking
    // (lit: a flat, un-tone-mapped red so it reads as a lamp instead of washing out to orange)
    this.brakeMesh = add(A.mesh.brake, M.brick, true);
    this.brakeOn = false;
    if (A.studs.length) {
      const sm = new THREE.InstancedMesh(studGeo(), M.stud, A.studs.length);
      const mt = new THREE.Matrix4();
      A.studs.forEach(([x, y, z, c], i) => { mt.makeTranslation(x * MM, z * MM, y * MM); sm.setMatrixAt(i, mt); sm.setColorAt(i, PAL3[c]); });
      sm.castShadow = true;
      this.body.add(sm);
      this.studs = sm;
    }
    this.wheels = A.wheels.map(w => {
      const pivot = new THREE.Group(), spin = new THREE.Group();
      pivot.position.set(w.cx * MM, w.cz * MM, ((w.ya + w.yb) / 2) * MM);
      spin.scale.set(w.r * MM, w.r * MM, (w.yb - w.ya) * MM * (w.out > 0 ? 1 : -1));
      const tire = new THREE.Mesh(WheelGeo.tire(), M.tire); tire.castShadow = true;
      const rim = new THREE.Mesh(WheelGeo.rim(w.style), M.rim[w.style] || M.rim.van);
      const dish = new THREE.Mesh(WheelGeo.dish(), M.dish);
      spin.add(tire, rim, dish);
      pivot.add(spin);
      this.root.add(pivot);
      return { pivot, spin, front: w.cx > 0, r: w.r * MM };
    });
    // where the rear tyres touch the road and where the exhaust is (effects use these)
    const rw = this.wheels.filter(w => !w.front);
    this.rearX = rw.length ? rw[0].pivot.position.x : A.rear * MM * 0.7;
    this.sideZ = rw.length ? Math.max(...rw.map(w => Math.abs(w.pivot.position.z))) : 8;
    this.tailX = A.rear * MM;
    this.len = A.len * MM;
    this.top = new THREE.Box3().setFromObject(this.body).max.y; // roof height: the chase camera rises for tall cars
    // contact shadow under the car
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(A.len * MM * 1.25, A.w * MM * 1.35), Mats.blob());
    sh.rotation.x = -Math.PI / 2; sh.position.set(((A.front + A.rear) / 2) * MM, 0.25, 0); sh.renderOrder = 1;
    this.root.add(sh); this.shadow = sh;
    // nitro / boost flames out of the back
    this.flame = new THREE.Mesh(Geo.flame(), Mats.flame().clone());
    this.flame.position.set(A.rear * MM - 1, 4.2, 0);
    this.flame.visible = false;
    this.root.add(this.flame);
    this.roll = 0; this.pitch = 0; this.spinA = 0; this.bounce = 0; this.bv = 0; this.prevV = 0; this.trickA = 0;
  }
  update(car, dt, t) {
    const R = this.root;
    R.position.set(car.x, car.z + (car.hopZ || 0) * 0.6, car.y);
    R.rotation.y = -(car.h + car.slip);
    // blink while protected after a respawn
    R.visible = !(car.invT > 0 && car.respawnT <= 0 && Math.floor(t * 14) % 2 === 0);
    const v = car.fwdSpeed;
    // lean out of turns, squat on throttle, dive on brakes, bounce on landing
    const turnRate = car.ctrl.steer * clamp(Math.abs(v) / 160, 0, 1);
    const rollT = (car.driftOn ? -car.driftDir * 0.05 : 0) - turnRate * 0.06 * (car.z > 1 ? 0 : 1);
    this.roll += (rollT - this.roll) * Math.min(1, dt * 6);
    const acc = (v - this.prevV) / Math.max(dt, 1e-3); this.prevV = v;
    const pitchT = clamp(-acc * 0.00018, -0.05, 0.05) + (car.z > 1 ? clamp(car.vz * 0.0011, -0.22, 0.22) : 0);
    this.pitch += (pitchT - this.pitch) * Math.min(1, dt * 5);
    this.bv += (-this.bounce * 260 - this.bv * 14) * dt; this.bounce += this.bv * dt;
    if (car._landed) { this.bv -= car._landed * 0.25; car._landed = 0; }
    // trick: a full barrel roll in the air
    if (car.trickT > 0) this.trickA = (1 - car.trickT / 0.42) * TAU; else this.trickA = 0;
    this.body.rotation.set(this.roll + this.trickA, 0, this.pitch);
    this.body.position.y = this.bounce;
    // wheels
    this.spinA -= (v * dt) / (this.wheels[0] ? this.wheels[0].r : 4);
    const steer = clamp(car.ctrl.steer, -1, 1) * 0.42 * (car.driftOn ? 0.4 : 1) - (car.driftOn ? car.driftDir * 0.3 : 0);
    for (const w of this.wheels) {
      w.spin.rotation.z = this.spinA;
      w.pivot.rotation.y = w.front ? -steer : 0;
    }
    // brake lights
    const br = car.ctrl.brake || (car.player && car.fwdSpeed > 20 && car.ctrl.throttle === 0);
    this.tailMat.color.setScalar(br ? 6 : 1.6);
    if (this.brakeMesh && br !== this.brakeOn) { this.brakeOn = br; this.brakeMesh.material = br ? M_brakeGlow() : BrickMats.get().brick; }
    // flame
    const f = this.flame;
    if (car.boostT > 0 || car.nitroT > 0) {
      f.visible = true;
      const lv = car.nitroT > 0 ? (car.nitroBig ? 4 : 1) : car.boostLv;
      const col = FLAME_COLS[clamp(lv, 0, 4)];
      f.material.uniforms.uCol.value.copy(col);
      f.material.uniforms.uTime.value = t;
      const s = (0.75 + 0.25 * Math.sin(t * 60)) * (lv >= 3 ? 1.35 : 1);
      f.scale.set(s * (1 + Math.min(1, car.speed / 260)), s, s);
    } else f.visible = false;
    this.shadow.material.opacity = 0.55 * clamp(1 - car.z / 60, 0.15, 1);
    this.shadow.position.y = 0.25 - car.z - (car.hopZ || 0) * 0.6 + groundAt(car.x, car.y);
  }
  dispose() { this.root.removeFromParent(); }
}
const FLAME_COLS = [
  new THREE.Color(2.0, 1.2, 0.4), new THREE.Color(0.5, 1.4, 3.2), new THREE.Color(3.2, 1.6, 0.35),
  new THREE.Color(2.6, 0.7, 3.2), new THREE.Color(1.2, 0.6, 3.6)
];

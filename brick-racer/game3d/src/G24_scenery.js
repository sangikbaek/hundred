// ============================================================
//  scenery: procedural trees, grandstand + crowd, pit garages,
//  start gantry, houses, billboards, flags; moon base props
// ============================================================
// colour every vertex of a geometry (and drop uv so merges line up)
function tint(g, c, jitter = 0, rng) {
  g = g.index ? g.toNonIndexed() : g;
  if (g.attributes.uv) g.deleteAttribute('uv');
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  const col = c.isColor ? c : new THREE.Color(c);
  for (let i = 0; i < n; i++) {
    const j = jitter ? 1 + (rng() - 0.5) * jitter : 1;
    a[i * 3] = col.r * j; a[i * 3 + 1] = col.g * j; a[i * 3 + 2] = col.b * j;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
function boxAt(w, h, d, x, y, z, col, ry = 0) { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); return tint(g, col); }
function cylAt(r0, r1, h, x, y, z, col, seg = 10) { const g = new THREE.CylinderGeometry(r0, r1, h, seg); g.translate(x, y, z); return tint(g, col); }
function merged(list) { return mergeGeometries(list); }
const VCOL = () => MStd({ vertexColors: true, roughness: 0.75, metalness: 0 });

const Scenery = {
  anim: [], U: null,
  tyreStackGeo(n) {
    if (GFX.lite) return this.tyreStackLite(n);
    const parts = [];
    for (let k = 0; k < n; k++) {
      const t = new THREE.TorusGeometry(2.6, 1.3, 5, 11); t.rotateX(Math.PI / 2); t.translate(0, 1.3 + k * 2.5, 0);
      parts.push(tint(t, new THREE.Color(0.95, 0.95, 0.95)));
      const band = new THREE.CylinderGeometry(3.95, 3.95, 0.9, 11, 1, true); band.translate(0, 1.3 + k * 2.5, 0);
      parts.push(tint(band, new THREE.Color(1, 1, 1)));
    }
    // inner rubber
    const g = merged(parts);
    // rubber stays black: darken everything except the outer band
    const c = g.attributes.color, p = g.attributes.position;
    for (let i = 0; i < c.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)); if (r < 3.9) c.setXYZ(i, 0.06, 0.06, 0.07); }
    return g;
  },
  tyreStackLite(n) {
    // each tyre = black lip, coloured band, black lip (8 sides), plus a dark lid: ~200 tris instead of ~530
    const parts = [], dark = new THREE.Color(0.06, 0.06, 0.07), band = new THREE.Color(1, 1, 1);
    const ring = (y0, y1, c) => { const g = new THREE.CylinderGeometry(3.95, 3.95, y1 - y0, 8, 1, true); g.translate(0, (y0 + y1) / 2, 0); parts.push(tint(g, c)); };
    for (let k = 0; k < n; k++) { const y = k * 2.5; ring(y, y + 0.85, dark); ring(y + 0.85, y + 1.75, band); ring(y + 1.75, y + 2.6, dark); }
    const lid = new THREE.CircleGeometry(3.95, 8); lid.rotateX(-Math.PI / 2); lid.translate(0, (n - 1) * 2.5 + 2.6, 0); parts.push(tint(lid, dark));
    return merged(parts);
  },
  // ---------- trees ----------
  treeGeo(kind, v) {
    const rng = makeRng(1000 + v * 17 + (kind === 'pine' ? 300 : kind === 'bush' ? 600 : 0));
    const parts = [];
    const bark = new THREE.Color(0.22, 0.15, 0.1);
    if (kind === 'pine') {
      parts.push(cylAt(1.4, 2.6, 30, 0, 15, 0, bark, GFX.lite ? 5 : 7));
      const layers = GFX.lite ? 4 : 6, H = 96 + v * 10;
      for (let k = 0; k < layers; k++) {
        const f = k / layers, r = (24 - f * 19) * (0.9 + rng() * 0.2), h = (30 - f * 10) * (GFX.lite ? 1.3 : 1);
        const c = new THREE.ConeGeometry(r, h, GFX.lite ? 7 : 9, GFX.lite ? 1 : 2, true);
        const pa = c.attributes.position;
        for (let i = 0; i < pa.count; i++) {
          if (pa.getY(i) < -h / 2 + 0.1) { const a = Math.atan2(pa.getZ(i), pa.getX(i)); const jag = 1 + 0.18 * Math.sin(a * 5 + k) + (rng() - 0.5) * 0.15; pa.setX(i, pa.getX(i) * jag); pa.setZ(i, pa.getZ(i) * jag); pa.setY(i, pa.getY(i) - rng() * 2.5); }
        }
        c.translate(0, 18 + f * (H - 30) + h / 2, 0);
        parts.push(tint(c, new THREE.Color(0.07 + f * 0.04, 0.2 + f * 0.07, 0.1 + f * 0.03), 0.25, rng));
      }
    } else {
      const big = kind === 'tree';
      if (big) {
        parts.push(cylAt(1.8, 2.8, 36, 0, 18, 0, bark, GFX.lite ? 5 : 7));
        if (!GFX.lite) for (let b = 0; b < 3; b++) { const br = new THREE.CylinderGeometry(0.7, 1.2, 16, 5); br.translate(0, 8, 0); br.rotateZ(0.7); br.rotateY(b * 2.1 + v); br.translate(0, 26, 0); parts.push(tint(br, bark)); }
      }
      const blobs = GFX.lite ? (big ? 4 + (v >> 1) : 2 + (v & 1)) : big ? 6 + v : 3 + v, cy = big ? 52 + v * 4 : 7, spread = big ? 15 : 7, rad = (big ? 14 : 7.5) * (GFX.lite ? 1.15 : 1);
      const center = new THREE.Vector3(0, cy, 0);
      for (let k = 0; k < blobs; k++) {
        const a = rng() * TAU, rr = (k === 0 ? 0 : spread * (0.5 + rng() * 0.6));
        const px = Math.cos(a) * rr, pz = Math.sin(a) * rr, py = cy + (rng() - 0.35) * spread * 0.9 + (k === 0 ? spread * 0.3 : 0);
        const r = rad * (0.75 + rng() * 0.45);
        const s = new THREE.IcosahedronGeometry(r, GFX.lite ? 0 : 1);
        const pa = s.attributes.position;
        for (let i = 0; i < pa.count; i++) {
          const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), d = 1 + Math.sin(x * 0.5 + k) * 0.09 + Math.sin(z * 0.45 + y * 0.3) * 0.09;
          pa.setXYZ(i, x * d, y * d * 0.9, z * d);
        }
        s.translate(px, py, pz);
        const lightK = clamp((py - cy + spread) / (spread * 2), 0, 1);
        const base = new THREE.Color(0.1 + lightK * 0.08, 0.28 + lightK * 0.12, 0.07 + lightK * 0.03).multiplyScalar(0.9 + rng() * 0.25);
        const g = tint(s, base, 0.3, rng);
        // soft canopy shading: normals bend away from the crown centre
        const pn = g.attributes.position, nn = new THREE.Float32BufferAttribute(new Float32Array(pn.count * 3), 3), v3 = new THREE.Vector3();
        for (let i = 0; i < pn.count; i++) { v3.set(pn.getX(i), pn.getY(i), pn.getZ(i)).sub(center).normalize(); nn.setXYZ(i, v3.x, v3.y, v3.z); }
        g.setAttribute('normal', nn);
        parts.push(g);
      }
    }
    return merged(parts);
  },
  plantTrees(list, group, shadow) {
    // instanced per kind/variant, chunked on a 3x3 grid so off-screen chunks are culled
    const mat = MStd({ vertexColors: true, roughness: 0.9, metalness: 0 });
    mat.userData.own = true;
    // light mode: bigger chunks = fewer draw calls (the trees themselves are cheap there)
    const buckets = new Map(), CS = GFX.lite ? 1500 : 600, CM = Math.ceil(9000 / CS) - 1;
    for (const o of list) {
      const cx = clamp(Math.floor((o.x + 3000) / CS), 0, CM), cz = clamp(Math.floor((o.y + 3000) / CS), 0, CM);
      const key = o.kind + o.v + ':' + cx + ',' + cz;
      if (!buckets.has(key)) buckets.set(key, { kind: o.kind, v: o.v, list: [] });
      buckets.get(key).list.push(o);
    }
    const geos = {};
    const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    for (const b of buckets.values()) {
      const gk = b.kind + b.v;
      const geo = geos[gk] || (geos[gk] = this.treeGeo(b.kind, b.v));
      const im = new THREE.InstancedMesh(geo, mat, b.list.length);
      b.list.forEach((o, i) => {
        q.setFromAxisAngle(up, o.yaw || 0);
        mt.compose(new THREE.Vector3(o.x, o.gy || 0, o.y), q, new THREE.Vector3(o.sc, o.sc * (0.9 + ((i * 7) % 5) * 0.05), o.sc));
        im.setMatrixAt(i, mt);
        const k = 0.85 + ((i * 13) % 7) * 0.05;
        im.setColorAt(i, col.setRGB(k, k * (0.95 + ((i * 3) % 4) * 0.03), k * 0.9));
      });
      im.computeBoundingSphere();
      im.castShadow = !!shadow;
      group.add(im);
    }
  },
  // ---------- meadow structures ----------
  grandstand(o, group, rng) {
    const W = o.w, D = o.d, parts = [], seat = [new THREE.Color(0x1d63d6), new THREE.Color(0xf0f0f0), new THREE.Color(0xd8301c)];
    const steps = 8, sd = (D - 10) / steps, sh = 5.2, concrete = new THREE.Color(0xb9bcc2);
    for (let k = 0; k < steps; k++) {
      const top = 7 + k * sh, z = D / 2 - 6 - (k + 0.5) * sd;
      parts.push(boxAt(W, top, sd, 0, top / 2, z, concrete));
      parts.push(boxAt(W - 4, 1.6, sd * 0.45, 0, top + 0.8, z - sd * 0.15, seat[k % 3]));
    }
    const backH = 7 + steps * sh + 30;
    parts.push(boxAt(W + 4, backH, 4, 0, backH / 2, -D / 2, new THREE.Color(0x8f949c)));
    for (const sx of [-1, 1]) parts.push(boxAt(4, backH, D, sx * (W / 2 + 2), backH / 2, 0, new THREE.Color(0x8f949c)));
    // roof on slim columns
    const roofY = backH + 1;
    const roof = new THREE.BoxGeometry(W + 12, 2.4, D + 22); roof.rotateX(-0.08); roof.translate(0, roofY, 6);
    parts.push(tint(roof, new THREE.Color(0xe8eaee)));
    for (let x = -W / 2; x <= W / 2; x += 70) parts.push(cylAt(1.2, 1.2, roofY, x, roofY / 2, D / 2 + 12, new THREE.Color(0xd0d4da), 8));
    // front wall
    parts.push(boxAt(W, 7, 2, 0, 3.5, D / 2 - 4, new THREE.Color(0x24283a)));
    const g = merged(parts);
    const m = new THREE.Mesh(g, VCOL()); m.material.userData.own = true;
    m.castShadow = true; m.receiveShadow = true;
    m.position.set(o.x, 0, o.y);
    group.add(m);
    // sponsor strip on the front wall
    const ad = new THREE.Mesh(new THREE.PlaneGeometry(W - 6, 6), MStd({ map: Tex.banner('브릭 레이서 그랑프리 · BRICK RACER GRAND PRIX', '#101528', '#ffd23a'), roughness: 0.5 }));
    ad.material.userData.own = true;
    ad.position.set(o.x, 3.6, o.y + D / 2 - 2.9);
    group.add(ad);
    // crowd: little people on every row, cheering in the vertex shader
    const pg = merged([boxAt(2.6, 3.8, 1.8, 0, 3.2, 0, new THREE.Color(1, 1, 1)), GFX.lite ? boxAt(2.1, 2.1, 2.1, 0, 6.0, 0, new THREE.Color(1, 1, 1)) : (() => { const s = new THREE.SphereGeometry(1.25, 6, 4); s.translate(0, 6.0, 0); return tint(s, new THREE.Color(1, 1, 1)); })()]);
    const spots = [];
    for (let k = 0; k < steps; k++) {
      const top = 7 + k * sh, z = D / 2 - 6 - (k + 0.5) * sd;
      for (let x = -W / 2 + 4; x < W / 2 - 4; x += 4.2) if (rng() < 0.82) spots.push([x + (rng() - 0.5) * 1.2, top + 0.4, z + sd * 0.15]);
    }
    const shirts = [0xda2a1d, 0x1d63d6, 0x2e8f3e, 0xffcb22, 0xff7a1a, 0x8d47d9, 0xf4f4ef, 0x2db4ec, 0xff70b0, 0x222222].map(c => new THREE.Color(c));
    const cm = MStd({ roughness: 0.8 });
    cm.userData.own = true;
    const U = this.U;
    cm.onBeforeCompile = sh => {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uCheer = U.uCheer;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uCheer;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph = float(gl_InstanceID) * 1.731;\ntransformed.y += max(0.0, sin(uTime * (6.0 + mod(ph, 3.0)) + ph)) * (0.4 + 1.6 * uCheer);');
    };
    const crowd = new THREE.InstancedMesh(pg, cm, spots.length);
    const mt = new THREE.Matrix4();
    spots.forEach(([x, y, z], i) => { mt.makeTranslation(o.x + x, y, o.y + z); crowd.setMatrixAt(i, mt); crowd.setColorAt(i, shirts[(rng() * shirts.length) | 0]); });
    group.add(crowd);
  },
  pits(o, group, rng) {
    const W = o.w, D = o.d, H = 24, parts = [];
    parts.push(boxAt(W, H, D, 0, H / 2, 0, new THREE.Color(0xe9ebef)));
    parts.push(boxAt(W + 6, 2, D + 8, 0, H + 1, -2, new THREE.Color(0x3a3f4b)));
    // garages face the track (north = -z)
    const teams = [0xda2a1d, 0x1d63d6, 0x2e8f3e, 0x8d47d9, 0xffcb22, 0x2db4ec, 0xff7a1a];
    const n = Math.floor(W / 44);
    for (let k = 0; k < n; k++) {
      const x = -W / 2 + 22 + k * 44;
      parts.push(boxAt(34, 15, 1.2, x, 7.5, -D / 2 - 0.4, new THREE.Color(0x15171c)));
      parts.push(boxAt(36, 3, 1.4, x, 17.5, -D / 2 - 0.5, new THREE.Color(teams[k % teams.length])));
    }
    // glass terrace on the roof
    parts.push(boxAt(W - 20, 12, D - 14, 0, H + 8, 2, new THREE.Color(0x40566e)));
    parts.push(boxAt(W - 18, 1.5, D - 12, 0, H + 14.5, 2, new THREE.Color(0xdfe3e8)));
    const m = new THREE.Mesh(merged(parts), VCOL()); m.material.userData.own = true;
    m.castShadow = true; m.receiveShadow = true; m.position.set(o.x, 0, o.y);
    group.add(m);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.5, 10), MStd({ map: Tex.banner('PIT · 정비소', '#0f172a', '#ffffff'), roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.15 }));
    sign.material.emissiveMap = sign.material.map; sign.material.userData.own = true;
    sign.position.set(o.x, H + 8, o.y - D / 2 + 6.9); sign.rotation.y = Math.PI;
    group.add(sign);
  },
  tower(o, group) {
    const parts = [], st = new THREE.Color(0x9aa0a8);
    for (const [x, z] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) parts.push(cylAt(0.8, 0.8, 64, x, 32, z, st, 6));
    for (let y = 10; y < 64; y += 12) { parts.push(boxAt(13, 0.6, 0.6, 0, y, -6, st)); parts.push(boxAt(13, 0.6, 0.6, 0, y, 6, st)); parts.push(boxAt(0.6, 0.6, 13, -6, y, 0, st)); parts.push(boxAt(0.6, 0.6, 13, 6, y, 0, st)); }
    parts.push(boxAt(20, 14, 20, 0, 71, 0, new THREE.Color(0xf2f2f2)));
    parts.push(boxAt(20.4, 5, 20.4, 0, 72, 0, new THREE.Color(0x2b3a58)));
    parts.push(boxAt(24, 1.5, 24, 0, 78.5, 0, new THREE.Color(0xda2a1d)));
    const m = new THREE.Mesh(merged(parts), VCOL()); m.material.userData.own = true; m.castShadow = true;
    m.position.set(o.x, 0, o.y); group.add(m);
  },
  house(o, group) {
    const pal = [[0xf4f1e8, 0xa63a2a], [0xf3dc8f, 0x3b4a7a], [0xfafafa, 0x2f6b3c], [0xe8c9a0, 0x8a2b20], [0xffffff, 0x5a3a2a], [0xd9e4ee, 0xb2442e], [0xf6efe0, 0x2a2f45]][o.v % 7];
    const W = 40, D = 30, H = 22, parts = [];
    parts.push(boxAt(W, H, D, 0, H / 2, 0, new THREE.Color(pal[0])));
    const roofS = new THREE.Shape(); roofS.moveTo(-D / 2 - 3, 0); roofS.lineTo(D / 2 + 3, 0); roofS.lineTo(0, 15); roofS.closePath();
    const rg = new THREE.ExtrudeGeometry(roofS, { depth: W + 6, bevelEnabled: false }); rg.rotateY(Math.PI / 2); rg.translate(-W / 2 - 3, H, 0);
    parts.push(tint(rg, new THREE.Color(pal[1])));
    for (const sx of [-1, 1]) for (const wx of [-12, 12]) parts.push(boxAt(7, 7, 0.8, wx, 13, sx * (D / 2 + 0.2), new THREE.Color(0x26354d)));
    parts.push(boxAt(7, 13, 0.8, 0, 6.5, D / 2 + 0.2, new THREE.Color(0x5a3a22)));
    parts.push(boxAt(4, 10, 4, 10, H + 10, -4, new THREE.Color(0x7a4a3a)));
    const m = new THREE.Mesh(merged(parts), VCOL()); m.material.userData.own = true; m.castShadow = true; m.receiveShadow = true;
    m.position.set(o.x, 0, o.y); m.rotation.y = -(o.yaw || 0); group.add(m);
  },
  board(o, group, neon) {
    const parts = [], post = new THREE.Color(neon ? 0x2a2f45 : 0x7d838c);
    for (const x of [-20, 20]) parts.push(cylAt(0.9, 0.9, 14, x, 7, 0, post, 8));
    parts.push(boxAt(58, 17, 1.6, 0, 22, -0.9, new THREE.Color(neon ? 0x101420 : 0x30343c)));
    const m = new THREE.Mesh(merged(parts), VCOL()); m.material.userData.own = true; m.castShadow = true;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(55, 14.5), MStd({ map: Tex.ad(o.v + (neon ? 6 : 0)), roughness: 0.45, emissive: 0xffffff, emissiveIntensity: neon ? 0.9 : 0.08 }));
    face.material.emissiveMap = face.material.map; face.material.userData.own = true;
    face.position.set(0, 22, 0.05);
    const g = new THREE.Group(); g.add(m, face);
    if (neon) {
      const fr = new THREE.Mesh(new THREE.BoxGeometry(59, 18, 0.8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.0, 3.0), wireframe: true }));
      fr.material.userData.own = true; fr.position.set(0, 22, 0); g.add(fr);
    }
    // the board's front (+z) faces the road
    g.position.set(o.x, 0, o.y); g.rotation.y = -o.yaw + Math.PI / 2;
    group.add(g);
  },
  gantry(P0, group, space) {
    const parts = [], lg = RH + 16, steel = new THREE.Color(space ? 0x3a4058 : 0x2b2f38);
    const nx = -Math.sin(P0.a), nz = Math.cos(P0.a);
    for (const sd of [-1, 1]) {
      parts.push(boxAt(4, 56, 4, 0, 28, sd * lg, steel));
      parts.push(boxAt(9, 3, 9, 0, 1.5, sd * lg, new THREE.Color(0xc9ccd2)));
    }
    parts.push(boxAt(5, 12, 2 * lg + 6, 0, 52, 0, steel));
    const m = new THREE.Mesh(merged(parts), VCOL()); m.material.userData.own = true; m.castShadow = true;
    const g = new THREE.Group(); g.add(m);
    for (const side of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(2 * lg + 4, 11), MStd({ map: Tex.banner(space ? 'START · 우주 기지' : 'START · FINISH', space ? '#140c2c' : '#da2a1d', '#ffffff'), roughness: 0.5, emissive: 0xffffff, emissiveIntensity: space ? 0.5 : 0.1 }));
      b.material.emissiveMap = b.material.map; b.material.userData.own = true;
      b.position.set(side * 2.6, 52, 0); b.rotation.y = side * Math.PI / 2;
      g.add(b);
    }
    // start lights: five pairs on a panel facing the grid (cars arrive from -x)
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2, 9, 34), MStd({ color: 0x0c0d12, roughness: 0.4 }));
    panel.material.userData.own = true; panel.position.set(-3.6, 40, 0); g.add(panel);
    this.lamps = [];
    const lgeo = new THREE.SphereGeometry(1.5, 12, 8);
    for (let i = 0; i < 5; i++) for (const yy of [37.5, 42.5]) {
      const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.12, 0.02, 0.02) });
      lm.userData.own = true;
      const l = new THREE.Mesh(lgeo, lm); l.position.set(-4.8, yy, -13.6 + i * 6.8); g.add(l);
      this.lamps.push({ m: lm, i });
    }
    g.position.set(P0.x, 0, P0.y); g.rotation.y = -P0.a;
    group.add(g);
    void nx; void nz;
  },
  setLamps(n, green) {
    if (!this.lamps) return;
    for (const L of this.lamps) {
      if (green) L.m.color.setRGB(0.3, 3.2, 0.8);
      else if (L.i < n) L.m.color.setRGB(4, 0.25, 0.15);
      else L.m.color.setRGB(0.12, 0.02, 0.02);
    }
  },
  flags(group) {
    if (!World.flags.length) return;
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.4, 0.5, 40, 6).translate(0, 20, 0), MStd({ color: 0xd8dce2, metalness: 0.7, roughness: 0.3 }), World.flags.length);
    poles.material.userData.own = true;
    const fg = new THREE.PlaneGeometry(14, 8, 10, 2); fg.translate(7, 34, 0);
    const fm = MStd({ side: THREE.DoubleSide, roughness: 0.8 });
    fm.userData.own = true;
    const U = this.U;
    fm.onBeforeCompile = sh => {
      sh.uniforms.uTime = U.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph = float(gl_InstanceID) * 2.1; float k = position.x / 14.0;\ntransformed.z += sin(uTime * 7.0 + position.x * 0.5 + ph) * 1.6 * k; transformed.y -= k * k * 1.2;');
    };
    const flags = new THREE.InstancedMesh(fg, fm, World.flags.length);
    const mt = new THREE.Matrix4();
    World.flags.forEach((f, i) => { mt.makeTranslation(f.x, 0, f.y); poles.setMatrixAt(i, mt); flags.setMatrixAt(i, mt); flags.setColorAt(i, new THREE.Color(f.col)); });
    group.add(poles, flags);
  },
  forestRing(group, rng) {
    // dense pines on the hills around the circuit
    const list = [];
    for (let n = 0; n < 4000 && list.length < (GFX.lite ? 380 : GFX.mobile ? 620 : 820); n++) {
      const x = -1300 + rng() * (MW + 2600), z = -1300 + rng() * (MH + 2600);
      const inside = x > -40 && z > -40 && x < MW + 40 && z < MH + 40;
      if (inside) continue;
      const h = World3.heightAt(x, z, false);
      if (h > 360) continue;
      list.push({ kind: 'pine', x, y: z, gy: h - 2, v: n % 3, sc: 0.8 + rng() * 0.7, yaw: rng() * TAU });
    }
    this.plantTrees(list, group, false);
  },
  // ---------- space props ----------
  spaceSky(group, sunDir) {
    const rng = makeRng(404);
    // stars
    const n = 4200, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = rng() * 2 - 1, a = rng() * TAU, r = Math.sqrt(1 - u * u), R = 14000;
      pos[i * 3] = MW / 2 + Math.cos(a) * r * R; pos[i * 3 + 1] = u * R; pos[i * 3 + 2] = MH / 2 + Math.sin(a) * r * R;
      const t = rng(), b = 0.6 + rng() * 1.8;
      col[i * 3] = b * (t < 0.2 ? 0.75 : t > 0.85 ? 1.15 : 1); col[i * 3 + 1] = b * (t > 0.85 ? 0.9 : 1); col[i * 3 + 2] = b * (t < 0.2 ? 1.3 : t > 0.85 ? 0.7 : 1);
      size[i] = rng() < 0.05 ? 3.5 : 1.2 + rng() * 1.4;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3)); sg.setAttribute('size', new THREE.BufferAttribute(size, 1));
    const sm = new THREE.ShaderMaterial({
      uniforms: { uPR: { value: GFX.pr }, uTime: World3.U.uTime },
      vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float uPR; uniform float uTime; void main(){ vC = color * (0.8 + 0.2 * sin(uTime * 2.0 + position.x)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uPR; }',
      fragmentShader: 'varying vec3 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)); gl_FragColor = vec4(vC * a, a); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
    });
    sm.userData.own = true;
    const stars = new THREE.Points(sg, sm); stars.frustumCulled = false; stars.renderOrder = -10;
    group.add(stars);
    // nebula backdrop
    const S = 512, f = fbmField(S, 4, 6, 405, 0.55), f2 = fbmField(S, 8, 4, 406);
    const neb = canvasTex(pixCanvas(S, d => {
      for (let i = 0; i < S * S; i++) {
        const y = (i / S) | 0, band = Math.exp(-(((y / S) - 0.55) ** 2) / 0.02);
        const v = clamp((f[i] - 0.42) * 2.4, 0, 1) * band, w = f2[i];
        const q = i * 4;
        d[q] = 255 * v * (0.5 + 0.5 * w); d[q + 1] = 255 * v * 0.25; d[q + 2] = 255 * v * (0.8 + 0.2 * (1 - w)); d[q + 3] = 255;
      }
    }), {});
    neb.userData.own = true;
    const nm = new THREE.MeshBasicMaterial({ map: neb, side: THREE.BackSide, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    nm.userData.own = true;
    const nb = new THREE.Mesh(new THREE.SphereGeometry(15000, 48, 24), nm); nb.position.set(MW / 2, 0, MH / 2); nb.rotation.z = 0.5; nb.renderOrder = -11;
    group.add(nb);
    // the earth
    const E = 512;
    const ef = fbmField(E, 4, 6, 407), ec = fbmField(E, 8, 5, 408);
    const et = canvasTex(pixCanvas(E, d => {
      for (let i = 0; i < E * E / 2; i++) {
        const y = (i / E) | 0, lat = Math.abs(y / (E / 2) - 0.5) * 2, land = ef[i] > 0.53, ice = lat > 0.82;
        let c = land ? [70 + ef[i] * 90, 110 + ef[i] * 60, 50] : [20, 60 + ef[i] * 40, 140 + ef[i] * 60];
        if (ice) c = [235, 240, 250];
        const cl = clamp((ec[i] - 0.5) * 3, 0, 1);
        c = c.map((v, k) => lerp(v, 250, cl * 0.85));
        const q = i * 4; d[q] = c[0]; d[q + 1] = c[1]; d[q + 2] = c[2]; d[q + 3] = 255;
      }
    }, E / 2), {});
    et.wrapT = THREE.ClampToEdgeWrapping; et.userData.own = true;
    const earthDir = new THREE.Vector3(-0.45, 0.32, -0.83).normalize();
    const em = MStd({ map: et, roughness: 0.7, metalness: 0, fog: false, emissive: 0x0a1428, emissiveIntensity: 0.4 });
    em.userData.own = true;
    const earth = new THREE.Mesh(new THREE.SphereGeometry(1300, 48, 32), em);
    earth.position.copy(earthDir).multiplyScalar(11000).add(new THREE.Vector3(MW / 2, 0, MH / 2));
    group.add(earth);
    this.earth = earth;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: Tex.soft(), color: new THREE.Color(0.35, 0.7, 1.6), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
    halo.material.userData.own = true;
    halo.scale.setScalar(3600); halo.position.copy(earth.position); group.add(halo);
    // a ringed planet
    const pm = MStd({ color: 0xd9a36a, roughness: 0.8, fog: false }); pm.userData.own = true;
    const pl = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), pm);
    pl.position.set(MW / 2 + 9000, 2600, MH / 2 + 7000); group.add(pl);
    const rc = newCanvas(256, 4), rx = rc.getContext('2d');
    for (let x = 0; x < 256; x++) { const a = 0.25 + 0.6 * Math.abs(Math.sin(x * 0.11) * Math.sin(x * 0.037)); rx.fillStyle = `rgba(230,200,160,${(x < 20 || x > 240) ? 0 : a})`; rx.fillRect(x, 0, 1, 4); }
    const rt = canvasTex(rc, { clamp: true }); rt.userData.own = true;
    const rgeo = new THREE.RingGeometry(950, 1600, 64, 1);
    const ruv = rgeo.attributes.uv, rp = rgeo.attributes.position;
    for (let i = 0; i < ruv.count; i++) ruv.setXY(i, (Math.hypot(rp.getX(i), rp.getY(i)) - 950) / 650, 0.5);
    const rmat = new THREE.MeshBasicMaterial({ map: rt, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false }); rmat.userData.own = true;
    const ring = new THREE.Mesh(rgeo, rmat); ring.position.copy(pl.position); ring.rotation.set(1.2, 0.3, 0.2); group.add(ring);
    // the sun as a bright disc
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: Tex.soft(), color: new THREE.Color(6, 5.6, 5), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
    sun.material.userData.own = true;
    sun.scale.setScalar(1500); sun.position.copy(sunDir).multiplyScalar(13000).add(new THREE.Vector3(MW / 2, 0, MH / 2)); group.add(sun);
  },
  dome(o, group) {
    const parts = [];
    parts.push(cylAt(36, 38, 5, 0, 2.5, 0, new THREE.Color(0xc9ced8), 28));
    { const t = new THREE.CylinderGeometry(7, 7, 18, 12); t.rotateZ(Math.PI / 2); t.translate(42, 8, 0); parts.push(tint(t, new THREE.Color(0xdde1e8))); }
    parts.push(boxAt(4, 10, 10, 51, 6, 0, new THREE.Color(0x30364a)));
    const base = new THREE.Mesh(merged(parts), VCOL()); base.material.userData.own = true; base.castShadow = true; base.receiveShadow = true;
    const glass = new THREE.Mesh(new THREE.SphereGeometry(34, 32, 16, 0, TAU, 0, Math.PI / 2), MPhys({ color: 0xa8e8ff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.28, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide }));
    glass.material.userData.own = true; glass.position.y = 5; glass.renderOrder = 2;
    const ribs = new THREE.Mesh(new THREE.SphereGeometry(34.3, 12, 6, 0, TAU, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.6, 0.8), wireframe: true }));
    ribs.material.userData.own = true; ribs.position.y = 5;
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 1, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(o.v % 2 ? 0.4 : 1.4, o.v % 2 ? 1.4 : 0.6, o.v % 2 ? 2.2 : 2.0) }));
    glow.material.userData.own = true; glow.position.y = 5.6;
    const plant = new THREE.Mesh(new THREE.IcosahedronGeometry(9, 1), MStd({ color: 0x3fae5a, roughness: 0.8 }));
    plant.material.userData.own = true; plant.position.y = 14;
    const g = new THREE.Group(); g.add(base, glow, plant, glass, ribs);
    g.position.set(o.x, 0, o.y); g.rotation.y = (o.v || 0) * 1.3;
    group.add(g);
  },
  antenna(o, group) {
    const parts = [], st = new THREE.Color(0xc9ced8);
    for (let k = 0; k < 3; k++) { const l = new THREE.CylinderGeometry(0.8, 1.2, 34, 6); l.rotateZ(0.25); l.translate(4, 15, 0); l.rotateY(k * TAU / 3); parts.push(tint(l, st)); }
    parts.push(cylAt(2.2, 2.2, 8, 0, 32, 0, new THREE.Color(0x5a6070), 10));
    const base = new THREE.Mesh(merged(parts), VCOL()); base.material.userData.own = true; base.castShadow = true;
    const dish = new THREE.Mesh(new THREE.SphereGeometry(22, 24, 10, 0, TAU, 0, 0.75), MStd({ color: 0xeef1f5, roughness: 0.35, metalness: 0.3, side: THREE.DoubleSide }));
    dish.material.userData.own = true; dish.castShadow = true;
    dish.rotation.x = Math.PI; dish.position.y = 22;
    const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 18, 6), MStd({ color: 0x9aa0aa }));
    feed.material.userData.own = true; feed.position.y = 9;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.6, 0.4) }));
    tip.material.userData.own = true; tip.position.y = 0;
    const head = new THREE.Group(); head.add(dish, feed, tip); head.position.y = 38; head.rotation.x = -0.7;
    const yawG = new THREE.Group(); yawG.add(head);
    const g = new THREE.Group(); g.add(base, yawG); g.position.set(o.x, 0, o.y);
    group.add(g);
    const ph = o.yaw || 0;
    this.anim.push(t => { yawG.rotation.y = ph + t * 0.25; tip.visible = Math.floor(t * 2 + ph) % 2 === 0; });
  },
  rocketGeo(h) {
    const parts = [], wh = new THREE.Color(0xf2f3f5), rd = new THREE.Color(0xda2a1d), dk = new THREE.Color(0x2b2f3a);
    parts.push(cylAt(h * 0.07, h * 0.07, h * 0.62, 0, h * 0.37, 0, wh, 20));
    for (const y of [0.22, 0.5]) parts.push(cylAt(h * 0.071, h * 0.071, h * 0.04, 0, h * y, 0, rd, 20));
    const nose = new THREE.ConeGeometry(h * 0.07, h * 0.22, 20); nose.translate(0, h * 0.79, 0); parts.push(tint(nose, rd));
    const bell = new THREE.CylinderGeometry(h * 0.04, h * 0.065, h * 0.07, 16, 1, true); bell.translate(0, h * 0.035, 0); parts.push(tint(bell, dk));
    for (let k = 0; k < 4; k++) {
      const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(h * 0.1, -h * 0.04); s.lineTo(h * 0.1, h * 0.06); s.lineTo(0, h * 0.18); s.closePath();
      const fg = new THREE.ExtrudeGeometry(s, { depth: h * 0.012, bevelEnabled: false }); fg.translate(h * 0.065, h * 0.08, -h * 0.006); fg.rotateY(k * Math.PI / 2);
      parts.push(tint(fg, rd));
    }
    parts.push(cylAt(h * 0.072, h * 0.072, h * 0.06, 0, h * 0.62, 0, dk, 20));
    return merged(parts);
  },
  rocket(o, group, h) {
    const m = new THREE.Mesh(this.rocketGeo(h), VCOL()); m.material.userData.own = true; m.castShadow = true;
    m.position.set(o.x, 4, o.y);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.16, h * 0.18, 4, 16), MStd({ color: 0x3a3f50, roughness: 0.6, metalness: 0.5 }));
    pad.material.userData.own = true; pad.position.set(o.x, 2, o.y); pad.receiveShadow = true;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: Tex.soft(), color: new THREE.Color(3, 1.4, 0.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glow.material.userData.own = true; glow.scale.setScalar(h * 0.25); glow.position.set(o.x, 5, o.y);
    group.add(m, pad, glow);
    this.anim.push(t => { glow.material.opacity = 0.6 + 0.4 * Math.sin(t * 13 + o.x); });
  },
  launch(o, group) {
    this.rocket(o, group, 250);
    const parts = [], st = new THREE.Color(0xb43a2a);
    const tx = o.x + 34;
    for (const [x, z] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) parts.push(cylAt(1, 1, 220, x, 110, z, st, 6));
    for (let y = 14; y < 220; y += 16) { parts.push(boxAt(13, 1, 1, 0, y, -6, st)); parts.push(boxAt(13, 1, 1, 0, y, 6, st)); parts.push(boxAt(1, 1, 13, -6, y, 0, st)); parts.push(boxAt(1, 1, 13, 6, y, 0, st)); }
    for (const y of [120, 170]) parts.push(boxAt(24, 2, 4, -14, y, 0, new THREE.Color(0x8a8f99)));
    const m = new THREE.Mesh(merged(parts), VCOL()); m.material.userData.own = true; m.castShadow = true;
    m.position.set(tx, 0, o.y); group.add(m);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(2, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.4, 0.3) }));
    beacon.material.userData.own = true; beacon.position.set(tx, 224, o.y); group.add(beacon);
    this.anim.push(t => { beacon.visible = Math.floor(t * 1.5) % 2 === 0; });
  },
  station(o, group) {
    const W = o.w, D = o.d, parts = [];
    parts.push(boxAt(W, 22, D, 0, 11, 0, new THREE.Color(0xd9dde6)));
    parts.push(boxAt(W * 0.6, 14, D * 0.7, -W * 0.12, 29, -4, new THREE.Color(0xc4c9d4)));
    parts.push(cylAt(10, 10, 30, W * 0.36, 37, -6, new THREE.Color(0xe8ebf0), 16));
    for (let k = 0; k < 6; k++) parts.push(cylAt(0.6, 0.6, 26, -W / 2 + 30 + k * 12, 48, -10, new THREE.Color(0x9aa3b5), 5));
    const m = new THREE.Mesh(merged(parts), VCOL()); m.material.userData.own = true; m.castShadow = true; m.receiveShadow = true;
    m.position.set(o.x, 0, o.y); group.add(m);
    // glowing window band facing the track (+z)
    const wm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.6, 2.4) }); wm.userData.own = true;
    const win = new THREE.Mesh(new THREE.PlaneGeometry(W - 20, 5), wm); win.position.set(o.x, 13, o.y + D / 2 + 0.1); group.add(win);
    const win2 = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.55, 4), wm); win2.position.set(o.x - W * 0.12, 30, o.y - 4 + D * 0.35 + 0.1); group.add(win2);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.5, 12), new THREE.MeshBasicMaterial({ map: Tex.banner('NOVA BASE · 우주 기지', '#140c2c', '#7fe6ff'), color: new THREE.Color(1.8, 1.8, 1.8) }));
    sign.material.userData.own = true; sign.position.set(o.x - W * 0.12, 44, o.y - 4 + D * 0.35 + 0.2); group.add(sign);
  },
  crystalGeo(v) {
    const rng = makeRng(700 + v), parts = [];
    const k = 3 + v * 2;
    for (let i = 0; i < k; i++) {
      const h = 14 + rng() * 22, r = 2.5 + rng() * 2.5;
      const c = new THREE.OctahedronGeometry(r, 0); c.scale(1, h / r / 2, 1);
      c.rotateZ((rng() - 0.5) * 0.9); c.rotateX((rng() - 0.5) * 0.9); c.translate((rng() - 0.5) * 10, h * 0.35, (rng() - 0.5) * 10);
      parts.push(tint(c, new THREE.Color(1, 1, 1), 0.3, rng));
    }
    return merged(parts);
  },
  rockGeo(v) {
    const rng = makeRng(800 + v);
    const g = new THREE.IcosahedronGeometry(12, 2);
    const p = g.attributes.position, n1 = periodicNoise(8, rng);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = 0.75 + 0.5 * n1(x * 0.2 + 4, z * 0.2 + y * 0.1 + 4);
      p.setXYZ(i, x * d * (1 + v * 0.15), Math.max(-2, y * d * 0.6), z * d);
    }
    g.computeVertexNormals();
    return tint(g, new THREE.Color(0x8d909a), 0.2, rng);
  },
  instanced(list, geoFn, mat, group, shadow) {
    const byV = {};
    for (const o of list) (byV[o.v] = byV[o.v] || []).push(o);
    const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (const v in byV) {
      const arr = byV[v], im = new THREE.InstancedMesh(geoFn(+v), mat, arr.length);
      arr.forEach((o, i) => { q.setFromAxisAngle(up, o.yaw || 0); mt.compose(new THREE.Vector3(o.x, 0, o.y), q, new THREE.Vector3(o.sc || 1, o.sc || 1, o.sc || 1)); im.setMatrixAt(i, mt); });
      im.castShadow = !!shadow; im.receiveShadow = true;
      group.add(im);
    }
  },
  // ---------- build all ----------
  *build(space, group) {
    this.anim.length = 0;
    this.U = World3.U;
    this.U.uCheer = this.U.uCheer || { value: 0 };
    this.lamps = null;
    const rng = makeRng(TrackDef.seed + 9);
    const P0 = Track.pts[0];
    this.gantry(P0, group, space);
    const byKind = {};
    for (const o of World.statics) { if (o.hidden) continue; (byKind[o.kind] = byKind[o.kind] || []).push(o); }
    if (!space) {
      for (const o of byKind.stand || []) this.grandstand(o, group, rng);
      for (const o of byKind.pits || []) this.pits(o, group, rng);
      for (const o of byKind.tower || []) this.tower(o, group);
      yield 0.76;
      for (const o of byKind.house || []) this.house(o, group);
      for (const o of byKind.board || []) this.board(o, group, false);
      this.flags(group);
      const tyre = MStd({ vertexColors: true, roughness: 0.85 }); tyre.userData.own = true;
      this.instanced(byKind.tires || [], () => this.tyreStackGeo(4), tyre, group, true);
      yield 0.82;
      this.plantTrees([].concat(byKind.tree || [], byKind.pine || [], byKind.bush || []), group, true);
      yield 0.9;
      this.forestRing(group, rng);
    } else {
      for (const o of byKind.station || []) this.station(o, group);
      for (const o of byKind.launch || []) this.launch(o, group);
      for (const o of byKind.dome || []) this.dome(o, group);
      for (const o of byKind.antenna || []) this.antenna(o, group);
      for (const o of byKind.rocket || []) this.rocket(o, group, 150);
      for (const o of byKind.neon || []) this.board(o, group, true);
      yield 0.8;
      const pm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.4, 3.2) }); pm.userData.own = true;
      const postG = mergeGeometries([new THREE.CylinderGeometry(1.4, 1.4, 22, 8).translate(0, 11, 0), new THREE.SphereGeometry(2.4, 10, 8).translate(0, 23, 0)].map(g => { g.deleteAttribute('uv'); return g; }));
      this.instanced(byKind.post || [], () => postG, pm, group, false);
      const cm = MPhys({ vertexColors: true, color: 0x7ff0ff, emissive: 0x2a9fd0, emissiveIntensity: 1.4, roughness: 0.1, transparent: true, opacity: 0.85, clearcoat: 1 }); cm.userData.own = true;
      const cm2 = cm.clone(); cm2.color.set(0xd98cff); cm2.emissive.set(0x9a3fd8); cm2.userData.own = true;
      const cry = byKind.crystal || [];
      this.instanced(cry.filter((o, i) => i % 2 === 0), v => this.crystalGeo(v), cm, group, false);
      this.instanced(cry.filter((o, i) => i % 2 === 1), v => this.crystalGeo(v), cm2, group, false);
      const rm = MStd({ vertexColors: true, roughness: 0.95 }); rm.userData.own = true;
      this.instanced(byKind.rock || [], v => this.rockGeo(v), rm, group, true);
      yield 0.88;
      // astronauts are bricks too
      const astro = byKind.astro || [];
      if (astro.length) {
        const def = { build: buildAstronaut };
        Vox.rec3d = true; let m; try { m = def.build(); } finally { Vox.rec3d = false; }
        const mesh = meshVoxels(m), M = BrickMats.get();
        for (const o of astro) {
          const g = new THREE.Group();
          const b = new THREE.Mesh(mesh.opaque, M.brick); b.castShadow = true; g.add(b);
          if (mesh.trans) g.add(new THREE.Mesh(mesh.trans, M.glass));
          g.scale.setScalar(2.2);
          g.position.set(o.x, 0, o.y); g.rotation.y = -(o.yaw || 0);
          group.add(g);
          const ph = o.x * 0.1;
          this.anim.push(t => { g.position.y = Math.abs(Math.sin(t * 1.6 + ph)) * 6; g.rotation.z = Math.sin(t * 1.6 + ph) * 0.15; });
        }
      }
      // big rocks on the rim beyond the barrier
      const big = [];
      for (let n = 0; n < 400 && big.length < 160; n++) {
        const x = -900 + rng() * (MW + 1800), z = -900 + rng() * (MH + 1800);
        if (x > -40 && z > -40 && x < MW + 40 && z < MH + 40) continue;
        big.push({ x, y: z, v: n % 3, sc: 2 + rng() * 5, yaw: rng() * TAU });
      }
      const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      for (let v = 0; v < 3; v++) {
        const arr = big.filter(o => o.v === v), im = new THREE.InstancedMesh(this.rockGeo(v), rm, arr.length);
        arr.forEach((o, i) => { q.setFromAxisAngle(up, o.yaw); mt.compose(new THREE.Vector3(o.x, World3.heightAt(o.x, o.y, true) - 4, o.y), q, new THREE.Vector3(o.sc, o.sc, o.sc)); im.setMatrixAt(i, mt); });
        group.add(im);
      }
    }
  },
  update(t, dt) {
    for (const f of this.anim) f(t, dt);
    if (this.U && this.U.uCheer) this.U.uCheer.value = Math.max(0, this.U.uCheer.value - dt * 0.5);
  }
};

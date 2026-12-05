// ============================================================
//  3D world: sky + light, terrain with water / void, road with
//  painted markings, curbs, walls, bridge, ramp, pads, coins
// ============================================================
const OUT_RING = [-2800, -2100, -1550, -1150, -840, -600, -420, -280, -170, -90, -36];
function axisCoords(M, step) {
  const a = OUT_RING.slice();
  for (let x = 0; x <= M; x += step) a.push(x);
  if (a[a.length - 1] !== M) a.push(M);
  for (let k = OUT_RING.length - 1; k >= 0; k--) a.push(M - OUT_RING[k]);
  return a;
}
function sstep(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

const World3 = {
  group: null, sun: null, anim: [], U: {}, ready: false, theme: '',
  sunDir: new THREE.Vector3(-0.55, 0.5, 0.62).normalize(),
  clear() {
    const sc = GFX.scene;
    if (this.group) {
      this.group.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.userData.own) for (const k in m) if (m[k] && m[k].isTexture && m[k].userData.own) m[k].dispose(); m.dispose(); });
      });
      sc.remove(this.group);
    }
    if (this.envRT) { this.envRT.dispose(); this.envRT = null; }
    this.group = new THREE.Group(); this.group.name = 'world';
    sc.add(this.group);
    this.anim.length = 0;
    this.ready = false;
  },
  add(o) { this.group.add(o); return o; },
  // ---------- whole build, as a generator so the loading bar moves ----------
  *build() {
    const space = TrackDef.theme === 'space';
    this.theme = TrackDef.theme;
    this.clear();
    this.U = { uTime: { value: 0 } };
    this.setupLights(space); yield 0.05;
    this.buildSky(space); yield 0.15;
    this.buildWaterMask(); yield 0.25;
    this.buildTerrain(space); yield 0.4;
    this.buildRoad(space); yield 0.5;
    this.buildCurbs(space); yield 0.55;
    this.buildWalls(space); yield 0.62;
    this.buildBridge(space); this.buildRamp(space); this.buildPads(space); this.buildCoins(space); yield 0.7;
    yield* Scenery.build(space, this.group);
    this.ready = true;
    yield 1;
  },
  // ---------- light / sky ----------
  setupLights(space) {
    const sc = GFX.scene;
    this.sunDir = space ? new THREE.Vector3(0.62, 0.42, -0.66).normalize() : new THREE.Vector3(-0.55, 0.47, 0.69).normalize();
    const sun = this.sun = new THREE.DirectionalLight(space ? 0xf4f6ff : 0xfff0dc, space ? 3.6 : 3.4);
    sun.castShadow = !GFX.lite;
    sun.shadow.camera.near = 10; sun.shadow.camera.far = 3200;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.5;
    this.add(sun); this.add(sun.target);
    this.applyShadowQuality();
    // light mode has no sky reflections, so the sky light does the fill instead
    const hemi = new THREE.HemisphereLight(space ? 0x6070b0 : 0xbcd6ff, space ? 0x2a2630 : 0x5b6a3c, (space ? 0.35 : 0.55) + (GFX.lite ? (space ? 0.7 : 1.0) : 0));
    this.add(hemi);
    if (space) {
      sc.fog = new THREE.FogExp2(0x0b0d1c, 0.00007);
      sc.background = new THREE.Color(0x020309);
    } else {
      sc.fog = new THREE.FogExp2(0xb9cde2, 0.000105);
      sc.background = new THREE.Color(0x9fc2e8);
    }
  },
  applyShadowQuality() {
    const s = this.sun; if (!s) return;
    if (GFX.lite) { s.castShadow = false; return; }
    const q = GFX.q, size = q >= 2 ? 2048 : 1024, ext = q >= 2 ? 300 : 230;
    if (s.shadow.map && s.shadow.mapSize.x !== size) { s.shadow.map.dispose(); s.shadow.map = null; }
    s.shadow.mapSize.set(size, size);
    const c = s.shadow.camera; c.left = -ext; c.right = ext; c.top = ext; c.bottom = -ext; c.updateProjectionMatrix();
    s.castShadow = q >= 1 || !GFX.mobile;
    GFX.r.shadowMap.type = q >= 1 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.shadowExt = ext;
  },
  buildSky(space) {
    const r = GFX.r;
    if (GFX.lite) { this.buildSkyLite(space); return; }
    if (!space) {
      const sky = new Sky();
      sky.scale.setScalar(30000);
      const u = sky.material.uniforms;
      u.turbidity.value = 3.2; u.rayleigh.value = 1.25; u.mieCoefficient.value = 0.0042; u.mieDirectionalG.value = 0.86;
      u.sunPosition.value.copy(this.sunDir);
      sky.material.fragmentShader = sky.material.fragmentShader.replace('gl_FragColor = vec4( retColor, 1.0 );', 'gl_FragColor = vec4( retColor * 0.62, 1.0 );');
      sky.material.fog = false;
      this.add(sky);
      // reflections + ambient from the same sky
      const envScene = new THREE.Scene();
      const sky2 = new Sky(); sky2.scale.setScalar(1000); Object.assign(sky2.material.uniforms.sunPosition.value, this.sunDir);
      for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) sky2.material.uniforms[k].value = u[k].value;
      sky2.material.fragmentShader = sky.material.fragmentShader;
      envScene.add(sky2);
      // a warm ground bounce for the lower hemisphere
      const gnd = new THREE.Mesh(new THREE.CircleGeometry(95, 24), new THREE.MeshBasicMaterial({ color: 0x5f7a46 }));
      gnd.rotation.x = -Math.PI / 2; gnd.position.y = -8; envScene.add(gnd);
      this.envRT = GFX.pmrem.fromScene(envScene, 0.02);
      GFX.scene.environment = this.envRT.texture;
      GFX.scene.environmentIntensity = 0.75;
      sky2.geometry.dispose(); sky2.material.dispose(); gnd.geometry.dispose(); gnd.material.dispose();
      this.buildClouds(2);
      this.buildMountains();
    } else {
      this.buildSpaceEnv();
      Scenery.spaceSky(this.group, this.sunDir);
    }
  },
  buildClouds(layers) {
    for (let k = 0; k < layers; k++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { tC: { value: Tex.clouds(k) }, uTime: this.U.uTime, uSun: { value: this.sunDir }, uK: { value: k } },
        vertexShader: 'varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform sampler2D tC; uniform float uTime; uniform vec3 uSun; uniform float uK; varying vec3 vW; varying vec2 vUv;
          void main(){
            vec2 uv = vUv * (3.0 + uK * 2.0) + vec2(uTime * (0.0016 + uK * 0.001), uTime * 0.0007);
            float a = texture2D(tC, uv).a;
            float a2 = texture2D(tC, uv * 2.7 + 0.37).a;
            a = clamp(a * 1.15 - a2 * 0.25, 0.0, 1.0);
            float d = length(vW.xz - cameraPosition.xz);
            float fade = smoothstep(26000.0, 7000.0, d);
            vec3 lit = vec3(1.25, 1.18, 1.08), shade = vec3(0.62, 0.68, 0.8);
            vec3 c = mix(lit, shade, smoothstep(0.35, 1.0, a2) * 0.6);
            gl_FragColor = vec4(c * (0.8 - uK * 0.12), a * fade * (0.85 - uK * 0.25));
          }`,
        transparent: true, depthWrite: false, fog: false
      });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), mat);
      pl.rotation.x = Math.PI / 2; pl.position.set(MW / 2, 2600 + k * 900, MH / 2);
      pl.renderOrder = -5 + k;
      this.add(pl);
    }
  },
  // studio-like env for reflections in space: dark with neon strips
  buildSpaceEnv() {
    const env = new THREE.Scene();
    env.background = new THREE.Color(0x05060e);
    const strip = (col, x, y, z, w, h, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.y = ry; env.add(m); };
    strip(new THREE.Color(2.5, 2.5, 3), 0, 60, -80, 160, 30, 0);
    strip(new THREE.Color(0.2, 1.6, 2.4), -90, 20, 0, 160, 10, Math.PI / 2);
    strip(new THREE.Color(1.8, 0.4, 2.2), 90, 25, 0, 160, 10, -Math.PI / 2);
    strip(new THREE.Color(1.2, 1.2, 1.6), 0, 30, 90, 200, 20, 0);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: 0x15161d })); fl.rotation.x = -Math.PI / 2; fl.position.y = -10; env.add(fl);
    this.envRT = GFX.pmrem.fromScene(env, 0.03);
    GFX.scene.environment = this.envRT.texture;
    GFX.scene.environmentIntensity = 0.9;
    env.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  },
  // light mode: a vertex-coloured dome and a soft sun instead of the scattering sky shader
  buildSkyLite(space) {
    if (space) { Scenery.spaceSky(this.group, this.sunDir); return; }
    // inside the far plane; drawn first without depth so everything else covers it
    const R = 12000, g = new THREE.SphereGeometry(R, 24, 12), pa = g.attributes.position, cols = new Float32Array(pa.count * 3);
    const top = new THREE.Color(0x3f82dc), mid = new THREE.Color(0x86b6ec), hor = new THREE.Color(0xb9cde2), c = new THREE.Color();
    for (let i = 0; i < pa.count; i++) {
      const e = pa.getY(i) / R;
      if (e > 0.25) c.copy(mid).lerp(top, clamp((e - 0.25) / 0.75, 0, 1));
      else c.copy(hor).lerp(mid, clamp(e / 0.25, 0, 1));
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const dome = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    dome.renderOrder = -10; dome.frustumCulled = false;
    // follow the camera (matrices are refreshed here because this runs after the scene update)
    dome.onBeforeRender = (rr, sc, cam) => { dome.position.copy(cam.position); dome.updateMatrixWorld(); };
    this.add(dome);
    const sunM = new THREE.SpriteMaterial({ map: Tex.soft(), color: new THREE.Color(1.6, 1.4, 1.0), blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const sun = new THREE.Sprite(sunM); sun.scale.setScalar(1900); sun.renderOrder = -9; sun.frustumCulled = false;
    sun.onBeforeRender = (rr, sc, cam) => { sun.position.copy(cam.position).addScaledVector(this.sunDir, 11000); sun.updateMatrixWorld(); };
    this.add(sun);
    this.buildClouds(1);
    this.buildMountains();
  },
  buildMountains() {
    const rng = makeRng(77), seg = 160, rows = 6;
    const pos = [], col = [], idx = [];
    const cx = MW / 2, cz = MH / 2;
    const n1 = periodicNoise(16, rng), n2 = periodicNoise(48, rng);
    for (let r = 0; r <= rows; r++) for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * TAU, f = r / rows;
      const rad = 8200 + f * 2600;
      const hn = n1((i / seg) * 16, 0.5) * 0.7 + n2((i / seg) * 48, 0.5) * 0.3;
      let h = r === 0 ? -200 : (Math.sin(f * Math.PI) ** 0.8) * (700 + 1700 * hn * hn) * (r === rows ? 0.2 : 1);
      pos.push(cx + Math.cos(a) * rad, h, cz + Math.sin(a) * rad);
      const snow = h > 1300 ? 1 : 0;
      const c = snow ? [0.92, 0.94, 0.98] : h > 700 ? [0.42, 0.45, 0.5] : [0.24, 0.36, 0.25];
      col.push(...c);
    }
    for (let r = 0; r < rows; r++) for (let i = 0; i < seg; i++) {
      const a = r * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, MStd({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide }));
    this.add(m);
  },
  // ---------- water / void mask (blurred, 8px grid) ----------
  buildWaterMask() {
    const G = 8, gw = MW / G + 1, gh = MH / G + 1, f = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      let n = 0, t = 0;
      for (let dy = -10; dy <= 10; dy += 4) for (let dx = -10; dx <= 10; dx += 4) {
        const s = Track.surfAt(i * G + dx, j * G + dy);
        t++;
        if (s === SURF.WATER || s === SURF.BRIDGE || (s === SURF.WALL && Track.wallKind[((j * G + dy) | 0) * MW + ((i * G + dx) | 0)] === 3)) n++;
      }
      f[j * gw + i] = n / t;
    }
    this.wm = { f, gw, gh, G };
  },
  waterAt(x, y) {
    const W = this.wm; if (!W) return 0;
    if (x < 0 || y < 0 || x > MW || y > MH) return 0;
    const u = x / W.G, v = y / W.G, i = Math.min(W.gw - 2, Math.floor(u)), j = Math.min(W.gh - 2, Math.floor(v)), fu = u - i, fv = v - j;
    const F = W.f, b = j * W.gw + i;
    return lerp(lerp(F[b], F[b + 1], fu), lerp(F[b + W.gw], F[b + W.gw + 1], fu), fv);
  },
  heightAt(x, z, space) {
    const inside = x >= 0 && z >= 0 && x <= MW && z <= MH;
    if (inside) {
      const w = this.waterAt(x, z);
      if (space) return w > 0.5 ? -420 : -14 * sstep(0.2, 0.5, w);
      return -10 * sstep(0.18, 0.85, w);
    }
    const dx = Math.max(0, -x, x - MW), dz = Math.max(0, -z, z - MH), d = Math.hypot(dx, dz);
    const n = this.hillN(x, z);
    if (space) return sstep(30, 900, d) * (90 + 420 * n) + sstep(0, 120, d) * 18;
    return sstep(40, 1300, d) * (110 + 520 * n * n) + sstep(0, 160, d) * 14;
  },
  hillN(x, z) {
    if (!this._hn) { const r = makeRng(91); this._hn = [periodicNoise(32, r), periodicNoise(32, r)]; }
    return this._hn[0](x / 900 + 50, z / 900 + 50) * 0.7 + this._hn[1](x / 300 + 10, z / 300 + 10) * 0.3;
  },
  // ---------- terrain ----------
  buildTerrain(space) {
    const xs = axisCoords(MW, 16), zs = axisCoords(MH, 16), nx = xs.length, nz = zs.length;
    const pos = new Float32Array(nx * nz * 3);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = (j * nx + i) * 3, x = xs[i], z = zs[j];
      pos[k] = x; pos[k + 1] = this.heightAt(x, z, space); pos[k + 2] = z;
    }
    const idx = [];
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      // the void is a real hole: skip cells that are entirely deep
      if (space && pos[a * 3 + 1] < -300 && pos[b * 3 + 1] < -300 && pos[c * 3 + 1] < -300 && pos[d * 3 + 1] < -300) continue;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // splat: r = sand / dust, g = dark verge, b = water bed / void wall
    const SW = 512, SH = 384, sp = new Uint8Array(SW * SH * 4);
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
      const s = Track.surfAt(x * 4 + 2, y * 4 + 2), q = (y * SW + x) * 4;
      sp[q] = s === SURF.SAND ? 255 : 0;
      sp[q + 2] = s === SURF.WATER || s === SURF.BRIDGE ? 255 : 0;
      sp[q + 3] = 255;
    }
    // soft verge along the road edge
    for (let pi = 0; pi < Track.N; pi++) {
      const p = Track.pts[pi], cw = Track.corner[pi] ? 1 : 0.55;
      for (const sd of [-1, 1]) for (let l = RH + 1; l < RH + 26; l += 3) {
        const lat = sd * l, xi = ((p.x - Math.sin(p.a) * lat) / 4) | 0, yi = ((p.y + Math.cos(p.a) * lat) / 4) | 0;
        if (xi < 0 || yi < 0 || xi >= SW || yi >= SH) continue;
        const q = (yi * SW + xi) * 4;
        sp[q + 1] = Math.max(sp[q + 1], 255 * (1 - (l - RH) / 26) * cw);
      }
    }
    const blur = (src) => {
      const out = new Uint8Array(src.length);
      for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) for (let c = 0; c < 3; c++) {
        let t = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= SW || yy >= SH) continue; t += src[(yy * SW + xx) * 4 + c]; n++; }
        out[(y * SW + x) * 4 + c] = t / n;
      }
      for (let i = 3; i < out.length; i += 4) out[i] = 255;
      return out;
    };
    const spl = new THREE.DataTexture(blur(blur(sp)), SW, SH, THREE.RGBAFormat);
    spl.magFilter = THREE.LinearFilter; spl.minFilter = THREE.LinearFilter; spl.needsUpdate = true; spl.userData.own = true;
    const U = Object.assign(this.U, {
      tSplat: { value: spl }, tGrass: { value: space ? Tex.moon() : Tex.grass() }, tSand: { value: Tex.sand() }, tDirt: { value: Tex.dirt() },
      tMacro: { value: Tex.macro() }, uSpace: { value: space ? 1 : 0 }, uWorld: { value: new THREE.Vector2(MW, MH) }
    });
    if (GFX.lite) {
      const gc = texAvg(U.tGrass.value);
      U.uSandC = { value: texAvg(U.tSand.value) }; U.uDirtC = { value: texAvg(U.tDirt.value) }; U.uGrassL = { value: (gc.r + gc.g + gc.b) / 3 };
    }
    const mat = MStd({ color: 0xffffff, roughness: 0.96, metalness: 0 });
    mat.userData.own = true;
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec3 vWN; uniform sampler2D tSplat, tGrass, tSand, tDirt, tMacro; uniform float uSpace; uniform vec2 uWorld; uniform float uTime;${GFX.lite ? ' uniform vec3 uSandC, uDirtC; uniform float uGrassL;' : ''}`)
        .replace('#include <map_fragment>', `
          vec2 suv = vW.xz / uWorld;
          float inside = step(0.0, suv.x) * step(suv.x, 1.0) * step(0.0, suv.y) * step(suv.y, 1.0);
          vec4 sp = inside > 0.5 ? texture2D(tSplat, suv) : vec4(0.0);
          ${GFX.lite ? `// light mode: 3 texture reads instead of 7
          float mac = texture2D(tMacro, vW.xz / 1100.0).r;
          vec3 g = texture2D(tGrass, vW.xz / 34.0).rgb;
          float mac2 = clamp(0.5 + (dot(g, vec3(0.3333)) - uGrassL) * 4.0, 0.0, 1.0);
          vec3 base = g * (0.78 + 0.44 * mac);` : `float mac = texture2D(tMacro, vW.xz / 1100.0).r, mac2 = texture2D(tMacro, vW.xz / 173.0).r;
          vec3 g = texture2D(tGrass, vW.xz / 64.0).rgb, g2 = texture2D(tGrass, vW.xz / 19.0).rgb;
          vec3 base = mix(g, g2, 0.45) * (0.78 + 0.44 * mac) * (0.9 + 0.2 * mac2);`}
          if (uSpace < 0.5) {
            float stripe = step(0.5, fract((vW.x * 0.8 + vW.z * 0.6) / 70.0));
            base *= 1.0 + inside * (stripe - 0.5) * 0.1;
            base = mix(base, base * vec3(0.78, 0.72, 0.5), sp.g * 0.6);
            vec3 sand = ${GFX.lite ? 'uSandC' : 'texture2D(tSand, vW.xz / 36.0).rgb'} * (0.9 + 0.2 * mac2);
            base = mix(base, sand, sp.r);
            float bed = smoothstep(-0.6, -3.5, vW.y);
            base = mix(base, ${GFX.lite ? 'uDirtC' : 'texture2D(tDirt, vW.xz / 40.0).rgb'} * vec3(0.6, 0.55, 0.45), bed);
            // rock on the steep outer hills
            float steep = 1.0 - smoothstep(0.62, 0.86, vWN.y);
            base = mix(base, vec3(0.32, 0.31, 0.3) * (0.7 + 0.5 * mac2), steep * (1.0 - inside));
          } else {
            base = mix(base, base * 0.62, sp.r);
            float wall = smoothstep(-2.0, -30.0, vW.y);
            base = mix(base, vec3(0.05, 0.055, 0.08), wall);
          }
          diffuseColor.rgb *= base;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (uSpace > 0.5) {
            float rim = smoothstep(-26.0, -4.0, vW.y) * (1.0 - smoothstep(-4.0, -0.5, vW.y));
            float deep = smoothstep(-60.0, -400.0, vW.y);
            totalEmissiveRadiance += vec3(0.25, 1.4, 2.2) * rim * (0.8 + 0.2 * sin(uTime * 3.0 + vW.x * 0.05)) + vec3(0.25, 0.1, 0.5) * deep;
          }`);
    };
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    this.add(m);
    this.terrain = m;
    if (!space) {
      const wn = Tex.waterN();
      const wm = MStd({ color: 0x1f5672, roughness: 0.05, metalness: 0.15, normalMap: wn, normalScale: new THREE.Vector2(0.45, 0.45), transparent: true, opacity: 0.88, envMapIntensity: 1.4 });
      wm.userData.own = true;
      const wg = new THREE.PlaneGeometry(MW, MH); wg.rotateX(-Math.PI / 2); wg.translate(MW / 2, -2.6, MH / 2);
      const wa = wg.attributes.uv; for (let i = 0; i < wa.count; i++) wa.setXY(i, wa.getX(i) * 34, wa.getY(i) * 26);
      const water = new THREE.Mesh(wg, wm);
      water.receiveShadow = true;
      this.add(water);
      this.anim.push(t => { wn.offset.set(t * 0.012, t * 0.007); });
    }
  },
  // ---------- road ----------
  roadMaterial(space, glass) {
    const U = this.U;
    U.tAsph = { value: space ? Tex.panel() : Tex.asphalt() };
    U.uL = { value: Track.L }; U.uRH = { value: RH };
    const mat = glass
      ? MPhys({ color: 0x9fe8ff, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.38, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide })
      : MStd({ color: 0xffffff, roughness: 0.82, metalness: space ? 0.35 : 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    mat.userData.own = true;
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTr; varying vec3 vTr; varying vec3 vW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTr = aTr; vW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vTr; varying vec3 vW; uniform sampler2D tAsph, tMacro; uniform float uL, uRH, uSpace, uTime;
        float box(float x, float a, float b, float fw) { return smoothstep(a - fw, a + fw, x) - smoothstep(b - fw, b + fw, x); }`)
        .replace('#include <map_fragment>', `
          float lat = vTr.y, s = vTr.x, ss = s < uL * 0.5 ? s : s - uL;
          float fl = fwidth(lat), fs = fwidth(s);
          ${GFX.lite ? 'float a1 = texture2D(tAsph, vW.xz / 20.0).r, a2 = a1, mac = 0.5;' : `float a1 = texture2D(tAsph, vW.xz / 44.0).r, a2 = texture2D(tAsph, vW.xz / 12.0).r;
          float mac = texture2D(tMacro, vW.xz / 520.0).r;`}
          vec3 col;
          ${glass ? 'col = vec3(1.0);' : `
          if (uSpace < 0.5) col = vec3(0.1, 0.102, 0.11) * (0.55 + 0.9 * mix(a1, a2, 0.45)) * (0.8 + 0.4 * mac);
          else col = vec3(0.16, 0.18, 0.26) * (0.6 + 0.8 * a1) * (0.85 + 0.3 * mac);
          float rub = exp(-pow((lat - vTr.z) / 8.5, 2.0));
          col *= 1.0 - 0.32 * rub;`}
          float edge = box(abs(lat), uRH - 4.8, uRH - 1.8, fl);
          float paint = edge;
          vec3 pc = vec3(0.8);
          // start / finish checkers
          if (abs(ss) < 6.0) { float c = mod(floor((ss + 6.0) / 4.0) + floor((lat + uRH) / 4.0), 2.0); paint = 1.0; pc = c > 0.5 ? vec3(0.02) : vec3(0.82); }
          // grid boxes behind the line
          if (ss < -8.0 && ss > -172.0) for (int g = 0; g < 6; g++) {
            float sg = -26.0 - 26.0 * float(g), lg = mod(float(g), 2.0) > 0.5 ? 16.0 : -16.0;
            float ds = ss - sg, dl = lat - lg;
            float front = box(ds, 12.0, 13.6, fs) * box(dl, -11.0, 11.0, fl);
            float side = box(ds, 3.0, 13.6, fs) * (box(dl, -11.0, -9.4, fl) + box(dl, 9.4, 11.0, fl));
            paint = max(paint, max(front, side));
          }
          col = mix(col, pc, clamp(paint, 0.0, 1.0));
          diffuseColor.rgb *= col;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.55, clamp(paint, 0.0, 1.0));')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (uSpace > 0.5) totalEmissiveRadiance += vec3(0.2, 1.7, 2.6) * edge * (0.85 + 0.15 * sin(uTime * 4.0 - s * 0.05))${glass ? ' + vec3(0.1, 0.5, 0.7) * box(fract(s / 16.0), 0.0, 0.06, fs / 16.0)' : ''};`);
    };
    return mat;
  },
  ribbon(i0, i1, lat0, lat1, y0, y1, extra) {
    // builds a strip along the centreline points i0..i1 (inclusive, may wrap)
    const N = Track.N, P = Track.pts, RL = Track.rl;
    const pos = [], tr = [], idx = [];
    let n = 0;
    for (let k = i0; k <= i1; k++) {
      const i = ((k % N) + N) % N, p = P[i];
      const s = k >= N ? Track.L + p.s : k < 0 ? p.s - Track.L : p.s;
      const nx = -Math.sin(p.a), nz = Math.cos(p.a);
      const yy = extra ? extra(k - i0, i1 - i0, s) : 0;
      pos.push(p.x + nx * lat0, y0 + yy, p.y + nz * lat0, p.x + nx * lat1, y1 + yy, p.y + nz * lat1);
      const ro = RL ? RL[i].off : 0;
      tr.push(s, lat0, ro, s, lat1, ro);
      if (n > 0) { const a = (n - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      n++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aTr', new THREE.Float32BufferAttribute(tr, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  },
  bridgeRange() {
    // centreline index range that runs over water / void
    const N = Track.N, P = Track.pts;
    let a = -1, b = -1;
    for (let i = 0; i < N; i++) {
      const on = Track.surfAt(P[i].x, P[i].y) === SURF.BRIDGE;
      if (on && a < 0) a = i;
      if (on) b = i;
    }
    if (a < 0) return null;
    return { a: a - 2, b: b + 2 };
  },
  buildRoad(space) {
    const N = Track.N, br = this.bridgeRange();
    this.br = br;
    const mat = this.roadMaterial(space, false);
    if (space && br) {
      // the road stops at the void; a glass deck spans it
      const g = this.ribbon(br.b, br.a + N, -RH, RH, 0.06, 0.06);
      this.add(new THREE.Mesh(g, mat)).receiveShadow = true;
      const gm = this.roadMaterial(space, true);
      const gg = this.ribbon(br.a, br.b, -RH, RH, 0.0, 0.0);
      const glass = new THREE.Mesh(gg, gm); glass.renderOrder = 3;
      this.add(glass);
    } else {
      const g = this.ribbon(0, N, -RH, RH, 0.06, 0.06);
      const m = this.add(new THREE.Mesh(g, mat));
      m.receiveShadow = true;
    }
  },
  // ---------- curbs ----------
  buildCurbs(space) {
    const N = Track.N, P = Track.pts, cor = Track.corner;
    const pos = [], nor = [], tr = [], idx = [];
    const prof = [[0, 0.05, 0.3], [1.1, 0.85, 0.85], [CURB - 0.9, 0.85, 1], [CURB + 0.4, 0.02, 0.4]];
    let vb = 0;
    for (let i = 0; i < N; i++) {
      if (!cor[i] || cor[(i - 1 + N) % N]) continue;
      const run = [];
      let j = i;
      while (cor[j % N] && run.length < N) { run.push(j); j++; }
      run.push(j);
      for (const side of [-1, 1]) {
        const start = vb;
        run.forEach((k, r) => {
          const p = P[k % N], nx = -Math.sin(p.a), nz = Math.cos(p.a);
          const s = k >= N ? p.s + Track.L : p.s;
          for (const [l, h] of prof) {
            const lat = side * (RH + l);
            pos.push(p.x + nx * lat, h, p.y + nz * lat);
            nor.push(0, 1, 0);
            tr.push(s, lat, side);
            vb++;
          }
          if (r > 0) for (let c = 0; c < prof.length - 1; c++) {
            const a = start + (r - 1) * prof.length + c, b = a + 1, d = a + prof.length, e = d + 1;
            if (side > 0) idx.push(a, d, b, b, d, e); else idx.push(a, b, d, b, e, d);
          }
        });
      }
    }
    if (!idx.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aTr', new THREE.Float32BufferAttribute(tr, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const U = this.U;
    const mat = MStd({ color: 0xffffff, roughness: 0.55, metalness: 0 });
    mat.userData.own = true;
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTr; varying vec3 vTr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTr = aTr;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTr; uniform float uSpace, uTime;')
        .replace('#include <map_fragment>', `
          float fs = fwidth(vTr.x);
          float st = smoothstep(0.5 - fs / 18.0, 0.5 + fs / 18.0, abs(fract(vTr.x / 18.0) * 2.0 - 1.0));
          vec3 a = uSpace > 0.5 ? vec3(0.42, 0.08, 0.9) : vec3(0.75, 0.03, 0.02);
          vec3 b = uSpace > 0.5 ? vec3(0.85, 0.9, 1.0) : vec3(0.88, 0.88, 0.85);
          diffuseColor.rgb *= mix(a, b, st);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (uSpace > 0.5) { float st2 = step(0.5, abs(fract(vTr.x / 18.0) * 2.0 - 1.0)); totalEmissiveRadiance += mix(vec3(0.9, 0.15, 2.2), vec3(0.0), st2) * 0.6; }`);
    };
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    this.add(m);
  },
  // ---------- walls: border barrier + fence, tyre walls ----------
  buildWalls(space) {
    const rng = makeRng(5);
    // border: painted concrete blocks + catch fence (meadow) / glowing barrier (space)
    const inset = 12, H = 9;
    const pts = [[inset, inset], [MW - inset, inset], [MW - inset, MH - inset], [inset, MH - inset], [inset, inset]];
    const blocks = [];
    for (let e = 0; e < 4; e++) {
      const [x0, z0] = pts[e], [x1, z1] = pts[e + 1], len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 24);
      for (let k = 0; k < n; k++) blocks.push({ x: lerp(x0, x1, (k + 0.5) / n), z: lerp(z0, z1, (k + 0.5) / n), a: Math.atan2(z1 - z0, x1 - x0), w: len / n, k });
    }
    const bg = new THREE.BoxGeometry(1, 1, 1); bg.translate(0, 0.5, 0);
    const bm = MStd({ color: 0xffffff, roughness: 0.7, metalness: space ? 0.4 : 0 });
    bm.userData.own = true;
    const im = new THREE.InstancedMesh(bg, bm, blocks.length);
    const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const cA = space ? new THREE.Color(0x2b2f45) : new THREE.Color(0xd8301c), cB = space ? new THREE.Color(0xe8b730) : new THREE.Color(0xf2f0ea);
    blocks.forEach((b, i) => {
      q.setFromAxisAngle(up, -b.a);
      mt.compose(new THREE.Vector3(b.x, 0, b.z), q, new THREE.Vector3(b.w - 0.6, H, 7));
      im.setMatrixAt(i, mt); im.setColorAt(i, b.k % 2 ? cA : cB);
    });
    im.castShadow = true; im.receiveShadow = true;
    this.add(im);
    if (!space) {
      // catch fence on posts behind the barrier
      const fenceH = 34, fpos = [], fuv = [], fidx = [];
      let vb = 0;
      for (let e = 0; e < 4; e++) {
        const [x0, z0] = pts[e], [x1, z1] = pts[e + 1], len = Math.hypot(x1 - x0, z1 - z0);
        const ox = (z1 - z0) / len * -4, oz = (x1 - x0) / len * 4;
        fpos.push(x0 + ox, H, z0 + oz, x1 + ox, H, z1 + oz, x1 + ox, H + fenceH, z1 + oz, x0 + ox, H + fenceH, z0 + oz);
        fuv.push(0, 0, len / 10, 0, len / 10, fenceH / 10, 0, fenceH / 10);
        fidx.push(vb, vb + 1, vb + 2, vb, vb + 2, vb + 3); vb += 4;
      }
      const fg = new THREE.BufferGeometry();
      fg.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(fuv, 2)); fg.setIndex(fidx); fg.computeVertexNormals();
      const fm = MStd({ map: Tex.fence(), color: 0xc8ccd2, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6 });
      fm.userData.own = true;
      this.add(new THREE.Mesh(fg, fm));
      // posts
      const posts = [];
      for (let e = 0; e < 4; e++) {
        const [x0, z0] = pts[e], [x1, z1] = pts[e + 1], len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 40);
        const ox = (z1 - z0) / len * -4, oz = (x1 - x0) / len * 4;
        for (let k = 0; k <= n; k++) posts.push([lerp(x0, x1, k / n) + ox, lerp(z0, z1, k / n) + oz]);
      }
      const pg = new THREE.CylinderGeometry(0.6, 0.6, fenceH + H, 6); pg.translate(0, (fenceH + H) / 2, 0);
      const pm = MStd({ color: 0x8b9098, metalness: 0.8, roughness: 0.4 }); pm.userData.own = true;
      const pim = new THREE.InstancedMesh(pg, pm, posts.length);
      posts.forEach(([x, z], i) => { mt.makeTranslation(x, 0, z); pim.setMatrixAt(i, mt); });
      this.add(pim);
    } else {
      // a neon strip on top of the space barrier
      const sg = new THREE.BoxGeometry(1, 1, 1);
      const sm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.2, 3.2) }); sm.userData.own = true;
      const sim = new THREE.InstancedMesh(sg, sm, 4);
      for (let e = 0; e < 4; e++) {
        const [x0, z0] = pts[e], [x1, z1] = pts[e + 1], len = Math.hypot(x1 - x0, z1 - z0);
        q.setFromAxisAngle(up, -Math.atan2(z1 - z0, x1 - x0));
        mt.compose(new THREE.Vector3((x0 + x1) / 2, H + 0.6, (z0 + z1) / 2), q, new THREE.Vector3(len, 1.2, 7.4));
        sim.setMatrixAt(e, mt);
      }
      this.add(sim);
    }
    // tyre walls along the polylines (two rows, three high)
    const tyres = [];
    for (const line of TrackDef.tireWalls) {
      for (let k = 0; k < line.length - 1; k++) {
        const [x0, z0] = line[k], [x1, z1] = line[k + 1], len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 7.5));
        const nx = -(z1 - z0) / len, nz = (x1 - x0) / len;
        for (let i = 0; i < n; i++) for (const row of [-1, 1]) {
          const t = (i + (row > 0 ? 0.5 : 0)) / n;
          tyres.push([lerp(x0, x1, t) + nx * row * 3.4, lerp(z0, z1, t) + nz * row * 3.4, (i + (row > 0 ? 1 : 0)) % 2]);
        }
      }
    }
    if (tyres.length) {
      const tg = Scenery.tyreStackGeo(3);
      const tm = MStd({ vertexColors: true, roughness: 0.85 }); tm.userData.own = true;
      const tim = new THREE.InstancedMesh(tg, tm, tyres.length);
      tyres.forEach(([x, z, c], i) => {
        q.setFromAxisAngle(up, rng() * TAU);
        mt.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(1, 1, 1));
        tim.setMatrixAt(i, mt);
        tim.setColorAt(i, space ? (c ? new THREE.Color(0xe8b730) : new THREE.Color(0x30344a)) : (c ? new THREE.Color(0xd8301c) : new THREE.Color(0xf2f2ee)));
      });
      tim.castShadow = true; tim.receiveShadow = true;
      this.add(tim);
    }
  },
  // ---------- bridge structure + railings ----------
  buildBridge(space) {
    const br = this.br; if (!br) return;
    const N = Track.N;
    const rm = MStd({ color: space ? 0x9fe8ff : 0xc9ced6, metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide }); rm.userData.own = true;
    const deckM = MStd({ color: space ? 0x203050 : 0x8a8f96, roughness: 0.8, metalness: space ? 0.6 : 0.1, side: THREE.DoubleSide }); deckM.userData.own = true;
    // side beams under the deck
    for (const side of [-1, 1]) {
      const beam = this.ribbon(br.a - 3, br.b + 3, side * (RH + 3), side * (RH + 3), 0.2, -4.5);
      this.add(new THREE.Mesh(beam, deckM));
      // railing: two rails on posts
      for (const h of [4.2, 7.4]) {
        const rail = this.ribbon(br.a - 6, br.b + 6, side * (RH + 2.2), side * (RH + 2.2), h, h + 1.6);
        const me = new THREE.Mesh(rail, rm); me.castShadow = true; this.add(me);
        const rail2 = this.ribbon(br.a - 6, br.b + 6, side * (RH + 2.4), side * (RH + 2.4), h, h + 1.6);
        this.add(new THREE.Mesh(rail2, rm));
      }
    }
    // underside
    if (!space) {
      const under = this.ribbon(br.a - 3, br.b + 3, RH + 3, -RH - 3, -4.5, -4.5);
      this.add(new THREE.Mesh(under, deckM));
    } else {
      const neon = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.4, 3.4) }); neon.userData.own = true;
      for (const side of [-1, 1]) this.add(new THREE.Mesh(this.ribbon(br.a - 6, br.b + 6, side * (RH + 0.5), side * (RH + 1.6), 0.25, 0.25), neon));
    }
    // posts / pillars
    const pg = new THREE.BoxGeometry(1.2, 9, 1.2); pg.translate(0, 4.5, 0);
    const pil = new THREE.CylinderGeometry(3.2, 3.8, 40, 10); pil.translate(0, -24, 0);
    for (let k = br.a - 6; k <= br.b + 6; k += 4) {
      const p = Track.pts[((k % N) + N) % N];
      for (const side of [-1, 1]) {
        const lat = side * (RH + 2.3);
        const m = new THREE.Mesh(pg, rm); m.position.set(p.x - Math.sin(p.a) * lat, 0, p.y + Math.cos(p.a) * lat); this.add(m);
      }
      if (!space && (k - br.a) % 12 === 0 && k > br.a && k < br.b) {
        for (const side of [-1, 1]) {
          const lat = side * (RH - 6);
          const m = new THREE.Mesh(pil, deckM); m.position.set(p.x - Math.sin(p.a) * lat, 0, p.y + Math.cos(p.a) * lat); this.add(m);
        }
      }
    }
  },
  // ---------- jump ramp ----------
  buildRamp(space) {
    const R = World.ramp, N = Track.N;
    const i0 = Math.round(R.s0 / Track.ds), i1 = Math.round(R.s1 / Track.ds);
    const span = i1 - i0;
    const top = this.ribbon(i0, i1, -(RH - 2), RH - 2, 0.1, 0.1, (k, n) => R.h * (k / n));
    // stripe texture on the slope
    const c = newCanvas(256, 64), x = c.getContext('2d');
    x.fillStyle = space ? '#202436' : '#1b1b1f'; x.fillRect(0, 0, 256, 64);
    x.fillStyle = space ? '#38e1ff' : '#ffcb22';
    for (let k = -2; k < 12; k++) { x.beginPath(); x.moveTo(k * 32, 64); x.lineTo(k * 32 + 16, 64); x.lineTo(k * 32 + 48, 0); x.lineTo(k * 32 + 32, 0); x.closePath(); x.fill(); }
    const tex = canvasTex(c, { aniso: true }); tex.userData.own = true;
    const uv = [], tr = top.attributes.aTr;
    for (let i = 0; i < tr.count; i++) uv.push((tr.getY(i) + RH) / (2 * RH) * 3, (i >> 1) / span);
    top.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const tm = MStd({ map: tex, roughness: 0.6, metalness: 0.2, emissive: space ? 0x38e1ff : 0x000000, emissiveMap: space ? tex : null, emissiveIntensity: space ? 0.6 : 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    tm.userData.own = true;
    const me = new THREE.Mesh(top, tm); me.receiveShadow = true; me.castShadow = true; this.add(me);
    // sides and the back drop
    const sm = MStd({ color: space ? 0x3a4060 : 0x6d6f75, roughness: 0.6, metalness: 0.5 }); sm.userData.own = true;
    for (const side of [-1, 1]) {
      const g = this.ribbon(i0, i1, side * (RH - 2), side * (RH - 2), 0.1, 0.1, (k, n) => 0);
      const p = g.attributes.position;
      for (let v = 0; v < p.count; v += 2) p.setY(v + 1, R.h * ((v >> 1) / span) + 0.1);
      g.computeVertexNormals();
      this.add(new THREE.Mesh(g, MStd({ color: sm.color, roughness: 0.6, metalness: 0.5, side: THREE.DoubleSide })));
    }
    const pe = Track.pts[((i1 % N) + N) % N];
    const back = new THREE.Mesh(new THREE.PlaneGeometry(2 * (RH - 2), R.h), MStd({ color: 0x2a2b30, side: THREE.DoubleSide }));
    back.position.set(pe.x, R.h / 2, pe.y); back.rotation.y = -pe.a + Math.PI / 2;
    this.add(back);
  },
  // ---------- boost pads ----------
  buildPads(space) {
    const tex = Tex.chevron();
    this.padTex = tex;
    const mat = new THREE.MeshBasicMaterial({ map: tex, color: space ? new THREE.Color(0.6, 2.2, 3.0) : new THREE.Color(3.0, 1.6, 0.35), transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    mat.userData.own = true;
    for (const p of World.pads) {
      const g = new THREE.PlaneGeometry(34, 26); g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, mat);
      m.position.set(p.x, 0.16, p.y); m.rotation.y = -p.a - Math.PI / 2;
      this.add(m);
      // frame
      const fr = new THREE.Mesh(new THREE.PlaneGeometry(38, 30).rotateX(-Math.PI / 2), MStd({ color: 0x15121c, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
      fr.position.set(p.x, 0.1, p.y); fr.rotation.y = m.rotation.y; this.add(fr);
    }
    this.anim.push(t => { tex.offset.y = -((t * 1.6) % 1); });
  },
  // ---------- coins: gold studs ----------
  buildCoins(space) {
    const g = new THREE.CylinderGeometry(4.4, 4.4, 1.6, 22);
    const stud = new THREE.CylinderGeometry(2.4, 2.4, 1.2, 16); stud.translate(0, 1.4, 0);
    const stud2 = stud.clone(); stud2.rotateX(Math.PI);
    const geo = mergeGeometries([g, stud, stud2]);
    geo.rotateX(Math.PI / 2);
    const mat = MStd({ color: 0xffc62a, metalness: 1, roughness: 0.22, emissive: 0xff9d00, emissiveIntensity: 0.35 });
    mat.userData.own = true;
    const im = new THREE.InstancedMesh(geo, mat, World.coins.length);
    im.castShadow = true;
    this.coinMesh = im;
    this.add(im);
    // a soft glow ring under each coin
    const gm = new THREE.MeshBasicMaterial({ map: Tex.soft(), color: new THREE.Color(0.75, 0.5, 0.08), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    gm.userData.own = true;
    const gg = new THREE.PlaneGeometry(14, 14); gg.rotateX(-Math.PI / 2);
    this.coinGlow = new THREE.InstancedMesh(gg, gm, World.coins.length);
    this.add(this.coinGlow);
    this.updateCoins(0);
  },
  updateCoins(t) {
    const im = this.coinMesh; if (!im) return;
    const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    World.coins.forEach((c, i) => {
      const on = c.on, pop = on && c.t > 0 ? 1 : 1;
      const s = on ? 1 : 0.0001;
      e.set(0, t * 3 + c.ph * 2, 0); q.setFromEuler(e);
      p.set(c.x, 7 + Math.sin(t * 3 + c.ph * 3) * 1.2, c.y); sc.set(s * pop, s * pop, s * pop);
      mt.compose(p, q, sc); im.setMatrixAt(i, mt);
      p.y = 0.3; q.identity(); sc.set(s, s, s); mt.compose(p, q, sc); this.coinGlow.setMatrixAt(i, mt);
    });
    im.instanceMatrix.needsUpdate = true; this.coinGlow.instanceMatrix.needsUpdate = true;
  },
  // ---------- per frame ----------
  update(t, dt, focus) {
    this.U.uTime.value = t;
    for (const f of this.anim) f(t, dt);
    this.updateCoins(t);
    Scenery.update(t, dt);
    if (this.sun && focus) {
      const ext = this.shadowExt || 260, texel = (2 * ext) / this.sun.shadow.mapSize.x;
      const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel;
      this.sun.target.position.set(fx, 0, fz);
      this.sun.position.set(fx + this.sunDir.x * 1500, this.sunDir.y * 1500, fz + this.sunDir.z * 1500);
    }
  }
};

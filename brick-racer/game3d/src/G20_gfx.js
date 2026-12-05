// ============================================================
//  gfx: renderer, post-processing (bloom, speed blur, grade),
//  quality levels that adapt to the device
// ============================================================
const FinalShader = {
  uniforms: {
    tDiffuse: { value: null }, uBlur: { value: 0 }, uCenter: { value: new THREE.Vector2(0.5, 0.56) }, uVig: { value: 0.55 },
    uCA: { value: 0 }, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uSat: { value: 1.12 }, uAspect: { value: 1.7 },
    uLines: { value: 0 }, uTime: { value: 0 }, uLineCol: { value: new THREE.Vector3(1, 1, 1) }
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uBlur; uniform vec2 uCenter; uniform float uVig; uniform float uCA;
    uniform vec4 uFlash; uniform float uSat; uniform float uAspect; uniform float uLines; uniform float uTime; uniform vec3 uLineCol;
    varying vec2 vUv;
    float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
    void main(){
      vec2 dir = vUv - uCenter;
      float dist = length(dir * vec2(uAspect, 1.0));
      vec3 col;
      if (uBlur > 0.002) {
        float amt = uBlur * smoothstep(0.1, 0.75, dist);
        vec3 acc = vec3(0.0); float ws = 0.0;
        for (int i = 0; i < 9; i++) {
          float t = float(i) / 8.0; float w = 1.0 - t * 0.55;
          acc += texture2D(tDiffuse, vUv - dir * amt * 0.11 * t).rgb * w; ws += w;
        }
        col = acc / ws;
      } else col = texture2D(tDiffuse, vUv).rgb;
      if (uCA > 0.002) {
        vec2 off = dir * uCA * 0.01 * dist;
        col.r = texture2D(tDiffuse, vUv + off).r;
        col.b = texture2D(tDiffuse, vUv - off).b;
      }
      if (uLines > 0.002) {
        float a = atan(dir.y, dir.x * uAspect);
        float seg = floor(a * 46.0);
        float r = h1(seg + floor(uTime * 14.0) * 13.7);
        float on = step(0.86, r) * smoothstep(0.42, 0.95, dist) * (0.5 + 0.5 * h1(seg * 3.1));
        col += uLineCol * on * uLines * 0.9;
      }
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = max(mix(vec3(l), col, uSat), 0.0);
      col *= mix(1.0, smoothstep(1.3, 0.3, dist), uVig);
      col = mix(col, uFlash.rgb, uFlash.a);
      gl_FragColor = vec4(col, 1.0);
    }`
};

// materials: physically based shading on capable screens; cheap Lambert / Phong in light mode
// (light mode exists for phones and tablets, whose GPUs choke on PBR + reflections + post effects)
const PBR_ONLY = new Set(['roughness', 'metalness', 'roughnessMap', 'metalnessMap', 'envMap', 'envMapIntensity', 'clearcoat', 'clearcoatRoughness',
  'clearcoatMap', 'clearcoatNormalMap', 'ior', 'reflectivity', 'sheen', 'sheenColor', 'sheenRoughness', 'transmission', 'thickness',
  'attenuationColor', 'attenuationDistance', 'specularIntensity', 'specularColor', 'iridescence', 'anisotropy', 'dispersion',
  'normalMap', 'normalScale', 'bumpMap', 'bumpScale']);
function liteParams(p) { const q = {}; for (const k in p) if (!PBR_ONLY.has(k)) q[k] = p[k]; return q; }
// matte surfaces (ground, trees, buildings)
const MStd = (p = {}) => GFX.lite ? new THREE.MeshLambertMaterial(liteParams(p)) : new THREE.MeshStandardMaterial(p);
// glossy plastic (the brick cars, studs, glass)
const MPhys = (p = {}) => GFX.lite ? new THREE.MeshPhongMaterial(Object.assign({ shininess: 60, specular: 0x2c2c2c }, liteParams(p))) : new THREE.MeshPhysicalMaterial(p);

const GFX = {
  r: null, scene: null, cam: null, comp: null, pmrem: null,
  q: 2, w: 1, h: 1, pr: 1, mobile: false, post: true, lite: false, frameMs: [], qLocked: false, hinted: false, dyn: 1,
  init() {
    const cv = document.getElementById('gl');
    let coarse = false;
    try { coarse = matchMedia('(pointer: coarse)').matches; } catch (e) { /* ignore */ }
    this.mobile = coarse || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    // 0 light (default on phones and tablets), 1 normal, 2 fancy (default on computers)
    const saved = Store.data.gfxMode;
    this.qLocked = saved === 0 || saved === 1 || saved === 2;
    this.q = this.qLocked ? saved : (this.mobile ? 0 : 2);
    this.lite = this.q === 0;
    let r;
    try {
      r = new THREE.WebGLRenderer({ canvas: cv, antialias: !this.lite, powerPreference: 'high-performance', stencil: false });
    } catch (e) { throw new Error('WebGL을 쓸 수 없어요'); }
    this.r = r;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = !this.lite;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.6, 16000);
    if (!this.lite) { this.pmrem = new THREE.PMREMGenerator(r); this.buildComposer(); }
    this.post = !this.lite;
    this.resize();
    addEventListener('resize', () => this.resize());
  },
  buildComposer() {
    if (this.comp) { this.comp.renderTarget1.dispose(); this.comp.renderTarget2.dispose(); }
    const r = this.r, q = this.q;
    this.post = q >= 1;
    const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: q >= 2 ? 4 : (q === 1 ? 2 : 0) });
    const comp = this.comp = new EffectComposer(r, rt);
    this.rp = new RenderPass(this.scene, this.cam);
    comp.addPass(this.rp);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.42, 0.92);
    comp.addPass(this.bloom);
    this.fin = new ShaderPass(FinalShader);
    comp.addPass(this.fin);
    comp.addPass(new OutputPass());
  },
  setQuality(q, persist) {
    q = clamp(q | 0, 0, 2);
    if (persist) { Store.data.gfxMode = q; Store.save(); this.qLocked = true; }
    if (q === this.q) return false;
    // light mode builds different materials: switching in or out of it needs a fresh start
    if ((q === 0) !== this.lite) {
      if (persist) { try { location.reload(); } catch (e) { /* ignore */ } }
      return true;
    }
    this.q = q;
    this.buildComposer();
    this.resize();
    if (World3.sun) World3.applyShadowQuality();
    return false;
  },
  pixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    const cap = this.q >= 2 ? 2 : this.q === 1 ? 1.5 : 1;
    let pr = Math.min(dpr, cap);
    // keep the pixel count sane on big tablets / 4k screens (light mode: about 960x570 at most)
    const px = this.w * this.h * pr * pr, lim = (this.q >= 2 ? 3.7e6 : this.q === 1 ? 1.4e6 : 0.55e6) * this.dyn;
    if (px > lim) pr *= Math.sqrt(lim / px);
    return Math.max(0.4, pr);
  },
  resize() {
    const st = document.getElementById('stage');
    this.w = Math.max(1, (st && st.clientWidth) || innerWidth);
    this.h = Math.max(1, (st && st.clientHeight) || innerHeight);
    this.pr = this.pixelRatio();
    this.r.setPixelRatio(this.pr);
    this.r.setSize(this.w, this.h, false);
    this.r.domElement.style.width = this.w + 'px'; this.r.domElement.style.height = this.h + 'px';
    if (this.comp) { this.comp.setPixelRatio(this.pr); this.comp.setSize(this.w, this.h); }
    this.cam.aspect = this.w / this.h; this.cam.updateProjectionMatrix();
    FinalShader.uniforms.uAspect.value = this.w / this.h;
    if (this.fin) this.fin.uniforms.uAspect.value = this.w / this.h;
    if (typeof Hud !== 'undefined' && Hud.onResize) Hud.onResize();
  },
  render(scene, cam) {
    if (this.post) {
      this.rp.scene = scene; this.rp.camera = cam;
      this.comp.render();
    } else this.r.render(scene, cam);
  },
  // watch the frame time while racing and step the quality down on slow screens
  watch(dtMs) {
    if (this.lite) {
      // light mode on a very slow tablet: render fewer pixels until it keeps up (only ever steps down)
      this.frameMs.push(dtMs);
      if (this.frameMs.length < 90) return;
      const a = this.frameMs.slice().sort((x, y) => x - y), med = a[a.length >> 1];
      this.frameMs.length = 0;
      if (med > 22 && this.dyn > 0.45) { this.dyn = Math.max(0.45, this.dyn * 0.75); this.resize(); console.log('pixels ->', this.dyn); }
      return;
    }
    if (this.qLocked) return;
    this.frameMs.push(dtMs);
    if (this.frameMs.length < 120) return;
    const a = this.frameMs.slice().sort((x, y) => x - y);
    const med = a[a.length >> 1];
    this.frameMs.length = 0;
    if (med <= 24) return;
    if (this.q === 2) { this.setQuality(1); console.log('quality ->', this.q); }
    else if (!this.hinted && med > 30) { this.hinted = true; Hud.show('느리면 일시정지 → 그래픽: 가볍게', '', '#9fe6ff', 3); }
  }
};

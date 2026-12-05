// ============================================================
//  procedural textures (tileable noise on canvas) and the
//  shared materials / geometries that use them
// ============================================================
function periodicNoise(period, rng) {
  const g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = rng();
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const x0 = ((xi % period) + period) % period, y0 = ((yi % period) + period) % period;
    const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = g[y0 * period + x0], b = g[y0 * period + x1], c = g[y1 * period + x0], d = g[y1 * period + x1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
// tileable fbm field, values ~0..1
function fbmField(size, base, oct, seed, gain = 0.5) {
  const rng = makeRng(seed), out = new Float32Array(size * size);
  let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const per = base << o, n = periodicNoise(per, rng), k = per / size;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) out[y * size + x] += n(x * k, y * k) * amp;
    tot += amp; amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
function canvasTex(c, opt = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = opt.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (opt.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  // 16x anisotropic filtering on the ground/road is the single most expensive thing a weak GPU does here
  t.anisotropy = opt.aniso ? Math.min(GFX.lite ? 1 : GFX.q === 1 ? 4 : 16, GFX.r.capabilities.getMaxAnisotropy()) : 1;
  if (opt.nomip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  t.needsUpdate = true;
  return t;
}
// average colour of a canvas texture (light mode swaps some texture reads for flat colours)
function texAvg(t) {
  const c = newCanvas(8, 8), x = c.getContext('2d');
  x.drawImage(t.image, 0, 0, 8, 8);
  const d = x.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  const n = d.length / 4 * 255;
  return new THREE.Color().setRGB(r / n, g / n, b / n, t.colorSpace === THREE.SRGBColorSpace ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace);
}
function pixCanvas(size, fn, h) {
  const c = newCanvas(size, h || size), x = c.getContext('2d'), id = x.createImageData(size, h || size), d = id.data;
  fn(d, size, h || size);
  x.putImageData(id, 0, 0);
  return c;
}
// normal map from a tileable height field
function normalFromHeight(hf, size, strength) {
  return pixCanvas(size, d => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const l = hf[y * size + ((x - 1 + size) % size)], r = hf[y * size + ((x + 1) % size)];
      const u = hf[((y - 1 + size) % size) * size + x], b = hf[((y + 1) % size) * size + x];
      let nx = (l - r) * strength, ny = (u - b) * strength, nz = 1;
      const il = 1 / Math.hypot(nx, ny, nz); nx *= il; ny *= il; nz *= il;
      const q = (y * size + x) * 4;
      d[q] = (nx * 0.5 + 0.5) * 255; d[q + 1] = (ny * 0.5 + 0.5) * 255; d[q + 2] = (nz * 0.5 + 0.5) * 255; d[q + 3] = 255;
    }
  });
}

const Tex = {
  _c: {},
  once(k, fn) { return this._c[k] || (this._c[k] = fn()); },
  asphalt() {
    return this.once('asphalt', () => {
      const S = 512, f = fbmField(S, 8, 5, 11), g = fbmField(S, 32, 3, 12), rng = makeRng(13);
      const c = pixCanvas(S, d => {
        for (let i = 0; i < S * S; i++) {
          const v = 0.5 + (f[i] - 0.5) * 0.55 + (g[i] - 0.5) * 0.35 + (rng() - 0.5) * 0.16;
          const q = i * 4, l = 255 * clamp(v, 0, 1);
          d[q] = l; d[q + 1] = l; d[q + 2] = l * 1.02; d[q + 3] = 255;
        }
      });
      // aggregate: light and dark chips
      const x = c.getContext('2d');
      for (let n = 0; n < 9000; n++) {
        const px = rng() * S, py = rng() * S, l = rng() < 0.55 ? 150 + rng() * 90 : 30 + rng() * 40;
        x.fillStyle = `rgb(${l},${l},${l * 1.03})`;
        const r = rng() < 0.85 ? 1 : 2;
        x.fillRect(px, py, r, r);
      }
      return canvasTex(c, { aniso: true, srgb: false });
    });
  },
  grass() {
    return this.once('grass', () => {
      const S = 512, f = fbmField(S, 4, 5, 21), g = fbmField(S, 64, 2, 22), rng = makeRng(23);
      const c = pixCanvas(S, d => {
        for (let i = 0; i < S * S; i++) {
          const v = f[i], w = g[i];
          const q = i * 4;
          const k = clamp(0.62 + (v - 0.5) * 0.9 + (w - 0.5) * 0.5 + (rng() - 0.5) * 0.3, 0, 1.3);
          d[q] = (52 + 40 * v) * k; d[q + 1] = (118 + 46 * v) * k; d[q + 2] = (38 + 18 * w) * k; d[q + 3] = 255;
        }
      });
      const x = c.getContext('2d');
      // blades
      for (let n = 0; n < 7000; n++) {
        const px = rng() * S, py = rng() * S, l = rng();
        x.strokeStyle = l < 0.5 ? `rgba(160,210,90,${0.25 + rng() * 0.3})` : `rgba(20,60,20,${0.2 + rng() * 0.25})`;
        x.lineWidth = 1;
        x.beginPath(); x.moveTo(px, py); x.lineTo(px + (rng() - 0.5) * 3, py - 2 - rng() * 4); x.stroke();
      }
      // wrap the blades drawn across the edges
      const tmp = newCanvas(S, S), t = tmp.getContext('2d');
      t.drawImage(c, 0, 0);
      return canvasTex(c, { aniso: true });
    });
  },
  sand() {
    return this.once('sand', () => {
      const S = 256, f = fbmField(S, 8, 4, 31), rng = makeRng(32);
      return canvasTex(pixCanvas(S, d => {
        for (let i = 0; i < S * S; i++) {
          const k = 0.85 + f[i] * 0.25 + (rng() - 0.5) * 0.18, q = i * 4;
          d[q] = 214 * k; d[q + 1] = 190 * k; d[q + 2] = 140 * k; d[q + 3] = 255;
        }
      }), { aniso: true });
    });
  },
  dirt() {
    return this.once('dirt', () => {
      const S = 256, f = fbmField(S, 8, 4, 41), rng = makeRng(42);
      return canvasTex(pixCanvas(S, d => {
        for (let i = 0; i < S * S; i++) {
          const k = 0.8 + f[i] * 0.35 + (rng() - 0.5) * 0.2, q = i * 4;
          d[q] = 120 * k; d[q + 1] = 98 * k; d[q + 2] = 72 * k; d[q + 3] = 255;
        }
      }), { aniso: true });
    });
  },
  moon() {
    return this.once('moon', () => {
      const S = 512, f = fbmField(S, 8, 5, 51), g = fbmField(S, 64, 2, 52), rng = makeRng(53);
      const c = pixCanvas(S, d => {
        for (let i = 0; i < S * S; i++) {
          const k = 0.55 + f[i] * 0.45 + (g[i] - 0.5) * 0.25 + (rng() - 0.5) * 0.12, q = i * 4;
          d[q] = 168 * k; d[q + 1] = 170 * k; d[q + 2] = 182 * k; d[q + 3] = 255;
        }
      });
      const x = c.getContext('2d');
      for (let n = 0; n < 60; n++) {
        const px = rng() * S, py = rng() * S, r = 3 + rng() * 16;
        const gr = x.createRadialGradient(px - r * 0.2, py - r * 0.2, r * 0.2, px, py, r);
        gr.addColorStop(0, 'rgba(40,40,50,0.35)'); gr.addColorStop(0.8, 'rgba(60,60,70,0.15)'); gr.addColorStop(0.92, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = gr; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill();
      }
      return canvasTex(c, { aniso: true });
    });
  },
  panel() {
    return this.once('panel', () => {
      const S = 512, f = fbmField(S, 16, 3, 61), rng = makeRng(62);
      const c = pixCanvas(S, d => {
        for (let i = 0; i < S * S; i++) {
          const k = 0.8 + f[i] * 0.3 + (rng() - 0.5) * 0.08, q = i * 4;
          d[q] = 52 * k; d[q + 1] = 58 * k; d[q + 2] = 80 * k; d[q + 3] = 255;
        }
      });
      const x = c.getContext('2d');
      x.strokeStyle = 'rgba(10,12,22,0.9)'; x.lineWidth = 3;
      for (let k = 0; k <= 4; k++) { x.beginPath(); x.moveTo(0, k * 128); x.lineTo(S, k * 128); x.stroke(); x.beginPath(); x.moveTo(k * 128 + (k % 2) * 0, 0); x.lineTo(k * 128, S); x.stroke(); }
      x.fillStyle = 'rgba(140,160,200,0.35)';
      for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (const [ox, oy] of [[10, 10], [118, 10], [10, 118], [118, 118]]) x.fillRect(a * 128 + ox - 2, b * 128 + oy - 2, 4, 4);
      return canvasTex(c, { aniso: true, srgb: false });
    });
  },
  macro() {
    return this.once('macro', () => {
      const S = 256, f = fbmField(S, 4, 5, 71);
      return canvasTex(pixCanvas(S, d => { for (let i = 0; i < S * S; i++) { const q = i * 4, l = f[i] * 255; d[q] = d[q + 1] = d[q + 2] = l; d[q + 3] = 255; } }), { srgb: false });
    });
  },
  waterN() {
    return this.once('waterN', () => {
      const S = 256, f = fbmField(S, 8, 4, 81, 0.55);
      return canvasTex(normalFromHeight(f, S, 7), { srgb: false });
    });
  },
  tread() {
    return this.once('tread', () => {
      const W = 512, H = 64;
      const c = newCanvas(W, H), x = c.getContext('2d');
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
      x.fillStyle = '#000000';
      // profile v: 0..1 runs sidewall -> tread -> sidewall; tread is the middle ~40%
      const t0 = H * 0.32, t1 = H * 0.68;
      for (let i = 0; i < 30; i++) {
        const bx = (i / 30) * W;
        x.fillRect(bx, t0, 3, t1 - t0);
        x.fillRect(bx + 6, (t0 + t1) / 2 - 1, 8, 2);
      }
      x.fillRect(0, (t0 + t1) / 2 - 1, W, 2);
      const t = canvasTex(c, { srgb: false });
      return t;
    });
  },
  blob() {
    return this.once('blob', () => {
      const S = 128, c = newCanvas(S, S), x = c.getContext('2d');
      const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.45, 'rgba(0,0,0,0.8)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, S, S);
      return canvasTex(c, { clamp: true });
    });
  },
  soft() {
    return this.once('soft', () => {
      const S = 64, c = newCanvas(S, S), x = c.getContext('2d');
      const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, S, S);
      return canvasTex(c, { clamp: true });
    });
  },
  clouds(seed) {
    return this.once('clouds' + seed, () => {
      const S = 512, f = fbmField(S, 4, 6, 90 + seed, 0.55);
      return canvasTex(pixCanvas(S, d => {
        for (let i = 0; i < S * S; i++) {
          const v = clamp((f[i] - 0.5) * 3.2, 0, 1), q = i * 4;
          d[q] = 255; d[q + 1] = 255; d[q + 2] = 255; d[q + 3] = 255 * v;
        }
      }), {});
    });
  },
  chevron() {
    return this.once('chevron', () => {
      const W = 128, H = 128, c = newCanvas(W, H), x = c.getContext('2d');
      x.fillStyle = '#1a1020'; x.fillRect(0, 0, W, H);
      for (let k = 0; k < 2; k++) {
        const y = k * 64;
        x.fillStyle = '#ffffff';
        x.beginPath(); x.moveTo(14, y + 56); x.lineTo(64, y + 16); x.lineTo(114, y + 56); x.lineTo(114, y + 36); x.lineTo(64, y - 4); x.lineTo(14, y + 36); x.closePath(); x.fill();
      }
      return canvasTex(c, {});
    });
  },
  fence() {
    return this.once('fence', () => {
      const S = 64, c = newCanvas(S, S), x = c.getContext('2d');
      x.strokeStyle = 'rgba(200,205,210,1)'; x.lineWidth = 2;
      for (let k = -1; k <= 1; k++) {
        x.beginPath(); x.moveTo(k * S, 0); x.lineTo(k * S + S, S); x.stroke();
        x.beginPath(); x.moveTo(k * S + S, 0); x.lineTo(k * S, S); x.stroke();
      }
      return canvasTex(c, {});
    });
  },
  // sponsor boards with made-up names
  ad(i) {
    return this.once('ad' + i, () => {
      const ADS = [
        ['STUD TYRES', '#111827', '#ffcb22', '#ffffff'], ['브릭 콜라', '#da2a1d', '#ffffff', '#ffe14d'], ['TURBO 99', '#1d63d6', '#ffffff', '#7fe0ff'],
        ['BRICK FUEL', '#0f172a', '#ff7a1a', '#ffffff'], ['스피드 우유', '#f4f4ef', '#1d63d6', '#da2a1d'], ['PLATE OIL', '#2e8f3e', '#ffffff', '#ffd23a'],
        ['NOVA SPACE', '#140c2c', '#7fe6ff', '#d98cff'], ['ROCKET POP', '#8d47d9', '#ffffff', '#ffd23a']
      ];
      const [txt, bg, fg, acc] = ADS[i % ADS.length];
      const W = 512, H = 128, c = newCanvas(W, H), x = c.getContext('2d');
      x.fillStyle = bg; x.fillRect(0, 0, W, H);
      x.fillStyle = acc; x.fillRect(0, H - 14, W, 14);
      x.beginPath(); x.moveTo(0, 0); x.lineTo(70, 0); x.lineTo(30, H - 14); x.lineTo(0, H - 14); x.closePath(); x.fill();
      x.fillStyle = fg; x.font = '900 76px "Black Han Sans", "Russo One", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(txt, W / 2 + 20, H / 2 - 4, W - 120);
      return canvasTex(c, { aniso: true });
    });
  },
  banner(text, bg, fg) {
    return this.once('ban' + text, () => {
      const W = 1024, H = 128, c = newCanvas(W, H), x = c.getContext('2d');
      x.fillStyle = bg; x.fillRect(0, 0, W, H);
      for (let k = 0; k < 32; k++) { x.fillStyle = k % 2 ? '#16161c' : '#f6f6f0'; x.fillRect(k * 32, 0, 32, 12); x.fillRect(k * 32 + 16, H - 12, 32, 12); }
      x.fillStyle = fg; x.font = '900 72px "Black Han Sans", "Russo One", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(text, W / 2, H / 2 + 2, W - 60);
      return canvasTex(c, { aniso: true });
    });
  }
};

// ---------- shared materials + geometries ----------
const Mats = {
  _blobTex: null,
  blob() {
    return new THREE.MeshBasicMaterial({ map: Tex.blob(), color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  },
  _flame: null,
  flame() {
    if (this._flame) return this._flame;
    return (this._flame = new THREE.ShaderMaterial({
      uniforms: { uCol: { value: new THREE.Color(1, 1, 1) }, uTime: { value: 0 } },
      vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV;
        void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uCol; uniform float uTime; varying vec3 vP; varying vec3 vN; varying vec3 vV;
        void main(){
          float t = clamp(-vP.x / 20.0, 0.0, 1.0);
          float face = abs(dot(normalize(vN), normalize(vV)));
          float n = 0.65 + 0.35 * sin(vP.x * 1.7 + uTime * 47.0) * sin(atan(vP.y, vP.z) * 3.0 + uTime * 31.0);
          float a = pow(face, 1.6) * pow(1.0 - t, 1.3) * n;
          vec3 c = mix(vec3(3.2, 3.0, 2.8), uCol, smoothstep(0.0, 0.35, t));
          gl_FragColor = vec4(c * a, a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    }));
  }
};
const Geo = {
  _c: {},
  flame() {
    if (this._c.flame) return this._c.flame;
    const g = new THREE.ConeGeometry(2.6, 20, 14, 4, true);
    g.rotateZ(Math.PI / 2); g.translate(-10, 0, 0);
    return (this._c.flame = g);
  }
};

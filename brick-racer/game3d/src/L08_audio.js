// ============================================================
//  audio: everything synthesized with WebAudio (no files)
// ============================================================
const Snd = {
  ctx: null, master: null, sfx: null, mus: null, eng: null, noiseBuf: null, ok: false, waves: {},
  init() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = this.ctx = new AC();
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
      comp.connect(c.destination);
      this.master = c.createGain(); this.master.connect(comp);
      this.sfx = c.createGain(); this.sfx.gain.value = 0.55; this.sfx.connect(this.master);
      this.mus = c.createGain(); this.mus.gain.value = 0.2; this.mus.connect(this.master);
      this.eng = c.createGain(); this.eng.gain.value = 0.5; this.eng.connect(this.master);
      const len = c.sampleRate * 1.5;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      for (const duty of [0.125, 0.25]) {
        const n = 40, re = new Float32Array(n), im = new Float32Array(n);
        for (let k = 1; k < n; k++) re[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
        this.waves[duty] = c.createPeriodicWave(re, im);
      }
      this.ok = true;
      this.applyMute();
    } catch (e) { this.ok = false; }
  },
  unlock() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },
  applyMute() {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(Store.data.muted ? 0 : 0.9, t, 0.03);
    this.mus.gain.setTargetAtTime(Store.data.music ? 0.2 : 0, t, 0.05);
  },
  now() { return this.ctx ? this.ctx.currentTime : 0; },
  osc(type, f, t0, dur, vol, out, opt = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    if (type === 'p12' || type === 'p25') o.setPeriodicWave(this.waves[type === 'p12' ? 0.125 : 0.25]); else o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (opt.slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, opt.slide), t0 + (opt.slideT || dur));
    if (opt.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 6; lg.gain.value = f * 0.012; l.connect(lg); lg.connect(o.frequency); l.start(t0 + 0.08); l.stop(t0 + dur + 0.05); }
    const a = opt.a || 0.004, r = opt.r || 0.05;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + a);
    if (opt.decay) g.gain.exponentialRampToValueAtTime(Math.max(0.0005, vol * opt.decay), t0 + dur);
    else g.gain.setValueAtTime(vol, t0 + Math.max(a, dur - r));
    g.gain.linearRampToValueAtTime(0, t0 + dur + r);
    o.connect(g); g.connect(out || this.sfx);
    o.start(t0); o.stop(t0 + dur + r + 0.02);
    return o;
  },
  noise(t0, dur, vol, ftype, f0, f1, q = 1, out) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true;
    f.type = ftype; f.frequency.setValueAtTime(f0, t0); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur); f.Q.value = q;
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    s.connect(f); f.connect(g); g.connect(out || this.sfx);
    s.start(t0, Math.random()); s.stop(t0 + dur + 0.05);
  }
};
const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const mtof = m => 440 * 2 ** ((m - 69) / 12);
function nm(s) { const m = /^([A-G]#?)(\d)$/.exec(s); return m ? NOTE[m[1]] + (+m[2] + 1) * 12 : null; }

const Sfx = {
  on() { return Snd.ok && !Store.data.muted && Snd.ctx.state === 'running'; },
  ui() { if (!this.on()) return; const t = Snd.now(); Snd.osc('p25', 880, t, 0.04, 0.12); Snd.osc('p25', 1320, t + 0.04, 0.05, 0.1); },
  move() { if (!this.on()) return; Snd.osc('p12', 660, Snd.now(), 0.035, 0.1); },
  select() { if (!this.on()) return; const t = Snd.now(); [523, 659, 784, 1047].forEach((f, i) => Snd.osc('p25', f, t + i * 0.05, 0.07, 0.13)); },
  back() { if (!this.on()) return; const t = Snd.now(); Snd.osc('p25', 660, t, 0.05, 0.1); Snd.osc('p25', 440, t + 0.05, 0.07, 0.1); },
  count(n) { if (!this.on()) return; const t = Snd.now(); Snd.osc('square', 440, t, 0.16, 0.16); Snd.osc('square', 220, t, 0.16, 0.08); },
  go() { if (!this.on()) return; const t = Snd.now(); Snd.osc('square', 880, t, 0.5, 0.16, null, { decay: 0.2 }); Snd.osc('square', 1318, t, 0.5, 0.08, null, { decay: 0.2 }); Snd.osc('triangle', 440, t, 0.5, 0.2, null, { decay: 0.2 }); },
  coin(combo) {
    if (!this.on()) return; const t = Snd.now(), k = 2 ** (Math.min(combo, 8) / 12);
    Snd.osc('p25', 1175 * k, t, 0.05, 0.13); Snd.osc('p25', 1568 * k, t + 0.05, 0.16, 0.13, null, { decay: 0.1 });
  },
  hop() { if (!this.on()) return; Snd.osc('p25', 300, Snd.now(), 0.06, 0.08, null, { slide: 520 }); },
  driftLevel(lv) {
    if (!this.on()) return; const t = Snd.now(), base = [0, 660, 880, 1175][lv];
    Snd.osc('p12', base, t, 0.05, 0.1); Snd.osc('p12', base * 1.5, t + 0.05, 0.08, 0.1);
  },
  boost(lv) {
    if (!this.on()) return; const t = Snd.now();
    Snd.noise(t, 0.5 + lv * 0.15, 0.32, 'bandpass', 600, 3200, 0.8);
    Snd.osc('sawtooth', 180, t, 0.35 + lv * 0.1, 0.09, null, { slide: 520 + lv * 120, decay: 0.3 });
  },
  nitro(big) {
    if (!this.on()) return; const t = Snd.now();
    Snd.noise(t, big ? 1.2 : 0.75, 0.38, 'bandpass', 380, 4400, 0.7);
    Snd.noise(t, 0.28, 0.3, 'lowpass', 700, 90);
    Snd.osc('sawtooth', 105, t, big ? 0.95 : 0.6, 0.1, null, { slide: big ? 900 : 620, decay: 0.25 });
    if (big) [523, 784, 1047, 1568].forEach((f, i) => Snd.osc('p25', f, t + 0.06 + i * 0.05, 0.08, 0.09));
  },
  nitroEmpty() { if (!this.on()) return; Snd.osc('square', 190, Snd.now(), 0.09, 0.06, null, { slide: 110 }); },
  boostFar() { if (!this.on()) return; Snd.noise(Snd.now(), 0.35, 0.06, 'bandpass', 800, 2400, 0.8); },
  trick() { if (!this.on()) return; const t = Snd.now(); Snd.noise(t, 0.3, 0.2, 'bandpass', 2000, 500, 1.5); [784, 988, 1175, 1568].forEach((f, i) => Snd.osc('p12', f, t + i * 0.045, 0.06, 0.09)); },
  launch() { if (!this.on()) return; const t = Snd.now(); Snd.noise(t, 0.25, 0.18, 'lowpass', 1200, 300); Snd.osc('square', 200, t, 0.18, 0.08, null, { slide: 500 }); },
  land(imp) { if (!this.on()) return; const t = Snd.now(), v = Math.min(0.5, imp / 400); Snd.osc('sine', 130, t, 0.18, v + 0.1, null, { slide: 40 }); Snd.noise(t, 0.2, v * 0.7, 'lowpass', 900, 200); },
  splash() { if (!this.on()) return; const t = Snd.now(); Snd.noise(t, 0.6, 0.35, 'lowpass', 3000, 300, 0.7); Snd.osc('sine', 600, t, 0.2, 0.06, null, { slide: 180 }); },
  hit(imp) { if (!this.on()) return; const t = Snd.now(), v = Math.min(0.45, imp / 300); Snd.osc('sine', 150, t, 0.16, v + 0.05, null, { slide: 45 }); Snd.noise(t, 0.18, v, 'bandpass', 1800, 600, 1.2); Snd.osc('square', 90, t, 0.06, v * 0.25); },
  bump(imp) { if (!this.on()) return; const t = Snd.now(), v = Math.min(0.3, imp / 300); Snd.osc('triangle', 220, t, 0.1, v + 0.05, null, { slide: 90 }); Snd.noise(t, 0.08, v * 0.6, 'highpass', 2000); },
  lap() { if (!this.on()) return; const t = Snd.now(); [784, 988, 1175].forEach((f, i) => Snd.osc('p25', f, t + i * 0.08, 0.1, 0.12)); },
  finalLap() { if (!this.on()) return; const t = Snd.now(); [523, 659, 784, 1047, 784, 1047].forEach((f, i) => Snd.osc('p25', f, t + i * 0.09, i === 5 ? 0.35 : 0.08, 0.13)); },
  finish(place) {
    if (!this.on()) return; const t = Snd.now();
    const seq = place === 1 ? [[523, 0], [659, 0.1], [784, 0.2], [1047, 0.3], [784, 0.45], [1047, 0.55], [1319, 0.7]] : [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.4]];
    seq.forEach(([f, d], i) => { Snd.osc('p25', f, t + d, i === seq.length - 1 ? 0.7 : 0.1, 0.14, null, { decay: i === seq.length - 1 ? 0.3 : undefined }); Snd.osc('triangle', f / 2, t + d, 0.1, 0.12); });
  },
  overtake(up) { if (!this.on()) return; const t = Snd.now(); if (up) { Snd.osc('p12', 880, t, 0.05, 0.08); Snd.osc('p12', 1320, t + 0.05, 0.08, 0.08); } else { Snd.osc('p12', 520, t, 0.06, 0.06); Snd.osc('p12', 390, t + 0.06, 0.08, 0.06); } },
  wrong() { if (!this.on()) return; const t = Snd.now(); Snd.osc('square', 220, t, 0.18, 0.08); Snd.osc('square', 196, t + 0.2, 0.2, 0.08); },
  fanfare() { if (!this.on()) return; const t = Snd.now(); [[392, 0], [523, 0.12], [659, 0.24], [784, 0.36], [659, 0.5], [784, 0.6]].forEach(([f, d], i) => Snd.osc('p25', f, t + d, i === 5 ? 0.6 : 0.1, 0.14, null, { decay: i === 5 ? 0.3 : undefined })); },
  firework() { if (!this.on()) return; const t = Snd.now(); Snd.noise(t, 0.6, 0.12, 'lowpass', 2500, 200); }
};

// player engine + tyre squeal, continuously modulated
const EngineSnd = {
  on: false, nodes: null,
  start(def) {
    this.stop();
    if (!Snd.ok) return;
    const c = Snd.ctx, t = c.currentTime;
    const o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o1.type = 'sawtooth'; o2.setPeriodicWave(Snd.waves[0.25]);
    f.type = 'lowpass'; f.frequency.value = 600; f.Q.value = 3;
    g.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(Snd.eng);
    const ns = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain();
    ns.buffer = Snd.noiseBuf; ns.loop = true; nf.type = 'bandpass'; nf.frequency.value = 2300; nf.Q.value = 7; ng.gain.value = 0;
    ns.connect(nf); nf.connect(ng); ng.connect(Snd.eng);
    const bs = c.createBufferSource(), bf = c.createBiquadFilter(), bg = c.createGain();
    bs.buffer = Snd.noiseBuf; bs.loop = true; bf.type = 'highpass'; bf.frequency.value = 1500; bg.gain.value = 0;
    bs.connect(bf); bf.connect(bg); bg.connect(Snd.eng);
    o1.start(t); o2.start(t); ns.start(t); bs.start(t);
    this.nodes = { o1, o2, f, g, ng, nf, bg };
    this.def = def; this.on = true;
  },
  update(car, active) {
    if (!this.on || !this.nodes) return;
    const n = this.nodes, t = Snd.ctx.currentTime, def = this.def;
    const v = Math.max(0, car.fwdSpeed), top = def.maxV * 1.05;
    const fr = clamp(v / top, 0, 1.4);
    const gears = [0, 0.22, 0.45, 0.7, 1.0, 1.6];
    let gi = 1; while (gi < gears.length - 1 && fr > gears[gi]) gi++;
    const lo = gears[gi - 1], hi = gears[gi];
    const rpm = 0.28 + 0.72 * clamp((fr - lo) / (hi - lo), 0, 1);
    if (gi !== car.gear) { if (gi > car.gear && car.player && v > 30) Fx.onShift && Fx.onShift(car); car.gear = gi; }
    const air = car.z > 1;
    const f0 = def.eng[0] + def.eng[1] * rpm * (air ? 1.15 : 1) + (car.boostT > 0 || car.nitroT > 0 ? 18 : 0);
    n.o1.frequency.setTargetAtTime(f0, t, 0.03); n.o2.frequency.setTargetAtTime(f0 * 0.502, t, 0.03);
    n.f.frequency.setTargetAtTime(380 + rpm * 1500 + (car.ctrl.throttle ? 400 : 0), t, 0.05);
    const vol = active ? (0.05 + 0.07 * car.ctrl.throttle + 0.04 * rpm) : 0;
    n.g.gain.setTargetAtTime(Store.data.muted ? 0 : vol, t, 0.05);
    const squeal = active && (car.driftOn || (car.ctrl.brake && v > 110)) && car.z <= 0.5 ? 0.05 + 0.03 * car.driftLv : 0;
    n.ng.gain.setTargetAtTime(Store.data.muted ? 0 : squeal, t, 0.04);
    n.nf.frequency.setTargetAtTime(2100 + Math.sin(t * 30) * 200 + car.driftLv * 250, t, 0.02);
    n.bg.gain.setTargetAtTime(Store.data.muted || !active ? 0 : (car.nitroT > 0 ? (car.nitroBig ? 0.09 : 0.07) : car.boostT > 0 ? 0.05 : 0), t, 0.05);
  },
  stop() {
    if (!this.nodes) return;
    const t = Snd.ctx.currentTime;
    for (const k of ['g', 'ng', 'bg']) this.nodes[k].gain.setTargetAtTime(0, t, 0.05);
    const nodes = this.nodes;
    setTimeout(() => { try { nodes.o1.stop(); nodes.o2.stop(); } catch (e) { /* already stopped */ } }, 300);
    this.nodes = null; this.on = false;
  }
};

// chiptune sequencer
const SONGS = {
  race: {
    bpm: 152,
    chords: 'Am F C G Am F C E F G Em Am F G Am E',
    lead: [
      'E5 - - . E5 - D5 - C5 - D5 - E5 - - -', 'A5 - - - G5 - E5 - F5 - - - E5 - D5 -',
      'C5 - - . C5 - D5 - E5 - G5 - C6 - - -', 'B5 - - - A5 - G5 - D5 - - - . . . .',
      'E5 - - . E5 - D5 - C5 - D5 - E5 - A5 -', 'C6 - - - B5 - A5 - F5 - - - A5 - C6 -',
      'G5 - - - E5 - G5 - C6 - B5 - C6 - D6 -', 'E6 - - - D6 - B5 - G#5 - - - B5 - - -',
      'A5 - C6 - A5 - F5 - A5 - C6 - F6 - E6 -', 'D6 - - - B5 - G5 - D6 - - - B5 - - -',
      'E5 - G5 - B5 - E6 - D6 - B5 - G5 - B5 -', 'C6 - - - A5 - E5 - A5 - - - . . . .',
      'F5 - A5 - C6 - F6 - E6 - C6 - A5 - C6 -', 'D6 - - - D6 - E6 - F6 - - - E6 - D6 -',
      'E6 - - - C6 - A5 - E6 - - - D6 - C6 -', 'B5 - - - G#5 - - - E5 - G#5 - B5 - D6 -'
    ]
  },
  space: {
    bpm: 132,
    chords: 'Dm Bb C Am Dm Bb Gm A',
    lead: [
      'D5 - - - F5 - A5 - D6 - - - C6 - A5 -', 'A#5 - - - A5 - F5 - D5 - - - F5 - - -',
      'E5 - - - G5 - C6 - E6 - - - D6 - C6 -', 'A5 - - - - - - - E5 - A5 - C6 - - -',
      'D6 - - - C6 - A5 - F5 - A5 - D6 - - -', 'F6 - - - E6 - D6 - A#5 - - - D6 - - -',
      'G5 - A#5 - D6 - G6 - F6 - D6 - A#5 - G5 -', 'A5 - - - C#6 - - - E6 - - - . . . .'
    ]
  },
  menu: {
    bpm: 118,
    chords: 'C Am F G C Am F G',
    lead: [
      'C5 - E5 - G5 - E5 - C6 - - - G5 - - -', 'A5 - - - G5 - E5 - C5 - - - E5 - - -',
      'F5 - A5 - C6 - A5 - F5 - - - A5 - G5 -', 'G5 - - - - - - - D5 - G5 - B5 - - -',
      'C6 - - - B5 - C6 - E6 - - - C6 - - -', 'A5 - - - B5 - C6 - E5 - - - A5 - - -',
      'F5 - G5 - A5 - C6 - B5 - A5 - G5 - F5 -', 'G5 - - - D5 - - - G5 - - - . . . .'
    ]
  }
};
const CHORD = {
  C: [0, 4, 7], Am: [9, 12, 16], F: [5, 9, 12], G: [7, 11, 14], E: [4, 8, 11], Em: [4, 7, 11], Dm: [2, 5, 9], Bb: [10, 14, 17], Gm: [7, 10, 14], A: [9, 13, 16]
};
const Music = {
  song: null, name: '', step: 0, next: 0, timer: null, rate: 1, parsed: {},
  parse(name) {
    if (this.parsed[name]) return this.parsed[name];
    const s = SONGS[name];
    const lead = [];
    s.lead.forEach((bar, b) => {
      const toks = bar.trim().split(/\s+/);
      toks.forEach((tk, i) => {
        if (tk === '-' || tk === '.') return;
        let len = 1; while (toks[i + len] === '-') len++;
        lead.push({ step: b * 16 + i, m: nm(tk), len });
      });
    });
    const out = { bpm: s.bpm, chords: s.chords.split(' '), lead, bars: s.lead.length };
    this.parsed[name] = out;
    return out;
  },
  play(name) {
    if (!Snd.ok) { this.pending = name; return; }
    if (this.name === name && this.timer) return;
    this.stop();
    this.name = name; this.song = this.parse(name); this.step = 0; this.next = Snd.now() + 0.08; this.rate = 1;
    this.timer = setInterval(() => this.tick(), 30);
  },
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; this.name = ''; },
  tick() {
    if (!Snd.ok || Snd.ctx.state !== 'running') { this.next = Snd.now() + 0.05; return; }
    const sp = 60 / this.song.bpm / 4 / this.rate;
    if (this.next < Snd.now() - 0.25) this.next = Snd.now() + 0.05;
    while (this.next < Snd.now() + 0.12) {
      this.playStep(this.step, this.next, sp);
      this.next += sp;
      this.step = (this.step + 1) % (this.song.bars * 16);
    }
  },
  playStep(st, t, sp) {
    if (!Store.data.music || Store.data.muted) return;
    const S = this.song, bar = Math.floor(st / 16), i = st % 16;
    const ch = CHORD[S.chords[bar % S.chords.length]] || CHORD.C;
    const root = 36 + ch[0];
    for (const n of S.lead) if (n.step === st) Snd.osc('p25', mtof(n.m), t, sp * n.len * 0.92, 0.11, Snd.mus, { vib: n.len >= 3, r: 0.03 });
    if (i % 2 === 0) Snd.osc('triangle', mtof(root + (i % 4 === 2 ? 12 : 0)), t, sp * 1.7, 0.34, Snd.mus, { r: 0.02 });
    const arp = ch[(i % 4 === 3 ? 1 : i % 4)] + 60 + (i % 8 >= 4 ? 12 : 0);
    Snd.osc('p12', mtof(arp), t, sp * 0.8, 0.03, Snd.mus, { r: 0.01 });
    const busy = this.name === 'race' || this.name === 'space';
    if (i === 0 || i === 8 || (busy && i === 10)) { Snd.osc('sine', 150, t, 0.11, 0.5, Snd.mus, { slide: 45, slideT: 0.1, r: 0.03 }); }
    if (i === 4 || i === 12) Snd.noise(t, 0.12, 0.22, 'bandpass', 1800, 900, 0.8, Snd.mus);
    if (busy ? i % 2 === 1 : i % 4 === 2) Snd.noise(t, 0.035, 0.08, 'highpass', 7000, null, 1, Snd.mus);
  }
};

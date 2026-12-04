// ============================================================
//  input: keyboard, gamepad and the on-screen thumb buttons.
//  Touch racing layout (each side): NITRO / 드리프트 / steer.
//  The car accelerates by itself; both arrows together = brake.
// ============================================================
const Input = {
  keys: new Set(), hits: new Set(), touch: false,
  held: new Map(),   // pointerId -> touch button element
  padBtn: [], padPrevBtn: [], padAx: [0, 0], padOn: false, _ax: 0,
  drive: { steer: 0, throttleKey: false, brake: false, drift: false, driftHit: false, nitroHit: false },
  menu: { left: false, right: false, up: false, down: false, ok: false, back: false, pause: false },
  tapped: false, _driftTap: false, _nitroTap: false,
  init() {
    let coarse = false;
    try { coarse = matchMedia('(pointer: coarse)').matches; } catch (e) { /* ignore */ }
    this.setTouch(coarse);
    for (const ev of ['touchend', 'click', 'keyup']) addEventListener(ev, () => Snd.unlock(), { passive: true });
    const gameKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'Escape'];
    addEventListener('keydown', e => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      if (gameKeys.includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.hits.add(e.code);
      this.keys.add(e.code);
      if (this.touch) this.setTouch(false);
      Snd.unlock();
    });
    addEventListener('keyup', e => { this.keys.delete(e.code); });
    addEventListener('blur', () => { this.keys.clear(); this.held.clear(); this.paint(); });
    addEventListener('pointerdown', e => {
      this.tapped = true;
      if (e.pointerType === 'touch' || e.pointerType === 'pen') { if (!this.touch) this.setTouch(true); }
      Snd.unlock();
    }, { capture: true, passive: true });
    // the thumb buttons; a thumb may slide from one button to its neighbour
    for (const b of document.querySelectorAll('#touch .tb')) {
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        try { b.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
        this.press(e.pointerId, b);
      }, { passive: false });
      b.addEventListener('pointermove', e => {
        if (!this.held.has(e.pointerId)) return;
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const nb = el && el.closest ? el.closest('#touch .tb') : null;
        if (nb && nb !== this.held.get(e.pointerId)) this.press(e.pointerId, nb);
      });
      const up = e => { if (this.held.delete(e.pointerId)) this.paint(); };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('lostpointercapture', up);
      b.addEventListener('contextmenu', e => e.preventDefault());
    }
    document.getElementById('gl').addEventListener('contextmenu', e => e.preventDefault());
  },
  setTouch(v) {
    this.touch = v;
    document.body.classList.toggle('touch', v);
  },
  press(id, el) {
    const prev = this.held.get(id), k = el.dataset.k;
    this.held.set(id, el);
    if (!prev || prev.dataset.k !== k) {
      if (k === 'drift') this._driftTap = true;
      if (k === 'nitro') this._nitroTap = true;
    }
    this.paint();
  },
  paint() {
    const on = new Set(this.held.values());
    for (const b of document.querySelectorAll('#touch .tb')) b.classList.toggle('on', on.has(b));
  },
  touchState() {
    const s = { left: false, right: false, drift: false, nitro: false };
    for (const el of this.held.values()) s[el.dataset.k] = true;
    return s;
  },
  anyDriveTouch() { return this.held.size > 0; },
  down(...codes) { return codes.some(c => this.keys.has(c)); },
  hit(...codes) { return codes.some(c => this.hits.has(c)); },
  pollPad() {
    this.padOn = false;
    let gp = null;
    try { const list = navigator.getGamepads ? navigator.getGamepads() : []; for (const g of list) if (g && g.connected) { gp = g; break; } } catch (e) { gp = null; }
    this.padPrevBtn = this.padBtn;
    if (!gp) { this.padBtn = []; this.padAx = [0, 0]; return; }
    this.padOn = true;
    this.padBtn = gp.buttons.map(b => (typeof b === 'object' ? b.value : b));
    const ax = gp.axes[0] || 0;
    this.padAx = [Math.abs(ax) < 0.15 ? 0 : ax, gp.axes[1] || 0];
    if (this.touch && this.padBtn.some(v => v > 0.5)) this.setTouch(false);
  },
  pb(i) { return (this.padBtn[i] || 0) > 0.5; },
  pbHit(i) { return (this.padBtn[i] || 0) > 0.5 && !((this.padPrevBtn[i] || 0) > 0.5); },
  poll() {
    this.pollPad();
    const m = this.menu;
    m.left = this.hit('ArrowLeft', 'KeyA') || this.pbHit(14) || (this.padAx[0] < -0.6 && !(this._ax < -0.6));
    m.right = this.hit('ArrowRight', 'KeyD') || this.pbHit(15) || (this.padAx[0] > 0.6 && !(this._ax > 0.6));
    m.up = this.hit('ArrowUp', 'KeyW') || this.pbHit(12);
    m.down = this.hit('ArrowDown', 'KeyS') || this.pbHit(13);
    m.ok = this.hit('Enter', 'Space') || this.pbHit(0) || this.pbHit(9);
    m.back = this.hit('Escape', 'Backspace') || this.pbHit(1);
    m.pause = this.hit('Escape', 'KeyP') || this.pbHit(9);
    this._ax = this.padAx[0];
    const d = this.drive;
    const kL = this.down('ArrowLeft', 'KeyA'), kR = this.down('ArrowRight', 'KeyD');
    let steer = (kR ? 1 : 0) - (kL ? 1 : 0);
    if (this.padOn && this.padAx[0]) steer = this.padAx[0];
    if (this.padOn && this.pb(14)) steer = -1;
    if (this.padOn && this.pb(15)) steer = 1;
    let brake = this.down('ArrowDown', 'KeyS') || (this.padOn && ((this.padBtn[6] || 0) > 0.4 || this.pb(1)));
    let drift = this.down('Space', 'ShiftLeft', 'ShiftRight', 'KeyX', 'KeyZ') || (this.padOn && (this.pb(2) || this.pb(5) || this.pb(4) || this.pb(0)));
    let driftHit = this.hit('Space', 'ShiftLeft', 'ShiftRight', 'KeyX', 'KeyZ') || (this.padOn && (this.pbHit(2) || this.pbHit(5) || this.pbHit(4) || this.pbHit(0))) || this._driftTap;
    let nitroHit = this.hit('ArrowUp', 'KeyW', 'KeyN', 'KeyC') || (this.padOn && this.pbHit(3)) || this._nitroTap;
    const ts = this.touchState();
    if (ts.left || ts.right) steer = (ts.right ? 1 : 0) - (ts.left ? 1 : 0);
    if (ts.left && ts.right) brake = true;
    if (ts.drift) drift = true;
    d.steer = steer; d.brake = brake; d.drift = drift; d.driftHit = driftHit; d.nitroHit = nitroHit;
    d.throttleKey = this.down('ArrowUp', 'KeyW') || ts.nitro || (this.padOn && ((this.padBtn[7] || 0) > 0.5 || this.pb(3)));
  },
  endFrame() { this.hits.clear(); this._driftTap = false; this._nitroTap = false; this.tapped = false; }
};

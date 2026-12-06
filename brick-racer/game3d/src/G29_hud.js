// ============================================================
//  HUD + menus: everything 2D is plain DOM over the WebGL canvas
// ============================================================
const $ = id => document.getElementById(id);
const KMH = 1.2;   // map units per second -> shown km/h

const Hud = {
  vis: {}, txt: {}, msgTimer: 0, msgOut: 0, dragX: 0, dragId: null, dragAcc: 0, mapPts: null, mapT: 0,
  init() {
    $('bPause').addEventListener('click', () => { if (Game.mode === 'race' && Game.race && !Game.race.attract && Game.race.phase !== 'done') Game.setPaused(!Game.paused); });
    $('bSound').addEventListener('click', e => { e.stopPropagation(); Game.toggleMute(); });
    $('sTitle').addEventListener('click', () => Game.titleTap());
    $('bDiff').addEventListener('click', () => Game.cycleDiff());
    $('bRename').addEventListener('click', () => { Sfx.ui(); NameBox.show(Game.sel.idx); });
    $('bPrev').addEventListener('click', () => Game.switchCar(-1));
    $('bNext').addEventListener('click', () => Game.switchCar(1));
    $('bSelBack').addEventListener('click', () => { Sfx.back(); Game.toTitle(); });
    $('bSelGo').addEventListener('click', () => Game.startRace());
    $('bTrkBack').addEventListener('click', () => { Sfx.back(); Game.toSelect(); });
    $('bAgain').addEventListener('click', () => Game.again());
    $('bResCar').addEventListener('click', () => { Sfx.back(); Game.toSelect(); });
    $('bResTitle').addEventListener('click', () => { Sfx.back(); Game.toTitle(); });
    // drag the car around on the turntable
    const sel = $('sSelect');
    sel.addEventListener('pointerdown', e => {
      if (e.target.closest('button') || e.target.closest('.sel-info')) return;
      this.dragId = e.pointerId; this.dragX = e.clientX;
      try { sel.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
    });
    sel.addEventListener('pointermove', e => { if (this.dragId !== e.pointerId) return; this.dragAcc += e.clientX - this.dragX; this.dragX = e.clientX; });
    const up = e => { if (this.dragId === e.pointerId) this.dragId = null; };
    sel.addEventListener('pointerup', up); sel.addEventListener('pointercancel', up);
    this.mapCv = $('hMap'); this.mapCx = this.mapCv.getContext('2d');
    this.syncSound();
  },
  // set hidden / text / class only when it changes (no layout churn)
  show_(id, on) { if (this.vis[id] !== on) { this.vis[id] = on; $(id).hidden = !on; } },
  text(id, s) { if (this.txt[id] !== s) { this.txt[id] = s; $(id).textContent = s; } },
  sty(k, el, prop, v) { if (this.vis[k] !== v) { this.vis[k] = v; el.style[prop] = v; } },
  // light mode has no post pass, so screen flashes are a plain DOM layer that only exists while it shows
  flashFx(c, a) {
    a = Math.round(Math.min(0.8, a) * 20) / 20;
    const v = a > 0 ? 'rgba(' + [c.r, c.g, c.b].map(x => Math.round(255 * Math.pow(clamp(x, 0, 1), 1 / 2.2))).join(',') + ',' + a + ')' : '';
    if (this.vis.flashFx === v) return;
    this.vis.flashFx = v; const e = $('flashfx'); e.style.background = v; e.style.display = v ? 'block' : 'none';
  },
  cls(id, c, on) { const k = id + '.' + c; if (this.vis[k] !== on) { this.vis[k] = on; $(id).classList.toggle(c, on); } },
  onResize() { /* CSS does the layout */ },
  // ---------- which layers are visible ----------
  sync() {
    const m = Game.mode, R = Game.race, racing = m === 'race' && R && !R.attract;
    this.show_('sLoad', m === 'loading');
    this.show_('sTitle', m === 'title');
    this.show_('sSelect', m === 'select');
    this.show_('sTrack', m === 'track');
    this.show_('hud', racing && R.phase !== 'done');
    this.show_('touch', racing && Input.touch && !Game.paused && R.phase !== 'done');
    this.show_('lights', racing && (R.phase === 'intro' || R.phase === 'count' || (R.phase === 'run' && R.time < 0.8)) && !Game.paused);
    this.show_('sPause', racing && Game.paused);
    this.show_('sResult', racing && R.phase === 'done' && !!Game.results);
    this.show_('msg', m === 'race');
    this.show_('pops', racing);
  },
  // ---------- loading ----------
  loading(p, msg, err) {
    $('loadBar').style.width = Math.round(p * 100) + '%';
    this.text('loadMsg', err ? '앗, 문제가 생겼어요: ' + err : msg + ' ' + Math.round(p * 100) + '%');
  },
  // ---------- big centre messages ----------
  show(text, sub, col, dur) {
    const box = $('msg');
    box.innerHTML = '';
    const el = document.createElement('span');
    el.className = 'm'; el.style.color = col || '#ffffff';
    el.textContent = text;
    if (sub) { const s = document.createElement('small'); s.textContent = sub; el.appendChild(s); }
    box.appendChild(el);
    this.msgEl = el; this.msgTimer = dur || 1.2;
  },
  clearMsg() { $('msg').innerHTML = ''; this.msgEl = null; this.msgTimer = 0; },
  cut() { const f = $('flashcut'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 110); },
  coinPulse() { const e = document.querySelector('.hud-coins'); e.classList.remove('pulse'); void e.offsetWidth; e.classList.add('pulse'); },
  nitroFired() { const e = $('hNitroBox'); e.classList.remove('fired'); void e.offsetWidth; e.classList.add('fired'); },
  nitroDenied() { const e = $('hNitroBox'); e.classList.remove('deny'); void e.offsetWidth; e.classList.add('deny'); },
  syncSound() { const b = $('bSound'); b.classList.toggle('off', !!Store.data.muted); b.textContent = Store.data.muted ? '×' : '♪'; },
  // ---------- race HUD ----------
  update(dt) {
    if (this.msgTimer > 0) {
      this.msgTimer -= dt;
      if (this.msgTimer <= 0 && this.msgEl) { const el = this.msgEl; el.classList.add('out'); setTimeout(() => { if (el.parentNode) el.remove(); }, 320); this.msgEl = null; }
    }
    const R = Game.race, p = Game.player;
    if (!R || R.attract || !p) return;
    this.text('hPos', String(p.place_ || 1));
    this.text('hPosOf', String(Game.cars.length));
    if (this.lastPlace !== p.place_) { if (this.lastPlace) { const e = document.querySelector('.pos'); e.classList.remove('pulse'); void e.offsetWidth; e.classList.add('pulse'); } this.lastPlace = p.place_; }
    this.text('hLap', clamp(Math.max(1, p.lap), 1, LAPS) + '/' + LAPS);
    this.text('hTime', fmtTime(p.finished ? p.finishT : R.time));
    const best = p.lapTimes.length ? Math.min(...p.lapTimes) : (Store.data.best[recKey(p.def.id, TrackDef.id)] || {}).lap;
    this.text('hBest', fmtTime(best === undefined ? NaN : best));
    const kmh = Math.round(Math.max(0, p.fwdSpeed) * KMH);
    this.text('hSpd', String(kmh));
    const frac = clamp(Math.max(0, p.fwdSpeed) / (p.def.maxV * 1.5), 0, 1);
    this.sty('arc', $('hArc'), 'strokeDashoffset', String(Math.round(277 * (1 - frac))));
    this.cls('hSpeedBox', 'boosting', p.boostT > 0 || p.nitroT > 0);
    // nitro gauge
    this.sty('nitro', $('hNitro'), 'width', (Math.round((p.nitroT > 0 && p.nitro < 0.01 ? clamp(p.nitroT / (p.nitroBig ? 3.1 : 1.6), 0, 1) : p.nitro) * 200) / 2) + '%');
    const ready = p.nitro >= 1 / 3 - 1e-4, full = p.nitro >= 0.995 || (p.nitroBig && p.nitroT > 0);
    this.cls('hNitroBox', 'ready', ready); this.cls('hNitroBox', 'full', full);
    if (this.nitroReady !== ready) { this.nitroReady = ready; for (const b of document.querySelectorAll('.tb.nitro')) b.classList.toggle('ready', ready); }
    this.text('hCoins', String(p.coins));
    // drift charge
    const dr = $('hDrift');
    const on = p.driftOn;
    this.cls('hDrift', 'on', on);
    if (on) {
      const lv = p.driftLv, a = lv === 0 ? 0 : DRIFT_LV[lv - 1], b = DRIFT_LV[Math.min(2, lv)];
      const f = lv >= 3 ? 1 : clamp((p.driftCharge - a) / (b - a), 0, 1);
      const i = dr.firstElementChild;
      this.sty('dw', i, 'width', (Math.round(f * 200) / 2) + '%');
      const dc = ['#ffffff', '#7fe0ff', '#ffd23a', '#ff7ae6'][lv];
      this.sty('db', i, 'background', dc); this.sty('dc', i, 'color', dc);
    }
    // start lights
    if (R.phase === 'intro' || R.phase === 'count' || R.phase === 'run') {
      const n = R.phase === 'count' ? clamp(Math.floor((3 - R.countdown) / 0.6) + 1, 0, 5) : 0;
      const go = R.phase === 'run';
      if (this.lampN !== n || this.lampGo !== go) {
        this.lampN = n; this.lampGo = go;
        document.querySelectorAll('.lamps i').forEach((e, i) => e.classList.toggle('on', i < n && !go));
        document.querySelector('.lamps').classList.toggle('go', go);
        Scenery.setLamps(n, go);
      }
      const hint = R.phase === 'intro' ? '화면을 누르면 바로 출발 준비!' : R.phase === 'count' && R.countdown < 1.3 ? (Input.touch ? '지금 드리프트 버튼! 로켓 스타트' : '지금 Space! 로켓 스타트') : '';
      this.text('lightsHint', hint);
      this.cls('lightsHint', 'blink', R.phase === 'count' && R.countdown < 1.3);
    }
    this.mapT -= dt;
    if (this.mapT <= 0) { this.mapT = 1 / 30; this.drawMap(); }
  },
  // ---------- minimap ----------
  buildMap() {
    const cv = this.mapCv, W = 400, H = 300;
    cv.width = W; cv.height = H;
    const pad = 26, sc = Math.min((W - pad * 2) / MW, (H - pad * 2) / MH);
    this.mapSc = sc; this.mapOx = (W - MW * sc) / 2; this.mapOy = (H - MH * sc) / 2;
    const bg = newCanvas(W, H), x = bg.getContext('2d');
    const P = Track.pts, path = () => { x.beginPath(); P.forEach((p, i) => { const X = this.mapOx + p.x * sc, Y = this.mapOy + p.y * sc; if (i) x.lineTo(X, Y); else x.moveTo(X, Y); }); x.closePath(); };
    x.lineJoin = 'round'; x.lineCap = 'round';
    x.strokeStyle = 'rgba(6,9,20,0.85)'; x.lineWidth = 17; path(); x.stroke();
    x.strokeStyle = TrackDef.theme === 'space' ? '#5cecff' : '#ffffff'; x.lineWidth = 9; path(); x.stroke();
    x.strokeStyle = TrackDef.theme === 'space' ? '#26304e' : '#59606c'; x.lineWidth = 5.5; path(); x.stroke();
    const p0 = P[0], X0 = this.mapOx + p0.x * sc, Y0 = this.mapOy + p0.y * sc;
    x.save(); x.translate(X0, Y0); x.rotate(p0.a); x.fillStyle = '#ffd23a'; x.fillRect(-2, -9, 4, 18); x.restore();
    this.mapBg = bg;
  },
  drawMap() {
    if (!this.mapBg) return;
    const x = this.mapCx, W = 400, H = 300, sc = this.mapSc;
    x.clearRect(0, 0, W, H);
    x.drawImage(this.mapBg, 0, 0);
    const cars = Game.cars.slice().sort((a, b) => (a.player ? 1 : 0) - (b.player ? 1 : 0));
    for (const c of cars) {
      const X = this.mapOx + c.x * sc, Y = this.mapOy + c.y * sc, r = c.player ? 9 : 6.5;
      x.beginPath(); x.arc(X, Y, r + 2.5, 0, TAU); x.fillStyle = '#060914'; x.fill();
      x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fillStyle = c.player ? '#ffd23a' : c.def.color; x.fill();
      if (c.player) { x.lineWidth = 2.5; x.strokeStyle = '#ffffff'; x.stroke(); }
    }
  },
  // ---------- pause ----------
  showPause() {
    const box = $('pauseMenu');
    box.innerHTML = '';
    Game.pauseItems().forEach(([label, fn], i) => {
      const b = document.createElement('button');
      b.className = 'btn' + (i === 0 ? ' go' : ' ghost');
      b.textContent = label;
      b.addEventListener('click', () => { Sfx.ui(); fn(); });
      box.appendChild(b);
    });
    this.pauseFocus(0);
  },
  pauseFocus(i) { const bs = $('pauseMenu').children; if (bs[i]) bs[i].focus({ preventScroll: true }); },
  // ---------- car select ----------
  fillSelect(idx) {
    const def = CAR_DEFS[idx];
    this.text('selName', carName(idx));
    this.text('selTag', def.tag);
    this.text('selDesc', def.desc);
    const labels = ['최고속도', '가속', '핸들링', '무게'], cols = ['#ff7a1a', '#ffd23a', '#38e1ff', '#ff3b4e'];
    const st = $('selStats');
    st.innerHTML = '';
    def.stats.forEach((v, i) => {
      const l = document.createElement('span'); l.textContent = labels[i];
      const b = document.createElement('span'); b.className = 'b'; b.style.setProperty('--c', cols[i]);
      for (let k = 0; k < 5; k++) { const e = document.createElement('i'); if (k < v) e.className = 'on'; b.appendChild(e); }
      st.append(l, b);
    });
    const rec = Store.data.best[recKey(def.id, TrackDef.id)];
    this.text('selRec', rec ? '내 기록 ' + fmtTime(rec.total) + ' · 최고 ' + rec.place + '위' : '아직 기록이 없어요');
    this.fillDiff();
    this.text('selHint', Input.touch ? '끌어서 돌려 볼 수 있어요' : '← → 차 바꾸기 · ↑↓ 난이도 · Enter 다음 · N 이름');
  },
  fillDiff() {
    const d = Store.data.diff | 0, b = $('bDiff');
    b.textContent = '난이도: ' + DIFFS[d].name;
    b.className = 'chip d' + d;
  },
  takeDrag() { const d = this.dragAcc; this.dragAcc = 0; return this.dragId !== null || d ? -d * 0.012 : null; },
  // ---------- track select ----------
  fillTracks() {
    const box = $('trackCards');
    box.innerHTML = '';
    const car = CAR_DEFS[Store.data.car] || CAR_DEFS[0];
    TRACKS.forEach((T, i) => {
      const b = document.createElement('button');
      b.className = 'card' + (Game.trkSel === i ? ' sel' : '');
      const cv = document.createElement('canvas');
      const h3 = document.createElement('h3'); h3.textContent = T.name;
      const p = document.createElement('p'); p.textContent = T.desc;
      const r = document.createElement('p'); r.className = 'rec';
      const rec = Store.data.best[recKey(car.id, T.id)];
      r.textContent = rec ? '내 기록 ' + fmtTime(rec.total) + ' · 최고 ' + rec.place + '위' : '아직 안 달려 봤어요';
      b.append(cv, h3, p, r);
      b.addEventListener('click', () => { Game.trkSel = i; Game.chooseTrack(i); });
      b.addEventListener('pointerenter', () => { Game.trkSel = i; this.markTrack(); });
      box.appendChild(b);
      requestAnimationFrame(() => drawTrackPreview(cv, i));
    });
  },
  markTrack() { [...$('trackCards').children].forEach((c, i) => c.classList.toggle('sel', i === Game.trkSel)); },
  // ---------- results ----------
  showResults(Rs) {
    const h = $('resPlace');
    h.textContent = Rs.place === 1 ? '우승!' : Rs.place + '위';
    h.classList.toggle('win', Rs.place === 1);
    const ol = $('resList');
    ol.innerHTML = '';
    Rs.list.forEach((r, i) => {
      const li = document.createElement('li');
      if (r.player) li.className = 'me'; if (r.est) li.classList.add('est');
      const n = document.createElement('b'); n.textContent = String(i + 1);
      const nm = document.createElement('span');
      const sw = document.createElement('i'); sw.className = 'sw'; sw.style.background = r.car.def.color;
      nm.append(sw, document.createTextNode(r.name + (r.player ? ' (나)' : '')));
      const t = document.createElement('span'); t.className = 't'; t.textContent = (r.est ? '~' : '') + fmtTime(r.time);
      li.append(n, nm, t);
      ol.appendChild(li);
    });
    $('resLaps').textContent = Game.player.lapTimes.map((l, i) => (i + 1) + '랩 ' + fmtTime(l)).join('   ');
    $('resInfo').textContent = '최고 랩 ' + fmtTime(Rs.bestLap) + '  ·  스터드 ' + Rs.coins + '개';
    $('resRec').textContent = Rs.newTotal ? '★ 신기록! ★' : Rs.newLap ? '★ 최고 랩 신기록! ★' : TIPS[Game.tip];
    setTimeout(() => { try { $('bAgain').focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 50);
  }
};

// small top-down picture of a track for the track cards
function drawTrackPreview(cv, i) {
  const r = cv.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(60, Math.round(r.width * dpr)), h = Math.max(40, Math.round(r.height * dpr));
  cv.width = w; cv.height = h;
  const x = cv.getContext('2d'), T = TRACKS[i], space = T.theme === 'space';
  const g = x.createLinearGradient(0, 0, 0, h);
  if (space) { g.addColorStop(0, '#0b0d22'); g.addColorStop(1, '#1a1440'); } else { g.addColorStop(0, '#2f7a3a'); g.addColorStop(1, '#4fa344'); }
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  const rng = makeRng(i + 9);
  if (space) for (let n = 0; n < (w * h) / 300; n++) { x.fillStyle = rng() < 0.8 ? 'rgba(255,255,255,0.8)' : '#9fc0ff'; x.fillRect(rng() * w, rng() * h, 1.5, 1.5); }
  const sc = Math.min((w - 24) / MW, (h - 24) / MH), ox = (w - MW * sc) / 2, oy = (h - MH * sc) / 2;
  x.save(); x.translate(ox, oy); x.scale(sc, sc);
  for (const wa of T.water) {
    x.fillStyle = x.strokeStyle = space ? '#02030a' : '#2a7fd4';
    if (wa.e) { const [ex, ey, rx, ry, rot] = wa.e; x.beginPath(); x.ellipse(ex, ey, rx, ry, rot, 0, TAU); x.fill(); if (space) { x.strokeStyle = '#60e2ff'; x.lineWidth = 14; x.stroke(); } }
    else { x.lineWidth = wa.w; x.lineCap = 'round'; x.beginPath(); wa.line.forEach((p, k) => (k ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke(); }
  }
  const pts = splineLoop(T.ctrl, 16);
  const loop = () => { x.beginPath(); pts.forEach((p, k) => (k ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); };
  x.lineJoin = 'round';
  x.strokeStyle = 'rgba(6,9,20,0.9)'; x.lineWidth = RH * 2 + 44; loop(); x.stroke();
  x.strokeStyle = space ? '#5cecff' : '#f4f4ec'; x.lineWidth = RH * 2 + 18; loop(); x.stroke();
  x.strokeStyle = space ? '#2a2e44' : '#5d626c'; x.lineWidth = RH * 2; loop(); x.stroke();
  x.fillStyle = '#ffd43c'; x.fillRect(T.startAt[0] - 14, T.startAt[1] - RH - 10, 28, RH * 2 + 20);
  x.restore();
}

// ---------- rename box (real text input, works with Korean IME) ----------
const NameBox = {
  open: false, idx: 0,
  show(idx) {
    this.open = true; this.idx = idx;
    const box = $('nameBox'), inp = $('nameInput');
    box.hidden = false;
    inp.value = carName(idx);
    setTimeout(() => { try { inp.focus(); inp.select(); } catch (e) { /* ignore */ } }, 30);
  },
  close(save) {
    const inp = $('nameInput');
    if (save) {
      const v = inp.value.replace(/\s+/g, ' ').trim().slice(0, 10);
      Store.data.names = Store.data.names || [null, null, null];
      Store.data.names[this.idx] = v || null;
      Store.save();
      Sfx.select();
      Hud.fillSelect(this.idx);
    }
    $('nameBox').hidden = true;
    inp.blur();
    this.open = false;
  },
  init() {
    $('nameForm').addEventListener('submit', e => { e.preventDefault(); this.close(true); });
    $('nameCancel').addEventListener('click', () => this.close(false));
    $('nameReset').addEventListener('click', () => { $('nameInput').value = CAR_DEFS[this.idx].name; });
  }
};

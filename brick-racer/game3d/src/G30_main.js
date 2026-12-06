// ============================================================
//  game flow: loading -> title -> garage -> track -> race -> results
// ============================================================
const STEP = 1 / 120;
const TIPS = ['드리프트 버튼을 누른 채 꺾으면 불꽃 색이 바뀌어요!', '보라색 불꽃에서 손을 떼면 울트라 부스트!', '점프대에서 드리프트를 누르면 공중 트릭!',
  '금색 스터드를 모으면 조금씩 더 빨라져요', '출발 신호 직전에 드리프트 버튼을 누르면 로켓 스타트!', '노란 화살표 패드를 밟으면 부스트!',
  '드리프트하면 니트로 게이지가 차요', '니트로 게이지를 꽉 채워서 쓰면 슈퍼 니트로!'];
function recKey(defId, trackId) { return defId + '_' + Store.data.diff + (trackId === 'meadow' ? '' : '_' + trackId); }

const Game = {
  mode: 'loading', t: 0, cars: [], player: null, race: null, paused: false, acc: 0, slowmo: 0, results: null, tip: 0,
  views: new Map(), sel: { idx: 0 }, trkSel: 0, trackIdx: -1, pauseSel: 0,
  load: { p: 0, msg: '', gen: null, done: false, err: null, then: null },
  // ---------- loading ----------
  *trackGen(idx, p0, p1) {
    const space = TRACKS[idx].theme === 'space';
    const msgs = space ? ['달 바닥판 까는 중...', '크레이터 파는 중...', '로켓 세우는 중...', '별 붙이는 중...'] : ['바닥판 까는 중...', '나무 심는 중...', '도로 타일 붙이는 중...', '하늘 칠하는 중...'];
    const P = f => p0 + (p1 - p0) * f;
    TrackDef = TRACKS[idx]; this.trackIdx = -1;
    this.load.msg = msgs[0]; yield P(0.02);
    Track.build(); yield P(0.06);
    const rng = makeRng(TrackDef.seed);
    Track.bake(rng); this.load.msg = msgs[1]; yield P(0.2);
    World.buildScenery(rng); yield P(0.28);
    Track.buildCollision(World.statics); yield P(0.34);
    Track.buildRacingLine(); World.setupTrackItems(); yield P(0.4);
    let k = 0;
    for (const f of World3.build()) {
      if (f > 0.4) this.load.msg = msgs[2];
      if (f > 0.7) this.load.msg = msgs[3];
      yield P(0.4 + 0.58 * f);
      k++;
    }
    Hud.buildMap();
    this.trackIdx = idx;
    yield P(1);
  },
  *loader() {
    this.load.msg = '브릭 상자 여는 중...'; yield 0.01;
    // the sponsor boards are drawn with the display font: wait for it (at most 3 s)
    let fontsOk = !(document.fonts && document.fonts.load);
    if (!fontsOk) Promise.all([document.fonts.load('76px "Black Han Sans"', '브릭 레이서'), document.fonts.load('40px "Russo One"', 'START')]).then(() => { fontsOk = true; }, () => { fontsOk = true; });
    const tf = performance.now();
    while (!fontsOk && performance.now() - tf < 3000) yield -1;
    let ti = Store.data.track | 0;
    if (!(ti >= 0 && ti < TRACKS.length)) ti = 0;
    yield* this.trackGen(ti, 0.02, 0.75);
    const msgs = ['바퀴 끼우는 중...', '미니피규어 태우는 중...'];
    let k = 0;
    for (const def of ALL_DEFS) { this.viewFor(def); k++; this.load.msg = msgs[k % 2]; yield 0.75 + 0.2 * k / ALL_DEFS.length; }
    this.load.msg = '엔진 데우는 중...';
    yield 0.97;
    this.warm();
    yield 1;
  },
  // render one hidden frame so the GPU compiles every shader during loading, not mid-race
  warm() {
    try {
      const P = Track.at(-40);
      Cam.pos.set(P.x - Math.cos(P.a) * 60, 20, P.y - Math.sin(P.a) * 60); Cam.look.set(P.x, 6, P.y); Cam.fov = 60; Cam.apply();
      for (const v of this.views.values()) v.root.visible = true;
      World3.update(0, 0.016, { x: P.x, z: P.y });
      Fx.prepare(GFX.cam);
      GFX.render(GFX.scene, GFX.cam);
      for (const v of this.views.values()) v.root.visible = false;
    } catch (e) { console.warn(e); }
  },
  viewFor(def) {
    let v = this.views.get(def.id);
    if (!v) { v = new CarView(def); v.root.visible = false; GFX.scene.add(v.root); this.views.set(def.id, v); }
    return v;
  },
  runLoader(budget) {
    if (!this.load.gen) this.load.gen = this.loader();
    const t0 = performance.now();
    try {
      while (performance.now() - t0 < budget) {
        const r = this.load.gen.next();
        if (r.done) {
          this.load.done = true;
          const then = this.load.then; this.load.then = null;
          if (then) then(); else this.toTitle();
          return;
        }
        if (r.value < 0) break;   // waiting for something async: try again next frame
        this.load.p = r.value;
      }
    } catch (e) { this.load.err = String(e && e.message || e); console.error(e); }
    Hud.loading(this.load.p, this.load.msg, this.load.err);
  },
  loadTrack(idx, then) {
    if (this.trackIdx === idx) { then(); return; }
    EngineSnd.stop();
    Fx.clear();
    this.mode = 'loading';
    this.load = { p: 0, msg: '', gen: this.trackGen(idx, 0, 1), done: false, err: null, then };
    Hud.loading(0, '', null);
  },
  // ---------- races ----------
  newRace(selIdx, attract) {
    World.resetItems();
    Fx.clear();
    Hud.clearMsg();
    const diff = DIFFS[Store.data.diff] || DIFFS[1];
    // the other cars the kid built race too; karts fill the grid up to six
    const rivalIdx = CAR_DEFS.map((_, i) => i).filter(i => i !== selIdx), nr = rivalIdx.length;
    const defs = [CAR_DEFS[selIdx]].concat(rivalIdx.map(i => CAR_DEFS[i]), KART_DEFS.slice(0, 5 - nr));
    const cars = defs.map((d, i) => new Car(d, i === 0 && !attract));
    cars[0].name = carName(selIdx); rivalIdx.forEach((ci, k) => { cars[1 + k].name = carName(ci); });
    const pslot = attract ? 5 : diff.slot;
    const order = [];
    order[pslot] = cars[0];
    let si = 0;
    const others = [...cars.slice(1, 1 + nr), ...cars.slice(1 + nr).sort(() => Math.random() - 0.5)];
    for (let s = 0; s < 6; s++) if (!order[s]) order[s] = others[si++];
    order.forEach((car, g) => car.place(-26 - g * 26, g % 2 ? 16 : -16));
    cars.forEach((car, i) => {
      car.skillBase = i === 0 && !attract ? 1 : i >= 1 && i <= nr ? diff.rival : lerp(diff.skill[0], diff.skill[1], Math.random());
      if (attract) car.skillBase = 0.9 + Math.random() * 0.1;
      car.skill = car.skillBase;
      const d = car.def, alat = d.turn * 165 * (0.92 + 0.08 * car.skillBase);
      car.vprof = Track.speedProfile(d.maxV * car.skillBase, alat, 300);
      if (attract) car.nitro = Math.random() * 0.6;
    });
    if (!attract) cars[0].vprof = Track.speedProfile(cars[0].def.maxV * 0.97, cars[0].def.turn * 160, 300);
    for (const v of this.views.values()) v.root.visible = false;
    for (const car of cars) { car.view = this.viewFor(car.def); car.view.root.visible = true; }
    this.cars = cars; this.player = attract ? null : cars[0];
    const race = {
      attract, phase: attract ? 'run' : 'intro', go: !!attract, countdown: 3, time: 0, introT: 0, introDur: 3.0, finishT: 0, finishOrder: [], cars,
      lastWrong: 0, onLap: car => this.onLap(car)
    };
    this.race = race;
    Scenery.setLamps(0, false);
    if (!attract) {
      Hud.show(TrackDef.name, LAPS + '바퀴 · ' + diff.name, '#ffd23a', 2.6);
      EngineSnd.start(cars[0].def);
      Music.play('menu');
      Cam.intro(cars[0], 0);
      Hud.lastPlace = 0; Hud.lampN = -1; Hud.nitroReady = null;
    } else { Cam.shot = null; }
    this.rank();
    this.acc = 0; this.slowmo = 0; this.results = null; this.paused = false;
  },
  onLap(car) {
    const R = this.race;
    if (R.attract) { if (car.lap > 1) car.lapTimes.push(R.time - car.lapStart); car.lapStart = R.time; return; }
    if (car.lap === 1) { car.lapStart = R.time; return; }
    const lt = R.time - car.lapStart;
    car.lapTimes.push(lt); car.lapStart = R.time;
    if (car.lap > LAPS) {
      car.finished = true; car.finishT = R.time; R.finishOrder.push(car);
      if (car.player) this.onPlayerFinish(car);
      return;
    }
    if (car.player) {
      const best = Math.min(...car.lapTimes), isBest = lt <= best && car.lapTimes.length > 1;
      Fx.popup('LAP ' + (car.lap - 1) + '  ' + fmtTime(lt) + (isBest ? '  최고 랩!' : ''), isBest ? '#ffd23a' : '#ffffff', false);
      if (car.lap === LAPS) { Hud.show('마지막 랩!', 'FINAL LAP', '#ffd23a', 1.8); Sfx.finalLap(); Music.rate = 1.07; }
      else { Hud.show('LAP ' + car.lap + '/' + LAPS, null, '#9fe6ff', 1.3); Sfx.lap(); }
    }
  },
  onPlayerFinish(car) {
    const R = this.race;
    this.rank();
    const place = car.place_;
    R.phase = 'finish'; R.finishT = 0;
    this.slowmo = 1.1;
    Fx.flash = 0.6; Fx.flashCol.setRGB(1, 1, 1);
    Hud.show(place === 1 ? '우승!' : place + '위로 골인!', 'FINISH', place === 1 ? '#ffd23a' : '#ffffff', 3.2);
    Music.stop(); Sfx.finish(place);
    Fx.confetti(car);
    if (World3.U.uCheer) World3.U.uCheer.value = 1.5;
    const key = recKey(car.def.id, TrackDef.id);
    const rec = Store.data.best[key] || {};
    const bestLap = Math.min(...car.lapTimes);
    R.newTotal = !rec.total || car.finishT < rec.total;
    R.newLap = !rec.lap || bestLap < rec.lap;
    Store.data.best[key] = { total: R.newTotal ? car.finishT : rec.total, lap: R.newLap ? bestLap : rec.lap, place: Math.min(place, rec.place || 9) };
    Store.save();
  },
  rank() {
    const R = this.race;
    const order = this.cars.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishT - b.finishT;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.D - a.D;
    });
    order.forEach((c, i) => {
      const np = i + 1;
      if (c.player && c.place_ && np !== c.place_ && R.go && !c.finished) {
        Sfx.overtake(np < c.place_);
        if (np < c.place_) {
          c.addNitro(0.05);
          if (this.t - (this.lastPass || 0) > 0.8) { this.lastPass = this.t; Fx.popup(np === 1 ? '1등이다!' : '추월!', np === 1 ? '#ffd23a' : '#7dff6a', false); }
        }
      }
      c.place_ = np;
    });
    this.order = order;
  },
  makeResults() {
    const R = this.race;
    const list = this.order.map(car => {
      let time = car.finishT, est = false;
      if (!car.finished) { const remain = LAPS * Track.L - car.D; time = R.time + Math.max(0, remain) / 175; est = true; }
      return { car, name: car.name, time, est, player: car.player };
    });
    list.sort((a, b) => a.time - b.time);
    const p = this.player;
    this.results = { list, place: list.findIndex(r => r.player) + 1, bestLap: Math.min(...p.lapTimes), coins: p.coins, t: 0, newTotal: R.newTotal, newLap: R.newLap };
    if (this.results.place === 1) Sfx.fanfare();
    Music.play('menu');
    this.tip = (Math.random() * TIPS.length) | 0;
    Hud.showResults(this.results);
  },
  playerControl(car, dt) {
    const d = Input.drive, c = car.ctrl;
    let steer = d.steer;
    // smart steering: with no input the car keeps to the road (easy: strong, normal: light)
    const assist = [0.55, 0.25, 0][Store.data.diff] || 0;
    if (assist && Math.abs(steer) < 0.05 && !car.driftOn && car.z <= 0) {
      const ta = Track.pts[(car.si + 8) % Track.N].a;
      const want = ta + clamp(-car.lat / RH, -1, 1) * 0.35;
      steer = clamp(angDiff(car.h, want) * 2, -assist, assist);
    }
    // buttons are on/off: turn the wheel in gradually (about 0.25 s to full lock) and let it straighten quickly
    const rate = steer * c.steer >= 0 && Math.abs(steer) > Math.abs(c.steer) ? 4 : 10;
    c.steer += clamp(steer - c.steer, -rate * dt, rate * dt);
    c.brake = d.brake;
    c.throttle = car.burnT > 0 || d.brake ? 0 : 1;
    c.drift = d.drift; c.driftHit = d.driftHit;
    c.nitroHit = d.nitroHit; d.nitroHit = false;   // one tap = one use, even with several physics steps per frame
  },
  raceStep(dt) {
    const R = this.race;
    if (R.phase === 'intro') {
      R.introT += dt;
      if (R.introT >= R.introDur) { R.phase = 'count'; R.countdown = 3; R.lamp = 0; Hud.show('3', null, '#ff5a4a', 0.9); }
    } else if (R.phase === 'count') {
      const prev = Math.ceil(R.countdown);
      R.countdown -= dt;
      const now = Math.ceil(R.countdown);
      if (now !== prev && now > 0) Hud.show(String(now), null, now === 1 ? '#ffd23a' : '#ff5a4a', 0.9);
      const lamp = clamp(Math.floor((3 - R.countdown) / 0.6) + 1, 0, 5);
      if (lamp !== R.lamp && R.countdown > 0) { R.lamp = lamp; Sfx.count(lamp); }
      const d = Input.drive;
      const gas = d.drift || d.throttleKey;
      // rocket start: press within the last 0.55s; holding since before 1.05s = wheelspin
      if (gas) { if (!R.gasHeld) { R.gasHeld = true; R.gasStart = R.countdown; } } else R.gasHeld = false;
      this.player.burnT = gas && R.countdown > 0 ? 0.01 : 0;
      if (R.countdown <= 0) {
        R.phase = 'run'; R.go = true; R.time = 0;
        Sfx.go(); Hud.show('출발!', 'GO', '#7dff6a', 1.0);
        Music.play(TrackDef.music);
        const p = this.player;
        if (R.gasHeld && R.gasStart <= 0.55) { p.boost(1.0, 2, 'rocket'); p.addNitro(0.2); Fx.popup('로켓 스타트!', '#ffd23a', true); }
        else if (R.gasHeld && R.gasStart > 1.05) { p.burnT = 0.8; Fx.popup('앗, 너무 일찍!', '#ff9a8a', true); }
        else p.burnT = 0;
        for (const car of this.cars) if (!car.player && Math.random() < 0.15 + (car.skillBase - 0.84) * 1.5) car.boost(0.7, 1, 'rocket');
      }
    }
    if (R.go) R.time += dt;
    for (const car of this.cars) {
      if (car.burnT > 0 && R.go) car.burnT -= dt;
      if (car.player && !car.finished && !this.autoPlayer) { if (R.phase !== 'intro') this.playerControl(car, dt); }
      else aiDrive(car, R, dt);
      if (!car.player && this.player && R.go) {
        const gap = car.D - this.player.D;
        let rb = 1;
        if (gap > 120) rb = 1 - Math.min(0.07, (gap - 120) / 3000);
        else if (gap < -160) rb = 1 + Math.min(0.08, (-gap - 160) / 2200);
        car.skill = car.skillBase * rb;
      }
    }
    for (const car of this.cars) car.update(dt, R);
    collideCars(this.cars);
    for (const car of this.cars) collideWalls(car);
    this.rank();
    const pl = this.player;
    if (pl && R.phase === 'run' && !pl.finished && pl.respawnT <= 0) {
      // kids get put back on the road automatically
      if (pl.offT > 3.2 || pl.wrongT > 4) { pl.respawn(); pl.offT = 0; pl.wrongT = 0; Fx.popup('코스로 복귀!', '#9fe6ff', false); }
      if (pl.speed < 10) pl.stuckP = (pl.stuckP || 0) + dt; else pl.stuckP = 0;
      if (pl.stuckP > 2.5) { pl.respawn(); pl.stuckP = 0; }
    }
    if (R.phase === 'finish') {
      R.finishT += dt;
      if (R.finishT > 3.6) { R.phase = 'done'; this.makeResults(); }
    }
    if (R.phase === 'run' && pl && pl.wrongT > 1 && this.t - R.lastWrong > 2.5) { R.lastWrong = this.t; Sfx.wrong(); Hud.show('반대 방향!', null, '#ff5a4a', 1.2); }
  },
  updateRace(dt) {
    const R = this.race;
    if (!R.attract && Input.menu.pause && R.phase !== 'done') { this.setPaused(!this.paused); return; }
    if (this.paused) { this.updatePause(); EngineSnd.update(this.player, false); return; }
    if (!R.attract && R.phase === 'intro' && R.introT > 0.4 && (Input.menu.ok || Input.tapped || Input.anyDriveTouch())) R.introT = R.introDur;
    if (Input.hit('KeyR') && this.player && R.go && !this.player.finished) this.player.respawn();
    let sdt = dt;
    if (this.slowmo > 0) { this.slowmo -= dt; sdt *= 0.35; }
    if (Fx.hitstop > 0) { Fx.hitstop -= dt; sdt = 0; }
    this.acc += sdt;
    let n = 0;
    while (this.acc >= STEP && n < 16) { this.raceStep(STEP); this.acc -= STEP; n++; }
    if (n >= 16) this.acc = 0;
    for (const car of this.cars) Fx.carTick(car, sdt);
    for (const c of World.coins) if (!c.on) { c.t -= dt; if (c.t <= 0) c.on = true; }
    if (this.player) EngineSnd.update(this.player, R.phase !== 'done');
    if ((R.phase === 'finish' || R.phase === 'done') && Math.random() < dt * 2.2) {
      const p = this.player, a = Math.random() * TAU;
      Fx.firework(p.x + Math.cos(a) * rand(120, 260), p.y + Math.sin(a) * rand(120, 260), rand(90, 170));
    }
    if (R.phase === 'done' && this.results) { this.results.t += dt; this.updateResults(); }
    this.updateCam(dt);
  },
  updateCam(dt) {
    const R = this.race;
    if (R.attract) { Cam.title(this.cars, dt); return; }
    const p = this.player;
    if (R.phase === 'intro') Cam.intro(p, R.introT / R.introDur);
    else if (R.phase === 'finish' || R.phase === 'done') Cam.finish(p, R.finishT + (this.results ? this.results.t : 0), dt);
    else Cam.chase(p, dt);
  },
  setPaused(v) {
    this.paused = v; this.pauseSel = 0;
    if (Snd.ok) Snd.mus.gain.setTargetAtTime(v || !Store.data.music ? 0 : 0.2, Snd.now(), 0.05);
    Sfx.ui();
    if (v) Hud.showPause();
  },
  pauseItems() {
    const q = ['가볍게', '보통', '화려하게'][GFX.q];
    return [
      ['계속하기', () => this.setPaused(false)],
      ['다시 시작', () => { this.setPaused(false); this.newRace(Store.data.car, false); }],
      ['차 고르기', () => { this.setPaused(false); this.toSelect(); }],
      [Store.data.muted ? '소리 켜기' : '소리 끄기', () => { this.toggleMute(); Hud.showPause(); }],
      [Store.data.music ? '음악 끄기' : '음악 켜기', () => { Store.data.music = !Store.data.music; Store.save(); Snd.applyMute(); if (Snd.ok) Snd.mus.gain.setTargetAtTime(0, Snd.now(), 0.05); Hud.showPause(); }],
      ['그래픽: ' + q, () => { if (!GFX.setQuality((GFX.q + 1) % 3, true)) Hud.showPause(); }]
    ];
  },
  updatePause() {
    const items = this.pauseItems();
    if (Input.menu.up) { this.pauseSel = (this.pauseSel + items.length - 1) % items.length; Sfx.move(); Hud.pauseFocus(this.pauseSel); }
    if (Input.menu.down) { this.pauseSel = (this.pauseSel + 1) % items.length; Sfx.move(); Hud.pauseFocus(this.pauseSel); }
    if (Input.menu.back && !Input.hit('Escape')) this.setPaused(false);
  },
  updateResults() {
    if (this.results.t < 0.8) return;
    if (Input.menu.back) { Sfx.back(); this.toSelect(); }
  },
  again() { Sfx.select(); this.newRace(Store.data.car, false); },
  toggleMute() { Store.data.muted = !Store.data.muted; Store.save(); Snd.unlock(); Snd.applyMute(); Hud.syncSound(); },
  // ---------- title / garage / track ----------
  toTitle() {
    this.mode = 'title'; this.titleT = 0; this.paused = false;
    EngineSnd.stop();
    this.newRace(0, true);
    this.spread();
    Music.play('menu');
  },
  spread() { for (let i = 0; i < 600; i++) this.raceStep(STEP); for (const c of this.cars) c.skidPrev = null; Fx.clear(); },
  titleTap() { if (this.mode === 'title' && this.titleT > 0.6) { Sfx.select(); this.toSelect(); } },
  toSelect() {
    this.mode = 'select'; this.selT = 0; this.paused = false;
    EngineSnd.stop();
    Music.play('menu');
    this.sel.idx = Store.data.car || 0;
    Garage.show(this.sel.idx);
    Hud.fillSelect(this.sel.idx);
    if (!this.race || !this.race.attract) { this.newRace(0, true); this.spread(); }
  },
  switchCar(dir) {
    this.sel.idx = (this.sel.idx + dir + CAR_DEFS.length) % CAR_DEFS.length;
    Garage.yaw = -0.7;
    Garage.show(this.sel.idx);
    Hud.fillSelect(this.sel.idx);
    Sfx.move();
  },
  cycleDiff(dir = 1) { Store.data.diff = (Store.data.diff + (dir > 0 ? 1 : 2)) % 3; Store.save(); Sfx.move(); Hud.fillSelect(this.sel.idx); },
  startRace() {
    Sfx.select();
    Store.data.car = this.sel.idx; Store.save();
    this.toTrackSelect();
  },
  toTrackSelect() {
    this.mode = 'track'; this.trkT = 0;
    this.trkSel = clamp(Store.data.track | 0, 0, TRACKS.length - 1);
    Hud.fillTracks();
  },
  chooseTrack(i) {
    if (this.mode !== 'track') return;
    Sfx.select();
    Store.data.track = i; Store.save();
    this.loadTrack(i, () => { this.mode = 'race'; this.newRace(Store.data.car, false); });
  },
  updateMenus(dt) {
    if (this.mode === 'title') {
      this.titleT += dt;
      if (Input.menu.ok && this.titleT > 0.6) { Sfx.select(); this.toSelect(); }
    } else if (this.mode === 'select') {
      this.selT += dt;
      if (NameBox.open) return;
      if (Input.menu.left) this.switchCar(-1);
      if (Input.menu.right) this.switchCar(1);
      if (Input.menu.up || Input.menu.down) this.cycleDiff(Input.menu.up ? 1 : -1);
      if (Input.menu.ok && this.selT > 0.3 && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) this.startRace();
      if (Input.menu.back) { Sfx.back(); this.toTitle(); }
      if (Input.hit('KeyN')) NameBox.show(this.sel.idx);
    } else if (this.mode === 'track') {
      this.trkT += dt;
      if (Input.menu.left || Input.menu.up) { this.trkSel = (this.trkSel + TRACKS.length - 1) % TRACKS.length; Sfx.move(); Hud.markTrack(); }
      if (Input.menu.right || Input.menu.down) { this.trkSel = (this.trkSel + 1) % TRACKS.length; Sfx.move(); Hud.markTrack(); }
      if (Input.menu.ok && this.trkT > 0.3 && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) this.chooseTrack(this.trkSel);
      else if (Input.menu.back) { Sfx.back(); this.toSelect(); }
    }
    // the attract race keeps running behind the title and the track cards
    if ((this.mode === 'title' || this.mode === 'track') && this.race && this.race.attract) this.updateRace(dt);
  },
  // ---------- frame ----------
  update(dt) {
    this.t += dt;
    if (this.mode === 'loading') { if (!this.load.err) this.runLoader(this.load.done ? 0 : 30); return; }
    if (Input.hit('KeyM') && !NameBox.open) this.toggleMute();
    if (this.mode === 'race') this.updateRace(dt);
    else this.updateMenus(dt);
    Fx.update(this.mode === 'race' && this.slowmo > 0 ? dt * 0.35 : dt);
    Hud.update(dt);
    if (Music.pending && Snd.ok) { const p = Music.pending; Music.pending = null; Music.play(p); }
  },
  render(dt) {
    Hud.sync();
    const U = (GFX.fin || FinalShader).uniforms; // light mode has no post pass; the values just go unused
    U.uTime.value = this.t;
    if (this.mode === 'loading') return;
    if (this.mode === 'select') {
      Garage.update(dt, this.t, Hud.takeDrag());
      U.uBlur.value = 0; U.uLines.value = 0; U.uCA.value = 0; U.uFlash.value.w = 0; U.uVig.value = 0.6;
      if (!GFX.post) Hud.flashFx(Fx.flashCol, 0);
      GFX.render(Garage.scene, Garage.cam);
      return;
    }
    const t = this.t;
    for (const car of this.cars) if (car.view) car.view.update(car, dt, t);
    const f = Cam.focus || this.cars[0];
    World3.update(t, dt, { x: f.x, z: f.y });
    Cam.apply();
    Fx.prepare(GFX.cam);
    // post: speed blur, speed lines, colour fringes while boosting
    const p = this.player, R = this.race;
    let blur = 0, lines = 0, ca = Fx.ca * 0.6, vig = 0.5;
    if (p && R && (R.phase === 'run' || R.phase === 'count')) {
      const sf = clamp(p.speed / p.def.maxV, 0, 1.6);
      blur = clamp((sf - 0.8) * 0.45, 0, 0.2);
      if (p.nitroT > 0) { blur += p.nitroBig ? 0.42 : 0.3; lines = p.nitroBig ? 1 : 0.8; ca += p.nitroBig ? 0.7 : 0.35; vig = 0.7; }
      else if (p.boostT > 0) { blur += 0.15; lines = 0.45; }
      lines = Math.max(lines, Math.min(1, Fx.lines) * 0.6);
      const lc = U.uLineCol.value;
      if (p.nitroT > 0 && p.nitroBig) lc.set(1.0, 0.7, 1.0); else if (p.nitroT > 0) lc.set(0.6, 0.95, 1.0); else lc.set(1.0, 0.95, 0.8);
    }
    U.uBlur.value += (blur - U.uBlur.value) * Math.min(1, dt * 8);
    U.uLines.value += (lines - U.uLines.value) * Math.min(1, dt * 8);
    U.uCA.value = ca; U.uVig.value = vig;
    U.uFlash.value.set(Fx.flashCol.r, Fx.flashCol.g, Fx.flashCol.b, Math.min(0.8, Fx.flash));
    if (!GFX.post) Hud.flashFx(Fx.flashCol, Fx.flash);
    GFX.render(GFX.scene, GFX.cam);
  }
};

// ---------- boot ----------
function boot(hot) {
  Store.load(hot);
  try { GFX.init(); } catch (e) {
    $('loadMsg').textContent = '이 기기에서는 3D 그래픽(WebGL)을 쓸 수 없어요.';
    return;
  }
  Cam.init();
  Fx.init(GFX.scene);
  Input.init();
  Hud.init();
  NameBox.init();
  Hud.loading(0, '브릭 상자 여는 중...', null);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && Game.mode === 'race' && Game.race && !Game.race.attract && Game.race.phase !== 'done' && !Game.paused) Game.setPaused(true);
    if (Snd.ok) { if (document.hidden) Snd.ctx.suspend().catch(() => {}); else Snd.ctx.resume().catch(() => {}); }
  });
  // hooks for the Android app wrapper: hardware back button and going to the background
  window.__brBack = () => {
    try {
      if (NameBox.open) { NameBox.close(false); return true; }
      if (Game.mode === 'race' && Game.race && !Game.race.attract) {
        if (Game.race.phase === 'done') { Sfx.back(); Game.toSelect(); return true; }
        Game.setPaused(!Game.paused); return true;
      }
      if (Game.mode === 'select') { Sfx.back(); Game.toTitle(); return true; }
      if (Game.mode === 'track') { Sfx.back(); Game.toSelect(); return true; }
    } catch (e) { /* fall through to quitting */ }
    return false;
  };
  window.__brHide = () => {
    try {
      if (Game.mode === 'race' && Game.race && !Game.race.attract && Game.race.phase !== 'done' && !Game.paused) Game.setPaused(true);
      if (Snd.ok) Snd.ctx.suspend().catch(() => {});
    } catch (e) { /* ignore */ }
  };
  if (/[?&]test/.test(location.search)) {
    window.__br = { Game, Track, World, World3, Input, Store, Hud, Fx, Cam, Garage, GFX, CAR_DEFS, NameBox, Scenery, Skids, THREE };
    // run the simulation quickly without drawing (tests)
    window.__br.sim = sec => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) { Input.poll(); Game.update(1 / 60); Input.endFrame(); } };
  }
  // keep records, names and settings when the host reloads the page
  try { window.claude && window.claude.hot && window.claude.hot.snapshot && window.claude.hot.snapshot(() => JSON.parse(JSON.stringify(Store.data))); } catch (e) { /* not in a host */ }
  let last = performance.now();
  const frame = now => {
    requestAnimationFrame(frame);
    // light mode on 120 Hz+ screens: draw every other refresh (60 fps), half the GPU work
    if (GFX.lite && now - last < 10.5) return;
    const raw = Math.max(0, now - last);
    const dt = Math.min(0.05, raw / 1000);
    last = now;
    try {
      Input.poll();
      Game.update(dt);
      Game.render(dt);
      if (Game.mode === 'race' && Game.race && !Game.race.attract && Game.race.phase === 'run' && !Game.paused) GFX.watch(raw);
    } catch (e) {
      console.error(e);
      if (!Game.crashT) Game.crashT = performance.now();
    }
    Input.endFrame();
  };
  requestAnimationFrame(frame);
}
const __hot = window.claude && window.claude.hot;
if (__hot && __hot.ready) __hot.ready(boot); else boot((__hot && __hot.data) || {});

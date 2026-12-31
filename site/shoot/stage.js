// Runs in the page of the game: the clock stands still between two pictures, so a film has every frame, however long one takes to draw.
{
  const real = { raf: requestAnimationFrame.bind(window), now: performance.now.bind(performance) };
  let still = false, t = 0, queue = [];
  performance.now = () => still ? t : real.now();
  window.requestAnimationFrame = f => still ? queue.push(f) : real.raf(n => {
    if (still)
      return queue.push(f);
    if (window.karambol?.screen === 'hud') {
      still = true;
      // A round number: the same steps then add up to the same sums in every run. The first one is cut to a tenth of a second.
      t = 1e6;
      reseed(stage.scene.seed);
      return queue.push(f);
    }
    f(n);
  });
  // The same scene gives the same race every time, whatever the smoke does with its own numbers.
  const dice = s => () => {
    s = s + 0x6D2B79F5 | 0;
    let q = Math.imul(s ^ s >>> 15, 1 | s);
    q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q;
    return ((q ^ q >>> 14) >>> 0) / 4294967296;
  };
  const reseed = n => Math.random = dice(n);
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let lib, draw, slide = 0, heading = 0;

  // The own car: the driver of the bots, who also throws the tail out in every real bend.
  const drive = r => {
    const { b, spec } = r.me, { tr } = r, lane = stage.lane?.(r) ?? stage.scene.lane ?? 0, q = lib.botDrive(b, spec, tr, lane, stage.scene.skill ?? 1);
    let k = 0;
    for (let j = 2; j < 9; j++)
      k += tr.K[(b.i + j) % tr.N] / 7;
    const v = Math.hypot(b.vx, b.vz), bend = Math.abs(k) > (stage.scene.bend ?? .02) && v > 24;
    slide = bend ? slide + 1 / 60 : 0;
    if (bend && stage.scene.slide !== false)
      Object.assign(q, { hb: slide < .32, gas: 1, brake: 0, s: Math.abs(q.s) > .3 ? q.s : q.s * .5 + Math.sign(q.s) * .35 });
    return { ...q, look: false };
  };

  // Where the camera may stand: inside the barriers and above the road.
  const put = (r, x, y, z, low = .35) => {
    const { tr } = r, L = lib.locate(tr, x, z), d = clamp(L.d, .5 - tr.wall, tr.wall - .5), p = lib.spot(tr, L.i + L.f, d);
    r.cam.position.set(p.x, Math.max(y, p.y + low), p.z);
  };
  const CAMS = {
    // angle: where the camera stands around the car, 0 behind it, PI before it. ahead: metres along its way to the point it looks at.
    ride(r, dt, { angle = 0, dist = 6, up = 1.4, fov = 50, ahead = 0, aside = 0, high = .7, turn = 0, tilt = 0 }) {
      const g = r.me.g.position, a = heading + angle + turn * (r.t - (stage.from ?? r.t)), s = Math.sin(a), c = Math.cos(a), hs = Math.sin(heading), hc = Math.cos(heading);
      put(r, g.x - s * dist, g.y + up, g.z - c * dist);
      r.cam.fov = fov;
      r.cam.lookAt(g.x + hs * ahead + hc * aside, g.y + high, g.z + hc * ahead - hs * aside);
      if (tilt)
        r.cam.rotateZ(tilt);
    },
    // A camera beside the road at node `at`, d metres from the middle; it turns after the car. size: how much of the height the car's length takes.
    post(r, dt, { at, d = 0, up = 1.2, size = .5, high = .6, ahead = 0, max = 60, min = 9 }) {
      const p = lib.spot(r.tr, at, d), g = r.me.g.position, l = Math.hypot(p.x - g.x, p.z - g.z);
      r.cam.position.set(p.x, p.y + up, p.z);
      r.cam.fov = clamp(2 * Math.atan(4.5 / size / 2 / l) * 180 / Math.PI, min, max);
      r.cam.lookAt(g.x + Math.sin(heading) * ahead, g.y + high, g.z + Math.cos(heading) * ahead);
    },
    game() { },
  };

  window.stage = {
    scene: null,
    view: ['game', {}],
    async start(scene) {
      stage.scene = scene;
      while (!window.karambol)
        await wait(50);
      const [p, tr, s] = await Promise.all(['physics', 'tracks', 'surface'].map(f => import(`/shared/${f}.js`)));
      lib = { botDrive: p.botDrive, locate: tr.locate, spot: s.spot };
      window.karambolAuto = drive;
      await wait(900);
      document.querySelector('#solo').click();
      const room = karambol.local;
      room.change({ track: scene.track, bots: scene.bots ?? 11, level: scene.level ?? 'hard', laps: 3, mode: 'race' });
      reseed(scene.seed);
      room.start();
      room.world.rng = dice(scene.seed);
      while (!still)
        await wait(50);
      const { race, cine, pace } = karambol, own = race.camera.bind(race);
      draw = cine.render.bind(cine);
      race.screen.before = race.screen.after = () => { };
      // Name plates, the balls in the hand and the aim belong to the player's screen, not to a picture of the race.
      for (const o of [race.screen.balls.g, race.screen.aim, ...race.screen.plates.map(p => p.o)])
        o.removeFromParent();
      race.keys.rumble = () => { };
      heading = race.me.b.h;
      race.camera = (dt, inp) => {
        own(dt, inp);
        const { b } = race.me, v = Math.hypot(b.vx, b.vz), way = v > 8 ? Math.atan2(b.vx, b.vz) : race.me.vh;
        heading += wrap(way - heading) * (1 - Math.exp(-7 * dt));
        const [name, o] = stage.view;
        race.staged = false;
        CAMS[name](race, dt, o);
        race.cam.updateProjectionMatrix();
      };
      pace.tick = () => false;
      return race.cfg.players.map(p => `${p.id} ${p.car} ${p.paint}`);
    },
    sharp(v) {
      karambol.pace.sharp = v;
      dispatchEvent(new Event('resize'));
    },
    // One picture further. Without `show` nothing is drawn: the race only goes on.
    step(dt, show) {
      const { cine } = karambol;
      cine.render = show ? draw : () => { };
      t += dt * 1000;
      const q = queue;
      queue = [];
      for (const f of q)
        f(t);
    },
    // Up to a second of the race. The last pictures before it are drawn: the eye, the smoke and the blur need them.
    async until(end, dt = 1 / 60, seen = 12) {
      let n = 0;
      while (karambol.race.t < end - 1e-6) {
        for (const e of stage.scene.events ?? [])
          if (!e.done && karambol.race.t >= e.t) {
            e.done = true;
            stage.act(e);
          }
        const show = end - karambol.race.t < seen * dt;
        // A pause after a drawn picture would empty the canvas.
        if (!show && ++n % 60 === 0)
          await wait(0);
        stage.step(dt, show);
      }
    },
    // Balls come to a hand and leave it when the scene says so; what they do then is the race itself.
    act({ who = 'me', ball, back = false, power }) {
      const { race, local: { world } } = karambol, pos = race.pos, my = pos.indexOf(race.myId);
      const id = who === 'me' ? race.myId : who === 'ahead' ? pos[my - 1] : who === 'behind' ? pos[my + 1] : who, c = world.car(id);
      if (!c || c.dead)
        return;
      if (power)
        c.b.charge = 100;
      c.items.unshift(ball === 1 ? 9 : ball);
      c.items.length = Math.min(3, c.items.length);
      world.use(id, 0, back);
    },
    // The same moment through another camera.
    look(view) {
      stage.view = view;
      karambol.cine.cut();
      for (let i = 0; i < 4; i++)
        stage.step(0, true);
    },
    grab(w, type = 'image/jpeg', q = .95) {
      const from = karambol.renderer.domElement, c = document.createElement('canvas');
      c.width = w;
      c.height = Math.round(w * from.height / from.width);
      const x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(from, 0, 0, c.width, c.height);
      return c.toDataURL(type, q).split(',')[1];
    },
    tell() {
      const { race } = karambol, b = race.me.b;
      return { t: +race.t.toFixed(2), i: b.i, v: Math.round(Math.hypot(b.vx, b.vz) * 3.6), slide: +b.slide.toFixed(2), wall: +b.hitWall.toFixed(1), d: +b.d.toFixed(1), pos: race.pos.indexOf(race.myId) + 1, near: [...race.cars.values()].filter(c => !c.me && !c.dead && Math.hypot(c.b.x - b.x, c.b.z - b.z) < 25).length };
    },
  };
}

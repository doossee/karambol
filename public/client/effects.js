import * as THREE from 'three';
import { tex } from './assets.js';
import { Air } from './fxair.js';
import { Arms, TINT } from './fxarms.js';
import { Picks } from './balls.js';
import { Blasts } from './fxblast.js';
import { card, Cards, GLOW } from './fxcards.js';
import { Debris } from './fxdebris.js';
import { Light } from './fxlight.js';
import { Marks } from './fxmarks.js';
import { Scans } from './fxpit.js';
import { Pockets } from './fxpockets.js';
import { Ribbons } from './fxribbons.js';
import { Shields } from './fxshields.js';
import { Sparks } from './fxsparks.js';
import { Tyres } from './fxtyres.js';
import { Waves } from './fxwaves.js';

const FLASH = card({ clip: GLOW, life: .15, size: [1, 1.6], alpha: 1, show: 0, fade: 0, drag: 0 });
const SPECK = card({ clip: GLOW, life: 1e-3, size: [1, 1], alpha: .01, show: 0 });
const WAVE_DUST = card({ foot: true, life: 1, size: [.45, 1.7], alpha: .30, drag: 3, rise: .4, show: .05, fade: .2, from: .18 });
const DUST_OF_WAVE = 26;

// Everything that burns, smokes and flies in a race, tyre marks on the road, and what the weapons and the balls to pick up look like.
// The race decides what happens; this file only shows it. The parts:
//   fxlight   sun, sky and shadows of the track for the effects, and their own light on the road and the cars
//   fxcards   smoke, dust, spray, fire, glow       fxribbons trails, flames, arcs       fxsparks sparks
//   fxmarks   tyre marks and soot                  fxdebris  pieces of cars             fxtyres  what the wheels do
//   fxarms    weapons in the air and on cars       fxblast   blows, explosions, wrecks  fxpit, fxpockets, fxshields, fxwaves: one weapon each
//   fxair     dust in the air, leaves, drifting sand                                    balls     what lies on the road to pick up
export class Effects {
  // race: scene, world, tr, cars, shots, me, cam, t. low: the fast graphics.
  constructor(race, low) {
    this.race = race;
    this.low = low;
    const { world } = race, sheet = this.sheet = ['a', 'b'].map(k => tex('fx', k));
    for (const t of sheet)
      t.anisotropy = 1;
    this.scene = new THREE.Scene();
    this.bends = new THREE.Scene();
    this.light = new Light(world, low);
    const light = this.light.uniforms;
    this.cards = new Cards(low ? 360 : 1100, light, sheet);
    this.sparks = new Sparks(low ? 300 : 1200, light);
    this.ribbons = new Ribbons(low ? 700 : 1600, light);
    this.marks = new Marks(low ? 1500 : 8192, light, world.env.w || 0);
    this.waves = new Waves(race, light, low);
    this.pockets = new Pockets(race, light);
    this.shields = new Shields(this.scene);
    this.scans = low ? null : new Scans(light, TINT.pit);
    this.tyres = new Tyres(race, this);
    this.arms = new Arms(race, this);
    this.blasts = new Blasts(race, this);
    this.debris = new Debris(race, low, (o, dt) => this.blasts.trail(o, dt));
    this.picks = new Picks(race, this);
    this.air = new Air(race, this, low);
    this.scene.add(this.cards.mesh, this.cards.veil, this.sparks.mesh, this.ribbons.mesh, this.waves.mesh, this.pockets.curtain);
    if (this.light.mesh)
      this.scene.add(this.light.mesh);
    if (!low) {
      this.scene.add(this.scans.mesh);
      this.bends.add(this.waves.bend, this.waves.glass);
    }
    race.scene.add(this.marks.mesh, this.pockets.hole, ...this.debris.meshes);
    world.light.movers.push(...this.debris.meshes, this.picks.ball);
    this.eye = new THREE.Vector3();
    this.ride = new THREE.Vector3();
    this.dt = 0;
    // The rear window and the fast graphics draw the effects with everything else. The main picture gets them later, see fxpass.js.
    const before = race.scene.onBeforeRender;
    race.scene.add(this.scene);
    race.scene.onBeforeRender = (r, s, cam, target) => {
      before.call(s, r, s, cam, target);
      this.scene.visible = low || cam !== race.cam;
      if (this.scene.visible)
        this.ready(r, cam, target);
    };
  }
  bending() { return this.waves.bending(); }
  // Compiles everything for the kind of target the race is drawn into and sends the smoke to the graphics card. Resolves when the programs
  // are ready; rehearse() comes after it.
  async warm(r) {
    const { arms, blasts, race, bends } = this, T = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType });
    const g = new THREE.SphereGeometry(.01, 3, 2), rare = new THREE.Group();
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
    const { solid, clear, wheel } = blasts.burnt, wheels = new THREE.InstancedMesh(g, wheel, 1);
    wheels.setColorAt(0, new THREE.Color());
    rare.add(wheels, ...[...Object.values(arms.skin), solid, clear].map(m => new THREE.Mesh(g, m)));
    this.light.measure(r, race.scene);
    r.setRenderTarget(T);
    const ready = [r.compileAsync(race.scene, race.cam), r.compileAsync(bends, race.cam), r.compileAsync(rare, race.cam, race.scene)];
    r.setRenderTarget(null);
    await Promise.all(ready);
    for (const t of this.sheet)
      r.initTexture(t);
    g.dispose();
    T.dispose();
  }
  // Draws the hidden race with a speck of everything in it: the graphics card finishes a program at the first drawing with it, which takes
  // several frames and would stop the game at the first explosion. draw: draws the race the way it is drawn in play.
  rehearse(draw) {
    const { arms, bends, blasts, cards, debris, marks, picks, pockets, race, scene } = this, { cam, me } = race, rare = new THREE.Group();
    // The own car stands near enough to show the glass of a wreck, another one is seen in the mirror.
    const burnt = new Set([[...race.cars.values()].find(c => !c.me) || me, me]), held = [], at = new THREE.Vector3();
    const speck = (from, ahead, size) => cards.add(SPECK, from.x + at.x * ahead, from.y, from.z + at.z * ahead, 0, 0, 0, size);
    for (const m of Object.values(arms.skin))
      rare.add(new THREE.Mesh(arms.ball, m));
    rare.scale.setScalar(1e-3);
    race.scene.add(rare);
    burnt.forEach(c => blasts.burn(c));
    rare.traverse(o => o.castShadow = true);
    const all = [...scene.children, ...bends.children, ...debris.meshes, marks.mesh, picks.ball, pockets.hole];
    for (const root of [rare, ...[...burnt].map(c => c.g)])
      root.traverse(o => o.isMesh && all.push(o));
    for (const o of all) {
      const g = o.geometry, { start, count } = g.drawRange;
      held.push([o, o.visible, o.frustumCulled, o.layers.mask, o.count, g, g.instanceCount, start, count]);
      o.visible = o.material.colorWrite;
      o.frustumCulled = false;
      // The rear window comes first and shows all of it this once: a program is made for the scene of its first drawing.
      o.layers.enable(0);
      if (o.isInstancedMesh)
        o.count = Math.max(1, o.count);
      else if (g.isInstancedBufferGeometry)
        g.instanceCount = Math.max(1, g.instanceCount);
      else
        g.setDrawRange(0, Math.max(3, count));
    }
    // One card before each of the two cameras, then so many that they are drawn small.
    at.set(-Math.sin(me.b.h), 0, -Math.cos(me.b.h));
    speck(me.g.position, 12, 1);
    cam.getWorldDirection(at);
    speck(cam.position, 6, 1);
    draw();
    for (let i = 0; i < 4; i++)
      speck(cam.position, 6, 40);
    draw();
    for (const [o, visible, culled, mask, many, g, copies, start, count] of held) {
      o.visible = visible;
      o.frustumCulled = culled;
      o.layers.mask = mask;
      if (o.isInstancedMesh)
        o.count = many;
      else if (g.isInstancedBufferGeometry)
        g.instanceCount = copies;
      else
        g.setDrawRange(start, count);
    }
    burnt.forEach(c => blasts.heal(c.g));
    race.scene.remove(rare);
  }
  // Call before a camera draws the effects.
  ready(r, cam, target) {
    const main = cam === this.race.cam, u = this.sparks.uniforms;
    this.cards.near.value.set(...(main ? [1.2, 4] : [3, 11]));
    this.cards.open.value = main ? .4 : 1;
    this.cards.fill(cam);
    if (target)
      u.half2.value.set(target.width / 2, target.height / 2);
    else
      r.getDrawingBufferSize(u.half2.value).multiplyScalar(.5);
    if (!main) {
      u.ride.value.set(0, 0, 0);
      return;
    }
    const p = this.race.cam.position;
    if (this.dt > 0)
      this.ride.copy(p).sub(this.eye).divideScalar(this.dt).clampLength(0, 120);
    u.ride.value.copy(this.ride);
    this.eye.copy(p);
    this.dt = 0;
  }
  // A car takes its place on the grid. c.g is its group in the scene.
  join(c) {
    this.tyres.join(c);
    this.arms.join(c);
    this.shields.join(c);
  }
  // One race event (see world.js, weapons.js), after the race has handled it. c: the car it names, if any. mine: it is the player's.
  on(e, c, mine) {
    const { arms, blasts, cards, light, picks, race, shields, sparks, waves } = this, by = race.cars.get(e.by);
    if (e.k === 'ball' && e.i < 0 && c)
      picks.taken(e.j, e.got, c);
    if (e.k === 'use')
      arms.use(e, c);
    if (e.k === 'drop')
      sparks.burst(9, c.g.position.x - Math.sin(c.vh) * 2.5, c.g.position.y + .6, c.g.position.z - Math.cos(c.vh) * 2.5, c.g.position.y,
        4, c.fx.vx * .5, 1, c.fx.vz * .5, TINT[e.w]);
    if (e.k === 'hit')
      blasts.hit(e, c, by);
    if (e.k === 'block') {
      const at = race.t - blasts.last.t < .25 ? blasts.last : by?.g.position || c.g.position, G = c.g.position, dx = at.x - G.x,
        dz = at.z - G.z, l = Math.hypot(dx, dz) || 1;
      const x = G.x + dx / l * 1.7, y = G.y + .8, z = G.z + dz / l * 1.7;
      shields.struck(c, dx, dz);
      cards.add(FLASH, x, y, z, c.fx.vx, 0, c.fx.vz, 1.9, 4, 1.3, TINT.bort);
      light.flash(x, y, z, 12, TINT.bort, 6, .35);
      sparks.burst(30, x, y, z, G.y, 9, c.fx.vx * .8 + dx / l * 4, 2, c.fx.vz * .8 + dz / l * 4, TINT.bort, .5, .005);
      blasts.ring(x, y, z, 5, .8);
    }
    if (e.k === 'bump')
      blasts.bump(race.cars.get(e.a), race.cars.get(e.b), e.v);
    if (e.k === 'boom')
      blasts.boom(e, race.me.b.i);
    if (e.k === 'tock') {
      cards.add(FLASH, e.x, e.y, e.z, 0, 0, 0, 1.3, 5, 1, TINT.duplet);
      light.flash(e.x, e.y, e.z, 8, TINT.duplet, 5, .2);
      sparks.burst(30, e.x, e.y, e.z, e.y - .9, 10, 0, 2, 0, TINT.duplet, .5);
    }
    if (e.k === 'wave') {
      waves.start(c.g.position.x, e.y, c.g.position.z, e.R, c.b.i, c.fx.vx, c.fx.vz);
      light.flash(e.x, e.y + 1, e.z, e.R * 1.3, TINT.razboy, 4, .45);
      cards.add(FLASH, e.x, e.y + .8, e.z, c.fx.vx * .8, 0, c.fx.vz * .8, 3, 2.4, 1.2, TINT.razboy);
    }
    if (e.k === 'link')
      arms.link(e);
    if (e.k === 'wreck')
      blasts.wreck(c);
    if (e.k === 'spawn')
      blasts.mend(c);
  }
  // A thrown ball or a pocket on the road appears; the race keeps what is returned as s.o.
  shot(kind) { return this.arms.shot(kind); }
  gone(s) { this.arms.gone(s); }
  // Every frame for every car, after its pose is set. c.b: x y z h vx vy vz slide boost d; c.ge: ground under its wheels; c.g.visible.
  car(c, dt) {
    const f = c.fx, { b, g, spec } = c, { blasts } = this;
    if (f.wreck) {
      if (f.wreck.t > 3.4)
        blasts.mend(c);
      else
        blasts.tumble(c, dt);
    }
    else if (!c.dead) {
      f.vx = b.vx;
      f.vz = b.vz;
      this.tyres.car(c, dt);
      blasts.suffer(c, dt);
      const rub = c.me ? b.wallT > .02 : Math.abs(f.L.d) + spec.hw > this.race.tr.wall - .25;
      if (rub && f.speed > 7)
        blasts.scrape(c, dt, Math.sign(f.L.d), 1);
      const gap = g.position.y - Math.min(...c.ge), ground = g.position.y;
      if (c.me ? this.fall > 1.6 : f.gap > .25 && gap < .08)
        blasts.land(c, c.me ? this.fall : 5, ground);
      f.gap = gap;
    }
    if (c.me)
      this.fall = 0;
    this.shields.car(c, dt);
  }
  // After every physics step of the player's car (60 a second): b is its whole body from physics.js.
  step(b) {
    this.fall = Math.max(this.fall || 0, b.land);
  }
  update(dt) {
    const { blasts, cards, debris, light, marks, pockets, ribbons, sparks, waves } = this, { dust, wet } = this.tyres;
    this.dt += dt;
    cards.update(dt);
    ribbons.begin();
    this.arms.update(dt);
    this.scans?.update();
    this.picks.update(dt);
    blasts.update(dt);
    this.air.update(dt, this.ride);
    waves.update(dt, ribbons, (x, y, z, dx, dz, q) => {
      if (Math.random() < dt * DUST_OF_WAVE)
        cards.add(WAVE_DUST, x, y + .2, z, dx * 9 * (1 - q), 1.6, dz * 9 * (1 - q), 1, 1 - wet * .7, 1, dust);
    });
    debris.update(dt);
    pockets.update(dt);
    ribbons.end(dt);
    sparks.update(dt);
    marks.update();
    light.update(dt);
  }
  dispose() {
    for (const part of [this.air, this.arms, this.blasts, this.cards, this.debris, this.light, this.marks, this.picks, this.pockets,
      this.ribbons, this.scans, this.shields, this.sparks, this.waves])
      part?.dispose();
  }
}

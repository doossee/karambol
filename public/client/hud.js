// The race screen. Everything a driver needs sits where the eyes already are: the mirror and the health at the top in the middle,
// the balls at the rear bumper, the place on the left, the map with speed on the right.
import * as THREE from 'three';
import { ITEMS } from '../shared/cars.js';
import { aim, inReach, kindOf, leftOf } from '../shared/weapons.js';
import { lost } from '../shared/world.js';
import { store } from './dom.js';
import { sign } from './guide.js';
import { glyph } from './kit.js';
import { SIGN } from './cine.js';
import { MAIN, Mirror } from './mirror.js';
import { edges, PHONE } from './phone.js';
import { say } from './lang.js';
import * as audio from './audio.js';

const $ = s => document.querySelector(s);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const fmt = t => t ? `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}` : '–';
const el = (t, c, x) => {
  const e = document.createElement(t);
  if (c)
    e.className = c;
  if (x != null)
    e.textContent = x;
  return e;
};

// Writes to the page only when the text has changed.
const put = (n, t) => { if (n.was !== t) {
  n.was = t;
  n.textContent = t;
} };
const paintOf = p => {
  const c = new THREE.Color(p), h = c.getHSL({});
  return h.l < .22 ? '#' + c.setHSL(h.h, h.s, .42).getHexString() : p;
};

// One block of health is about 17 points, so a heavy car simply has more of them.
export const blocks = max => Math.round(max / 17);
const tone = q => q > .6 ? '#f2f3f3' : q > .3 ? '#ffb01f' : '#ff3a2c';
// --- balls at the bumper: the chosen one in the middle, the next on the right, where the right arrow takes it from
const SPOT = [[0, 0, 0, .56], [.60, -.03, .06, .42], [-.60, -.03, .06, .42]];
let atlas;
const glyphs = () => atlas ||= (() => {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const x = c.getContext('2d');
  for (let k = 0; k < 8; k++) {
    x.save();
    x.translate((k % 4) * 256 + 28, (k >> 2) * 256 + 28);
    x.scale(2, 2);
    glyph(x, k, '#fff');
    x.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.userData.shared = true;
  return t;
})();
class Balls {
  constructor(car) {
    this.g = new THREE.Group();
    this.turn = 0;
    this.kick = null;
    this.s = SPOT.map(() => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: glyphs() }, k: { value: -1 }, col: { value: new THREE.Color() }, on: { value: 0 }, pop: { value: 0 }, left: { value: 0 }, nerve: { value: 0 }, time: { value: 0 }, fade: { value: 1 } },
        // They hang so low that the road would cut them: in depth they stand 1.6 m nearer to the eye, still behind the car when one looks back.
        vertexShader: 'varying vec2 v;void main(){v=(uv-.5)*1.5;vec4 p=modelViewMatrix*vec4(position,1.),n=vec4(p.xyz*max(1.-1.6/length(p.xyz),min(1.,.5/max(-p.z,.001))),1.);gl_Position=projectionMatrix*p;n=projectionMatrix*n;gl_Position.z=n.z/n.w*gl_Position.w;}',
        fragmentShader: `varying vec2 v;uniform sampler2D map;uniform float k,on,pop,left,nerve,time,fade;uniform vec3 col;const float PI=3.14159265;
      float disc(vec2 p,float r,float e){return 1.-smoothstep(r-e,r+e,length(p));}
      void main(){float l=length(v),e=max(fwidth(l),.002);
      if(k<-.5){float a=smoothstep(.006+e,.006,abs(l-.36))*.42+disc(v,.36,e)*.08;gl_FragColor=vec4(vec3(.8),a*fade);return;}
      // A dark polished ball: light from above, a coloured band, the sign in the middle.
      float ball=disc(v,.42,e);vec3 n=vec3(v/.42,0.);n.z=sqrt(max(0.,1.-dot(n.xy,n.xy)));float li=max(0.,dot(n,normalize(vec3(-.35,.75,.6))));
      vec3 c=mix(vec3(.010,.011,.014),col*.22,.30+.5*li)+pow(li,28.)*.9+col*pow(1.-n.z,3.)*.55;
      vec2 q=v/.62+.5,in1=step(abs(q-.5),vec2(.5));float i=floor(k+.5),g=texture2D(map,(vec2(mod(i,4.),1.-floor(i/4.))+clamp(q,.02,.98))*vec2(.25,.5)).a*in1.x*in1.y;c=mix(c,vec3(1.5+on*.9),g);
      float a=ball*.94;
      // Rim: the colour of the ball; around the chosen one Nerve fills clockwise.
      float rim=smoothstep(.030+e,.030,abs(l-.43));c=mix(c,col*(1.3+on*1.9),rim);a=max(a,rim);
      float an=atan(v.x,v.y)/(2.*PI);an=an<0.?an+1.:an;float full=step(.99,nerve),ring=smoothstep(.020+e,.020,abs(l-.515))*on;float lit=step(an,nerve);
      vec3 rc=mix(vec3(.9),mix(vec3(1.,.42,.12)*2.6,vec3(1.,.55,.2)*(3.+1.6*sin(time*11.)),full),lit);float ra=ring*mix(.20,1.,lit);c=mix(c,rc,ra*(1.-a));a=max(a,ra);
      // Throws left, as dots under the sign.
      for(float j=0.;j<2.;j++)if(left>1.5&&j<left){float d=disc(v-vec2((j-(left-1.)*.5)*.13,-.31),.042,e);c=mix(c,vec3(2.2),d);}
      float halo=exp(-max(l-.45,0.)*8.)*on*(.30+.25*full*sin(time*11.));vec3 hc=col*1.6;c=mix(hc,c,clamp(a/max(a+halo*(1.-a),1e-3),0.,1.));a=a+halo*(1.-a)*smoothstep(.75,.6,l);
      c+=col*pop*3.+pop*.8;gl_FragColor=vec4(c,a*fade);}` }));
      m.layers.set(SIGN);
      m.renderOrder = 6;
      this.g.add(m);
      return { m, u: m.material.uniforms, pop: 0, kind: -1, key: '' };
    });
    // Light of the chosen ball on the road under the bumper.
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.4).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { col: { value: new THREE.Color() }, k: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform vec3 col;uniform float k;void main(){float d=length(v);gl_FragColor=vec4(col*k*pow(max(0.,1.-d),2.2)*.34,1.);}' }));
    this.glow.layers.set(MAIN);
    this.g.add(this.glow);
    this.len = car.spec.len ? car.spec.len / 2 : 2.45;
    this.g.visible = false;
  }
  // One leaves the hand. j: its place after the chosen one.
  fly(j) { this.kick = { t: 0, j }; }
  next() { this.turn = 1; }
  update(dt, race) {
    const me = race.me, it = me.items, n = it.length, g = me.g;
    this.g.visible = g.visible && !me.done;
    const h = me.vh ?? me.b.h, cam = race.cam.position;
    this.turn = Math.max(0, this.turn - dt * 6.5);
    // It turns with the car, but half way back to the eye, so the signs stay readable in a drift.
    const eye = Math.atan2(g.position.x - cam.x, g.position.z - cam.z), a = h + clamp(wrap(eye - h), -1.2, 1.2) * .55, y = .28, gap = this.len + .62;
    this.g.position.set(g.position.x - Math.sin(h) * gap, g.position.y + y, g.position.z - Math.cos(h) * gap);
    // Behind a car that stands the camera is so near that the lower edge of the picture would cut the balls: they rise.
    const eyeOf = race.cam, V = this.v ||= new THREE.Vector3();
    eyeOf.updateMatrixWorld();
    const half = -V.copy(this.g.position).applyMatrix4(eyeOf.matrixWorldInverse).z / eyeOf.projectionMatrix.elements[5];
    const rise = clamp((-.98 - V.applyMatrix4(eyeOf.projectionMatrix).y) * half + .31, 0, 1.8);
    this.g.position.y += rise;
    this.g.rotation.set(0, a + Math.PI, 0);
    if (this.kick && (this.kick.t += dt * 4.2) > 1)
      this.kick = null;
    this.s.forEach((s, j) => {
      const v = j < n ? it[(race.sel + j) % n] : null;
      const kind = v == null ? -1 : kindOf(v);
      const left = v == null ? 0 : leftOf(v);
      const key = kind + '/' + left;
      if (key !== s.key) {
        if (kind >= 0 && kind !== s.kind && !this.turn && !this.kick)
          s.pop = 1;
        s.key = key;
        s.kind = kind;
        if (kind >= 0)
          s.u.col.value.set(ITEMS[kind].color);
      }
      const p = SPOT[j], q = SPOT[(j + 1) % 3], t = this.turn * this.turn * (3 - 2 * this.turn), l = i => p[i] + (q[i] - p[i]) * t;
      s.pop = Math.max(0, s.pop - dt * 3.4);
      let x = l(0), yy = l(1), z = l(2), k = l(3), fade = 1;
      if (j === this.kick?.j) {
        const e = this.kick.t;
        k *= clamp(e * 1.6 - .5, .02, 1);
      }
      // Empty places stand close together, clear of the car.
      if (kind < 0 && !this.turn) {
        k = .24;
        x *= .67;
      }
      s.m.position.set(x, yy, z);
      s.m.scale.setScalar(k * (1 + s.pop * .45));
      s.u.k.value = kind;
      s.u.left.value = left;
      s.u.on.value = j === 0 ? 1 : 0;
      s.u.pop.value = s.pop * .5;
      s.u.time.value = race.t % 60;
      s.u.nerve.value = j === 0 ? clamp(me.b.charge / 100, 0, 1) : 0;
      s.u.fade.value = fade;
    });
    const s = this.s[0];
    this.glow.material.uniforms.col.value.copy(s.u.col.value);
    this.glow.material.uniforms.k.value = s.kind < 0 ? 0 : 1 + s.pop * 2;
    this.glow.position.y = .06 - y - rise;
  }
}

// --- the plate over a rival: place, name, health and the ball in hand; far away only the place
const W2 = 416, H2 = 124;
class Plate {
  constructor(c) {
    this.c = c;
    this.cv = document.createElement('canvas');
    this.cv.width = W2;
    this.cv.height = H2;
    this.x = this.cv.getContext('2d');
    this.t = new THREE.CanvasTexture(this.cv);
    this.t.colorSpace = THREE.SRGBColorSpace;
    this.o = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.t, depthWrite: false, fog: false, toneMapped: false }));
    this.o.layers.set(SIGN);
    this.o.renderOrder = 5;
    this.key = '';
    // Clear of the roof and of what is strapped to it.
    this.foot = c.g.userData.tall + .18;
  }
  draw(place, far, hot) {
    const { c, x } = this;
    const v = c.items?.length ? kindOf(c.items[0]) : -1;
    const n = blocks(c.spec.hp);
    const q = clamp(c.hp / c.spec.hp, 0, 1);
    const key = [c.name, place, far, v, Math.ceil(q * n * 2), hot].join();
    if (key === this.key)
      return;
    this.key = key;
    x.clearRect(0, 0, W2, H2);
    x.textBaseline = 'middle';
    const box = (l, t, w, h) => {
      // The sky behind a plate can be many times brighter than white: very little of it may come through.
      x.fillStyle = '#0b0c0efa';
      x.beginPath();
      x.roundRect(l, t, w, h, 6);
      x.fill();
    };
    if (far) {
      const l = W2 / 2 - 44;
      box(l, 20, 88, 84);
      x.fillStyle = paintOf(c.paint);
      x.fillRect(l, 20, 10, 84);
      x.fillStyle = hot ? '#ff7a3a' : '#fff';
      x.font = '700 76px "Sofia Sans Extra Condensed",sans-serif';
      x.textAlign = 'center';
      x.fillText(String(place), l + 49, 65, 70);
      x.textAlign = 'left';
    }
    else {
      const cell = 22, gap = 5, w = n * (cell + gap) - gap, X0 = (W2 - w) / 2, Y0 = 94;
      box(X0 - 7, Y0 - 6, w + 14, 25);
      for (let i = 0; i < n; i++) {
        const f = clamp(q * n - i, 0, 1);
        x.fillStyle = '#fff3';
        x.fillRect(X0 + i * (cell + gap), Y0, cell, 13);
        if (f > 0) {
          x.fillStyle = tone(q);
          x.fillRect(X0 + i * (cell + gap), Y0, cell * Math.max(.25, f), 13);
        }
      }
      x.font = '700 50px "Sofia Sans Extra Condensed",sans-serif';
      const nm = c.name, tw = Math.min(260, x.measureText(nm).width), pw = 40, iw = v >= 0 ? 62 : 0, all = pw + tw + (iw ? iw + 12 : 0);
      let X = (W2 - all) / 2;
      box(X - 12, 14, all + 24, 66);
      x.fillStyle = paintOf(c.paint);
      x.fillRect(X - 12, 14, 7, 66);
      x.fillStyle = hot ? '#ff7a3a' : '#c6cacf';
      x.fillText(String(place), X + 4, 49, 36);
      X += pw;
      x.fillStyle = '#fff';
      x.fillText(nm, X, 49, 260);
      X += tw + 12;
      if (v >= 0) {
        x.fillStyle = '#08090b';
        x.beginPath();
        x.arc(X + 28, 47, 27, 0, 7);
        x.fill();
        x.lineWidth = 5;
        x.strokeStyle = ITEMS[v].color;
        x.stroke();
        x.save();
        x.translate(X + 10, 29);
        x.scale(.36, .36);
        glyph(x, v, '#fff');
        x.restore();
      }
    }
    this.t.needsUpdate = true;
  }
  // share: height of the plate in the picture; up: how far it is moved to make room, in half screens
  place(cam, fov, share, up) {
    const g = this.c.g, k = Math.tan(fov * Math.PI / 360) * 2 * this.d, h = k * share;
    this.o.position.set(g.position.x, g.position.y + this.foot + h * .5 + up * k * .5 / cam.zoom, g.position.z);
    this.o.scale.set(h * W2 / H2, h, 1);
  }
}

// How far beside the own line, m, a car behind may drive so that the ball thrown back still strikes it nine times out of ten.
const WIDE = { bitok: 1.4, duplet: 2.4, luza: 2.1 };
const HINT = [['fire', 'вперёд'], ['next', 'следующий'], ['back', 'назад'], ['drop', 'выбросить']];
export class Hud {
  constructor(race, renderer, keys) {
    Object.assign(this, { race, renderer, keys });
    this.mirror = new Mirror();
    this.balls = new Balls(race.me);
    race.scene.add(this.balls.g);
    this.plates = [];
    this.alarm = 0;
    this.broken = 0;
    this.tick = 0;
    this.gaps = {};
    this.beep = 0;
    this.tint = new THREE.Color();
    for (const c of race.cars.values())
      if (!c.me) {
        const p = new Plate(c);
        this.plates.push(p);
        race.scene.add(p.o);
      }
    race.cam.layers.enable(MAIN);
    race.me.g.traverse(o => { if (o.isMesh)
      o.layers.set(MAIN); });
    this.aim = new THREE.Sprite(new THREE.SpriteMaterial({ map: aimMap(), depthTest: false, depthWrite: false, fog: false, transparent: true, toneMapped: false }));
    this.aim.layers.set(SIGN);
    this.aim.renderOrder = 7;
    this.aim.visible = false;
    race.scene.add(this.aim);
    this.view = { cars: [...race.cars.values()], gap: (a, b) => this.gap(a, b.b.i) };
    for (const id of ['feed', 'talk', 'behind', 'board', 'gaps'])
      $('#' + id).textContent = '';
    $('#big').className = '';
    const n = blocks(race.me.spec.hp);
    $('#hp').replaceChildren(...Array.from({ length: n }, () => {
      const i = el('i');
      i.append(el('b'));
      return i;
    }));
    this.seen = { ...store.get('hint', {}) };
    this.initMap();
    this.layout();
    this.on = () => this.layout();
    addEventListener('resize', this.on);
    $('#hud').style.setProperty('--me', paintOf(race.me.paint));
    this.mirror.q.material.uniforms.line.value.set(paintOf(race.me.paint));
    this.hint();
  }
  dispose() {
    removeEventListener('resize', this.on);
    this.mirror.dispose();
  }
  layout() {
    const { l, t, r, b: low } = edges(), W = innerWidth - l - r, H = innerHeight - t - low, em = clamp(Math.min(W / 96, H / 54), PHONE ? 8 : 9, 34);
    this.em = em;
    this.race.cam.zoom = clamp(innerWidth / innerHeight / 1.2, .42, 1);
    this.mirror.layout(em, W, this.renderer.getPixelRatio(), l, t);
    const b = this.mirror.box;
    this.at = [l, t];
    for (const id of ['#hud', '#touch']) {
      $(id).style.setProperty('--u', em + 'px');
      $(id).style.setProperty('--mb', b.y - t + b.h + 'px');
    }
    const c = $('#map'), s = Math.round(em * 12 * Math.min(2, devicePixelRatio));
    c.width = c.height = s;
    this.size = [innerWidth, innerHeight];
    for (const e of $('#behind').children)
      e.size = '';
  }
  gap(a, i) {
    const { N, ds } = this.race.tr;
    let g = (i - a.b.i - (a.b.f || 0) + N) % N;
    if (g > N / 2)
      g -= N;
    return g * ds;
  }
  // The lap and the place come from the same message: at the line they would differ by a whole lap.
  prog(c) { return (c.run ?? c.lap * this.race.tr.N + c.b.i + (c.b.f || 0)) * this.race.tr.ds; }
  // --- messages
  big(t, ms, more) {
    const b = $('#big');
    b.replaceChildren(t, ...more ? [el('small', '', more)] : []);
    b.className = 'on';
    clearTimeout(this.bt);
    this.bt = setTimeout(() => b.className = '', ms);
  }
  line(box, t, ms, max, c) {
    const d = el('div', c), f = $(box);
    d.append(...[t].flat());
    f.append(d);
    while (f.children.length > max)
      f.firstChild.remove();
    setTimeout(() => d.remove(), ms);
  }
  feed(t) { this.line('#feed', t, 4500, 5); }
  // kind 'head': larger, for the race itself.
  talk(t, color, ms = 2200, kind) {
    this.line('#talk', t, ms, 3, kind);
    const { style } = $('#talk').lastChild;
    style.setProperty('--t', ms + 'ms');
    if (color)
      style.setProperty('--c', color);
  }
  // The first two balls of each kind say what they do.
  got(kind) {
    const met = store.get('met', []);
    if ((met[kind] || 0) > 1)
      return;
    met[kind] = (met[kind] || 0) + 1;
    store.set('met', met);
    this.talk(`${ITEMS[kind].name}: ${say(ITEMS[kind].hint)}`, ITEMS[kind].color, 3600);
  }
  // Who has wrecked whom, and with which ball between the names; a cross stands for the bare car.
  wreck(by, kind, whom) {
    const mark = kind < 0 ? el('span', 'x', '×') : sign(kind);
    this.feed([by, mark, whom]);
  }
  suit(shaky, cross) {
    this.shaky = shaky;
    this.cross = cross;
    this.hint();
  }
  // The picture and the screen break up for a moment when the player is struck.
  hit(kind, k) {
    this.broken = Math.min(1, Math.max(this.broken, k));
    this.tint.set(ITEMS.find(i => i.id === kind)?.color || '#ff3a2c');
    if (!this.shaky)
      return;
    const h = $('#hud'), ms = 260 + 220 * k;
    h.animate([{ transform: 'none' }, { transform: `translate(${8 * k}px,${-5 * k}px) skewX(${-3 * k}deg)` }, { transform: `translate(${-10 * k}px,${3 * k}px) skewX(${2 * k}deg)`, opacity: .55 }, { transform: `translate(${4 * k}px,${2 * k}px)` }, { transform: 'none' }], { duration: ms, easing: 'steps(6)' });
    // The colours are set step by step: an animation from one filter to another closes the browser in the newest WebKit.
    this.flash?.forEach(clearTimeout);
    this.flash = [['invert(.5) hue-rotate(27deg)', 1], ['', 3], ['saturate(1.7)', 4], ['', 6]].map(([f, step]) => setTimeout(() => h.style.filter = f, ms * step / 6));
  }
  used(id) {
    this.seen[id] = (this.seen[id] || 0) + 1;
    if (this.seen[id] <= 3)
      store.set('hint', this.seen);
    this.hint();
  }
  // The cross of keys stays on the screen until each of them has been used a few times.
  hint() {
    const h = $('#hint'), need = this.cross === 'on' || this.cross !== 'off' && HINT.some(([id]) => (this.seen[id] || 0) < 2);
    h.hidden = !need;
    if (!need)
      return;
    h.replaceChildren(...HINT.map(([id, t]) => {
      const d = el('div', id);
      d.append(el('kbd', '', this.keys?.label(id) ?? ''), el('span', '', say(t)));
      return d;
    }));
    this.with = this.keys?.with;
  }
  initMap() {
    const { tr } = this.race, p = new Path2D();
    for (let i = 0; i < tr.N; i++)
      p.lineTo(tr.X[i], tr.Z[i]);
    p.closePath();
    this.road = p;
  }
  map(sp, top) {
    const { race } = this;
    const { me, tr } = race;
    const x = $('#map').getContext('2d');
    const S = x.canvas.width;
    const r = S / 2;
    const R = r * .80;
    const h = this.mapH = this.mapH == null ? me.vh : this.mapH + wrap(me.vh - this.mapH) * .16;
    const px = me.g.position.x;
    const pz = me.g.position.z;
    const zoom = R / (150 + sp * 1.1);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, S, S);
    // The ring is the speed: it starts at the lower left and ends at the lower right.
    const A0 = Math.PI * .75, A1 = Math.PI * 2.25, q = clamp(sp * 3.6 / 320, 0, 1), lw = S * .028;
    x.lineCap = 'butt';
    x.lineWidth = lw;
    x.strokeStyle = '#ffffff30';
    x.beginPath();
    x.arc(r, r, r * .92, A0, A1);
    x.stroke();
    x.strokeStyle = me.b.boost > 0 ? '#ff7a1a' : '#f2f3f3';
    x.beginPath();
    x.arc(r, r, r * .92, A0, A0 + (A1 - A0) * q);
    x.stroke();
    x.lineWidth = S * .008;
    x.strokeStyle = '#0009';
    for (let k = 1; k < 8; k++) {
      const a = A0 + (A1 - A0) * k / 8, c = Math.cos(a), s = Math.sin(a);
      x.beginPath();
      x.moveTo(r + c * r * .885, r + s * r * .885);
      x.lineTo(r + c * r * .955, r + s * r * .955);
      x.stroke();
    }
    x.save();
    x.beginPath();
    x.arc(r, r, R, 0, 7);
    x.fillStyle = '#0b0c0ecc';
    x.fill();
    x.clip();
    x.translate(r, r * 1.22);
    x.rotate(Math.PI + h);
    x.scale(zoom, zoom);
    x.translate(-px, -pz);
    x.lineJoin = 'round';
    for (const [w, col] of [[tr.half * 2 + 20 / zoom * .30, '#000a'], [Math.max(tr.half * 1.7, 7 / zoom), '#c9cdd1']]) {
      x.lineWidth = w;
      x.strokeStyle = col;
      x.stroke(this.road);
    }
    {
      const i = 0, a = 11 / zoom;
      x.lineWidth = 4 / zoom * S / 380;
      x.strokeStyle = '#ff5a1f';
      x.beginPath();
      x.moveTo(tr.X[i] - tr.TZ[i] * a, tr.Z[i] + tr.TX[i] * a);
      x.lineTo(tr.X[i] + tr.TZ[i] * a, tr.Z[i] - tr.TX[i] * a);
      x.stroke();
    }
    const k = S / 380 / zoom;
    for (const s of race.shots.values()) {
      x.fillStyle = s.kind === 'luza' ? '#ff4f8a' : '#ff5a1f';
      x.beginPath();
      x.arc(s.x, s.z, (s.kind === 'luza' ? 4 : 5) * k, 0, 7);
      x.fill();
    }
    for (const c of [...race.cars.values()].sort((a, b) => a.me - b.me)) {
      if (c.dead)
        continue;
      x.save();
      x.translate(c.g.position.x, c.g.position.z);
      x.rotate(-c.vh);
      const s = (c.me ? 15 : 12) * k;
      x.beginPath();
      x.moveTo(0, s);
      x.lineTo(s * .74, -s * .8);
      x.lineTo(0, -s * .38);
      x.lineTo(-s * .74, -s * .8);
      x.closePath();
      x.fillStyle = c.me ? '#fff' : paintOf(c.paint);
      x.fill();
      x.lineWidth = 3 * k;
      x.strokeStyle = c.me ? '#ff5a1f' : '#000c';
      x.stroke();
      x.restore();
    }
    x.restore();
  }
  update(dt) {
    const { race } = this;
    const { me, cfg, tr, pos } = race;
    const hunt = cfg.mode === 'hunt';
    const p = pos.indexOf(race.myId) + 1;
    const sp = Math.hypot(me.b.vx, me.b.vz);
    this.tick += dt;
    if (this.size[0] !== innerWidth || this.size[1] !== innerHeight)
      this.layout();
    this.balls.update(dt, race);
    this.balls.g.visible &&= !race.staged;
    if (this.staged !== race.staged)
      $('#hud').classList.toggle('staged', this.staged = race.staged);
    this.broken = Math.max(0, this.broken - dt * 1.9);
    put($('#place b'), p ? String(p) : '–');
    put($('#place span'), '/' + race.cars.size);
    if (p && this.p && p !== this.p) {
      const n = $('#place b');
      n.animate([{ transform: 'scale(1.35)', color: p < this.p ? '#ff5a1f' : '#ff3a2c' }, { transform: 'none' }], 420);
    }
    this.p = p || this.p;
    const T = Math.max(0, hunt ? cfg.time - Math.max(0, race.t) : race.finish ?? race.t);
    put($('#lap b'), hunt ? say('Очки {0}', me.score) : cfg.mode === 'test' ? say('Круг {0}', me.lap + 1) : say('Круг {0}/{1}', clamp(me.lap + 1, 1, cfg.laps), cfg.laps));
    put($('#lap span'), `${Math.floor(T / 60)}:${String(Math.floor(T % 60)).padStart(2, '0')}${hunt ? '' : '.' + Math.floor(T * 10 % 10)}`);
    put($('#speed b'), String(Math.round(sp * 3.6)));
    put($('#speed i'), me.b.gear == null ? '' : me.b.gear < 0 ? 'R' : me.b.gear === 0 ? 'N' : String(me.b.gear));
    {
      const q = clamp(me.hp / me.spec.hp, 0, 1), key = Math.round(q * 200) + '' + me.dead;
      if (key !== this.hpKey) {
        this.hpKey = key;
        const l = $('#hp').children, n = l.length;
        for (let i = 0; i < n; i++) {
          const f = me.dead ? 0 : clamp(q * n - i, 0, 1);
          l[i].firstChild.style.transform = `scaleX(${f && Math.max(.22, f)})`;
        }
        $('#hp').style.setProperty('--c', tone(q));
        $('#hp').classList.toggle('low', q <= .3 && !me.dead);
      }
    }
    if (this.keys?.with !== this.with && !$('#hint').hidden)
      this.hint();
    $('#hint').classList.toggle('on', me.items.length > 0 && !me.dead && race.t > 0);
    // Neighbours: seconds behind the car ahead and in front of the one behind, refreshed four times a second.
    // The seconds are written four times a second, the names as soon as somebody is passed: they must agree with the place.
    const beside = pos[p - 2] + ' ' + pos[p];
    if ((this.slow = (this.slow || 0) - dt) < 0 || beside !== this.beside) {
      this.slow = .25;
      this.beside = beside;
      const g = $('#gaps'), rows = [];
      for (const [k, sign] of [[p - 2, '▲'], [p, '▼']]) {
        const c = p && this.race.cars.get(pos[k]);
        if (!c)
          continue;
        if (hunt) {
          rows.push([sign, c.name, String(c.score), c.paint]);
          continue;
        }
        const d = Math.abs(this.prog(c) - this.prog(me)), v = Math.max(18, sign === '▲' ? sp : Math.hypot(c.b.vx, c.b.vz));
        rows.push([sign, c.name, c.dead ? say('разбит') : d / v < 60 ? (d / v).toFixed(1) + say(' с') : '', c.paint]);
      }
      const key = JSON.stringify(rows);
      if (key !== this.gk) {
        this.gk = key;
        g.replaceChildren(...rows.map(([s, n, t, c]) => {
          const d = el('div');
          d.style.setProperty('--c', paintOf(c));
          d.append(el('i', '', s), el('b', '', n), el('span', '', t));
          return d;
        }));
      }
    }
    {
      const b = $('#board'), on = !!(this.keys?.on('list') || this.keys?.pad && this.keys.was.list);
      if (b.hidden === on)
        b.hidden = !on;
      const key = on ? pos.map(id => race.cars.get(id)?.name).join() + (hunt ? this.view.cars.map(c => c.score) : '') : '';
      if (on && key !== this.bk) {
        this.bk = key;
        b.replaceChildren(...pos.map((id, i) => {
          const c = race.cars.get(id);
          if (!c)
            return '';
          const li = el('li', c.me ? 'me' : '');
          li.style.setProperty('--c', paintOf(c.paint));
          li.append(el('b', '', String(i + 1)), el('span', '', c.name), el('small', '', hunt ? String(c.score) : c.spec.name));
          return li;
        }));
      }
    }
    const al = me.b.vx * tr.TX[me.b.i] + me.b.vz * tr.TZ[me.b.i];
    this.wrong = al < -6 && !me.done ? (this.wrong || 0) + dt : 0;
    if (this.wrong > 1.2) {
      this.wrong = -.6;
      this.talk(say('Неверное направление'), '#fff', 1700, 'head alarm');
    }
    // Standing or turned round for a while: the key that brings the car back. On the glass its button comes.
    this.stuck = race.t > 3 && !me.dead && !me.done && lost(me.b, tr) ? (this.stuck || 0) + dt : 0;
    this.lost = this.stuck > 1.2;
    if (this.stuck > 1.8 && this.keys.with !== 'glass') {
      this.stuck = -1.4;
      this.talk(say('{0}: вернуться на трассу', this.keys.label('reset')));
    }
    this.threat(dt);
    this.rivals(dt, p);
    this.map(sp);
  }
  // A ball that is coming for the player: where from and how far. The beeps get faster as it comes closer.
  threat(dt) {
    const { race } = this, { me } = race;
    let best = null;
    if (!me.dead && !me.done)
      for (const s of race.shots.values()) {
        if (s.kind === 'luza' && !(s.vx || s.vz))
          continue;
        const dx = me.b.x - s.x;
        const dz = me.b.z - s.z;
        const l = Math.hypot(dx, dz);
        const rx = s.vx - me.b.vx;
        const rz = s.vz - me.b.vz;
        const near = (rx * dx + rz * dz) / (l || 1);
        if (s.target === race.myId ? l > 150 : near < 12 || l > 70 || Math.abs(rx * dz - rz * dx) / (Math.hypot(rx, rz) || 1) > 3.4 || l < 7)
          continue;
        if (!best || l < best.l)
          best = { l, v: near, ahead: Math.sin(me.b.h) * -dx + Math.cos(me.b.h) * -dz > 0, kind: s.kind, x: s.x, z: s.z };
      }
    const w = $('#warn');
    this.alarm = best && !best.ahead ? 1 : 0;
    // The first times it also tells how to get away.
    if (best?.kind === 'bitok' && !w.classList.contains('on'))
      this.taught = (this.taught || 0) + 1;
    w.classList.toggle('on', !!best);
    if (best) {
      // The moment to slide aside: earlier the ball still follows the car, later the car has no time to get out of its way.
      const soon = best.l < clamp(best.v, 5, 60) * 1.15;
      const how = best.kind === 'bitok' && !best.ahead && this.taught < 5 ? ` · ${say(soon ? 'сейчас: {0} и руль!' : 'готовьтесь: {0} и руль', this.keys.label('hand'))}` : '';
      put(w, `${best.ahead ? '▲' : '▼'} ${ITEMS.find(i => i.id === best.kind).name} · ${Math.max(1, Math.round(best.l))} ${say('м')}${how}`);
      w.classList.toggle('near', soon);
      const t = $('#closing');
      t.style.setProperty('--d', clamp(best.l / 130, .04, 1).toFixed(3));
      t.className = soon ? 'on near' : 'on';
      if ((this.beep -= dt) < 0) {
        this.beep = clamp(best.l / 190, .07, .5);
        audio.sfx('warn', clamp(1 - best.l / 130, .05, 1), best);
      }
    }
    else {
      this.beep = 0;
      $('#closing').className = '';
    }
  }
  rivals(dt, p) {
    const { race } = this, { me, pos } = race, fov = race.cam.fov;
    const V = this.v3 ||= new THREE.Vector3(), taken = [], dots = [], asp = innerWidth / innerHeight, { zoom } = race.cam;
    // In a small window the name keeps the size of a letter that can be read.
    const tall = Math.max(.062, 32 / innerHeight / zoom), w = tall * W2 / H2 / asp * 1.5 * zoom, step = tall * 1.75 * zoom;
    // Nothing may stand before the lamps of the start.
    const waiting = race.t < .8;
    let full = 0;
    for (const q of this.plates)
      q.d = race.cam.position.distanceTo(q.c.g.position);
    // Two cars side by side change places all the time; their names do not, until one is clearly nearer.
    this.plates.sort((a, b) => a.d - b.d + (a.low ? -2.5 : 0) - (b.low ? -2.5 : 0));
    for (const q of this.plates) {
      const c = q.c;
      q.o.visible = c.g.visible && q.d < (waiting ? 24 : 260) && !race.look && !race.staged;
      if (!q.o.visible)
        continue;
      const n = pos.indexOf(c.id) + 1;
      V.copy(c.g.position);
      V.y += q.foot + .4;
      V.project(race.cam);
      const seen = V.z < 1 && Math.abs(V.x) < 1.1;
      let near = seen && q.d < 62 && full < 4, h = near ? tall : .036, up = 0, room = true;
      // Names must not cover each other: the farther one moves up, and loses its name when there is no room.
      if (near) {
        for (let k = 0; k < 4; k++) {
          const o = taken.find(o => Math.abs(o.x - V.x) < w && Math.abs(o.y - (V.y + up)) < step * .99);
          if (!o)
            break;
          up = o.y + step - V.y;
        }
        if (up > step * 2.9) {
          near = false;
          h = .036;
          up = 0;
        }
        else {
          taken.push({ x: V.x, y: V.y + up });
          full++;
        }
      }
      // Far away there is only the place: of two such plates the farther one moves up, and on a name it gives way.
      if (!near && seen) {
        const beside = () => dots.some(o => Math.abs(o.x - V.x) < .06 * zoom / asp && Math.abs(o.y - V.y - up) < .055 * zoom);
        while (up < .11 * zoom && beside())
          up += .058 * zoom;
        room = !beside() && !taken.some(o => Math.abs(o.x - V.x) < w * .5 + .03 * zoom / asp && Math.abs(o.y - V.y - up) < step * .72);
        if (room)
          dots.push({ x: V.x, y: V.y + up });
      }
      q.shown = clamp((q.shown ?? 1) + (room ? dt : -dt) * 8, 0, 1);
      q.low = near && !up;
      q.up = (q.up || 0) + (up - (q.up || 0)) * Math.min(1, dt * 14);
      q.place(race.cam, fov, h, q.up);
      q.draw(n || '', !near, n === 1);
      q.o.material.opacity = q.shown * (q.d > 200 ? (260 - q.d) / 60 : q.d < 9 ? clamp((q.d - 5) / 4, 0, 1) : 1);
    }
    // Whom the chosen ball would strike if thrown ahead now. On the glass every ball is at hand: the first one that has somebody to strike.
    const ahead = { bitok: () => aim(this.view, me)[0], magnit: () => inReach(this.view, me, 1, 120)[0] };
    const hand = me.dead || me.done ? [] : this.keys.with === 'glass' ? me.items : me.items.slice(race.sel, race.sel + 1);
    let v, o = null;
    for (v of hand)
      if (o = ahead[ITEMS[kindOf(v)].id]?.())
        break;
    this.aim.visible = !!o && o.g.visible;
    if (this.aim.visible) {
      const g = o.g.position, d = race.cam.position.distanceTo(g), s = Math.max(3.1, d * .075) * (1 + .06 * Math.sin(this.tick * 9));
      this.aim.position.set(g.x, g.y + .75, g.z);
      this.aim.scale.set(s, s, 1);
      this.aim.material.color.set(ITEMS[kindOf(v)].color).multiplyScalar(1.7);
      this.aim.material.rotation = this.tick * 1.1;
    }
    // Names of the two nearest cars in the mirror.
    if ((this.mt = (this.mt || 0) - dt) < 0)
      this.mt = .05;
    else
      return;
    const blind = me.done || race.look || race.staged;
    this.sight(me, blind ? [] : hand, blind);
    const nearest = blind ? [] : this.view.cars.filter(c => !c.me && !c.dead && c.g.visible).map(c => [-this.gap(me, c.b.i + (c.b.f || 0)), c]).filter(q => q[0] > 3 && q[0] < 160).sort((a, b) => a[0] - b[0]).slice(0, 2);
    const box = $('#behind');
    while (box.children.length < 2)
      box.append(el('div'));
    const m = this.mirror, labels = [...box.children];
    // A label stays with its car: handed out by distance, a name would stand there twice while one of the two fades.
    for (const [, c] of nearest)
      if (!labels.some(e => e.car === c))
        labels.find(e => !nearest.some(q => q[1] === e.car)).car = c;
    let first = null;
    for (const e of labels.sort((a, b) => nearest.findIndex(q => q[1] === a.car) - nearest.findIndex(q => q[1] === b.car))) {
      const q = nearest.find(q => q[1] === e.car);
      let on = !!q;
      if (q) {
        V.set(q[1].g.position.x, q[1].g.position.y + 1.5, q[1].g.position.z).project(m.cam);
        // A car beside the player shows only a part of itself at the rim: its name stays there and does not pass to the one behind it.
        const x = clamp(-V.x, -.84, .84), at = m.box.x - this.at[0] + (x * .5 + .5) * m.box.w;
        on = V.z < 1 && Math.abs(V.x) < 1.2;
        if (on) {
          const held = q[1].items || [], sig = `${q[1].name} ${Math.round(q[0])} ${held}`;
          if (e.sig !== sig) {
            e.sig = sig;
            e.replaceChildren(`${q[1].name} ${Math.round(q[0])} ${say('м')}`, ...held.map(v => {
              const s = el('i', '', '●');
              s.style.color = ITEMS[kindOf(v)].color;
              return s;
            }));
          }
          const size = `${q[1].name} ${held.length} ${q[0] >= 99.5}`;
          if (e.size !== size)
            Object.assign(e, { size, wide: e.offsetWidth, tall: e.offsetHeight });
          // Two names that would cover each other stand one below the other.
          const low = first && Math.abs(first.at - at) < (first.wide + e.wide) / 2 + 8;
          first ||= { at, wide: e.wide };
          e.style.transform = `translate(${at.toFixed(1)}px,${(m.box.y - this.at[1] + m.box.h * .10 + (low ? e.tall * 1.3 : 0)).toFixed(1)}px) translateX(-50%)`;
        }
      }
      if (e.on !== on) {
        e.on = on;
        e.style.opacity = on ? 1 : 0;
      }
    }
  }
  // The mark at the lower rim of the mirror lights up when one of these balls, thrown back, would strike somebody.
  sight(me, hand, blind) {
    const s = $('#sight'), fx = Math.sin(me.b.h), fz = Math.cos(me.b.h);
    const v = hand.find(v => {
      const kind = ITEMS[kindOf(v)].id;
      return kind === 'magnit' ? inReach(this.view, me, -1, 80).length > 0 : kind in WIDE && this.view.cars.some(c => {
        const dx = c.b.x - me.b.x, dz = c.b.z - me.b.z, back = -(dx * fx + dz * fz);
        return !c.me && !c.dead && back > 5 && back < 45 && Math.abs(dz * fx - dx * fz) < WIDE[kind];
      });
    }), on = v != null;
    s.hidden = blind;
    s.classList.toggle('on', on);
    s.style.color = on ? ITEMS[kindOf(v)].color : '';
  }
  // Called around the main picture: the mirror's own small picture first, the window itself on top at the end.
  before(dt) {
    const { race } = this;
    if (race.look)
      this.mirror.h = null;
    if (race.me.done || race.staged || race.look)
      return;
    this.mirror.render(this.renderer, race.world, race.me.g.position, race.me.vh ?? race.me.b.h, dt, { slope: race.chase.slope, alarm: this.alarm * (.55 + .45 * Math.sin(this.tick * 20)), hit: this.broken });
  }
  after() {
    if (!this.race.me.done && !this.race.look && !this.race.staged)
      this.mirror.draw(this.renderer, innerHeight);
  }
}

let aimTex;
const aimMap = () => aimTex ||= (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.translate(128, 128);
  x.lineCap = 'round';
  for (const [w, col] of [[20, '#0008'], [11, '#fff']]) {
    x.lineWidth = w;
    x.strokeStyle = col;
    for (let k = 0; k < 3; k++) {
      x.beginPath();
      x.arc(0, 0, 104, k * 2.094 + .30, k * 2.094 + 1.55);
      x.stroke();
      const a = k * 2.094 + .92;
      x.beginPath();
      x.moveTo(Math.cos(a) * 104, Math.sin(a) * 104);
      x.lineTo(Math.cos(a) * 80, Math.sin(a) * 80);
      x.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData.shared = true;
  return t;
})();

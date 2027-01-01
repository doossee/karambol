import * as THREE from 'three';
import { FullScreenQuad } from '../vendor/jsm/postprocessing/Pass.js';
import { SEEN } from './cine.js';
import { DEVELOP } from './film.js';
import { PHONE } from './phone.js';

// The rear view window. A second small camera looks back from the middle of the player's car, which it does not see; the picture is flipped like in a real mirror.
// It uses the shadows, the eye and the film of the main picture. Things on layer MAIN are left out of it: at this size nobody would see them.
// Things on layer BACK are seen only in it.
export const MAIN = 1, BACK = 2;
const FAR = 240;
export class Mirror {
  constructor() {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, samples: PHONE ? 2 : 4 });
    this.cam = new THREE.PerspectiveCamera(17, 4.7, .3, FAR);
    this.cam.layers.enable(BACK);
    this.h = null;
    this.box = { x: 0, y: 0, w: 1, h: 1, pad: 0 };
    this.q = new FullScreenQuad(new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: {
        ...SEEN, t: { value: this.rt.texture }, size: { value: new THREE.Vector2(1, 1) }, pad: { value: 0 },
        line: { value: new THREE.Color('#ff5a1f') }, alarm: { value: 0 }, hit: { value: 0 }, time: { value: 0 },
      },
      vertexShader: `varying vec2 v;
    flat varying float light;
    uniform sampler2D tEye;
    void main() {
      v = uv;
      light = exp2(texelFetch(tEye, ivec2(0), 0).x);
      gl_Position = vec4(position.xy, 0., 1.);
    }`,
      fragmentShader: `varying vec2 v;
    flat varying float light;
    uniform sampler2D t;
    uniform vec2 size;
    uniform float pad, alarm, hit, time;
    uniform vec3 line;
    ${DEVELOP}
    // Distance in pixels to a wide lens: rounded box, a little narrower at the bottom, with a soft belly.
    float lens(vec2 p, vec2 b) {
      p.x *= 1. + .045 * (1. - (p.y / b.y + 1.) * .5);
      b.y -= b.y * .10 * pow(abs(p.x) / b.x, 2.);
      float r = b.y * .52;
      vec2 q = abs(p) - b + r;
      return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
    }
    void main() {
      vec2 b = size * .5, p = (v - .5) * (size + 2. * pad);
      float d = lens(p, b), e = fwidth(d);
      vec2 u = p / size + .5;
      u.x = 1. - u.x;
      float g = hit * (step(.5, fract(sin(floor(u.y * 14.) + floor(time * 24.)) * 43.7)) * .06);
      vec3 c = vec3(texture2D(t, u + vec2(g, 0.)).r, texture2D(t, u).g, texture2D(t, u - vec2(g, 0.)).b);
      float k = smoothstep(-size.y * .34, 0., d);
      c *= (1. - .42 * k * k) * light * vec3(.88, .95, 1.02);
      c = develop(c) + vec3(.010, .013, .018) * (1. - u.y);
      vec3 rim = mix(vec3(.020, .022, .026), vec3(.13, .14, .155), smoothstep(-2., 8., p.y - b.y + 9.));
      float w = max(3., size.y * .045);
      c = mix(c, rim, smoothstep(-w - e, -w + e, d));
      vec3 lc = mix(line, vec3(1., .09, .05), alarm);
      float glow = exp(-max(d, 0.) / (pad * .30)) * (.30 + .70 * alarm), a = 1. - smoothstep(-e, e, d);
      gl_FragColor = vec4(mix(lc, c, a), max(a, glow * (1. - smoothstep(pad * .75, pad * .98, d))));
    }` }));
  }
  // em: the size unit of the race screen, px. The window keeps clear of the place on the left and the map on the right.
  // In an upright window there is no room between them: it stands below.
  // W: the free width, which begins at l, t.
  layout(em, W, ratio, l = 0, t = 0) {
    const w = Math.min(34.5 * em, W * .94), h = w * .212;
    this.em = em;
    this.box = { x: l + (W - w) / 2, y: t + (W < 62 * em ? 13.8 : 1.1) * em, w, h, pad: 1.1 * em };
    const k = Math.min(ratio, 1.5);
    this.rt.setSize(Math.round(w * k), Math.round(h * k));
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }
  // car: {x, y, z}; h: where the player's car points; slope: of the road, up is above 0. Drawn in every frame: skipping some makes the rhythm uneven.
  render(r, world, car, h, dt, { slope = 0, alarm = 0, hit = 0 } = {}) {
    const { scene } = world, c = this.cam, u = this.q.material.uniforms, fog = scene.fog, { near, far } = fog || {}, tone = r.toneMapping;
    this.h = this.h == null ? h : this.h + Math.atan2(Math.sin(h - this.h), Math.cos(h - this.h)) * Math.min(1, dt * 11);
    u.alarm.value += (alarm - u.alarm.value) * Math.min(1, dt * 14);
    u.hit.value = hit;
    u.time.value = (u.time.value + dt) % 100;
    const s = Math.sin(this.h), k = Math.cos(this.h);
    c.position.set(car.x, car.y + 1.42, car.z);
    c.lookAt(car.x - s * 40, car.y - .5 - slope * 40, car.z - k * 40);
    // The same fog with other distances: for another object three.js would look up the program of every material anew, 20 ms a frame.
    if (fog) {
      fog.far = Math.min(FAR, far);
      fog.near = Math.min(fog.far * .25, near + 20);
    }
    r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(this.rt);
    r.render(scene, c);
    r.setRenderTarget(null);
    r.toneMapping = tone;
    if (fog)
      Object.assign(fog, { near, far });
  }
  draw(r, H) {
    const { x, y, w, h, pad } = this.box, u = this.q.material.uniforms, auto = r.autoClear, k = r.getPixelRatio();
    u.size.value.set(w * k, h * k);
    u.pad.value = pad * k;
    r.autoClear = false;
    r.setViewport(x - pad, H - y - h - pad, w + 2 * pad, h + 2 * pad);
    this.q.render(r);
    r.setViewport(0, 0, innerWidth, H);
    r.autoClear = auto;
  }
  dispose() {
    this.rt.dispose();
    this.q.material.dispose();
    this.q.dispose();
  }
}

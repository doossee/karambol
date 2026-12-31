import * as THREE from 'three';
import { FullScreenQuad } from '../vendor/jsm/postprocessing/Pass.js';
import { CORNER, view } from './fxpass.js';
import { LAMPLIGHT, SUN, SUN_IN_AIR } from './light.js';
import { MAIN } from './mirror.js';

// Lamps that light the smoke.
export const LAMPS = 12;
const POOLS = 32;
// At night the picture is exposed for the dark: what glows by itself would burn out to white, so it gets this share of its strength.
const NIGHT = .5;

// sunny(w): the share of the sun that reaches a point of the world, 0..1. street(w): light of lamps and signs there.
// Their uniforms are among those of Light.
export const SUNNY = `${SUN_IN_AIR}
${LAMPLIGHT}
float sunny(vec3 w) { return sunInAir(w); }
vec3 street(vec3 w) { return uLight[12].x > 0. ? lampsAt(w, vec3(0., 1., 0.)) : vec3(0.); }`;

// Everything that lights the effects: sun, sky, haze and shadows of the track, and the flashes, flames and tail lights around the camera.
// The strongest of those also fall on the road, the walls and the cars: one box of light each, drawn over the finished picture.
export class Light {
  constructor(world, low) {
    const { scene, sun, env: e, look } = world, fog = scene.fog;
    this.sun = sun;
    this.uniforms = {
      ...SUN,
      sunDir: { value: world.sunDir },
      sunCol: { value: sun.color.clone().multiplyScalar(sun.intensity / Math.PI) },
      upCol: { value: new THREE.Color() },
      sideCol: { value: new THREE.Color() },
      downCol: { value: new THREE.Color() },
      hazeCol: { value: fog.color },
      fogAt: { value: new THREE.Vector2(fog.near, fog.far) },
      mist: { value: look.mist.thick / .0012 },
      bright: { value: e.night ? NIGHT : 1 },
      lampAt: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -1e4, 0, 1)) },
      lampCol: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3()) },
    };
    this.lamps = Array.from({ length: POOLS }, () => ({ x: 0, y: 0, z: 0, size: 1, r: 0, g: 0, b: 0, hollow: 0, power: 0 }));
    this.used = 0;
    this.flashes = [];
    if (!low)
      this.pools();
  }
  // Light of the sky on white sheets that face up, sideways and down, clouds included. The roughest level of the picture that lights all
  // materials holds it for every direction. Call it before the first picture.
  measure(renderer, { environment, environmentIntensity }) {
    const quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { sky: { value: environment } },
      vertexShader: 'void main() { gl_Position = vec4(position, 1.); }',
      fragmentShader: `
uniform samplerCube sky;
vec3 on(float x, float y, float z) { return textureLod(sky, vec3(x, y, z), 99.).rgb; }
void main() {
  vec3 side = (on(1., 0., 0.) + on(-1., 0., 0.) + on(0., 0., 1.) + on(0., 0., -1.)) * .25;
  gl_FragColor = vec4(gl_FragCoord.x < 1. ? on(0., 1., 0.) : gl_FragCoord.x < 2. ? side : on(0., -1., 0.), 1.);
}`,
    }));
    const t = new THREE.WebGLRenderTarget(3, 1, { type: THREE.FloatType, depthBuffer: false }), c = new Float32Array(12);
    renderer.setRenderTarget(t);
    quad.render(renderer);
    renderer.setRenderTarget(null);
    renderer.readRenderTargetPixels(t, 0, 0, 3, 1, c);
    ['upCol', 'sideCol', 'downCol'].forEach((name, i) => this.uniforms[name].value.fromArray(c, i * 4).multiplyScalar(environmentIntensity));
    quad.material.dispose();
    quad.dispose();
    t.dispose();
  }
  pools() {
    const box = new THREE.BoxGeometry(2, 2, 2), g = new THREE.InstancedBufferGeometry();
    g.index = box.index;
    g.setAttribute('position', box.attributes.position);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(POOLS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(POOLS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('at', this.at);
    g.setAttribute('col', this.col);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: view,
      vertexShader: `
// col.a: what stands nearer to the lamp than that stays dark, m.
attribute vec4 at, col;
varying vec4 eye, c;
${CORNER}
void main() {
  eye = vec4((viewMatrix * vec4(at.xyz, 1.)).xyz, at.w);
  gl_Position = projectionMatrix * vec4(eye.xyz + mat3(viewMatrix) * position * at.w, 1.);
  c = vec4(col.rgb * corner(gl_Position), col.a);
}`,
      fragmentShader: `
uniform sampler2D tDepth, tScene;
uniform vec2 lens, texel, ray;
varying vec4 eye, c;
void main() {
  vec2 u = gl_FragCoord.xy * texel;
  float z = 1. / (lens.x * (texture2D(tDepth, u).x * 2. - 1.) + lens.y);
  vec3 p = vec3((u * 2. - 1.) * ray, -1.) * z, d = eye.xyz - p;
  float q = dot(d, d) / (eye.w * eye.w);
  vec3 n = normalize(cross(dFdx(p), dFdy(p)));
  if (q > 1.)
    discard;
  // The raw picture stands in for the colour of the surface: bright and dark places are pulled together, or shadows would stay black.
  vec3 s = texture2D(tScene, u).rgb;
  s = min(s, vec3(4.)) / (.22 + dot(min(s, vec3(4.)), vec3(.3, .6, .1))) * .42 + .008;
  float facing = max(dot(n, normalize(d)), 0.) * .8 + .2, free = clamp((length(d) - c.a * .7) / (c.a * .3 + .001), 0., 1.);
  gl_FragColor = vec4(c.rgb * s * facing * free * (1. - q) * (1. - q) / (1. + 14. * q), 0.);
}`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 0;
    this.mesh.layers.set(MAIN);
  }
  // A lamp for this frame only. size: how far it reaches, m. power: brightness of a white sheet right beside it.
  // hollow: surfaces nearer than that get nothing, so that a thing can burn without being lit by its own fire, m.
  lamp(x, y, z, size, col, power, hollow = 0) {
    if (this.used >= POOLS || power < .01)
      return;
    const l = this.lamps[this.used++];
    l.x = x;
    l.y = y;
    l.z = z;
    l.size = size;
    const p = power * this.uniforms.bright.value;
    l.r = col[0] * p;
    l.g = col[1] * p;
    l.b = col[2] * p;
    l.hollow = hollow;
    l.power = power * size;
  }
  // A lamp that goes out by itself within `life` seconds.
  flash(x, y, z, size, col, power, life) {
    if (this.flashes.length < POOLS)
      this.flashes.push({ x, y, z, size, col, power, life, t: 0 });
  }
  // Call after all lamps of a frame are set: hands them to the cards and to the road.
  update(dt) {
    for (const f of this.flashes) {
      f.t += dt;
      const q = Math.max(0, 1 - f.t / f.life);
      this.lamp(f.x, f.y, f.z, f.size, f.col, f.power * q * q);
    }
    this.flashes = this.flashes.filter(f => f.t < f.life);
    const { lamps, used, uniforms: u } = this;
    for (let i = used; i < POOLS; i++)
      lamps[i].power = 0;
    lamps.sort((a, b) => b.power - a.power);
    for (let i = 0; i < LAMPS; i++) {
      const l = lamps[i], on = i < used;
      u.lampAt.value[i].set(l.x, on ? l.y : -1e4, l.z, l.size);
      u.lampCol.value[i].set(l.r, l.g, l.b);
    }
    if (this.mesh) {
      for (let i = 0; i < used; i++) {
        const l = lamps[i];
        this.at.setXYZW(i, l.x, l.y, l.z, l.size);
        this.col.setXYZW(i, l.r, l.g, l.b, l.hollow);
      }
      this.mesh.geometry.instanceCount = used;
      this.mesh.visible = used > 0;
      this.at.needsUpdate = this.col.needsUpdate = true;
    }
    this.used = 0;
  }
  dispose() {
    this.mesh?.geometry.dispose();
    this.mesh?.material.dispose();
  }
}

import * as THREE from 'three';
import { CORNER, SEE, view } from './fxpass.js';
import { MAIN } from './mirror.js';

const MANY = 8;

// The Pit Stop: a sheet of light climbs through the car and draws the outline of all it meets. The outline is found in the depth of the
// main picture, so neither the rear window nor the fast graphics can show it.
export class Scans {
  constructor(light, tint) {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('look', this.look);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: { ...view, bright: light.bright, tint: { value: new THREE.Vector3(...tint) } },
      vertexShader: `
// look: half the width and half the length of the car, strength.
attribute vec3 look;
varying vec2 at, size;
varying float k, z;
${CORNER}
void main() {
  size = look.xy;
  at = position.xz * (size + .8);
  vec4 v = viewMatrix * modelMatrix * instanceMatrix * vec4(at.x, 0., at.y, 1.);
  z = -v.z;
  gl_Position = projectionMatrix * v;
  k = look.z * corner(gl_Position);
}`,
      fragmentShader: `
uniform vec3 tint;
uniform float bright;
varying vec2 at, size;
varying float k, z;
${SEE}
void main() {
  float gap = behind(z), away = length(max(abs(at) - size + .2, 0.));
  if (gap < -.03)
    discard;
  gap = max(gap, 0.);
  float line = exp(-gap * 15.);
  vec3 c = tint * (exp(-gap * 2.6) * .55 + .015) + mix(tint, vec3(.7, 1., .62), .55) * line * 3.4;
  gl_FragColor = vec4(c * (1. - smoothstep(.1, .9, away)) * k * bright, 0.);
}`,
    }), MANY);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 23;
    this.mesh.layers.set(MAIN);
    this.mesh.count = 0;
    this.many = 0;
    this.up = new THREE.Vector3();
    this.m = new THREE.Matrix4();
  }
  // A sheet through car c for this frame, y metres over its wheels' feet.
  show(c, y, strength) {
    if (this.many === MANY)
      return;
    const { g, spec } = c;
    this.up.set(0, y, 0).applyQuaternion(g.quaternion).add(g.position);
    this.mesh.setMatrixAt(this.many, this.m.makeRotationFromQuaternion(g.quaternion).setPosition(this.up));
    this.look.setXYZ(this.many++, spec.hw, spec.hl, strength);
  }
  update() {
    this.mesh.count = this.many;
    this.mesh.visible = this.many > 0;
    this.mesh.instanceMatrix.needsUpdate = this.look.needsUpdate = this.many > 0;
    this.many = 0;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

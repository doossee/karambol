import * as THREE from 'three';
import { Pass, FullScreenQuad } from '../vendor/jsm/postprocessing/Pass.js';

// Smoke, fire and glow live in scenes of their own. They are drawn after the contact shadows and the motion blur, straight into the
// finished picture, and fade where they meet the things behind them: how far those are is read from the depth of the main picture.
// The fast graphics have no such pass: there the same scene hangs in the main one, and its depth buffer cuts it hard.
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
white.needsUpdate = true;
const pair = () => ({ value: new THREE.Vector2(1, 1) });

const CELLS = 128;
const cells = new THREE.DataTexture(new Uint8Array(CELLS * CELLS).map(() => Math.random() * 256), CELLS, CELLS, THREE.RedFormat);
cells.wrapS = cells.wrapT = THREE.RepeatWrapping;
cells.magFilter = THREE.LinearFilter;
cells.minFilter = THREE.LinearMipmapLinearFilter;
cells.generateMipmaps = cells.needsUpdate = true;

// One set of uniforms for all effects; whoever draws them fills it in. soft: 1 while depth, scene and lens are valid.
// corners: how much the colour pass has already darkened the corners of the picture (its vignette); the effects do the same to themselves.
export const view = { tDepth: { value: white }, tScene: { value: white }, tPicture: { value: white }, tNoise: { value: cells },
  lens: pair(), ray: pair(), texel: pair(), soft: { value: 0 }, corners: { value: 0 } };

// Smooth noise 0..1 with one cell per unit.
export const NOISE = `
uniform sampler2D tNoise;
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  return texture2D(tNoise, (i + f * f * (3. - 2. * f) + .5) / ${CELLS}.).r;
}`;

export const SEE = `
uniform sampler2D tDepth;
uniform vec2 lens, texel;
uniform float soft;
float depthAt(vec2 u) {
  return 1. / (lens.x * (texture2D(tDepth, u).x * 2. - 1.) + lens.y);
}
float depthHere() {
  return depthAt(gl_FragCoord.xy * texel);
}
// Metres from a point z metres away to what stands behind it.
float behind(float z) {
  return soft > .5 ? depthHere() - z : 9.;
}`;

export const CORNER = `
uniform float corners;
float corner(vec4 p) {
  vec2 e = p.xy / p.w * .5;
  return 1. - min(1., dot(e, e)) * corners;
}`;

// Solid pieces that come close to the eye dissolve in a fine grain instead of filling the picture.
export const dissolve = s => {
  s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) > smoothstep(1.1, 2.3, vViewPosition.z))
  discard;`);
};

// How many screens full of smoke it takes until the smoke is drawn at a half, a third and a quarter of the size of the picture: cards that
// cover so much are blurred by each other anyway. It goes back when there is much less again.
const THICK = [2.4, 12, 30], LESS = .7;

export class FxPass extends Pass {
  constructor() {
    super();
    this.needsSwap = false;
    this.fx = null;
    this.camera = null;
    this.corners = .62;
    this.level = 0;
    this.texel = new THREE.Vector2(1, 1);
    this.clear = new THREE.Color();
    const half = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.smoke = half();
    // A copy of the picture, for hot air and shock waves to bend.
    this.rt = half();
    this.copy = new FullScreenQuad(new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { t: { value: null } },
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: 'varying vec2 v;uniform sampler2D t;void main(){gl_FragColor=vec4(texture2D(t,v).rgb,1.);}',
    }));
  }
  setSize(w, h) {
    for (const t of [this.rt, this.smoke])
      t.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.texel.set(1 / w, 1 / h);
  }
  // write: the raw scene of this frame with its depth. read: the picture so far, which gets the effects on top.
  render(r, write, read) {
    const { fx, camera } = this;
    if (!fx)
      return;
    const auto = r.autoClear, P = camera.projectionMatrix.elements, back = camera.projectionMatrixInverse.elements;
    view.tDepth.value = write.depthTexture;
    view.tScene.value = write.texture;
    view.lens.value.set(back[11], back[15]);
    view.ray.value.set(1 / P[0], 1 / P[5]);
    view.texel.value.copy(this.texel);
    view.soft.value = 1;
    view.corners.value = this.corners;
    r.autoClear = false;
    fx.ready(r, camera, read);
    const { cover } = fx.cards;
    while (cover > THICK[this.level])
      this.level++;
    while (cover < THICK[this.level - 1] * LESS)
      this.level--;
    if (this.level)
      this.small(r, fx.cards, camera);
    fx.cards.split(this.level ? this.smoke : null);
    fx.scene.visible = true;
    r.setRenderTarget(read);
    r.render(fx.scene, camera);
    fx.cards.split(null);
    if (fx.bending()) {
      this.copy.material.uniforms.t.value = read.texture;
      r.setRenderTarget(this.rt);
      this.copy.render(r);
      view.tPicture.value = this.rt.texture;
      r.setRenderTarget(read);
      r.render(fx.bends, camera);
    }
    view.tDepth.value = view.tScene.value = view.tPicture.value = white;
    view.soft.value = view.corners.value = 0;
    r.autoClear = auto;
  }
  // Only the cards, on nothing, in a corner of the small picture that is as large as the level asks for.
  small(r, cards, camera) {
    const { smoke, clear } = this, alpha = r.getClearAlpha(), part = 2 / (this.level + 1), w = Math.ceil(smoke.width * part),
      h = Math.ceil(smoke.height * part);
    r.getClearColor(clear);
    smoke.viewport.set(0, 0, w, h);
    r.setRenderTarget(smoke);
    r.setClearColor(0, 0);
    r.clear(true, false, false);
    r.setClearColor(clear, alpha);
    view.texel.value.set(1 / w, 1 / h);
    cards.alone(true);
    r.render(cards.mesh, camera);
    cards.alone(false);
    view.texel.value.copy(this.texel);
  }
  dispose() {
    this.rt.dispose();
    this.smoke.dispose();
    this.copy.material.dispose();
    this.copy.dispose();
  }
}

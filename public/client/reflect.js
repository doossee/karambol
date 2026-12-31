import * as THREE from 'three';
import { newPlace, place } from '../shared/surface.js';

// The street around the player's car as its paint and glass see it: small cube pictures, one side drawn in each frame.
// Two whole ones are mixed while the third is drawn. Where nothing stands the picture is empty and the sky of the scene shows.
const SIZE = 128;
const REACH = 150;
const SIDES = [0, 1, 4, 5, 2]; // the ground is left out
const EYE = .85; // height of the camera above the road
const PAVEMENT = 6;
const HEAVY = 70000; // triangles

export const AROUND = `
uniform samplerCube roundA, roundB;
uniform vec3 centreA, centreB;
uniform vec4 street;
uniform vec4 walls;
uniform float fresh;
// Light that comes to a point of the car from a direction. a: how much of it was drawn.
vec4 around(vec3 at, vec3 dir, float rough) {
  // The pictures are taken from one point. The ray is cut at the walls of the street, or the houses would swim over the paint.
  vec2 p = vec2(dot(at.xz - street.xy, vec2(-street.w, street.z)) + walls.x, dot(at.xz - street.xy, street.zw));
  vec2 d = vec2(dot(dir.xz, vec2(-street.w, street.z)), dot(dir.xz, street.zw));
  d += vec2(lessThan(abs(d), vec2(1e-4))) * 1e-4;
  vec2 t = (sign(d) * vec2(walls.y, 40.) - p) / d;
  float far = min(t.x, t.y);
  if (dir.y < -1e-4)
    far = min(far, (at.y - walls.z) / -dir.y);
  vec3 hit = at + dir * max(far, .1);
  float level = rough * 5.;
  return mix(textureLod(roundA, hit - centreA, level), textureLod(roundB, hit - centreB, level), fresh);
}`;

const whole = o => {
  for (; o; o = o.parent)
    if (!o.visible || o.isLOD)
      return false;
  return true;
};

// Large things that stand still: houses, walls, bridges, the road. Small ones cannot be made out in the paint of a car.
function sift(scene) {
  const list = [];
  scene.traverse(o => {
    if (o.isLight)
      return list.push(o);
    if (!o.isMesh || o.isInstancedMesh || !(o.layers.mask & 1) || o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender || !whole(o))
      return;
    const m = [o.material].flat()[0];
    const g = o.geometry;
    if (m.transparent || m.alphaTest || !m.depthWrite || !m.colorWrite || m.side === THREE.BackSide)
      return;
    if (!g.boundingSphere)
      g.computeBoundingSphere();
    if (g.boundingSphere.radius > 7 && (g.index || g.attributes.position).count < HEAVY * 3)
      list.push(o);
  });
  return list;
}

export class Surround {
  constructor({ scene, tr }) {
    this.scene = scene;
    this.tr = tr;
    this.at = newPlace();
    const soft = { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter };
    this.rounds = [0, 1, 2].map(() => new THREE.WebGLCubeRenderTarget(SIZE, soft));
    this.centres = this.rounds.map(() => new THREE.Vector3());
    this.camera = new THREE.CubeCamera(.6, REACH, this.rounds[0]);
    this.camera.coordinateSystem = THREE.WebGLCoordinateSystem;
    this.camera.updateCoordinateSystem();
    // Only a list of things to draw: they stay children of the real scene.
    this.stage = new THREE.Scene();
    this.stage.matrixWorldAutoUpdate = false;
    this.step = 0;
    this.old = new THREE.Color();
    this.u = {
      roundA: { value: this.rounds[0].texture },
      roundB: { value: this.rounds[1].texture },
      centreA: { value: new THREE.Vector3() },
      centreB: { value: new THREE.Vector3() },
      street: { value: new THREE.Vector4(0, 0, 0, 1) },
      walls: { value: new THREE.Vector4(0, tr.wall + PAVEMENT, 0, 0) },
      fresh: { value: 0 },
    };
  }
  // g: the place of the player's car. Called once per frame before the picture is drawn.
  update(renderer, g) {
    const { u, tr, at, rounds, centres, camera, stage, scene } = this;
    place(tr, g.x, g.z, at.i, at);
    u.street.value.set(g.x, g.z, at.tx, at.tz);
    u.walls.value.x = at.d;
    u.walls.value.z = g.y;
    if (!stage.children.length)
      stage.children = sift(scene);
    const side = this.step % SIDES.length;
    const k = Math.floor(this.step / SIDES.length) % 3;
    if (!side) {
      camera.position.set(g.x, g.y + EYE, g.z);
      camera.updateMatrixWorld(true);
      centres[k].copy(camera.position);
      const [a, b] = [(k + 1) % 3, (k + 2) % 3];
      u.roundA.value = rounds[a].texture;
      u.roundB.value = rounds[b].texture;
      u.centreA.value.copy(centres[a]);
      u.centreB.value.copy(centres[b]);
    }
    u.fresh.value = side / SIDES.length;
    this.draw(renderer, rounds[k], SIDES[side], side === SIDES.length - 1);
    this.step++;
  }
  draw(r, target, side, last) {
    const { stage, scene, old } = this;
    const { fog, environment, environmentIntensity, environmentRotation } = scene;
    Object.assign(stage, { fog, environment, environmentIntensity });
    stage.environmentRotation.copy(environmentRotation);
    const was = r.getRenderTarget();
    const alpha = r.getClearAlpha();
    const shadows = r.shadowMap.autoUpdate;
    r.getClearColor(old);
    r.setClearColor(0, 0);
    r.shadowMap.autoUpdate = false;
    target.texture.generateMipmaps = last;
    r.setRenderTarget(target, side);
    r.render(stage, this.camera.children[side]);
    r.setRenderTarget(was);
    r.shadowMap.autoUpdate = shadows;
    r.setClearColor(old, alpha);
  }
  dispose() {
    for (const r of this.rounds)
      r.dispose();
  }
}

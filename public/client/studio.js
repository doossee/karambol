import * as THREE from 'three';
import { carById } from '../shared/cars.js';
import { makeCar, poseCar } from './carmodel.js';
import { keep } from './assets.js';
import { canvasTex, seeded } from './kit.js';
import { hasModel, model } from './models.js';
import { PHONE } from './phone.js';
import { posture } from './ride.js';

// A photo studio at night: a soft box and tubes over the car, strips along the walls, polished concrete,
// the name of the car on the wall behind it.
const WALL = -8.5; // z of the back wall
const TURN = .11; // rad/s
const FRONT = -.72; // the car shows its nose and left side first

// Every light: x, y, z of the centre, width, height, brightness, colour and where it looks.
// The car mirrors all, the camera sees those marked true.
const LIGHTS = [
  [0, 4.35, -.6, 5.6, 2.3, 15, '#fff6ea', [0, 0, -.6]],
  [-4.4, 4.25, -1.6, .16, 9, 26, '#ffffff', [-4.4, 0, -1.6], true],
  [4.4, 4.25, -1.6, .16, 9, 26, '#ffffff', [4.4, 0, -1.6], true],
  [-9.4, 1.9, 0, 15, .34, 13, '#cfe0ff', [0, 1.4, 0]],
  [9.4, 1.9, 0, 15, .34, 13, '#ffd9b8', [0, 1.4, 0]],
  [0, 2.7, 12, 13, .5, 7, '#fff2e2', [0, 1, 0]],
  [0, .10, WALL + .12, 24, .07, 9, '#ff7a3c', [0, .1, 0], true],
];

function lamps(scene, all) {
  for (const [x, y, z, w, h, power, colour, at, seen] of LIGHTS) {
    if (!all && !seen)
      continue;
    const color = new THREE.Color(colour).multiplyScalar(all ? power : power * .16);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: false }));
    m.position.set(x, y, z);
    m.lookAt(...at);
    scene.add(m);
  }
}

function reflections(renderer) {
  const e = new THREE.Scene();
  e.add(new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 v;
void main() {
  float y = normalize(v).y;
  gl_FragColor = vec4(mix(vec3(.030, .031, .034), vec3(.010, .011, .013), smoothstep(-.1, .5, y)) * (y < 0. ? 1.6 : 1.), 1.);
}`,
  })));
  lamps(e, true);
  const g = new THREE.PMREMGenerator(renderer);
  const t = g.fromScene(e, .006, .1, 100, { size: PHONE ? 256 : 512, position: new THREE.Vector3(0, .8, 0) }).texture;
  g.dispose();
  return t;
}

const NOISE = `
float cell(vec2 p) {
  p = fract(p * vec2(.1031, .1137));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float cloud(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(cell(i), cell(i + vec2(1., 0.)), f.x), mix(cell(i + vec2(0., 1.)), cell(i + 1.), f.x), f.y);
}`;

// Paint on the floor: a bay for the car, scraped lines, arcs of tyres.
const floorMarks = () => canvasTex(2048, 2048, (x, w) => {
  const rnd = seeded(5);
  const m = w / 18; // pixels per metre
  x.fillStyle = '#000';
  x.fillRect(0, 0, w, w);
  x.translate(w / 2, w / 2);
  x.strokeStyle = '#fff';
  x.lineWidth = .10 * m;
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      x.beginPath();
      x.moveTo(s * 3.1 * m, t * 2.0 * m);
      x.lineTo(s * 3.1 * m, t * 3.1 * m);
      x.lineTo(s * 2.0 * m, t * 3.1 * m);
      x.stroke();
    }
  x.lineWidth = .035 * m;
  x.beginPath();
  x.arc(0, 0, 3.55 * m, 0, 7);
  x.stroke();
  for (let k = 0; k < 72; k++) {
    const a = k / 72 * 2 * Math.PI;
    const r = k % 6 ? 3.62 : 3.74;
    x.beginPath();
    x.moveTo(Math.cos(a) * 3.55 * m, Math.sin(a) * 3.55 * m);
    x.lineTo(Math.cos(a) * r * m, Math.sin(a) * r * m);
    x.stroke();
  }
  // worn away in places
  x.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < 900; k++) {
    x.globalAlpha = .25 + .75 * rnd();
    x.beginPath();
    x.ellipse((rnd() - .5) * 8 * m, (rnd() - .5) * 8 * m, rnd() ** 3 * 14 + 1, rnd() ** 3 * 7 + 1, rnd() * 3, 0, 7);
    x.fill();
  }
}, false);

// The floor mirrors the room: the scene is drawn once more from below and read softer the farther it is from the ground.
function floor() {
  const soft = { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter };
  const rt = new THREE.WebGLRenderTarget(960, 540, soft);
  const below = new THREE.PerspectiveCamera();
  const into = { value: new THREE.Matrix4() };
  const m = new THREE.MeshStandardMaterial({ color: '#292b2f', roughness: .5, metalness: 0, envMapIntensity: .25 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { mirror: { value: rt.texture }, into, marks: { value: keep(floorMarks()) } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vAt;
uniform sampler2D mirror, marks;
uniform mat4 into;
${NOISE}`)
      .replace('#include <color_fragment>', `
vec2 p = vAt.xz;
float stain = cloud(p * .7) * .55 + cloud(p * 2.3 + 7.) * .30 + cloud(p * 9.) * .15;
float grit = cloud(p * 60.) * .5 + cloud(p * 140.) * .5;
vec2 slab = abs(fract(p / 4.5 + .5) - .5) * 4.5;
float joint = smoothstep(.012, .004, min(slab.x, slab.y));
float line = texture2D(marks, vAt.xz / 18. + .5).r * smoothstep(.25, .55, stain + grit * .3);
diffuseColor.rgb *= (.55 + .75 * stain) * (.90 + .2 * grit) * (1. - .75 * joint);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .41, .39), line * .55);`)
      .replace('#include <opaque_fragment>', `
{
  vec4 q = into * vec4(vAt, 1.);
  vec3 eye = normalize(cameraPosition - vAt);
  float dull = clamp(stain * .9 + line * .4 - .20, 0., 1.);
  vec2 at = q.xy / q.w + (vec2(cloud(p * 17.), cloud(p * 17. + 40.)) - .5) * .010;
  vec3 seen = textureLod(mirror, at, 1.2 + 2.6 * dull).rgb * .6 + textureLod(mirror, at, 4.).rgb * .4;
  float rim = .045 + .90 * pow(clamp(1. - eye.y, 0., 1.), 5.);
  outgoingLight += min(seen, vec3(5.)) * rim * (1. - .55 * dull) * (1. - joint);
}
#include <opaque_fragment>`);
  };
  const f = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), m);
  f.receiveShadow = true;
  f.onBeforeRender = (r, scene, cam) => {
    if (cam === below)
      return;
    const target = r.getRenderTarget();
    const auto = r.shadowMap.autoUpdate;
    below.projectionMatrix.copy(cam.projectionMatrix);
    below.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    // the camera of the picture, turned over the ground
    below.matrixAutoUpdate = false;
    below.matrixWorldAutoUpdate = false;
    below.matrixWorld.makeScale(1, -1, 1).multiply(cam.matrixWorld).multiply(flip);
    below.matrixWorldInverse.copy(below.matrixWorld).invert();
    into.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
    into.value.multiply(below.projectionMatrix).multiply(below.matrixWorldInverse);
    f.visible = false;
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(rt);
    r.clear();
    r.render(scene, below);
    r.setRenderTarget(target);
    r.shadowMap.autoUpdate = auto;
    f.visible = true;
  };
  return f;
}
// Turned over twice, the picture keeps its winding, so front faces stay in front.
const flip = new THREE.Matrix4().makeScale(1, -1, 1);

function wall() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 512;
  const x = c.getContext('2d');
  const name = new THREE.CanvasTexture(c);
  name.anisotropy = 8;
  const m = new THREE.ShaderMaterial({
    uniforms: { name: { value: name } },
    vertexShader: 'varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 v;
uniform sampler2D name;
${NOISE}
void main() {
  // Steel cladding: ribs, joints of the sheets, runs of dirt; light washes it from the floor and from the soft box.
  float rib = fract(v.x / .30);
  float bend = smoothstep(0., .10, rib) * smoothstep(1., .90, rib) * .35 + smoothstep(.42, .50, rib) * smoothstep(.66, .58, rib) * .65;
  float edge = smoothstep(.10, .02, abs(rib - .5)) * .5;
  float sheet = smoothstep(.030, .012, abs(fract(v.y / 2.6 + .12) - .5) * 2.6);
  float dirt = cloud(vec2(v.x * 3., v.y * .35)) * .6 + cloud(v.xy * 1.3) * .4;
  vec2 at = vec2(v.x / 13.6 + .5, (v.y - .35) / 3.4);
  float word = all(lessThan(abs(at - .5), vec2(.5))) ? texture2D(name, at).r : 0.;
  word *= .55 + .45 * smoothstep(.25, .55, dirt);
  float high = (v.y - 3.9) / 1.6, wash = 1.15 * exp(-v.y * 1.5) + .30 * exp(-high * high) + .10;
  float centre = exp(-v.x * v.x / 60.);
  vec3 light = mix(vec3(1., .52, .30), vec3(.80, .86, 1.), smoothstep(.2, 2.2, v.y)) * wash * centre;
  vec3 colour = mix(vec3(.050, .052, .057), vec3(.30, .295, .285), word) * (.6 + .7 * bend + edge) * (.75 + .5 * dirt) * (1. - .6 * sheet);
  gl_FragColor = vec4(colour * light, 1.);
}`,
  });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(60, 12).translate(0, 6, 0), m);
  o.position.z = WALL;
  o.userData.write = word => {
    const draw = () => {
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.fillStyle = '#000';
      x.fillRect(0, 0, 2048, 512);
      x.fillStyle = '#fff';
      x.font = '800 640px "Sofia Sans Extra Condensed",sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'alphabetic';
      const k = Math.min(1.35, 1960 / x.measureText(word).width);
      x.setTransform(k, 0, 0, 1, 1024, 480);
      x.fillText(word, 0, 0);
      name.needsUpdate = true;
    };
    draw();
    document.fonts.load('800 20px "Sofia Sans Extra Condensed"').then(draw);
  };
  return o;
}

export function studio(renderer) {
  const s = new THREE.Scene();
  s.environment = reflections(renderer);
  s.background = new THREE.Color('#050506');
  const key = new THREE.SpotLight('#fff3e4', 330, 30, .75, 1, 1.6);
  key.position.set(.8, 9, 1.2);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(PHONE ? 1024 : 2048);
  key.shadow.camera.near = 4;
  key.shadow.camera.far = 12;
  key.shadow.bias = -.0004;
  key.shadow.normalBias = .02;
  key.shadow.radius = 8;
  s.add(key, floor());
  const back = wall();
  s.add(back);
  lamps(s, false);

  const cam = new THREE.PerspectiveCamera(27, 1, .5, 80);
  const rest = posture();
  let car = null;
  let was = '';
  let last = 0;
  let turned = 0;
  return {
    scene: s,
    cam,
    set(id, paint) {
      const k = id + paint;
      if (k === was || hasModel(id) && !model(id + '.glb'))
        return;
      was = k;
      if (car)
        s.remove(car);
      if (car?.userData.id !== id)
        turned = 0;
      car = makeCar(id, paint);
      back.userData.write(carById(id).name.toUpperCase());
      s.add(car);
    },
    pose(t) {
      const dt = Math.min(.1, t - last);
      last = t;
      turned += dt;
      if (car) {
        // A new car comes round with a swing and then turns slowly.
        car.rotation.y = FRONT - TURN * turned - .9 * Math.exp(-turned * 2.2);
        poseCar(car, dt, { v: 0, delta: .32, brake: false, lock: false, pose: rest, night: true });
      }
      const a = Math.sin(t * .13) * .05;
      const far = Math.max(13.6, 5.4 / (2 * Math.tan(Math.PI * 27 / 360) * cam.aspect));
      cam.position.set(Math.sin(a) * far - .15, 1.75 + Math.sin(t * .17) * .12, Math.cos(a) * far);
      cam.lookAt(-.15, .72, 0);
    },
    get car() { return car; },
  };
}

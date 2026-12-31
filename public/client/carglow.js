import * as THREE from 'three';

// Light that spills from the lamps of one car: soft discs in front of them and patches on the road, all in one draw call.
// Slots: 0, 1 tail left and right, 2, 3 head, 4, 5 reversing, 6 red patch behind, 7 white patch in front.
const SLOTS = 8;
const VERTEX = `
attribute vec2 corner;
attribute float slot;
uniform vec3 power[${SLOTS}];
uniform vec2 size[${SLOTS}];
varying vec2 vCorner;
varying vec3 vPower;
#include <fog_pars_vertex>
void main() {
  int k = int(slot + .5);
  vCorner = corner;
  vPower = power[k];
  vec4 mvPosition;
  if (k < 6) {
    mvPosition = modelViewMatrix * vec4(position, 1.);
    vec3 eye = normalize(-mvPosition.xyz);
    vec3 ahead = normalize(mat3(modelViewMatrix) * vec3(0., 0., k == 2 || k == 3 ? 1. : -1.));
    vPower *= smoothstep(.05, .6, dot(eye, ahead));
    mvPosition.xyz += eye * .14;
    mvPosition.xy += corner * size[k];
  } else {
    mvPosition = modelViewMatrix * vec4(position + vec3(corner.x * size[k].x, 0., corner.y * size[k].y), 1.);
  }
  gl_Position = projectionMatrix * mvPosition;
  if (vPower.r + vPower.g + vPower.b < .002)
    gl_Position = vec4(2., 2., 2., 1.);
  #include <fog_vertex>
}`;
const FRAGMENT = `
varying vec2 vCorner;
varying vec3 vPower;
#include <common>
#include <fog_pars_fragment>
void main() {
  float r = max(0., 1. - length(vCorner));
  // A bright point with a faint wide ring: an even disc would wash out the paint around the lamp.
  vec3 light = vPower * (pow(r, 6.) + .07 * r * r);
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      light *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      light *= 1. - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #endif
  gl_FragColor = vec4(light, 0.);
}`;

const quads = new Map();
function geometry(id, { tail, head }) {
  if (quads.has(id))
    return quads.get(id);
  const spots = [];
  for (const [i, s] of [1, -1].entries())
    spots.push([i, s * tail[0], tail[1], tail[2]], [2 + i, s * head[0], head[1], head[2]], [4 + i, s * tail[0] * .8, tail[1] - .05, tail[2]]);
  spots.push([6, 0, .036, tail[2] - .55], [7, 0, .036, head[2] + 5.2]);
  const position = [];
  const corner = [];
  const slot = [];
  const index = [];
  spots.forEach(([k, x, y, z], i) => {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      position.push(x, y, z);
      corner.push(a, b);
      slot.push(k);
    }
    const o = i * 4;
    index.push(...(k < 6 ? [o, o + 1, o + 2, o, o + 2, o + 3] : [o, o + 2, o + 1, o, o + 3, o + 2]));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
  g.setAttribute('slot', new THREE.Float32BufferAttribute(slot, 1));
  g.setIndex(index);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .5, 1), 8);
  g.userData.shared = true;
  quads.set(id, g);
  return g;
}

// spots: { tail, head }, centres of the lamps on the left side of the car.
export function carGlow(id, spots) {
  const size = [[.80, .42], [.80, .42], [.62, .44], [.62, .44], [.34, .22], [.34, .22], [1.8, 1.6], [1.9, 5.2]];
  const m = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      power: { value: size.map(() => new THREE.Vector3()) },
      size: { value: size.map(s => new THREE.Vector2(...s)) },
    },
    fog: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(geometry(id, spots), m);
  mesh.renderOrder = 4;
  mesh.userData.power = m.uniforms.power.value;
  return mesh;
}

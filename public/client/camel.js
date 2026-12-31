import * as THREE from 'three';
import { canvasTex, seeded } from './kit.js';
import { model } from './models.js';

// Dromedaries with a saddle, made by art/camel.mjs: standing, with the head at the ground, lying.
export const POSES = ['camel-stand', 'camel-graze', 'camel-rest'];
export const COATS = ['#c9a06a', '#b98a56', '#d8bd90', '#a87848', '#8a5f3c', '#e0cba6', '#6a4a34'];

export function camelShape(name) {
  const src = model('camel.glb')[name][0][0], { position, normal, color, uv } = src.attributes, g = new THREE.BufferGeometry();
  const metres = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++)
    ['getX', 'getY', 'getZ'].forEach((f, k) => metres[i * 3 + k] = position[f](i) * src.userData.s);
  g.setAttribute('position', new THREE.BufferAttribute(metres, 3));
  g.setAttribute('normal', normal);
  g.setAttribute('color', color);
  g.setAttribute('uv', uv);
  g.setIndex(src.index);
  return g;
}

// Three woven cloths beside each other: the back of the animal is below, the fringe above. The corner at 0, 0 must stay solid, for
// everything without a picture of its own looks there.
const CLOTHS = [['#7c1f18', '#e8dcc0', '#1c1a1a', '#c98a2c'], ['#22384f', '#e6d9bd', '#8c2a1c', '#d0a24a'], ['#d9c9a4', '#7a2a1c', '#2a2522', '#a8682c']];
const woven = () => canvasTex(768, 512, (x, W, h) => {
  const w = W / CLOTHS.length, r = seeded(9);
  CLOTHS.forEach(([ground, light, dark, gold], i) => {
    x.save();
    x.translate(i * w, 0);
    x.beginPath();
    x.rect(0, 0, w, h);
    x.clip();
    x.fillStyle = ground;
    x.fillRect(0, 34, w, h);
    const band = (y, t, c) => {
      x.fillStyle = c;
      x.fillRect(0, y, w, t);
    };
    const row = (y, t, step, c, form) => {
      x.fillStyle = c;
      for (let X = 0; X < w; X += step) {
        x.beginPath();
        form(X, y, step, t).forEach(([a, b], k) => x[k ? 'lineTo' : 'moveTo'](a, b));
        x.fill();
      }
    };
    const gem = (X, y, s, t) => [[X, y + t / 2], [X + s / 2, y], [X + s, y + t / 2], [X + s / 2, y + t]];
    const tooth = (X, y, s, t) => [[X, y + t], [X + s / 2, y], [X + s, y + t]];
    band(40, 10, dark);
    band(50, 5, light);
    band(58, 46, dark);
    row(61, 40, 32, light, gem);
    row(69, 24, 32, ground, (X, y, s, t) => gem(X + 7, y, s - 14, t));
    band(107, 5, gold);
    band(118, 18, light);
    row(118, 18, 16, ground, tooth);
    band(140, 4, dark);
    for (const y of [196, 316]) {
      band(y, 3, gold);
      band(y + 6, 22, dark);
      row(y + 7, 20, 32, gold, gem);
      band(y + 31, 3, light);
    }
    row(236, 72, 64, light, gem);
    row(246, 52, 64, dark, (X, y, s, t) => gem(X + 9, y, s - 18, t));
    row(258, 28, 64, gold, (X, y, s, t) => gem(X + 19, y, s - 38, t));
    for (let y = 380; y < h; y += 26)
      band(y, 9, (y / 26 | 0) % 2 ? dark : light);
    // The threads of the weave, and dust on the back.
    for (let y = 34; y < h; y += 3) {
      x.fillStyle = `rgba(0,0,0,${.05 + r() * .13})`;
      x.fillRect(0, y, w, 1);
    }
    for (let X = 0; X < w; X += 4) {
      x.fillStyle = `rgba(255,240,210,${r() * .09})`;
      x.fillRect(X, 34, 1.5, h);
    }
    for (let X = 1; X < w; X += 8) {
      x.fillStyle = [light, dark, gold, light][Math.floor(r() * 4)];
      x.fillRect(X, 0, 5.4, 40);
    }
    // Side seams.
    x.fillStyle = dark;
    x.fillRect(0, 34, 6, h);
    x.fillRect(w - 6, 34, 6, h);
    x.restore();
  });
}, false);

// The hair takes the colour of the copy, everything else keeps its own; the place of an animal decides which cloth it wears.
export function camelMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: woven(), alphaTest: .5, side: 2, roughness: .93 });
  m.customProgramCacheKey = () => 'camel';
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vRest;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        float dice = 0.;
        #ifdef USE_INSTANCING
          dice = fract(sin(dot(floor(instanceMatrix[3].xz * 3.), vec2(12.9898, 78.233))) * 43758.5453);
        #endif
        vMapUv.x = (clamp(uv.x, .004, .996) + floor(dice * 3.)) / 3.;`)
      .replace('#include <color_vertex>', `vColor = vec4(color.rgb * color.rgb, 1.);
        #ifdef USE_INSTANCING_COLOR
          if (color.a < .25)
            vColor.rgb *= instanceColor;
        #endif`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = vec4(position, color.a);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vRest;
      float speck(vec3 p) {
        p = fract(p * .1031);
        p += dot(p, p.zyx + 31.32);
        return fract((p.x + p.y) * p.z);
      }
      float fur(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(mix(speck(i), speck(i + vec3(1, 0, 0)), f.x), mix(speck(i + vec3(0, 1, 0)), speck(i + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(speck(i + vec3(0, 0, 1)), speck(i + vec3(1, 0, 1)), f.x), mix(speck(i + vec3(0, 1, 1)), speck(i + vec3(1, 1, 1)), f.x), f.y), f.z);
      }`)
      .replace('#include <map_fragment>', `if (vRest.w > .75)
          diffuseColor *= texture2D(map, vMapUv);
        if (vRest.w < .25) {
          float near = 1. - smoothstep(.006, .03, length(fwidth(vRest.xyz)));
          diffuseColor.rgb *= .80 + .24 * fur(vRest.xyz * vec3(5., 3.2, 5.)) + near * (.34 * fur(vRest.xyz * vec3(60., 17., 46.)) - .17) + .08;
        }`);
  };
  return m;
}

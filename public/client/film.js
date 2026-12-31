import * as THREE from 'three';

// The film: how much light becomes which colour on the screen. One small colour cube per place, used by the main picture and the mirror.
// contrast, white: steepness of the curve and the light that turns pure white; mid: where middle grey lands.
// sat: colour strength; blue: the same for blue alone, below 1 for a calm sky; gain: tint of all light; dark, bright: tints of
// shadows and highlights; hue: share of the curve that keeps the hue.
const PLAIN = {
  contrast: 1.18, white: 14, mid: .215, sat: 1, blue: 1, gain: [1, 1, 1], dark: [1, 1, 1], bright: [1, 1, 1], hue: .55, black: 0,
};
const N = 32;
const STOPS = 12;
const LOW = 8;

const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const srgb = v => v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055;
const lum = c => c[0] * .2126 + c[1] * .7152 + c[2] * .0722;

// A power toe and a soft shoulder that meets white exactly at `white`.
function curve({ contrast: a, white, mid }) {
  const d = .97, grey = .18;
  const wa = Math.pow(white, a), wd = Math.pow(white, a * d), ga = Math.pow(grey, a), gd = Math.pow(grey, a * d);
  const b = (wa * mid - ga) / ((wd - gd) * mid);
  const c = (wd * ga - wa * gd * mid) / ((wd - gd) * mid);
  return x => {
    const v = Math.min(x, white);
    return clamp01(Math.pow(v, a) / (Math.pow(v, a * d) * b + c));
  };
}

export function developer(film) {
  const f = { ...PLAIN, ...film }, tone = curve(f), data = new Uint8Array(N * N * N * 4), level = [];
  for (let i = 0; i < N; i++)
    level.push(Math.pow(2, i / (N - 1) * STOPS - LOW));
  let o = 0;
  for (let b = 0; b < N; b++)
    for (let g = 0; g < N; g++)
      for (let r = 0; r < N; r++) {
        let c = [level[r] * f.gain[0], level[g] * f.gain[1], level[b] * f.gain[2]];
        const l = lum(c);
        const blue = clamp01((c[2] - Math.max(c[0], c[1])) / Math.max(c[2], 1e-6) * 1.6), sat = f.sat * mix(1, f.blue, blue);
        c = c.map(v => Math.max(0, mix(l, v, sat)));
        // The curve on the brightest channel keeps the hue; the one per channel lets strong light burn to white.
        const top = Math.max(c[0], c[1], c[2], 1e-6), k = tone(top) / top;
        c = c.map(v => mix(tone(v), v * k, f.hue));
        const y = lum(c), low = 1 - smooth(0, .42, y), high = smooth(.30, .95, y);
        c = c.map((v, i) => v * mix(1, f.dark[i], low) * mix(1, f.bright[i], high));
        for (let i = 0; i < 3; i++)
          data[o + i] = Math.round(255 * clamp01(srgb(clamp01(f.black + c[i] * (1 - f.black)))));
        data[o + 3] = 255;
        o += 4;
      }
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// develop(): linear light to screen colour, ready to be written into the canvas.
export const DEVELOP = `
uniform mediump sampler3D tFilm;
vec3 develop(vec3 c) {
  vec3 t = clamp((log2(max(c, 1e-5)) + ${LOW}.) / ${STOPS}., 0., 1.);
  return texture(tFilm, t * ${((N - 1) / N).toFixed(6)} + ${(.5 / N).toFixed(6)}).rgb;
}`;

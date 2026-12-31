import * as THREE from 'three';
import { early, filesOf, flipped, forget, loadCars, loadLand } from './models.js';
import { PHONE } from './phone.js';
import { VERSION } from '../shared/version.js';

const base = new URL('../assets/', import.meta.url).href;
const V = '?v=' + VERSION;
const cache = new Map();
// A failed load is forgotten, so the next try asks again.
const once = (k, f) => cache.get(k) || cache.set(k, f().catch(e => {
  cache.delete(k);
  throw e;
})).get(k);
export const image = n => once('i' + n, () => PHONE ? flipped(base + n + V) : new Promise((ok, no) => {
  const i = new Image();
  i.onload = () => i.decode().then(() => ok(i), () => ok(i));
  i.onerror = () => no(new Error('asset ' + n));
  i.src = base + n + V;
}));

const imgs = {}, live = new Set(), sources = new Map();
// All textures made from one picture share its source, so the graphics card holds the picture once.
const sourceOf = i => sources.get(i) || sources.set(i, new THREE.TextureSource(i)).get(i);
export function freeTextures() {
  for (const t of live)
    t.dispose();
  live.clear();
}

// On a phone a picture that the game drew is let go as soon as the graphics card has it.
const drop = t => t.image.width = t.image.height = 0;
export const spare = t => {
  if (PHONE && t.isCanvasTexture)
    t.onUpdate = drop;
  return t;
};
// own: goes when the race ends. keep: does not.
export const own = t => (live.add(t), spare(t));
export const keep = t => (live.delete(t), t);
export function tex(name, kind, repeat = 1) {
  const t = new THREE.Texture();
  t.source = sourceOf(imgs[`${name}-${kind}.jpg`]);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.setScalar(repeat);
  t.anisotropy = 8;
  t.colorSpace = kind === 'c' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  live.add(t);
  return t;
}

export const photo = (name, kind = 'c') => imgs[`${name}-${kind}.jpg`];
export const pbr = (name, repeat = 1, o = {}) => {
  const r = tex(name, 'r', repeat);
  return { map: tex(name, 'c', repeat), normalMap: tex(name, 'n', repeat), roughnessMap: r, aoMap: r, roughness: 1, metalness: 0, ...o };
};

// Scans of real surfaces: colour, relief and roughness of each in the towns, only the colour of the ground in the wild.
const TOWN = ['bark', 'blocks', 'brick', 'concrete', 'grass', 'plaster'];
const SETS = {
  samarkand: [...TOWN, 'sand'], paris: [...TOWN, 'paving'], dubai: [...TOWN, 'sand'],
  tokyo: [...TOWN, 'paving'], newyork: [...TOWN, 'paving'], rio: [...TOWN, 'roof'],
};
const GROUND = { alps: ['grass-c'], monument: ['redsoil-c'] };
const DRAWN = ['road-agg', 'road-decals', 'road-noise', 'fx-a', 'fx-b'];
const picturesOf = id => [...GROUND[id] || SETS[id].flatMap(n => ['c', 'n', 'r'].map(k => `${n}-${k}`)), ...DRAWN].map(n => n + '.jpg');
// The next track on a phone: its files come from the server in time, but nothing of them is opened before the race.
let wanted;
export async function ahead(id) {
  wanted = id;
  const files = [...filesOf(id), ...[...picturesOf(id), `clouds-${id}.webp`].map(n => base + n + V)];
  for (const u of early.keys())
    if (!files.includes(u))
      early.delete(u);
  for (const u of files)
    if (wanted === id && !early.has(u)) {
      early.set(u, fetch(u).then(r => r.ok ? r.blob() : null).catch(() => null));
      await early.get(u);
    }
}
// Closes the pictures of a race that stands: from now on the graphics card alone has them.
export function letGo(renderer, sky) {
  for (const t of live)
    if (t.isTexture)
      renderer.initTexture(t);
  forget();
  sky.clouds.close();
  for (const n in imgs) {
    imgs[n].close();
    delete imgs[n];
  }
  cache.clear();
  sources.clear();
  early.clear();
}
export async function load(id, step = () => { }) {
  wanted = null;
  const names = picturesOf(id);
  // A sky is 48 MB: one is kept.
  for (const k of cache.keys())
    if (k.startsWith('clouds ') && k !== 'clouds ' + id)
      cache.delete(k);
  const jobs = [loadCars(), ...loadLand(id), ...names.map(n => image(n).then(i => imgs[n] = i)), once('clouds ' + id, () => flipped(`${base}clouds-${id}.webp${V}`))];
  let done = 0;
  for (const j of jobs)
    j.then(() => step(++done / jobs.length), () => { });
  await Promise.all(jobs);
  return { clouds: await jobs.at(-1) };
}

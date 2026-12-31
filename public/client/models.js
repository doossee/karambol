import * as THREE from 'three';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/jsm/libs/meshopt_decoder.module.js';
import { PHONE } from './phone.js';
import { VERSION } from '../shared/version.js';
import { sheetOf, wallsOf } from './skins.js';

// Everything made in Blender (art/): car bodies, plants, rocks and the relief of the Alps.
const base = new URL('../models/', import.meta.url).href, V = '?v=' + VERSION, cache = new Map(), ready = {};
const once = (k, f) => cache.get(k) || cache.set(k, f().then(v => ready[k] = v, e => {
  cache.delete(k);
  throw e;
})).get(k);
// Files that came ahead of their race wait here for it: a private tab keeps nothing of what it loads.
export const early = new Map();
const file = async url => {
  const held = early.get(url);
  early.delete(url);
  const b = await held, r = b ? new Response(b) : await fetch(url);
  if (!r.ok)
    throw new Error('file ' + url);
  return r;
};
// The shapes are packed by art/pack.mjs.
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const glb = n => once(n, () => file(base + n + V).then(r => r.arrayBuffer()).then(b => loader.parseAsync(b, base)).then(g => {
  const parts = {};
  for (const o of g.scene.children) {
    const l = [];
    o.updateMatrixWorld(true);
    o.traverse(m => {
      if (!m.isMesh)
        return;
      m.geometry.userData.shared = true;
      l.push([m.geometry, m.material.name]);
    });
    parts[o.name] = l;
  }
  return parts;
}));

const drawn = n => new THREE.ImageLoader().loadAsync(base + n + V);
// The small screen of a phone needs no more than half the size of a large picture: a quarter of its memory.
const fit = async b => {
  if (!PHONE || b.width < 1024)
    return b;
  const s = await createImageBitmap(b, { resizeWidth: b.width / 2, resizeHeight: b.height / 2, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  b.close();
  return s;
};
// A picture for the graphics card only: decoded beside the game, not while the race is built, and already upside down as WebGL wants it.
export const flipped = url => file(url).then(r => r.blob())
  .then(b => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then(fit);
const picture = n => once(n, () => n.startsWith('ground-') ? drawn(n) : flipped(base + n + V));
export const model = n => ready[n];
const CARS = ['strizh', 'kometa', 'gyurza', 'mayatnik', 'bars', 'kochevnik', 'molot', 'kaban'];
export const hasModel = id => CARS.includes(id);
export const loadCars = () => Promise.all(CARS.map(c => glb(c + '.glb')));
const TREES = ['nature.glb', 'leaves.webp'];
const LAND = ['alps', 'monument', 'rio'];
const TOWN = ['samarkand', 'paris', 'dubai', 'tokyo', 'newyork', 'rio'];
const HOUSES = ['rooms.webp', 'goods.webp'];
const any = n => n.endsWith('.glb') ? glb(n) : n.endsWith('.webp') ? picture(n) : once(n, () => file(base + n + V).then(r => n.endsWith('.json') ? r.json() : r.arrayBuffer()));

// Plants, relief and real houses that a track needs.
const namesOf = id => [...TREES, ...(LAND.includes(id) ? [`ground-${id}-c.webp`, `ground-${id}-n.webp`, 'life.glb', 'life.webp', ...['-c.webp', '-n.webp', '.bin', '-w.bin'].map(e => id + e)] : []), ...(TOWN.includes(id) ? [`city-${id}.bin`] : []), ...(LAND.includes(id) && !TOWN.includes(id) ? ['street.glb'] : []), ...(id === 'dubai' ? ['camel.glb'] : []), ...(id === 'paris' ? ['arch-c.webp', 'arch-n.webp'] : []), ...(TOWN.includes(id) ? ['street.glb', ...HOUSES, ...['-c.webp', '-n.webp', '.json'].map(e => sheetOf(id) + e), ...wallsOf(id).flatMap(n => [`wall-${n}-c.webp`, `wall-${n}-n.webp`])] : [])];
// Those of them that a phone may fetch ahead: not here yet, and not the relief, which an image element loads by itself.
export const filesOf = id => namesOf(id).filter(n => !ready[n] && !n.startsWith('ground-')).map(n => base + n + V);
// Closes the decoded pictures.
export const forget = () => {
  for (const n of Object.keys(ready))
    if (n.endsWith('.webp')) {
      ready[n].close?.();
      delete ready[n];
      cache.delete(n);
    }
};
// Decoded pictures are large: only those of the two tracks asked for last are kept.
let asked = [];
export const loadLand = id => {
  asked = [id, ...asked.filter(q => q !== id)].slice(0, 2);
  const names = asked.map(namesOf);
  for (const n of Object.keys(ready))
    if (ready[n] instanceof ImageBitmap && !names.flat().includes(n)) {
      delete ready[n];
      cache.delete(n);
    }
  return names[0].map(any);
};

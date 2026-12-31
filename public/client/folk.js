// Who walks the streets of each city and what they wear: figures of street.glb with their share and the colours of their clothes.
// Quiet colours, with one loud piece here and there; people look alike from afar when everybody is colourful.
// skins: how many tones from the light end occur; dark: above one the light ones are more frequent; plain: share of clothes without a pattern.
const DARK = ['#17191c', '#22262b', '#2c3138', '#1d2430'], GREY = ['#4c5258', '#6d7379', '#8f9498'], PALE = ['#b9b5a8', '#c9c5b8', '#d3d0c6'], EARTH = ['#5a4a38', '#7b6a50', '#94815f', '#4a4f3c'];
const LOUD = ['#8f2a22', '#2f5a86', '#b77a24', '#2f6a55'], DENIM = ['#232c3a', '#2f3c50', '#4a5a70', '#1b1e24'], CHINO = ['#8a7c62', '#5b5344', '#2b2c2f', '#6f7172'];
const COOL = [...DARK, ...DARK, ...GREY, ...EARTH, LOUD[0], LOUD[1]], WARM = [...PALE, ...PALE, ...GREY, ...LOUD, ...EARTH, DARK[1]], NIGHT = [...DARK, ...DARK, ...GREY, ...PALE, LOUD[0]];
const BLACK = ['#120f0d', '#1a1412', '#241812', '#3a2618'];

export const FOLK = {
  alps: [
    { who: 'jacket', share: 46, top: [...LOUD, '#c2571f', '#1f6a86', '#b8a02a', ...DARK, ...GREY], legs: [...DARK, ...EARTH, DENIM[1]], accent: ['#b3372a', '#23262b', '#2a5a8a', '#d8a21c'], odds: { cap: .3, pack: .34, scarf: .12 } },
    { who: 'jacket', share: 26, top: [...COOL, ...LOUD], legs: [...DENIM, ...EARTH], odds: { cap: .3, pack: .22 } }, { who: 'woman', share: 28, top: [...LOUD, '#a8482f', '#2a6a6a', ...PALE, ...DARK], legs: [...DARK, ...DENIM], odds: { cap: .2, pack: .3 } },
  ].map(d => ({ skins: 4, dark: 1.8, ...d })),
  monument: [
    { who: 'tee', share: 44, top: [...WARM, '#7a2e22', '#33506a'], legs: DENIM, dark: 1.3, odds: { cap: .42, glasses: .5, beard: .4 } }, { who: 'shorts', share: 28, top: [...WARM, '#c77a2a'], legs: CHINO, dark: 1.3, odds: { cap: .42, glasses: .5 } },
    { who: 'summer', share: 28, top: [...LOUD, ...PALE, '#b8562a'], legs: [...PALE, ...DENIM], patterns: [5, 1, 2], plain: .55, dark: 1.4, odds: { cap: .2, glasses: .55 } },
  ],
  samarkand: [
    { who: 'tee', share: 20, top: WARM, legs: DENIM }, { who: 'jacket', share: 11, top: [...DARK, ...EARTH], legs: [...DARK, ...DENIM] }, { who: 'hoodie', share: 8, top: COOL, legs: DENIM },
    { who: 'gown', share: 17, top: ['#7c2f3a', '#2c5963', '#8a6226', '#56406a', '#a89f8a', '#2f5a48', '#6d2838'], legs: PALE, accent: ['#cfc8b4', '#8f2f26', '#2c5963', '#b39c64'], patterns: [7, 7, 5], plain: .3 },
    { who: 'elder', share: 15, top: ['#26354f', '#3a2c4a', '#24483f', '#4a3a26', '#5d2530', ...EARTH, ...GREY], legs: DARK, hair: ['#8d8983', '#c9c5bd', '#2a1c14'], patterns: [8], plain: .55, odds: { beard: .6 } },
    { who: 'woman', share: 13, top: [...WARM, '#7c2f3a'], legs: DENIM }, { who: 'summer', share: 7, top: [...LOUD, ...PALE], legs: PALE, patterns: [5], plain: .5 },
  ].map(d => ({ hair: BLACK, skins: 4, ...d })),
  paris: [
    { who: 'jacket', share: 19, top: COOL, legs: DENIM }, { who: 'coat', share: 17, top: [...DARK, ...DARK, ...EARTH, ...GREY], legs: DARK, odds: { scarf: .5 } }, { who: 'hoodie', share: 11, top: COOL, legs: DENIM },
    { who: 'longcoat', share: 15, top: [...DARK, '#8a7350', '#a08a64', '#5a2a2c', ...GREY], legs: DARK, odds: { scarf: .5 } }, { who: 'woman', share: 18, top: [...COOL, ...PALE], legs: DENIM }, { who: 'dress', share: 6, top: [...DARK, '#6a2430', '#31405a'], legs: DARK },
    { who: 'tee', share: 8, top: [...PALE, ...DARK], legs: DENIM }, { who: 'elder', share: 6, top: [...EARTH, ...GREY], legs: DARK, hair: ['#8d8983', '#c9c5bd'], odds: { cap: .5 } },
  ],
  dubai: [
    { who: 'robe', share: 22, top: ['#e6e4dc', '#e6e4dc', '#dcd8cc', '#cfc6b2', '#8f9498'], legs: PALE, accent: ['#e9e7e0', '#a8322a', '#17191c'], plain: 1, dark: 1.2, odds: { beard: .7, glasses: .4 } },
    { who: 'gown', share: 17, top: ['#121316', '#121316', '#1a1c22', '#2a2430', '#3a3f45'], legs: DARK, accent: ['#121316', '#1a1c22', '#c9b27a'], plain: .9, dark: 1.2, odds: { bag: .7 } }, { who: 'tee', share: 21, top: WARM, legs: CHINO, dark: .9 },
    { who: 'shorts', share: 11, top: WARM, legs: CHINO, dark: 1.3 }, { who: 'woman', share: 11, top: WARM, legs: DENIM, dark: 1.3 }, { who: 'summer', share: 10, top: [...PALE, ...LOUD], legs: PALE, patterns: [5, 1], dark: 1.4 }, { who: 'jacket', share: 8, top: [...DARK, ...GREY], legs: DARK, dark: 1.1 },
  ].map(d => ({ hair: BLACK, skins: 5, ...d })),
  tokyo: [
    { who: 'coat', share: 18, top: NIGHT, legs: DARK }, { who: 'jacket', share: 24, top: NIGHT, legs: [...DARK, ...DENIM] }, { who: 'hoodie', share: 18, top: NIGHT, legs: DENIM },
    { who: 'longcoat', share: 14, top: [...DARK, '#a08a64', '#b9ae98'], legs: DARK }, { who: 'woman', share: 18, top: [...NIGHT, ...PALE], legs: DARK }, { who: 'dress', share: 8, top: [...DARK, ...PALE, '#6a2430'], legs: DARK },
  ].map(d => ({ hair: BLACK, skins: 2, ...d })),
  newyork: [
    { who: 'hoodie', share: 20, top: COOL, legs: DENIM, dark: .9, odds: { cap: .4 } }, { who: 'jacket', share: 19, top: COOL, legs: DENIM, dark: .9, odds: { cap: .3 } }, { who: 'coat', share: 14, top: [...DARK, ...DARK, ...EARTH], legs: DARK, dark: 1.1 },
    { who: 'longcoat', share: 9, top: [...DARK, '#8a7350', '#5a2a2c'], legs: DARK, dark: 1.2 }, { who: 'woman', share: 17, top: [...COOL, ...PALE], legs: DENIM, dark: .9 }, { who: 'tee', share: 14, top: WARM, legs: DENIM, dark: .8, odds: { cap: .4 } }, { who: 'dress', share: 7, top: [...DARK, ...LOUD], legs: DARK, dark: 1 },
  ],
  rio: [
    { who: 'shorts', share: 27, top: [...WARM, ...LOUD, '#d9b52c', '#1f6a45'], legs: [...CHINO, ...DENIM, '#8f2a22'], dark: .7, odds: { cap: .35, glasses: .3 } }, { who: 'tee', share: 23, top: [...WARM, '#d9b52c', '#1f6a45'], legs: DENIM, dark: .7, odds: { cap: .3 } },
    { who: 'summer', share: 20, top: [...LOUD, ...PALE, '#c9572c', '#1f5a6a'], legs: PALE, patterns: [5, 1], plain: .45, dark: .8 }, { who: 'woman', share: 18, top: [...WARM, ...LOUD], legs: DENIM, dark: .7 }, { who: 'dress', share: 8, top: [...LOUD, ...PALE], legs: PALE, dark: .8 }, { who: 'elder', share: 4, top: [...PALE, ...EARTH], legs: CHINO, hair: ['#8d8983', '#c9c5bd'], dark: .9 },
  ],
};
// Colours of the teams: flags, caps and scarves of the crowd.
export const TEAMS = ['#b8391f', '#d9d4c6', '#1d2126', '#c9921e', '#2a5a8a', '#2a6a4c'];

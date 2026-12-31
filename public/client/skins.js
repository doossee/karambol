// How each city builds in the styles of city.js. A list means that every house draws its own by lot.
// look: surface from facade.js. sash: [panes across, panes up, half a bar in m, height of a small top pane]. wood: colours of frames.
// trim: stone around openings, band: its width, m. tone: [saturation, brightness, colour cast] of the colour a house was painted with.
// work: rooms are offices. shop: colours of shop fronts. gable: surface of a blank wall above a lower neighbour.
// tint: colours of the walls in the real quarters instead of those in city.js. panel: colours of the bands between windows, which most
// houses of the style have. buff: colours of pale brick, of which some houses are built. iron: share of houses with a front of cast iron,
// its surface, how much wider their windows are and the colours it is painted with.
// walls: every surface that the city needs pictures for. bounce: colour of the light that the street throws back at the walls.
const CASEMENT = [[2, 4, .024, 0], [2, 3, .026, 0]];
const SASH = [[1, 2, .026, 0], [2, 2, .02, 0]];
const RIBBON = [[3, 1, .03, 0], [2, 1, .03, 0], [4, 1, .025, 0]];
const SLIDER = [[2, 1, .028, 0], [3, 1, .026, 0]];
const SOVIET = [[3, 1, .036, .7], [2, 1, .038, .7], [3, 1, .03, 0]];
const PALE = ['#e9e5db', '#d8d3c7', '#8b9190', '#45494a'];
const DARK = ['#24282a', '#3a2c24', '#2c3a33', '#dedad0'];
const ALLOY = ['#4b5054', '#8d9396', '#2b2e31', '#a59f94'];

const FORMS = {
  mud: {
    look: 'adobe', sash: [[2, 2, .03, 0], [2, 3, .028, 0]], wood: ['#5a4030', '#2f6a74', '#7a6a50', '#e2dccd'], trim: '#e6d3b0', band: .1,
    tone: [.6, 1.02],
  },
  stone: { look: 'ashlar', sash: CASEMENT, wood: PALE, trim: '#eae0cc', band: .16 },
  old: { look: 'stucco', sash: CASEMENT, wood: PALE, trim: '#efe7d8', band: .13 },
  old2: { look: 'stucco', sash: SASH, wood: DARK, trim: '#7d5440', band: .16, tone: [.72, .96] },
  brick: { look: 'brick', sash: SASH, wood: DARK, trim: '#c9bda8', band: .12, tone: [.45, 1] },
  office: { look: 'clad', sash: RIBBON, wood: ALLOY, trim: '#8b8f92', band: 0, work: 1 },
  glass: { look: 'tower', sash: [[1, 1, .03, 0], [4, 1, .03, 0], [6, 1, .035, 0]], wood: ALLOY, trim: '#aab2b6', band: 0, work: 1 },
  favela: {
    look: ['hollow', 'stucco', 'stucco'], sash: SLIDER, wood: ['#dcd8cf', '#7c5a3e', '#4b6a84', '#8d9396'], trim: '#d8d0c0', band: 0,
    tone: [.6, .95],
  },
  block: { look: 'stucco', sash: SLIDER, wood: PALE, trim: '#d8d2c6', band: 0 },
};

const CITIES = {
  paris: {
    bounce: [.55, .44, .32],
    shop: ['#1f3a30', '#5a1c18', '#1c2f48', '#23262a', '#8a6a34', '#6b7468', '#d8cfbd', '#3d2a3c'],
    gable: 'stucco',
    walls: ['ashlar', 'stucco', 'brick', 'clad'],
    forms: {
      office: { trim: '#c9c2b2', tone: [.3, 1.12, '#f0dcbc'] },
    },
  },
  newyork: {
    bounce: [.55, .45, .34],
    shop: ['#1f3b2e', '#6b1d18', '#22344c', '#1d1f21', '#7a5a2c', '#c8bfae', '#3c4a44'],
    gable: 'brick',
    walls: ['brick', 'stucco', 'ashlar', 'clad'],
    forms: {
      brick: { buff: ['#edcf95', '#e0c08c', '#cfae86', '#c99f70', '#f1dfbd', '#a8927a'] },
      stone: {
        sash: [[1, 2, .026, 0], [3, 2, .02, 0]], wood: DARK, trim: '#d6cbb6',
        tint: ['#eedfc6', '#dccbb0', '#cfc0a8', '#e6d6ba', '#c9b8a0'],
        iron: { share: .5, look: 'stucco', wide: 1.65, paint: ['#e4d9c0', '#cdc8bc', '#7f9188', '#a65a44', '#dccfa6', '#5f6f7a'] },
      },
    },
  },
  tokyo: {
    bounce: [.45, .32, .42],
    shop: ['#a3231d', '#17365c', '#1d1f21', '#e3ddd0', '#c88a1c', '#1f4a38', '#4a2a4a'],
    gable: 'stucco',
    walls: ['tile', 'stucco', 'clad'],
    forms: {
      brick: { look: 'tile', sash: SLIDER, wood: ALLOY, band: 0, tone: [.5, .74] },
      office: { tone: [1, .8] },
      block: {
        look: ['tile', 'stucco', 'tile'], sash: SLIDER, wood: ALLOY, tone: [1, .8],
        tint: ['#d8d3c8', '#b9a995', '#8f8a84', '#c9b9a2', '#a3a9ab', '#7d6a5a', '#e4e0d6', '#9b8573'],
        panel: ['#6e6a66', '#8a7662', '#56606a', '#a39c90'],
      },
      old: { sash: SLIDER, wood: ['#5a4030', '#3a2c24', '#8d9396'], band: 0, tone: [1, .85] },
    },
  },
  samarkand: {
    bounce: [1, .74, .48],
    shop: ['#1c6470', '#7a2a1e', '#2a4a7a', '#c9a24a', '#e6ddc8', '#3a5a3c'],
    gable: 'baked',
    walls: ['adobe', 'baked', 'pebble', 'stucco'],
    forms: {
      mud: { look: ['adobe', 'baked', 'adobe', 'baked'] },
      block: {
        look: ['pebble', 'pebble', 'stucco'], sash: SOVIET, wood: ['#e6e2d8', '#d8d3c7', '#6a4c36', '#7aa0a8'],
        panel: ['#9fb4b4', '#c9a478', '#b8b2a4', '#a86a4a'],
      },
    },
  },
  dubai: {
    bounce: [.95, .74, .5],
    shop: ['#2a2420', '#8a6a34', '#1f3f4a', '#d9cdb4', '#5a2420'],
    gable: 'clad',
    walls: ['adobe', 'clad'],
    forms: {
      mud: { gable: 'adobe', wood: ['#4a3424', '#5e4630', '#2f5a5c'], tone: [.35, 1.04] },
      glass: { trim: '#79848a' },
      block: {
        look: 'clad', wood: ALLOY, tint: ['#e6dcc8', '#d3c3a6', '#c2b49c', '#efe8da', '#b9b4a8', '#d9c9b0'],
        panel: ['#a8987c', '#8d8f8c', '#c9b48e', '#6f7a80'],
      },
    },
  },
  rio: {
    bounce: [.75, .6, .44],
    shop: ['#1d5a8c', '#c8961c', '#a83226', '#1f6a4a', '#e8e0cc', '#3a3d40'],
    gable: 'stucco',
    walls: ['stucco', 'hollow', 'tile', 'clad'],
    forms: {
      old: {
        sash: [[2, 3, .028, 0], [2, 4, .024, 0]], wood: ['#2f5a4a', '#e6e2d8', '#2d4a72', '#6b4630'], trim: '#f1ead9',
        tone: [.88, 1, '#fff4e2'],
      },
      favela: { tone: [.9, 1, '#faeeda'] },
      block: {
        look: ['stucco', 'tile', 'stucco'], wood: ALLOY, tone: [1, 1.02],
        tint: ['#f4ead4', '#e8c896', '#dd9d74', '#9fc6c0', '#f0d79c', '#a4bccb', '#e0957c', '#f6f1e6', '#d9caa6'],
        panel: ['#b8623c', '#3f8290', '#dba048', '#7f9a78', '#c9bfae', '#33607c'],
      },
    },
  },
};
const PLAIN = { shop: ['#2a2d30'], gable: 'stucco', forms: {} };

export const skin = (city, style) => {
  const c = CITIES[city] || PLAIN;
  return { shop: c.shop, gable: c.gable, ...FORMS[style], ...c.forms[style] };
};

export const wallsOf = city => CITIES[city]?.walls || [];
export const bounce = city => CITIES[city]?.bounce || [.5, .42, .32];

// Picture of ornament and small parts that a city uses.
export const sheetOf = city => `fronts-${['samarkand', 'dubai', 'tokyo'].includes(city) ? 'east' : 'west'}`;
// Strip of that picture which covers hipped roofs; without one they wear the tiles of streets.js.
export const roofTiles = city => city === 'tokyo' ? 'kawara' : null;

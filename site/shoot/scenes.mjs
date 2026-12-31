// What the pictures and the film of the site show: races of the game itself, the same every time (see stage.js).
const race = (track, car, paint, seed) => ({ track, car, paint, seed });
export const RACES = {
  samarkand: race('samarkand', 'bars', '#b8500c', 5),
  paris: race('paris', 'gyurza', '#17375c', 6),
  tokyo: race('tokyo', 'mayatnik', '#c9ccd0', 7),
  dubai: race('dubai', 'kometa', '#c99a1c', 8),
  newyork: race('newyork', 'molot', '#8e1410', 9),
  alps: race('alps', 'strizh', '#4d7f97', 10),
  monument: race('monument', 'kochevnik', '#b8500c', 11),
  rio: race('rio', 'bars', '#c99a1c', 12),
};
const ride = o => ['ride', o];

const FRONT = ride({ angle: -2.7, dist: 8, up: .9, fov: 38 }), HIGH = ride({ angle: 3.4, dist: 11, up: 2.6, fov: 38, high: 1.2 }), SIDE = ride({ angle: .7, dist: 7, up: .9, fov: 50, ahead: 3 }), GAME = ['game', {}];

// [race, from, to, view]: seconds of the race.
export const FILM = [
  ['samarkand', 12.6, 13.8, GAME],
  ['monument', 21.6, 22.9, FRONT],
  ['tokyo', 9.4, 10.6, GAME],
  ['paris', 21.5, 22.6, GAME],
  ['alps', 13.4, 14.6, GAME],
  ['newyork', 28.4, 29.6, GAME],
  ['dubai', 18.6, 19.8, SIDE],
  ['rio', 33.7, 34.5, SIDE],
];

// name: [race, second, view, a ball that the own car throws, seconds after it]
export const STILLS = {
  poster: ['samarkand', 12.6 + 1 / 60, GAME],
  'place-samarkand': ['samarkand', 26, GAME],
  'place-paris': ['paris', 21.9, SIDE],
  'place-dubai': ['dubai', 19.3, SIDE],
  'place-tokyo': ['tokyo', 10, GAME],
  'place-newyork': ['newyork', 17, FRONT],
  'place-alps': ['alps', 24, HIGH],
  'place-monument': ['monument', 22, FRONT],
  'place-rio': ['rio', 24, GAME],
  'ball-bitok': ['rio', 9, FRONT, { ball: 0, power: true }, .25],
  'ball-duplet': ['tokyo', 13, HIGH, { ball: 1, power: true }, .07],
  'ball-razboy': ['monument', 15, HIGH, { ball: 2 }, .12],
  'ball-magnit': ['rio', 12, FRONT, { ball: 3 }, .25],
  'ball-luza': ['monument', 22.65, FRONT],
  'ball-ryvok': ['tokyo', 14, SIDE, { ball: 5 }, .9],
  'ball-bort': ['newyork', 22, FRONT, { ball: 4, back: true }, 1],
  'ball-pit': ['alps', 25, SIDE, { ball: 7 }, .5],
};

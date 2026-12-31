// The light of every place: where the sun stands, how thick the air is, and how the film sees it.
// sun: [azimuth, elevation] in degrees; the first straight of every track runs roughly toward azimuth 0, larger is further to the right.
// power: strength of the sun on a surface that faces it; white: 0..1, how much of its evening colour is taken away again.
// below: share of the light from below on the undersides of clouds, .12 if not given.
// sky: strength of sky light; night: { top, glow, fall } replaces the day sky, see sky.js.
// haze: amount of dust and mist high up, 1 = clean mountain air; dust: its colour; pale: share of the blue that white dust hides.
// mist: haze near the ground: thick: share of light lost per metre, ground: height where it starts, tall: height it thins out in.
// far: distance at which everything has dissolved, metres; shafts: strength of the light shafts.
// bounce: light that walls and ground give back in narrow streets.
// lamps: light on the ground under a street lamp, for places where the lamps are lit; signs: light of a sign against white paper;
// thrown: how much more light signs and lit windows throw on the street than they show.
// sharp: pixels of the scene per point at the start, 1.6 if not given; film: numbers of film.js and Cine.setFilm.
export const LOOKS = {
  samarkand: {
    sun: [42, 11], power: 6.4, white: .12, sky: 1.35,
    haze: 3.0, dust: [1, .80, .56], far: 2000, mist: { thick: .00045, ground: 0, tall: 45 },
    bounce: [.62, .46, .32], shafts: .30, lamps: .9,
    film: {
      contrast: 1.25, white: 10, mid: .205, sat: 1.05, blue: .80, gain: [1.04, 1, .94],
      dark: [.90, .98, 1.14], bright: [1.04, 1, .92],
    },
  },
  paris: {
    sun: [348, 3], power: 2.2, white: .15, sky: 1.35,
    haze: 1.5, dust: [1, .84, .84], far: 1700, mist: { thick: .0011, ground: 0, tall: 34 },
    bounce: [.34, .32, .38], shafts: .3, lamps: 2.2, thrown: 2,
    film: {
      contrast: 1.22, white: 9, mid: .225, sat: 1.04, blue: .95, gain: [1.0, .97, 1.05],
      dark: [.86, .96, 1.20], bright: [1.05, .99, .95], glow: .14, knee: 1.0, streak: .10, grey: .13,
    },
  },
  dubai: {
    sun: [124, 38], power: 10.5, white: .5, sky: 1.15,
    haze: 2.6, dust: [1, .96, .88], pale: .20, far: 3200, mist: { thick: .00042, ground: 0, tall: 70 },
    bounce: [.42, .37, .30], shafts: .14,
    film: {
      contrast: 1.44, white: 6.5, mid: .228, sat: 1.05, blue: .85, gain: [1.06, 1.03, .99],
      dark: [.92, .99, 1.12], bright: [1.02, 1, .96], grey: .21,
    },
  },
  tokyo: {
    sun: [300, 35], power: .34, white: 1, sky: 1,
    haze: 1, dust: [1, 1, 1], tint: [.62, .74, 1], far: 1400, mist: { thick: .0013, ground: 0, tall: 60 },
    bounce: [.42, .36, .42], shafts: 0,
    lamps: 3.0, signs: 2.0, thrown: 1.6,
    night: { top: [.009, .013, .030], glow: [.125, .076, .092], fall: 5.5, moon: 1 },
    film: {
      contrast: 1.24, white: 10, mid: .20, sat: .92, gain: [1, 1, 1.02],
      dark: [.94, .98, 1.12], bright: [1.02, 1, .98], glow: .17, knee: .8, streak: .14, grey: .11,
    },
  },
  newyork: {
    sun: [9, 14], power: 6.6, white: .5, sky: 1.15,
    haze: 3.0, dust: [1, .92, .80], far: 1800, mist: { thick: .0012, ground: 0, tall: 55 },
    bounce: [.38, .34, .31], shafts: .5, lamps: 1.0,
    film: {
      contrast: 1.36, white: 9, mid: .21, sat: .94, blue: .70, gain: [1.01, 1, .98],
      dark: [.85, .98, 1.18], bright: [1.05, 1, .92],
    },
  },
  alps: {
    sun: [318, 30], power: 7.8, white: .48, sky: .9,
    haze: 1.1, dust: [.94, .98, 1], far: 16000, mist: { thick: .0012, ground: -4, tall: 24 },
    bounce: [.36, .42, .36], shafts: .7, sharp: 1.4,
    film: {
      contrast: 1.30, white: 12, mid: .20, sat: 1.0, blue: .74, gain: [.99, 1, 1.01],
      dark: [.92, 1, 1.10], bright: [1.03, 1, .95],
    },
  },
  monument: {
    sun: [40, 13], power: 7.2, white: .24, sky: .95,
    haze: 2.6, dust: [1, .80, .58], far: 13000, mist: { thick: .0005, ground: 0, tall: 40 }, bounce: [.50, .34, .26], shafts: .5,
    film: {
      contrast: 1.32, white: 11, mid: .20, sat: .92, blue: .72, gain: [1.04, 1, .94],
      dark: [.95, .97, 1.08], bright: [1.05, 1, .90],
    },
  },
  rio: {
    sun: [62, 48], power: 8.6, white: .5, sky: .95,
    haze: 2.0, below: .30, dust: [1, .98, .94], far: 12000, mist: { thick: .0005, ground: 0, tall: 60 }, bounce: [.40, .42, .34], shafts: .2,
    film: {
      contrast: 1.30, white: 13, mid: .205, sat: 1.06, blue: .82, gain: [1.02, 1, .97],
      dark: [.94, 1, 1.07], bright: [1.03, 1, .95],
    },
  },
};

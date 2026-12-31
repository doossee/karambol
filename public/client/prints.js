import { BRAND } from '../shared/brand.js';
import { canvasTex, seeded } from './kit.js';
import { own } from './assets.js';

// Everything printed that stands in a street: posters, name plates, road signs, shop boards, banners, number plates. All words are plain
// or invented. One sheet per city; the order of the cells is that of CELLS in art/street_kit.py.
const W = 2048, H = 2240;
const COND = '"Sofia Sans Extra Condensed", sans-serif', TEXT = '"Sofia Sans", sans-serif';
// name: x, y, width, height of the whole field in the sheet, columns, rows, 1 when the copy chooses the picture itself.
const PLACE = {
  none: [2040, 2232, 4, 4, 1, 1], plate: [1452, 1956, 512, 92, 4, 3], poster: [0, 0, 2048, 384, 8, 1], street: [0, 384, 2048, 128, 8, 1], menu: [880, 1876, 400, 172, 4, 1],
  press: [1452, 1628, 560, 120, 4, 1], line: [0, 1292, 2048, 48, 8, 1], taxi: [1536, 2176, 128, 36, 1, 1], stop: [0, 2048, 128, 128, 1, 1], stopsign: [128, 2048, 128, 128, 1, 1],
  noentry: [256, 2048, 128, 128, 1, 1], parking: [384, 2048, 128, 128, 1, 1], walk: [2040, 2232, 4, 4, 1, 1], speed: [512, 2048, 512, 128, 4, 1], warn: [1024, 2048, 512, 128, 4, 1],
  sticker: [1452, 1748, 560, 200, 4, 2], meter: [1536, 2048, 256, 80, 2, 1], map: [1280, 1876, 172, 121, 2, 1], shop: [0, 1084, 2048, 208, 4, 2, 1], side: [0, 512, 2048, 220, 4, 1],
  banner: [0, 732, 2048, 352, 4, 2], pennant: [0, 1628, 880, 400, 8, 1], ensign: [880, 1628, 570, 248, 3, 2], direct: [1024, 1340, 1024, 236, 2, 1], tag: [0, 2176, 512, 48, 4, 1],
  screen: [0, 1340, 1024, 288, 2, 1],
};
const CELLS = ['none', 'plate', 'poster', 'street', 'menu', 'press', 'line', 'taxi', 'stop', 'stopsign', 'noentry', 'parking', 'walk', 'speed', 'warn', 'sticker', 'meter', 'map', 'shop', 'side', 'banner', 'pennant', 'ensign', 'direct', 'tag', 'screen'];

const WORDS = {
  // The two tracks in the wild: tents, trucks, flags and banners of the race and the plates of its guests.
  alps: {
    street: ['PASSSTRASSE', 'ALMWEG', 'SEEWEG', 'KIRCHPLATZ', 'BERGWEG', 'MÜHLWEG', 'TALSTRASSE', 'WALDWEG'], plate: ['#8a5a1c', '#f4f2ea', '#8a5a1c'],
    shop: ['RENNLEITUNG', 'TEAM ORBIT', 'TEAM NOVA', 'TEAM TEMPO', 'JAUSE', 'ALMHÜTTE', 'KASSA', BRAND], side: ['ORBIT RENNSTALL', 'NOVA RALLYE TEAM', 'TEMPO REIFENDIENST', 'ALPEN LOGISTIK'],
    line: ['1 TAL', '2 PASS', '3 SEE', '4 ALM', '5 DORF', '6 GIPFEL', '7 BAHN', '8 WALD'], direct: [['PASS', 'SEE', 'DORF'], ['TAL', 'ALM', 'BAHN']],
    menu: ['JAUSE', 'SUPPE', 'HEUTE', 'STRUDEL'], cheer: ['VOLLGAS', BRAND, 'HOPP HOPP', 'LETZTE RUNDE', 'GIPFELSTURM', 'BERGAUF', 'OHNE BREMSEN', 'AUF GEHTS'],
    poster: ['BERGRENNEN', 'ALMFEST', 'GIPFEL', 'ENZIAN', 'MORGENROT', 'HOCHLAND', 'FIRN', 'BERGFEUER'], paper: 'BERGBLATT', tones: ['#14324a', '#b5322a', '#ece7da', '#d8a326'], stop: 'STOP', wordP: 'P', country: '', digits: r => `${ab(r)} ${n3(r)} ${ab(r)}`,
  },
  monument: {
    street: ['MESA RD', 'CANYON RD', 'DUSTY TRAIL', 'BUTTE ST', 'RED ROCK RD', 'COYOTE LN', 'WELL RD', 'SUNDOWN RD'], plate: ['#7a4a1c', '#f3f3ee', '#7a4a1c'],
    shop: ['RACE CONTROL', 'TEAM ORBIT', 'TEAM NOVA', 'TEAM TEMPO', 'COLD DRINKS', 'RED MESA BBQ', 'TICKETS', BRAND], side: ['ORBIT RACING', 'NOVA DESERT TEAM', 'TEMPO TYRE SERVICE', 'MESA FREIGHT'],
    line: ['1 MESA', '2 CANYON', '3 WELLS', '4 BUTTE', '5 TOWN', '6 RANCH', '7 DEPOT', '8 SUNDOWN'], direct: [['MESA', 'WELLS', 'TOWN'], ['CANYON', 'RANCH', 'DEPOT']],
    menu: ['BBQ', 'ICED TEA', 'TODAY', 'CHILI'], cheer: ['FLAT OUT', BRAND, 'EAT MY DUST', 'LAST LAP', 'RED ROCK RUN', 'NO BRAKES', 'DESERT THUNDER', 'FULL THROTTLE'],
    poster: ['RED ROCK RUN', 'DUST BOWL', 'SUNDOWN', 'THE WELLS', 'COPPER SKY', 'ROAD 9', 'MESA', 'LONG SHADOWS'], paper: 'MESA HERALD', tones: ['#26211f', '#b5451f', '#efe2c6', '#d99a2b'], stop: 'STOP', wordP: 'P', country: '', digits: r => `${ab(r)}${ab(r)[0]} ${n3(r)}${d(r)}`,
  },
  paris: {
    street: ['RUE DES TILLEULS', 'QUAI DU PHARE', 'RUE DU LEVANT', 'PLACE DU CADRAN', 'RUE DES LAMPES', 'AVENUE DES ORMES', 'PASSAGE BLEU', 'RUE DE L’ENCRE'], plate: ['#17428f', '#f4f2ea', '#1f5a3c'],
    shop: ['PRESSE', 'BOULANGERIE', 'CAFÉ DU LEVANT', 'LIBRAIRIE', 'FLEURS', 'MÉTRO', 'CRÈMERIE', 'GRAND TOUR'], side: ['FLEURS DU PHARE', 'PAIN & LEVAIN', 'ATELIER ORME', 'GLACE VIVE'],
    line: ['72 PORTE DU PHARE', '38 GARE', '91 LES ORMES', '24 QUAIS', '63 LE CADRAN', '80 CENTRE', 'N 12 NUIT', '47 LEVANT'], direct: [['CENTRE', 'GARE', 'QUAIS'], ['PORTE NORD', 'PONT NEUF-VILLE', 'STADE']],
    menu: ['MENU', 'PLAT DU JOUR', 'CARTE', 'CE SOIR'], cheer: ['PLEIN GAZ', BRAND, 'DERNIER TOUR', 'ALLEZ !', 'GRAND TOUR', 'NUIT BLANCHE', 'SANS FREINS', 'TIENS BON'],
    poster: ['NUIT BLANCHE', 'LE PHARE', 'JAZZ AU CADRAN', 'ENCRE', 'HORIZON', 'OPÉRA ROUGE', 'MINUIT', 'LUMIÈRES'], paper: 'LE LEVANT', tones: ['#16243f', '#a52a22', '#e9e2d0', '#c9a24a'], stop: 'STOP', wordP: 'P', country: 'F', digits: r => `${ab(r)}-${n3(r)}-${ab(r)}`,
  },
  newyork: {
    street: ['ORBIT AV', 'HARBOR ST', 'FOUNDRY AV', 'COPPER ST', 'LANTERN ST', 'MILL ST', 'CEDAR ST', 'PIER ROW'], plate: ['#0d5a35', '#f3f3ee', '#0d5a35'],
    shop: ['NEWS & COFFEE', 'DINER', 'HARDWARE', 'HOT DOGS', 'SUBWAY', 'DELI & GROCERY', 'PARKING', 'LAUNDRY'], side: ['COPPER ST. MOVING', 'HARBOR ICE CO.', 'FOUNDRY BREAD', 'MILL PLUMBING'],
    line: ['M 21 HARBOR ST', 'M 7 FOUNDRY AV', 'M 104 PIER ROW', 'X 30 EXPRESS', 'M 60 CEDAR ST', 'M 15 LTD', 'Q 32 BRIDGE', 'M 3 ORBIT AV'], direct: [['BRIDGE', 'TUNNEL', 'DOWNTOWN'], ['HARBOR DR', 'UPTOWN', 'PIERS']],
    menu: ['SPECIALS', 'COFFEE 2.50', 'TODAY', 'HAPPY HOUR'], cheer: ['RUN THE CITY', BRAND, 'FLOOR IT', 'LAST LAP', 'NO BRAKES', 'HOLD THE LINE', 'LOUD & FAST', 'GO GO GO'],
    poster: ['MIDNIGHT RUN', 'THE FOUNDRY', 'BLUE HOUR', 'COPPER SOUND', 'ORBIT', 'RED ROOM', 'NORTH PIER', 'STEEL CITY'], paper: 'THE HARBOR POST', tones: ['#1b1f24', '#c2452a', '#e8e1cf', '#e0a92c'], stop: 'STOP', wordP: 'P', country: '', digits: r => `${ab(r)}${ab(r)[0]} ${n3(r)}${d(r)}`,
  },
  tokyo: {
    street: ['HIGASHI-DORI', 'TSUKI-DORI', 'KAWABATA', 'MINAMI 3', 'EKIMAE-DORI', 'YANAGI-DORI', 'KITA 5', 'SAKURA-DORI'], plate: ['#17459c', '#f4f5f4', '#17459c'],
    shop: ['RAMEN', 'KISSATEN', 'KONBINI 24', 'TAIYAKI', 'EKI', 'HONYA', 'SENTO', 'SUSHI TSUKI'], side: ['TSUKI UNSO', 'KAWABATA FOODS', 'HIGASHI DENKI', 'YANAGI SODA'],
    line: ['TO 01 EKIMAE', 'TO 88 KAWABATA', 'KU 06 MINAMI', 'HA 22 KITA', 'TO 12 TSUKI', 'YA 30 HIGASHI', 'SHINYA BUS', 'KA 51 YANAGI'], direct: [['MINAMI', 'WANGAN', 'EKIMAE'], ['KITA', 'KUKO', 'TOSHIN']],
    menu: ['TEISHOKU', 'RAMEN 800', 'KYO NO', 'SAKE'], cheer: ['HASHIRE', BRAND, 'GANBARE', 'SAIGO NO LAP', 'YORU NO LAP', 'ZENKAI', 'IKUZO', 'KAZE'],
    poster: ['YORU', 'TSUKI', 'DENKI MATSURI', 'AO', 'MACHI 24H', 'AKAI', 'KAZE', 'NEON GAWA'], paper: 'MACHI SHIMBUN', tones: ['#10131f', '#d4264a', '#e9ecf0', '#29b6c9'], stop: 'TOMARE', wordP: 'P', country: '', digits: r => `${n3(r)} ${d(r)}${d(r)}-${d(r)}${d(r)}`,
  },
  rio: {
    street: ['RUA DO SOL', 'AV. BEIRA-MAR', 'RUA DAS PALMAS', 'LADEIRA ALTA', 'RUA DO FAROL', 'PRAIA LONGA', 'RUA DA FONTE', 'RUA DAS FLORES'], plate: ['#154a94', '#f5f4ee', '#154a94'],
    shop: ['SUCOS', 'PADARIA', 'MERCADO', 'ÁGUA DE COCO', 'BAR DO MORRO', 'AÇAÍ', 'JORNAL', 'PASTELARIA'], side: ['GELO DO FAROL', 'MUDANÇAS SOL', 'PADARIA LONGA', 'ÁGUA DA FONTE'],
    line: ['474 BEIRA-MAR', '583 MORRO ALTO', '110 CENTRO', '422 FAROL', '309 PRAIA', '161 PALMAS', '217 TÚNEL', '432 JARDIM'], direct: [['CENTRO', 'PRAIAS', 'TÚNEL'], ['ORLA', 'MORRO', 'AEROPORTO']],
    menu: ['SUCO NATURAL', 'PRATO FEITO', 'HOJE', 'PETISCOS'], cheer: ['ACELERA', BRAND, 'VAI COM TUDO', 'PÉ EMBAIXO', 'ÚLTIMA VOLTA', 'SEM FREIO', 'É AGORA', 'VOA'],
    poster: ['SAMBA DA LUA', 'MARÉ ALTA', 'FESTA NO MORRO', 'SAL', 'VERÃO 26', 'BAILE', 'ONDA', 'NOITE LONGA'], paper: 'A MARÉ', tones: ['#0f3a45', '#e0562a', '#f0e8d2', '#e8b52c'], stop: 'PARE', wordP: 'E', country: '', digits: r => `${ab(r)}${ab(r)[0]} ${d(r)}${ab(r)[1]}${d(r)}${d(r)}`,
  },
  dubai: {
    street: ['AL NAKHEEL ST', 'MARSA ST', 'AL BAHR RD', 'AL QAMAR ST', 'SOUQ ST', 'AL RIMAL RD', 'AL SAQR ST', 'LULU ST'], plate: ['#7a4a1c', '#f4efe2', '#7a4a1c'],
    shop: ['KARAK CHAI', 'BAKALA', 'OUD & AMBER', 'SHAWARMA', 'MARSA CAFE', 'GOLD SOUQ', 'JUICE BAR', 'DATES & NUTS'], side: ['MARSA CATERING', 'NAKHEEL WATER', 'RIMAL COOLING', 'SAQR LOGISTICS'],
    line: ['F 11 MARSA', '8 AL BAHR RD', 'X 28 EXPRESS', '27 SOUQ', 'C 01 LAKE', '61 AL QAMAR', 'E 101 RIMAL', '44 LULU ST'], direct: [['LAKE', 'MARINA', 'OLD TOWN'], ['DESERT', 'TOWERS', 'PORT']],
    menu: ['KARAK 1.50', 'GRILL', 'TODAY', 'FRESH JUICE'], cheer: ['YALLA', BRAND, 'FULL SPEED', 'DESERT RUN', 'LAST LAP', 'NO LIMIT', 'GOLDEN HOUR', 'RACE NIGHT'],
    poster: ['OUD NOIR', 'SKYLINE 26', 'GOLDEN HOUR', 'MARSA', 'THE DUNE', 'PEARL', 'SEVEN SANDS', 'NIGHT SOUQ'], paper: 'GULF MORNING', tones: ['#141a24', '#a97c2c', '#efe6d2', '#1f6f74'], stop: 'STOP', wordP: 'P', country: '', digits: r => `${ab(r)[0]} ${d(r)}${n3(r)}${d(r)}`,
  },
  samarkand: {
    street: ['CHINOR KO‘CHASI', 'ZARGARON', 'ANOR KO‘CHASI', 'BULOQ KO‘CHASI', 'TONG KO‘CHASI', 'BOG‘ KO‘CHASI', 'LOLA KO‘CHASI', 'HUNARMAND'], plate: ['#125a78', '#f4f2ea', '#125a78'],
    shop: ['CHOYXONA', 'NON', 'DORIXONA', 'OSH MARKAZI', 'MEVA-SABZAVOT', 'KITOBLAR', 'GILAMLAR', 'SARTAROSH'], side: ['TONG NONI', 'BULOQ SUVI', 'CHINOR MEBEL', 'ANOR SHARBATI'],
    line: ['3 REGISTON', '12 BOZOR', '21 VOKZAL', '47 CHINOR', '60 MARKAZ', '88 BULOQ', '5 BOG‘ISHAMOL', '32 STADION'], direct: [['MARKAZ', 'BOZOR', 'VOKZAL'], ['REGISTON', 'STADION', 'BOG‘']],
    menu: ['OSH', 'SHASHLIK', 'BUGUN', 'KO‘K CHOY'], cheer: ['OLG‘A', BRAND, 'TEZROQ', 'SO‘NGGI DAVRA', 'G‘ALABA', 'KATTA POYGA', 'QANI KETDIK', 'SHAMOL'],
    poster: ['TONG', 'IPAK YO‘LI', 'KATTA POYGA', 'ANOR', 'KUZ BAZMI', 'LOLA', 'SHAMOL', 'OQSHOM'], paper: 'TONG', tones: ['#123a4e', '#a5402a', '#efe5cc', '#d19a2c'], stop: 'STOP', wordP: 'P', country: 'UZ', digits: r => `${d(r)}0 ${ab(r)[0]} ${n3(r)} ${ab(r)}`,
  },
};
const d = r => Math.floor(r() * 10), n3 = r => `${1 + Math.floor(r() * 9)}${d(r)}${d(r)}`, ab = r => 'ABCDEFGHJKLMNPRSTVXZ'[Math.floor(r() * 20)] + 'ABCDEFGHJKLMNPRSTVXZ'[Math.floor(r() * 20)];

// Lettering that always fits the width allowed.
function type(x, t, X, Y, size, wide, { w = 800, f = COND, align = 'center', col, space = 0, slant = 0 } = {}) {
  x.save();
  if (col)
    x.fillStyle = col;
  x.textAlign = align;
  x.textBaseline = 'alphabetic';
  x.letterSpacing = space + 'px';
  x.font = `${w} ${size}px ${f}`;
  const m = x.measureText(t).width, k = Math.min(1, wide / m);
  x.translate(X, Y);
  // A long word is set narrower first and only then lower.
  x.transform(k, 0, -slant, Math.min(1, k * 1.25), 0, 0);
  x.fillText(t, 0, 0);
  x.restore();
}

// Words on flags, and the colour of a city as strong as dyed cloth in the sun: these words must stand out on it.
const DARK = '#14161a';
const bright = t => {
  const rgb = [1, 3, 5].map(i => parseInt(t.slice(i, i + 2), 16)), k = Math.min(1.25, 228 / Math.max(...rgb));
  return `rgb(${rgb.map(v => Math.round(v * k))})`;
};

const box = (x, c, X, Y, w, h) => {
  x.fillStyle = c;
  x.fillRect(X, Y, w, h);
};
const path = (x, c, ...p) => {
  x.fillStyle = c;
  x.beginPath();
  p.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q));
  x.fill();
};
const ring = (x, c, X, Y, r, w = 0) => {
  x.beginPath();
  x.arc(X, Y, r, 0, 7);
  if (w) {
    x.lineWidth = w;
    x.strokeStyle = c;
    x.stroke();
  }
  else {
    x.fillStyle = c;
    x.fill();
  }
};
const fade = (x, X, Y, w, h, ...c) => {
  const g = x.createLinearGradient(0, Y, 0, Y + h);
  c.forEach((q, i) => g.addColorStop(i / (c.length - 1), q));
  box(x, g, X, Y, w, h);
};

// Posters 256 x 384. Each is a composition of its own; the words and the four tones come from the city.
const POSTERS = [
  (x, w, [a, b, c, e], r) => {
    fade(x, 0, 0, 256, 384, a, b, e);
    ring(x, c, 176, 150, 46);
    path(x, a, [0, 268], [60, 214], [104, 250], [168, 180], [256, 262], [256, 384], [0, 384]);
    path(x, '#0a0b0d', [0, 320], [90, 286], [150, 312], [256, 280], [256, 384], [0, 384]);
    type(x, w, 20, 66, 60, 216, { align: 'left', col: c });
    type(x, '14.06 — 02.09', 20, 366, 20, 200, { w: 600, f: TEXT, align: 'left', col: c });
  },
  (x, w, [a, b, c, e]) => {
    box(x, c, 0, 0, 256, 384);
    for (let k = 0; k < 9; k++)
      box(x, k % 2 ? b : a, 0, 36 + k * 22, 256, 22 - k * 2.2);
    box(x, a, 0, 268, 256, 116);
    type(x, w, 128, 346, 74, 226, { col: c });
  },
  (x, w, [a, b, c, e]) => {
    box(x, b, 0, 0, 256, 384);
    for (let k = 0; k < 7; k++)
      ring(x, k % 2 ? b : e, 128, 176, 150 - k * 21);
    path(x, a, [116, 40], [140, 40], [150, 330], [106, 330]);
    box(x, '#0c0d0f', 0, 306, 256, 78);
    type(x, w, 128, 360, 50, 232, { col: c });
  },
  (x, w, [a, b, c, e]) => {
    box(x, '#0b0c0e', 0, 0, 256, 384);
    const g = x.createRadialGradient(150, 150, 6, 150, 150, 170);
    g.addColorStop(0, '#3a3f47');
    g.addColorStop(1, '#0b0c0e');
    box(x, g, 0, 0, 256, 384);
    // A bottle in the dark.
    fade(x, 96, 126, 92, 150, e, b, a);
    box(x, '#ffffff30', 102, 132, 10, 138);
    box(x, '#d9d4c6', 126, 92, 32, 34);
    box(x, '#0b0c0e', 112, 176, 60, 44);
    type(x, w, 142, 206, 20, 54, { col: c });
    type(x, w, 128, 340, 40, 220, { w: 400, col: c, space: 5 });
  },
  (x, w, [a, b, c, e]) => {
    fade(x, 0, 0, 256, 250, c, e);
    fade(x, 0, 214, 256, 170, a, '#07090c');
    ring(x, b, 128, 214, 62);
    fade(x, 0, 214, 256, 170, a, '#07090c');
    for (let k = 0; k < 7; k++)
      box(x, e + 'b0', 74 + k * 4, 224 + k * 16, 108 - k * 8, 4);
    type(x, w, 128, 74, 68, 230, { col: a });
  },
  (x, w, [a, b, c, e], r) => {
    box(x, '#0a0b0f', 0, 0, 256, 384);
    // A car rushing past, only its lights.
    for (let k = 0; k < 46; k++) {
      const y = 120 + r() * 150, l = 60 + r() * 200;
      box(x, [b, c, e][k % 3] + (k % 2 ? 'a0' : '50'), r() * 256 - 60, y, l, 1 + r() * 3);
    }
    path(x, '#050608', [40, 238], [70, 200], [120, 176], [176, 178], [214, 206], [244, 214], [246, 238]);
    ring(x, '#1a1c20', 86, 238, 17);
    ring(x, '#1a1c20', 204, 238, 17);
    box(x, b, 38, 214, 14, 6);
    type(x, BRAND, 128, 72, 74, 236, { w: 900, col: c, slant: .16 });
    type(x, w, 128, 330, 36, 220, { col: e, slant: .16 });
    type(x, 'STREET RACE SERIES', 128, 358, 17, 220, { w: 700, f: TEXT, col: c });
  },
  (x, w, [a, b, c, e]) => {
    box(x, e, 0, 0, 256, 384);
    path(x, a, [0, 0], [256, 0], [0, 256]);
    path(x, b, [256, 128], [256, 384], [0, 384]);
    ring(x, c, 128, 192, 54);
    ring(x, a, 128, 192, 30);
    type(x, w, 18, 44, 40, 200, { align: 'left', col: c });
    type(x, '26', 238, 366, 74, 90, { align: 'right', col: c });
  },
  (x, w, [a, b, c, e], r) => {
    fade(x, 0, 0, 256, 384, '#0a0d16', a, b);
    let X = 0;
    while (X < 256) {
      const q = 14 + r() * 26, h = 70 + r() * 150;
      box(x, '#07080c', X, 330 - h, q, h + 60);
      for (let i = 4; i < q - 4; i += 6)
        for (let j = 8; j < h; j += 9)
          if (r() < .4)
            box(x, e + 'd0', X + i, 330 - h + j, 3, 4);
      X += q + 1;
    }
    type(x, w, 128, 72, 62, 232, { w: 900, col: c });
    box(x, '#07080c', 0, 330, 256, 54);
    type(x, '— 23:00 —', 128, 364, 24, 200, { w: 600, f: TEXT, col: c });
  },
];

function banner(x, t, [a, b, c, e], k, w = 512, h = 176) {
  const [bg, ink, mark] = [[a, c, b], [b, c, a], [c, a, b], ['#101114', '#ff5a1f', c]][k % 4];
  box(x, bg, 0, 0, w, h);
  for (let i = 0; i < 4; i++)
    path(x, mark, [w - 26 - i * 26, 0], [w - 14 - i * 26, 0], [w - 14 - i * 26 - h * .3, h], [w - 26 - i * 26 - h * .3, h]);
  type(x, t, 26, h * .72, h * .72, w - 160, { w: 900, align: 'left', col: ink, slant: .14 });
  box(x, ink, 26, h * .83, w - 190, 3);
  type(x, 'STREET RACE SERIES', 26, h * .95, h * .11, w - 190, { w: 700, f: TEXT, align: 'left', col: ink, space: 2 });
}

const car = (x, X, Y, s) => {
  x.beginPath();
  x.roundRect(X - 15 * s, Y - 2 * s, 30 * s, 11 * s, 3 * s);
  x.roundRect(X - 10 * s, Y - 11 * s, 20 * s, 11 * s, 4 * s);
  x.fill();
  x.fillRect(X - 14 * s, Y + 7 * s, 6 * s, 6 * s);
  x.fillRect(X + 8 * s, Y + 7 * s, 6 * s, 6 * s);
};

export function prints(id) {
  const q = WORDS[id], [a, b, c, e] = q.tones, plateBg = { newyork: '#e8c24a', dubai: '#eef0ee', rio: '#e3e4e2' }[id] || '#eceee9';
  const draw = {
    none: x => box(x, '#fff', 0, 0, 9, 9), walk: x => box(x, '#fff', 0, 0, 9, 9),
    plate: (x, k, w, h, r) => {
      box(x, plateBg, 0, 0, w, h);
      if (q.country) {
        box(x, '#1b3f98', 0, 0, w * .09, h);
        type(x, q.country, w * .045, h * .88, h * .3, w * .08, { col: '#fff' });
      }
      type(x, q.digits(r), w * .54, h * .84, h * .98, w * .84, { w: 700, col: '#17191c' });
    },
    poster: (x, k, w, h, r) => POSTERS[k](x, q.poster[k], q.tones, r),
    street: (x, k, w, h) => {
      const [bg, ink, rim] = q.plate;
      box(x, rim, 0, 0, w, h);
      if (id === 'newyork') {
        box(x, ink, 3, 5, w - 6, h - 10);
        box(x, bg, 6, 10, w - 12, h - 20);
        type(x, q.street[k], w / 2, h * .82, h * .95, w - 30, { w: 700, col: ink });
      }
      else {
        x.fillStyle = bg;
        x.fillRect(7, 7, w - 14, h - 14);
        x.strokeStyle = ink;
        x.lineWidth = 3;
        x.strokeRect(11, 11, w - 22, h - 22);
        const [f, ...l] = q.street[k].split(' ');
        if (l.length) {
          type(x, f, w / 2, h * .40, h * .30, w - 40, { w: 600, col: ink });
          type(x, l.join(' '), w / 2, h * .80, h * .42, w - 34, { w: 700, col: ink });
        }
        else
          type(x, f, w / 2, h * .66, h * .48, w - 34, { w: 700, col: ink });
      }
    },
    menu: (x, k, w, h, r) => {
      box(x, '#1b201d', 0, 0, w, h);
      type(x, q.menu[k], w / 2, h * .16, h * .13, w - 14, { col: '#e9dfae' });
      for (let i = 0; i < 9; i++) {
        box(x, '#dcdcd4b0', 9, h * (.26 + i * .075), w * (.36 + r() * .25), 3);
        box(x, '#dcdcd4b0', w - 22, h * (.26 + i * .075), 13, 3);
      }
    },
    press: (x, k, w, h, r) => {
      box(x, '#e6e2d6', 0, 0, w, h);
      type(x, q.paper, w / 2, h * .22, h * .2, w - 12, { w: 900, col: '#17181a' });
      box(x, '#17181a', 6, h * .26, w - 12, 2);
      fade(x, 7, h * .32, w * .52, h * .40, k % 2 ? a : b, '#8d8a80');
      type(x, q.cheer[k].replace(' !', ''), 7, h * .9, h * .16, w * .52, { align: 'left', col: '#17181a' });
      for (let i = 0; i < 12; i++)
        box(x, '#4a4a4699', w * .60, h * (.34 + i * .05), w * .34 * (.7 + r() * .3), 2);
    },
    line: (x, k, w, h) => {
      box(x, '#08090a', 0, 0, w, h);
      type(x, q.line[k], w / 2, h * .82, h * .92, w - 16, { w: 700, col: '#ffffff', space: 1 });
    },
    taxi: (x, k, w, h) => {
      box(x, id === 'paris' ? '#e8efe8' : '#fff6dc', 0, 0, w, h);
      type(x, id === 'samarkand' ? 'TAKSI' : 'TAXI', w / 2, h * .86, h * .98, w - 10, { w: 900, col: '#17181a', space: 3 });
    },
    stop: (x, k, w, h) => {
      box(x, '#1f56a0', 0, 0, w, h);
      x.fillStyle = '#f4f4ee';
      x.beginPath();
      x.roundRect(28, 22, 72, 70, 9);
      x.fill();
      box(x, '#1f56a0', 36, 34, 56, 26);
      ring(x, '#1f56a0', 42, 78, 6);
      ring(x, '#1f56a0', 86, 78, 6);
      box(x, '#f4f4ee', 36, 90, 12, 10);
      box(x, '#f4f4ee', 80, 90, 12, 10);
    },
    stopsign: (x, k, w, h) => {
      box(x, '#b3201c', 0, 0, w, h);
      x.strokeStyle = '#f2efe8';
      x.lineWidth = 5;
      x.beginPath();
      for (let i = 0; i < 9; i++)
        x[i ? 'lineTo' : 'moveTo'](64 + Math.cos((i + .5) * Math.PI / 4) * 60, 64 + Math.sin((i + .5) * Math.PI / 4) * 60);
      x.stroke();
      type(x, q.stop, 64, 82, 54, 92, { w: 800, col: '#f2efe8' });
    },
    noentry: x => {
      box(x, '#b3201c', 0, 0, 128, 128);
      box(x, '#f2efe8', 22, 52, 84, 24);
      ring(x, '#f2efe8', 64, 64, 60, 4);
    },
    parking: x => {
      box(x, '#1f56a0', 0, 0, 128, 128);
      type(x, q.wordP, 64, 104, 120, 90, { w: 800, f: TEXT, col: '#f4f4ee' });
    },
    speed: (x, k) => {
      box(x, '#f2efe8', 0, 0, 128, 128);
      ring(x, '#b3201c', 64, 64, 53, 17);
      type(x, id === 'newyork' ? ['25', '30', '35', '45'][k] : ['30', '40', '50', '60'][k], 64, 87, 68, 66, { w: 800, col: '#17181a' });
    },
    warn: (x, k) => {
      const [bg, rim] = id === 'newyork' ? ['#e6b422', '#17181a'] : id === 'rio' ? ['#e8b92c', '#17181a'] : ['#f2efe8', '#b3201c'];
      box(x, rim, 0, 0, 128, 128);
      path(x, bg, [64, 22], [114, 114], [14, 114]);
      x.fillStyle = '#17181a';
      if (k === 0)
        car(x, 64, 88, 1);
      else if (k === 1) {
        ring(x, '#17181a', 64, 60, 6);
        path(x, '#17181a', [56, 68], [72, 68], [78, 106], [68, 106], [64, 88], [56, 106], [46, 106]);
      }
      else if (k === 2)
        path(x, '#17181a', [58, 52], [70, 52], [67, 88], [61, 88]), ring(x, '#17181a', 64, 100, 5.5);
      else
        for (const [X, y, q] of [[52, 104, -1], [76, 64, 1]])
          path(x, '#17181a', [X - 4, y], [X + 4, y], [X + 4, y + q * 26], [X + 11, y + q * 26], [X, y + q * 40], [X - 11, y + q * 26], [X - 4, y + q * 26]);
    },
    sticker: (x, k, w, h, r) => {
      const [bg, ink] = [[e, a], [b, c], ['#17181a', '#f2f0e8'], [c, b], ['#d8dadb', '#17181a'], [a, e], ['#e8e4da', a], [b, '#17181a']][k];
      box(x, bg, 0, 0, w, h);
      if (k % 3 === 0)
        ring(x, ink, w * .28, h * .5, h * .34, 7);
      else
        path(x, ink, [8, h - 10], [w * .3, 12], [w * .5, h - 10]);
      type(x, q.poster[k].split(' ')[0], w * .72, h * .60, h * .36, w * .46, { col: ink });
      for (let i = 0; i < 26; i++)
        box(x, '#00000016', r() * w, r() * h, 2 + r() * 14, 1 + r() * 4);
    },
    meter: (x, k, w, h) => {
      box(x, k ? '#1f56a0' : '#0f1613', 0, 0, w, h);
      type(x, k ? q.wordP : '1:40', w / 2, h * .8, h * .8, w - 20, { w: 700, col: k ? '#fff' : '#8fe08a' });
    },
    map: (x, k, w, h, r) => {
      box(x, '#eef0ea', 0, 0, w, h);
      box(x, '#1f56a0', 0, 0, w, 14);
      if (k)
        for (let i = 0; i < 5; i++) {
          x.strokeStyle = [a, b, e, '#3f8a5a', '#7a4a8a'][i];
          x.lineWidth = 3;
          x.beginPath();
          x.moveTo(r() * w, 16);
          x.lineTo(r() * w, 40 + r() * 40);
          x.lineTo(r() * w, h);
          x.stroke();
        }
      else
        for (let i = 0; i < 14; i++)
          for (let j = 0; j < 6; j++)
            box(x, '#3a3d40', 7 + j * 13, 22 + i * 7, 8, 3);
    },
    shop: (x, k, w, h) => {
      const [bg, ink] = [[a, e], [c, a], [b, c], ['#17201c', '#e9dfc4'], ['#14406e', '#f2f2ee'], ['#e9e4d6', b], [e, a], ['#1a1b1e', '#ff5a1f']][k];
      box(x, bg, 0, 0, w, h);
      x.strokeStyle = ink;
      x.lineWidth = 2;
      x.strokeRect(7, 7, w - 14, h - 14);
      type(x, k === 7 ? BRAND : q.shop[k], w / 2, h * .79, h * .80, w - 60, { w: k % 2 ? 800 : 600, col: ink, space: k % 2 ? 0 : 4 });
    },
    side: (x, k, w, h, r) => {
      // The ground stays white: it is multiplied by the paint of the van.
      box(x, '#fff', 0, 0, w, h);
      const ink = [a, b, '#1f5a3c', '#17181a'][k];
      if (k % 2)
        path(x, ink, [0, h], [0, h * .84], [w * .4, h * .74], [w, h * .88], [w, h]);
      else
        ring(x, ink, 74, h * .46, 50, 13);
      const [f, ...l] = q.side[k].split(' '), X = k % 2 ? 26 : 148;
      type(x, f, X, h * .44, h * .40, w - X - 20, { w: 900, align: 'left', col: ink });
      type(x, l.join(' '), X, h * .66, h * .17, w - X - 20, { w: 600, f: TEXT, align: 'left', col: ink, space: 3 });
    },
    banner: (x, k) => banner(x, q.cheer[k], q.tones, k),
    pennant: (x, k, w, h) => {
      const [bg, mark] = [[c, bright(b)], [bright(e), a], ['#f6f2e8', '#ff5a1f'], [bright(b), c], [c, bright(e)], ['#ff7a2c', '#f6f2e8'], [bright(e), c], ['#f6f2e8', bright(b)]][k];
      box(x, bg, 0, 0, w, h);
      // Slanted bands at the head and at the foot, thinner towards the word.
      for (const [y, t] of [[0, 40], [52, 14], [74, 6]]) {
        path(x, mark, [0, y + 26], [w, y - 14], [w, y - 14 + t], [0, y + 26 + t]);
        path(x, mark, [0, h - y + 14], [w, h - y - 26], [w, h - y - 26 - t], [0, h - y + 14 - t]);
      }
      x.save();
      x.translate(w * .84, h * .775);
      x.rotate(-Math.PI / 2);
      type(x, k % 2 ? BRAND : q.cheer[k], 0, 0, w * .86, h * .55, { w: 900, align: 'left', col: DARK });
      x.restore();
    },
    ensign: (x, k, w, h) => {
      if (k === 0)
        for (let i = 0; i < 10; i++)
          for (let j = 0; j < 7; j++)
            box(x, (i + j) % 2 ? '#0f1012' : '#f0efe9', i * w / 10, j * h / 7, w / 10 + 1, h / 7 + 1);
      else if (k === 1) {
        box(x, '#f6f2e8', 0, 0, w, h);
        type(x, BRAND, w / 2 + 6, h * .63, h * .50, w - 28, { w: 900, col: DARK, slant: .14 });
        path(x, '#ff5a1f', [22, h * .72], [w - 10, h * .72], [w - 16, h * .82], [16, h * .82]);
      }
      else if (k === 2) {
        box(x, bright(e), 0, 0, w, h);
        path(x, c, [0, h], [w * .62, 0], [w * .84, 0], [w * .22, h]);
        path(x, DARK, [w * .30, h], [w * .92, 0], [w * .98, 0], [w * .36, h]);
      }
      else if (k === 3) {
        box(x, c, 0, 0, w, h);
        for (let i = 0; i < 3; i++)
          path(x, i === 1 ? DARK : bright(b), ...[[0, 0], [22, 0], [62, h / 2], [22, h], [0, h], [40, h / 2]].map(([X, Y]) => [X + 22 + i * 40, Y]));
      }
      else if (k === 4) {
        box(x, bright(e), 0, 0, w, h);
        path(x, c, [w * .66, 0], [w, 0], [w, h], [w * .48, h]);
        type(x, '26', w * .31, h * .82, h * .92, w * .44, { w: 900, col: DARK, slant: .14 });
      }
      else {
        box(x, c, 0, 0, w, h);
        box(x, bright(b), 0, h * .24, w, h * .52);
        type(x, q.cheer[0], w / 2 + 6, h * .66, h * .46, w - 34, { w: 900, col: DARK, slant: .14 });
      }
    },
    direct: (x, k, w, h) => {
      const bg = { newyork: '#0d5a35', dubai: '#145a8c', paris: '#17428f', tokyo: '#0f5a3c', rio: '#0f6a3c', samarkand: '#17508c' }[id] || '#8a5a1c';
      box(x, bg, 0, 0, w, h);
      x.strokeStyle = '#f4f4ee';
      x.lineWidth = 4;
      x.strokeRect(8, 8, w - 16, h - 16);
      q.direct[k].forEach((t, i) => {
        const y = 78 + i * 62, s = i === 2 ? -1 : 1, X = i === 2 ? 48 : w - 48;
        type(x, t, i === 2 ? 96 : 34, y, 56, w - 170, { w: 700, align: 'left', col: '#f4f4ee' });
        path(x, '#f4f4ee', [X + s * 20, y - 19], [X, y - 40], [X, y - 26], [X - s * 26, y - 26], [X - s * 26, y - 12], [X, y - 12], [X, y + 2]);
      });
    },
    tag: (x, k, w, h) => {
      box(x, '#f0efe9', 0, 0, w, h);
      x.strokeStyle = '#17181a';
      x.lineWidth = 2;
      x.strokeRect(3, 3, w - 6, h - 6);
      type(x, ['8 - 19', '100 m', 'No 214', '2 h'][k], w / 2, h * .76, h * .68, w - 16, { w: 700, col: '#17181a' });
    },
    screen: (x, k, w, h, r) => {
      fade(x, 0, 0, w, h, '#07080c', a, '#07080c');
      for (let i = 0; i < 60; i++)
        box(x, [b, e, '#ff5a1f'][i % 3] + '70', r() * w - 80, h * .18 + r() * h * .5, 40 + r() * 260, 1 + r() * 4);
      type(x, k ? q.cheer[0] : BRAND, w / 2, h * .60, h * .52, w - 60, { w: 900, col: '#fff', slant: .15 });
      box(x, '#ff5a1f', 0, h * .78, w, h * .22);
      type(x, k ? 'STREET RACE SERIES' : q.cheer[3], 24, h * .93, h * .14, w - 48, { w: 800, align: 'left', col: '#0c0d10', space: 2 });
      // The gaps between the panels of the wall.
      for (let i = 1; i < 8; i++)
        box(x, '#00000055', i * w / 8, 0, 1.5, h);
      for (let j = 1; j < 5; j++)
        box(x, '#00000055', 0, j * h / 5, w, 1.5);
    },
  };
  const rnd = seeded(id.length * 97 + 5);
  const sheet = own(canvasTex(W, H, x => {
    for (const [n, [X, Y, w, h, cols, rows]] of Object.entries(PLACE))
      for (let k = 0; k < cols * rows; k++) {
        const cw = w / cols, ch = h / rows;
        x.save();
        // Numbers count from the lower left, as texture places do.
        x.translate(X + k % cols * cw, Y + (rows - 1 - Math.floor(k / cols)) * ch);
        x.beginPath();
        x.rect(0, 0, cw, ch);
        x.clip();
        draw[n](x, k, cw, ch, rnd);
        x.restore();
      }
  }, false));
  const cells = CELLS.map(n => {
    const [X, Y, w, h, cols, rows, direct] = PLACE[n];
    return { at: [X / W, 1 - (Y + h) / H, w / W, h / H], grid: [cols, rows, 0, direct || 0] };
  });
  return { sheet, cells };
}

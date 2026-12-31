import * as THREE from 'three';

// Invented shops of every city, one for each of the first sixteen rooms of art/rooms.py, in the same order: bakery, cafe, clothes,
// books, pharmacy, phones, barber, grocer, bar, flowers, agency, hotel, tailor, restaurant, laundry and one that stands empty.
// A shop: name, second line, colour of the board, colour of the letters, type.
const TRADES = {
  paris: [
    ['Boulangerie Maurel', 'pain au levain', '#5a2a16', '#f0d9a0', 'serif'],
    ['Café des Tilleuls', 'depuis 1911', '#1c3b2c', '#ecd9a8', 'script'],
    ['MAISON AVERELLE', 'couture', '#17181b', '#d8c391', 'thin'],
    ['Librairie Pontaine', 'livres anciens', '#274a3a', '#f0e6cc', 'serif'],
    ['PHARMACIE SAUTEL', '', '#e9ece6', '#1d7a44', 'wide'],
    ['telivo', 'mobiles et réparation', '#d8502a', '#fff6ea', 'wide'],
    ['Coiffeur Basile', 'barbier', '#1d2f4d', '#f2ead6', 'slab'],
    ['Épicerie Lormont', 'fruits et légumes', '#2f5a2c', '#f4ecc8', 'slab'],
    ['Le Chat Borgne', 'bar à vins', '#5c1520', '#f0cf8c', 'italic'],
    ['Fleurs Odalie', '', '#33473c', '#f3d9dc', 'script'],
    ['AGENCE MONTCLAIR', 'ventes et locations', '#22324a', '#f2f0e8', 'wide'],
    ['HÔTEL MERANDE', '', '#7a1f22', '#f3dfae', 'thin'],
    ['Corvin', 'tailleur', '#26282b', '#cdb07a', 'italic'],
    ['Brasserie Doriane', '', '#6a1c14', '#f4dda2', 'serif'],
    ['LAVERIE BLEUE', '7 h - 22 h', '#1f5f9c', '#f3f6f7', 'poster'],
    ['À LOUER', 'local commercial', '#d9d2c2', '#8c2a20', 'poster'],
  ],
  newyork: [
    ['Rosano Bakery', 'bread and rolls', '#7a2418', '#f7e6bc', 'script'],
    ['HALDEN COFFEE', 'roasters', '#20302b', '#efe3c8', 'wide'],
    ['MARLOW & FINCH', 'dry goods', '#1a1b1e', '#e6dcc6', 'thin'],
    ['Pageturner Books', 'used and rare', '#1f4636', '#f3e4b4', 'serif'],
    ['CORWIN DRUGS', 'prescriptions', '#c22f26', '#fdf6ea', 'poster'],
    ['DIALTONE', 'phones and repair', '#f0b41e', '#1b1c1e', 'poster'],
    ["Sal's Barber Shop", 'since 1948', '#f0ece0', '#a3231d', 'script'],
    ["DOMINIC'S DELI", 'cold cuts - hot coffee', '#1f6a3c', '#fff3cf', 'poster'],
    ['The Rusty Lantern', 'ale house', '#2a1c14', '#e2b25a', 'slab'],
    ['Petal & Stem', '', '#3a5548', '#f7e3e0', 'italic'],
    ['ASHBY REALTY', 'homes and offices', '#1d3558', '#f1efe6', 'wide'],
    ['HOTEL WINSLOW', '', '#5c1a1e', '#f0cf8a', 'thin'],
    ['Kessler', 'tailor and furrier', '#22262c', '#d9bd84', 'serif'],
    ["Mama Lucetta's", 'trattoria', '#1e5a34', '#fbf0d6', 'script'],
    ['SPIN CYCLE', 'coin laundry', '#1c6fae', '#fdfdf8', 'poster'],
    ['STORE FOR RENT', '', '#e6e2d6', '#b02a20', 'poster'],
  ],
  tokyo: [
    ['PAN-YA HARU', 'fresh bread', '#f1e3c4', '#6a3416', 'wide'],
    ['KISSA MOMIJI', 'coffee and curry', '#5a1d14', '#f7d9a4', 'serif'],
    ['AOI MODE', 'select shop', '#101215', '#e8f0f4', 'thin'],
    ['HON-YA SATO', 'books and comics', '#e8b820', '#1a1a1c', 'poster'],
    ['KUSURI MIDORI', 'drugstore', '#f4f6f2', '#0f8a46', 'poster'],
    ['DENWA PLUS', 'mobile', '#e0288a', '#ffffff', 'wide'],
    ['TOKOYA KEN', 'barber', '#1c3f78', '#f6f2ea', 'poster'],
    ['YAOYA ICHI', 'fruit and greens', '#1f7a3c', '#fff6d2', 'poster'],
    ['IZAKAYA TORA', 'open till late', '#c2281c', '#fff0d0', 'poster'],
    ['HANA-YA YUKI', '', '#f3dfe4', '#8a2a56', 'thin'],
    ['FUDOSAN KITA', 'rooms to let', '#1660a8', '#ffffff', 'wide'],
    ['HOTEL KUMO', '', '#1d2430', '#cfe6f2', 'thin'],
    ['SHITATE OKA', 'tailor', '#2e2a28', '#e2c48c', 'serif'],
    ['RAMEN GOKU', 'noodles', '#d8431c', '#fff3d8', 'poster'],
    ['SENTAKU 24', 'coin laundry', '#18a0c8', '#ffffff', 'poster'],
    ['TENANT BOSHU', '', '#f0eee6', '#c22a22', 'poster'],
  ],
  samarkand: [
    ['NON UYI', 'issiq non', '#8a4a1c', '#ffeabf', 'poster'],
    ['Choyxona Rayhon', '', '#1c5a5e', '#f4dfa6', 'script'],
    ['ADRAS LIBOS', 'milliy matolar', '#6a1c46', '#f6dfb0', 'wide'],
    ['BILIM KITOB', '', '#24487a', '#f2ead2', 'slab'],
    ['DORIXONA SHIFOBAXSH', '24 soat', '#f0f3ee', '#168a4a', 'poster'],
    ['ALOQA MOBIL', 'telefon va ta’mir', '#e06a1a', '#fff8ec', 'poster'],
    ['SARTAROSH JASUR', '', '#1e2c44', '#f1e7d2', 'poster'],
    ['MEVA VA SABZAVOT', '', '#2c6e34', '#fff2c6', 'poster'],
    ['Oshxona Registon', '', '#7a2418', '#f9dc9a', 'slab'],
    ['GULLAR', 'har kuni', '#3c5a48', '#fadfe2', 'thin'],
    ['SAYOHAT', 'chiptalar', '#1a6fa0', '#fdfbf2', 'wide'],
    ['MEHMONXONA SOZ', '', '#3a2a5a', '#f0d68e', 'thin'],
    ['CHEVAR NIGORA', 'atelye', '#4a2a3a', '#f0dcb8', 'serif'],
    ['LAGMON VA MANTI', '', '#b0301c', '#fff0cc', 'poster'],
    ['KIR YUVISH', '', '#2480b4', '#ffffff', 'poster'],
    ['IJARAGA', '', '#e2dac6', '#a02a1e', 'poster'],
  ],
  dubai: [
    ['Zahra Bakery', 'fresh daily', '#6a3a1c', '#f7e2b4', 'serif'],
    ['QAHWA HOUSE', 'coffee and dates', '#2c2018', '#e6c07a', 'thin'],
    ['LAYAN', 'fashion', '#141416', '#ead9b4', 'thin'],
    ['Maktaba Books', '', '#1f4a48', '#f4e8c8', 'serif'],
    ['SHIFAA PHARMACY', '', '#f2f5f1', '#128a50', 'wide'],
    ['FALCON MOBILE', '', '#1b2f6a', '#f4f6fa', 'poster'],
    ['Salon Karim', 'gentlemen', '#26221e', '#dcb56a', 'italic'],
    ['SOUK GROCER', '', '#2f6a3a', '#fbf0cc', 'poster'],
    ['Oud & Rose', 'perfumes', '#4a1c2c', '#f0cfa0', 'script'],
    ['Yasmin Flowers', '', '#3a5a4c', '#fbeef0', 'italic'],
    ['DANA ESTATES', 'sales and leasing', '#0f3a4a', '#e8dcb8', 'wide'],
    ['HOTEL SADAF', '', '#1c1a22', '#f0d08a', 'thin'],
    ['Habib Tailoring', '', '#2a3038', '#d8c08c', 'serif'],
    ['MASHAWI GRILL', '', '#a83018', '#fff0cf', 'poster'],
    ['CRYSTAL LAUNDRY', '', '#1c7ab0', '#ffffff', 'wide'],
    ['TO LET', '', '#e8e0cc', '#8a2a1c', 'poster'],
  ],
  rio: [
    ['Padaria Marujo', 'pão quente', '#c8801a', '#fff6dc', 'slab'],
    ['Café Jabuti', '', '#2c5a3a', '#f8e6b0', 'script'],
    ['MODA IRACEMA', '', '#d8486a', '#fff4ea', 'thin'],
    ['Livraria Caravela', '', '#1c4a7c', '#f6ecc8', 'serif'],
    ['FARMÁCIA IPÊ', '', '#f3f4ec', '#1a8a48', 'poster'],
    ['CELULAR JÁ', 'conserto na hora', '#f0b81c', '#1c1c1e', 'poster'],
    ['Barbearia do Tião', '', '#f0e8d4', '#1c3f7a', 'slab'],
    ['HORTIFRUTI SOL', '', '#2a7a38', '#fff29a', 'poster'],
    ['Boteco do Nando', 'chope gelado', '#1a5a9c', '#fff2c8', 'script'],
    ['Flores Jasmim', '', '#7a3a6a', '#fbe8ee', 'italic'],
    ['IMÓVEIS LEBRE', 'aluguel e venda', '#1f3a5a', '#f4f0e4', 'wide'],
    ['HOTEL MARESIA', '', '#0f6a7a', '#fdf2d0', 'thin'],
    ['Alfaiate Moraes', '', '#3a2c24', '#e8cb94', 'serif'],
    ['BRASA BOA', 'churrascaria', '#a82a1a', '#fff0cc', 'poster'],
    ['LAVANDERIA ESPUMA', '', '#2a90c0', '#ffffff', 'poster'],
    ['ALUGA-SE', '', '#eee6d2', '#b0281c', 'poster'],
  ],
};

const TYPES = {
  serif: ['700', 'Didot, "Bodoni 72", "Bodoni MT", Georgia, "Times New Roman", serif', 1, .02],
  italic: ['italic 700', 'Georgia, "Times New Roman", serif', .98, .01],
  slab: ['700', 'Rockwell, "Roboto Slab", Georgia, serif', .96, .01],
  script: ['italic 700', '"Snell Roundhand", "Segoe Script", "URW Chancery L", Georgia, serif', 1.12, 0],
  wide: ['800', '"Sofia Sans", sans-serif', .94, .06],
  thin: ['400', '"Sofia Sans", sans-serif', .84, .26],
  poster: ['800', '"Sofia Sans Extra Condensed", sans-serif', 1.24, .03],
};

const W = 2048;
const H = 1536;
const at = (x, y, w, h) => [x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H];
// Places on the picture: long board and hanging plate of a shop, its letters for the pane, number plates, notices, posters and tags.
export const SIGN = {
  board: i => at(i % 2 * 1024 + 1, (i >> 1) * 96 + 1, 1022, 94),
  plate: i => at(i * 128 + 1, 769, 126, 158),
  glass: i => at(i % 8 * 256 + 1, 929 + (i >> 3) * 64, 254, 62),
  number: i => at(i % 16 * 64 + 1, 1057, 62, 62),
  notice: i => at(1024 + i % 16 * 64 + 1, 1057, 62, 62),
  poster: i => at(i % 16 * 128 + 1, 1121, 126, 158),
  tag: i => at(i % 4 * 512 + 1, 1281 + (i >> 2) * 128, 510, 126),
};

// Small pictures for the hanging plates, in a box of 100 x 100.
const ICONS = [
  x => {
    for (const [a, b] of [[28, 62], [50, 46], [72, 62]]) {
      x.beginPath();
      x.ellipse(a, b, 13, 26, a / 50 - 1, 0, 7);
      x.fill();
    }
  },
  x => {
    x.fillRect(24, 42, 42, 32);
    x.lineWidth = 7;
    x.strokeRect(62, 48, 14, 16);
    x.fillRect(18, 80, 58, 6);
    for (const a of [34, 46, 58]) {
      x.beginPath();
      x.moveTo(a, 34);
      x.quadraticCurveTo(a - 9, 26, a, 16);
      x.lineWidth = 4;
      x.stroke();
    }
  },
  x => {
    x.lineWidth = 6;
    x.beginPath();
    x.arc(50, 24, 9, Math.PI, Math.PI * 2.6);
    x.lineTo(50, 44);
    x.lineTo(14, 72);
    x.lineTo(86, 72);
    x.lineTo(50, 44);
    x.stroke();
  },
  x => {
    for (const s of [-1, 1]) {
      x.beginPath();
      x.moveTo(50, 30);
      x.quadraticCurveTo(50 + s * 20, 16, 50 + s * 38, 26);
      x.lineTo(50 + s * 38, 78);
      x.quadraticCurveTo(50 + s * 20, 68, 50 + s * 3, 80);
      x.fill();
    }
  },
  x => {
    x.fillRect(36, 12, 28, 76);
    x.fillRect(12, 36, 76, 28);
  },
  x => {
    x.lineWidth = 7;
    x.strokeRect(30, 12, 40, 76);
    x.fillRect(38, 24, 24, 42);
    x.fillRect(45, 74, 10, 5);
  },
  x => {
    x.lineWidth = 6;
    x.strokeRect(36, 20, 28, 60);
    for (let k = 0; k < 4; k++) {
      x.beginPath();
      x.moveTo(37, 34 + k * 15);
      x.lineTo(63, 22 + k * 15);
      x.stroke();
    }
    x.fillRect(32, 10, 36, 8);
    x.fillRect(32, 82, 36, 8);
  },
  x => {
    x.beginPath();
    x.arc(38, 58, 24, 0, 7);
    x.arc(62, 58, 24, 0, 7);
    x.fill();
    x.lineWidth = 6;
    x.beginPath();
    x.moveTo(50, 38);
    x.quadraticCurveTo(52, 22, 64, 14);
    x.stroke();
  },
  x => {
    x.beginPath();
    x.moveTo(24, 16);
    x.lineTo(76, 16);
    x.quadraticCurveTo(76, 56, 50, 56);
    x.quadraticCurveTo(24, 56, 24, 16);
    x.fill();
    x.fillRect(47, 54, 6, 28);
    x.fillRect(32, 82, 36, 6);
  },
  x => {
    for (let k = 0; k < 6; k++) {
      x.beginPath();
      x.arc(50 + Math.cos(k * 1.047) * 17, 36 + Math.sin(k * 1.047) * 17, 11, 0, 7);
      x.fill();
    }
    x.fillRect(47, 50, 6, 40);
    x.beginPath();
    x.ellipse(64, 72, 14, 6, -.6, 0, 7);
    x.fill();
  },
  x => {
    x.lineWidth = 9;
    x.beginPath();
    x.arc(34, 50, 15, 0, 7);
    x.moveTo(50, 50);
    x.lineTo(88, 50);
    x.moveTo(74, 50);
    x.lineTo(74, 66);
    x.moveTo(86, 50);
    x.lineTo(86, 64);
    x.stroke();
  },
  x => {
    x.fillRect(12, 60, 76, 12);
    x.fillRect(12, 34, 8, 46);
    x.fillRect(80, 52, 8, 28);
    x.beginPath();
    x.arc(33, 50, 9, 0, 7);
    x.fill();
    x.fillRect(44, 46, 38, 14);
  },
  x => {
    x.lineWidth = 6;
    for (const s of [-1, 1]) {
      x.beginPath();
      x.arc(50 + s * 18, 76, 10, 0, 7);
      x.moveTo(50 + s * 12, 67);
      x.lineTo(50 - s * 18, 14);
      x.stroke();
    }
  },
  x => {
    x.fillRect(30, 14, 6, 74);
    for (const a of [22, 30, 38])
      x.fillRect(a, 14, 5, 24);
    x.fillRect(22, 36, 21, 7);
    x.fillRect(64, 44, 7, 44);
    x.beginPath();
    x.ellipse(67, 30, 9, 18, 0, 0, 7);
    x.fill();
  },
  x => {
    x.lineWidth = 7;
    x.strokeRect(20, 14, 60, 74);
    x.beginPath();
    x.arc(50, 56, 19, 0, 7);
    x.stroke();
    x.fillRect(28, 22, 14, 6);
  },
  x => {
    x.lineWidth = 8;
    x.strokeRect(18, 30, 64, 44);
  },
];

const type = (x, k, px) => {
  const [weight, family, size, track] = TYPES[k];
  x.font = `${weight} ${Math.round(px * size)}px ${family}`;
  x.letterSpacing = `${(px * size * track).toFixed(1)}px`;
};
// Writes a line no wider than w around the middle x0.
const line = (x, text, face, px, x0, y, w) => {
  type(x, face, px);
  const wide = x.measureText(text).width;
  x.save();
  x.translate(x0, y);
  x.scale(Math.min(1, w / wide), 1);
  x.fillText(text, 0, 0);
  x.restore();
  return Math.min(wide, w);
};
const icon = (x, i, x0, y0, s) => {
  x.save();
  x.translate(x0 - s / 2, y0 - s / 2);
  x.scale(s / 100, s / 100);
  x.lineCap = 'round';
  x.lineJoin = 'round';
  ICONS[i](x);
  x.restore();
};

function board(x, i, [name, sub, back, ink, face], light) {
  const X = i % 2 * 1024;
  const Y = (i >> 1) * 96;
  x.fillStyle = back;
  x.fillRect(X, Y, 1024, 96);
  const g = x.createLinearGradient(0, Y, 0, Y + 96);
  g.addColorStop(0, light ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.14)');
  g.addColorStop(.5, 'rgba(0,0,0,0)');
  g.addColorStop(1, light ? 'rgba(0,0,0,.10)' : 'rgba(0,0,0,.24)');
  x.fillStyle = g;
  x.fillRect(X, Y, 1024, 96);
  x.strokeStyle = x.fillStyle = ink;
  if (i % 3 === 0) {
    x.globalAlpha = .75;
    x.lineWidth = 2.5;
    x.strokeRect(X + 9, Y + 9, 1006, 78);
    x.globalAlpha = 1;
  }
  const room = sub ? 600 : 760;
  const x0 = X + (sub ? 400 : 512) + (i % 2 ? 30 : 0);
  if (!light) {
    x.shadowColor = 'rgba(0,0,0,.6)';
    x.shadowOffsetX = 2;
    x.shadowOffsetY = 3;
    x.shadowBlur = 2;
  }
  const wide = line(x, name, face, 62, x0, Y + 50, room);
  if (i < 15)
    for (const s of sub ? [-1] : [-1, 1])
      icon(x, i, x0 + s * (wide / 2 + 52), Y + 48, 54);
  x.shadowColor = 'transparent';
  if (sub)
    line(x, sub, face === 'thin' ? 'thin' : 'wide', 27, X + 870, Y + 52, 240);
}
function plate(x, i, [name, , back, ink, face]) {
  const X = i * 128;
  x.fillStyle = back;
  x.fillRect(X, 768, 128, 160);
  x.fillStyle = x.strokeStyle = ink;
  x.lineWidth = 3;
  x.strokeRect(X + 7, 775, 114, 146);
  icon(x, i, X + 64, 830, 84);
  const words = name.split(' ');
  line(x, words.sort((a, b) => b.length - a.length)[0], face === 'script' ? 'italic' : face, 25, X + 64, 898, 104);
}

const POSTERS = [
  ['FESTIVAL', '12 - 18'], ['TANGO', 'live'], ['CIRCUS', 'grand tour'], ['NOVA', 'the album'],
  ['EXPO', 'design'], ['REGATTA', 'summer'], ['BLUES', 'night'], ['OPERA', 'premiere'],
];
const PAPER = ['#d8b23a', '#a8302a', '#1f4f7c', '#e6dfce', '#2c5a44', '#d8703a', '#2a2a30', '#8a2a4a'];
function poster(x, i) {
  const X = i * 128;
  const k = i % 8;
  const [a, b] = POSTERS[(i * 3 + (i >> 3)) % 8];
  x.save();
  x.beginPath();
  x.rect(X, 1120, 128, 160);
  x.clip();
  x.fillStyle = PAPER[k];
  x.fillRect(X, 1120, 128, 160);
  const ink = x.fillStyle = x.strokeStyle = k === 3 || k === 0 ? '#232021' : '#f0e8d6';
  x.globalAlpha = .85;
  if (i % 4 === 0) {
    x.beginPath();
    x.arc(X + 64, 1190, 38, 0, 7);
    x.fill();
    x.fillStyle = PAPER[(k + 3) % 8];
    x.beginPath();
    x.arc(X + 78, 1180, 30, 0, 7);
    x.fill();
  }
  else if (i % 4 === 1)
    for (let q = 0; q < 9; q++)
      x.fillRect(X + 12 + q * 12, 1220 - 22 * Math.abs(Math.sin(q * 1.3 + i)) - 20, 7, 22 * Math.abs(Math.sin(q * 1.3 + i)) + 30);
  else if (i % 4 === 2)
    for (let q = 0; q < 10; q++) {
      x.beginPath();
      x.moveTo(X + 64, 1230);
      x.arc(X + 64, 1230, 100, -Math.PI + q * .314, -Math.PI + q * .314 + .157);
      x.fill();
    }
  else {
    x.lineWidth = 7;
    for (let q = 0; q < 4; q++)
      x.strokeRect(X + 26 + q * 8, 1150 + q * 9, 76 - q * 16, 76 - q * 18);
  }
  x.globalAlpha = 1;
  x.fillStyle = PAPER[k];
  x.fillRect(X, 1232, 128, 48);
  x.fillStyle = ink;
  line(x, a, 'poster', 32, X + 64, 1248, 112);
  line(x, b, 'wide', 13, X + 64, 1269, 108);
  // Creases and torn corners of old paper.
  x.fillStyle = 'rgba(255,255,255,.10)';
  x.fillRect(X + 63, 1120, 2, 160);
  x.fillRect(X, 1198, 128, 2);
  x.restore();
}

// Words sprayed on shutters and walls: white letters on black, used as a mask.
const TAGS = ['ZOREK', 'MIVA', 'KELT 9', 'ORZO', 'NUVI', 'TASKO', 'RELIQ', 'VEXA'];
function tag(x, i) {
  const X = i % 4 * 512;
  const Y = 1280 + (i >> 2) * 128;
  x.save();
  x.beginPath();
  x.rect(X, Y, 512, 128);
  x.clip();
  x.fillStyle = '#000';
  x.fillRect(X, Y, 512, 128);
  x.fillStyle = x.strokeStyle = '#fff';
  x.lineJoin = x.lineCap = 'round';
  x.translate(X + 256, Y + 62);
  x.transform(1, -.05, -.22 + i % 3 * .2, 1, 0, 0);
  x.font = `900 ${i % 2 ? 118 : 104}px "Sofia Sans Extra Condensed", sans-serif`;
  x.letterSpacing = i % 2 ? '-4px' : '12px';
  const wide = x.measureText(TAGS[i]).width;
  x.scale(Math.min(1.7, 430 / wide), 1);
  if (i % 2) {
    x.lineWidth = 13;
    x.strokeText(TAGS[i], 0, 4);
    x.fillStyle = '#000';
    x.fillText(TAGS[i], 3, 1);
  }
  else {
    x.lineWidth = 5;
    x.strokeText(TAGS[i], 0, 4);
    x.fillText(TAGS[i], 0, 4);
    x.beginPath();
    x.moveTo(-wide / 2, 52);
    x.quadraticCurveTo(0, 40, wide / 2 + 10, 50);
    x.stroke();
  }
  // Paint runs down from the letters.
  x.fillStyle = '#fff';
  for (let k = 0; k < 5; k++)
    x.fillRect(-wide / 2 + (k + .5) * wide / 5 + i * 3 % 9, 28, 3, 14 + (k * 7 + i * 5) % 20);
  x.restore();
}

const NOTES = [
  'OPEN', 'CLOSED', 'PULL', 'PUSH', 'SALE', '-50%', 'CARDS OK', 'WE HIRE',
  'WIFI', 'NO DOGS', '9-21', '24 H', 'NEW', 'CASH', 'EXIT', 'BELL',
];
const PLATES = {
  paris: ['#1c4a8c', '#f4f4ee'], newyork: ['#2a2420', '#d8b264'], tokyo: ['#f2f2ec', '#1d2a3a'],
  samarkand: ['#1c5f9c', '#ffffff'], dubai: ['#8a2030', '#f6efe0'], rio: ['#15457c', '#fbf6e6'],
};

// Every sign of a city on one picture; night: boards are lit from the inside.
export function signs(city, night) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  TRADES[city].forEach((s, i) => {
    board(x, i, s, night);
    plate(x, i, s);
    x.fillStyle = '#000';
    x.fillRect(i % 8 * 256, 928 + (i >> 3) * 64, 256, 64);
    x.fillStyle = '#fff';
    line(x, s[0], s[4], 34, i % 8 * 256 + 128, 928 + (i >> 3) * 64 + (s[1] ? 22 : 33), 236);
    if (s[1])
      line(x, s[1], 'wide', 15, i % 8 * 256 + 128, 928 + (i >> 3) * 64 + 49, 220);
    const [back, ink] = PLATES[city];
    x.fillStyle = back;
    x.fillRect(i * 64, 1056, 64, 64);
    x.fillStyle = x.strokeStyle = ink;
    x.lineWidth = 3;
    x.strokeRect(i * 64 + 5, 1061, 54, 54);
    line(x, String(i * 7 % 89 + 2), 'slab', 34, i * 64 + 32, 1090, 44);
    x.fillStyle = PAPER[(i * 5 + 3) % 8];
    x.fillRect(1024 + i * 64, 1056, 64, 64);
    x.fillStyle = [3, 0].includes((i * 5 + 3) % 8) ? '#232021' : '#f4efe2';
    line(x, NOTES[i], 'poster', 25, 1024 + i * 64 + 32, 1089, 52);
    poster(x, i);
    if (i < 8)
      tag(x, i);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export const trade = (city, i) => TRADES[city][i];

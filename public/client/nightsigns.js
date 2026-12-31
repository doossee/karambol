import * as THREE from 'three';
import { M, canvasTex, seeded } from './kit.js';
import { adsTex } from './houses.js';

// What the houses of Tokyo hang out at night, and the iron that carries it. Three pictures hold the parts. `letters`: single letters
// and drawings, light on dark and dark on light, that take the colour of their sign. `cards`: boards and drawings in colours of
// their own. `adverts`: sixteen posters for the big screens, the first eight are those of every city.
const WORDS = `RAMEN KARAOKE SUSHI HOTEL ARCADE MANGA CLINIC GYOZA BOOKS PACHINKO CAFE DISCO UDON SOBA TEMPURA YAKITORI CURRY BENTO MOCHI
  MATCHA SAKE IZAKAYA BAKERY GRILL OYSTER NOODLES TOFU UNAGI SASHIMI DONBURI TEA&ROOM JAZZ CINEMA BOWLING BILLIARD DARTS GAMES SLOTS
  RECORDS ANIME DANCE GUITARS SAUNA ONSEN DENTAL BARBER NAILS PHARMACY OPTICS CAMERAS WATCHES LAUNDRY PARKING CAPSULE LOCKERS FLOWERS
  TAILOR YOGA JUDO KENDO SCHOOL TRAVEL SHOES PIANO RADIO TATTOO TICKETS TOYS KIMONO SAKURA MIDORI KITSUNE HIKARI AKARI TSUBAKI HANABI
  HOSHI NEKO KAWA YUME NAMI STEAK SEAFOOD KARATE TERIYAKI BUFFET LOUNGE THEATRE GALLERY AQUARIUM POOL&BAR CLUB&9 BAR&77 SPA&24 GYM&24
  STUDIO MASSAGE FASHION DENIM JEWELS TROPHY SILK LANTERN DRAGON PHOENIX BAMBOO`.split(/\s+/).map(w => w.replace('&', ' '));
const BOARDS = `BAR TSUKI/3F, CLUB NEKO/B1, SNACK YUKI/4F, MAHJONG/all night, ENGLISH/school, EAR CARE/2F, FOOT SPA/60 min, HAIR ROOM/5F,
  LAW OFFICE/6F, TAX HELP/7F, PIZZA/wood oven, BURGERS/2F, WINE BAR/3F, BEER HALL/cold, TONKATSU/crisp, OKONOMI/hot plate, SHABU/hot pot,
  KUSHI/5 sticks, CREPES/sweet, PARFAIT/4F, DONUTS/fresh, TEPPAN/grill, MISO HOUSE/soup, WASABI/shop, EDAMAME/snacks, TAIYAKI/warm,
  DANGO/3 on a stick, SENBEI/rice crackers, ESCAPE/rooms, VR PARK/6F, RETRO/games, IDOL CAFE/live, CAT CAFE/5F, OWL CAFE/quiet, VINYL/records,
  DRUMS/lessons, STUDIO 5/hire, LIVE HOUSE/B2, COMICS/2 floors, FIGURES/3F, MODEL KITS/4F, TRAINS/models, CARDS/trade, PRINT 24/copies,
  PHOTO ID/5 min, MOBILE/repair, PAWN SHOP/2F, GOLD/we buy, RECYCLE/shop, VINTAGE/3F, SNEAKERS/new, BAGS/leather, UMBRELLAS/rain, WIGS/colour,
  COSPLAY/hire, MAKE-UP/bar, PERFUME/2F, GREEN TEA/leaf, RICE/10 kg, FISH/today, FRUIT/gifts, TOFU BAR/3F, SAKE BAR/standing, WHISKY/8F,
  COCKTAILS/9F, CIGARS/lounge, ROOFTOP/10F, BALLET/kids, AIKIDO/dojo, BOXING/gym, ABACUS/class, CHESS/club, SHOGI/club, VIOLIN/class,
  GUITAR/class, NURSERY/2F, DOCTOR/5F, EYE CARE/3F, SKIN CARE/4F, NEEDLES/pain, PET DOCTOR/1F, FLATS/to let, ROOMS/week, OFFICES/6F,
  TOURS/tickets, WEDDINGS/hall, LOST CAT/reward, KEYS CUT/now, SHOE FIX/heels, WATCH FIX/2F, NIGHT BUS/desk, LUGGAGE/keep, FUTON/rooms,
  SLEEP/pods, MANGA BED/24 h, STEAM/rooms`.split(/,\s+/).map(w => w.split('/'));

const ring = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
// Drawings in a box of 100 x 100: what is filled, what is a line, what is cut out again.
const DRAWINGS = [
  ['M20 42H70V64Q70 80 54 80H36Q20 80 20 64ZM14 85H76V91H14Z', 'M70 50H76Q84 50 84 58T76 66H70M32 34Q26 26 32 20T32 8M46 34Q40 26 46 20T46 8M60 34Q54 26 60 20T60 8'],
  ['M8 50Q32 20 64 44L88 24Q82 50 88 76L64 56Q32 80 8 50Z', '', ring(26, 46, 5)],
  ['', `${ring(30, 76, 12)}${ring(70, 76, 12)}M37 66L66 12M63 66L34 12`],
  ['M26 16Q38 8 50 16Q62 8 74 16Q88 26 80 50Q74 62 72 80Q70 94 63 89Q57 82 55 66Q50 56 45 66Q43 82 37 89Q30 94 28 80Q26 62 20 50Q12 26 26 16Z'],
  [`M40 16L80 8V64H71V24L49 28V76H40Z${ring(36, 77, 13)}${ring(67, 65, 13)}`],
  ['', `${ring(32, 34, 18)}M46 47L84 85M70 71L81 60M78 79L88 69`],
  ['M8 48H92Q90 78 64 84V91H36V84Q10 78 8 48Z', 'M36 42L66 6M48 42L80 12M14 42Q20 32 26 40T38 40'],
  ['M18 12L38 27Q50 23 62 27L82 12Q86 36 86 52Q86 86 50 88Q14 86 14 52Q14 36 18 12Z', '', `${ring(36, 50, 6)}${ring(64, 50, 6)}M43 63H57L50 71Z`],
  ['M60 8A43 43 0 1 0 92 62A36 36 0 1 1 60 8Z'],
  ['M8 30H30L38 17H62L70 30H92V82H8Z', '', ring(50, 56, 19) + ring(50, 56, 11)],
  ['', `${ring(28, 52, 18)}${ring(72, 52, 18)}M46 50Q50 44 54 50M10 48L4 34M90 48L96 34`],
  ['M8 34Q20 44 34 30L58 54Q90 58 92 74H8ZM8 80H92V88H8Z', '', 'M36 42L42 36L48 42L42 48ZM46 52L52 46L58 52L52 58Z'],
  [ring(50, 20, 13) + ring(69, 34, 13) + ring(62, 56, 13) + ring(38, 56, 13) + ring(31, 34, 13) + ring(50, 39, 14), 'M50 66V94M50 88Q66 88 70 76', ring(50, 39, 8)],
  [`M20 32H66V90H20Z${ring(27, 28, 11)}${ring(43, 24, 13)}${ring(59, 28, 11)}`, 'M68 46H76Q84 46 84 54V68Q84 76 76 76H68', 'M30 48H35V80H30ZM41 48H46V80H41ZM52 48H57V80H52Z'],
  ['M26 10H74Q76 48 55 54V82H70V90H30V82H45V54Q24 48 26 10Z', '', 'M34 18H66L65 28H35Z'],
  ['M16 16H84V84H16Z', '', [[33, 33], [67, 33], [50, 50], [33, 67], [67, 67]].map(p => ring(...p, 7)).join('')],
  ['M36 22A14 14 0 0 1 64 22V46A14 14 0 0 1 36 46Z', 'M24 44Q24 70 50 70T76 44M50 70V90M34 90H66'],
  ['', `${ring(22, 66, 17)}${ring(78, 66, 17)}M22 66L38 36H66L78 66M38 36L52 66H22M52 66L66 36L62 24H72M30 28H44`],
  [`${ring(22, 44, 10)}${ring(41, 26, 11)}${ring(60, 26, 11)}${ring(78, 44, 10)}M50 46Q66 48 74 66Q78 88 60 83Q50 80 40 83Q22 88 26 66Q34 48 50 46Z`],
  ['M8 52Q12 14 50 12Q88 14 92 52Q82 42 71 52Q60 42 50 52Q40 42 29 52Q18 42 8 52Z', 'M50 8V80Q50 90 41 90T32 82'],
  ['', 'M32 52Q24 42 32 32T32 10M50 52Q42 42 50 32T50 10M68 52Q60 42 68 32T68 10M22 50Q6 58 14 72Q24 88 50 88T86 72Q94 58 78 50'],
  ['M4 40H14V60H4ZM17 28H32V72H17ZM32 45H68V55H32ZM68 28H83V72H68ZM86 40H96V60H86Z'],
  ['M8 28H17V56H92V82H83V68H17V82H8ZM21 38H38Q46 38 46 46V52H21ZM50 40H84Q92 42 92 52H50Z'],
  ['M28 30H72Q94 30 94 62Q94 82 82 80Q74 78 68 68H32Q26 78 18 80Q6 82 6 62Q6 30 28 30Z', '', `M24 40H32V48H40V56H32V64H24V56H16V48H24Z${ring(68, 44, 5)}${ring(78, 54, 5)}`],
  ['M6 56H26V88H6ZM74 56H94V88H74Z', 'M17 58V46Q17 14 50 14T83 46V58'],
  ['M47 22Q30 10 8 16V80Q30 72 47 86ZM53 22Q70 10 92 16V80Q70 72 53 86Z'],
  ['', `${ring(50, 52, 36)}M50 30V52L66 62M38 6H62`],
  ['M50 8Q60 8 68 22L90 64Q96 84 78 86H22Q4 84 10 64L32 22Q40 8 50 8Z', '', 'M34 56H66V86H34Z'],
  ['M50 88L16 52Q4 32 20 20Q38 10 50 32Q62 10 80 20Q96 32 84 52Z'],
  ['M60 4L18 56H44L34 96L82 40H54Z'],
  ['M50 10L96 50H84V88H60V62H40V88H16V50H4Z'],
  [`M30 50H70L50 96Z${ring(50, 32, 23)}`, '', 'M34 56L38 52L58 76L55 81Z'],
];
const BOWL = 6, MOON = 8, PHONES = 24, BOLT = 29;
const draw = (x, k, ink, back, size, x0, y0) => {
  const [fill, line, cut] = DRAWINGS[k];
  x.save();
  x.translate(x0 - size / 2, y0 - size / 2);
  x.scale(size / 100, size / 100);
  x.fillStyle = x.strokeStyle = ink;
  x.lineWidth = 7.5;
  x.lineCap = x.lineJoin = 'round';
  x.fill(new Path2D(fill));
  if (line)
    x.stroke(new Path2D(line));
  if (cut) {
    x.fillStyle = back;
    x.fill(new Path2D(cut), 'evenodd');
  }
  x.restore();
};

const FACE = ['800 100px "Sofia Sans Extra Condensed", sans-serif', '800 82px "Sofia Sans", sans-serif', 'italic 700 86px Georgia, "Times New Roman", serif'];
const write = (x, text, face, high, x0, y0, wide) => {
  x.save();
  x.font = FACE[face];
  x.translate(x0, y0);
  const k = high / 72;
  x.scale(Math.min(k, wide / x.measureText(text).width), k);
  x.fillText(text, 0, 5);
  x.restore();
};

// Letters: 16 by 8 cells, the lower half dark on light. The lower left corner of the picture is plain light.
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&-. ', DARK = ABC.length - 1, DRAWN = 64 - ABC.length;
const letters = () => canvasTex(2048, 1024, x => {
  x.fillStyle = '#08080a';
  x.fillRect(0, 0, 2048, 512);
  x.fillStyle = '#fff';
  x.fillRect(0, 512, 2048, 512);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineJoin = 'round';
  x.lineWidth = 6;
  x.font = '800 114px "Sofia Sans Extra Condensed", sans-serif';
  for (let k = 0; k < 128; k++) {
    const lit = k > 63, i = k % 64, X = k % 16 * 128 + 64, Y = (k >> 4) * 128 + 64;
    if (i >= ABC.length) {
      draw(x, i - ABC.length, lit ? '#1a0508' : '#fff', lit ? '#fff' : '#08080a', 92, X, Y);
      continue;
    }
    // A neon letter is a tube round a dim face.
    x.fillStyle = lit ? '#1a0508' : '#6e6e6e';
    x.strokeStyle = '#fff';
    x.fillText(ABC[i], X, Y + 6);
    if (!lit)
      x.strokeText(ABC[i], X, Y + 6);
  }
}, false);
// Ground, ink and second colour of a board.
const COATS = [
  ['#e6e1d2', '#b3201a', '#1d1d20'], ['#c4201b', '#fff3df', '#ffcf3a'], ['#f3c02c', '#19191b', '#b8241c'], ['#1a4494', '#f4f7ff', '#f3c02c'],
  ['#0c6b40', '#f0fbe8', '#ffe07a'], ['#e4e5e1', '#183a86', '#cf3428'], ['#e2571b', '#fff5e4', '#38120a'], ['#cf2f70', '#fff2f6', '#3a0a20'],
  ['#131317', '#ffca55', '#c4201b'], ['#131317', '#7be4ff', '#cf2f70'], ['#4f2678', '#f3e4ff', '#f3c02c'], ['#0c8fa3', '#f0feff', '#0a2c3a'],
  ['#e7d5ad', '#54250f', '#b3201a'], ['#131317', '#ff6486', '#0c8fa3'], ['#7b1a1c', '#ffe3b0', '#19191b'], ['#dfe6ea', '#0b5a55', '#e2571b'],
];
const CARD = [256, 128], PICTURES = 64;
function board(x, i) {
  const [word, sub] = BOARDS[i], [back, ink, spot] = COATS[(i * 7 + (i >> 4)) % COATS.length], form = i % 6, face = i % 5 === 3 ? 2 : i % 3 ? 0 : 1;
  const on = c => x.fillStyle = x.strokeStyle = c;
  on(back);
  x.fillRect(0, 0, 256, 128);
  if (form === 0) {
    on(spot);
    x.lineWidth = 5;
    x.strokeRect(9, 9, 238, 110);
    on(ink);
    write(x, word, face, 58, 128, 52, 212);
    write(x, sub, 1, 18, 128, 98, 200);
  }
  else if (form === 1 || form === 4) {
    on(spot);
    if (form === 1)
      x.fillRect(0, 0, 92, 128);
    else
      x.fill(new Path2D(ring(48, 64, 42)));
    draw(x, (i * 5 + 1) % DRAWINGS.length, back, spot, form === 1 ? 70 : 54, form === 1 ? 46 : 48, 64);
    on(ink);
    write(x, word, face, 52, 174, 52, 146);
    write(x, sub, 1, 18, 174, 98, 140);
  }
  else if (form === 2 || form === 5) {
    const low = form === 5;
    on(spot);
    x.fillRect(0, low ? 92 : 0, 256, 36);
    on(back);
    write(x, sub, 1, 21, 128, low ? 110 : 18, 220);
    on(ink);
    write(x, word, face, 66, 128, low ? 47 : 82, 230);
  }
  else {
    on(spot);
    for (const s of [0, 214]) {
      x.beginPath();
      x.moveTo(s, 128);
      x.lineTo(s + 22, 0);
      x.lineTo(s + 42, 0);
      x.lineTo(s + 20, 128);
      x.fill();
    }
    on(ink);
    write(x, word, face, 60, 128, 54, 172);
    write(x, sub, 1, 20, 128, 102, 150);
  }
}
function picture(x, i) {
  const [back, ink, spot] = COATS[(i * 3 + (i >> 5) * 2) % COATS.length], k = i % DRAWINGS.length;
  x.fillStyle = back;
  x.fillRect(0, 0, 128, 128);
  if (i % 4 === 1) {
    x.fillStyle = spot;
    x.fill(new Path2D(ring(64, 64, 57)));
  }
  else if (i % 4 === 2) {
    x.strokeStyle = spot;
    x.lineWidth = 6;
    x.strokeRect(8, 8, 112, 112);
  }
  draw(x, k, i % 4 === 1 ? back : ink, i % 4 === 1 ? spot : back, 82, 64, 64);
}
// Eight columns of boards, below them the drawings, two in the place of one board. All are lit from within: the middle is brightest.
const cards = () => canvasTex(2048, 2048, x => {
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  for (let i = 0; i < 96 + PICTURES; i++) {
    const p = i - 96, wide = p < 0 ? CARD[0] : CARD[1];
    x.save();
    x.translate(p < 0 ? i % 8 * 256 : p % 16 * 128, p < 0 ? (i >> 3) * 128 : 1536 + (p >> 4) * 128);
    x.beginPath();
    x.rect(0, 0, wide, 128);
    x.clip();
    if (p < 0)
      board(x, i);
    else
      picture(x, p);
    const g = x.createRadialGradient(wide / 2, 60, 20, wide / 2, 64, wide * .66);
    g.addColorStop(0, 'rgba(255,255,255,.13)');
    g.addColorStop(.6, 'rgba(0,0,0,.04)');
    g.addColorStop(1, 'rgba(0,0,0,.42)');
    x.fillStyle = g;
    x.fillRect(0, 0, wide, 128);
    x.restore();
  }
}, false);

const ADVERTS = [
  ['MIZU', 'still water', '#c9e8ef', '#0b4f78'], ['HOTARU', 'headlamps', '#0d0e12', '#ffdf70'], ['GINGA', 'arcade league', '#3a1266', '#86f5bb'],
  ['KOMOREBI', 'skin care', '#e2ebd2', '#2c5836'], ['TANUKI', 'lucky curry', '#e0701a', '#2a0f04'], ['YOZORA', 'the new series', '#101a44', '#f3d59c'],
  ['KAMINARI', 'tyres', '#e9e6de', '#c41c1c'], ['SORANE', 'sound', '#0d5c63', '#ffd6bd'],
];
// The picture is twice as high as the one of the other cities, so its material shows half of it: see `repeat` in signMats().
const adverts = () => canvasTex(2048, 2048, x => {
  const first = adsTex();
  x.drawImage(first.image, 0, 0, 2048, 1024);
  first.dispose();
  ADVERTS.forEach(([a, b, back, ink], i) => {
    x.save();
    x.translate(i % 4 * 512, 1024 + (i >> 2) * 512);
    x.beginPath();
    x.rect(0, 0, 512, 512);
    x.clip();
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, back);
    g.addColorStop(1, new THREE.Color(back).offsetHSL(.03, 0, -.08).getStyle());
    x.fillStyle = g;
    x.fillRect(0, 0, 512, 512);
    x.fillStyle = x.strokeStyle = ink;
    if (i === 0) {
      x.fill(new Path2D('M256 40Q344 168 344 226A88 88 0 0 1 168 226Q168 168 256 40Z'));
      x.lineWidth = 6;
      for (const r of [120, 160, 200]) {
        x.beginPath();
        x.ellipse(256, 318, r, r * .13, 0, 0, 7);
        x.stroke();
      }
    }
    if (i === 1)
      for (const s of [-1, 1]) {
        const beam = x.createRadialGradient(256 + s * 96, 214, 8, 256 + s * 96, 214, 210);
        beam.addColorStop(0, '#fffbe8');
        beam.addColorStop(.16, ink);
        beam.addColorStop(1, 'rgba(255,210,90,0)');
        x.fillStyle = beam;
        x.fillRect(0, 0, 512, 400);
        x.fillStyle = back;
        x.fillRect(256 + s * 96 - 60, 150, 120, 18);
        x.fillStyle = ink;
      }
    if (i === 2)
      ['00100100', '00111100', '01111110', '11011011', '11111111', '01011010', '10000001'].forEach((row, r) =>
        [...row].forEach((q, c) => +q && x.fillRect(116 + c * 35, 64 + r * 35, 33, 33)));
    if (i === 3)
      for (let k = 0; k < 16; k++) {
        x.save();
        x.translate(256, 190);
        x.rotate(k * .3927);
        x.globalAlpha = k % 2 ? .45 : .9;
        x.beginPath();
        x.ellipse(0, k % 2 ? -124 : -96, 15, k % 2 ? 40 : 54, 0, 0, 7);
        x.fill();
        x.restore();
      }
    if (i === 4) {
      x.globalAlpha = .16;
      for (let k = 0; k < 18; k += 2) {
        x.beginPath();
        x.moveTo(256, 200);
        x.arc(256, 200, 420, k * .349, k * .349 + .349);
        x.fill();
      }
      x.globalAlpha = 1;
      draw(x, BOWL, ink, back, 260, 256, 190);
    }
    if (i === 5) {
      draw(x, MOON, ink, back, 190, 300, 130);
      x.fillStyle = '#070b20';
      [90, 140, 70, 180, 120, 60, 150, 110].forEach((h, k) => x.fillRect(k * 64, 350 - h, 60, h));
      x.fillStyle = ink;
      for (let k = 0; k < 40; k++)
        x.fillRect(k * 41 % 500 + 6, 346 - k * 29 % 100, 5, 8);
    }
    if (i === 6) {
      x.lineWidth = 34;
      x.beginPath();
      x.arc(256, 190, 128, 0, 7);
      x.stroke();
      draw(x, BOLT, ink, back, 190, 256, 190);
    }
    if (i === 7)
      draw(x, PHONES, ink, back, 270, 256, 190);
    x.fillStyle = ink;
    x.textAlign = 'center';
    x.textBaseline = 'alphabetic';
    x.font = `800 ${a.length > 6 ? 118 : 150}px "Sofia Sans Extra Condensed", sans-serif`;
    x.fillText(a, 256, 436);
    x.font = '600 44px "Sofia Sans", sans-serif';
    x.fillText(b, 256, 490);
    x.restore();
  });
});

export function signMats() {
  const lit = (map, k) => new THREE.MeshBasicMaterial({ vertexColors: true, map, color: new THREE.Color(k, k, k) });
  const ads = adverts();
  ads.repeat.set(1, .5);
  return { ads: lit(ads, 1.25), letters: lit(letters(), 2.2), cards: lit(cards(), 1.25) };
}

const letterAt = (k, lit, w = 1, h = 1) => {
  const u = (k % 16 + .5) / 16, v = 1 - ((k >> 4) + (lit ? 4 : 0) + .5) / 8;
  return [u - w / 32, v - h / 16, u + w / 32, v + h / 16];
};
const cardAt = k => {
  const [u, v, w] = k < 96 ? [k % 8 / 8, (k >> 3) / 16, 1 / 8] : [(k - 96) % 16 / 16, (12 + (k - 96 >> 4)) / 16, 1 / 16];
  return [u + .001, 1 - v - 1 / 16 + .001, u + w - .001, 1 - v - .001];
};
const LIGHT = [.002, .002, .003, .003];

const tones = new Map();
const tone = c => tones.get(c) || tones.set(c, new THREE.Color(c).toArray()).get(c);
// A plate w x h metres round a point, a: the way it looks, turned: its picture lies on the side, to be read downwards. There are
// thousands of them, so the corners go straight into the batch.
// fade: which end is darker, -1 the left one, 1 the right one.
function plate(b, x, y, z, a, w, h, [u0, v0, u1, v1], c, turned, fade = 0) {
  const k = b.p.length / 3, dx = Math.cos(a) * w / 2, dz = -Math.sin(a) * w / 2, n = [Math.sin(a), 0, Math.cos(a)], t = tone(c), dim = t.map(v => v * .4);
  b.p.push(x - dx, y + h / 2, z - dz, x + dx, y + h / 2, z + dz, x - dx, y - h / 2, z - dz, x + dx, y - h / 2, z + dz);
  b.n.push(...n, ...n, ...n, ...n);
  const l = fade < 0 ? dim : t, r = fade > 0 ? dim : t;
  b.c.push(...l, ...r, ...l, ...r);
  b.u.push(...turned ? [u0, v0, u0, v1, u1, v0, u1, v1] : [u0, v1, u1, v1, u0, v0, u1, v0]);
  b.i.push(k, k + 2, k + 1, k + 2, k + 3, k + 1);
}

// Irons and cables are thin and there are thousands of them: no ends, and a cable has three sides.
const ROD = new THREE.CylinderGeometry(.707, .707, 1, 4, 1, true).rotateY(Math.PI / 4).translate(0, .5, 0);
const WIRE = new THREE.CylinderGeometry(.58, .58, 1, 3, 1, true).translate(0, .5, 0);
const SLEEVE = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, .5, 0), FLAT = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0);
const UP = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion();
function bar(b, p, q, r, c, g = ROD) {
  const a = new THREE.Vector3(...p), d = new THREE.Vector3(...q).sub(a), l = d.length();
  b.add(g, new THREE.Matrix4().compose(a, turn.setFromUnitVectors(UP, d.normalize()), new THREE.Vector3(r, l, r)), c);
}

export const HUE = ['#ff3b6b', '#38d9ff', '#ffb02e', '#5dff8f', '#ff6a2b', '#b07bff', '#b9c4e8', '#ff4fd0'];
// Plastic in front of white tubes instead of neon, in the same order.
const PLASTIC = ['#dc2a26', '#3b98cc', '#efa226', '#2b9a5e', '#e25a20', '#c4b290', '#aab4c2', '#cc4682'];
const DISC = new THREE.CircleGeometry(1, 16), RIM = new THREE.CylinderGeometry(1, 1, 1, 16).rotateZ(Math.PI / 2);
const BODY = ['#121316', '#121316', '#23262b', '#8b8d8c', '#5c1a18'];
// How far apart two signs with the same word, drawing or advertisement hang at least, as long as there are others. In metres.
const SIGHT = 170;

// Hangs signs on the houses of E. e: a street side from edgesOf(), spot: [x, , z] in the middle of the sign, luck: 0..1, decides how it
// looks; signs have dice of their own, so the plan of the city does not depend on them.
export function hangers({ bt, block, dist, tr, W }) {
  const hung = new Map();
  // The box behind a glowing face throws the shadow of both.
  for (const b of [bt('letters'), bt('cards')]) {
    const mesh = b.mesh.bind(b);
    b.mesh = material => mesh(material, false);
  }
  const fresh = (kind, n, luck, x, z, sight = SIGHT) => {
    let best = 0, far = -1;
    for (let i = 0, k = Math.floor(luck * n); i < n && far < sight; i++, k = (k + 1) % n) {
      const d = (hung.get(kind + k) || []).reduce((s, p) => Math.min(s, Math.hypot(p[0] - x, p[1] - z)), 1e6);
      if (d > far)
        [best, far] = [k, d];
    }
    hung.set(kind + best, [...hung.get(kind + best) || [], [x, z]]);
    return best;
  };
  const close = (x, z) => dist(x, z)[0] < W + 24;
  // Thin irons and cables are seen only beside the road and not high above it.
  const thin = (x, y, z) => close(x, z) && y < tr.Y[dist(x, z)[1]] + 8;
  const cardOf = (drawn, luck, x, z, sight) => cardAt(drawn ? 96 + fresh('drawing', PICTURES, luck, x, z, sight) : fresh('board', 96, luck, x, z, sight));
  const advert = (x, z, luck) => fresh('advert', 16, luck, x, z);

  // Arms from the wall, stays above them and the cable that feeds the sign. out: metres from the wall to its near edge.
  function carry(e, [x, , z], up, high, out, wide, top) {
    const near = thin(x, up, z), far = out + wide / 2, arm = Math.max(.2, out), iron = bt('iron');
    // o metres from the middle of the sign to the wall, y high, a metres along the wall.
    const at = (o, y, a = 0) => [x - e.nx * o + e.tx * a, y, z - e.nz * o + e.tz * a];
    for (const q of near && high > 7 ? [.1, .5, .9] : [.14, .86]) {
      const y = up + high * q;
      bar(iron, at(far + .05, y), at(far - arm - .05, y), .11, '#3a3d40', WIRE);
      if (near && out > .5) {
        iron.add(FLAT, M(...at(far - .05, y - .3), e.ry, .3, .7, 1), '#4a4e52');
        bar(iron, at(far - .04, y - .5), at(far - arm * .8, y), .055, '#3a3d40', WIRE);
      }
    }
    if (!near)
      return;
    const roof = Math.min(up + high + out + wide * .6, top - .1), low = up + high * .3, side = high % 1 < .5 ? -.16 : .16;
    if (roof > up + high + .3)
      for (const a of [-.35, .35])
        bar(iron, at(wide * -.3, up + high), at(far - .02, roof, a), .028, '#5a5e62', WIRE);
    const cable = k => at(wide / 2 + (out - .1) * k / 3, low - Math.sin(k / 3 * Math.PI) * .45 - k * .13, side * k * 4 / 3);
    for (let k = 0; k < 3; k++)
      bar(iron, cable(k), cable(k + 1), .03, '#17181a', WIRE);
    block('metalwall', ...at(far - .1, low - .75, side * 4), e.ry, .34, .46, .2, '#8f9290');
  }

  // Body of a sign that stands out from the wall and puts plates on both its sides.
  function body(e, [x, , z], up, high, thick, wide, c) {
    block('plain', x, up - .08, z, e.ry, thick, high + .16, wide + .16, c);
    const hand = e.tz * e.nx - e.tx * e.nz, i = dist(x, z)[1], front = e.tx * tr.TX[i] + e.tz * tr.TZ[i] < 0 ? 1 : -1;
    // face: 1 only the side that drivers see ahead of them, -1 only the one that is seen in the mirror, 0 both.
    return (kind, part, y, w, h, col, o = 0, lift = .012, turned = false, fade = false, face = 0) => {
      for (const s of face ? [front * face] : [-1, 1]) {
        const q = thick / 2 + lift;
        plate(bt(kind), x + e.tx * s * q + e.nx * o, y, z + e.tz * s * q + e.nz * o, Math.atan2(e.tx * s, e.tz * s), w, h, part, col, turned, fade ? Math.sign(o * s * hand) : 0);
      }
    };
  }

  // A word from top to bottom, with a drawing above it or a small board below. out: metres from the wall to its middle.
  function upright(e, spot, up, high, wide, out, top, luck, hue, side) {
    const r = seeded(Math.floor(luck * 1e6)), [x, , z] = spot, lit = r() < .42, thick = .26 + r() * .22;
    const word = WORDS[fresh('word', WORDS.length, luck, x, z, side ? 60 : SIGHT)];
    const put = body(e, spot, up, high, thick, wide, lit ? BODY[Math.floor(r() * BODY.length)] : BODY[0]);
    let [y0, y1] = [up + .1, up + high - .1];
    if (!lit)
      put('letters', letterAt(DARK, false), up + high / 2, wide, high, hue);
    const paints = lit ? PLASTIC : HUE, first = HUE.indexOf(hue), colour = paints[first], second = paints[(first + 2 + Math.floor(r() * 4)) % HUE.length];
    const fine = close(x, z), edges = (y, h, col, w, face) => {
      const side = (wide - .08 - w) / 2;
      for (const s of [-1, 1])
        put('letters', LIGHT, y, side, h, col, s * (w + side) / 2, .02, false, true, face);
    };
    // One pane of a box with light inside: brightest in its middle, where a letter w metres wide may stand.
    const pane = (y, h, col, part = LIGHT, w = wide * .5, turned = false) => {
      put('letters', part, y, w, h - .045, col, 0, .02, turned);
      if (fine)
        edges(y, h - .045, col, w, 1);
    };
    if (high > 5.5 && r() < .5) {
      const drawing = ABC.length + Math.floor(r() * DRAWN);
      if (lit)
        pane(y1 - wide / 2 + .02, wide, second, letterAt(drawing, true, .8, 1), wide * .8);
      else
        put('letters', letterAt(drawing, false), y1 - wide / 2 + .1, wide, wide, second, 0, .03);
      y1 -= wide;
    }
    if (high > 7 && r() < .45) {
      put('cards', cardOf(false, r(), x, z, 60), y0 + wide / 4 - .02, wide * .94, wide * .47, '#ffffff', 0, .03);
      y0 += wide * .5;
    }
    const n = word.length, lies = n > 4 && r() < .3;
    // Size of a letter's cell; the letter fills two thirds of its height and half of its width.
    const size = lies ? Math.min((y1 - y0) / n / .52, wide * 1.2) : Math.min((y1 - y0) / n * 1.2, wide * 1.25);
    const step = lies ? size * .52 : Math.min((y1 - y0) / n, size * .95), from = (y0 + y1 + step * (n - 1)) / 2;
    const w = Math.min(size * (lit ? lies ? .76 : .62 : 1), wide * (lit ? .84 : .96)), h = Math.min(size, step);
    for (let i = 0; i < n; i++) {
      const part = letterAt(ABC.indexOf(word[i]), lit, ...lies ? [h / size, w / size] : [w / size, h / size]);
      if (lit)
        pane(from - step * i, h, colour, part, w, lies);
      else if (word[i] !== ' ')
        put('letters', part, from - step * i, w, h, colour, 0, .025, lies);
    }
    if (lit) {
      // Empty panes above and below the word. Where nobody looks closely, the edges are one piece.
      for (const [a, b] of [[from + step / 2, y1], [y0, from - step * (n - .5)]])
        if (b - a > .1)
          pane((a + b) / 2, b - a, colour, LIGHT, w);
      edges((y0 + y1) / 2, y1 - y0, colour, w, fine ? -1 : 0);
    }
    if (!lit || r() < .12) {
      // Tubes along the edge.
      const c = lit ? HUE[first] : hue;
      for (const s of [-1, 1]) {
        put('letters', LIGHT, up + high / 2, .055, high - .1, c, s * (wide / 2 - .06), .06);
        put('letters', LIGHT, up + high / 2 + s * (high / 2 - .06), wide - .1, .055, c, 0, .06);
      }
    }
    if (!side)
      carry(e, spot, up, high, out - wide / 2, wide, top);
  }

  // The tenants of a house: boards one above the other in a frame. Some are dark, for the rooms are empty. Returns its height.
  function stack(H, e, t, y, n, luck) {
    const r = seeded(Math.floor(luck * 1e6)), wide = 1.35 + r() * .75, out = .4 + wide / 2, spot = H.at(e, t, out, 0), [x, , z] = spot;
    let up = y;
    for (let k = 0; k < n; k++) {
      const drawn = r() < .42, high = wide * (drawn ? 1 : .5), dark = r() < .16;
      if (up + high > H.top - .4)
        break;
      const put = body(e, spot, up + .08, high - .16, .2 + (k % 2) * .05, wide - .16, '#17181b');
      if (!dark)
        put('cards', cardOf(drawn, r(), x, z), up + high / 2, wide - .1, high - .1, '#ffffff');
      up += high + .05;
    }
    for (const o of [-1, 1]) {
      const px = x + e.nx * o * (wide / 2 + .03), pz = z + e.nz * o * (wide / 2 + .03);
      bar(bt('iron'), [px, y - .2, pz], [px, up + .15, pz], .1, '#4a4e52');
    }
    block('iron', x, up + .12, z, e.ry, .42, .06, wide + .3, '#3a3d40');
    carry(e, spot, y, up - y, out - wide / 2, wide, H.top);
    return up - y;
  }

  // A box on the wall. room: metres that it may take beside t, flat: it hangs on the parapet of a balcony.
  function box(H, e, t, y, room, luck, flat) {
    const r = seeded(Math.floor(luck * 1e6)), drawn = !flat && r() < .36, deep = flat ? .12 : .14 + r() * r() * .5;
    const share = drawn ? 1 : 2, high = Math.min(room / share, flat ? .86 : drawn ? 1 + r() * .7 : .7 + r() * r() * 1.1), wide = high * share;
    const slide = (r() - .5) * Math.max(0, room - wide), up = flat ? y + .08 : y + r() * .5, n = deep / 2 + .012;
    const [x, , z] = H.at(e, t + slide / e.l, (flat ? H.deep : 0) + deep / 2 + .05, 0);
    block('plain', x, up - .06, z, e.ry, wide + .12, high + .12, deep, BODY[Math.floor(r() * BODY.length)]);
    plate(bt('cards'), x + e.nx * n, up + high / 2, z + e.nz * n, e.ry, wide, high, cardOf(drawn, r(), x, z), '#ffffff');
    if (flat || !thin(x, up, z))
      return;
    // Irons above it and a pipe with the cable to the next floor.
    for (const s of [-.36, .36])
      block('iron', x + e.tx * wide * s - e.nx * .04, up + high + .05, z + e.tz * wide * s - e.nz * .04, e.ry, .06, .16, deep, '#4a4e52');
    const [px, , pz] = H.at(e, t + (slide + wide / 2 + .16) / e.l, .05, 0);
    bar(bt('iron'), [px, up - .9, pz], [px, up - .9 + H.s.floor * .8, pz], .05, '#6c7072', WIRE);
  }

  // A round plate with a drawing on an arm across the pavement.
  function round(H, e, t, y, luck) {
    const r = seeded(Math.floor(luck * 1e6)), R = .5 + r() * .32, out = .5 + R, [x, , z] = H.at(e, t, out, 0);
    const [u0, v0, u1, v1] = cardOf(true, r(), x, z), g = DISC.clone(), u = g.attributes.uv;
    for (let i = 0; i < u.count; i++)
      u.setXY(i, u0 + (u1 - u0) * (.03 + .94 * u.getX(i)), v0 + (v1 - v0) * (.03 + .94 * u.getY(i)));
    bt('iron').add(RIM, M(x, y, z, e.ry, .26, R + .06, R + .06), '#2b2e31');
    for (const s of [-1, 1])
      bt('cards').add(g, M(x + e.tx * s * .14, y, z + e.tz * s * .14, Math.atan2(e.tx * s, e.tz * s), R), '#ffffff');
    bar(bt('iron'), H.at(e, t, 0, y + R + .06), H.at(e, t, out + .05, y + R + .06), .07, '#3a3d40');
    bar(bt('iron'), H.at(e, t, .02, y + R + .6), H.at(e, t, out, y + R + .06), .03, '#3a3d40', WIRE);
  }
  // What hangs on a power pole: bands of print round it and a small board on two arms. y: its foot, a: the way it looks.
  function pole(x, y, z, a, luck) {
    const r = seeded(Math.floor(luck * 1e6)), b = bt('cards'), dim = '#6f6f6f';
    for (const [k, up] of [6.1, 6.72, 8.1].entries()) {
      const [u0, v0, u1, v1] = cardOf(false, r(), x, z), R = .203 - up * .0035, way = a + k * 2.2 + r();
      const g = new THREE.CylinderGeometry(R + .002, R + .006, .58, 10, 1, true), u = g.attributes.uv;
      for (let i = 0; i < u.count; i++)
        u.setXY(i, u0 + (u1 - u0) * u.getX(i), v0 + (v1 - v0) * u.getY(i));
      b.add(g, M(x, y + up, z, way), dim);
      // The steel straps are the ends of a sleeve behind the print.
      bt('iron').add(SLEEVE, M(x, y + up - .33, z, way, R, .66, R), '#8d9294');
    }
    const c = Math.cos(a), s = Math.sin(a), side = r() < .5 ? -1 : 1, [px, pz] = [x + c * side * .62, z - s * side * .62];
    block('plain', px, y + 7.18, pz, a, .74, .74, .05, '#c9c7c0');
    for (const q of [0, Math.PI])
      plate(b, px + Math.sin(a + q) * .03, y + 7.55, pz + Math.cos(a + q) * .03, a + q, .68, .68, cardOf(true, r(), x, z), dim);
    for (const h of [7.26, 7.86])
      bar(bt('iron'), [x, y + h, z], [px, y + h, pz], .04, '#5a5f62');
  }
  return { upright, stack, box, round, advert, pole };
}

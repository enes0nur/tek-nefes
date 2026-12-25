import { smooth } from '../core/rng';
import { CHAPTER_TWO } from './chapter2';
import type { LevelDef, PersonDef } from './types';

const wave = (x: number, z: number) => Math.sin(x * 0.07 + z * 0.03) * 0.5 + Math.sin(z * 0.09 - x * 0.04) * 0.5;
const civil = (shirt: number, pants: number, extra: { hat?: number; hair?: number; bag?: number; skirt?: boolean } = {}) =>
  ({ kind: 'civil', shirt, pants, ...extra }) as const;

const depo: LevelDef = {
  id: 'depo',
  name: 'Sabah nöbeti',
  place: 'Eski depo',
  brief: 'Kaçakçılar terk edilmiş depoya yerleşti. Dört gözcü sabah sisinde nöbet tutuyor ve kimse senin çatıda olduğunu bilmiyor.',
  goal: 'Dört gözcüyü etkisiz hâle getir.',
  tip: 'Rüzgâr yok. Dürbündeki mesafeyi oku, aynı sayılı çizgiyi hedefe koy.',
  range: [60, 175],
  wind: { speed: 0, deg: 90, gust: 0 },
  perch: { y: 14, color: 0xb9b2a4, tex: 'concrete' },
  sky: { top: 0x4d8fc4, mid: 0x9cc9dc, low: 0xf6dfb8, cloud: 0xfff6e6, cloudAmount: 0.55, sun: 0xfff0c0 },
  ridge: { colors: [0x9db9c2, 0x86a7a4], height: 120 },
  fog: { color: 0xd5dfd2, near: 120, far: 620 },
  light: { sun: 0xffe2b0, sunInt: 2.6, sky: 0xbfdcf0, ground: 0x7d7a5c, hemiInt: 1.5, dir: [-0.65, 0.6, 0.45] },
  tint: 0xffffff,
  mags: 4,
  ground: (x, z) => {
    const out = Math.max(smooth(60, 150, Math.abs(x)), smooth(-200, -300, z));
    return wave(x, z) * out * 3 + out * 14;
  },
  groundTex: 'grass',
  groundColor: (x, z) => (Math.abs(x + 2) < 5 + Math.sin(z * 0.1) && z > -190 ? 0xb39a6e : (Math.sin(x * 0.11) + Math.sin(z * 0.13)) > 0.7 ? 0x8fae58 : 0x7ba04f),
  build(b) {
    b.geo.box('asphalt', 2, -0.3, -118, 74, 0.36, 122, 0x8d918d);
    b.building({ x: -25, z: -112, w: 24, d: 18, h: 7.5, tex: 'metal', color: 0x6f9aa0, roof: 'gable-x', roofTex: 'metal', roofColor: 0xb5553c, floors: 1, cols: 5 });
    b.building({ x: 27, z: -142, w: 18, d: 26, h: 6.5, tex: 'brick', color: 0xb8694c, roof: 'gable-z', roofTex: 'tiles', roofColor: 0x7c8a93, floors: 1, cols: 4 });
    b.building({ x: -7, z: -178, w: 16, d: 10, h: 5, tex: 'concrete', color: 0xd9cba6, cols: 4 });
    b.building({ x: 24, z: -78, w: 9, d: 8, h: 3.6, tex: 'plaster', color: 0xe9d9b0, roof: 'gable-x', roofColor: 0xa8543a });
    b.waterTank(-40, -160, 9);
    b.tower(12, -86, 7);
    b.truck(-14, -80, 0x4f7d86);
    b.truck(12, -150, 0x9b6b3e);
    b.crate(-3, -92); b.crate(-1.6, -92.2); b.crate(-2.4, -92.1, 1.1, 0xc79a60, 1.3);
    b.crate(16, -118, 1.5); b.crate(17.7, -118.4); b.crate(5, -133, 1.4);
    b.sandbags(-9, -58, 3.4); b.sandbags(2, -106, 3); b.sandbags(-13, -139, 3.4);
    for (const [x, z] of [[19, -96], [20, -97], [-12, -104], [31, -118], [30, -119.2]]) b.barrel(x, z);
    b.fence(-39, -56, 14, -56); b.fence(-39, -56, -39, -148); b.fence(40, -62, 40, -178);
    b.flag(5, -172, 9, 0xd8412f);
    b.lamp(-8, -118); b.lamp(14, -104);
    b.scatter(70, [-150, 150, -330, -30], (x, z) => Math.abs(x) > 46 || z < -192, (x, z, r) => b.tree(x, z, 1.1 + r * 0.9, r > 0.5 ? 0x5f9a45 : 0x7fae4a));
  },
  people: [
    { role: 'guard', target: true, path: [[-7, -62]], face: 20 },
    { role: 'guard', target: true, path: [[12, -86]], y: 7, face: -30 },
    { role: 'guard', target: true, path: [[-4, -127]], face: 60 },
    { role: 'guard', target: true, path: [[-7, -174.6]], y: 5, face: 10 },
  ],
};

const liman: LevelDef = {
  id: 'liman',
  name: 'Vardiya değişimi',
  place: 'Yük limanı',
  brief: 'Silah sevkiyatı rıhtımda bekliyor. Muhafızlar sürekli hareket hâlinde. Durdukları anı kolla ya da önlerine nişan al.',
  goal: 'Altı devriyeyi etkisiz hâle getir.',
  tip: 'Yürüyenin bir gövde önüne nişan al. Konteyner, ahşap ve branda kurşun geçirir; beton, taş ve kum torbası geçirmez.',
  range: [90, 185],
  wind: { speed: 2, deg: 90, gust: 0.2 },
  perch: { y: 19, color: 0xd6a03a, tex: 'metal' },
  sky: { top: 0x2f7fb8, mid: 0x7cc0d8, low: 0xdff0e6, cloud: 0xffffff, cloudAmount: 0.62, sun: 0xffffff },
  ridge: { colors: [0x8fb6c4, 0x6f9fae], height: 90 },
  fog: { color: 0xcfe6e6, near: 180, far: 800 },
  light: { sun: 0xfff4dc, sunInt: 2.7, sky: 0xcbe8f5, ground: 0x8a8a7a, hemiInt: 1.55, dir: [0.5, 0.75, 0.45] },
  tint: 0xffffff,
  mags: 5,
  ground: (x, z) => (x > 17 ? -5 : 0) + smooth(80, 170, -x) * 26 + (x < 17 ? smooth(-215, -300, z) * 14 * smooth(17, -20, x) : 0),
  groundTex: 'asphalt',
  groundColor: (x, z) => (x < -64 || z < -214 ? 0x86a05c : (Math.floor(x / 9) + Math.floor(z / 9)) % 2 ? 0xa9aaa2 : 0xb3b3aa),
  build(b) {
    b.water(17.4, 900, -1000, 200, -2.2, 0x1f6d86);
    b.solid('concrete', 16.6, -5, -110, 1.8, 5.3, 240, 0xd8d2bf);
    const C = [0xc8492f, 0x2f7fa3, 0xe0a63a, 0x4d8f5c, 0xd9d3c0, 0x8e4a63];
    let i = 0;
    const row = (z: number, xs: number[], stack: number[]) => xs.forEach((x, k) => {
      b.container(x, z, C[i++ % C.length]);
      if (stack.includes(k)) b.container(x + 0.4, z, C[(i + 2) % C.length], 2.6);
    });
    row(-80, [-46, -33, -20], [0]);
    row(-104, [-46, -33, -20], [0]);
    row(-130, [-46, -33, -20], [0]);
    row(-133, [-46, -33, -20], [0]);
    row(-162, [-46, -33, -20], [0, 1]);
    row(-186, [-46, -33, -20], [1]);
    // Gemi
    b.solid('gun', 31, -5, -140, 12, 9, 84, 0xb23f33);
    b.geo.box('gun', 31, 2.4, -140, 12.3, 1.7, 84.3, 0x26353f);
    b.geo.box('wood', 31, 4, -140, 11.6, 0.06, 83.6, 0xb99870);
    for (const s of [-5.9, 5.9]) b.geo.box('gun', 31 + s, 4.6, -140, 0.1, 0.12, 84, 0xf0ece0);
    b.building({ x: 31, z: -172, w: 9, d: 10, h: 9, y: 4, color: 0xf2eee2, tex: 'plaster', floors: 3, cols: 4, door: 1, trim: 0xd9d3c0 });
    b.geo.cylinder('gun', 31, 13, -173, 1.4, 4, 0xc8492f, 10);
    b.container(31, -128, 0x2f7fa3, 4, false); b.container(28.6, -112, 0xe0a63a, 4, false);
    b.flag(31, -101, 7, 0xe0a63a, 4);
    // Vinçler
    for (const z of [-88, -150]) {
      for (const x of [-1, 14]) for (const d of [-4, 4]) b.solid('gun', x, 0, z + d, 0.9, 17, 0.9, 0xe0a63a);
      for (const d of [-4, 4]) b.solid('gun', 8, 17, z + d, 34, 1.4, 1, 0xe0a63a);
      b.solid('gun', 6, 15.4, z, 5, 3, 6, 0xd9d3c0);
      b.geo.box('gun', 24, 10, z, 0.14, 7, 0.14, 0x3a3f42);
    }
    b.crate(2, -112); b.crate(3.4, -112.3); b.crate(-7, -146, 1.5); b.crate(11, -172, 1.4); b.crate(-6, -92);
    b.sandbags(5, -168, 3.2); b.truck(-7, -118, 0x2f7fa3, false); b.barrel(12.5, -98); b.barrel(13.4, -99, 0x2f7fa3);
    b.lamp(-10, -72, 7); b.lamp(-10, -152, 7);
    b.building({ x: -72, z: -120, w: 16, d: 60, h: 11, tex: 'brick', color: 0xb8694c, roof: 'gable-z', roofTex: 'metal', roofColor: 0x5f7f8a });
    b.scatter(34, [-170, -84, -300, -40], () => true, (x, z, r) => b.pine(x, z, 1.4 + r, 0x4f7f5c));
  },
  people: [
    { role: 'guard', target: true, path: [[7, -100], [7, -140]], wait: 2.5 },
    { role: 'guard', target: true, path: [[10, -184], [10, -146]], wait: 2 },
    { role: 'guard', target: true, path: [[-44, -94], [-12, -94]], wait: 2.5 },
    { role: 'guard', target: true, path: [[34.5, -110], [34.5, -158]], y: 4, wait: 3 },
    { role: 'guard', target: true, path: [[-51, -120], [-14, -120]], wait: 1.5 },
    { role: 'guard', target: true, path: [[-24.5, -133], [-15.6, -133]], y: 2.6, wait: 3.5, speed: 0.9 },
  ],
};

const vadi: LevelDef = {
  id: 'vadi',
  name: 'Kuru rüzgâr',
  place: 'Türbin vadisi',
  brief: 'Kamp vadinin öbür ucunda, rüzgâr ise hiç dinmiyor. Bayrakları ve türbinleri izle, merminin nereye kayacağını onlar söyler.',
  goal: 'Kamptaki beş nöbetçiyi etkisiz hâle getir.',
  tip: 'Rüzgâr soldan sağa eserse sola nişan al. 7 m/sn rüzgâr 300 m’de yaklaşık 2 çizgi kaydırır.',
  range: [190, 310],
  wind: { speed: 7, deg: 90, gust: 0.3 },
  perch: { y: 26, color: 0xc58f63, tex: 'rock' },
  sky: { top: 0x3f86b0, mid: 0xa9cfc9, low: 0xf8d49a, cloud: 0xfff0d6, cloudAmount: 0.42, sun: 0xfff4c8 },
  ridge: { colors: [0xc79a86, 0xb5806a], height: 170 },
  fog: { color: 0xeccfa2, near: 230, far: 900 },
  light: { sun: 0xffdf9e, sunInt: 2.9, sky: 0xd6e2dc, ground: 0xa0714a, hemiInt: 1.35, dir: [-0.7, 0.55, 0.3] },
  tint: 0xffffff,
  mags: 5,
  ground: (x, z) => {
    const side = smooth(62, 150, Math.abs(x + Math.sin(z * 0.02) * 12));
    const back = smooth(-345, -440, z);
    const step = (v: number) => Math.floor(v / 5) * 5 * 0.7 + v * 0.3;
    return step(side * 46 + back * 40) + wave(x, z) * 0.6 * smooth(44, 70, Math.abs(x));
  },
  groundTex: 'sand',
  groundColor: (x, z, h) => (h > 6 ? ((Math.floor(h / 5) % 2) ? 0xc98255 : 0xd9986a) : Math.abs(x - Math.sin(z * 0.025) * 16) < 6 ? 0xd2ac75 : 0xe6bd80),
  build(b) {
    b.tent(-26, -222, 7, 8, 0xb9bd8c); b.tent(-14, -236, 6, 7, 0xd9cfa8); b.tent(20, -262, 7, 8, 0xb9bd8c); b.tent(32, -246, 6, 7, 0xd38a5c);
    b.tower(-32, -272, 8, 0x9a7048, 0xb5553c);
    b.building({ x: 6, z: -318, w: 15, d: 9, h: 4.6, color: 0xe5c896, cols: 4, shutters: 0x3f8a8c, trim: 0xf0dfba });
    b.sandbags(-2, -206, 4); b.sandbags(14, -238, 3.4); b.sandbags(-20, -286, 4); b.sandbags(26, -290, 3.6); b.sandbags(-36, -240, 3);
    b.truck(4, -252, 0xb58a52); b.truck(-4, -296, 0x7d8a5a);
    b.crate(9, -228, 1.4); b.crate(10.6, -228.4); b.crate(-9, -262, 1.5); b.crate(30, -272); b.crate(-20, -252);
    for (const [x, z] of [[-10, -252], [-11, -253], [18, -284], [36, -262]]) b.barrel(x, z);
    b.flag(-6, -214, 8, 0xd8412f); b.flag(24, -300, 9, 0xd8412f); b.flag(40, -180, 7, 0xe9e2cf);
    b.turbine(-62, -300, 30); b.turbine(58, -350, 32); b.turbine(74, -230, 28); b.turbine(-78, -190, 27);
    b.solid('gun', 40, b.h(40, -312), -312, 0.6, 22, 0.6, 0xd8503a);
    b.scatter(26, [-70, 70, -330, -60], (x, z) => z > -196 || Math.abs(x) > 46, (x, z, r) => b.rock(x, z, 0.8 + r * 1.6, 0xcf9066));
    b.scatter(30, [-60, 60, -340, -70], (x, z) => z > -196 || Math.abs(x) > 44, (x, z) => {
      const y = b.h(x, z);
      b.geo.box('leaf', x, y, z, 0.5, 2.3, 0.5, 0x6f9a5a); b.geo.box('leaf', x + 0.6, y + 0.9, z, 0.8, 0.35, 0.35, 0x6f9a5a); b.geo.box('leaf', x + 0.85, y + 0.9, z, 0.35, 1, 0.35, 0x6f9a5a);
    });
  },
  people: [
    { role: 'guard', target: true, path: [[0, -208.6]], face: 15 },
    { role: 'guard', target: true, path: [[-32, -272]], y: 8, face: 25 },
    { role: 'guard', target: true, path: [[-4, -240], [-4, -270], [12, -270]], wait: 3 },
    { role: 'guard', target: true, path: [[6, -315]], y: 4.6, face: -10 },
    { role: 'heavy', target: true, path: [[14, -276], [24, -280]], wait: 5, speed: 0.9 },
  ],
};

const pazar: LevelDef = {
  id: 'pazar',
  name: 'Pazar günü',
  place: 'Kasaba meydanı',
  brief: 'Tüccar kalabalığın içinde. Beyaz ceket, kırmızı şapka ve siyah çanta: üçü bir arada olan kişi odur. Benzerleri var, acele etme.',
  goal: 'Tüccarı bul ve kaçmadan etkisiz hâle getir.',
  tip: 'Bir sivili vurursan görev biter. Iskalarsan tüccar sol arkadaki sokağa kaçar.',
  range: [90, 170],
  wind: { speed: 3, deg: 270, gust: 0.25 },
  perch: { y: 17, color: 0xc2603f, tex: 'tiles' },
  sky: { top: 0x2f86c4, mid: 0x86cbe6, low: 0xe8f4ea, cloud: 0xffffff, cloudAmount: 0.5, sun: 0xffffff },
  ridge: { colors: [0x93bccb, 0x7aa58c], height: 130 },
  fog: { color: 0xd8ecec, near: 200, far: 850 },
  light: { sun: 0xfff1d2, sunInt: 2.8, sky: 0xd2ecfa, ground: 0xa08a68, hemiInt: 1.55, dir: [-0.45, 0.8, 0.5] },
  tint: 0xffffff,
  mags: 2,
  ground: (x, z) => Math.max(smooth(75, 160, Math.abs(x)), smooth(-215, -300, z)) * 26,
  groundTex: 'paving',
  groundColor: (x, z, h) => (h > 0.6 ? 0x8fb05c : Math.hypot(x, z + 128) < 15 ? 0xe9cfa6 : 0xd8c4a0),
  build(b) {
    const S = [0x3f7fa3, 0x3f8a6c, 0xa3513f, 0x5d6f8a];
    const W = [0xf0e2c0, 0xe9b98a, 0xe8a58c, 0xf4efe0, 0xc9d6c4, 0xf0d28a];
    let i = 0;
    const house = (x: number, z: number, w: number, d: number, h: number, gable: 'gable-x' | 'gable-z' | 'flat' = 'gable-x') => {
      b.building({ x, z, w, d, h, color: W[i % W.length], shutters: S[i % S.length], roof: gable, roofColor: 0xb8593c }); i++;
    };
    house(-46, -92, 14, 14, 9, 'gable-z'); house(-47, -110, 13, 15, 11, 'gable-z'); house(-46, -129, 14, 15, 8, 'gable-z'); house(-47, -148, 13, 14, 10, 'gable-z');
    house(46, -90, 14, 14, 10, 'gable-z'); house(47, -108, 14, 16, 8, 'gable-z'); house(46, -127, 13, 15, 11, 'gable-z'); house(47, -146, 14, 15, 9, 'gable-z'); house(46, -164, 14, 14, 10, 'gable-z');
    house(-14, -184, 15, 12, 10); house(3, -185, 14, 12, 8); house(19, -184, 14, 12, 11); house(36, -186, 14, 12, 9);
    house(-38, -186, 14, 12, 9);
    house(-60, -205, 16, 12, 12); house(10, -208, 18, 12, 13); house(60, -204, 16, 14, 11);
    // Saat kulesi
    b.solid('brick', 28, 0, -170, 6, 19, 6, 0xdca070);
    b.geo.box('plain', 28, 13.6, -166.95, 3, 3, 0.2, 0xf6f0dc, { ao: 1 }); b.geo.box('plain', 28, 15, -166.8, 0.2, 1.2, 0.1, 0x2b2f3a); b.geo.box('plain', 28.4, 15, -166.8, 0.9, 0.2, 0.1, 0x2b2f3a);
    b.geo.cylinder('tiles', 28, 19, -170, 4.6, 5, 0xb8593c, 4, 0.02);
    // Çeşme
    b.geo.cylinder('concrete', 0, 0, -128, 4, 0.8, 0xe2dccb, 12); b.geo.cylinder('plain', 0, 0.62, -128, 3.5, 0.24, 0x4fa3bd, 12);
    b.geo.cylinder('concrete', 0, 0, -128, 0.7, 2.6, 0xe2dccb, 8); b.geo.cylinder('concrete', 0, 2.4, -128, 1.7, 0.3, 0xe2dccb, 10);
    b.collide(0, 0, -128, 7, 0.8, 7); b.collide(0, 0, -128, 1.4, 2.7, 1.4);
    const fruit = [0xe0702f, 0xd8412f, 0xe8c23f, 0x79a83f];
    const cloth = [0xd8553f, 0x3f8fa8, 0xe0a63a, 0x5f9a5c];
    [[-24, -100], [-14, -100], [14, -101], [24, -101], [-24, -146], [-14, -146], [14, -148], [24, -148]].forEach(([x, z], k) => b.stall(x, z, cloth[k % 4], fruit.slice(k % 4).concat(fruit)));
    b.crate(-29, -101, 0.9); b.crate(29, -149, 0.9); b.crate(-29, -147, 0.9);
    for (const [x, z] of [[-33, -120], [33, -118], [-33, -96], [33, -138]]) b.palm(x, z, 1.1);
    for (const [x, z] of [[-9, -112], [9, -112], [-9, -160], [9, -160]]) b.lamp(x, z);
    b.flag(0, -170, 9, 0xd8412f); b.flag(28, -170, 7, 0xd8412f, 23.5);
    b.scatter(46, [-170, 170, -330, -60], (x, z) => Math.abs(x) > 72 || z < -222, (x, z, r) => b.tree(x, z, 1.2 + r, r > 0.5 ? 0x5f9a45 : 0x86a84a));
  },
  vip: { flee: 'Tüccar kaçıyor', lost: 'Tüccar kaçtı.' },
  escape: [[-26, -164], [-27, -190], [-27, -204]],
  exits: [[-38, -165], [36, -174], [-34, -84], [32, -84]],
  people: [
    { role: 'hvt', target: true, path: [[-8, -106], [-19, -108], [-19, -138], [-6, -140], [6, -140], [8, -118]], wait: 4, speed: 1.1, outfit: civil(0xf6f4ec, 0x4a4f5c, { hat: 0xd8412f, bag: 0x1d1f26 }) },
    // Benzerler: her birinde tek bir özellik eksik
    { role: 'civil', path: [[19, -110], [19, -138], [8, -154]], wait: 3, outfit: civil(0xf6f4ec, 0x4a4f5c, { hat: 0xd8412f }) },
    { role: 'civil', path: [[-4, -150], [-28, -152], [-28, -112]], wait: 4, outfit: civil(0xf6f4ec, 0x4a4f5c, { hat: 0x3f7fa3, bag: 0x1d1f26 }) },
    { role: 'civil', path: [[24, -108], [10, -106], [-4, -104]], wait: 4, outfit: civil(0x5f7f5a, 0x4a4f5c, { hat: 0xd8412f, bag: 0x1d1f26 }) },
    { role: 'guard', path: [[-26, -158]], face: 20 },
    { role: 'guard', path: [[12, -164], [-8, -164]], wait: 4 },
    { role: 'guard', path: [[30, -124], [30, -112]], wait: 5 },
    ...([
      [[[-24, -103.5]], 0xe0a63a, 0x5d4a3c, 180], [[[-13, -103.8], [-6, -96]], 0x3f8fa8, 0x4a4238, 0], [[[14, -97.5]], 0x9a5f8a, 0x3a3f52, 160],
      [[[25, -105], [27, -95], [8, -94]], 0xc97a5a, 0x5d6f8a, 0], [[[-24, -142.8]], 0x79a83f, 0x6b4a32, 180], [[[14, -144.6], [22, -140]], 0xd9d3c0, 0x3f5f7a, 0],
      [[[-6, -122]], 0x5d6f8a, 0x4a3f38, 120], [[[6, -132.5]], 0xe8a58c, 0x4a4f5c, -100], [[[-12, -90], [12, -89]], 0xe8c23f, 0x5d4a3c, 0],
      [[[27, -152.6], [12, -152.6]], 0x3f8a6c, 0x3a3f52, 0], [[[-30, -134], [-30, -108]], 0xb5553c, 0x4a4238, 0], [[[4, -156], [-20, -156.5]], 0x7a86b0, 0x5d4a3c, 0],
      [[[18, -126], [11, -128]], 0xd98fa0, 0x5f4a6a, 0],
    ] as [[number, number][], number, number, number][]).map(([path, shirt, pants, face], k): PersonDef => ({
      role: 'civil', path, face, wait: 5, speed: 0.9 + (k % 3) * 0.15,
      outfit: civil(shirt, pants, { hair: [0x3a2a20, 0x6b4a2c, 0x1f1c1a, 0xb0a08a][k % 4], hat: k % 5 === 2 ? 0xe9e2cf : undefined, skirt: k % 3 === 1 }),
    })),
  ],
};

const kar: LevelDef = {
  id: 'kar',
  name: 'Beyaz sessizlik',
  place: 'Karlı harabe',
  brief: 'Bu kez avlanan sensin. Üç keskin nişancı pencerelerden seni arıyor. Dürbünleri parlayınca siper al, atıştan sonra yerlerini değiştirirler.',
  goal: 'Üç keskin nişancıyı etkisiz hâle getir.',
  tip: 'Parlama sabitlenirse Boşluk tuşuyla eğil. Ateş ettikten hemen sonra kısa süre korumasız kalırlar.',
  range: [170, 270],
  wind: { speed: 4, deg: 90, gust: 0.35 },
  perch: { y: 17, color: 0x8f8a98, tex: 'brick' },
  sky: { top: 0x3c4a80, mid: 0x9a86b0, low: 0xf6b48c, cloud: 0xf2c0b0, cloudAmount: 0.6, sun: 0xffe0b0 },
  ridge: { colors: [0x9a93bd, 0x7f80aa], height: 200 },
  fog: { color: 0xc9b4c4, near: 150, far: 720 },
  light: { sun: 0xffc090, sunInt: 2.3, sky: 0xb0b8ea, ground: 0x7d7a9a, hemiInt: 1.7, dir: [0.75, 0.42, 0.35] },
  tint: 0xffffff,
  snow: true,
  duel: true,
  mags: 5,
  ground: (x, z) => wave(x, z) * 0.5 * smooth(20, 60, Math.abs(x)) + Math.max(smooth(80, 170, Math.abs(x)), smooth(-290, -380, z)) * 38,
  groundTex: 'snow',
  groundColor: (x, z) => (Math.abs(x - Math.sin(z * 0.03) * 7) < 4 ? 0xc9cbe0 : 0xf0f2ff),
  build(b) {
    const roofSnow = (x: number, z: number, w: number, d: number, top: number) => b.geo.box('snow', x, top, z, w - 0.8, 0.3, d - 0.8, 0xf4f6ff);
    const block = (x: number, z: number, w: number, d: number, h: number, color: number, tex: 'brick' | 'plaster' | 'concrete' = 'brick') => {
      const top = b.building({ x, z, w, d, h, color, tex, trim: 0xb9b4c4, lit: 0.1 });
      roofSnow(x, z, w, d, top);
      return top;
    };
    block(-34, -178, 16, 12, 10, 0xa8766c); b.balcony(-34, 6.4, -172, 4, 0xb9b4c4);
    block(4, -206, 18, 12, 13, 0x8f8a98, 'concrete'); b.balcony(0, 8.7, -200, 4, 0xcfcad8); b.balcony(9, 4.4, -200, 4, 0xcfcad8);
    block(38, -190, 15, 13, 11, 0xb58a72); b.balcony(38, 7.3, -183.5, 4, 0xb9b4c4);
    block(-28, -246, 20, 12, 15, 0x9a8f9f, 'plaster'); b.balcony(-32, 10, -240, 4, 0xcfcad8); b.balcony(-23, 5, -240, 4, 0xcfcad8);
    block(30, -262, 22, 12, 14, 0xa07a70); b.balcony(25, 9.3, -256, 4, 0xb9b4c4); b.balcony(35, 4.7, -256, 4, 0xb9b4c4);
    // Kilise kulesi
    b.solid('brick', -2, 0, -268, 8, 20, 8, 0x9d8f98); b.balcony(-2, 14, -264, 4.4, 0xcfcad8);
    b.geo.cylinder('tiles', -2, 20, -268, 6.2, 9, 0x5f6a92, 4, 0.02);
    // Yıkıntılar
    b.wall(-20, -120, -6, -120, 3.4, 'brick', 0xa8766c); b.wall(-20, -120, -20, -134, 5, 'brick', 0xa8766c); b.wall(12, -140, 26, -140, 2.6, 'brick', 0xa07a70); b.wall(26, -140, 26, -152, 4.2, 'brick', 0xa07a70);
    b.truck(-6, -150, 0x5f6a7a); b.crate(8, -160, 1.4, 0x8f7a6c); b.crate(-14, -196, 1.5, 0x8f7a6c); b.sandbags(18, -172, 4); b.sandbags(-16, -164, 4);
    for (const z of [-90, -128, -166, -226]) b.lamp(9 + Math.sin(z) * 2, z, 4.6, true);
    b.flag(-46, -160, 9, 0xd8412f); b.flag(18, -232, 10, 0xd8412f);
    b.scatter(80, [-160, 160, -370, -40], (x, z) => Math.abs(x) > 54 || (Math.abs(x) > 24 && z > -140) || z < -292, (x, z, r) => b.pine(x, z, 1.1 + r * 1.1, 0x3f6660, true));
  },
  people: [
    { role: 'sniper', target: true, path: [[-34, -171]], outfit: { kind: 'winter' }, spots: [[-34, 6.4, -171.2], [0, 8.7, -199.2], [-32, 10, -239.2]] },
    { role: 'sniper', target: true, path: [[38, -183]], outfit: { kind: 'winter' }, spots: [[38, 7.3, -182.7], [25, 9.3, -255.2], [9, 4.4, -199.2]] },
    { role: 'sniper', target: true, path: [[-2, -263]], outfit: { kind: 'winter' }, spots: [[-2, 14, -263.2], [-23, 5, -239.2], [35, 4.7, -255.2]] },
  ],
};

export const RANGE: LevelDef = {
  id: 'poligon',
  name: 'Poligon',
  place: 'Atış alanı',
  brief: 'Sınırsız mermi, puan yok. 50, 150 ve 300 metredeki levhalarla düşüşü ve rüzgârı öğren. Arkadaki levha yana kayar, önüne nişan al.',
  goal: 'İstediğin kadar atış yap. Çıkmak için ESC.',
  tip: 'Sıfırlama 100 metrede. Uzak hedefte dürbünün alt çizgilerini kullan.',
  range: [50, 300],
  wind: { speed: 3, deg: 90, gust: 0.2 },
  perch: { y: 8, color: 0xb98a54, tex: 'wood' },
  sky: depo.sky,
  ridge: depo.ridge,
  fog: { color: 0xd5dfd2, near: 200, far: 800 },
  light: depo.light,
  tint: 0xffffff,
  practice: true,
  mags: 99,
  ground: (x, z) => Math.max(smooth(45, 130, Math.abs(x)), smooth(-320, -400, z)) * 30 + wave(x, z) * smooth(30, 60, Math.abs(x)),
  groundTex: 'grass',
  groundColor: (x, z) => (Math.abs(z + 50) < 3 || Math.abs(z + 150) < 3 || Math.abs(z + 300) < 4 ? 0xc2a878 : Math.floor(z / 25) % 2 ? 0x86ac54 : 0x7ba04f),
  build(b) {
    for (const [z, w] of [[-52.5, 26], [-153, 34], [-305, 44]]) { b.solid('dirt', 0, 0, z - 4, w, 4, 4, 0xa98a5e); b.geo.box('grass', 0, 4, z - 4, w - 1, 0.5, 3.4, 0x7ba04f); }
    b.flag(-16, -52, 6, 0xd8412f); b.flag(-20, -152, 7, 0xd8412f); b.flag(-26, -300, 9, 0xd8412f);
    b.sandbags(-6, -46, 4); b.sandbags(8, -145, 4); b.crate(14, -146); b.crate(15.5, -146.4); b.barrel(18, -296); b.barrel(-14, -147, 0x3f7fa3);
    b.scatter(70, [-130, 130, -380, -30], (x) => Math.abs(x) > 40, (x, z, r) => b.tree(x, z, 1.2 + r, r > 0.5 ? 0x5f9a45 : 0x7fae4a));
  },
  people: [
    { role: 'plate', path: [[-5, -50]] }, { role: 'plate', path: [[0, -50]] }, { role: 'plate', path: [[5, -50]] },
    { role: 'plate', path: [[-9, -150]] }, { role: 'plate', path: [[-3, -150]] }, { role: 'plate', path: [[4, -150], [14, -150]], speed: 1.6, wait: 0.4 },
    { role: 'plate', path: [[-8, -300]] }, { role: 'plate', path: [[0, -300]] }, { role: 'plate', path: [[6, -300], [18, -300]], speed: 1.8, wait: 0.4 },
  ],
};

export const LEVELS: LevelDef[] = [depo, liman, vadi, pazar, kar, ...CHAPTER_TWO];

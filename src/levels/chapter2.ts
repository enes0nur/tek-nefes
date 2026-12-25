import { smooth } from '../core/rng';
import type { LevelDef } from './types';

/*
 * İkinci bölüm grubu. Hikâyeler, yerleşim fikirleri ve yeni mekanikler
 * Gemini 4 Neon ile tasarlandı; konumlar ve süreler oyunda denenerek ayarlandı.
 */
const wave = (x: number, z: number) => Math.sin(x * 0.07 + z * 0.03) * 0.5 + Math.sin(z * 0.09 - x * 0.04) * 0.5;

const fener: LevelDef = {
  id: 'fener',
  name: 'Sönen fenerler',
  place: 'Kereste iskelesi',
  brief: 'Kaçak sevkiyatın gözcüleri gece karanlığında beton ayakların arkasına gizlendi. Lambalarını söndür, bakmaya çıksınlar.',
  goal: 'İskeledeki beş gözcüyü etkisiz hâle getir.',
  tip: 'Vurulan lamba söner ve en yakın gözcü 6 saniyeliğine yanına gelir. Ahşap ve branda kurşun geçirir, beton geçirmez.',
  range: [95, 215],
  wind: { speed: 3, deg: 90, gust: 0.25 },
  perch: { y: 17, color: 0x7d8790, tex: 'concrete' },
  sky: { top: 0x101a30, mid: 0x22344f, low: 0x4a5f78, cloud: 0x33455f, cloudAmount: 0.6, sun: 0xdfe9f5 },
  ridge: { colors: [0x24344a, 0x1b283b], height: 130 },
  fog: { color: 0x2d3d52, near: 130, far: 620 },
  light: { sun: 0x9fc0ea, sunInt: 1.25, sky: 0x7f9fcb, ground: 0x46505c, hemiInt: 1.35, dir: [-0.5, 0.7, 0.45] },
  tint: 0xffffff,
  rain: true,
  mags: 5,
  ground: (x, z) => smooth(58, 140, Math.abs(x)) * 20 + wave(x, z) * smooth(46, 80, Math.abs(x)) - smooth(-226, -240, z) * 5 * (1 - smooth(58, 90, Math.abs(x))),
  groundTex: 'dirt',
  groundColor: (x, z, h) => (h > 1.5 ? 0x5d7a5c : Math.abs(x + 4) < 9 ? 0x8b8478 : 0x77756e),
  build(b) {
    b.water(-90, 90, -420, -229, -1.6, 0x24506b);
    // Beton ayaklar ve arkalarındaki gözcülerin lambaları
    b.solid('concrete', -20, 0, -95, 5, 3.4, 0.8, 0xa3abb2);
    b.breakLamp(-13.4, -92, [-14.4, -94]);
    b.solid('concrete', 6, 0, -162, 5, 4, 4, 0xa3abb2);
    b.solid('gun', 6, 4, -162, 1.4, 11, 1.4, 0xb98a3a); b.solid('gun', 1, 15, -162, 15, 1.2, 1.2, 0xb98a3a); b.geo.box('gun', -5, 8, -162, 0.14, 7, 0.14, 0x2b2d30);
    b.breakLamp(-2, -160.5, [-0.8, -163.6]);
    b.breakLamp(-25, -136, [-24, -138.6]);
    b.hut(18, -112, 7, 6, 0x9a7048);
    b.glowLight(18, 2.4, -106, 0xf2b84b, 60, 18);
    b.stall(-36, -140, 0x7f8f6a, [0xb98a54, 0x8a6238]);
    b.building({ x: -10, z: -190, w: 14, d: 9, h: 5, tex: 'metal', color: 0x6d8794, roof: 'gable-x', roofTex: 'metal', roofColor: 0x7c4a3c, floors: 1, cols: 4, lit: 0.9 });
    b.tower(-28, -205, 7, 0x8a6a48, 0x5c6a72);
    b.solid('concrete', 31, 0, -212, 22, 1.3, 16, 0x98a0a6);
    b.container(31, -214, 0x9a4a38, 1.3); b.container(33, -209, 0x3b6f86, 1.3); b.container(31, -214, 0x7f8a4a, 3.9);
    // İskele ve kereste yığınları
    for (const x of [-34, -8, 14]) { b.solid('wood', x, -0.2, -238, 5, 0.4, 24, 0x8a6f52); for (const z of [-232, -240, -248]) for (const s of [-2.3, 2.3]) b.geo.box('wood', x + s, -4, z, 0.4, 5, 0.4, 0x6b5238); }
    for (const [x, z] of [[34, -132], [-44, -108], [30, -176], [-46, -178]]) for (let i = 0; i < 3; i++) b.solid('wood', x, i * 0.8, z, 9 - i * 1.6, 0.8, 2.6 - i * 0.5, i % 2 ? 0xa9814f : 0x96703f);
    b.crate(9, -128); b.crate(10.6, -128.3); b.crate(-14, -118, 1.5); b.crate(-20, -168, 1.4); b.sandbags(-4, -124, 3.4); b.sandbags(20, -152, 3);
    b.truck(33, -96, 0x5a6b74); b.barrel(26, -120, 0x3f7fa3); b.barrel(27, -121);
    b.flag(-5.5, -118, 8, 0xd8412f);
    b.scatter(60, [-150, 150, -220, -30], (x) => Math.abs(x) > 62, (x, z, r) => b.pine(x, z, 1.3 + r, 0x3c5f55));
  },
  people: [
    { role: 'guard', target: true, path: [[-20, -97.6]], face: 10 },
    { role: 'guard', target: true, path: [[18, -112]], face: 5 },
    { role: 'guard', target: true, path: [[-29, -143], [-8, -152]], wait: 3 },
    { role: 'guard', target: true, path: [[6, -166]], face: 0 },
    { role: 'guard', target: true, path: [[-28, -205]], y: 7, face: 20 },
  ],
};

const rafineri: LevelDef = {
  id: 'rafineri',
  name: 'Paslı rafineri',
  place: 'Eski yakıt tesisi',
  brief: 'Ağır zırhlı paralı askerler eski rafineriyi tutuyor. Zırhları ilk mermiyi durdurur ama kırmızı yakıt varillerine karşı işe yaramaz.',
  goal: 'Dört zırhlıyı ve iki devriyeyi etkisiz hâle getir.',
  tip: 'Kırmızı varil 8 m çevresindeki herkesi indirir ve ince siperleri dağıtır. Kuledeki zırhlının yanında varil yok, kafasına nişan al.',
  range: [130, 255],
  wind: { speed: 5, deg: 270, gust: 0.3 },
  perch: { y: 21, color: 0x8b5a45, tex: 'metal' },
  sky: { top: 0x3a2536, mid: 0x9a4638, low: 0xf0964a, cloud: 0xd9713f, cloudAmount: 0.58, sun: 0xffe2a0 },
  ridge: { colors: [0x8a4a45, 0x633640], height: 120 },
  fog: { color: 0xc77a4e, near: 170, far: 720 },
  light: { sun: 0xffa860, sunInt: 2.5, sky: 0xd99a8a, ground: 0x6a4a44, hemiInt: 1.45, dir: [0.75, 0.45, 0.4] },
  tint: 0xffffff,
  mags: 6,
  ground: (x, z) => Math.max(smooth(66, 150, Math.abs(x)), smooth(-275, -360, z)) * 24 + wave(x, z) * smooth(56, 90, Math.abs(x)),
  groundTex: 'asphalt',
  groundColor: (x, z, h) => (h > 1 ? 0xa3714e : (Math.floor(x / 10) + Math.floor(z / 10)) % 2 ? 0x9b8a7e : 0xa6948a),
  build(b) {
    const RUST = 0xa3583c, STEEL = 0x8f8f8a;
    // Pompa istasyonu, varil A
    b.building({ x: -31, z: -139, w: 14, d: 10, h: 5, tex: 'concrete', color: 0xa39a90, cols: 4, lit: 0.5 });
    b.fuelBarrel(-32, -130.5);
    // Boru köprüsü, altında varil B
    b.solid('metal', 0, 4.8, -155, 42, 0.25, 3, STEEL, 'sheet');
    for (const x of [-19, -7, 7, 19]) for (const d of [-1.2, 1.2]) b.solid('gun', x, 0, -155 + d, 0.5, 4.8, 0.5, RUST);
    b.geo.box('gun', 0, 5.95, -153.6, 42, 0.1, 0.1, 0xe0a63a); for (let x = -20; x <= 20; x += 4) b.geo.box('gun', x, 5, -153.6, 0.1, 1, 0.1, 0xe0a63a);
    for (const [y, c] of [[3.4, 0xc8232c], [4.1, 0x8f8f8a]] as const) b.geo.box('gun', 0, y, -156.8, 60, 0.5, 0.5, c);
    b.fuelBarrel(1, -152.5);
    // Büyük tanklar
    b.tank(29, -163, 7.5, 10, 0xb9b0a2); b.balcony(29, 5, -155.6, 13, 0x8f8a82);
    b.tank(19, -254, 8, 11, 0xb9b0a2); b.tank(44, -246, 6, 8, 0xa86a4a);
    // Kontrol barakası, varil C
    b.building({ x: -18, z: -190, w: 14, d: 8, h: 4.2, tex: 'metal', color: RUST, roof: 'gable-x', roofTex: 'metal', roofColor: 0x6d5a52, floors: 1, cols: 4, lit: 0.7 });
    b.fuelBarrel(-17, -183.4);
    // Soğutma kulesi
    b.geo.cylinder('concrete', 40, 0, -212, 9, 9, 0xb5aca2, 16, 6.5); b.geo.cylinder('concrete', 40, 9, -212, 6.5, 9, 0xb5aca2, 16, 7.6); b.collide(40, 0, -212, 13, 18, 13);
    // Yüksek kule
    b.building({ x: -5, z: -229, w: 11, d: 10, h: 14, tex: 'brick', color: 0xa3583c, floors: 4, cols: 3, lit: 0.4 });
    // Yükleme alanı, varil D
    b.tent(-39, -245, 9, 9, 0xb08a5a); b.panel(-35, -235.6, 3.6, 1.7, 'wood', 0xa9814f); b.panel(-31.2, -235.6, 3, 1.7, 'sheet', RUST); b.fuelBarrel(-40.2, -236.6);
    b.flare(-48, -205, 22); b.flare(8, -285, 26);
    for (const x of [-52, 54]) b.solid('brick', x, 0, -262, 3, 24, 3, 0x8a4a3a);
    b.panel(-24, -178.4, 3, 1.5, 'sheet', STEEL); b.panel(-8, -178.4, 3, 1.5, 'sheet', STEEL);
    b.crate(12, -176, 1.5); b.crate(-2, -196, 1.4); b.crate(-12, -148); b.sandbags(8, -198, 3.6); b.sandbags(-14, -128, 3.4); b.sandbags(-22, -212, 3.6); b.truck(18, -130, 0x9b6b3e); b.container(28, -190, 0x7c5a48);
    for (const [x, z] of [[-24, -150], [20, -182], [-46, -168], [33, -140]]) b.barrel(x, z, 0x5f6f78);
    b.flag(-14, -160, 9, 0xffd23f); b.flag(14, -214, 9, 0xffd23f);
    b.lamp(-10, -170, 6, true); b.lamp(20, -200, 6, true); b.lamp(-38, -222, 6, true);
    b.scatter(34, [-150, 150, -340, -40], (x, z) => Math.abs(x) > 76 || z < -290, (x, z, r) => b.rock(x, z, 1 + r * 1.6, 0x9a5f48));
  },
  people: [
    { role: 'heavy', target: true, path: [[-27, -131]], face: -15 },
    { role: 'guard', target: true, path: [[-17, -154.6], [17, -154.6]], y: 5.05, wait: 3 },
    { role: 'guard', target: true, path: [[24, -154.7], [34, -154.7]], y: 5, wait: 3 },
    { role: 'heavy', target: true, path: [[-25, -181], [-10, -181]], wait: 4, speed: 1 },
    { role: 'heavy', target: true, path: [[-35.4, -237.6]], face: 10 },
    { role: 'heavy', target: true, path: [[-5, -225.6]], y: 14, face: 0 },
  ],
};

const viyaduk: LevelDef = {
  id: 'viyaduk',
  name: 'Viyadük pususu',
  place: 'Kanyon geçidi',
  brief: 'Kartelin finansörü brandalı bir kamyonla fırtınanın içinden kaçıyor. Doğu tüneline girmeden kamyonu durdur. Öndeki beyaz minibüs sivil.',
  goal: 'Finansörü tünele girmeden etkisiz hâle getir.',
  tip: 'Kamyonun motoruna isabet onu durdurur ve muhafızları indirir. Finansör kasanın ortasında oturur, iyi bir atış brandayı deler.',
  range: [175, 295],
  wind: { speed: 8, deg: 90, gust: 0.25 },
  perch: { y: 25, color: 0x6f757b, tex: 'rock' },
  sky: { top: 0x3b464f, mid: 0x66747c, low: 0x9aa7a8, cloud: 0x505c64, cloudAmount: 0.75, sun: 0xb5c0c2 },
  ridge: { colors: [0x6d7b80, 0x57646a], height: 190 },
  fog: { color: 0x84929a, near: 190, far: 760 },
  light: { sun: 0xdfe8ea, sunInt: 1.5, sky: 0xb5c6cf, ground: 0x5a625e, hemiInt: 1.6, dir: [-0.45, 0.8, 0.45] },
  tint: 0xffffff,
  rain: true,
  mags: 5,
  ground: (x, z) => {
    const cut = smooth(-50, -120, z) * (1 - smooth(-238, -262, z)) * (1 - smooth(34, 60, Math.abs(x + Math.sin(z * 0.03) * 5)));
    return -26 * cut + Math.max(smooth(62, 150, Math.abs(x)), smooth(-296, -380, z)) * 40 + wave(x, z) * 0.8 * (1 - cut);
  },
  groundTex: 'rock',
  groundColor: (_x, _z, h) => (h < -20 ? 0x5f7480 : h < -3 ? ((Math.floor(h / 4) & 1) ? 0x7d7568 : 0x8b8374) : 0x6f8a62),
  build(b) {
    const Y = 4, G = 0x9aa0a4;
    b.water(-40, 40, -250, -95, -25, 0x3f6f80);
    b.solid('concrete', 0, Y - 1.4, -220, 118, 1.4, 11, G);
    b.geo.box('asphalt', 0, Y, -220, 118, 0.04, 8.6, 0x5b646a); for (let x = -54; x < 56; x += 6) b.geo.box('plain', x, Y + 0.03, -221.9, 2.6, 0.03, 0.2, 0xe8e4d0);
    for (const x of [-39, -13, 13, 39]) { b.solid('concrete', x, -28, -220, 4, 30.6, 6, G); b.geo.box('concrete', x, Y - 3, -220, 6, 1.6, 9, G); }
    for (const z of [-214.8, -225.2]) { b.geo.box('gun', 0, Y + 0.32, z, 118, 0.3, 0.12, 0xd9b23f); for (let x = -57; x <= 57; x += 3) b.geo.box('gun', x, Y, z, 0.16, 0.62, 0.16, 0x596066); }
    b.collide(0, Y + 0.3, -214.8, 118, 0.32, 0.12, true, 'sheet');
    // Tünel ağızları
    for (const s of [-1, 1]) {
      b.solid('concrete', s * 66, Y - 6, -220, 18, 13.5, 14, 0x7f868a);
      b.geo.box('plain', s * 56.96, Y, -220, 0.1, 5.4, 8.6, 0x14181b, { ao: 1 });
      b.geo.box('gun', s * 56.9, Y + 5.6, -220, 0.3, 0.5, 9.4, 0xd9b23f);
      b.solid('rock', s * 72, Y - 8, -226, 26, 24, 26, 0x7d7568);
    }
    // Kaya çıkıntısındaki kontrol kulübesi
    b.solid('rock', -38, -28, -188, 15, 31, 13, 0x857c6e); b.hut(-38, -189, 6.4, 5, 0x9a7048, 3); b.glowLight(-38, 5.2, -183, 0xf2b84b, 70, 20);
    b.sandbags(-33, -183.4, 2.6, 3);
    b.tower(-20, -285, 9, 0x7a6a58, 0x5c6a72); b.tower(34, -279, 10, 0x7a6a58, 0x5c6a72);
    for (const x of [-45, -22, 1, 24, 47]) { b.geo.box('gun', x, Y, -226, 0.18, 6.5, 0.18, 0x596066); b.geo.box('plain', x, Y + 6.5, -225.4, 0.4, 0.25, 1.5, 0xffe0a0, { glow: true }); }
    b.flag(-45.6, -183, 7, 0xd8412f, 3); b.flag(8, -225.6, 8, 0xd8412f, Y); b.flag(46, -276, 8, 0xd8412f);
    b.scatter(70, [-150, 150, -370, -20], (x, z) => (Math.abs(x) > 74 || z < -300 || (z < -266 && Math.abs(x) > 44)) && !(Math.abs(x) < 90 && z < -205 && z > -245), (x, z, r) => b.pine(x, z, 1.2 + r * 1.1, 0x44665a));
    b.scatter(16, [-60, 60, -205, -90], (x) => Math.abs(x) > 44, (x, z, r) => b.rock(x, z, 1 + r * 1.4, 0x857c6e));
  },
  convoy: { y: 4, z: -220, from: -63, to: 62, speed: 4.2, delay: 9 },
  vip: { flee: 'Finansör tünele koşuyor', lost: 'Finansör tünele girdi.' },
  escape: [[58, -217.4]],
  people: [
    { role: 'hvt', target: true, y: 4, path: [[-63, -220]], ride: { car: 'truck', dx: -1.6 }, outfit: { kind: 'civil', shirt: 0xe9e2cf, pants: 0x2f3440, hat: 0xd8412f, bag: 0x1d1f26 } },
    { role: 'guard', y: 4, path: [[-66, -220]], ride: { car: 'truck', dx: -3.4 } },
    { role: 'guard', y: 4, path: [[-62, -220]], ride: { car: 'truck', dx: 0.3 } },
    { role: 'civil', y: 4, path: [[-48, -220]], ride: { car: 'van', dx: 1 }, face: 90, outfit: { kind: 'civil', shirt: 0x3f8fa8, pants: 0x4a4238 } },
    { role: 'civil', y: 4, path: [[-48, -220]], ride: { car: 'van', dx: -1 }, face: 90, outfit: { kind: 'civil', shirt: 0xe0a63a, pants: 0x4a4238, hair: 0x6b4a2c } },
    { role: 'guard', y: 3, path: [[-38, -189]], face: 10 },
    { role: 'sniper', path: [[-20, -285]], asleep: true, spots: [[-20, 9.1, -285], [34, 10.1, -279]] },
  ],
};

const tahliye: LevelDef = {
  id: 'tahliye',
  name: 'Son tahliye',
  place: 'Radar kalesi',
  brief: 'Örgütün lideri tipiyi fırsat bilip helikopterle kaçmaya hazırlanıyor. İki keskin nişancı onu koruyor. Bu iş bu gece bitecek.',
  goal: 'İki keskin nişancıyı ve lideri tahliyeden önce etkisiz hâle getir.',
  tip: 'Lider 60. saniyede binadan çıkıp piste iner, yakınına mermi düşerse hemen koşar. Önce nişancıları sustur, köprüdeki varili kullan.',
  range: [145, 330],
  wind: { speed: 9, deg: 270, gust: 0.3 },
  perch: { y: 30, color: 0x6d7888, tex: 'concrete' },
  sky: { top: 0x0f1830, mid: 0x26385a, low: 0x50658a, cloud: 0x3a4a68, cloudAmount: 0.62, sun: 0xe6eefc },
  ridge: { colors: [0x33456a, 0x263554], height: 220 },
  fog: { color: 0x40526f, near: 200, far: 720 },
  light: { sun: 0xb5ccf2, sunInt: 1.35, sky: 0x8aa5d6, ground: 0x59657e, hemiInt: 1.45, dir: [0.5, 0.75, 0.4] },
  tint: 0xffffff,
  snow: true,
  duel: true,
  timeLimit: 100,
  mags: 7,
  ground: (x, z) => Math.max(smooth(64, 150, Math.abs(x)), smooth(-345, -430, z)) * 44 + wave(x, z) * 0.6 * smooth(50, 80, Math.abs(x)),
  groundTex: 'snow',
  groundColor: (x, z) => (Math.abs(x - 1) < 4 && z < -120 && z > -312 ? 0xa9b6cc : 0xd5e0f0),
  build(b) {
    const K = 0x76829a, T = 0xaab4c6;
    const cap = (x: number, z: number, w: number, d: number, y: number) => b.geo.box('snow', x, y, z, w - 0.8, 0.3, d - 0.8, 0xe6eefc);
    const block = (x: number, z: number, w: number, d: number, h: number, lit = 0.4) => cap(x, z, w, d, b.building({ x, z, w, d, h, tex: 'concrete', color: K, trim: T, lit }));
    // Nizamiye: beton duvarın arkasındaki muhafız lambayla çıkar
    b.solid('concrete', -24, 0, -148, 5, 3.4, 0.8, T); b.breakLamp(-17.4, -145, [-18.4, -147]);
    block(-38, -152, 10, 9, 4);
    // Cephanelik
    b.building({ x: 28, z: -168, w: 14, d: 8, h: 4.4, tex: 'wood', color: 0x8a6f58, roof: 'gable-x', roofTex: 'metal', roofColor: 0x5c6a80, floors: 1, cols: 4, lit: 0.5 });
    b.fuelBarrel(28, -162);
    // Batı gözetleme ve doğu radar kuleleri
    block(-42, -216, 10, 10, 15); b.balcony(-42, 10, -211, 4.4, T);
    block(40, -231, 10, 10, 16); b.balcony(40, 11, -226, 4.4, T);
    b.geo.cylinder('plain', 40, 16.5, -231, 0.5, 3, 0xe6eefc, 8); b.geo.cylinder('plain', 40, 19.2, -231, 1, 2.2, 0xe6eefc, 14, 4);
    // Avlu köprüsü
    b.solid('concrete', 0, 0, -235, 18, 2.5, 5, K); b.fuelBarrel(-3.5, -234, 2.5);
    // Komuta binası, lider balkonu ve dış merdiven
    block(-24, -275, 20, 12, 11, 0.7);
    b.solid('concrete', -20, 5.75, -267.2, 21, 0.25, 3.4, T); b.geo.box('gun', -20, 6.85, -265.6, 21, 0.1, 0.1, 0xd63638); for (let x = -30; x <= -10; x += 2) b.geo.box('gun', x, 6, -265.6, 0.1, 0.9, 0.1, 0xd63638);
    for (let i = 0; i < 12; i++) b.geo.box('concrete', -9.2 + i * 0.55, 0, -267.2, 0.58, 5.8 - i * 0.5, 2.6, T);
    b.geo.box('plain', -27, 6, -268.95, 1.6, 2.6, 0.12, 0x14181f, { ao: 1 });
    // Teknisyen lojmanı
    b.building({ x: 34, z: -266, w: 13, d: 9, h: 5, tex: 'plaster', color: 0x9aa8bf, roof: 'gable-x', roofTex: 'snow', roofColor: 0xe6eefc, floors: 1, cols: 4, lit: 0.9 });
    // Arka kule ve pist yanındaki sığınak
    block(-32, -318, 10, 8, 17); b.balcony(-32, 12, -314, 4.4, T);
    b.solid('concrete', 25, 0, -319, 7, 5.5, 7, K); b.sandbags(25, -316, 4, 5.5, 0.8);
    // Helikopter pisti
    b.solid('concrete', 4, 0, -323, 26, 3, 20, 0x8a96aa); b.geo.box('plain', 4, 3, -323, 15, 0.05, 15, 0xd63638); b.geo.box('concrete', 4, 3.02, -323, 13.6, 0.05, 13.6, 0x8a96aa);
    for (let i = 0; i < 6; i++) b.geo.box('concrete', 1, 0, -307.4 - i * 0.95, 4, 0.5 * (i + 1), 1, T);
    for (const x of [-8.4, 16.4]) for (const z of [-313.6, -332.4]) b.geo.box('plain', x, 3, z, 0.5, 0.5, 0.5, 0xff4a4a, { glow: true });
    b.helicopter(5, 3, -325.5);
    b.glowLight(-6, 7, -314, 0xff5a4a, 160, 34); b.glowLight(-20, 9.4, -263, 0xf5d76e, 120, 24); b.glowLight(0, 8, -229, 0xf5d76e, 120, 28);
    b.sandbags(-12, -190, 4); b.sandbags(14, -204, 4); b.sandbags(10, -262, 3.4); b.sandbags(-14, -298, 3.4); b.crate(12, -178, 1.5, 0x8f7a6c); b.crate(-20, -176, 1.5, 0x8f7a6c); b.truck(16, -248, 0x5f6a7a); b.crate(20, -298, 1.4, 0x8f7a6c);
    for (const [x, z] of [[8, -170], [-8, -206], [9, -286]]) b.lamp(x, z, 5.5, true);
    b.wall(-58, -300, -58, -180, 3.5, 'concrete', K); b.wall(58, -300, 58, -180, 3.5, 'concrete', K);
    b.flag(-10, -160, 9, 0xd63638); b.flag(20, -222, 10, 0xd63638); b.flag(17, -330, 7, 0xd63638, 3);
    b.scatter(70, [-160, 160, -400, -40], (x, z) => Math.abs(x) > 68 || z < -350 || (Math.abs(x) > 30 && z > -130), (x, z, r) => b.pine(x, z, 1.1 + r * 1.1, 0x3a5a62, true));
  },
  vip: { flee: 'Lider piste gidiyor', lost: 'Lider helikopterle kaçtı.', leaveAt: 60, board: 5 },
  escape: [[-10.2, -267.2, 6], [-3, -267.2, 0], [1, -284], [1, -306.6, 0], [1, -312.6, 3], [1.5, -321, 3]],
  exits: [[48, -285], [48, -250]],
  people: [
    { role: 'sniper', target: true, path: [[-42, -210]], outfit: { kind: 'winter' }, spots: [[-42, 10, -210.2], [-32, 12, -313.2]] },
    { role: 'sniper', target: true, path: [[40, -225]], outfit: { kind: 'winter' }, spots: [[40, 11, -225.2], [25, 5.5, -317.6]] },
    { role: 'hvt', target: true, indoors: true, y: 6, path: [[-27, -266.8]], outfit: { kind: 'civil', shirt: 0xf5d76e, pants: 0x2b303c, hair: 0xb9c0cc, bag: 0x1d1f26 } },
    { role: 'heavy', y: 2.5, path: [[2.5, -234]], face: 0 },
    { role: 'heavy', path: [[-12, -302], [12, -302]], wait: 4, speed: 1 },
    { role: 'guard', path: [[-24, -150.6]], face: 0 },
    { role: 'guard', path: [[21, -160], [35, -160]], wait: 4 },
    { role: 'civil', path: [[26, -286], [28, -276]], wait: 6, outfit: { kind: 'civil', shirt: 0xe08a2e, pants: 0x3a3f52, hat: 0xe9e2cf } },
    { role: 'civil', path: [[36, -288], [42, -280]], wait: 5, outfit: { kind: 'civil', shirt: 0xe08a2e, pants: 0x3a3f52 } },
  ],
};

export const CHAPTER_TWO: LevelDef[] = [fener, rafineri, viyaduk, tahliye];

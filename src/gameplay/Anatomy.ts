import * as THREE from 'three';

/** İskelet çerçeveleri: 0 gövde+baş, 1 sağ kol, 2 sol kol, 3 sağ bacak, 4 sol bacak. Karakter +z'ye bakar, solu +x'tir. */
export type FrameId = 0 | 1 | 2 | 3 | 4;
export const SIDE = [0, -1, 1, -1, 1] as const;

/** Karakterlerin boy çarpanı. Çizim, isabet ve X-ray birlikte büyür. */
export const BODY_SCALE = 1.25;

export interface Voxel { f: FrameId; x: number; y: number; z: number; s: number; c: number; id: string }
export interface Tissue {
  name: string;
  kind: 'bone' | 'organ';
  /** Rapor satırı, örneğin "Kaburga kırıldı". */
  text: string;
  /** 0: anında ölüm. Sayı: kan kaybıyla ölüme kalan saniye. Yok: tek başına öldürmez. */
  death?: number;
}
export interface Joint { f: FrameId; y: number; level: number; r: number; name: string }

/** Eklemden vurulan uzuv o seviyeden kopar. Kol ve bacakta 0 kök, 1 orta, 2 uç eklemdir. */
export const JOINTS: Joint[] = [
  { f: 0, y: 0.665, level: 0, r: 0.045, name: 'Boyun' },
  ...([1, 2, 3, 4] as const).flatMap((f): Joint[] => {
    const side = SIDE[f] < 0 ? 'Sağ' : 'Sol';
    return f < 3
      ? [{ f, y: 0, level: 0, r: 0.065, name: `${side} omuz` }, { f, y: -0.21, level: 1, r: 0.055, name: `${side} dirsek` }, { f, y: -0.41, level: 2, r: 0.045, name: `${side} el bileği` }]
      : [{ f, y: -0.03, level: 0, r: 0.065, name: `${side} kalça` }, { f, y: -0.38, level: 1, r: 0.065, name: `${side} diz` }, { f, y: -0.66, level: 2, r: 0.05, name: `${side} ayak bileği` }];
  }),
];

export const TISSUES: Record<string, Tissue> = {
  skull: { name: 'Kafatası', kind: 'bone', text: 'Kafatası kırıldı', death: 0 },
  jaw: { name: 'Çene', kind: 'bone', text: 'Çene kemiği kırıldı', death: 2.5 },
  spine: { name: 'Omurga', kind: 'bone', text: 'Omurga kırıldı', death: 0 },
  ribs: { name: 'Kaburga', kind: 'bone', text: 'Kaburga kırıldı' },
  sternum: { name: 'Göğüs kemiği', kind: 'bone', text: 'Göğüs kemiği kırıldı' },
  scapula: { name: 'Kürek kemiği', kind: 'bone', text: 'Kürek kemiği kırıldı' },
  clavicle: { name: 'Köprücük kemiği', kind: 'bone', text: 'Köprücük kemiği kırıldı' },
  pelvis: { name: 'Leğen kemiği', kind: 'bone', text: 'Leğen kemiği kırıldı', death: 5 },
  brain: { name: 'Beyin', kind: 'organ', text: 'Beyin parçalandı', death: 0 },
  eye: { name: 'Göz', kind: 'organ', text: 'Göz parçalandı', death: 0 },
  trachea: { name: 'Soluk borusu', kind: 'organ', text: 'Soluk borusu delindi', death: 1.6 },
  heart: { name: 'Kalp', kind: 'organ', text: 'Kalp parçalandı', death: 0 },
  aorta: { name: 'Ana damar', kind: 'organ', text: 'Ana damar koptu', death: 0.9 },
  lungR: { name: 'Sağ akciğer', kind: 'organ', text: 'Sağ akciğer delindi', death: 2.4 },
  lungL: { name: 'Sol akciğer', kind: 'organ', text: 'Sol akciğer delindi', death: 2.4 },
  liver: { name: 'Karaciğer', kind: 'organ', text: 'Karaciğer parçalandı', death: 2.8 },
  stomach: { name: 'Mide', kind: 'organ', text: 'Mide delindi', death: 4 },
  kidney: { name: 'Böbrek', kind: 'organ', text: 'Böbrek parçalandı', death: 3.2 },
  gut: { name: 'Bağırsak', kind: 'organ', text: 'Bağırsak delindi', death: 4.6 },
};
for (const f of [1, 2, 3, 4] as const) {
  const side = SIDE[f] < 0 ? 'Sağ' : 'Sol';
  const [up, low] = f < 3 ? ['üst kol kemiği', 'ön kol kemiği'] : ['uyluk kemiği', 'kaval kemiği'];
  const end = f < 3 ? 'el kemikleri' : 'ayak kemikleri';
  [up, low, end].forEach((n, i) => { TISSUES[`limb${f}${i}`] = { name: `${side} ${n}`, kind: 'bone', text: `${side} ${n} kırıldı` }; });
}

const BONE = [0xf3ead2, 0xe7dcc0, 0xfaf4e4];

function build(): Voxel[] {
  const out: Voxel[] = [];
  let n = 0;
  const v = (f: FrameId, id: string, x: number, y: number, z: number, s: number, c: number | number[]) =>
    out.push({ f, id, x, y, z, s, c: typeof c === 'number' ? c : c[(n = (n * 7 + 3) % 101) % c.length] });
  const rod = (f: FrameId, id: string, a: number[], b: number[], s: number, c: number | number[] = BONE) => {
    const k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (s * 0.85)));
    for (let i = 0; i <= k; i++) v(f, id, a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k, a[2] + ((b[2] - a[2]) * i) / k, s, c);
  };
  const blob = (id: string, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, s: number, c: number[], keep: (x: number, y: number, z: number, q: number) => boolean = () => true) => {
    for (let x = -Math.ceil(rx / s); x <= rx / s; x++) for (let y = -Math.ceil(ry / s); y <= ry / s; y++) for (let z = -Math.ceil(rz / s); z <= rz / s; z++) {
      const q = ((x * s) / rx) ** 2 + ((y * s) / ry) ** 2 + ((z * s) / rz) ** 2;
      if (q <= 1 && keep(cx + x * s, cy + y * s, cz + z * s, q)) v(0, id, cx + x * s, cy + y * s, cz + z * s, s * 0.94, c);
    }
  };

  // Omurga: tek tek omurlar ve çıkıntıları
  for (let i = 0; i < 17; i++) {
    const y = -0.01 + i * 0.043, z = -0.075 + Math.sin(i * 0.36) * 0.014;
    v(0, 'spine', 0, y, z, 0.036, BONE);
    v(0, 'spine', 0, y - 0.006, z - 0.03, 0.02, BONE);
    for (const s of [-1, 1]) v(0, 'spine', s * 0.027, y, z - 0.01, 0.018, BONE);
  }
  // Göğüs kafesi
  for (let r = 0; r < 9; r++) {
    const y = 0.585 - r * 0.039, w = 0.115 + Math.sin(Math.min(1, (r + 1) / 6) * 1.57) * 0.095, full = r < 7;
    for (const s of [-1, 1]) for (let i = 1; i <= 12; i++) {
      const a = (i / 12) * Math.PI * (full ? 0.93 : 0.66);
      v(0, 'ribs', s * Math.sin(a) * w, y - (i / 12) * 0.035, -0.012 - Math.cos(a) * 0.105, 0.021, BONE);
    }
  }
  for (let i = 0; i < 9; i++) { v(0, 'sternum', -0.011, 0.55 - i * 0.026, 0.1, 0.025, BONE); v(0, 'sternum', 0.011, 0.55 - i * 0.026, 0.1, 0.025, BONE); }
  for (const s of [-1, 1]) {
    rod(0, 'clavicle', [s * 0.025, 0.575, 0.085], [s * 0.225, 0.6, 0.01], 0.024);
    for (let a = 0; a < 4; a++) for (let b = 0; b <= a; b++) v(0, 'scapula', s * (0.1 + b * 0.028), 0.42 + a * 0.032, -0.118, 0.026, BONE);
    // Leğen: kalça kanatları
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * 2.5;
      for (let k = 0; k < 3; k++) v(0, 'pelvis', s * (0.05 + Math.sin(a) * (0.09 + k * 0.022)), 0.005 + k * 0.032, -0.07 + (i / 8) * 0.13 - k * 0.006, 0.027, BONE);
    }
    rod(0, 'pelvis', [s * 0.02, -0.02, 0.05], [s * 0.12, 0, 0.03], 0.026);
  }
  // Kafatası: göz ve burun boşluklu kabuk, çene, dişler
  blob('skull', 0, 0.89, -0.005, 0.138, 0.145, 0.148, 0.026, BONE, (x, y, z, q) => {
    if (q < 0.66 || y < 0.795) return false;
    if (z > 0.06 && Math.abs(Math.abs(x) - 0.055) < 0.03 && Math.abs(y - 0.875) < 0.028) return false;
    return !(z > 0.09 && Math.abs(x) < 0.02 && Math.abs(y - 0.825) < 0.03);
  });
  for (const s of [-1, 1]) {
    rod(0, 'jaw', [s * 0.095, 0.81, -0.01], [s * 0.085, 0.755, 0.03], 0.026);
    rod(0, 'jaw', [s * 0.085, 0.752, 0.03], [s * 0.02, 0.742, 0.115], 0.026);
    for (let i = 0; i < 3; i++) { v(0, 'jaw', s * (0.012 + i * 0.022), 0.769, 0.118 - i * 0.012, 0.017, 0xffffff); v(0, 'skull', s * (0.012 + i * 0.022), 0.791, 0.12 - i * 0.012, 0.017, 0xffffff); }
    v(0, 'eye', s * 0.055, 0.875, 0.085, 0.036, 0xf6f6ff);
    v(0, 'eye', s * 0.055, 0.875, 0.104, 0.016, 0x2f6f8a);
  }
  blob('brain', 0, 0.918, -0.01, 0.1, 0.088, 0.112, 0.022, [0xf09aa6, 0xe58492, 0xf7b0b8, 0xd97484], (x) => Math.abs(x) > 0.006);

  // Organlar
  const inHeart = (x: number, y: number, z: number, k: number) => ((x - 0.03) / 0.052) ** 2 + ((y - 0.4) / 0.062) ** 2 + ((z - 0.045) / 0.046) ** 2 < k;
  for (const s of [-1, 1]) blob(s < 0 ? 'lungR' : 'lungL', s * 0.098, 0.432, -0.005, 0.074, 0.142, 0.084, 0.025, [0xe58f96, 0xdb7f88, 0xefa3a6], (x, y, z) => !inHeart(x, y, z, 1.5));
  blob('heart', 0.03, 0.4, 0.045, 0.052, 0.062, 0.046, 0.019, [0xd01f2c, 0xb81522, 0xe23a40]);
  rod(0, 'aorta', [0.02, 0.46, 0.035], [0.005, 0.52, 0], 0.021, 0xf0323c);
  rod(0, 'aorta', [0.005, 0.52, 0], [0.01, 0.48, -0.045], 0.021, 0xf0323c);
  rod(0, 'aorta', [0.012, 0.47, -0.045], [0.004, 0.06, -0.04], 0.018, 0xd8262f);
  for (let i = 0; i < 10; i++) v(0, 'trachea', 0, 0.71 - i * 0.021, 0.02 - i * 0.002, 0.026, i % 2 ? 0xbfe0dc : 0x93c4c2);
  blob('liver', -0.068, 0.262, 0.015, 0.125, 0.05, 0.085, 0.023, [0x9c3b2c, 0x8a3024, 0xad4a37]);
  blob('stomach', 0.092, 0.245, 0.025, 0.066, 0.056, 0.06, 0.022, [0xe8a35c, 0xdc9048, 0xf0b574]);
  for (const s of [-1, 1]) blob('kidney', s * 0.08, 0.185, -0.075, 0.028, 0.046, 0.026, 0.018, [0xb04a5c, 0x9c3a4e]);
  for (let y = 0; y < 5; y++) for (let x = -5; x <= 5; x++) for (let z = 0; z < 4; z++) {
    const wave = (x + 5 + y * 3 + z * 2) % 4 < 2;
    if ((x / 5.6) ** 2 + ((z - 1.5) / 2.6) ** 2 < 1) v(0, 'gut', x * 0.026, 0.045 + y * 0.029 + (wave ? 0.005 : -0.003), -0.035 + z * 0.032, 0.027, wave ? 0xeba08c : 0xd5806f);
  }

  // Kol ve bacak kemikleri
  for (const f of [1, 2] as const) {
    v(f, `limb${f}0`, 0, 0, 0, 0.058, BONE);
    rod(f, `limb${f}0`, [0, -0.04, 0], [0, -0.17, 0], 0.03);
    for (const x of [-0.018, 0.018]) v(f, `limb${f}0`, x, -0.195, 0, 0.034, BONE);
    for (const x of [-0.021, 0.021]) rod(f, `limb${f}1`, [x, -0.228, 0], [x * 0.8, -0.385, 0], 0.021);
    for (let i = 0; i < 4; i++) rod(f, `limb${f}2`, [-0.033 + i * 0.022, -0.425, 0], [-0.036 + i * 0.024, -0.51, 0.01], 0.016);
  }
  for (const f of [3, 4] as const) {
    v(f, `limb${f}0`, 0, -0.03, 0, 0.06, BONE);
    rod(f, `limb${f}0`, [SIDE[f] * 0.02, -0.06, 0], [0, -0.33, 0], 0.037);
    for (const x of [-0.024, 0.024]) v(f, `limb${f}0`, x, -0.352, 0, 0.04, BONE);
    v(f, `limb${f}1`, 0, -0.386, 0.045, 0.036, BONE);
    rod(f, `limb${f}1`, [-0.008, -0.405, 0.008], [-0.004, -0.64, 0], 0.032);
    rod(f, `limb${f}1`, [SIDE[f] * 0.036, -0.42, -0.012], [SIDE[f] * 0.028, -0.64, -0.008], 0.018);
    v(f, `limb${f}2`, 0, -0.685, -0.02, 0.05, BONE);
    for (let i = 0; i < 4; i++) rod(f, `limb${f}2`, [-0.03 + i * 0.02, -0.72, 0.02], [-0.036 + i * 0.024, -0.745, 0.15], 0.017);
  }
  return out;
}

export const VOXELS = build();

export interface Wound {
  tissues: { id: string; t: number }[];
  joints: { j: Joint; t: number }[];
  /** Giriş noktasından çıkışa kadar merminin vücut içinde aldığı yol (m). */
  length: number;
  /** Giriş yarasının bulunduğu çerçeve ve çerçeve içi konumu. */
  frame: FrameId;
  local: THREE.Vector3;
}

const INV = new THREE.Matrix4();
const O = new THREE.Vector3();
const D = new THREE.Vector3();
const END = new THREE.Vector3();

/** Çerçeve içinde, kopan uzvun altında kalan bir nokta mı? */
export function detached(f: FrameId, y: number, severed: readonly number[]) {
  const lv = severed[f];
  if (lv > 2) return false;
  const j = JOINTS.find((k) => k.f === f && k.level === lv)!;
  return f === 0 ? y > j.y : y < j.y;
}

/** Merminin vücut içindeki yolunu voksel voksel izler: hasar da X-ray da bu sonucu kullanır. */
export function traceWound(frames: readonly THREE.Matrix4[], severed: readonly number[], entry: THREE.Vector3, dir: THREE.Vector3, frame: FrameId, stop = 1): Wound {
  const first = new Map<string, number>();
  const joints: { j: Joint; t: number }[] = [];
  let far = 0.12;
  frames.forEach((m, fi) => {
    INV.copy(m).invert();
    O.copy(entry).applyMatrix4(INV);
    D.copy(END.copy(entry).add(dir)).applyMatrix4(INV).sub(O);
    const len2 = D.lengthSq();
    const probe = (x: number, y: number, z: number): [number, number] => {
      const t = ((x - O.x) * D.x + (y - O.y) * D.y + (z - O.z) * D.z) / len2;
      return [t, Math.hypot(O.x + D.x * t - x, O.y + D.y * t - y, O.z + D.z * t - z)];
    };
    for (const v of VOXELS) {
      if (v.f !== fi || detached(v.f, v.y, severed)) continue;
      const [t, d] = probe(v.x, v.y, v.z);
      if (t < -0.02 || t > stop || d > v.s * 0.5 + (TISSUES[v.id].kind === 'bone' ? 0.014 : 0.018)) continue;
      far = Math.max(far, t + 0.05);
      if (t < (first.get(v.id) ?? 9)) first.set(v.id, Math.max(0, t));
    }
    for (const j of JOINTS) {
      if (j.f !== fi || detached(j.f, j.y - (j.f ? 0.001 : -0.001), severed)) continue;
      const [t, d] = probe(0, j.y, j.f === 0 ? -0.03 : 0);
      if (t > -0.05 && t < stop && d < j.r) joints.push({ j, t });
    }
  });
  const local = entry.clone().applyMatrix4(INV.copy(frames[frame]).invert());
  // Aynı uzuvda iki ekleme değdiyse gövdeye yakın olan kopar
  const pickJ = new Map<FrameId, { j: Joint; t: number }>();
  for (const k of joints.sort((a, b) => a.t - b.t)) if (!pickJ.has(k.j.f) || pickJ.get(k.j.f)!.j.level > k.j.level) pickJ.set(k.j.f, k);
  return {
    tissues: [...first].map(([id, t]) => ({ id, t })).sort((a, b) => a.t - b.t),
    joints: [...pickJ.values()],
    length: Math.min(stop, far),
    frame,
    local,
  };
}

/** Yaranın sonucu. `flesh`: kemik, eklem ve organa değmeden yalnızca et kopardı. */
export interface Outcome { lines: { text: string; t: number }[]; death: number | null; head: boolean; flesh: boolean; brokenLimbs: FrameId[] }

export function judge(w: Wound): Outcome {
  let death: number | null = null;
  const lines: Outcome['lines'] = [];
  const broken = new Set<FrameId>();
  const worse = (d: number) => { death = death === null ? d : Math.min(death, d); };
  for (const { j, t } of w.joints) {
    lines.push({ text: `${j.name} koptu`, t });
    worse(j.f === 0 ? 0 : j.level === 0 ? 2.2 : j.level === 1 ? 3.6 : 5.5);
  }
  for (const { id, t: at } of w.tissues) {
    const t = TISSUES[id];
    const limb = id.startsWith('limb') ? (Number(id[4]) as FrameId) : 0;
    if (limb && w.joints.some((k) => k.j.f === limb)) continue; // zaten koptu
    lines.push({ text: t.text, t: at });
    if (t.death !== undefined) worse(t.death);
    if (limb) broken.add(limb);
    if (id === 'clavicle' || id === 'scapula') broken.add(w.local.x < 0 ? 1 : 2);
  }
  const flesh = lines.length === 0;
  if (flesh) lines.push({ text: 'Et koptu', t: 0 });
  lines.sort((a, b) => a.t - b.t);
  return { lines, death, head: w.tissues.some((t) => t.id === 'skull' || t.id === 'brain' || t.id === 'eye'), flesh, brokenLimbs: [...broken] };
}

import type { SkyDef } from '../rendering/Sky';
import type { TexName } from '../rendering/Textures';
import type { LevelBuilder } from './LevelBuilder';

export type Role = 'guard' | 'heavy' | 'hvt' | 'sniper' | 'civil' | 'plate';
export type Outfit =
  | { kind: 'uniform' }
  | { kind: 'winter' }
  | { kind: 'civil'; shirt: number; pants: number; hat?: number; hair?: number; bag?: number; skirt?: boolean };

export interface PersonDef {
  role: Role;
  /** Devriye noktaları [x, z]. Tek nokta: yerinde duran kişi. */
  path: [number, number][];
  /** Verilirse zemin yerine bu yükseklikte durur (çatı, kule, güverte). */
  y?: number;
  speed?: number;
  /** Her noktada bekleme (sn). */
  wait?: number;
  /** Duran kişinin baktığı yön; 0 oyuncuya doğru (derece). */
  face?: number;
  target?: boolean;
  outfit?: Outfit;
  /** Keskin nişancının değiştirdiği mevziler [x, y, z]. */
  spots?: [number, number, number][];
  /** Konvoy aracında gider; araç durunca (varsa) iner. dx, araç merkezine göre. */
  ride?: { car: 'truck' | 'van'; dx: number };
  /** Konvoy durana kadar pusuda bekler. */
  asleep?: boolean;
  /** Yola çıkana kadar binanın içindedir; görünmez ve vurulmaz. */
  indoors?: boolean;
}

export interface ConvoyDef {
  y: number;
  z: number;
  from: number;
  to: number;
  speed: number;
  /** Araçların görünmesinden önceki süre (sn). */
  delay: number;
}

/** Kaçan hedefin adı ve kaçışla ilgili metinler. */
export interface VipDef {
  flee: string;
  lost: string;
  /** Alarm olmasa da bu saniyede yola çıkar. */
  leaveAt?: number;
  /** Kaçış noktasında bekleme (sn). */
  board?: number;
}

export interface LevelDef {
  id: string;
  name: string;
  place: string;
  brief: string;
  goal: string;
  /** Yan görev bilgisi: menzil, rüzgâr ipucu. */
  tip: string;
  range: [number, number];
  /** deg: rüzgârın estiği yön; 90 = soldan sağa. */
  wind: { speed: number; deg: number; gust: number };
  perch: { y: number; color: number; tex: TexName };
  sky: SkyDef;
  ridge: { colors: number[]; height: number };
  fog: { color: number; near: number; far: number };
  light: { sun: number; sunInt: number; sky: number; ground: number; hemiInt: number; dir: [number, number, number] };
  tint: number;
  snow?: boolean;
  rain?: boolean;
  /** Fark edilme yoktur: üçüncü yıldız alarm yerine sağlığa bakar. */
  duel?: boolean;
  /** Saniye. Kaçan hedef etkisiz kalınca sayaç durur. */
  timeLimit?: number;
  convoy?: ConvoyDef;
  vip?: VipDef;
  practice?: boolean;
  mags: number;
  ground(x: number, z: number): number;
  groundTex: TexName;
  groundColor(x: number, z: number, h: number): number;
  build(b: LevelBuilder): void;
  people: PersonDef[];
  /** Kaçan hedefin izlediği yol; üçüncü sayı verilirse o yüksekliğe çıkar ya da iner. */
  escape?: [number, number, number?][];
  /** Panikleyen sivillerin çıkışları. */
  exits?: [number, number][];
}

import * as THREE from 'three';
import { mulberry, type Rng } from '../core/rng';
import type { Aabb } from '../gameplay/Ballistics';
import { GeometryBuilder } from '../rendering/GeometryBuilder';
import type { TexName } from '../rendering/Textures';
import type { LevelDef } from './types';

export interface Cover { x: number; y: number; z: number }
/** Vurulunca tepki veren nesne. */
export interface Prop {
  kind: 'lamp' | 'barrel' | 'engine';
  /** Dürbünde mesafenin altında görünen ad. */
  label: string;
  pos: THREE.Vector3;
  box: Aabb;
  alive: boolean;
  node?: THREE.Object3D;
  light?: THREE.PointLight;
  /** Lamba sönünce en yakın muhafızın bakmaya geldiği nokta. */
  lure?: [number, number];
}
/** Patlamanın dağıttığı ince siper. */
export interface Panel { node: THREE.Object3D; box: Aabb; pos: THREE.Vector3; dust: number[] }
export type Animated = (time: number, wind: THREE.Vector3) => void;

/** Kurşun geçiren malzemeler: hız kaybı ve saçılan parçaların rengi. */
const SOFT = {
  leaf: { loss: 0.05, dust: [0x5f9a45, 0x7fae4a, 0x466f35] },
  cloth: { loss: 0.08, dust: [0xd8d2b8, 0xa9ab7f] },
  wood: { loss: 0.28, dust: [0xc99a5e, 0x8a6238, 0xe0bd84] },
  sheet: { loss: 0.42, dust: [0xfff0b0, 0xffc252, 0xb8c0c4] },
};
type Soft = keyof typeof SOFT;

/** Harita yapı taşları: her parça hem görüntüyü hem mermi engelini üretir. */
export class LevelBuilder {
  readonly geo = new GeometryBuilder();
  readonly colliders: Aabb[] = [];
  readonly covers: Cover[] = [];
  readonly dynamic = new THREE.Group();
  readonly animated: Animated[] = [];
  readonly props: Prop[] = [];
  readonly panels: Panel[] = [];
  readonly rnd: Rng;

  constructor(readonly def: LevelDef) {
    this.rnd = mulberry(def.id.length * 131 + def.id.charCodeAt(0) * 7);
  }

  h(x: number, z: number) {
    return this.def.ground(x, z);
  }

  collide(x: number, y: number, z: number, w: number, h: number, d: number, metal = false, soft?: Soft) {
    const box: Aabb = { ...(soft ? SOFT[soft] : {}), minX: x - w / 2, maxX: x + w / 2, minY: y, maxY: y + h, minZ: z - d / 2, maxZ: z + d / 2, metal };
    this.colliders.push(box);
    return box;
  }

  solid(tex: TexName, x: number, y: number, z: number, w: number, h: number, d: number, color: number, soft: Soft | undefined = tex === 'wood' ? 'wood' : undefined) {
    this.geo.box(tex, x, y, z, w, h, d, color);
    this.collide(x, y, z, w, h, d, tex === 'metal' || tex === 'gun', soft);
  }

  private coverBehind(x: number, z: number, d: number, y = this.h(x, z)) {
    this.covers.push({ x, y, z: z - d / 2 - 0.55 });
  }

  /** Ön yüzü oyuncuya (+z) bakan bina. */
  building(o: {
    x: number; z: number; w: number; d: number; h: number; tex?: TexName; color: number; y?: number;
    roof?: 'flat' | 'gable-x' | 'gable-z'; roofTex?: TexName; roofColor?: number; roofH?: number;
    floors?: number; cols?: number; trim?: number; lit?: number; door?: number; shutters?: number; sides?: boolean;
  }) {
    const y = (o.y ?? this.h(o.x, o.z)) - 0.4;
    const h = o.h + 0.4;
    const tex = o.tex ?? 'plaster';
    const trim = o.trim ?? 0xe8e2d2;
    this.solid(tex, o.x, y, o.z, o.w, h, o.d, o.color);
    const top = y + h;
    const front = o.z + o.d / 2;
    this.geo.box('concrete', o.x, y, o.z, o.w + 0.16, 0.95, o.d + 0.16, trim);
    const roof = o.roof ?? 'flat';
    if (roof === 'flat') {
      const p = 0.55;
      this.geo.box('concrete', o.x, top, front - 0.15, o.w + 0.3, p, 0.4, trim);
      this.geo.box('concrete', o.x, top, o.z - o.d / 2 + 0.15, o.w + 0.3, p, 0.4, trim);
      this.geo.box('concrete', o.x - o.w / 2 + 0.15, top, o.z, 0.4, p, o.d, trim);
      this.geo.box('concrete', o.x + o.w / 2 - 0.15, top, o.z, 0.4, p, o.d, trim);
      this.collide(o.x, top, front - 0.15, o.w + 0.3, p, 0.4);
    } else {
      const rh = o.roofH ?? Math.min(o.w, o.d) * 0.28;
      const axis = roof === 'gable-x' ? 'x' : 'z';
      this.geo.gable(o.roofTex ?? 'tiles', tex, o.x, top, o.z, o.w + 0.8, rh, o.d + 0.8, axis, o.roofColor ?? 0xa8543a, o.color);
      for (let i = 0; i < 3; i++) {
        const k = 1 - (i + 0.5) / 3;
        this.collide(o.x, top + (rh * i) / 3, o.z, axis === 'x' ? o.w + 0.8 : o.w * k, rh / 3, axis === 'x' ? o.d * k : o.d + 0.8);
      }
    }
    const floors = o.floors ?? Math.max(1, Math.floor(o.h / 3.2));
    const cols = o.cols ?? Math.max(1, Math.floor(o.w / 3.2));
    const fh = o.h / floors;
    const doorCol = o.door ?? Math.floor(cols / 2);
    const pane = (cx: number, cy: number, cz: number, side: boolean) => {
      const lit = this.rnd() < (o.lit ?? 0);
      const sw = side ? 0.14 : 1.15, sd = side ? 1.15 : 0.14;
      this.geo.box('window', cx, cy, cz, sw, 1.4, sd, lit ? 0xffd9a0 : 0xffffff, { fit: true, glow: lit, ao: 1 });
      this.geo.box('concrete', cx, cy - 0.16, cz, side ? 0.4 : 1.5, 0.16, side ? 1.5 : 0.4, trim);
      if (o.shutters !== undefined) {
        const off = 0.86;
        if (side) for (const s of [-off, off]) this.geo.box('shutter', cx, cy, cz + s, 0.18, 1.4, 0.52, o.shutters, { fit: true });
        else for (const s of [-off, off]) this.geo.box('shutter', cx + s, cy, cz, 0.52, 1.4, 0.18, o.shutters, { fit: true });
      }
    };
    for (let f = 0; f < floors; f++) {
      const wy = y + 0.4 + f * fh + fh * 0.36;
      for (let c = 0; c < cols; c++) {
        const wx = o.x - o.w / 2 + ((c + 0.5) * o.w) / cols;
        if (f === 0 && c === doorCol) {
          this.geo.box('wood', wx, y + 0.4, front, 1.3, 2.2, 0.16, o.shutters ?? 0x6b4a32);
          this.geo.box('concrete', wx, y + 2.6, front, 1.7, 0.2, 0.3, trim);
        } else pane(wx, wy, front, false);
      }
      if (o.sides !== false) {
        const sc = Math.max(1, Math.floor(o.d / 4));
        for (let c = 0; c < sc; c++) {
          const wz = o.z - o.d / 2 + ((c + 0.5) * o.d) / sc;
          pane(o.x - o.w / 2, wy, wz, true);
          pane(o.x + o.w / 2, wy, wz, true);
        }
      }
    }
    return top;
  }

  /** Ön cepheden taşan, korkuluklu balkon. Dönen değer ayak basılan noktadır. */
  balcony(x: number, y: number, frontZ: number, w: number, color: number) {
    const d = 1.7;
    this.solid('concrete', x, y - 0.25, frontZ + d / 2, w, 0.25, d, color);
    this.solid('concrete', x, y, frontZ + d - 0.1, w, 0.85, 0.2, color);
    for (const s of [-1, 1]) this.geo.box('concrete', x + s * (w / 2 - 0.1), y, frontZ + d / 2, 0.2, 0.85, d, color);
    this.geo.box('plain', x, y, frontZ, 1.5, 2.3, 0.12, 0x2b2f3a, { ao: 1 });
  }

  crate(x: number, z: number, s = 1.3, color = 0xb98a54, y = this.h(x, z)) {
    this.solid('wood', x, y, z, s, s, s, color);
    this.geo.box('wood', x, y + s * 0.86, z, s + 0.08, s * 0.14, s + 0.08, 0x8a6238);
    this.geo.box('wood', x, y, z, s + 0.08, s * 0.14, s + 0.08, 0x8a6238);
    this.coverBehind(x, z, s, y);
  }

  container(x: number, z: number, color: number, y = this.h(x, z), alongX = true) {
    const w = alongX ? 12 : 2.5, d = alongX ? 2.5 : 12;
    this.solid('metal', x, y, z, w, 2.6, d, color, 'sheet');
    for (const s of [-1, 1]) {
      if (alongX) this.geo.box('gun', x + s * 6, y, z, 0.22, 2.68, 2.6, color);
      else this.geo.box('gun', x, y, z + s * 6, 2.6, 2.68, 0.22, color);
    }
    if (alongX) this.coverBehind(x + 4, z, d, y);
  }

  sandbags(x: number, z: number, w = 3, y = this.h(x, z), h = 1.05) {
    this.solid('sack', x, y, z, w, h, 0.8, 0xcdb27c);
    this.geo.box('sack', x, y + h, z, w * 0.62, 0.25, 0.7, 0xc2a56e);
    this.coverBehind(x, z, 0.8, y);
  }

  barrel(x: number, z: number, color = 0xb8442f, y = this.h(x, z)) {
    this.geo.cylinder('gun', x, y, z, 0.42, 1.15, color, 8);
    this.geo.cylinder('gun', x, y + 0.5, z, 0.45, 0.12, 0xe5e0d0, 8);
    this.collide(x, y, z, 0.76, 1.15, 0.76, true);
  }

  tree(x: number, z: number, s = 1, color = 0x5f9a45) {
    const y = this.h(x, z) - 0.2;
    this.geo.box('wood', x, y, z, 0.5 * s, 2.6 * s, 0.5 * s, 0x7b5638);
    this.geo.box('leaf', x, y + 2.1 * s, z, 3.3 * s, 1.7 * s, 3.3 * s, color);
    this.geo.box('leaf', x + 0.3 * s, y + 3.6 * s, z - 0.2 * s, 2.4 * s, 1.3 * s, 2.4 * s, color);
    this.geo.box('leaf', x - 0.7 * s, y + 2.7 * s, z + 0.8 * s, 2.6 * s, 1.4 * s, 2.4 * s, color);
    this.collide(x, y, z, 0.5 * s, 2.4 * s, 0.5 * s, false, 'wood');
    this.collide(x, y + 2.2 * s, z, 3 * s, 2.5 * s, 3 * s, false, 'leaf');
  }

  pine(x: number, z: number, s = 1, color = 0x44705a, snow = false) {
    const y = this.h(x, z) - 0.2;
    this.geo.box('wood', x, y, z, 0.45 * s, 1.6 * s, 0.45 * s, 0x5d4534);
    for (let i = 0; i < 5; i++) {
      const w = (3.2 - i * 0.62) * s;
      this.geo.box('leaf', x, y + (1.1 + i * 0.95) * s, z, w, 0.75 * s, w, color);
      if (snow) this.geo.box('snow', x, y + (1.85 + i * 0.95) * s, z, w * 0.86, 0.2 * s, w * 0.86, 0xf2f6ff);
    }
    this.collide(x, y + 1 * s, z, 2.1 * s, 4.4 * s, 2.1 * s, false, 'leaf');
  }

  palm(x: number, z: number, s = 1) {
    const y = this.h(x, z) - 0.1;
    for (let i = 0; i < 5; i++) this.geo.box('wood', x + i * 0.12, y + i * 1.1 * s, z, 0.42, 1.15 * s, 0.42, 0xa07b52);
    const ty = y + 5.5 * s;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      for (let j = 1; j < 4; j++) this.geo.box('leaf', x + 0.5 + Math.sin(a) * j * 0.75, ty + 0.25 - j * j * 0.13, z + Math.cos(a) * j * 0.75, 0.9, 0.22, 0.9, 0x6aa04c);
    }
    this.collide(x + 0.2, y, z, 0.6, 5.5 * s, 0.6, false, 'wood');
  }

  rock(x: number, z: number, s = 1, color = 0xb58a66) {
    const y = this.h(x, z) - 0.4 * s;
    this.solid('rock', x, y, z, 2.6 * s, 1.7 * s, 2 * s, color);
    this.geo.box('rock', x + 0.6 * s, y, z + 0.5 * s, 1.9 * s, 1.2 * s, 1.9 * s, color);
    this.geo.box('rock', x - 0.4 * s, y + 1.6 * s, z - 0.1 * s, 1.5 * s, 0.6 * s, 1.3 * s, color);
    this.coverBehind(x, z, 2 * s);
  }

  tower(x: number, z: number, h: number, color = 0x8a6a48, roof = 0x6d7f5a) {
    const y = this.h(x, z);
    for (const sx of [-1.4, 1.4]) for (const sz of [-1.4, 1.4]) {
      this.geo.box('wood', x + sx, y, z + sz, 0.3, h + 3, 0.3, color);
      this.collide(x + sx, y, z + sz, 0.3, h + 3, 0.3, false, 'wood');
    }
    for (const k of [0.33, 0.66]) { this.geo.box('wood', x, y + h * k, z + 1.4, 3, 0.2, 0.16, color); this.geo.box('wood', x, y + h * k, z - 1.4, 3, 0.2, 0.16, color); this.geo.box('wood', x + 1.4, y + h * k, z, 0.16, 0.2, 3, color); this.geo.box('wood', x - 1.4, y + h * k, z, 0.16, 0.2, 3, color); }
    this.solid('wood', x, y + h - 0.25, z, 3.5, 0.25, 3.5, color);
    this.solid('wood', x, y + h, z + 1.65, 3.5, 0.85, 0.18, color);
    this.geo.box('wood', x - 1.65, y + h, z, 0.18, 0.85, 3.5, color);
    this.geo.box('wood', x + 1.65, y + h, z, 0.18, 0.85, 3.5, color);
    this.geo.gable('metal', 'wood', x, y + h + 3, z, 4.4, 1.1, 4.4, 'x', roof, color);
    this.collide(x, y + h + 3, z, 4.2, 0.8, 4.2, true, 'sheet');
    this.geo.box('wood', x + 1.75, y, z + 0.6, 0.1, h, 0.6, 0xa98a62);
    return y + h;
  }

  waterTank(x: number, z: number, h: number, color = 0x6f98a8) {
    const y = this.h(x, z);
    for (const sx of [-1.7, 1.7]) for (const sz of [-1.7, 1.7]) this.geo.box('gun', x + sx, y, z + sz, 0.28, h, 0.28, 0x6b5a50);
    this.geo.box('gun', x, y + h * 0.5, z + 1.7, 3.6, 0.2, 0.2, 0x6b5a50);
    this.geo.cylinder('metal', x, y + h, z, 2.7, 3.6, color, 12);
    this.geo.cylinder('metal', x, y + h + 3.6, z, 2.9, 1.3, 0xa4593f, 12, 0.02);
    this.collide(x, y + h, z, 4.8, 4.2, 4.8, true);
  }

  truck(x: number, z: number, color = 0x5f7a52, alongX = true) {
    const y = this.h(x, z);
    const b = (dx: number, dy: number, dz: number, w: number, h: number, d: number, tex: TexName, c: number, fit = false) =>
      this.geo.box(tex, alongX ? x + dx : x + dz, y + dy, alongX ? z + dz : z + dx, alongX ? w : d, h, alongX ? d : w, c, { fit });
    b(0, 0.55, 0, 6.6, 0.4, 2.2, 'gun', 0x3a3f42);
    b(-2.4, 0.9, 0, 1.8, 1.7, 2.2, 'gun', color);
    b(-2.55, 1.7, 0, 1.6, 0.7, 2.24, 'window', 0xffffff, true);
    b(0.95, 0.95, 0, 4.6, 1.9, 2.3, 'cloth', 0xa9ab7f);
    for (const dx of [-2.3, 1, 2.4]) for (const dz of [-1, 1]) b(dx, 0, dz, 0.95, 0.95, 0.35, 'gun', 0x2b2d30);
    // Kabin ve şasi mermiyi durdurur, brandalı kasa durdurmaz
    const part = (dx: number, dy: number, w: number, h: number, soft?: Soft) =>
      this.collide(alongX ? x + dx : x, y + dy, alongX ? z : z + dx, alongX ? w : 2.3, h, alongX ? 2.3 : w, !soft, soft);
    part(0, 0.4, 6.6, 0.55);
    part(-2.4, 0.95, 1.8, 1.65);
    part(0.95, 0.95, 4.6, 1.9, 'cloth');
    if (alongX) this.coverBehind(x, z, 2.4);
  }

  tent(x: number, z: number, w: number, d: number, color: number) {
    const y = this.h(x, z);
    this.geo.gable('cloth', 'plain', x, y, z, w, 2.9, d, 'z', color, color);
    this.geo.box('plain', x, y, z + d / 2 + 0.02, 1.3, 1.9, 0.06, 0x3a322c);
    for (let i = 0; i < 3; i++) this.collide(x, y + i * 0.95, z, w * (0.84 - i * 0.32), 0.95, d, false, 'cloth');
    this.coverBehind(x, z, d);
  }

  fence(x0: number, z0: number, x1: number, z1: number, color = 0xb9a383) {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 3));
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    for (let i = 0; i < n; i++) {
      const x = x0 + ((x1 - x0) * (i + 0.5)) / n, z = z0 + ((z1 - z0) * (i + 0.5)) / n;
      const y = this.h(x, z), len = Math.hypot(x1 - x0, z1 - z0) / n;
      for (const k of [0.45, 0.95]) this.geo.box('wood', x, y + k, z, alongX ? len : 0.1, 0.16, alongX ? 0.1 : len, color);
      this.geo.box('wood', x - (alongX ? len / 2 : 0), y, z - (alongX ? 0 : len / 2), 0.2, 1.3, 0.2, color);
    }
  }

  wall(x0: number, z0: number, x1: number, z1: number, h: number, tex: TexName, color: number) {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, y = this.h(x, z) - 0.3;
    const w = alongX ? Math.abs(x1 - x0) : 0.5, d = alongX ? 0.5 : Math.abs(z1 - z0);
    this.solid(tex, x, y, z, w, h + 0.3, d, color);
    this.geo.box('concrete', x, y + h + 0.3, z, w + 0.2, 0.18, d + 0.2, 0xe2dccb);
  }

  stall(x: number, z: number, cloth: number, goods: number[]) {
    const y = this.h(x, z);
    for (const sx of [-1.7, 1.7]) for (const sz of [-0.9, 0.9]) this.geo.box('wood', x + sx, y, z + sz, 0.12, 2.3, 0.12, 0x8a6a48);
    this.geo.gable('cloth', 'cloth', x, y + 2.25, z, 4.2, 0.75, 2.7, 'x', cloth, cloth);
    this.solid('wood', x, y, z + 0.3, 3.6, 0.95, 1.2, 0xa27a4e);
    for (let i = 0; i < 6; i++) {
      const g = goods[i % goods.length];
      this.geo.box('leaf', x - 1.45 + i * 0.58, y + 0.95, z + 0.35, 0.46, 0.24, 0.8, g);
    }
    this.collide(x, y + 2.3, z, 4.2, 0.4, 2.7, false, 'cloth');
    this.coverBehind(x, z, 1.4);
  }

  lamp(x: number, z: number, h = 4.4, lit = false) {
    const y = this.h(x, z);
    this.geo.box('gun', x, y, z, 0.16, h, 0.16, 0x3d4448);
    this.geo.box('gun', x, y, z, 0.42, 0.4, 0.42, 0x3d4448);
    this.geo.box('plain', x, y + h, z, 0.5, 0.55, 0.5, lit ? 0xffdc9a : 0xf0ecd8, { glow: lit });
    this.geo.box('gun', x, y + h + 0.55, z, 0.62, 0.14, 0.62, 0x3d4448);
  }

  /** Sahneye sönük olmayan nokta ışık ekler. */
  glowLight(x: number, y: number, z: number, color: number, power: number, reach: number) {
    const l = new THREE.PointLight(color, power, reach, 1.6);
    l.position.set(x, y, z);
    this.dynamic.add(l);
    return l;
  }

  /** Kırılabilen sokak lambası: sönünce en yakın muhafız `lure` noktasına bakmaya gelir. */
  breakLamp(x: number, z: number, lure: [number, number], h = 5) {
    const y = this.h(x, z);
    this.geo.box('gun', x, y, z, 0.18, h, 0.18, 0x59636a);
    this.geo.box('gun', x, y, z, 0.5, 0.4, 0.5, 0x59636a);
    this.geo.box('gun', x, y + h + 0.7, z, 0.95, 0.16, 0.95, 0x59636a);
    const g = new GeometryBuilder();
    g.box('plain', 0, 0, 0, 0.72, 0.7, 0.72, 0xffd884, { glow: true });
    const node = g.build(false);
    node.position.set(x, y + h, z);
    this.dynamic.add(node);
    const light = this.glowLight(x, y + h - 0.3, z + 0.6, 0xffc46a, 170, 26);
    this.addProp({ kind: 'lamp', label: 'Lamba', node, light, lure, pos: new THREE.Vector3(x, y + h + 0.35, z), box: this.collide(x, y + h - 0.1, z, 0.9, 0.9, 0.9) });
  }

  /** Patlayan kırmızı yakıt varili. */
  fuelBarrel(x: number, z: number, y = this.h(x, z)) {
    const g = new GeometryBuilder();
    g.cylinder('gun', 0, 0, 0, 0.58, 1.55, 0xc8232c, 10);
    g.cylinder('gun', 0, 0.62, 0, 0.61, 0.3, 0xffd23f, 10);
    const node = g.build(true);
    node.position.set(x, y, z);
    this.dynamic.add(node);
    this.addProp({ kind: 'barrel', label: 'Yakıt varili', node, pos: new THREE.Vector3(x, y + 0.8, z), box: this.collide(x, y, z, 1.1, 1.55, 1.1, true) });
  }

  private addProp(p: Omit<Prop, 'alive'>) {
    const prop: Prop = { ...p, alive: true };
    prop.box.prop = prop;
    this.props.push(prop);
  }

  /** Kurşun geçiren, patlamada dağılan ince siper. */
  panel(x: number, z: number, w: number, h: number, soft: 'wood' | 'sheet', color: number, y = this.h(x, z)) {
    const g = new GeometryBuilder();
    g.box(soft === 'wood' ? 'wood' : 'metal', 0, 0, 0, w, h, 0.16, color);
    const node = g.build(true);
    node.position.set(x, y, z);
    this.dynamic.add(node);
    this.panels.push({ node, box: this.collide(x, y, z, w, h, 0.16, soft === 'sheet', soft), pos: new THREE.Vector3(x, y + h / 2, z), dust: SOFT[soft].dust });
  }

  /** Geniş, ışıklı penceresi oyuncuya bakan ahşap kulübe; içindeki kişi siluet olarak görünür. */
  hut(x: number, z: number, w: number, d: number, color: number, y = this.h(x, z)) {
    const h = 3.3, front = z + d / 2, win = Math.min(2.6, w - 1.6), side = (w - win) / 2;
    this.solid('wood', x, y, front, w, 1, 0.2, color);
    this.solid('wood', x, y + 2.75, front, w, h - 2.75, 0.2, color);
    for (const s of [-1, 1]) {
      this.solid('wood', x + s * (win / 2 + side / 2), y + 1, front, side, 1.75, 0.2, color);
      this.solid('wood', x + s * (w / 2), y, z, 0.2, h, d, color);
    }
    this.solid('wood', x, y, z - d / 2, w, h, 0.2, color);
    this.geo.box('plain', x, y + 0.2, z - d / 2 + 0.16, w - 0.4, h - 0.4, 0.06, 0xf2b84b, { glow: true });
    this.geo.gable('metal', 'wood', x, y + h, z, w + 0.8, 1.3, d + 0.8, 'x', 0x5c6a72, color);
    this.collide(x, y + h, z, w + 0.6, 0.6, d + 0.6, true, 'sheet');
  }

  /** Silindir depo: çarpışması kutu olarak yaklaşıktır. */
  tank(x: number, z: number, r: number, h: number, color: number, band = 0xc8232c) {
    const y = this.h(x, z);
    this.geo.cylinder('metal', x, y, z, r, h, color, 16);
    this.geo.cylinder('gun', x, y + h * 0.72, z, r + 0.08, h * 0.1, band, 16);
    this.geo.cylinder('metal', x, y + h, z, r + 0.15, r * 0.22, color, 16, r * 0.35);
    this.collide(x, y, z, r * 2, h, r * 1.42);
    this.collide(x, y, z, r * 1.42, h, r * 2);
  }

  /** Bacada titreyen alev. */
  flare(x: number, z: number, h: number) {
    const y = this.h(x, z);
    this.geo.cylinder('gun', x, y, z, 0.5, h, 0x59463f, 8);
    this.collide(x, y, z, 0.9, h, 0.9, true);
    const flames = [[1.3, 1.8, 0xe8602a], [0.85, 2.7, 0xffa53a], [0.45, 1.6, 0xffe9a0]].map(([w, fh, c]) => {
      const g = new GeometryBuilder();
      g.box('plain', 0, 0, 0, w, fh, w, c, { glow: true });
      const m = g.build(false);
      m.position.set(x, y + h, z);
      this.dynamic.add(m);
      return m;
    });
    const light = this.glowLight(x, y + h + 1.5, z + 1, 0xff8a3a, 260, 60);
    this.animated.push((t, wind) => {
      flames.forEach((m, i) => {
        m.scale.y = 0.8 + 0.25 * Math.sin(t * (9 + i * 4) + i) + 0.12 * Math.sin(t * 23 + i * 2);
        m.rotation.z = -wind.x * 0.05;
        m.rotation.y = Math.floor(t * 8 + i) * 0.7;
      });
      light.intensity = 240 + 50 * Math.sin(t * 13);
    });
  }

  helicopter(x: number, y: number, z: number, color = 0x3f5148) {
    const g = this.geo;
    g.box('gun', x, y + 0.7, z, 5, 2.2, 2.3, color);
    g.box('window', x - 2.3, y + 1.4, z, 1.1, 1.3, 2.1, 0xffffff, { fit: true });
    g.box('plain', x + 0.3, y + 0.8, z + 1.17, 1.5, 1.8, 0.06, 0x1a2026);
    g.box('gun', x + 5, y + 1.9, z, 5.4, 0.6, 0.6, color);
    g.box('gun', x + 7.5, y + 1.9, z, 0.7, 2, 0.2, 0xd63638);
    g.box('gun', x, y + 2.9, z, 0.5, 0.6, 0.5, 0x2b2d30);
    for (const s of [-0.9, 0.9]) { g.box('gun', x, y, z + s, 4.6, 0.14, 0.16, 0x2b2d30); for (const k of [-1.4, 1.4]) g.box('gun', x + k, y, z + s, 0.12, 0.8, 0.12, 0x2b2d30); }
    this.collide(x, y + 0.7, z, 5.6, 2.2, 2.3, true);
    const r = new GeometryBuilder();
    r.box('gun', 0, 0, 0, 11, 0.09, 0.42, 0x2b2d30);
    r.box('gun', 0, 0, 0, 0.42, 0.09, 11, 0x2b2d30);
    const rotor = r.build(false);
    rotor.position.set(x, y + 3.5, z);
    this.dynamic.add(rotor);
    this.animated.push((t) => { rotor.rotation.y = t * 17; });
  }

  /** Rüzgârı okumak için bayrak: yönü ve dalgası gerçek rüzgârı gösterir. */
  flag(x: number, z: number, h: number, color: number, y = this.h(x, z)) {
    this.geo.box('gun', x, y, z, 0.14, h, 0.14, 0xe0ddd2);
    const g = new THREE.PlaneGeometry(2.4, 1.3, 8, 1);
    g.translate(1.25, 0, 0);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
    m.position.set(x, y + h - 0.75, z);
    this.dynamic.add(m);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const base = Float32Array.from(pos.array);
    this.animated.push((t, wind) => {
      const sp = Math.hypot(wind.x, wind.z);
      m.rotation.y = Math.atan2(-wind.z, wind.x);
      const lift = Math.min(1, sp / 6);
      for (let i = 0; i < pos.count; i++) {
        const px = base[i * 3], k = px / 2.45;
        pos.setXYZ(i, px * (0.25 + 0.75 * lift), base[i * 3 + 1] - k * (1 - lift) * 1.7, Math.sin(px * 3 - t * (3 + sp)) * 0.2 * k);
      }
      pos.needsUpdate = true;
    });
  }

  turbine(x: number, z: number, h: number) {
    const y = this.h(x, z);
    this.geo.cylinder('plain', x, y - 0.5, z, 0.9, h + 0.5, 0xf0eee6, 8, 0.5);
    this.geo.box('plain', x, y + h - 0.5, z, 1.2, 1.2, 2.8, 0xf0eee6);
    this.collide(x, y, z, 1.3, h, 1.3, true);
    const rotor = new GeometryBuilder();
    rotor.box('plain', 0, -0.4, 0, 0.8, 0.8, 0.7, 0xd8503a);
    const hub = rotor.build(true);
    for (let i = 0; i < 3; i++) {
      const g = new GeometryBuilder();
      g.box('plain', 0, 0.3, 0, 0.75, 9, 0.18, 0xf0eee6);
      g.box('plain', 0, 8.3, 0, 0.77, 1, 0.2, 0xd8503a);
      const blade = g.build(true);
      blade.rotation.z = (i * Math.PI * 2) / 3;
      hub.add(blade);
    }
    hub.position.set(x, y + h + 0.1, z + 1.8);
    this.dynamic.add(hub);
    const ph = this.rnd() * 6;
    this.animated.push((t, wind) => { hub.rotation.z = -(ph + t * (0.3 + Math.hypot(wind.x, wind.z) * 0.12)); });
  }

  water(x0: number, x1: number, z0: number, z1: number, y: number, color: number) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        base: { value: new THREE.Color(color) }, time: { value: 0 },
        fogC: { value: new THREE.Color(this.def.fog.color) }, fogR: { value: new THREE.Vector2(this.def.fog.near, this.def.fog.far) },
      },
      vertexShader: `varying vec3 w; varying float dist; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; vec4 v = viewMatrix * p; dist = -v.z; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `
        varying vec3 w; varying float dist; uniform vec3 base, fogC; uniform vec2 fogR; uniform float time;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.54); }
        void main(){
          vec2 c = floor(w.xz * vec2(1., 2.));
          float t = floor(time * 3. + h(c) * 9.);
          float r = h(c + t * .37);
          float band = sin(w.z * .5 + time + sin(w.x * .22) * 2.);
          vec3 col = base * (.92 + .1 * step(.2, band));
          col = mix(col, vec3(.8, .92, .95), step(.965, r) * .65 * (1. - smoothstep(120., 320., dist)));
          col = mix(col, fogC, smoothstep(fogR.x, fogR.y, dist));
          gl_FragColor = vec4(col, 1.);
        }`,
    });
    this.dynamic.add(new THREE.Mesh(g, mat));
    this.animated.push((t) => { mat.uniforms.time.value = t; });
  }

  /** Alanı boş bırakarak rastgele ağaç/kaya serpiştirir. */
  scatter(n: number, area: [number, number, number, number], free: (x: number, z: number) => boolean, put: (x: number, z: number, r: number) => void) {
    let placed = 0;
    for (let i = 0; i < n * 8 && placed < n; i++) {
      const x = area[0] + this.rnd() * (area[1] - area[0]);
      const z = area[2] + this.rnd() * (area[3] - area[2]);
      if (!free(x, z)) continue;
      put(x, z, this.rnd());
      placed++;
    }
  }
}

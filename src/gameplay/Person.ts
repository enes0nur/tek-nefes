import * as THREE from 'three';
import { angleDiff, damp } from '../core/rng';
import type { Outfit, PersonDef } from '../levels/types';
import type { BoxBatch } from '../rendering/BoxBatch';
import { BODY_SCALE, detached, JOINTS, SIDE, type FrameId } from './Anatomy';
import { segmentAabb, type Aabb } from './Ballistics';

export type State = 'patrol' | 'suspect' | 'cover' | 'fight' | 'flee' | 'lure' | 'cower' | 'bleed' | 'dead' | 'gone';
export type Part = 'head' | 'torso' | 'arm' | 'leg';
export interface BodyHit { t: number; part: Part; frame: FrameId }

const box = (w: number, y0: number, y1: number, d: number): Aabb => ({ minX: -w, maxX: w, minY: y0, maxY: y1, minZ: -d, maxZ: d });
// Çerçeve uzayında; görünen kutularla aynı yerde, kafa bir miktar cömert.
const HEAD = box(0.19, 0.66, 1.1, 0.19);
const TORSO = box(0.27, -0.06, 0.66, 0.17);
const ARM = box(0.09, -0.54, 0.05, 0.1);
const LEG = box(0.115, -0.78, 0.02, 0.15);
const PLATE_HEAD = box(0.21, 1.3, 1.74, 0.08);
const PLATE = box(0.36, 0.38, 1.3, 0.08);

const M = new THREE.Matrix4();
const L = new THREE.Matrix4();
const R = new THREE.Matrix4();
const E = new THREE.Euler();
const Q = new THREE.Quaternion();
const INV = new THREE.Matrix4();
const PA = new THREE.Vector3();
const PB = new THREE.Vector3();
const FLESH = 0xa3232c;
const DEEP = 0x6e1119;
const BONE = 0xf3ead2;

/** Kopan parça: dünyada ayrı bir cisim olarak uçar ve yerde kalır. */
export interface Gib { frame: FrameId | 'gun'; level: number; pos: THREE.Vector3; rot: THREE.Quaternion; vel: THREE.Vector3; spin: THREE.Vector3; rest: boolean }
export interface Scar { f: FrameId; p: THREE.Vector3; s: number }

/** Parçalı hitbox'lı (kafa, gövde, bacak) voksel karakter. */
export class Person {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw: number;
  state: State = 'patrol';
  hp: number;
  crouch = 0;
  aim = 0;
  /** Durum içi sayaç. */
  timer = 0;
  wp = 0;
  wait: number;
  phase = Math.random() * 6;
  deadT = 0;
  fallYaw = 0;
  alerted = false;
  shoutT = -1;
  noticed = false;
  shots = 0;
  goal: THREE.Vector3 | null = null;
  route: [number, number, number?][] = [];
  spot = 0;
  /** Keskin nişancının parlaması: 0 yok, 1 kısa, 2 sabit nişan. */
  glint = 0;
  readonly homeYaw: number;
  /** Çerçevelerin dünya matrisleri; çizim, isabet ve X-ray aynı pozu kullanır. */
  readonly frames = Array.from({ length: 5 }, () => new THREE.Matrix4());
  /** Çerçeve başına kopma seviyesi; 9 sağlam demektir. */
  readonly severed = [9, 9, 9, 9, 9];
  readonly broken = [false, false, false, false, false];
  readonly gibs: Gib[] = [];
  readonly scars: Scar[] = [];
  /** Görev için etkisiz sayılır: ölümcül yaralı ya da silahını düşürmüş. */
  out = false;
  disarmed = false;
  bleedT = 0;
  /** Konvoy aracının içinde. */
  riding: boolean;
  asleep: boolean;
  indoors: boolean;
  /** Kaçış noktasında beklediği süre. */
  boardT = 0;
  pool = 0;
  private walk = 0;
  private flash = 0;

  constructor(readonly def: PersonDef, ground: (x: number, z: number) => number) {
    const [x, z] = def.path[0];
    this.pos.set(x, def.y ?? ground(x, z), z);
    if (def.spots) this.pos.set(...def.spots[0]);
    this.riding = !!def.ride;
    this.asleep = !!def.asleep;
    this.indoors = !!def.indoors;
    if (this.riding || this.asleep) this.crouch = 1;
    this.homeYaw = this.yaw = ((def.face ?? 0) * Math.PI) / 180;
    this.wait = 0.5 + Math.random() * (def.wait ?? 2);
    this.hp = def.role === 'heavy' ? 200 : 100;
  }

  get alive() {
    return this.state !== 'dead' && this.state !== 'gone';
  }
  get lame() {
    return this.broken[3] || this.broken[4] || this.severed[3] < 9 || this.severed[4] < 9;
  }
  get armed() {
    return !this.disarmed && (this.def.role === 'guard' || this.def.role === 'heavy' || this.def.role === 'sniper');
  }
  get soldier() {
    return this.def.role !== 'civil' && this.def.role !== 'plate';
  }
  headPos(out: THREE.Vector3) {
    return out.set(this.pos.x, this.pos.y + (1.64 - this.crouch * 0.72) * BODY_SCALE, this.pos.z);
  }

  turn(target: number, dt: number, rate = 6) {
    this.yaw += angleDiff(this.yaw, target) * (1 - Math.exp(-rate * dt));
  }

  /** Düz çizgide yürür; hedefe varınca true döner. */
  moveTo(x: number, z: number, speed: number, dt: number): boolean {
    const dx = x - this.pos.x, dz = z - this.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.08) {
      this.vel.set(0, 0, 0);
      return true;
    }
    this.turn(Math.atan2(dx, dz), dt, 9);
    const s = Math.min(speed, d / dt);
    this.vel.set((dx / d) * s, 0, (dz / d) * s);
    this.pos.addScaledVector(this.vel, dt);
    this.walk += s * dt * 4.2;
    return false;
  }

  /** Mermi parçasının vücuda ilk değdiği yer. Kollar tüfeği tuttuğu pozda sınanır. */
  hit(a: THREE.Vector3, b: THREE.Vector3): BodyHit | null {
    if (!this.alive || this.indoors || (this.def.role === 'plate' && this.deadT > 0)) return null;
    const { x, z } = this.pos;
    if (Math.min(a.z, b.z) - 1.2 > z || Math.max(a.z, b.z) + 1.2 < z || Math.min(a.x, b.x) - 1.2 > x || Math.max(a.x, b.x) + 1.2 < x) return null;
    let best: BodyHit | null = null;
    const test = (m: THREE.Matrix4, part: Part, bb: Aabb, frame: FrameId) => {
      INV.copy(m).invert();
      PA.copy(a).applyMatrix4(INV);
      PB.copy(b).applyMatrix4(INV);
      const t = segmentAabb(PA.x, PA.y, PA.z, PB.x, PB.y, PB.z, bb);
      if (t >= 0 && (!best || t < best.t)) best = { t, part, frame };
    };
    if (this.def.role === 'plate') {
      M.makeTranslation(x, this.pos.y + 0.12, z);
      test(M, 'head', PLATE_HEAD, 0);
      test(M, 'torso', PLATE, 0);
      return best;
    }
    this.pose();
    if (this.severed[0] > 2) test(this.frames[0], 'head', HEAD, 0);
    test(this.frames[0], 'torso', TORSO, 0);
    for (const f of [1, 2, 3, 4] as const) {
      const lv = this.severed[f];
      if (lv === 0) continue;
      const bb = f < 3 ? ARM : LEG;
      const j = lv < 9 ? JOINTS.find((k) => k.f === f && k.level === lv)! : null;
      test(this.frames[f], f < 3 ? 'arm' : 'leg', j ? { ...bb, minY: j.y } : bb, f);
    }
    return best;
  }

  /** Eklemden kopan parçayı ayrı bir cisme dönüştürür. */
  sever(f: FrameId, level: number, push: THREE.Vector3) {
    if (this.severed[f] <= level) return;
    this.severed[f] = level;
    const j = JOINTS.find((k) => k.f === f && k.level === level)!;
    const pos = new THREE.Vector3(0, j.y, 0).applyMatrix4(this.frames[f]);
    this.toss(f, level, pos, new THREE.Quaternion().setFromRotationMatrix(R.extractRotation(this.frames[f])), push);
  }

  dropGun(push: THREE.Vector3) {
    if (this.disarmed) return;
    const had = this.armed;
    this.disarmed = true;
    if (had) this.toss('gun', 0, new THREE.Vector3(0.06, 0.3, 0.36).applyMatrix4(this.frames[0]), new THREE.Quaternion().setFromRotationMatrix(R.extractRotation(this.frames[0])), push.clone().multiplyScalar(0.35));
  }

  private toss(frame: Gib['frame'], level: number, pos: THREE.Vector3, rot: THREE.Quaternion, push: THREE.Vector3) {
    const r = () => (Math.random() - 0.5) * 2;
    this.gibs.push({ frame, level, pos, rot, vel: push.clone().add(PA.set(r() * 0.8, 2.4 + Math.random(), r() * 0.5)), spin: new THREE.Vector3(r() * 7, r() * 4, r() * 7), rest: false });
  }

  updateGibs(dt: number, floor: (x: number, z: number) => number) {
    for (const g of this.gibs) {
      if (g.rest) continue;
      g.vel.y -= 9.81 * dt;
      g.pos.addScaledVector(g.vel, dt);
      const a = g.spin.length();
      if (a > 0.01) g.rot.premultiply(Q.setFromAxisAngle(PA.copy(g.spin).divideScalar(a), a * dt));
      const y = Math.max(floor(g.pos.x, g.pos.z), Math.abs(g.pos.x - this.pos.x) < 1.3 && Math.abs(g.pos.z - this.pos.z) < 1.3 ? this.pos.y : -99) + 0.09;
      if (g.pos.y < y) {
        g.pos.y = y;
        g.vel.y *= -0.28;
        g.vel.x *= 0.55; g.vel.z *= 0.55;
        g.spin.multiplyScalar(0.45);
        if (Math.abs(g.vel.y) < 0.5) g.rest = true;
      }
    }
  }

  kill(dirX: number, dirZ: number) {
    this.state = 'dead';
    this.deadT = 0.0001;
    this.glint = 0;
    this.vel.set(0, 0, 0);
    this.fallYaw = Math.atan2(dirX, dirZ);
  }

  shootFlash() {
    this.flash = 0.07;
  }

  /** Görsel durumların yumuşatılması. */
  animate(dt: number) {
    this.flash -= dt;
    if (this.deadT > 0) {
      this.deadT += dt;
      if (this.def.role === 'plate' && this.deadT > 2.2) this.deadT = 0;
    }
    if (this.state === 'cower' || this.state === 'bleed') this.crouch = damp(this.crouch, 1, this.state === 'bleed' ? 3 : 8, dt);
    else if (this.lame) this.crouch = damp(this.crouch, 1, 9, dt);
    if (this.state === 'dead' && this.deadT > 0.8 && this.scars.length) this.pool = Math.min(1, this.pool + dt * 0.35);
    this.phase += dt;
  }

  private get moving() {
    return this.vel.lengthSq() > 0.01;
  }

  /** Gövde ve uzuv matrislerini güncel duruma göre kurar. */
  pose() {
    const fall = this.state === 'dead' ? Math.min(1, (this.deadT * 2.1) ** 2) : 0;
    M.makeRotationY(this.yaw);
    if (this.state === 'bleed') M.multiply(R.makeRotationX(Math.sin(this.phase * 9) * 0.03 + 0.28 * this.crouch));
    if (fall > 0) {
      // Vuruş yönüne doğru, ayakları etrafında devrilir
      Q.setFromAxisAngle(PA.set(Math.cos(this.fallYaw), 0, -Math.sin(this.fallYaw)), fall * 1.5);
      M.premultiply(L.makeRotationFromQuaternion(Q));
    }
    M.multiply(R.makeScale(BODY_SCALE, BODY_SCALE, BODY_SCALE));
    M.setPosition(this.pos.x, this.pos.y + fall * 0.16 * BODY_SCALE, this.pos.z);
    const run = this.vel.lengthSq() > 5;
    const swing = this.moving ? Math.sin(this.walk) * (run ? 0.95 : 0.55) : 0;
    const bob = this.moving ? Math.abs(Math.cos(this.walk)) * 0.04 : Math.sin(this.phase * 1.8) * 0.008;
    const legH = 0.78 - this.crouch * 0.72 * (1 - fall * 0.8);
    this.frames[0].copy(M).multiply(R.makeTranslation(0, legH + bob, 0));
    for (const f of [3, 4] as const) {
      const s = SIDE[f];
      E.set(this.broken[f] ? -0.5 : swing * s, 0, this.broken[f] ? s * 0.45 : 0);
      R.makeRotationFromEuler(E).setPosition(s * 0.13, legH, 0);
      this.frames[f].multiplyMatrices(M, R).multiply(L.makeScale(1, legH / 0.78, 1));
    }
    const up = this.aim;
    for (const f of [1, 2] as const) {
      const s = SIDE[f];
      const hurt = this.broken[f] || this.disarmed || this.state === 'bleed';
      const rest = this.armed ? -0.75 : this.state === 'cower' && !hurt ? -2.6 : -swing * s * 0.9;
      if (this.broken[f]) E.set(0.15, 0, s * 0.3);
      else if (this.state === 'bleed' || this.disarmed) E.set(-1.0, -s * 0.8, 0); // yarasını tutar
      else E.set(rest * (1 - up) - 1.5 * up, this.armed ? -s * 0.35 : 0, 0);
      R.makeRotationFromEuler(E).setPosition(s * 0.32, 0.58, 0);
      this.frames[f].multiplyMatrices(this.frames[0], R);
    }
  }

  private get colors() {
    const o = this.def.outfit ?? ({ kind: 'uniform' } as Outfit);
    const c = { shirt: 0x2f5560, pants: 0x3b4148, boots: 0x20242a, trim: 0xe5dcc2, hand: 0x20242a };
    if (this.def.role === 'heavy') { c.shirt = 0x4b4f57; c.pants = 0x34383f; c.trim = 0xe08a2e; }
    if (o.kind === 'winter') { c.shirt = 0x5d3f4c; c.pants = 0x433b4c; c.trim = 0xd8412f; }
    if (o.kind === 'civil') { c.shirt = o.shirt; c.pants = o.pants; c.boots = 0x4a3528; c.hand = 0xe2a67c; }
    return { o, c };
  }

  /** Uzvun `from`..`to` arası parçalarını çizer (0 üst, 1 alt, 2 uç). */
  private limb(b: BoxBatch, m: THREE.Matrix4, f: FrameId, from: number, to: number) {
    const { o, c } = this.colors;
    const seg = (i: number, y: number, w: number, h: number, d: number, col: number, z = 0) => {
      if (i < from || i >= to) return;
      if (i > 0 && this.broken[f]) {
        // Kırık kemik: alt parça eklemden yana sarkar
        const jy = f < 3 ? -0.21 : -0.38;
        R.makeRotationZ(SIDE[f] * 0.75).setPosition(0, jy, 0);
        L.multiplyMatrices(m, R);
        b.add(L, 0, y - jy, z, w, h, d, col);
      } else b.add(m, 0, y, z, w, h, d, col);
    };
    if (f < 3) {
      seg(0, -0.09, 0.155, 0.25, 0.175, c.shirt);
      seg(1, -0.31, 0.145, 0.2, 0.165, c.shirt);
      seg(2, -0.47, 0.13, 0.12, 0.14, c.hand);
      if (o.kind === 'civil' && o.bag !== undefined && f === 2) seg(2, -0.72, 0.12, 0.34, 0.46, o.bag);
    } else {
      seg(0, -0.17, 0.205, 0.38, 0.235, c.pants);
      seg(1, -0.51, 0.195, 0.3, 0.22, c.pants);
      seg(2, -0.71, 0.21, 0.14, 0.31, c.boots, 0.04);
    }
  }

  private head(b: BoxBatch, m: THREE.Matrix4) {
    const { o } = this.colors;
    const role = this.def.role, skin = 0xe2a67c;
    b.add(m, 0, 0.7, 0, 0.16, 0.08, 0.16, skin);
    b.add(m, 0, 0.86, 0, 0.32, 0.32, 0.32, skin);
    b.add(m, -0.08, 0.88, 0.165, 0.06, 0.07, 0.01, 0x1c1a1e);
    b.add(m, 0.08, 0.88, 0.165, 0.06, 0.07, 0.01, 0x1c1a1e);
    if (o.kind === 'civil') {
      b.add(m, 0, 0.95, -0.04, 0.36, 0.2, 0.3, o.hair ?? 0x3a2a20);
      if (o.hat !== undefined) { b.add(m, 0, 1.03, 0, 0.54, 0.05, 0.54, o.hat); b.add(m, 0, 1.13, 0, 0.34, 0.18, 0.34, o.hat); }
    } else if (role === 'heavy') {
      b.add(m, 0, 0.98, -0.01, 0.4, 0.2, 0.4, 0x565b63); b.add(m, 0, 0.89, 0.17, 0.34, 0.1, 0.06, 0xf09a34);
    } else if (o.kind === 'winter') {
      b.add(m, 0, 0.93, -0.03, 0.4, 0.34, 0.36, 0xd8412f); b.add(m, 0, 0.76, 0.02, 0.36, 0.13, 0.34, 0xd8412f);
    } else {
      b.add(m, 0, 1.03, -0.01, 0.37, 0.13, 0.37, 0xd8412f); b.add(m, 0.05, 1.1, -0.03, 0.26, 0.06, 0.28, 0xd8412f); b.add(m, 0, 0.99, 0.19, 0.3, 0.04, 0.1, 0x1c1a1e);
    }
  }

  private gun(b: BoxBatch, m: THREE.Matrix4) {
    const long = this.def.role === 'sniper' ? 1.35 : 0.85;
    b.add(m, 0, 0, 0, 0.07, 0.11, 0.5, 0x5a4332);
    b.add(m, 0, 0.03, long / 2, 0.05, 0.06, long, 0x23272c);
    if (this.def.role === 'sniper') b.add(m, 0, 0.13, 0.12, 0.07, 0.08, 0.34, 0x23272c);
    return long;
  }

  /** Kopma yüzeyi: et, ortasında kemik. */
  private stump(b: BoxBatch, m: THREE.Matrix4, f: FrameId, y: number, dir: number) {
    const w = f === 0 ? 0.17 : f < 3 ? 0.14 : 0.19;
    b.add(m, 0, y + dir * 0.015, 0, w, 0.05, w, FLESH);
    b.add(m, 0, y + dir * 0.045, 0, w * 0.6, 0.04, w * 0.6, DEEP);
    b.add(m, 0, y + dir * 0.06, 0, w * 0.26, 0.07, w * 0.26, BONE);
  }

  /** `ghost`: X-ray'deki saydam dış hat; yara ve işaret çizilmez. */
  draw(b: BoxBatch, glow: BoxBatch | null) {
    if (this.state === 'gone' || this.indoors) return;
    if (this.def.role === 'plate') return this.drawPlate(b);
    this.pose();
    const { o, c } = this.colors;
    const role = this.def.role;
    const B = this.frames[0];
    for (const f of [1, 2, 3, 4] as const) this.limb(b, this.frames[f], f, 0, Math.min(3, this.severed[f]));
    if (o.kind === 'civil' && o.skirt) b.add(B, 0, -0.12, 0, 0.5, 0.42, 0.36, c.pants);
    b.add(B, 0, 0.31, 0, 0.5, 0.64, 0.28, c.shirt);
    b.add(B, 0, 0.03, 0, 0.52, 0.09, 0.3, 0x2a2622);
    if (this.soldier && role !== 'hvt') {
      b.add(B, 0, 0.36, 0.02, role === 'heavy' ? 0.58 : 0.44, 0.4, 0.34, role === 'heavy' ? 0x6d727a : 0x27434c);
      b.add(B, -0.12, 0.26, 0.2, 0.12, 0.14, 0.05, c.trim);
      b.add(B, 0.12, 0.26, 0.2, 0.12, 0.14, 0.05, c.trim);
      b.add(B, 0, 0.4, -0.22, 0.32, 0.4, 0.14, 0x55493a);
    } else if (o.kind === 'civil') b.add(B, 0, 0.4, 0.145, 0.1, 0.4, 0.02, 0xf2ead8);
    if (this.severed[0] > 2) this.head(b, B);
    if (this.armed) {
      const up = this.aim;
      E.set((1 - up) * 0.65, 0, 0);
      R.makeRotationFromEuler(E).setPosition(0.06, 0.3 + up * 0.28, 0.34 + up * 0.1);
      L.multiplyMatrices(B, R);
      const long = this.gun(b, L);
      if (glow && this.flash > 0) glow.add(L, 0, 0.03, long + 0.15, 0.36, 0.36, 0.3, 0xffe9a8);
    }
    if (!glow) return;
    this.drawDamage(b);
    if (this.state === 'suspect' || this.state === 'lure' || (this.alerted && this.shoutT > 0 && !this.out)) this.drawMark(glow, (2.15 - this.crouch * 0.72) * BODY_SCALE + 0.15, this.alerted ? 0xff5a3c : 0xffd23f);
  }

  private drawDamage(b: BoxBatch) {
    for (const f of [0, 1, 2, 3, 4] as const) {
      if (this.severed[f] > 2) continue;
      const j = JOINTS.find((k) => k.f === f && k.level === this.severed[f])!;
      this.stump(b, this.frames[f], f, j.y, f === 0 ? 1 : -1);
    }
    for (const w of this.scars) {
      if (detached(w.f, w.p.y, this.severed)) continue;
      b.add(this.frames[w.f], w.p.x, w.p.y, w.p.z, w.s, w.s, w.s, FLESH);
      b.add(this.frames[w.f], w.p.x, w.p.y, w.p.z, w.s * 0.55, w.s * 0.55, w.s * 1.12, DEEP);
    }
    for (const g of this.gibs) {
      M.compose(g.pos, g.rot, PA.set(BODY_SCALE, BODY_SCALE, BODY_SCALE));
      if (g.frame === 'gun') { this.gun(b, M); continue; }
      const j = JOINTS.find((k) => k.f === g.frame && k.level === g.level)!;
      M.multiply(R.makeTranslation(0, -j.y, 0));
      if (g.frame === 0) this.head(b, M);
      else {
        const m = M.clone(), whole = this.broken[g.frame];
        this.broken[g.frame] = false;
        this.limb(b, m, g.frame, g.level, 3);
        this.broken[g.frame] = whole;
        M.copy(m);
      }
      this.stump(b, M, g.frame, j.y, g.frame === 0 ? -1 : 1);
    }
    if (this.pool > 0) {
      const p = this.pool, x = this.pos.x + Math.sin(this.fallYaw) * 0.8, z = this.pos.z + Math.cos(this.fallYaw) * 0.8, y = this.pos.y + 0.02;
      b.add(null, x, y, z, 1.1 * p, 0.03, 0.8 * p, 0x7d141c);
      b.add(null, x + 0.3 * p, y, z + 0.25 * p, 0.8 * p, 0.034, 0.7 * p, 0x8a1922);
      b.add(null, x - 0.4 * p, y, z - 0.12 * p, 0.7 * p, 0.026, 0.55 * p, 0x7d141c);
    }
  }

  /** Baş üstü işaret: şüphe için soru, alarm için ünlem. */
  private drawMark(glow: BoxBatch, y: number, color: number) {
    M.makeTranslation(this.pos.x, this.pos.y + y, this.pos.z);
    glow.add(M, 0, 0, 0, 0.12, 0.12, 0.12, color);
    if (this.alerted) glow.add(M, 0, 0.36, 0, 0.12, 0.46, 0.12, color);
    else {
      glow.add(M, 0, 0.24, 0, 0.12, 0.2, 0.12, color);
      glow.add(M, 0.12, 0.42, 0, 0.12, 0.2, 0.12, color);
      glow.add(M, 0, 0.56, 0, 0.32, 0.12, 0.12, color);
      glow.add(M, -0.14, 0.46, 0, 0.12, 0.14, 0.12, color);
    }
  }

  private drawPlate(b: BoxBatch) {
    const f = this.deadT > 0 ? Math.min(1, this.deadT * 7) * (1 - Math.min(1, Math.max(0, this.deadT - 1.9) / 0.3)) : 0;
    E.set(-f * 1.45, 0, 0);
    M.makeRotationFromEuler(E).setPosition(this.pos.x, this.pos.y + 0.12, this.pos.z);
    b.add(M, 0, 0.2, 0, 0.1, 0.5, 0.08, 0x6b4a32);
    b.add(M, 0, 0.84, 0, 0.72, 0.92, 0.08, 0xf4efe0);
    b.add(M, 0, 0.84, 0.045, 0.46, 0.6, 0.02, 0xd8412f);
    b.add(M, 0, 0.84, 0.06, 0.2, 0.28, 0.02, 0xf4efe0);
    b.add(M, 0, 1.52, 0, 0.42, 0.44, 0.08, 0xf4efe0);
    b.add(M, 0, 1.52, 0.045, 0.22, 0.24, 0.02, 0xd8412f);
    M.makeTranslation(this.pos.x, this.pos.y, this.pos.z);
    b.add(M, 0, 0.08, 0, 1, 0.16, 0.4, 0x5a4332);
  }
}

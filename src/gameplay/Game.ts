import * as THREE from 'three';
import { Sfx } from '../core/Audio';
import type { Input } from '../core/Input';
import { clamp, damp, smooth } from '../core/rng';
import type { SaveData } from '../core/Save';
import { LevelBuilder, type Prop } from '../levels/LevelBuilder';
import type { LevelDef } from '../levels/types';
import { BoxBatch } from '../rendering/BoxBatch';
import { disposeTree, GeometryBuilder } from '../rendering/GeometryBuilder';
import { Particles } from '../rendering/Particles';
import type { Pipeline } from '../rendering/Pipeline';
import { Rifle } from '../rendering/Rifle';
import { makeRidges, makeSky } from '../rendering/Sky';
import { XRay } from '../rendering/XRay';
import { texture, textureMeters } from '../rendering/Textures';
import { driftAngle, holdAngle, MIN_PIERCE_SPEED, pierce, segmentAabb, stepBullet, zeroAngle, type Aabb } from './Ballistics';
import { Convoy } from './Convoy';
import { lure, makeAlert, makeSuspicious, suppressSniper, updatePerson, type World } from './EnemyAI';
import { JOINTS, judge, traceWound } from './Anatomy';
import { Person, type BodyHit, type Part } from './Person';
import { rifleStats, type RifleStats } from './Upgrades';

export interface Result {
  win: boolean;
  reason: string;
  kills: number;
  heads: number;
  shots: number;
  hits: number;
  longest: number;
  /** Üçüncü yıldızın koşulu: alarm yok (düelloda: sağlık 60 üstü). */
  quiet: boolean;
  lines: [string, number][];
  score: number;
  stars: number;
}

export interface GameEvents {
  hit(part: Part, kill: boolean, distance: number, civil: boolean, what: string): void;
  message(text: string, tone?: 'info' | 'warn' | 'bad'): void;
  end(r: Result): void;
}

interface Bullet { p: THREE.Vector3; prev: THREE.Vector3; v: THREE.Vector3; from: THREE.Vector3; age: number; cine: boolean; through: boolean; pierced: Set<Person> }
interface Tracer { a: THREE.Vector3; d: THREE.Vector3; len: number; t: number; dur: number }

const BASE_FOV = 58;
const EYE = 1.62;
const CROUCH_EYE = 0.72;
/** Yakıt varilinin etki yarıçapı (m). */
const BLAST = 8;
const V1 = new THREE.Vector3();
const V2 = new THREE.Vector3();
const V3 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const LOOK = new THREE.Matrix4();
const QT = new THREE.Quaternion();

export class Game {
  scene = new THREE.Scene();
  readonly rifle = new Rifle();
  private batch = new BoxBatch(2200, 'lit');
  private glow = new BoxBatch(900, 'flat');
  private particles = new Particles();
  private levelRoot: THREE.Group | null = null;
  private builder: LevelBuilder | null = null;
  private sky: THREE.Mesh | null = null;
  private sun = new THREE.DirectionalLight();
  private hemi = new THREE.HemisphereLight();
  private snow: THREE.Points | null = null;
  private rain: THREE.LineSegments | null = null;
  private convoy: Convoy | null = null;
  private fuses: { t: number; prop: Prop }[] = [];
  /** Görevin başından beri geçen süre. */
  private missionT = 0;

  def!: LevelDef;
  people: Person[] = [];
  private world!: World;
  stats!: RifleStats;

  mode: 'menu' | 'play' | 'over' = 'menu';
  time = 0;
  timeScale = 1;
  wind = new THREE.Vector3();

  // Oyuncu
  yaw = 0;
  pitch = -0.08;
  aimYaw = 0;
  aimPitch = 0;
  hp = 100;
  private hurtAge = 99;
  crouch = 0;
  eye = new THREE.Vector3();
  scoped = false;
  scopeT = 0;
  zoom = 4;
  breath = 1;
  holding = false;
  exhausted = 0;
  private sway = 1;
  private kick = 0;
  private recoil = 0;
  range = 0;
  /** Nişan alınan yüzeyi mermi deler mi? */
  soft = false;
  /** Nişan alınan, vurulunca tepki veren nesnenin adı. */
  propLabel = '';
  private holes: { p: THREE.Vector3; s: number }[] = [];
  private rangeT = 0;

  // Silah
  ammo = 5;
  reserve = 15;
  bolt = 0;
  reload = 0;
  private boltClosed = true;
  bullets: Bullet[] = [];
  private tracers: Tracer[] = [];

  // Görev
  alarm = false;
  private civilKilled = false;
  private hvtEscaped = false;
  shots = 0;
  hits = 0;
  heads = 0;
  kills = 0;
  longest = 0;
  private distBonus = 0;
  private overT = 0;
  private pendingEnd: { win: boolean; reason: string } | null = null;
  private outT = 0;

  // Mermi kamerası
  cine: { bullet: Bullet | null; hold: number; at: THREE.Vector3; dir: THREE.Vector3; scale: number; wide?: boolean } | null = null;
  private orbit = 1;
  readonly xray = new XRay();

  constructor(private pipe: Pipeline, private sfx: Sfx, private save: SaveData, private events: GameEvents) {
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.25;
    const c = this.sun.shadow.camera;
    c.left = -120; c.right = 120; c.top = 150; c.bottom = -150; c.near = 10; c.far = 700;
    this.xray.onTissue = (bone) => (bone ? this.sfx.crack() : this.sfx.squish());
    this.applySettings();
  }

  applySettings() {
    this.stats = rifleStats(this.save);
    this.pipe.setPixel(this.save.settings.pixel);
    const on = this.save.settings.shadows;
    this.sun.castShadow = on;
    this.pipe.renderer.shadowMap.enabled = on;
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) m.needsUpdate = true;
    });
    this.rifle.setModel(this.save.rifle, this.save.upgrades.scope);
  }

  private dispose() {
    if (this.levelRoot) disposeTree(this.levelRoot);
    if (this.sky) disposeTree(this.sky);
    if (this.snow) disposeTree(this.snow);
    if (this.rain) disposeTree(this.rain);
    this.snow = this.rain = null;
    this.particles.clear();
    this.bullets = [];
    this.tracers = [];
    this.holes = [];
  }

  load(def: LevelDef, mode: 'menu' | 'play') {
    this.dispose();
    this.def = def;
    this.mode = mode;
    const s = this.scene;
    s.clear();
    s.fog = new THREE.Fog(def.fog.color, def.fog.near, def.fog.far);
    s.background = new THREE.Color(def.fog.color);
    const dir = new THREE.Vector3(...def.light.dir).normalize();
    this.sun.color.set(def.light.sun);
    this.sun.intensity = def.light.sunInt;
    const cz = -(def.range[0] + def.range[1]) / 2;
    this.sun.target.position.set(0, 0, cz);
    this.sun.position.copy(dir).multiplyScalar(320).add(this.sun.target.position);
    this.sun.shadow.needsUpdate = true;
    this.hemi.color.set(def.light.sky);
    this.hemi.groundColor.set(def.light.ground);
    this.hemi.intensity = def.light.hemiInt;
    this.rifle.light(def.light.sun, def.light.sky);
    this.sky = makeSky(def.sky, dir);
    this.pipe.uniforms.tint.value.set(def.tint);

    const b = (this.builder = new LevelBuilder(def));
    def.build(b);
    this.levelRoot = new THREE.Group();
    this.levelRoot.add(b.geo.build(true), b.dynamic, this.makeGround(def), this.makePerch(def), makeRidges(def.ridge.colors, def.id.charCodeAt(1), def.ridge.height));
    if (def.snow) this.makeSnow();
    if (def.rain) this.makeRain();
    s.add(this.sky, this.sun, this.sun.target, this.hemi, this.levelRoot, this.batch.mesh, this.glow.mesh);
    if (this.snow) s.add(this.snow);
    if (this.rain) s.add(this.rain);

    this.people = def.people.map((p) => new Person(p, def.ground));
    this.world = {
      people: this.people,
      covers: b.covers,
      ground: def.ground,
      clear: (p, q) => this.clear(p, q),
      eye: this.eye,
      escape: def.escape,
      exits: def.exits,
      board: def.vip?.board ?? 0,
      sniperPause: 0,
      raiseAlarm: () => this.raiseAlarm(),
      vipRuns: () => { if (def.duel && def.vip) this.events.message(def.vip.flee, 'bad'); },
      shootAtPlayer: (p, chance, dmg) => this.enemyFire(p, chance, dmg),
      escaped: (p) => {
        if (p.def.role === 'hvt') this.hvtEscaped = true;
      },
      glintWarning: () => {
        this.sfx.glint();
        this.events.message('Parlama! Siper al', 'warn');
      },
    };

    this.convoy = def.convoy ? new Convoy(def.convoy, b, this.people) : null;
    this.fuses = [];
    this.missionT = 0;
    this.stats = rifleStats(this.save);
    this.yaw = 0;
    this.pitch = -Math.atan2(def.perch.y, (def.range[0] + def.range[1]) / 2);
    this.hp = 100; this.hurtAge = 99; this.crouch = 0; this.scoped = false; this.scopeT = 0; this.zoom = Math.min(6, this.stats.zoomMax);
    this.breath = 1; this.holding = false; this.exhausted = 0; this.kick = this.recoil = 0;
    this.ammo = this.stats.mag; this.reserve = def.practice ? Infinity : this.stats.mag * (def.mags - 1);
    this.bolt = this.reload = 0; this.boltClosed = true;
    this.alarm = this.civilKilled = this.hvtEscaped = false;
    this.shots = this.hits = this.heads = this.kills = this.longest = this.distBonus = 0;
    this.overT = this.outT = 0; this.pendingEnd = null; this.cine = null; this.xray.stop(); this.timeScale = 1;
    this.eye.set(0, def.perch.y + EYE, 0);
  }

  private makeGround(def: LevelDef) {
    const step = 4, x0 = -260, x1 = 260, z0 = -460, z1 = 40;
    const nx = (x1 - x0) / step, nz = (z1 - z0) / step;
    const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
    const c = new THREE.Color();
    const m = textureMeters(def.groundTex);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * step, z = z0 + j * step, y = def.ground(x, z);
      pos.push(x, y, z);
      uv.push(x / m, z / m);
      c.set(def.groundColor(x, z, y));
      col.push(c.r, c.g, c.b);
      if (i < nx && j < nz) { const a = j * (nx + 1) + i; idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: texture(def.groundTex), vertexColors: true }));
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Oyuncunun mevzisi: çatı kenarı ve kum torbaları. Çarpışması yoktur, namluyu engellemez. */
  private makePerch(def: LevelDef) {
    const g = new GeometryBuilder();
    const { y, color, tex } = def.perch;
    const base = def.ground(0, 0) - 1;
    g.box(tex, 0, base, 1.5, 9, y - base, 6, color);
    for (let i = -3; i <= 3; i++) {
      g.box('sack', i * 1.02, y, -1.15 - Math.abs(i % 2) * 0.05, 1, 0.42, 0.7, 0xc9ae78);
      if (Math.abs(i) > 0) g.box('sack', i * 1.02 + (i > 0 ? -0.1 : 0.1), y + 0.42, -1.12, 1, 0.4, 0.62, 0xd6bd88);
    }
    g.box('sack', 0, y + 0.42, -1.12, 0.7, 0.3, 0.6, 0xc2a56e);
    return g.build(true);
  }

  private makeSnow() {
    const n = 900, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 60; p[i * 3 + 1] = Math.random() * 40; p[i * 3 + 2] = -Math.random() * 60 - 1; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.snow = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1, sizeAttenuation: false, fog: false }));
    this.snow.frustumCulled = false;
  }

  private makeRain() {
    const n = 480, p = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) { p[i * 6] = (Math.random() - 0.5) * 50; p[i * 6 + 1] = Math.random() * 34; p[i * 6 + 2] = -Math.random() * 45 - 2; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xb9cfdd, transparent: true, opacity: 0.4, depthWrite: false, fog: false }));
    this.rain.frustumCulled = false;
  }

  // ---------- Dünya sorguları ----------
  private cast(a: THREE.Vector3, b: THREE.Vector3): { t: number; box: Aabb } | null {
    let best = 2, box: Aabb | null = null;
    const loX = Math.min(a.x, b.x), hiX = Math.max(a.x, b.x), loZ = Math.min(a.z, b.z), hiZ = Math.max(a.z, b.z);
    for (const c of this.builder!.colliders) {
      if (c.maxX < loX || c.minX > hiX || c.maxZ < loZ || c.minZ > hiZ) continue;
      const t = segmentAabb(a.x, a.y, a.z, b.x, b.y, b.z, c);
      if (t >= 0 && t < best) { best = t; box = c; }
    }
    return box ? { t: best, box } : null;
  }

  /** Delinen siperin (branda, kulübe) içinde kalan ilk kişi. `lead`: öngörüde geçen süre. */
  private inside(a: THREE.Vector3, b: THREE.Vector3, skip: Set<Person>, lead = 0) {
    let best: { who: Person; body: BodyHit } | null = null;
    for (const p of this.people) {
      if (skip.has(p)) continue;
      p.pos.addScaledVector(p.vel, lead);
      const h = p.hit(a, b);
      p.pos.addScaledVector(p.vel, -lead);
      if (h && (!best || h.t < best.body.t)) best = { who: p, body: h };
    }
    return best;
  }

  clear(a: THREE.Vector3, b: THREE.Vector3) {
    return !this.cast(a, b);
  }

  private groundHit(a: THREE.Vector3, b: THREE.Vector3): number {
    if (b.y > this.def.ground(b.x, b.z)) return -1;
    let lo = 0, hi = 1;
    for (let i = 0; i < 8; i++) {
      const m = (lo + hi) / 2;
      V3.lerpVectors(a, b, m);
      if (V3.y > this.def.ground(V3.x, V3.z)) lo = m; else hi = m;
    }
    return hi;
  }

  /** Nişan yönü. Kamera ile mermi aynı yönü kullanır; sallanma gerçek sapmadır. */
  direction(out: THREE.Vector3, extraPitch = 0) {
    const p = this.pitch + this.aimPitch + extraPitch, y = this.yaw + this.aimYaw;
    return out.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
  }

  private measure() {
    const d = this.direction(V1);
    const a = V2.copy(this.eye);
    const b = new THREE.Vector3();
    let travelled = 0;
    this.range = 0;
    this.soft = false;
    this.propLabel = '';
    for (let i = 0; i < 60; i++) {
      b.copy(a).addScaledVector(d, 10);
      const wall = this.cast(a, b);
      let t = wall?.t ?? 2;
      for (const p of this.people) { const h = p.hit(a, b); if (h && h.t < t) t = h.t; }
      const g = this.groundHit(a, b);
      if (g >= 0 && g < t) t = g;
      if (t <= 1) {
        this.range = travelled + t * 10;
        const loss = wall && t === wall.t ? wall.box.loss : undefined;
        if (wall && t === wall.t) this.propLabel = wall.box.prop?.label ?? '';
        this.soft = loss !== undefined && this.stats.speed * (1 - loss) >= MIN_PIERCE_SPEED;
        return;
      }
      travelled += 10;
      a.copy(b);
    }
  }

  get camera() {
    return this.pipe.camera;
  }
  get fov() {
    return this.pipe.camera.fov;
  }
  /** Dürbün çizgileri için: `distance` metrede tutuş açısı. */
  holdFor(distance: number) {
    return holdAngle(distance, this.stats.speed);
  }
  driftFor(distance: number) {
    return driftAngle(distance, this.stats.speed, this.crossWind);
  }
  /** + sağa, - sola (bakış yönüne göre). */
  get crossWind() {
    return this.wind.x * Math.cos(this.yaw) - this.wind.z * Math.sin(this.yaw);
  }

  // ---------- Oyuncu girişi (kare başına) ----------
  control(input: Input, dt: number) {
    if (this.mode !== 'play' || this.pendingEnd) return;
    if (this.cine) {
      if (input.hit('Space', 'M0')) this.endCine();
      return;
    }
    const st = this.save.settings;
    const ratio = Math.tan((this.fov * Math.PI) / 360) / Math.tan((BASE_FOV * Math.PI) / 360);
    const sens = 0.0022 * st.sensitivity * ratio;
    this.yaw = clamp(this.yaw - input.dx * sens, -1.15, 1.15);
    this.pitch = clamp(this.pitch - input.dy * sens * (st.invertY ? -1 : 1), -0.75, 0.4);

    const crouching = input.held('Space', 'KeyC', 'ControlLeft');
    this.crouch = damp(this.crouch, crouching ? 1 : 0, 14, dt);
    const canScope = !crouching && this.reload <= 0;
    if (st.scopeToggle) { if (input.hit('M2')) this.scoped = !this.scoped; } else this.scoped = input.held('M2');
    if (!canScope) this.scoped = false;
    if (input.wheel) this.zoom = clamp(this.zoom - input.wheel * (this.zoom >= 8 ? 1.5 : 1), 3, this.stats.zoomMax);

    // Nefes
    const wants = input.held('ShiftLeft', 'ShiftRight') && this.scoped && this.exhausted <= 0;
    this.holding = wants && this.breath > 0;
    if (this.holding) {
      this.breath -= dt / this.stats.breath;
      if (this.breath <= 0) { this.breath = 0; this.exhausted = 2.6; this.holding = false; }
    } else {
      this.exhausted = Math.max(0, this.exhausted - dt);
      this.breath = Math.min(1, this.breath + dt / 3.2);
    }

    if (input.hit('M0') && !crouching) this.fire();
    if (input.hit('KeyR') && this.ammo < this.stats.mag) this.startReload();
  }

  private startReload() {
    if (this.reload > 0 || this.bolt > 0 || this.reserve <= 0) return;
    this.reload = 0.0001;
    this.sfx.boltOpen();
  }

  fire() {
    if (this.bolt > 0 || this.reload > 0) return;
    if (this.ammo <= 0) {
      this.sfx.dry();
      if (this.reserve > 0) this.startReload();
      return;
    }
    this.ammo--;
    this.shots++;
    if (!this.def.practice) this.save.stats.shots++;
    const dir = this.direction(new THREE.Vector3(), zeroAngle(this.stats.speed));
    if (this.scopeT < 0.8) { dir.x += (Math.random() - 0.5) * 0.03; dir.y += (Math.random() - 0.5) * 0.03; dir.normalize(); }
    const b: Bullet = { p: this.eye.clone(), prev: this.eye.clone(), v: dir.clone().multiplyScalar(this.stats.speed), from: this.eye.clone(), age: 0, cine: false, through: false, pierced: new Set() };
    this.bullets.push(b);
    this.kick = 1;
    this.recoil += 0.016 + 0.02 * (1 - this.scopeT);
    this.bolt = 0.0001;
    this.boltClosed = false;
    this.rifle.fire();
    this.sfx.shot(this.stats.pierce);
    this.direction(V1);
    // Dürbündeyken duman görüşü kapatırdı
    if (this.scopeT < 0.5) this.particles.spawn(V2.copy(this.eye).addScaledVector(V1, 2.4).setY(this.eye.y - 0.25 + V1.y * 2.4), 9, [0xe9e4d8, 0xc9c6bf, 0xaaa9a6], { speed: 0.5, size: 0.09, life: 0.8, grav: -0.4, dir: V1.clone().multiplyScalar(2.2), drag: 2.5, grow: 0.12 });
    this.maybeCine(b);
  }

  /** Merminin bir düşmanı bulacağı öngörülürse kamera mermiyi izler. */
  private maybeCine(b: Bullet) {
    if (!this.save.settings.bulletCam || this.def.practice) return;
    const p = b.p.clone(), v = b.v.clone(), q = new THREE.Vector3(), dt = 1 / 120;
    for (let t = 0; t < 1.5; t += dt) {
      q.copy(p);
      stepBullet(p, v, this.wind, dt);
      const wall = this.cast(q, p);
      for (const t2 of this.people) {
        const keep = t2.pos.clone();
        t2.pos.addScaledVector(t2.vel, t);
        const h = t2.hit(q, p);
        t2.pos.copy(keep);
        if (!h || (wall && wall.t < h.t)) continue;
        if (t2.soldier) this.follow(b, p, t + dt, t2);
        return;
      }
      if (p.y < this.def.ground(p.x, p.z)) return;
      if (!wall) continue;
      const prop = wall.box.prop, at = q.lerp(p, wall.t);
      if (prop) {
        if (prop.kind === 'barrel' && this.people.some((o) => o.soldier && !o.out && o.alive && o.pos.distanceTo(prop.pos) < BLAST)) this.follow(b, at, t + dt, null);
        return;
      }
      if (!pierce(at, p, v, wall.box)) return;
      const inner = this.inside(at, p, b.pierced, t);
      if (inner) {
        if (inner.who.soldier) this.follow(b, at, t + dt, inner.who);
        return;
      }
    }
  }

  private follow(b: Bullet, at: THREE.Vector3, eta: number, who: Person | null) {
    const last = !!who?.def.target && !who.out && this.targetsLeft === 1;
    b.cine = true;
    this.cine = { bullet: b, hold: 0, at: at.clone(), dir: b.v.clone().normalize(), scale: clamp(eta / (last ? 1.7 : 0.95), 0.08, 1) };
    this.orbit = Math.random() < 0.5 ? -1 : 1;
  }

  private endCine() {
    this.xray.stop();
    this.cine = null;
    this.timeScale = 1;
  }

  // ---------- Sabit adım ----------
  step(dt: number) {
    this.time += dt;
    const w = this.def.wind, g = 1 + w.gust * (Math.sin(this.time * 0.41) * 0.6 + Math.sin(this.time * 1.13 + 1) * 0.4);
    const a = (w.deg * Math.PI) / 180;
    this.wind.set(Math.sin(a) * w.speed * g, 0, -Math.cos(a) * w.speed * g);

    if (this.mode === 'play') this.runMission(dt);
    this.world.sniperPause -= dt;
    for (const p of this.people) { updatePerson(p, this.world, dt); this.updateWounds(p, dt); }
    this.particles.update(dt, this.wind);
    for (const t of this.tracers) t.t += dt;
    this.tracers = this.tracers.filter((t) => t.t < t.dur);
    for (const b of this.bullets.slice()) this.stepOne(b, dt);
    if (this.mode !== 'play') return;

    this.hurtAge += dt;
    if (this.hurtAge > 5 && this.hp > 0) this.hp = Math.min(100, this.hp + dt * 9);
    if (this.bolt > 0) {
      this.bolt += dt / this.stats.boltTime;
      if (this.bolt > 0.22 && this.bolt - dt / this.stats.boltTime <= 0.22) { this.sfx.boltOpen(); this.ejectShell(); }
      if (this.bolt > 0.62 && !this.boltClosed) { this.boltClosed = true; this.sfx.boltClose(); }
      if (this.bolt >= 1) { this.bolt = 0; if (this.ammo === 0 && this.reserve > 0) this.startReload(); }
    }
    if (this.reload > 0) {
      this.reload += dt / 2.1;
      if (this.reload >= 1) {
        this.reload = 0;
        const need = Math.min(this.stats.mag - this.ammo, this.reserve);
        this.ammo += need;
        this.reserve -= need;
        this.sfx.boltClose();
      }
    }
    this.checkEnd(dt);
  }

  /** Göreve özgü akış: konvoy, fitiller, kendiliğinden yola çıkan hedef. */
  private runMission(dt: number) {
    this.missionT += dt;
    for (const f of this.fuses.slice()) if ((f.t -= dt) <= 0) { this.fuses = this.fuses.filter((x) => x !== f); if (f.prop.alive) this.explode(f.prop, false); }
    const e = this.convoy?.step(dt);
    if (e === 'start') this.events.message('Konvoy tünelden çıktı', 'warn');
    else if (e === 'end') this.hvtEscaped = true;
    else if (e === 'stop') {
      for (const p of this.people) {
        if (p.asleep) { p.asleep = false; p.timer = 0; }
        else if (p.def.ride?.car === 'truck' && !p.riding) makeAlert(p, this.world);
      }
    }
    const leave = this.def.vip?.leaveAt;
    const vip = leave !== undefined && this.missionT > leave ? this.people.find((p) => p.def.role === 'hvt' && p.alive && !p.out && (p.state === 'patrol' || p.state === 'suspect')) : null;
    if (vip) {
      vip.state = 'flee';
      vip.indoors = false;
      vip.timer = 0;
      vip.route = [...(this.def.escape ?? [])];
      this.events.message(this.def.vip!.flee, 'warn');
    }
  }

  /** Kalan süre; sınır yoksa ya da kaçacak kimse kalmadıysa null. */
  get timeLeft(): number | null {
    if (!this.def.timeLimit || !this.people.some((p) => p.def.role === 'hvt' && p.alive && !p.out)) return null;
    return Math.max(0, this.def.timeLimit - this.missionT);
  }

  private dropBox(box: Aabb) {
    const all = this.builder!.colliders, i = all.indexOf(box);
    if (i >= 0) all.splice(i, 1);
  }

  private hitProp(prop: Prop, at: THREE.Vector3, b: Bullet) {
    const dist = at.distanceTo(b.from);
    if (prop.kind === 'barrel') return this.explode(prop, true, dist);
    this.hits++;
    this.save.stats.hits++;
    prop.alive = false;
    if (prop.kind === 'engine') {
      prop.box.prop = undefined;
      this.convoy!.stop();
      this.particles.spawn(at, 16, [0xfff0b0, 0xffc252, 0xffffff], { speed: 3, size: 0.12, life: 0.7, grav: 7 });
      this.particles.spawn(at, 22, [0xd6dadb, 0xa9b0b3], { speed: 0.9, size: 0.45, life: 2.4, grav: -1.4, grow: 0.5, drag: 1.2 });
      this.sfx.impact(dist, true);
      this.sfx.hitBody();
      this.events.hit('torso', false, dist, false, 'Motor vuruldu');
      return;
    }
    this.dropBox(prop.box);
    if (prop.node) prop.node.visible = false;
    if (prop.light) prop.light.intensity = 0;
    this.particles.spawn(prop.pos, 18, [0xffe9b0, 0xffd884, 0xffffff], { speed: 1.8, size: 0.1, life: 0.8, grav: 9 });
    this.sfx.glass(dist);
    const who = lure(this.world, prop.pos.x, prop.pos.y, prop.pos.z, prop.lure!);
    this.events.hit('torso', false, dist, false, who ? 'Lamba söndü, biri bakmaya geliyor' : 'Lamba söndü');
  }

  /** Zırhı yok sayar; ince siperleri dağıtır, yakındaki varilleri de ateşler. */
  private explode(prop: Prop, shot: boolean, dist = prop.pos.distanceTo(this.eye)) {
    prop.alive = false;
    this.dropBox(prop.box);
    if (prop.node) prop.node.visible = false;
    const at = prop.pos;
    this.sfx.explosion(dist);
    this.particles.spawn(at, 46, [0xffe9a0, 0xffa53a, 0xe8602a, 0xc8232c], { speed: 7.5, size: 0.8, life: 0.75, grav: -1, drag: 2.6, grow: 0.7 });
    this.particles.spawn(at, 34, [0x3a3432, 0x57504c, 0x24201f], { speed: 3.6, size: 1, life: 2.4, grav: -2.2, drag: 1.4, grow: 0.8 });
    this.particles.spawn(at, 22, [0xc8232c, 0x59463f, 0xffc252], { speed: 9, size: 0.2, life: 1.5, grav: 10, dir: new THREE.Vector3(0, 5, 0) });

    const panels = this.builder!.panels;
    for (const s of panels.slice()) {
      if (s.pos.distanceTo(at) > BLAST) continue;
      panels.splice(panels.indexOf(s), 1);
      this.dropBox(s.box);
      s.node.visible = false;
      this.particles.spawn(s.pos, 22, s.dust, { speed: 4, size: 0.24, life: 1.2, grav: 9 });
    }
    for (const o of this.builder!.props) if (o.kind === 'barrel' && o.alive && o.pos.distanceTo(at) < BLAST) this.fuses.push({ t: 0.22, prop: o });

    let n = 0;
    for (const p of this.people) {
      if (!p.alive || p.riding || p.def.role === 'plate') continue;
      const d = p.pos.distanceTo(at);
      if (d > BLAST) {
        if (d < 45 && p.def.role === 'civil') makeSuspicious(p, this.world);
        else if (d < 30) makeAlert(p, this.world);
        continue;
      }
      const push = p.pos.clone().sub(at).setY(0).normalize().multiplyScalar(6).setY(3);
      if (p.soldier && this.save.settings.gore) {
        p.pose();
        for (const f of [1, 2, 3, 4] as const) {
          if (Math.random() > 0.75 - d * 0.07) continue;
          const levels = JOINTS.filter((j) => j.f === f);
          p.sever(f, levels[Math.floor(Math.random() * levels.length)].level, push);
        }
      }
      if (p.soldier) p.dropGun(push);
      else this.civilKilled = true;
      p.hp = 0;
      p.kill(push.x, push.z);
      if (p.soldier && !p.out) { p.out = true; this.credit(p.pos.distanceTo(this.eye), false); n++; }
    }
    if (shot && n) { this.hits++; this.save.stats.hits++; }
    if (n) this.events.hit('torso', true, dist, false, n > 1 ? `Patlama, ${n} düşman` : 'Patlama');
  }

  private ejectShell() {
    this.sfx.shell();
    this.direction(V1);
    const right = V2.set(-V1.z, 0, V1.x);
    this.particles.spawn(V3.copy(this.eye).addScaledVector(V1, 0.9).addScaledVector(right, 0.3).add(new THREE.Vector3(0, -0.25, 0)), 1, [0xf0c05a], { speed: 0.2, size: 0.05, life: 0.9, dir: right.clone().multiplyScalar(1.8).setY(1.6) });
  }

  private stepOne(b: Bullet, dt: number) {
    b.age += dt;
    b.prev.copy(b.p);
    stepBullet(b.p, b.v, this.wind, dt);
    const wall = this.cast(b.prev, b.p);
    const g = this.groundHit(b.prev, b.p);
    let t = wall ? wall.t : 2;
    let metal = wall?.box.metal ?? false;
    if (g >= 0 && g < t) { t = g; metal = false; }
    let who: Person | null = null, body: BodyHit | null = null;
    for (const p of this.people) {
      if (b.pierced.has(p)) continue;
      const h = p.hit(b.prev, b.p);
      if (h && h.t < t) { t = h.t; who = p; body = h; }
      else if (!h && p.def.role === 'sniper' && p.alive && p.headPos(V1).distanceTo(b.p) < 3) suppressSniper(p);
    }
    if (t <= 1) {
      const at = b.prev.clone().lerp(b.p, t);
      if (!who && wall && t === wall.t) {
        if (wall.box.prop) {
          this.hitProp(wall.box.prop, at, b);
          this.removeBullet(b, at);
          if (this.cine) this.cine.wide = true;
          return;
        }
        this.hole(at, b.v, 0.09);
        if (pierce(at, b.p, b.v, wall.box)) {
          // Delip geçti: girişte ve çıkışta malzemenin parçaları saçılır
          b.through = true;
          this.hole(b.p, b.v, 0.14);
          const chips = wall.box.dust!;
          this.particles.spawn(at, 6, chips, { speed: 1.6, size: 0.1, life: 0.6, grav: 7, dir: new THREE.Vector3(0, 0.8, 1.2) });
          this.particles.spawn(b.p, 14, chips, { speed: 1.7, size: 0.12, life: 0.8, grav: 7, dir: b.v.clone().normalize().multiplyScalar(4) });
          this.sfx.impact(at.distanceTo(this.eye), metal);
          const inner = this.inside(at, b.p, b.pierced);
          if (inner) {
            at.lerp(b.p, inner.body.t);
            this.strike(inner.who, inner.body, at, b);
            if (this.stats.pierce) b.pierced.add(inner.who);
            else this.removeBullet(b, at);
            return;
          }
          this.noise(b.p, false);
          return;
        }
      }
      if (who && body) {
        this.strike(who, body, at, b);
        if (this.stats.pierce) { b.pierced.add(who); return; }
      } else {
        const dust = metal ? [0xfff0b0, 0xffc252, 0xffffff] : this.def.snow ? [0xffffff, 0xdfe4ff] : [0xd9c8a4, 0xb9a684, 0xefe3c8];
        this.particles.spawn(at.clone().addScaledVector(b.v, -0.0008), 12, dust, { speed: metal ? 3.5 : 2, size: metal ? 0.09 : 0.2, life: 0.7, grav: 7, dir: new THREE.Vector3(0, 1.8, 0.8) });
        this.sfx.impact(at.distanceTo(this.eye), metal);
        this.noise(at, false);
      }
      this.removeBullet(b, at);
      return;
    }
    if (b.age > 3 || b.p.z < -900) this.removeBullet(b, b.p);
  }

  private hole(at: THREE.Vector3, v: THREE.Vector3, s: number) {
    if (this.holes.length > 70) this.holes.shift();
    this.holes.push({ p: at.clone().addScaledVector(v, 0.01 / v.length()), s });
  }

  private removeBullet(b: Bullet, at: THREE.Vector3) {
    this.bullets = this.bullets.filter((x) => x !== b);
    if (this.cine?.bullet === b) this.focus(at, this.cine.dir);
  }

  /** Kamerayı isabet noktasında tutar. */
  private focus(at: THREE.Vector3, dir: THREE.Vector3) {
    this.cine = { bullet: null, hold: 1.15, at: at.clone(), dir: dir.clone(), scale: 1 };
  }

  private strike(p: Person, body: BodyHit, at: THREE.Vector3, b: Bullet) {
    const dist = at.distanceTo(b.from), dir = b.v.clone().normalize();
    this.hits++;
    if (!this.def.practice) this.save.stats.hits++;
    this.sfx.impact(dist, p.def.role === 'plate');
    if (!p.soldier) {
      const plate = p.def.role === 'plate';
      this.particles.spawn(at, 10, plate ? [0xffffff, 0xd8412f, 0xf4efe0] : [0xd8412f, 0xf4d9c0], { speed: 2.4, size: 0.08, life: 0.6, grav: 8, dir: dir.clone().multiplyScalar(2.5) });
      if (body.part === 'head') this.sfx.hitHead(); else this.sfx.hitBody();
      this.events.hit(body.part, true, dist, !plate, plate ? (body.part === 'head' ? 'Baş levhası' : 'Gövde levhası') : 'Sivil vuruldu');
      if (plate) { p.deadT = 0.0001; return; }
      p.kill(b.v.x, b.v.z);
      this.civilKilled = true;
      this.noise(at, true);
      return;
    }

    // Zırh ilk gövde isabetini durdurur
    const armor = p.def.role === 'heavy' && body.part === 'torso' && !this.stats.pierce && p.hp > 100;
    const wound = traceWound(p.frames, p.severed, at, dir, body.frame, armor ? 0.16 : 1);
    const r = judge(wound);
    if (armor) {
      r.lines = [{ text: 'Zırh mermiyi durdurdu', t: 0 }, ...r.lines.filter((l) => /Kaburga|Göğüs/.test(l.text))];
      r.death = null;
      r.brokenLimbs = [];
      wound.joints = [];
      wound.tissues = wound.tissues.filter((t) => t.id === 'ribs' || t.id === 'sternum');
    }
    const { gore, xray } = this.save.settings;
    if (xray || this.cine?.bullet === b) this.focus(at, dir);
    if (xray) {
      this.xray.start(p, wound, r.lines, at, dir, this.orbit, armor);
      this.sfx.whoosh();
    }

    if (!armor && gore) {
      const flesh = r.flesh;
      p.scars.push({ f: wound.frame, p: wound.local.clone(), s: flesh ? 0.15 : 0.08 });
      const exit = at.clone().addScaledVector(dir, wound.length);
      const ef = body.part === 'arm' && wound.length > 0.25 ? 0 : wound.frame;
      p.scars.push({ f: ef, p: exit.clone().applyMatrix4(new THREE.Matrix4().copy(p.frames[ef]).invert()), s: flesh ? 0.13 : 0.11 });
      this.particles.spawn(at, 8, [0xa3232c, 0xc7323a], { speed: 1.4, size: 0.05, life: 0.7, grav: 8, dir: dir.clone().multiplyScalar(-1.2) });
      this.particles.spawn(exit, flesh ? 20 : 16, [0xa3232c, 0x7d141c, 0xd0545a], { speed: 1.8, size: flesh ? 0.09 : 0.065, life: 1, grav: 8, dir: dir.clone().multiplyScalar(3.2) });
      if (r.lines.some((l) => /kırıldı/.test(l.text))) this.particles.spawn(exit, 7, [0xf3ead2], { speed: 1.6, size: 0.045, life: 1, grav: 9, dir: dir.clone().multiplyScalar(2.6) });
    } else this.particles.spawn(at, 9, armor ? [0xfff0b0, 0xffc252, 0xffffff] : [0xf4efe0, 0xcfc6b0], { speed: 2.2, size: 0.07, life: 0.6, grav: 7, dir: new THREE.Vector3(0, 1.5, 0) });

    const push = dir.clone().multiplyScalar(2.6);
    for (const { j } of wound.joints) {
      if (gore) p.sever(j.f, j.level, push);
      else if (j.f) p.broken[j.f] = true;
    }
    for (const f of r.brokenLimbs) p.broken[f] = true;
    if ([1, 2].some((f) => p.broken[f] || p.severed[f] < 9)) p.dropGun(push);

    p.hp -= armor ? 100 : r.flesh ? 40 : 55;
    let death = r.death ?? (p.hp <= 0 ? 2.2 : null);
    if (death === null && p.def.role === 'sniper' && (p.disarmed || p.lame)) death = 4;
    if (r.head) this.sfx.hitHead(); else this.sfx.hitBody();

    const before = p.out;
    if (death === 0) {
      p.out = true;
      p.kill(b.v.x, b.v.z);
    } else if (death !== null) {
      p.bleedT = p.state === 'bleed' ? Math.min(p.bleedT, death) : death;
      p.out = true;
      p.state = 'bleed';
      p.glint = 0;
      p.fallYaw = Math.atan2(b.v.x, b.v.z);
      p.dropGun(push);
    } else if (!p.out) {
      makeAlert(p, this.world);
      // Silahını kaybeden düşman artık tehdit değildir
      if (p.disarmed && p.def.role !== 'hvt') { p.out = true; p.state = 'cower'; p.vel.set(0, 0, 0); }
    }
    if (p.out && !before) this.credit(dist, r.head);
    this.events.hit(r.head ? 'head' : body.part, p.out, dist, false, this.summary(r.lines.map((l) => l.text)) + (b.through ? ', siperi delerek' : ''));
    this.noise(at, true);
  }

  private summary(lines: string[]) {
    const key = lines.find((l) => /koptu/.test(l) && l !== 'Et koptu') ?? lines.find((l) => /Beyin|Kalp|Ana damar/.test(l)) ?? lines.find((l) => /delindi|parçalandı/.test(l)) ?? lines[0];
    return key;
  }

  private credit(dist: number, head: boolean) {
    this.kills++;
    if (head) { this.heads++; this.save.stats.heads++; }
    this.longest = Math.max(this.longest, dist);
    this.save.stats.longest = Math.max(this.save.stats.longest, Math.round(dist));
    if (dist > 150) this.distBonus += Math.round((dist - 150) / 2);
  }

  /** Kanama damlaları ve kopan parçalar. */
  private updateWounds(p: Person, dt: number) {
    if (p.gibs.length) p.updateGibs(dt, this.def.ground);
    if (!p.scars.length || !(p.state === 'bleed' || p.state === 'cower' || (p.state === 'dead' && p.deadT < 2.5)) || Math.random() > dt * 14) return;
    const f = p.severed.findIndex((v) => v < 9);
    const scar = p.scars[Math.floor(Math.random() * p.scars.length)];
    const at = f >= 0 ? V1.set(0, JOINTS.find((j) => j.f === f && j.level === p.severed[f])!.y, 0).applyMatrix4(p.frames[f]) : V1.copy(scar.p).applyMatrix4(p.frames[scar.f]);
    this.particles.spawn(at, f >= 0 ? 3 : 1, [0xa3232c, 0x7d141c], { speed: f >= 0 ? 0.9 : 0.35, size: 0.055, life: 0.8, grav: 9 });
  }

  /** Mermi sesi: çok yakındakiler alarma, çevredekiler şüpheye geçer. */
  private noise(at: THREE.Vector3, body: boolean) {
    for (const p of this.people) {
      if (!p.alive) continue;
      const d = p.pos.distanceTo(at);
      if (p.def.role === 'civil') { if (d < 45) makeSuspicious(p, this.world); continue; }
      if (body) {
        // Vurulanı ancak yakınındakiler hemen fark eder
        if (d < 9) makeAlert(p, this.world);
        else if (d < 20 || (p.def.role === 'hvt' && !p.indoors)) makeSuspicious(p, this.world);
      } else if (d < 3.5) makeAlert(p, this.world);
      else if (d < (p.def.role === 'hvt' ? 45 : 24)) makeSuspicious(p, this.world);
    }
  }

  private raiseAlarm() {
    if (this.alarm || this.def.practice) return;
    this.alarm = true;
    const hvt = this.people.some((p) => p.def.role === 'hvt' && p.alive);
    if (!this.def.duel) {
      this.sfx.alarm();
      this.events.message(hvt ? `Alarm! ${this.def.vip?.flee ?? 'Hedef kaçıyor'}` : 'Alarm! Yerini arıyorlar', 'bad');
    }
  }

  private enemyFire(p: Person, chance: number, dmg: number) {
    if (this.mode !== 'play' || this.pendingEnd) return;
    const from = p.headPos(new THREE.Vector3());
    const dist = from.distanceTo(this.eye);
    const hit = this.crouch < 0.55 && Math.random() < chance;
    const miss = hit ? new THREE.Vector3() : new THREE.Vector3((Math.random() - 0.5) * 3.5, Math.random() * 1.4 + 0.3, 0);
    const to = this.eye.clone().add(miss);
    const d = to.sub(from);
    this.tracers.push({ a: from, d: d.clone().normalize(), len: d.length() + 4, t: 0, dur: 0.22 });
    const rel = Math.atan2(p.pos.x - this.eye.x, -(p.pos.z - this.eye.z)) + this.yaw;
    this.sfx.enemyShot(dist, clamp(Math.sin(rel), -1, 1));
    if (!hit) {
      this.particles.spawn(V1.set((Math.random() - 0.5) * 2.5, this.def.perch.y + 0.8, -1.2), 8, [0xd9c8a4, 0xefe3c8], { speed: 1.6, size: 0.06, life: 0.5, dir: new THREE.Vector3(0, 1.5, 0) });
      return;
    }
    this.hp -= dmg;
    this.hurtAge = 0;
    this.aimPitch += (Math.random() - 0.2) * 0.03;
    this.recoil += 0.02;
    this.sfx.hurt();
    if (this.cine) this.endCine();
  }

  get targetsLeft() {
    return this.people.filter((p) => p.def.target && p.alive && !p.out).length;
  }
  get targetsTotal() {
    return this.people.filter((p) => p.def.target).length;
  }
  get status(): 'gizli' | 'suphe' | 'alarm' {
    return this.alarm ? 'alarm' : this.people.some((p) => p.state === 'suspect' && p.def.role !== 'sniper') ? 'suphe' : 'gizli';
  }

  private checkEnd(dt: number) {
    if (this.def.practice) return;
    if (!this.pendingEnd) {
      if (this.hp <= 0) this.pendingEnd = { win: false, reason: 'Vuruldun. Üzerine nişan aldıklarında siperde kal.' };
      else if (this.civilKilled) this.pendingEnd = { win: false, reason: 'Bir sivil vuruldu.' };
      else if (this.hvtEscaped) this.pendingEnd = { win: false, reason: this.def.vip?.lost ?? 'Hedef kaçtı.' };
      else if (this.timeLeft === 0) this.pendingEnd = { win: false, reason: `Süre doldu. ${this.def.vip?.lost ?? ''}` };
      else if (this.targetsLeft === 0) this.pendingEnd = { win: true, reason: '' };
      else if (this.ammo === 0 && this.reserve === 0 && this.bullets.length === 0) {
        this.outT += dt;
        if (this.outT > 1.2) this.pendingEnd = { win: false, reason: 'Mermi bitti.' };
      }
      return;
    }
    if (this.cine) return;
    this.scoped = false;
    this.overT += dt;
    if (this.overT > 1.3) {
      this.mode = 'over';
      this.events.end(this.result(this.pendingEnd.win, this.pendingEnd.reason));
    }
  }

  private result(win: boolean, reason: string): Result {
    const acc = this.shots ? this.hits / this.shots : 0;
    const lines: [string, number][] = [];
    if (win) {
      lines.push(['Görev', 300], [`Etkisiz hâle getirilen: ${this.kills}`, this.kills * 60]);
      if (this.heads) lines.push([`Kafa vuruşu: ${this.heads}`, this.heads * 40]);
      if (this.distBonus) lines.push(['Uzak atış', this.distBonus]);
      if (acc >= 0.999) lines.push(['Her mermi isabet', 200]);
      if (!this.alarm && !this.def.duel) lines.push(['Alarm çalmadı', 200]);
      if (this.def.duel && this.hp > 99) lines.push(['Yara almadan', 200]);
      if (this.def.timeLimit) lines.push(['Kalan süre', Math.max(0, Math.round(this.def.timeLimit - this.missionT)) * 3]);
    }
    const quiet = this.def.duel ? this.hp > 60 : !this.alarm;
    return {
      win, reason, kills: this.kills, heads: this.heads, shots: this.shots, hits: this.hits, longest: this.longest, quiet,
      lines, score: lines.reduce((s, l) => s + l[1], 0), stars: win ? 1 + (acc >= 0.7 ? 1 : 0) + (quiet ? 1 : 0) : 0,
    };
  }

  // ---------- Kare ----------
  frame(dt: number, drawGun: boolean) {
    const cam = this.pipe.camera;
    // Sallanma: iki düşük frekansın toplamı
    const target = this.holding ? 0.1 : this.exhausted > 0 ? 1.9 : 1;
    this.sway = damp(this.sway, target, this.holding ? 7 : 3, dt);
    const t = this.time;
    const amp = 0.0026 * this.sway * (0.4 + 0.6 * this.scopeT);
    this.aimYaw = (Math.sin(t * 0.83) * 0.7 + Math.sin(t * 1.71 + 1.3) * 0.35) * amp;
    this.recoil = damp(this.recoil, 0, 6, dt);
    this.kick = damp(this.kick, 0, 9, dt);
    const boltShake = this.bolt > 0.15 && this.bolt < 0.8 ? Math.sin(this.bolt * 26) * 0.0022 * this.scopeT : 0;
    this.aimPitch = (Math.sin(t * 1.13 + 0.6) * 0.75 + Math.sin(t * 2.07) * 0.3) * amp + this.recoil + boltShake;

    this.scopeT = clamp(this.scopeT + (this.scoped ? dt : -dt) / 0.16, 0, 1);
    this.eye.set(0, this.def.perch.y + EYE - (EYE - CROUCH_EYE) * this.crouch, 0);

    let inCine = false;
    if (this.mode === 'menu') {
      cam.fov = 40;
      cam.position.copy(this.eye).add(V1.set(0, 1, -1.5));
      cam.rotation.set(this.pitch + 0.02, Math.sin(t * 0.09) * 0.13 + 0.16, 0, 'YXZ');
    } else if (this.cine) {
      inCine = true;
      this.updateCine(dt, cam);
    } else {
      this.timeScale = this.pendingEnd?.win ? 0.6 : 1;
      const zoomed = (2 * Math.atan(Math.tan((BASE_FOV * Math.PI) / 360) / this.zoom) * 180) / Math.PI;
      cam.fov = this.scopeT >= 1 ? damp(cam.fov, zoomed, 18, dt) : BASE_FOV + (zoomed - BASE_FOV) * smooth(0, 1, this.scopeT);
      cam.position.copy(this.eye);
      cam.rotation.set(this.pitch + this.aimPitch, this.yaw + this.aimYaw, 0, 'YXZ');
    }
    this.pipe.setScoped((this.scopeT > 0.5 && this.mode !== 'menu') || inCine);
    cam.updateProjectionMatrix();
    this.sky!.position.copy(cam.position);
    ((this.sky!.material as THREE.ShaderMaterial).uniforms.time as { value: number }).value = t;

    this.rangeT -= dt;
    if (this.rangeT <= 0 && this.scopeT > 0.5) { this.rangeT = 0.08; this.measure(); }
    for (const f of this.builder!.animated) f(t, this.wind);
    if (this.snow) this.animateSnow(dt);
    if (this.rain) this.animateRain(dt);
    this.drawDynamic(cam);

    const u = this.pipe.uniforms;
    u.hurt.value = this.mode === 'menu' ? 0 : clamp(1 - this.hp / 100 + Math.max(0, 0.6 - this.hurtAge), 0, 1);
    u.grey.value = damp(u.grey.value, this.mode !== 'menu' && this.hp <= 0 ? 0.9 : this.holding ? 0.25 : 0, 6, dt);
    u.levels.value = this.scopeT > 0.5 || inCine ? 28 : 20;

    u.edge.value = this.xray.active ? 0.3 : 0.5;
    const showGun = drawGun && this.scopeT < 0.85 && !inCine;
    if (showGun) {
      this.rifle.update(dt, { bolt: this.bolt, reload: this.reload, kick: this.kick, hide: smooth(0, 1, this.scopeT), low: Math.max(this.crouch, this.pendingEnd ? 1 : 0), swayX: this.aimYaw, swayY: -this.aimPitch * 0.4, time: t });
    }
    if (this.xray.active) this.pipe.render(this.scene, this.xray.scene, cam);
    else this.pipe.render(this.scene, showGun ? this.rifle.scene : null);
  }

  private updateCine(dt: number, cam: THREE.PerspectiveCamera) {
    const c = this.cine!;
    if (this.xray.active) {
      this.timeScale = 0;
      this.xray.update(dt, cam);
    } else if (c.bullet) {
      this.timeScale = c.scale;
      const b = c.bullet, d = V1.copy(b.v).normalize(), left = b.p.distanceTo(c.at);
      const side = V2.crossVectors(d, UP).normalize();
      const near = 1 - smooth(8, 60, left);
      cam.fov = 48;
      cam.position.copy(b.p).addScaledVector(d, -1.5 - near * 1.2).addScaledVector(side, this.orbit * (0.35 + near * 0.9)).addScaledVector(UP, 0.22 + near * 0.3);
      cam.lookAt(V3.copy(b.p).addScaledVector(d, 6));
      c.dir.copy(d);
    } else {
      this.timeScale = 0.3;
      c.hold -= dt;
      const side = V2.crossVectors(c.dir, UP).normalize();
      cam.fov = 42;
      cam.position.copy(c.at).addScaledVector(c.dir, c.wide ? -17 : -5).addScaledVector(side, this.orbit * (2.2 + (1.15 - c.hold) * 0.5)).addScaledVector(UP, c.wide ? 6 : 1.1);
      cam.lookAt(c.at);
      if (c.hold <= 0) this.endCine();
    }
  }

  private animateSnow(dt: number) {
    const a = this.snow!.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) {
      let x = a.getX(i) + (this.wind.x * 0.5 + Math.sin(i + this.time) * 0.4) * dt, y = a.getY(i) - (1.6 + (i % 5) * 0.3) * dt;
      if (y < 0) y += 40;
      if (x > 30) x -= 60; else if (x < -30) x += 60;
      a.setXYZ(i, x, y, a.getZ(i));
    }
    a.needsUpdate = true;
    this.snow!.position.set(this.eye.x, this.eye.y - 20, this.eye.z);
  }

  private animateRain(dt: number) {
    const a = this.rain!.geometry.getAttribute('position') as THREE.BufferAttribute, p = a.array as Float32Array;
    const sx = this.wind.x * 0.7, sy = -26, len = 0.035;
    for (let i = 0; i < p.length; i += 6) {
      let x = p[i] + sx * dt, y = p[i + 1] + sy * dt;
      if (y < 0) y += 34;
      if (x > 25) x -= 50; else if (x < -25) x += 50;
      p[i] = x; p[i + 1] = y;
      p[i + 3] = x + sx * len; p[i + 4] = y + sy * len; p[i + 5] = p[i + 2];
    }
    a.needsUpdate = true;
    this.rain!.position.set(this.eye.x, this.eye.y - 17, this.eye.z);
  }

  private drawDynamic(cam: THREE.PerspectiveCamera) {
    this.batch.begin();
    this.glow.begin();
    for (const p of this.people) {
      if (p !== this.xray.person) p.draw(this.batch, this.glow);
      if (p.glint && p.alive) {
        p.headPos(V1).add(V2.set(0, 0.08, 0.7));
        const d = V1.distanceTo(this.eye);
        const s = (p.glint === 2 ? 1.15 + Math.sin(this.time * 22) * 0.35 : 0.6) * (d / 200);
        const c = p.glint === 2 ? 0xffffff : 0xfff2c8;
        this.glow.add(null, V1.x, V1.y, V1.z, s * 0.42, s * 0.42, 0.05, c);
        this.glow.add(null, V1.x, V1.y, V1.z, s * 1.7, s * 0.12, 0.05, c);
        this.glow.add(null, V1.x, V1.y, V1.z, s * 0.12, s * 1.7, 0.05, c);
      }
    }
    for (const b of this.bullets) {
      V1.copy(b.v).normalize();
      QT.setFromRotationMatrix(LOOK.lookAt(V1, V2.set(0, 0, 0), UP));
      if (b.cine && this.cine) {
        this.batch.add(null, b.p.x, b.p.y, b.p.z, 0.07, 0.07, 0.2, 0xd9964a, QT);
        this.batch.add(null, b.p.x + V1.x * 0.13, b.p.y + V1.y * 0.13, b.p.z + V1.z * 0.13, 0.045, 0.045, 0.08, 0xf0c07a, QT);
        for (let i = 1; i < 7; i++) this.glow.add(null, b.p.x - V1.x * i * 0.5, b.p.y - V1.y * i * 0.5, b.p.z - V1.z * i * 0.5, 0.0035 * (7 - i), 0.0035 * (7 - i), 0.34, 0xffffff, QT);
      } else if (b.age > 0.02) {
        const w = 0.03 + b.p.distanceTo(cam.position) * 0.0007;
        this.glow.add(null, b.p.x - V1.x * 2, b.p.y - V1.y * 2, b.p.z - V1.z * 2, w, w, 4, 0xfff2b8, QT);
      }
    }
    for (const h of this.holes) this.batch.add(null, h.p.x, h.p.y, h.p.z, h.s, h.s, h.s, 0x17130f);
    for (const t of this.tracers) {
      const s = (t.t / t.dur) * t.len;
      QT.setFromRotationMatrix(LOOK.lookAt(t.d, V2.set(0, 0, 0), UP));
      this.glow.add(null, t.a.x + t.d.x * s, t.a.y + t.d.y * s, t.a.z + t.d.z * s, 0.07, 0.07, 7, 0xffb070, QT);
    }
    this.particles.draw(this.glow);
    this.batch.end();
    this.glow.end();
  }
}

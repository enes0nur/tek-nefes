import * as THREE from 'three';
import { angleDiff, damp, pick } from '../core/rng';
import type { Person } from './Person';
import type { Cover } from '../levels/LevelBuilder';

export interface World {
  people: Person[];
  covers: Cover[];
  ground(x: number, z: number): number;
  /** İki nokta arasında engel yoksa true. */
  clear(a: THREE.Vector3, b: THREE.Vector3): boolean;
  eye: THREE.Vector3;
  escape?: [number, number, number?][];
  /** Kaçış noktasında bekleme (sn). */
  board: number;
  exits?: [number, number][];
  /** Keskin nişancı atışları arasında oyuncuya tanınan süre. */
  sniperPause: number;
  raiseAlarm(): void;
  /** Kaçacak hedef telaşla yola çıktı. */
  vipRuns(): void;
  shootAtPlayer(p: Person, chance: number, damage: number): void;
  escaped(p: Person): void;
  glintWarning(): void;
}

const A = new THREE.Vector3();
const B = new THREE.Vector3();
const C = new THREE.Vector3();

const toPlayer = (p: Person, w: World) => Math.atan2(w.eye.x - p.pos.x, w.eye.z - p.pos.z);

export function makeSuspicious(p: Person, w: World, delay = 0) {
  if (p.riding || p.asleep || !p.alive || p.out || p.alerted || p.def.role === 'plate') return;
  if (p.def.role === 'civil') return panic(p, w);
  if (p.def.role === 'sniper') return;
  if (p.state === 'flee' || (p.state === 'suspect' && p.timer < 5)) return makeAlert(p, w);
  p.state = 'suspect';
  p.timer = 6 + delay;
}

export function makeAlert(p: Person, w: World) {
  if (p.riding || p.asleep || !p.alive || p.out || p.alerted || p.def.role === 'plate' || p.def.role === 'sniper') return;
  if (p.def.role === 'civil') return panic(p, w);
  p.alerted = true;
  p.shoutT = 1.4;
  w.raiseAlarm();
  if (p.def.role === 'hvt') {
    if (p.state === 'flee') return;
    p.indoors = false;
    w.vipRuns();
    p.state = 'flee';
    p.timer = 0.9;
    p.route = [...(w.escape ?? [])];
    return;
  }
  p.state = 'cover';
  p.goal = findCover(p, w);
  p.timer = 0;
}

/** Lambası sönen en yakın muhafız siperinden çıkıp bakmaya gider. */
export function lure(w: World, x: number, y: number, z: number, to: [number, number]): Person | null {
  let best: Person | null = null, bestD = 18;
  for (const p of w.people) {
    if (!p.armed || p.def.role === 'sniper' || p.def.y !== undefined || !p.alive || p.out || p.alerted || p.lame || p.riding) continue;
    if (p.state !== 'patrol' && p.state !== 'suspect') continue;
    const d = Math.hypot(p.pos.x - x, p.pos.z - z);
    if (d >= bestD || Math.abs(p.pos.y - y) > 7) continue;
    if (!w.clear(A.set(p.pos.x, p.pos.y + 0.6, p.pos.z), B.set(to[0], w.ground(...to) + 0.6, to[1]))) continue;
    best = p;
    bestD = d;
  }
  if (best) {
    best.state = 'lure';
    best.goal = new THREE.Vector3(to[0], 0, to[1]);
    best.timer = 6;
  }
  return best;
}

function panic(p: Person, w: World) {
  if (p.state !== 'patrol') return;
  const exits = (w.exits ?? []).slice().sort((a, b) => Math.hypot(a[0] - p.pos.x, a[1] - p.pos.z) - Math.hypot(b[0] - p.pos.x, b[1] - p.pos.z));
  A.set(p.pos.x, p.pos.y + 0.6, p.pos.z);
  const exit = exits.find(([x, z]) => w.clear(A, B.set(x, p.pos.y + 0.6, z)));
  p.timer = Math.random() * 0.5;
  if (exit && Math.random() < 0.75) {
    p.state = 'flee';
    p.route = [exit];
  } else p.state = 'cower';
}

/**
 * Çatışmada yeni konum: oyuncuyu görebildiği, düz çizgide ulaşılan bir yer.
 * Çoğunlukla öne doğru seçilir; düşman sinip beklemez, yer değiştirerek yaklaşır.
 */
function nextSpot(p: Person, w: World): THREE.Vector3 | null {
  if (p.def.y !== undefined || p.lame) return null;
  A.set(p.pos.x, p.pos.y + 0.6, p.pos.z);
  for (let i = 0; i < 16; i++) {
    const x = p.pos.x + (Math.random() < 0.5 ? -1 : 1) * (2.5 + Math.random() * 8), z = p.pos.z + Math.random() * 11 - 2;
    if (z > -45 || Math.abs(x) > 60) continue;
    const y = w.ground(x, z);
    if (Math.abs(y - p.pos.y) > 1.2 || !w.clear(A, B.set(x, y + 0.6, z))) continue;
    if (!w.clear(C.set(x, y + 0.2, z), B.set(x + 0.05, y + 2.2, z)) || !w.clear(B, w.eye)) continue;
    if (w.people.some((o) => o !== p && o.alive && Math.hypot(o.pos.x - x, o.pos.z - z) < 2)) continue;
    return new THREE.Vector3(x, y, z);
  }
  return null;
}

/** Yol bulma yok: yalnızca düz çizgide engelsiz ulaşılan siperler seçilir. */
function findCover(p: Person, w: World): THREE.Vector3 | null {
  let best: Cover | null = null;
  let bestD = 26;
  A.set(p.pos.x, p.pos.y + 0.5, p.pos.z);
  for (const c of w.covers) {
    if (Math.abs(c.y - p.pos.y) > 0.8) continue;
    const d = Math.hypot(c.x - p.pos.x, c.z - p.pos.z);
    if (d >= bestD || !w.clear(A, B.set(c.x, p.pos.y + 0.5, c.z))) continue;
    // Arkasından ayağa kalkınca oyuncuyu göremediği siper işe yaramaz
    if (!w.clear(B.set(c.x, c.y + 2, c.z), w.eye)) continue;
    if (w.people.some((o) => o !== p && o.alive && o.goal && Math.hypot(o.goal.x - c.x, o.goal.z - c.z) < 1)) continue;
    best = c;
    bestD = d;
  }
  return best ? new THREE.Vector3(best.x, best.y, best.z) : null;
}

/** Devriye -> Şüphe -> Konum alma -> Karşı ateş (sürekli yer değiştirerek) / Kaçış durum makinesi. */
export function updatePerson(p: Person, w: World, dt: number) {
  p.animate(dt);
  if (!p.alive) return;
  if (p.state === 'bleed') {
    p.vel.set(0, 0, 0);
    p.bleedT -= dt;
    if (p.bleedT <= 0) p.kill(Math.sin(p.fallYaw), Math.cos(p.fallYaw));
    return;
  }
  const { role, path } = p.def;
  // Bacağı kırılan yürüyemez: olduğu yerde çöker, silahı varsa oradan ateş eder
  if (p.riding || p.asleep || (p.indoors && p.state === 'patrol')) return;
  if (p.lame && p.state !== 'fight' && p.state !== 'cower') {
    p.vel.set(0, 0, 0);
    p.state = p.armed ? 'fight' : 'cower';
    p.goal = null;
    p.timer = 2.5;
  }
  if (role === 'sniper') return updateSniper(p, w, dt);
  const speed = p.def.speed ?? 1.25;

  if (p.alerted && p.shoutT > 0) {
    p.shoutT -= dt;
    if (p.shoutT <= 0) for (const o of w.people) if (o !== p && o.pos.distanceTo(p.pos) < (o.def.role === 'hvt' ? 70 : 38)) makeAlert(o, w);
  }

  switch (p.state) {
    case 'patrol': {
      p.aim = damp(p.aim, 0, 5, dt);
      p.crouch = damp(p.crouch, 0, 6, dt);
      if (role !== 'civil' && role !== 'plate') {
        for (const o of w.people) {
          if (o.state !== 'dead' || o.noticed || o.deadT < 0.6 || o.def.role === 'civil') continue;
          const d = o.pos.distanceTo(p.pos);
          const facing = Math.abs(angleDiff(p.yaw, Math.atan2(o.pos.x - p.pos.x, o.pos.z - p.pos.z))) < 1.3;
          if (d < 5 || (d < 17 && facing && w.clear(p.headPos(A), B.copy(o.pos).setY(o.pos.y + 0.6)))) {
            o.noticed = true;
            makeAlert(p, w);
            return;
          }
        }
      }
      if (path.length > 1) {
        if (p.wait > 0) {
          p.wait -= dt;
          p.vel.set(0, 0, 0);
          if (role !== 'plate') p.turn(p.yaw + Math.sin(p.phase * 0.7) * 0.4, dt, 1.2);
        } else {
          // Gidip gelen devriye: 0,1,2,1,0...
          const n = path.length, cyc = p.wp % (2 * n - 2), i = cyc < n ? cyc : 2 * n - 2 - cyc;
          if (p.moveTo(path[i][0], path[i][1], speed, dt)) {
            p.wp++;
            p.wait = (p.def.wait ?? 2) * (role === 'plate' ? 1 : 0.6 + Math.random() * 0.8);
          }
        }
        if (role === 'plate') p.yaw = 0;
      } else if (role !== 'plate') p.turn(p.homeYaw + Math.sin(p.phase * 0.45) * 0.55, dt, 2);
      if (p.def.y === undefined) p.pos.y = w.ground(p.pos.x, p.pos.z);
      return;
    }
    case 'suspect':
      p.vel.set(0, 0, 0);
      p.timer -= dt;
      p.aim = damp(p.aim, role === 'hvt' ? 0 : 0.5, 4, dt);
      p.turn(toPlayer(p, w) + Math.sin(p.phase * 1.3) * 0.9, dt, 3);
      if (p.timer <= 0) p.state = 'patrol';
      return;
    case 'lure': {
      // Işığın altına gelir, 6 sn bakınır, sonra yerine döner
      p.aim = damp(p.aim, 0.25, 4, dt);
      if (p.goal) {
        if (p.moveTo(p.goal.x, p.goal.z, 1.9, dt)) p.goal = null;
      } else if (p.timer > 0) {
        p.timer -= dt;
        p.turn(toPlayer(p, w) + Math.sin(p.phase * 1.1) * 1.1, dt, 2.5);
      } else if (p.moveTo(path[0][0], path[0][1], speed, dt)) {
        p.wp = 1;
        p.state = 'patrol';
      }
      p.pos.y = w.ground(p.pos.x, p.pos.z);
      return;
    }
    case 'cover': {
      p.aim = damp(p.aim, 0.2, 5, dt);
      if (p.shoutT > 0.9) return void p.vel.set(0, 0, 0);
      if (!p.goal || p.moveTo(p.goal.x, p.goal.z, role === 'heavy' ? 2.6 : 3.8, dt)) {
        p.vel.set(0, 0, 0);
        p.state = 'fight';
        p.timer = 0.4 + Math.random() * 0.7;
      }
      if (p.def.y === undefined) p.pos.y = w.ground(p.pos.x, p.pos.z);
      return;
    }
    case 'fight': {
      // timer > 0: kısa süre eğilir; < 0: ayakta nişan alır; -1.5'te ateş eder. Üç atışta bir yer değiştirir.
      p.timer -= dt;
      const up = p.timer < 0;
      p.turn(toPlayer(p, w), dt, 7);
      p.crouch = damp(p.crouch, p.lame ? 1 : up ? 0 : 0.55, 7, dt);
      p.aim = damp(p.aim, up ? 1 : 0.3, 6, dt);
      if (p.timer < -1.5 && p.shots >= 0) {
        if (w.clear(p.headPos(A), w.eye)) {
          p.shootFlash();
          w.shootAtPlayer(p, Math.min(0.42, 0.08 + p.shots * 0.05), role === 'heavy' ? 24 : 16);
        }
        p.shots++;
        p.timer = -0.6;
        if (p.shots % 3 === 0) {
          p.timer = 0.8 + Math.random() * 0.8;
          p.goal = nextSpot(p, w);
          if (p.goal) p.state = 'cover';
        }
      }
      return;
    }
    case 'flee': {
      p.crouch = damp(p.crouch, 0, 6, dt);
      p.timer -= dt;
      if (p.timer > 0) return;
      const next = p.route[0];
      if (!next) {
        p.vel.set(0, 0, 0);
        p.boardT += dt;
        if (role === 'hvt' && p.boardT < w.board) return;
        p.state = 'gone';
        w.escaped(p);
        return;
      }
      const run = role !== 'hvt' ? 4.4 : p.alerted ? 3.6 : 2.4;
      const left = Math.hypot(next[0] - p.pos.x, next[1] - p.pos.z);
      if (p.moveTo(next[0], next[1], run, dt)) p.route.shift();
      if (next[2] !== undefined) p.pos.y += (next[2] - p.pos.y) * Math.min(1, (run * dt) / Math.max(left, 0.001));
      else if (p.def.y === undefined) p.pos.y = w.ground(p.pos.x, p.pos.z);
      return;
    }
    case 'cower':
      p.vel.set(0, 0, 0);
  }
}

/** Keskin nişancı: tarar, kısa kısa parlar, nişanı sabitler, ateş eder, yer değiştirir. */
function updateSniper(p: Person, w: World, dt: number) {
  const spots = p.def.spots!;
  p.turn(toPlayer(p, w), dt, 5);
  p.timer += dt;
  switch (p.state) {
    case 'patrol': // tarama
      p.crouch = damp(p.crouch, 0, 5, dt);
      p.aim = damp(p.aim, 1, 4, dt);
      p.glint = p.timer % 2.6 < 0.45 ? 1 : 0;
      if (p.timer > 6 + p.shots * 0.5 && w.sniperPause <= 0 && w.people.every((o) => o === p || o.glint < 2)) {
        p.state = 'fight';
        p.timer = 0;
        p.glint = 2;
        w.glintWarning();
      }
      return;
    case 'fight':
      if (p.timer > 2.8) {
        p.shootFlash();
        p.shots++;
        p.glint = 0;
        w.raiseAlarm();
        w.shootAtPlayer(p, 0.92, 45);
        w.sniperPause = 4;
        p.state = 'suspect';
        p.timer = 0;
      }
      return;
    case 'suspect': // sürgü çeker: kısa korumasız an, sonra eğilip yer değiştirir
      if (p.timer > 2.4) p.crouch = damp(p.crouch, 1, 6, dt);
      if (p.timer > 3) {
        const free = spots.map((_, i) => i).filter((i) => i !== p.spot);
        p.spot = pick(free, Math.random());
        p.pos.set(...spots[p.spot]);
        p.crouch = 1;
        p.state = 'cover';
        p.timer = 0;
      }
      return;
    case 'cover':
      p.crouch = 1;
      p.glint = 0;
      if (p.timer > 1) {
        p.state = 'patrol';
        p.timer = 1 + Math.random() * 2;
      }
  }
}

/** Vurulmadan yakınından mermi geçen nişancı hemen siner ve yer değiştirir. */
export function suppressSniper(p: Person) {
  if (p.def.role !== 'sniper' || p.asleep || !p.alive || p.state === 'cover' || (p.state === 'suspect' && p.timer > 2.2)) return;
  p.state = 'suspect';
  p.glint = 0;
  p.timer = 2.2;
}

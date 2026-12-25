import type { Vector3 } from 'three';
import type { Prop } from '../levels/LevelBuilder';

export const GRAVITY = 9.81;
/** Rüzgârın (m/sn) mermiye verdiği yatay ivme katsayısı. */
export const WIND_FACTOR = 0.34;
/** Dürbünün sıfırlandığı mesafe (m). */
export const ZERO_RANGE = 100;

/** Sabit ivme altında kesin çözüm: sonuç adım büyüklüğüne bağlı değildir. */
export function stepBullet(p: Vector3, v: Vector3, wind: Vector3, dt: number) {
  const ax = wind.x * WIND_FACTOR;
  const az = wind.z * WIND_FACTOR;
  const h = 0.5 * dt * dt;
  p.x += v.x * dt + ax * h;
  p.y += v.y * dt - GRAVITY * h;
  p.z += v.z * dt + az * h;
  v.x += ax * dt;
  v.y -= GRAVITY * dt;
  v.z += az * dt;
}

/** Namlunun, mermi ZERO_RANGE'de nişan çizgisiyle buluşsun diye yukarı kaldırıldığı açı. */
export const zeroAngle = (speed: number) => 0.5 * Math.asin((GRAVITY * ZERO_RANGE) / (speed * speed));

/** `distance` metredeki hedef için nişangâhın altındaki tutuş açısı (radyan). */
export const holdAngle = (distance: number, speed: number) => (GRAVITY * distance) / (2 * speed * speed) - zeroAngle(speed);

/** Yan rüzgârın `distance` metrede yarattığı sapma açısı (radyan). */
export const driftAngle = (distance: number, speed: number, crossWind: number) => (WIND_FACTOR * crossWind * distance) / (2 * speed * speed);

export interface Aabb {
  minX: number; minY: number; minZ: number;
  maxX: number; maxY: number; maxZ: number;
  metal?: boolean;
  /** Delinebilir yüzey: merminin geçerken yitirdiği hız oranı. Yoksa mermi durur. */
  loss?: number;
  dust?: number[];
  /** Vurulunca bir şey yapan nesne: lamba, yakıt varili, motor. */
  prop?: Prop;
}

/** Bu hızın (m/sn) altına düşecek mermi yüzeyi delemez. */
export const MIN_PIERCE_SPEED = 130;

/**
 * Mermi `box`a girdiğinde delip geçiyorsa `p` çıkış noktasına taşınır, `v` yavaşlar.
 * `hit` giriş noktasıdır. Delemezse false döner ve hiçbir şey değişmez.
 */
export function pierce(hit: Vector3, p: Vector3, v: Vector3, box: Aabb): boolean {
  if (box.loss === undefined) return false;
  const speed = v.length(), next = speed * (1 - box.loss);
  if (next < MIN_PIERCE_SPEED) return false;
  const far = 40 / speed;
  const bx = hit.x + v.x * far, by = hit.y + v.y * far, bz = hit.z + v.z * far;
  const back = segmentAabb(bx, by, bz, hit.x, hit.y, hit.z, box);
  const t = (back < 0 ? 0 : 1 - back) * far + 0.02 / speed;
  p.set(hit.x + v.x * t, hit.y + v.y * t, hit.z + v.z * t);
  v.multiplyScalar(1 - box.loss);
  return true;
}

/** Doğru parçası - kutu kesişimi; 0..1 arası oran ya da -1. */
export function segmentAabb(ax: number, ay: number, az: number, bx: number, by: number, bz: number, box: Aabb): number {
  let t0 = 0;
  let t1 = 1;
  const axes: [number, number, number, number][] = [
    [ax, bx - ax, box.minX, box.maxX],
    [ay, by - ay, box.minY, box.maxY],
    [az, bz - az, box.minZ, box.maxZ],
  ];
  for (const [o, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return -1;
      continue;
    }
    let a = (lo - o) / d;
    let b = (hi - o) / d;
    if (a > b) [a, b] = [b, a];
    if (a > t0) t0 = a;
    if (b < t1) t1 = b;
    if (t0 > t1) return -1;
  }
  return t0;
}

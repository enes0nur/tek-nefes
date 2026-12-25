import * as THREE from 'three';
import type { BoxBatch } from './BoxBatch';

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; color: number; grav: number; drag: number; grow: number }

/** Küp parçacık havuzu: toz, duman, kovan, kıvılcım. */
export class Particles {
  private list: P[] = [];

  clear() {
    this.list.length = 0;
  }

  spawn(at: THREE.Vector3, n: number, colors: number[], o: { speed: number; size: number; life: number; grav?: number; dir?: THREE.Vector3; drag?: number; grow?: number }) {
    for (let i = 0; i < n; i++) {
      if (this.list.length >= 420) this.list.shift();
      const rnd = () => (Math.random() - 0.5) * 2;
      const life = o.life * (0.6 + Math.random() * 0.7);
      this.list.push({
        x: at.x, y: at.y, z: at.z,
        vx: rnd() * o.speed + (o.dir?.x ?? 0), vy: rnd() * o.speed + (o.dir?.y ?? 0), vz: rnd() * o.speed + (o.dir?.z ?? 0),
        life, max: life, size: o.size * (0.6 + Math.random() * 0.8), color: colors[Math.floor(Math.random() * colors.length)],
        grav: o.grav ?? 9, drag: o.drag ?? 0.5, grow: o.grow ?? 0,
      });
    }
  }

  update(dt: number, wind: THREE.Vector3) {
    for (const p of this.list) {
      p.life -= dt;
      const k = Math.exp(-p.drag * dt);
      p.vx = p.vx * k + wind.x * (1 - k);
      p.vy = p.vy * k - p.grav * dt;
      p.vz = p.vz * k + wind.z * (1 - k);
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.size += p.grow * dt;
    }
    this.list = this.list.filter((p) => p.life > 0);
  }

  draw(batch: BoxBatch) {
    for (const p of this.list) {
      const s = p.size * Math.min(1, (p.life / p.max) * 1.6);
      batch.add(null, p.x, p.y, p.z, s, s, s, p.color);
    }
  }
}

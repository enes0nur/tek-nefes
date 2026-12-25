import * as THREE from 'three';
import type { LevelBuilder, Prop } from '../levels/LevelBuilder';
import type { ConvoyDef } from '../levels/types';
import { GeometryBuilder } from '../rendering/GeometryBuilder';
import type { Aabb } from './Ballistics';
import type { Person } from './Person';

interface Car { name: 'truck' | 'van'; node: THREE.Group; x: number; speed: number; boxes: { box: Aabb; dx: number; w: number }[]; riders: Person[]; gone: boolean }

/** Sivil minibüsün kamyona göre önde gittiği mesafe (m). */
const GAP = 15;
/** Kasada oturanların ayak yüksekliği. */
const BED = 1.05;

/** +x yönünde giden sivil minibüs ve hedefi taşıyan kamyon. Çarpışma kutuları araçla birlikte kayar. */
export class Convoy {
  private t = 0;
  private started = false;
  private stopping = false;
  private unloaded = false;
  private truck: Car;
  private van: Car;

  constructor(private def: ConvoyDef, private b: LevelBuilder, people: Person[]) {
    this.truck = this.make('truck', def.from, people);
    this.van = this.make('van', def.from + GAP, people);
    for (const c of [this.truck, this.van]) this.place(c);
  }

  private make(name: Car['name'], x: number, people: Person[]): Car {
    const g = new GeometryBuilder(), boxes: Car['boxes'] = [], { y, z } = this.def;
    const part = (dx: number, dy: number, w: number, h: number, soft?: 'cloth' | 'sheet') => {
      const box = this.b.collide(x + dx, y + dy, z, w, h, 2.5, soft !== 'cloth', soft);
      boxes.push({ box, dx, w });
      return box;
    };
    const wheels = (xs: number[]) => { for (const dx of xs) for (const s of [-1.1, 1.1]) g.box('gun', dx, 0, s, 1.1, 1.1, 0.4, 0x202326); };
    if (name === 'truck') {
      g.box('gun', 0, 0.6, 0, 9, 0.45, 2.3, 0x2f3437);
      g.box('cloth', -1.6, BED, 0, 5.4, 2.4, 2.5, 0x6f8a62);
      g.box('gun', 2, 1, 0, 1.7, 2.1, 2.4, 0x4d6350);
      g.box('window', 2.05, 2.05, 0, 1.4, 0.85, 2.46, 0xffffff, { fit: true });
      g.box('gun', 3.75, 1, 0, 1.8, 1.15, 2.3, 0x5b755e);
      g.box('gun', 3.75, 1.35, 0, 1.2, 0.4, 2.36, 0x2b2f31);
      for (const s of [-0.8, 0.8]) g.box('plain', 4.68, 1.3, s, 0.1, 0.36, 0.4, 0xffe9a0, { glow: true });
      wheels([-3.2, -1.9, 3.3]);
      part(0, 0.55, 9, 0.45);
      part(-1.6, BED, 5.4, 2.4, 'cloth');
      part(2, 1, 1.7, 2.1);
      const box = part(3.75, 1, 1.9, 1.2);
      const engine: Prop = { kind: 'engine', label: 'Motor', alive: true, box, pos: new THREE.Vector3() };
      box.prop = engine;
    } else {
      g.box('gun', 0, 0.5, 0, 5.6, 1.1, 2.2, 0xf0ead6);
      g.box('window', -0.3, 1.6, 0, 4.6, 0.85, 2.1, 0xffffff, { fit: true });
      g.box('gun', -0.3, 2.45, 0, 4.8, 0.2, 2.2, 0xf0ead6);
      g.box('gun', 0, 0.95, 0, 5.64, 0.22, 2.24, 0x3f8fa8);
      for (const s of [-0.8, 0.8]) g.box('plain', 2.8, 0.9, s, 0.1, 0.3, 0.36, 0xffe9a0, { glow: true });
      wheels([-1.8, 1.8]);
      part(0, 0.5, 5.6, 2.15, 'sheet');
    }
    const node = g.build(true);
    this.b.dynamic.add(node);
    return { name, node, x, speed: 0, boxes, riders: people.filter((p) => p.def.ride?.car === name), gone: false };
  }

  private place(c: Car) {
    c.node.position.set(c.x, this.def.y, this.def.z);
    for (const { box, dx, w } of c.boxes) { box.minX = c.x + dx - w / 2; box.maxX = c.x + dx + w / 2; }
    for (const p of c.riders) {
      if (!p.riding) continue;
      p.pos.set(c.x + p.def.ride!.dx, this.def.y + (c.name === 'truck' ? BED : 0.5), this.def.z);
      p.vel.set(p.alive ? c.speed : 0, 0, 0);
    }
  }

  private remove(c: Car) {
    c.gone = true;
    c.node.visible = false;
    this.b.colliders.splice(0, this.b.colliders.length, ...this.b.colliders.filter((box) => !c.boxes.some((k) => k.box === box)));
    for (const p of c.riders) if (p.riding && p.alive) p.state = 'gone';
  }

  /** Motor vuruldu: kamyon yavaşlayıp durur. */
  stop() {
    this.stopping = true;
  }

  step(dt: number): 'start' | 'stop' | 'end' | null {
    this.t += dt;
    if (this.t < this.def.delay) return null;
    const { truck, van, def } = this;
    if (!van.gone) {
      van.speed = def.speed;
      van.x += van.speed * dt;
      this.place(van);
      if (van.x > def.to) this.remove(van);
    }
    if (!truck.gone) {
      truck.speed = this.stopping ? Math.max(0, truck.speed - dt * 5) : def.speed;
      truck.x += truck.speed * dt;
      this.place(truck);
      if (truck.x > def.to) {
        // Kasada ölümcül yaralı yatan hedef kaçmış sayılmaz
        const free = truck.riders.some((p) => p.def.role === 'hvt' && p.riding && p.alive && !p.out);
        this.remove(truck);
        return free ? 'end' : null;
      }
    }
    if (this.stopping && !this.unloaded && truck.speed === 0) {
      this.unloaded = true;
      for (const p of truck.riders) {
        if (!p.alive || p.out) continue;
        p.riding = false;
        p.vel.set(0, 0, 0);
        p.pos.set(truck.x + p.def.ride!.dx, def.y, def.z + 2.6);
      }
      return 'stop';
    }
    if (!this.started) {
      this.started = true;
      return 'start';
    }
    return null;
  }
}

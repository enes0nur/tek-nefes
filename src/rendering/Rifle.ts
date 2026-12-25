import * as THREE from 'three';
import { GeometryBuilder, disposeTree } from './GeometryBuilder';
import { clamp, smooth } from '../core/rng';

/** Birinci şahıs tüfek modeli; dünyadan ayrı bir sahnede çizilir, duvarlara girmez. */
export class Rifle {
  readonly scene = new THREE.Scene();
  private root = new THREE.Group();
  private bolt = new THREE.Group();
  private body: THREE.Group | null = null;
  private flash: THREE.Group;
  private sun = new THREE.DirectionalLight(0xffffff, 2.2);
  private hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1.4);
  private flashT = 0;
  readonly muzzle = new THREE.Vector3(0.3, -0.25, -2.6);

  constructor() {
    this.sun.position.set(-1, 2, 1);
    this.scene.add(this.sun, this.hemi, this.root);
    const f = new GeometryBuilder();
    f.box('plain', 0, -0.07, 0, 0.14, 0.14, 0.24, 0xfff6d0, { glow: true });
    f.box('plain', 0, -0.025, 0, 0.42, 0.05, 0.08, 0xffc252, { glow: true });
    f.box('plain', 0, -0.2, 0, 0.05, 0.4, 0.08, 0xffc252, { glow: true });
    this.flash = f.build(false);
    this.flash.position.set(0, 0.045, -2.42);
  }

  setModel(kind: 'saka' | 'kuzgun', scopeLevel: number) {
    if (this.body) disposeTree(this.body);
    disposeTree(this.bolt);
    const steel = kind === 'saka' ? 0x59636b : 0x33383f;
    const stock = kind === 'saka' ? 0x9b5f36 : 0x5d6b4c;
    const dark = 0x2a2f36;
    const b = new GeometryBuilder();
    b.box('wood', 0, -0.13, 0.12, 0.09, 0.15, 0.62, stock);        // dipçik
    b.box('wood', 0, -0.17, -0.2, 0.08, 0.13, 0.12, stock);         // kabza
    b.box('wood', 0, -0.07, -0.72, 0.095, 0.085, 0.95, stock);      // el kundağı
    b.box('gun', 0, 0, -0.45, 0.08, 0.085, 0.62, steel);            // gövde
    b.box('gun', 0, 0.02, -1.35, 0.045, 0.05, 1.5, steel);          // namlu
    b.box('gun', 0, 0.005, -2.14, 0.07, 0.08, 0.2, dark);           // alev gizleyen
    b.box('gun', 0, -0.2, -0.52, 0.065, 0.16, 0.2, dark);           // şarjör
    b.box('gun', 0, 0.085, -0.38, 0.03, 0.05, 0.05, dark);
    b.box('gun', 0, 0.085, -0.68, 0.03, 0.05, 0.05, dark);
    const L = 0.5 + scopeLevel * 0.05;
    b.box('gun', 0, 0.125, -0.56, 0.05, 0.05, L, dark);               // dürbün
    b.box('gun', 0, 0.115, -0.56 - L / 2, 0.07, 0.07, 0.14, dark);
    b.box('gun', 0, 0.12, -0.56 + L / 2, 0.06, 0.06, 0.08, dark);
    b.box('plain', 0, 0.123, -0.56 - L / 2 - 0.071, 0.054, 0.054, 0.01, 0x78b6d8, { glow: true });
    b.box('gun', 0, 0.17, -0.56, 0.035, 0.035, 0.05, steel);
    if (kind === 'kuzgun') { b.box('gun', 0.05, -0.06, -1.05, 0.02, 0.02, 0.4, dark); b.box('gun', -0.05, -0.06, -1.05, 0.02, 0.02, 0.4, dark); }
    // Destek eli ve kol
    b.box('plain', -0.02, -0.17, -0.92, 0.13, 0.1, 0.17, 0x3c4a45);
    b.box('sack', -0.12, -0.3, -0.62, 0.13, 0.14, 0.55, 0x6f7d58);
    this.body = b.build(false);
    const k = new GeometryBuilder();
    k.box('gun', 0, 0.012, -0.36, 0.045, 0.05, 0.2, 0xb9c2c8);
    k.box('gun', 0.085, 0.01, -0.3, 0.11, 0.028, 0.03, 0xb9c2c8);
    k.box('gun', 0.145, -0.01, -0.3, 0.045, 0.05, 0.05, dark);
    this.bolt = k.build(false);
    this.root.clear();
    this.root.add(this.body, this.bolt, this.flash);
  }

  light(sunColor: number, hemiSky: number) {
    this.sun.color.set(sunColor);
    this.hemi.color.set(hemiSky);
  }

  fire() {
    this.flashT = 0.06;
  }

  /** bolt: 0-1 sürgü döngüsü, reload: 0-1, kick: geri tepme, hide: dürbün geçişi, low: siper. */
  update(dt: number, s: { bolt: number; reload: number; kick: number; hide: number; low: number; swayX: number; swayY: number; time: number }) {
    this.flashT -= dt;
    this.flash.visible = this.flashT > 0;
    this.flash.rotation.z = Math.floor(s.time * 60) * 1.1;
    const pull = s.bolt > 0 ? smooth(0.12, 0.38, s.bolt) * (1 - smooth(0.55, 0.82, s.bolt)) : 0;
    const lift = s.bolt > 0 ? smooth(0, 0.14, s.bolt) * (1 - smooth(0.82, 0.97, s.bolt)) : 0;
    this.bolt.position.z = pull * 0.2;
    this.bolt.rotation.z = lift * 0.9;
    const dip = s.reload > 0 ? smooth(0, 0.2, s.reload) * (1 - smooth(0.8, 1, s.reload)) : 0;
    const low = clamp(s.low + dip * 0.8, 0, 1);
    this.root.position.set(
      0.36 - s.hide * 0.36 + s.swayX * 1.5,
      -0.4 + s.hide * 0.25 - low * 0.34 + s.swayY * 1.5 + Math.sin(s.time * 1.7) * 0.004,
      -0.72 + s.kick * 0.2 + s.hide * 0.05,
    );
    this.root.rotation.set(s.kick * 0.12 - low * 0.35 + lift * 0.03, 0.03 * (1 - s.hide), -lift * 0.1 + dip * 0.5);
  }
}

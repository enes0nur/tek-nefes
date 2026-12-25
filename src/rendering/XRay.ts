import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/rng';
import { BODY_SCALE, detached, TISSUES, VOXELS, type Wound } from '../gameplay/Anatomy';
import type { Person } from '../gameplay/Person';
import { BoxBatch } from './BoxBatch';

export interface XRayLabel { text: string; t: number; at: THREE.Vector3; shown: boolean }
interface Item { p: THREE.Vector3; q: THREE.Quaternion; s: number; c: number; bone: boolean; t: number; n: THREE.Vector3; d: number; struck: boolean; wreck: boolean; seed: number; swing: number }

const APPROACH = 0.4;
const INSIDE = 1.25;
const AFTER = 1.05;
const V = new THREE.Vector3();
const W = new THREE.Vector3();
const Q = new THREE.Quaternion();
const Q2 = new THREE.Quaternion();
const LOOK = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Vector3();
const col = new THREE.Color();
const mix = (c: number, to: number, k: number) => col.set(c).lerp(new THREE.Color(to), k).getHex();

/**
 * İsabet anının röntgeni. Dünya donar; mermi vücudun içinden yavaşça geçer.
 * Hangi vokselin parçalanacağı, hasarı hesaplayan yolun aynısından okunur.
 */
export class XRay {
  readonly scene = new THREE.Scene();
  active = false;
  person: Person | null = null;
  labels: XRayLabel[] = [];
  private ghost = new BoxBatch(90, 'ghost');
  private body = new BoxBatch(3600, 'lit');
  private fx = new BoxBatch(500, 'flat');
  private veil: THREE.ShaderMaterial;
  private items: Item[] = [];
  private t = 0;
  private entry = new THREE.Vector3();
  private dir = new THREE.Vector3();
  private side = new THREE.Vector3();
  private len = 0.3;
  private stopped = false;
  private breaks: { at: THREE.Vector3; t: number; push: number }[] = [];
  onTissue: (bone: boolean) => void = () => {};

  constructor() {
    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(1, 2, 2.5);
    const rim = new THREE.DirectionalLight(0x6fc4e8, 1.6);
    rim.position.set(-2, 0.5, -2);
    this.veil = new THREE.ShaderMaterial({
      // Karartma gövdeden ÖNCE çizilmeli; saydam sayılsaydı üstüne binerdi
      transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      depthTest: false, depthWrite: false,
      uniforms: { k: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'varying vec2 u; uniform float k; void main(){ float d = distance(u, vec2(.5)); gl_FragColor = vec4(mix(vec3(.012,.05,.075), vec3(.001,.006,.012), smoothstep(.1,.75,d)), k); }',
    });
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.veil);
    veil.frustumCulled = false;
    veil.renderOrder = -5;
    this.ghost.mesh.renderOrder = 5;
    this.body.mesh.castShadow = false;
    this.scene.add(sun, rim, new THREE.HemisphereLight(0xcfeaff, 0x35506a, 1.3), veil, this.body.mesh, this.ghost.mesh, this.fx.mesh);
  }

  /** Hasar uygulanmadan önce çağrılır; vücudun o anki pozunu saklar. */
  start(p: Person, wound: Wound, lines: { text: string; t: number }[], entry: THREE.Vector3, dir: THREE.Vector3, side: number, stopped: boolean) {
    this.active = true;
    this.person = p;
    this.t = 0;
    this.stopped = stopped;
    this.entry.copy(entry);
    this.dir.copy(dir);
    this.side.crossVectors(dir, UP).normalize().multiplyScalar(side);
    this.len = Math.max(0.14, wound.length);
    this.ghost.begin();
    p.draw(this.ghost, null);
    this.ghost.end();
    const quats = p.frames.map((f) => new THREE.Quaternion().setFromRotationMatrix(LOOK.extractRotation(f)));
    const struck = new Set(wound.tissues.map((x) => x.id));
    this.breaks = [];
    const limbBreak: ({ y: number; i: number } | null)[] = [null, null, null, null, null];
    for (const { j, t } of wound.joints) {
      limbBreak[j.f] = { y: j.y, i: this.breaks.length };
      this.breaks.push({ at: new THREE.Vector3(0, j.y, 0).applyMatrix4(p.frames[j.f]), t, push: 1 });
    }
    for (const { id, t } of wound.tissues) {
      if (!id.startsWith('limb')) continue;
      const f = Number(id[4]);
      if (limbBreak[f]) continue;
      const at = V.copy(entry).addScaledVector(dir, t).clone();
      const y = W.copy(at).applyMatrix4(LOOK.copy(p.frames[f]).invert()).y;
      limbBreak[f] = { y, i: this.breaks.length };
      this.breaks.push({ at, t, push: 0 });
    }
    this.items = [];
    for (const v of VOXELS) {
      if (detached(v.f, v.y, p.severed)) continue;
      const pos = new THREE.Vector3(v.x, v.y, v.z).applyMatrix4(p.frames[v.f]);
      const t = V.copy(pos).sub(entry).dot(dir);
      const n = V.copy(pos).sub(entry).addScaledVector(dir, -t).clone();
      const d = n.length();
      if (d > 0.001) n.divideScalar(d); else n.set(0, 1, 0);
      const bone = TISSUES[v.id].kind === 'bone';
      const hit = struck.has(v.id);
      const lb = limbBreak[v.f];
      const beyond = lb && (v.f === 0 ? v.y > lb.y : v.y < lb.y);
      const c = hit ? v.c : bone ? mix(v.c, 0x4f7f9c, 0.42) : mix(v.c, 0x17384a, 0.4);
      this.items.push({ p: pos, q: quats[v.f], s: v.s * BODY_SCALE, c, bone, t, n, d, struck: hit, wreck: hit && d < (v.s * 0.5 + (bone ? 0.026 : 0.022)) * BODY_SCALE, seed: (this.items.length * 0.618) % 1, swing: beyond ? lb!.i : -1 });
    }
    this.labels = lines.slice(0, 8).map((l) => ({ text: l.text, t: l.t, at: entry.clone().addScaledVector(dir, clamp(l.t, 0, this.len)), shown: false }));
  }

  stop() {
    this.active = false;
    this.person = null;
    this.labels = [];
  }

  private when(t: number) {
    return APPROACH + (clamp(t, 0, this.len) / this.len) * INSIDE;
  }

  /** Süre dolunca false döner. */
  update(dt: number, cam: THREE.PerspectiveCamera): boolean {
    this.t += dt;
    const T = this.t, end = APPROACH + INSIDE;
    if (T > end + AFTER) {
      this.stop();
      return false;
    }
    this.veil.uniforms.k.value = 0.93 * smooth(0, 0.3, T);
    const u = T < APPROACH ? lerp(-0.75, 0, T / APPROACH) : T < end ? ((T - APPROACH) / INSIDE) * this.len : this.stopped ? this.len : this.len + (T - end) * 2.6;

    for (const l of this.labels) {
      if (!l.shown && T > this.when(l.t)) { l.shown = true; this.onTissue(/kırıl|koptu/.test(l.text)); }
    }

    // Kamera merminin arkasından yana doğru döner
    const k = smooth(0, end + AFTER, T), ang = lerp(0.45, 1.25, k), R = lerp(1.55, 1.15, smooth(0, end, T)) * BODY_SCALE;
    const mid = V.copy(this.entry).addScaledVector(this.dir, Math.min(this.len, 0.4) * 0.5);
    cam.fov = 40;
    cam.position.copy(mid).addScaledVector(this.dir, -Math.cos(ang) * R).addScaledVector(this.side, Math.sin(ang) * R).addScaledVector(UP, 0.2);
    cam.lookAt(mid);

    this.body.begin();
    for (const it of this.items) {
      const tau = T - this.when(it.t);
      const pos = W.copy(it.p);
      let q = it.q, s = it.s, c = it.c;
      if (it.swing >= 0) {
        const b = this.breaks[it.swing], g = clamp((T - this.when(b.t)) * 1.1, 0, 1);
        if (g > 0) {
          // Kırıkta alt parça bükülür, eklem koptuğunda uzaklaşır
          Q.setFromAxisAngle(this.side, -(b.push ? 0.8 : 0.42) * smooth(0, 1, g));
          pos.sub(b.at).applyQuaternion(Q).add(b.at).addScaledVector(this.dir, (b.push ? 0.16 : 0.025) * g).addScaledVector(UP, -(b.push ? 0.07 : 0.012) * g);
          q = Q2.copy(Q).multiply(it.q);
        }
      }
      if (tau > 0 && it.t > -0.05 && it.t < this.len + 0.03) {
        if (it.wreck) {
          const e = (1 - Math.exp(-2.6 * tau)) / 2.6, sp = 0.18 + it.seed * 0.6;
          pos.addScaledVector(it.n, sp * e).addScaledVector(this.dir, (0.2 + ((it.seed * 7) % 1) * 0.75) * e).addScaledVector(UP, (((it.seed * 13) % 1) - 0.5) * 0.35 * e - 0.12 * tau * tau);
          s *= Math.max(0.4, 1 - tau * 0.28);
          Q.setFromAxisAngle(it.n, tau * (3 + it.seed * 8));
          q = Q2.copy(Q).multiply(it.q);
          if (tau < 0.1) c = 0xffffff; else if (it.bone && it.seed > 0.5) c = 0xd98a80;
        } else {
          // Geçici boşluk: basınç dalgası dokuyu iter, sonra geri döner
          const wave = Math.sin(clamp(tau * 2.4, 0, 1) * Math.PI);
          pos.addScaledVector(it.n, wave * (it.bone ? 0.012 : 0.05) * Math.exp(-it.d / 0.06));
          if (it.struck && it.d < 0.07) c = mix(it.c, it.bone ? 0xc4342e : 0x5c0a12, 0.55 * smooth(0, 0.2, tau));
        }
      }
      this.body.add(null, pos.x, pos.y, pos.z, s, s, s, c, q);
    }
    this.body.end();

    this.fx.begin();
    Q.setFromRotationMatrix(LOOK.lookAt(this.dir, ZERO, UP));
    const at = (d: number) => W.copy(this.entry).addScaledVector(this.dir, d);
    if (u < this.len + 2) {
      const b = at(u);
      const flat = this.stopped && T >= end ? 0.5 : 1;
      this.fx.add(null, b.x, b.y, b.z, 0.03 / flat, 0.03 / flat, 0.075 * flat, 0xf0a850, Q);
      const tip = at(u + 0.047 * flat);
      this.fx.add(null, tip.x, tip.y, tip.z, 0.019, 0.019, 0.03, 0xffdf9a, Q);
    }
    for (let i = 1; i < 26; i++) {
      const d = u - 0.05 - i * 0.034;
      if (d < -0.8) break;
      const m = at(d);
      const w = 0.011 * (1 - i / 27);
      this.fx.add(null, m.x, m.y, m.z, w, w, 0.034, d > 0 && d < this.len ? 0xff5a4a : 0xbfeaff, Q);
    }
    // Giriş ve çıkış sıçraması
    const burst = (d: number, t0: number, back: boolean, n: number) => {
      const tau = T - t0;
      if (tau <= 0) return;
      for (let i = 0; i < n; i++) {
        const a = i * 2.399, r = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1, e = (1 - Math.exp(-3 * tau)) / 3;
        const m = at(d + (back ? -1 : 1) * (0.25 + r * 1.1) * e);
        V.crossVectors(this.side, this.dir);
        m.addScaledVector(this.side, Math.cos(a) * (0.08 + r * 0.3) * e).addScaledVector(V, Math.sin(a) * (0.08 + r * 0.3) * e).addScaledVector(UP, -0.2 * tau * tau);
        const s = 0.022 * (0.5 + r) * Math.max(0.2, 1 - tau * 0.6);
        this.fx.add(null, m.x, m.y, m.z, s, s, s, i % 3 ? 0xc01f2a : 0xe8564e);
      }
    };
    burst(0, APPROACH, true, 22);
    if (!this.stopped) burst(this.len, end, false, 60);
    this.fx.end();
    return true;
  }
}

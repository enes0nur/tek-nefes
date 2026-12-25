import * as THREE from 'three';
import { texture, textureMeters, type TexName } from './Textures';

interface Bucket { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[] }
type V3 = [number, number, number];

const tmpColor = new THREE.Color();

/** Aynı dokuyu kullanan her şeyi tek geometride birleştirir: doku başına bir çizim çağrısı. */
export class GeometryBuilder {
  private buckets = new Map<string, Bucket>();

  private bucket(tex: TexName, glow: boolean): Bucket {
    const key = `${tex}|${glow ? 1 : 0}`;
    let b = this.buckets.get(key);
    if (!b) this.buckets.set(key, (b = { pos: [], nor: [], uv: [], col: [], idx: [] }));
    return b;
  }

  /** Köşeler saat yönünün tersine. `uvs` metre cinsindendir. */
  quad(tex: TexName, p: [V3, V3, V3, V3], uvs: [number, number][], color: number, shade: [number, number, number, number] = [1, 1, 1, 1], glow = false) {
    const b = this.bucket(tex, glow);
    const m = textureMeters(tex);
    const base = b.pos.length / 3;
    const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]];
    const e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    tmpColor.set(color);
    for (let i = 0; i < 4; i++) {
      b.pos.push(...p[i]);
      b.nor.push(nx, ny, nz);
      b.uv.push(uvs[i][0] / m, uvs[i][1] / m);
      b.col.push(tmpColor.r * shade[i], tmpColor.g * shade[i], tmpColor.b * shade[i]);
    }
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** (x, z) merkez, y taban. `fit`: doku yüzeye bir kez tam oturur (pencere gibi). */
  box(tex: TexName, x: number, y: number, z: number, w: number, h: number, d: number, color: number, o: { glow?: boolean; fit?: boolean; ao?: number } = {}) {
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    const m = textureMeters(tex);
    const uv = (a0: number, a1: number, b0: number, b1: number): [number, number][] =>
      o.fit ? [[0, 0], [m, 0], [m, m], [0, m]] : [[a0, b0], [a1, b0], [a1, b1], [a0, b1]];
    const lo = o.ao ?? (h > 1.5 ? 0.74 : 0.88);
    const s: [number, number, number, number] = o.glow ? [1, 1, 1, 1] : [lo, lo, 1, 1];
    const g = o.glow ?? false;
    this.quad(tex, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], uv(x0, x1, y0, y1), color, s, g);
    this.quad(tex, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], uv(x0, x1, y0, y1), color, s, g);
    this.quad(tex, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], uv(z0, z1, y0, y1), color, s, g);
    this.quad(tex, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], uv(z0, z1, y0, y1), color, s, g);
    this.quad(tex, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], uv(x0, x1, z0, z1), color, [1, 1, 1, 1], g);
    if (y0 > 1) this.quad(tex, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], uv(x0, x1, z0, z1), color, [0.6, 0.6, 0.6, 0.6], g);
  }

  /** Beşik çatı; mahya x ya da z eksenine paralel. */
  gable(tex: TexName, wall: TexName, x: number, y: number, z: number, w: number, h: number, d: number, axis: 'x' | 'z', color: number, wallColor: number) {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h;
    if (axis === 'x') {
      const s = Math.hypot(d / 2, h);
      this.quad(tex, [[x0, y, z1], [x1, y, z1], [x1, y1, z], [x0, y1, z]], [[x0, 0], [x1, 0], [x1, s], [x0, s]], color);
      this.quad(tex, [[x1, y, z0], [x0, y, z0], [x0, y1, z], [x1, y1, z]], [[x0, 0], [x1, 0], [x1, s], [x0, s]], color);
      this.quad(wall, [[x1, y, z1], [x1, y, z0], [x1, y1, z], [x1, y1, z]], [[z0, 0], [z1, 0], [z, h], [z, h]], wallColor);
      this.quad(wall, [[x0, y, z0], [x0, y, z1], [x0, y1, z], [x0, y1, z]], [[z0, 0], [z1, 0], [z, h], [z, h]], wallColor);
    } else {
      const s = Math.hypot(w / 2, h);
      this.quad(tex, [[x1, y, z1], [x1, y, z0], [x, y1, z0], [x, y1, z1]], [[z0, 0], [z1, 0], [z1, s], [z0, s]], color);
      this.quad(tex, [[x0, y, z0], [x0, y, z1], [x, y1, z1], [x, y1, z0]], [[z0, 0], [z1, 0], [z1, s], [z0, s]], color);
      this.quad(wall, [[x0, y, z1], [x1, y, z1], [x, y1, z1], [x, y1, z1]], [[x0, 0], [x1, 0], [x, h], [x, h]], wallColor);
      this.quad(wall, [[x1, y, z0], [x0, y, z0], [x, y1, z0], [x, y1, z0]], [[x0, 0], [x1, 0], [x, h], [x, h]], wallColor);
    }
  }

  cylinder(tex: TexName, x: number, y: number, z: number, r: number, h: number, color: number, sides = 10, topR = r) {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2, b = ((i + 1) / sides) * Math.PI * 2;
      const p = (ang: number, rad: number, yy: number): V3 => [x + Math.sin(ang) * rad, yy, z + Math.cos(ang) * rad];
      const u0 = a * r, u1 = b * r;
      this.quad(tex, [p(a, r, y), p(b, r, y), p(b, topR, y + h), p(a, topR, y + h)], [[u0, 0], [u1, 0], [u1, h], [u0, h]], color, [0.78, 0.78, 1, 1]);
      if (topR > 0.01) this.quad(tex, [[x, y + h, z], p(a, topR, y + h), p(b, topR, y + h), [x, y + h, z]], [[0, 0], [1, 0], [1, 1], [0, 0]], color);
    }
  }

  build(shadows: boolean): THREE.Group {
    const group = new THREE.Group();
    for (const [key, b] of this.buckets) {
      const [tex, glow] = key.split('|');
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      g.setIndex(b.idx);
      const params = { map: texture(tex as TexName), vertexColors: true };
      const mat = glow === '1' ? new THREE.MeshBasicMaterial(params) : new THREE.MeshLambertMaterial(params);
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = shadows && glow !== '1';
      mesh.receiveShadow = shadows;
      group.add(mesh);
    }
    return group;
  }
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    mats.forEach((x) => x.dispose());
  });
  root.removeFromParent();
}

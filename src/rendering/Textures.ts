import * as THREE from 'three';
import { mulberry, type Rng } from '../core/rng';

export type TexName =
  | 'grass' | 'dirt' | 'sand' | 'rock' | 'snow' | 'asphalt' | 'paving'
  | 'brick' | 'plaster' | 'concrete' | 'metal' | 'wood' | 'tiles' | 'sack' | 'leaf' | 'cloth' | 'window' | 'shutter' | 'gun' | 'plain';

/** 16 piksel = 1 metre. Bütün yüzeylerde piksel yoğunluğu aynıdır. */
export const TEXELS_PER_METER = 16;

type Put = (x: number, y: number, c: string) => void;
interface Recipe {
  size: number;
  base: string[];
  draw?: (put: Put, r: Rng, n: number) => void;
}

const hline = (put: Put, n: number, y: number, c: string) => { for (let x = 0; x < n; x++) put(x, y, c); };
const vline = (put: Put, y0: number, y1: number, x: number, c: string) => { for (let y = y0; y < y1; y++) put(x, y, c); };
const specks = (put: Put, r: Rng, n: number, count: number, colors: string[], w = 1) => {
  for (let i = 0; i < count; i++) {
    const x = Math.floor(r() * n), y = Math.floor(r() * n), c = colors[Math.floor(r() * colors.length)];
    for (let k = 0; k < w; k++) put((x + k) % n, y, c);
  }
};

// Dokular açık gridir; asıl rengi köşe renkleri (tint) verir. Böylece tek doku birçok renkte kullanılır.
const RECIPES: Record<TexName, Recipe> = {
  plain: { size: 32, base: ['#f4f4f4', '#ececec', '#fafafa'] },
  grass: { size: 64, base: ['#d6d6d6', '#e2e2e2', '#cacaca'], draw: (p, r, n) => { specks(p, r, n, 260, ['#ffffff', '#b2b2b2']); specks(p, r, n, 40, ['#a2a2a2'], 3); } },
  dirt: { size: 64, base: ['#dcdcdc', '#e6e6e6', '#d0d0d0'], draw: (p, r, n) => specks(p, r, n, 110, ['#bcbcbc', '#f6f6f6'], 2) },
  sand: { size: 64, base: ['#ececec', '#f3f3f3', '#e4e4e4'], draw: (p, r, n) => { for (let y = 3; y < n; y += 8) for (let x = 0; x < n; x++) if (r() > 0.35) p(x, (y + Math.round(Math.sin((x / n) * Math.PI * 4) * 2) + n) % n, '#d8d8d8'); } },
  rock: { size: 64, base: ['#d2d2d2', '#dddddd', '#c6c6c6'], draw: (p, r, n) => { specks(p, r, n, 46, ['#a8a8a8'], 7); specks(p, r, n, 40, ['#f2f2f2'], 5); } },
  snow: { size: 64, base: ['#fbfbfb', '#f6f6f6', '#ffffff'], draw: (p, r, n) => specks(p, r, n, 50, ['#e6e6e6'], 3) },
  asphalt: { size: 64, base: ['#dadada', '#d2d2d2', '#e2e2e2'], draw: (p, r, n) => specks(p, r, n, 180, ['#bdbdbd', '#f0f0f0']) },
  paving: {
    size: 32, base: ['#e0e0e0', '#e8e8e8', '#d8d8d8'],
    draw: (p, _r, n) => { for (let y = 0; y < n; y += 8) { hline(p, n, y, '#b0b0b0'); for (let x = (y / 8) % 2 ? 4 : 0; x < n; x += 8) vline(p, y, y + 8, x, '#b0b0b0'); } },
  },
  brick: {
    size: 32, base: ['#dadada', '#e6e6e6', '#cecece'],
    draw: (p, r, n) => {
      for (let y = 0; y < n; y += 4) {
        for (let x = (y / 4) % 2 ? 4 : 0; x < n + 4; x += 8) {
          if (r() > 0.7) for (let i = 1; i < 8; i++) for (let j = 1; j < 4; j++) p((x + i) % n, y + j, '#c0c0c0');
          vline(p, y, y + 4, x % n, '#a6a6a6');
        }
        hline(p, n, y, '#a6a6a6');
      }
    },
  },
  plaster: { size: 32, base: ['#f1f1f1', '#eaeaea', '#f7f7f7'], draw: (p, r, n) => { specks(p, r, n, 10, ['#d8d8d8'], 4); specks(p, r, n, 8, ['#ffffff'], 3); } },
  concrete: { size: 32, base: ['#dedede', '#e6e6e6', '#d6d6d6'], draw: (p, r, n) => { hline(p, n, 0, '#bababa'); vline(p, 0, n, 0, '#c4c4c4'); specks(p, r, n, 16, ['#c6c6c6'], 2); } },
  metal: { size: 32, base: ['#e4e4e4'], draw: (p, r, n) => { for (let x = 0; x < n; x += 4) { vline(p, 0, n, x, '#b4b4b4'); vline(p, 0, n, x + 1, '#fbfbfb'); vline(p, 0, n, x + 3, '#cfcfcf'); } specks(p, r, n, 12, ['#a4a4a4']); } },
  wood: { size: 32, base: ['#dedede', '#e8e8e8', '#d4d4d4'], draw: (p, r, n) => { for (let y = 0; y < n; y += 8) { hline(p, n, y, '#989898'); vline(p, y, y + 8, Math.floor(r() * n), '#a4a4a4'); } specks(p, r, n, 26, ['#c0c0c0'], 6); } },
  tiles: { size: 32, base: ['#e2e2e2', '#d8d8d8', '#ececec'], draw: (p, _r, n) => { for (let y = 0; y < n; y += 6) { hline(p, n, y, '#989898'); hline(p, n, (y + 1) % n, '#f8f8f8'); for (let x = (y / 6) % 2 ? 3 : 0; x < n; x += 6) vline(p, y, Math.min(n, y + 6), x, '#b2b2b2'); } } },
  sack: { size: 32, base: ['#e2e2e2', '#d6d6d6', '#ededed'], draw: (p, _r, n) => { for (let y = 0; y < n; y += 5) { hline(p, n, y, '#8e8e8e'); for (let x = (y / 5) % 2 ? 5 : 0; x < n; x += 11) vline(p, y, Math.min(n, y + 5), x, '#9c9c9c'); } } },
  leaf: { size: 32, base: ['#d4d4d4', '#e6e6e6', '#bebebe', '#f4f4f4'], draw: (p, r, n) => specks(p, r, n, 120, ['#a0a0a0', '#ffffff'], 2) },
  cloth: { size: 32, base: ['#f0f0f0'], draw: (p, _r, n) => { for (let x = 0; x < n; x++) if (x % 16 < 8) vline(p, 0, n, x, '#b8b8b8'); } },
  window: {
    size: 32, base: ['#6f8ea3', '#6a889c'],
    draw: (p, _r, n) => {
      for (let i = 0; i < 12; i++) { p(6 + i, 18 - i, '#b9d3df'); p(7 + i, 18 - i, '#b9d3df'); p(14 + i, 27 - i, '#97b5c4'); }
      for (const k of [0, 1, 15, 16, n - 1, n - 2]) { hline(p, n, k, '#f2f2f2'); vline(p, 0, n, k, '#f2f2f2'); }
    },
  },
  shutter: { size: 32, base: ['#e0e0e0'], draw: (p, _r, n) => { for (let y = 0; y < n; y += 4) { hline(p, n, y, '#9e9e9e'); hline(p, n, y + 1, '#f6f6f6'); } vline(p, 0, n, 0, '#8e8e8e'); vline(p, 0, n, n - 1, '#8e8e8e'); } },
  gun: { size: 32, base: ['#e8e8e8', '#dedede'], draw: (p, r, n) => specks(p, r, n, 26, ['#c6c6c6', '#ffffff'], 3) },
};

const cache = new Map<TexName, THREE.CanvasTexture>();

/**
 * Yakında keskin piksel (NearestFilter). Uzakta mipmap'ler açık bırakıldı:
 * kapatılınca 200 m ötedeki tuğla ve çatı dokuları dürbünde titriyor.
 */
export function texture(name: TexName): THREE.CanvasTexture {
  const hit = cache.get(name);
  if (hit) return hit;
  const { size, base, draw } = RECIPES[name];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const r = mulberry(name.length * 977 + name.charCodeAt(0) * 31 + name.charCodeAt(1));
  const put: Put = (x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) put(x, y, base[Math.floor(r() * base.length)]);
  draw?.(put, r, size);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  cache.set(name, t);
  return t;
}

export const textureMeters = (name: TexName) => RECIPES[name].size / TEXELS_PER_METER;

import * as THREE from 'three';
import { mulberry } from '../core/rng';

export interface SkyDef { top: number; mid: number; low: number; cloud: number; cloudAmount: number; sun: number }

export function makeSky(def: SkyDef, sunDir: THREE.Vector3): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(def.top) }, mid: { value: new THREE.Color(def.mid) }, low: { value: new THREE.Color(def.low) },
      cloud: { value: new THREE.Color(def.cloud) }, amount: { value: def.cloudAmount }, sun: { value: new THREE.Color(def.sun) },
      sunDir: { value: sunDir }, time: { value: 0 },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `
      varying vec3 vP;
      uniform vec3 top, mid, low, cloud, sun, sunDir;
      uniform float amount, time;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec3 d = normalize(vP);
        float y = max(d.y, 0.);
        vec3 c = mix(low, mid, smoothstep(0., .16, y));
        c = mix(c, top, smoothstep(.12, .6, y));
        float s = dot(d, sunDir);
        c = mix(c, sun, smoothstep(.9992, .9994, s));
        c += sun * .22 * pow(max(s, 0.), 24.);
        // Piksel bulutlar: açısal ızgaraya oturtulmuş gürültü
        vec2 g = vec2(atan(d.x, -d.z) * 9., y * 46.);
        g = floor(g * 9.) / 9.;
        g.x += time * .02;
        float f = n(g) * .6 + n(g * 2.3) * .3 + n(g * 5.1) * .15;
        float band = smoothstep(.05, .12, y) * (1. - smoothstep(.35, .6, y));
        float k = step(1. - amount * band, f);
        float shade = step(1. - amount * band, n(g + vec2(0., .5)) * .6 + n((g + vec2(0., .5)) * 2.3) * .3 + n((g + vec2(0., .5)) * 5.1) * .15);
        c = mix(c, mix(cloud, mix(cloud, mid, .45), shade), k * .85);
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 16), mat);
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

/** Ufuktaki basamaklı dağ siluetleri. */
export function makeRidges(colors: number[], seed: number, height: number): THREE.Group {
  const g = new THREE.Group();
  colors.forEach((color, layer) => {
    const r = mulberry(seed + layer * 71);
    const radius = 1050 - layer * 170;
    const n = 150;
    const pos: number[] = [];
    const idx: number[] = [];
    const ph = [r() * 9, r() * 9, r() * 9];
    let peak = 0;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      if (i % 2 === 0) peak = 0.45 + 0.3 * Math.sin(a * 5 + ph[0]) + 0.2 * Math.sin(a * 11 + ph[1]) + 0.12 * Math.sin(a * 23 + ph[2]) + r() * 0.12;
      const y = Math.max(6, peak * height * (1 - layer * 0.3));
      pos.push(Math.sin(a) * radius, -60, Math.cos(a) * radius, Math.sin(a) * radius, y, Math.cos(a) * radius);
      if (i < n) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, fog: false, side: THREE.DoubleSide })));
  });
  return g;
}

import * as THREE from 'three';

const cache = new Map<number, THREE.Color>();
const linear = (hex: number) => {
  let c = cache.get(hex);
  if (!c) cache.set(hex, (c = new THREE.Color(hex)));
  return c;
};
const local = new THREE.Matrix4();
const q0 = new THREE.Quaternion();
const pos = new THREE.Vector3();
const scl = new THREE.Vector3();

/** Hareketli bütün kutuları (karakterler, parçacıklar) tek çizim çağrısında çizer. */
export class BoxBatch {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;

  constructor(private capacity: number, private kind: 'lit' | 'flat' | 'ghost') {
    const lit = kind === 'lit';
    const mat = lit ? new THREE.MeshLambertMaterial() : kind === 'flat' ? new THREE.MeshBasicMaterial({ fog: false })
      : new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide });
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, capacity);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = lit;
    this.mesh.receiveShadow = false;
  }

  begin() {
    this.n = 0;
  }

  /** Kutu, `parent` uzayında (x, y, z) merkezli. */
  add(parent: THREE.Matrix4 | null, x: number, y: number, z: number, w: number, h: number, d: number, color: number, rot: THREE.Quaternion = q0) {
    if (this.n >= this.capacity) return;
    local.compose(pos.set(x, y, z), rot, scl.set(w, h, d));
    if (parent) local.premultiply(parent);
    local.toArray(this.mesh.instanceMatrix.array, this.n * 16);
    const c = linear(this.kind === 'ghost' ? 0x6fc8f0 : color);
    const arr = this.mesh.instanceColor!.array as Float32Array;
    arr[this.n * 3] = c.r;
    arr[this.n * 3 + 1] = c.g;
    arr[this.n * 3 + 2] = c.b;
    this.n++;
  }

  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

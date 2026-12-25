import * as THREE from 'three';

const NEAR = 0.3;
const FAR = 1600;

/**
 * Sahne düşük çözünürlükte çizilir, sonra tam piksel katlarıyla büyütülür.
 * Son geçiş: derinlikten siluet çizgisi + renk basamaklama + Bayer titreşimi (dithering).
 */
export class Pipeline {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(60, 16 / 9, NEAR, FAR);
  readonly gunCamera = new THREE.PerspectiveCamera(50, 16 / 9, NEAR, FAR);
  private target: THREE.WebGLRenderTarget;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private post: THREE.ShaderMaterial;
  private baseHeight = 270;
  private scoped = false;
  width = 1;
  height = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = false;
    this.target = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType),
    });
    this.post = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: this.target.texture },
        tDepth: { value: this.target.depthTexture },
        res: { value: new THREE.Vector2(4, 4) },
        tint: { value: new THREE.Color(1, 1, 1) },
        levels: { value: 20 },
        edge: { value: 0.5 },
        hurt: { value: 0 },
        grey: { value: 0 },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D tColor, tDepth;
        uniform vec2 res;
        uniform vec3 tint;
        uniform float levels, edge, hurt, grey;
        float lin(vec2 uv){
          float z = texture2D(tDepth, uv).x * 2. - 1.;
          return 2. * ${NEAR.toFixed(1)} * ${FAR.toFixed(1)} / (${(FAR + NEAR).toFixed(1)} - z * ${(FAR - NEAR).toFixed(1)});
        }
        float bayer2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
        float bayer4(vec2 a){ return bayer2(.5 * a) * .25 + bayer2(a); }
        float bayer8(vec2 a){ return bayer4(.5 * a) * .25 + bayer2(a); }
        void main(){
          vec2 cell = floor(vUv * res);
          vec2 uv = (cell + .5) / res;
          vec3 c = texture2D(tColor, uv).rgb * tint;
          float d = lin(uv);
          vec2 px = 1. / res;
          float far = max(max(lin(uv + vec2(px.x, 0.)), lin(uv - vec2(px.x, 0.))), max(lin(uv + vec2(0., px.y)), lin(uv - vec2(0., px.y))));
          float line = smoothstep(.02, .07, (far - d) / d) * (1. - smoothstep(180., 420., d));
          c *= 1. - edge * line;
          c = mix(c, vec3(dot(c, vec3(.3, .59, .11))), grey);
          c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c));
          vec2 v = (vUv - .5) * 2.;
          c = mix(c, vec3(.62, .07, .08), hurt * smoothstep(.35, 1.5, dot(v, v)));
          c = floor(c * levels + bayer8(cell)) / levels;
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    this.quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post));
    this.resize();
  }

  get uniforms() {
    return this.post.uniforms;
  }

  setPixel(size: 'ince' | 'orta' | 'iri') {
    this.baseHeight = { ince: 400, orta: 300, iri: 216 }[size];
    this.resize();
  }

  /** Dürbünde piksel boyutu yarıya iner; yoksa 300 m'deki hedef birkaç kareye düşer. */
  setScoped(on: boolean) {
    if (on === this.scoped) return;
    this.scoped = on;
    this.resize();
  }

  resize() {
    const w = Math.max(2, innerWidth), h = Math.max(2, innerHeight);
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    const scale = Math.max(1, h / (this.baseHeight * (this.scoped ? 2 : 1)));
    const rw = Math.ceil(w / scale), rh = Math.ceil(h / scale);
    this.target.setSize(rw, rh);
    this.post.uniforms.res.value.set(rw, rh);
    this.camera.aspect = this.gunCamera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.gunCamera.updateProjectionMatrix();
  }

  /** `over`: derinlik temizlendikten sonra üste çizilen sahne (tüfek ya da X-ray). */
  render(scene: THREE.Scene, over: THREE.Scene | null, overCamera = this.gunCamera) {
    const r = this.renderer;
    r.info.reset();
    r.setRenderTarget(this.target);
    r.clear();
    r.render(scene, this.camera);
    if (over) {
      r.clearDepth();
      r.render(over, overCamera);
    }
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCam);
  }
}

/**
 * The studio's 3D view: the chosen body with its own pictures, the fitted garments (one per slot, all worn at once) bound to the
 * body's skeleton (so every clip moves them exactly as the app will), the body triangles the garments hide (hidden as in the app,
 * shown, or marked in colour), the shared clips, and the brush cursor (on the garment of the slot being edited). Draws only when
 * something changed or a clip plays.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { createArmSpread, type ArmSpreadHandle } from '../../../../src/features/avatar/creator3d/runtime/armSpread.ts';
import type { Slot } from '../engine/params.ts';
import { fileResolver } from './files.ts';
import type { FittedMesh, Sex } from './protocol.ts';

export type Look = 'texture' | 'clay' | 'gap' | 'wire';
export type SkinMode = 'hide' | 'show' | 'mark';
export type Shot = 'front' | 'side' | 'back' | 'close';

interface BodyRig {
  sex: Sex;
  root: THREE.Object3D;
  mesh: THREE.SkinnedMesh;
  fullIndex: THREE.BufferAttribute;
  mixer: THREE.AnimationMixer;
  clips: Map<string, THREE.AnimationClip>;
  /** the worn garments' arm clearance, as the app applies it after every clip frame */
  spread: ArmSpreadHandle | null;
}

const FOCUS: Record<Slot, { y: number; dist: number }> = {
  top: { y: 1.32, dist: 1.55 },
  bottom: { y: 0.6, dist: 1.5 },
  shoes: { y: 0.1, dist: 0.7 },
  hair: { y: 1.72, dist: 0.6 },
};

const url = fileResolver(document.baseURI);

function texture(loader: THREE.TextureLoader, path: string, colour: boolean): Promise<THREE.Texture> {
  return url(path).then((u) => loader.loadAsync(u)).then((t) => {
    t.flipY = false;
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  });
}

/** Blue (loose) - green (close) - red (inside the skin) per vertex, from the distance to the skin. */
function gapColours(gap: Float32Array): Float32Array {
  const c = new Float32Array(gap.length * 3);
  const stops: Array<[number, number, number, number]> = [
    [-0.004, 0.86, 0.12, 0.12],
    [0.0, 0.98, 0.55, 0.1],
    [0.006, 0.98, 0.86, 0.2],
    [0.014, 0.35, 0.78, 0.38],
    [0.03, 0.2, 0.55, 0.92],
    [0.06, 0.32, 0.25, 0.78],
  ];
  for (let i = 0; i < gap.length; i += 1) {
    const g = gap[i]!;
    let k = 0;
    while (k < stops.length - 1 && g > stops[k + 1]![0]) k += 1;
    const a = stops[k]!, b = stops[Math.min(stops.length - 1, k + 1)]!;
    const f = b[0] === a[0] ? 0 : Math.min(1, Math.max(0, (g - a[0]) / (b[0] - a[0])));
    c[i * 3] = a[1] + (b[1] - a[1]) * f;
    c[i * 3 + 1] = a[2] + (b[2] - a[2]) * f;
    c[i * 3 + 2] = a[3] + (b[3] - a[3]) * f;
  }
  return c;
}

export class Viewer {
  private armSpread = 0;
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private clock = new THREE.Clock();
  private loader = new GLTFLoader();
  private textures = new THREE.TextureLoader();
  private rigs = new Map<Sex, Promise<BodyRig>>();
  private clipsGltf: Promise<GLTF> | null = null;
  private rig: BodyRig | null = null;
  /** the garment worn in each slot */
  private worn = new Map<Slot, { garment: THREE.SkinnedMesh; wire: THREE.SkinnedMesh; fitted: FittedMesh }>();
  /** each slot's pictures and surface (they may come before or after its mesh) */
  private looks = new Map<Slot, { base: THREE.Texture | null; normal: THREE.Texture | null; wrap: 'repeat' | 'clamp'; roughness: number; metalness: number }>();
  private marked: THREE.SkinnedMesh | null = null;
  private look: Look = 'texture';
  private skin: SkinMode = 'hide';
  private action: THREE.AnimationAction | null = null;
  private playing = false;
  private dirty = true;
  private cursor: THREE.Mesh;
  private ray = new THREE.Raycaster();
  private slot: Slot = 'top';
  onFrameError: ((e: unknown) => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.02, 50);
    this.camera.position.set(0, 1.3, 3.6);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 1.0, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.minDistance = 0.25;
    this.controls.maxDistance = 6;
    this.controls.addEventListener('change', () => (this.dirty = true));

    const hemi = new THREE.HemisphereLight(0xffffff, 0x9a948c, 1.35);
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(0.9, 4.2, 1.6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -1.2;
    key.shadow.camera.right = 1.2;
    key.shadow.camera.top = 2.2;
    key.shadow.camera.bottom = -0.2;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    const rim = new THREE.DirectionalLight(0xdfe8ff, 1.1);
    rim.position.set(-2, 2.4, -2.6);
    const fill = new THREE.DirectionalLight(0xfff1e6, 0.5);
    fill.position.set(-2.5, 1.2, 1.5);
    this.scene.add(hemi, key, rim, fill);

    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.1, 64), new THREE.ShadowMaterial({ opacity: 0.14 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.cursor = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1, 48),
      new THREE.MeshBasicMaterial({ color: 0xff4f00, transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide }),
    );
    this.cursor.renderOrder = 10;
    this.cursor.visible = false;
    this.scene.add(this.cursor);

    this.setBackground(false);
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(canvas.parentElement ?? canvas);
    this.resize();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  setBackground(dark: boolean): void {
    this.scene.background = new THREE.Color(dark ? 0x1b1c1f : 0xdcdee2);
    this.dirty = true;
  }

  private resize(): void {
    const el = this.canvas.parentElement ?? this.canvas;
    const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  private frame(): void {
    try {
      const dt = Math.min(0.05, this.clock.getDelta());
      const moved = this.controls.update();
      if (this.playing && this.rig) {
        this.rig.spread?.restore();
        this.rig.mixer.update(dt);
        if (this.rig.spread) this.rig.spread.degrees = this.armSpread;
        this.rig.spread?.apply();
        this.dirty = true;
      }
      if (!this.dirty && !moved) return;
      this.dirty = false;
      this.renderer.render(this.scene, this.camera);
    } catch (e) {
      this.renderer.setAnimationLoop(null);
      this.onFrameError?.(e);
    }
  }

  private clips(): Promise<GLTF> {
    this.clipsGltf ??= url('clips.glb').then((u) => this.loader.loadAsync(u));
    return this.clipsGltf;
  }

  private loadRig(sex: Sex): Promise<BodyRig> {
    let p = this.rigs.get(sex);
    if (!p) {
      p = (async () => {
        const [gltf, base, normal, mr, clipsGltf] = await Promise.all([
          url(`${sex}.glb`).then((u) => this.loader.loadAsync(u)),
          texture(this.textures, `${sex}_base.jpg`, true),
          texture(this.textures, `${sex}_normal.jpg`, false),
          texture(this.textures, `${sex}_mr.jpg`, false),
          this.clips(),
        ]);
        let mesh: THREE.SkinnedMesh | null = null;
        gltf.scene.traverse((o) => {
          if (!mesh && (o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh;
        });
        if (!mesh) throw new Error(`${sex}.glb has no skinned mesh`);
        const m = mesh as THREE.SkinnedMesh;
        m.material = new THREE.MeshStandardMaterial({ map: base, normalMap: normal, roughnessMap: mr, metalnessMap: mr, roughness: 1, metalness: 1 });
        m.castShadow = true;
        m.frustumCulled = false;
        const fullIndex = m.geometry.index!.clone();
        // the clips were recorded on the man's skeleton: the hips' height follows the body; the woman has her own walk and run
        const hipsOf = (root: THREE.Object3D) => {
          let h: THREE.Object3D | null = null;
          root.traverse((n) => {
            if (!h && /Hips$/.test(n.name)) h = n;
          });
          return h as THREE.Object3D | null;
        };
        const hips = hipsOf(gltf.scene), clipsHips = hipsOf(clipsGltf.scene);
        const ratio = hips && clipsHips && clipsHips.position.y > 0 ? hips.position.y / clipsHips.position.y : 1;
        const clips = new Map<string, THREE.AnimationClip>();
        for (const c of clipsGltf.animations) {
          const own = c.name.endsWith('.f');
          if (own && sex !== 'female') continue;
          const clip = c.clone();
          clip.name = own ? c.name.slice(0, -2) : c.name;
          for (const t of clip.tracks) {
            if (!/Hips\.position$/.test(t.name)) continue;
            // a copy: a cloned clip shares its tracks' value arrays with the loaded one
            const v = t.values.slice();
            t.values = v;
            // in place: the hips keep their height curve, not their travel
            const x0 = v[0]!, z0 = v[2]!;
            for (let i = 0; i < v.length; i += 3) {
              v[i] = x0;
              v[i + 2] = z0;
              if (!own) v[i + 1] = v[i + 1]! * ratio;
            }
          }
          clips.set(clip.name, clip);
        }
        return { sex, root: gltf.scene, mesh: m, fullIndex, mixer: new THREE.AnimationMixer(gltf.scene), clips, spread: createArmSpread(gltf.scene, 0) };
      })();
      this.rigs.set(sex, p);
      p.catch(() => this.rigs.delete(sex));
    }
    return p;
  }

  async setBody(sex: Sex): Promise<void> {
    const rig = await this.loadRig(sex);
    if (this.rig === rig) return;
    if (this.rig) this.scene.remove(this.rig.root);
    this.stop();
    this.rig = rig;
    this.scene.add(rig.root);
    for (const slot of [...this.worn.keys()]) this.clearGarment(slot, false);
    this.applySkin();
    this.dirty = true;
  }

  /** The arm clearance of the worn garments (degrees, the largest asked for); shown while a clip plays, as in the app. */
  setArmSpread(degrees: number): void {
    this.armSpread = degrees;
    this.dirty = true;
  }

  clipNames(): string[] {
    return this.rig ? [...this.rig.clips.keys()].sort() : [];
  }

  play(name: string | null): void {
    if (!this.rig) return;
    this.action?.stop();
    this.action = null;
    if (!name) {
      this.stop();
      return;
    }
    const clip = this.rig.clips.get(name);
    if (!clip) return;
    this.action = this.rig.mixer.clipAction(clip);
    this.action.reset().play();
    this.playing = true;
    this.cursor.visible = false;
  }

  /** Back to the bind pose (the T-pose the garment was fitted in). */
  stop(): void {
    this.playing = false;
    if (!this.rig) return;
    this.rig.spread?.restore();
    this.rig.mixer.stopAllAction();
    this.rig.mesh.skeleton.pose();
    this.rig.root.updateMatrixWorld(true);
    this.dirty = true;
  }

  get animating(): boolean {
    return this.playing;
  }

  setSlot(slot: Slot): void {
    this.slot = slot;
  }

  shot(s: Shot): void {
    const f = FOCUS[this.slot];
    // the whole body with its arms out: far enough for its height and for its arm span at this view's aspect
    const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const span = s === 'side' ? 0.7 : 2.0;
    const far = Math.max(1.08 / t, span / 2 / (t * this.camera.aspect)) + 0.4;
    const y = s === 'close' ? f.y : 0.93;
    const d = s === 'close' ? f.dist : far;
    const dir = s === 'side' ? new THREE.Vector3(1, 0, 0) : s === 'back' ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 0, 1);
    if (s === 'close') dir.set(0.35, 0.08, 1).normalize();
    this.controls.target.set(0, y, 0);
    this.camera.position.set(dir.x * d, y + dir.y * d + (s === 'close' ? 0 : 0.12), dir.z * d);
    this.controls.update();
    this.dirty = true;
  }

  /** Takes off the slot's garment; `dropLook` also forgets its pictures (the slot's file was closed). */
  clearGarment(slot: Slot, dropLook = true): void {
    const w = this.worn.get(slot);
    if (w) {
      for (const m of [w.garment, w.wire]) {
        m.parent?.remove(m);
        (m.material as THREE.Material).dispose();
      }
      w.garment.geometry.dispose();
      this.worn.delete(slot);
    }
    if (dropLook) {
      const l = this.looks.get(slot);
      l?.base?.dispose();
      l?.normal?.dispose();
      this.looks.delete(slot);
    }
    this.applySkin();
    this.dirty = true;
  }

  private bindToBody(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.SkinnedMesh {
    const rig = this.rig!;
    const m = new THREE.SkinnedMesh(geometry, material);
    m.frustumCulled = false;
    rig.mesh.parent!.add(m);
    m.position.copy(rig.mesh.position);
    m.quaternion.copy(rig.mesh.quaternion);
    m.scale.copy(rig.mesh.scale);
    m.bind(rig.mesh.skeleton, rig.mesh.bindMatrix);
    return m;
  }

  private lookOf(slot: Slot) {
    let l = this.looks.get(slot);
    if (!l) this.looks.set(slot, (l = { base: null, normal: null, wrap: 'clamp', roughness: 0.9, metalness: 0 }));
    return l;
  }

  showGarment(slot: Slot, f: FittedMesh): void {
    if (!this.rig) return;
    this.clearGarment(slot, false);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(f.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(f.nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(f.uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(f.joints, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(f.weights, 4));
    g.setAttribute('color', new THREE.BufferAttribute(gapColours(f.gap), 3));
    g.setIndex(new THREE.BufferAttribute(f.index, 1));
    const garment = this.bindToBody(g, new THREE.MeshStandardMaterial());
    garment.castShadow = true;
    const wire = this.bindToBody(g, new THREE.MeshBasicMaterial({ color: 0x111111, wireframe: true, transparent: true, opacity: 0.22 }));
    this.worn.set(slot, { garment, wire, fitted: f });
    this.applySkin();
    this.applyLook();
  }

  /** Slots that have a garment on the body. */
  wornSlots(): Slot[] {
    return [...this.worn.keys()];
  }

  setMaps(slot: Slot, base: Blob, normal: Blob, wrap: 'repeat' | 'clamp'): Promise<void> {
    const load = (b: Blob, colour: boolean) =>
      createImageBitmap(b).then((bmp) => {
        const t = new THREE.Texture(bmp as unknown as HTMLImageElement);
        t.flipY = false;
        if (colour) t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = t.wrapT = wrap === 'repeat' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
        t.anisotropy = 8;
        t.needsUpdate = true;
        return t;
      });
    return Promise.all([load(base, true), load(normal, false)]).then(([b, n]) => {
      const l = this.lookOf(slot);
      l.base?.dispose();
      l.normal?.dispose();
      l.base = b;
      l.normal = n;
      l.wrap = wrap;
      this.applyLook();
    });
  }

  setSurface(slot: Slot, roughness: number, metalness: number): void {
    const l = this.lookOf(slot);
    l.roughness = roughness;
    l.metalness = metalness;
    this.applyLook();
  }

  setLook(l: Look): void {
    this.look = l;
    this.applyLook();
  }

  private applyLook(): void {
    for (const [slot, w] of this.worn) {
      const l = this.lookOf(slot);
      const old = w.garment.material as THREE.Material;
      const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: l.roughness, metalness: l.metalness });
      if (this.look === 'texture' || this.look === 'wire') {
        mat.map = l.base;
        mat.normalMap = l.normal;
      } else if (this.look === 'clay') {
        // no colour, but the normal map stays: the shape reads with its stitches and folds
        mat.color.set(0xd9d6d0);
        mat.normalMap = l.normal;
        mat.roughness = 0.85;
        mat.metalness = 0;
      } else {
        mat.vertexColors = true;
        mat.roughness = 0.7;
        mat.metalness = 0;
      }
      w.garment.material = mat;
      old.dispose();
      w.wire.visible = this.look === 'wire';
    }
    this.applyMarkMaterial();
    this.dirty = true;
  }

  setSkin(s: SkinMode): void {
    this.skin = s;
    this.applySkin();
  }

  private applySkin(): void {
    const rig = this.rig;
    if (!rig) return;
    if (this.marked) {
      this.marked.parent?.remove(this.marked);
      this.marked.geometry.dispose();
      (this.marked.material as THREE.Material).dispose();
      this.marked = null;
    }
    const full = rig.fullIndex.array as ArrayLike<number>;
    // a body triangle is hidden when any worn garment hides it
    const all = [...this.worn.values()].map((w) => w.fitted.hidden);
    if (!all.length || this.skin === 'show') {
      rig.mesh.geometry.setIndex(rig.fullIndex.clone());
    } else {
      const kept: number[] = [];
      const gone: number[] = [];
      const nt = full.length / 3;
      for (let t = 0; t < nt; t += 1) {
        const dst = all.some((h) => h[t]) ? gone : kept;
        dst.push(full[t * 3]!, full[t * 3 + 1]!, full[t * 3 + 2]!);
      }
      rig.mesh.geometry.setIndex(kept);
      if (this.skin === 'mark' && gone.length) {
        const g = new THREE.BufferGeometry();
        for (const name of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(name, rig.mesh.geometry.getAttribute(name));
        g.setIndex(gone);
        this.marked = this.bindToBody(g, new THREE.MeshBasicMaterial({ color: 0xff4f00, transparent: true, opacity: 0.55, depthWrite: false }));
      }
    }
    this.applyMarkMaterial();
    this.dirty = true;
  }

  /** With the skin marked, the garments turn see-through. */
  private applyMarkMaterial(): void {
    for (const w of this.worn.values()) {
      const m = w.garment.material as THREE.MeshStandardMaterial;
      m.transparent = this.skin === 'mark';
      m.opacity = this.skin === 'mark' ? 0.35 : 1;
      m.depthWrite = this.skin !== 'mark';
      m.needsUpdate = true;
    }
  }

  /** The point of the edited slot's garment under a screen point (rest pose only), with its normal. */
  pick(clientX: number, clientY: number): { point: THREE.Vector3; normal: THREE.Vector3 } | null {
    const garment = this.worn.get(this.slot)?.garment;
    if (!garment || this.playing) return null;
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    const hit = this.ray.intersectObject(garment, false)[0];
    if (!hit || !hit.face) return null;
    const n = hit.face.normal.clone();
    if (n.dot(this.ray.ray.direction) > 0) n.negate();
    return { point: hit.point.clone(), normal: n };
  }

  showCursor(at: { point: THREE.Vector3; normal: THREE.Vector3 } | null, radius: number): void {
    this.cursor.visible = !!at;
    if (at) {
      this.cursor.position.copy(at.point).addScaledVector(at.normal, 0.002);
      this.cursor.lookAt(at.point.clone().add(at.normal));
      this.cursor.scale.setScalar(radius);
    }
    this.dirty = true;
  }

  set orbit(on: boolean) {
    this.controls.enabled = on;
  }

  /** A PNG of the current view (for the package's preview). */
  snapshot(): Promise<Blob | null> {
    this.renderer.render(this.scene, this.camera);
    return new Promise((res) => this.canvas.toBlob((b) => res(b), 'image/png'));
  }
}

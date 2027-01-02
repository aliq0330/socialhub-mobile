import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * Light of the table games: reflections from a small room (made in code, blurred once at the start), one warm key light, one cool rim. No
 * shadow maps and no point lights (docs/MOBILE-3D-PERFORMANCE.md): soft contact shadows are painted discs (`createShadows`).
 */
export interface StudioMood {
  background: string;
  key: string;
  rim: string;
  sky: string;
  ground: string;
  /** Strength of the reflections. */
  glow: number;
  keyPower?: number;
}

export function lightStudio(renderer: THREE.WebGLRenderer, scene: THREE.Scene, mood: StudioMood, reflections: boolean): () => void {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene.background = new THREE.Color(mood.background);
  let env: THREE.WebGLRenderTarget | null = null;
  if (reflections) {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      env = pmrem.fromScene(room, 0.05);
      scene.environment = env.texture;
      room.dispose();
      scene.environmentIntensity = mood.glow;
      pmrem.dispose();
    } catch {
      env = null; // the lights below are enough
    }
  }
  const all = new THREE.HemisphereLight(mood.sky, mood.ground, env ? 0.45 : 1.6);
  scene.add(all);
  const key = new THREE.DirectionalLight(mood.key, mood.keyPower ?? 2.4);
  key.position.set(-2.5, 6, 3.2);
  const rim = new THREE.DirectionalLight(mood.rim, 1.1);
  rim.position.set(3.5, 3, -4);
  scene.add(key, rim);
  // The room's light is taken away (`plainScene`): the sky makes up for it, from below too.
  scene.userData.withoutRoom = () => { all.intensity = 2.5; all.groundColor.lerp(all.color, 0.35); key.intensity *= 0.9; };
  return () => env?.dispose();
}

/** A soft round spot (alpha only), made in code. `power` > 1 keeps the middle dark for longer. */
export function spotTexture(size = 64, power = 1.6): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const d = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2;
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(255 * Math.max(0, 1 - d) ** power);
    }
  }
  const t = new THREE.DataTexture(data, size, size);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export interface Shadows {
  mesh: THREE.InstancedMesh;
  /** `lift` is the height of the thing above the table: a higher thing has a wider, weaker shadow. */
  set(i: number, x: number, y: number, z: number, radius: number, lift?: number, stretch?: number): void;
  hide(i: number): void;
  dispose(): void;
}

export function createShadows(count: number, strength = 0.55): Shadows {
  const tex = spotTexture(64, 1.5);
  const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: '#000000', transparent: true, depthWrite: false, opacity: strength, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  const m = new THREE.Matrix4();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < count; i += 1) mesh.setMatrixAt(i, zero);
  return {
    mesh,
    set(i, x, y, z, radius, lift = 0, stretch = 1) {
      const r = radius * (1 + lift * 0.9);
      // One material for all: a weaker shadow is drawn as a smaller core by sinking the disc's scale with the height.
      const s = r * Math.max(0.35, 1 - lift * 0.35);
      m.makeScale(s * stretch, 1, s).setPosition(x + lift * 0.25, y, z - lift * 0.2);
      mesh.setMatrixAt(i, m);
      mesh.instanceMatrix.needsUpdate = true;
    },
    hide(i) {
      mesh.setMatrixAt(i, zero);
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      tex.dispose();
      geo.dispose();
      mat.dispose();
      mesh.dispose();
    },
  };
}

/** Frees everything a scene holds. */
export function disposeScene(scene: THREE.Scene): void {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose?.();
    for (const mat of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
      mat.dispose();
    }
    (o as THREE.InstancedMesh).dispose?.();
  });
}

import * as THREE from 'three';

import { COMMON } from './shades.ts';
import { BALL, MOST, createWorld, stepWorld, type Steer } from './world.ts';

/** What the scene is made of; the app reads it from the phone's cache, the web page from its own folder. */
export interface Files {
  model(name: string): Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }>;
  picture(name: string): Promise<THREE.Texture>;
}
export const PEOPLE = 8;
/** Every way draws this many pixels at most, so that the phone's screen does not decide. */
export const PIXELS = 1_050_000;
export const shareOfScreen = (w: number, h: number, dpr: number): number => Math.min(dpr, Math.sqrt(PIXELS / Math.max(1, w * h)));

const OUT = '\n}';
const SKINNED = /* i18n-ignore: shader code */ `
#include <common>
#include <skinning_pars_vertex>
attribute vec3 color; varying vec2 u; varying vec3 c; varying vec3 w; varying vec3 n;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  u = uv; c = color * 2.0; n = mat3(modelMatrix) * objectNormal; vec4 p = modelMatrix * vec4(transformed, 1.0); w = p.xyz;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;

/** The trial's picture in three.js: the same in the app (expo-gl) and on the web page. `tools/engines/godot/main.gd` is its twin. */
export async function createEngineScene(renderer: THREE.WebGLRenderer, files: Files) {
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the shaders answer in the screen's own colours
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 700);
  const [street, tiles, light, signs, asphalt] = await Promise.all([files.model('street.glb'), files.picture('tiles.jpg'), files.picture('light.jpg'), files.picture('signs.jpg'), files.picture('asphalt.jpg')]);
  for (const t of [tiles, light, signs, asphalt]) t.colorSpace = THREE.NoColorSpace;
  asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping;
  const time = { value: 0 };

  const shader = (vertex: string, fragment: string, uniforms: Record<string, THREE.IUniform>, more: THREE.ShaderMaterialParameters = {}) =>
    new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: `${COMMON}\n${fragment}${OUT}`, ...more });
  const plain = /* i18n-ignore: shader code */ 'varying vec2 u; varying vec3 w; void main() { u = uv; vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }';
  const wallVertex = /* i18n-ignore: shader code */ 'attribute vec2 uv1; attribute vec3 color; varying vec2 u; varying vec2 l; varying vec3 c; varying vec3 w; void main() { u = uv; l = uv1; c = color; vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }';
  const looks: Record<string, THREE.Material> = {
    solid: shader(wallVertex, 'uniform sampler2D map; uniform sampler2D light; varying vec2 u; varying vec2 l; varying vec3 c; varying vec3 w; void main() { gl_FragColor = vec4(wall(texture2D(map, u).rgb, c, texture2D(light, l).rgb, distance(w, cameraPosition)), 1.0);', { map: { value: tiles }, light: { value: light } }), // i18n-ignore: shader code
    glow: shader(wallVertex, 'uniform sampler2D map; varying vec2 u; varying vec3 c; varying vec3 w; void main() { gl_FragColor = vec4(sign_(texture2D(map, u).rgb, c, distance(w, cameraPosition)), 1.0);', { map: { value: signs } }), // i18n-ignore: shader code
    team: shader(plain, 'varying vec3 w; void main() { gl_FragColor = vec4(team(w, distance(w, cameraPosition)), 1.0);', {}), // i18n-ignore: shader code
    wire: shader(plain, 'void main() { gl_FragColor = vec4(vec3(0.003), 1.0);', {}), // i18n-ignore: shader code
    floor: shader(plain, 'uniform sampler2D map; uniform sampler2D light; varying vec2 u; varying vec3 w; void main() { gl_FragColor = vec4(ground(w, texture2D(map, w.xz * 0.21).rgb, texture2D(map, w.zx * 0.023 + 0.3).rgb, texture2D(light, u).rgb, distance(w, cameraPosition)), 1.0);', { map: { value: asphalt }, light: { value: light } }), // i18n-ignore: shader code
  };
  street.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.material = looks[m.name] ?? m.material; });
  scene.add(street.scene);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(420, 28, 16), shader(
    'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', // i18n-ignore: shader code
    'uniform float time; varying vec3 d; void main() { gl_FragColor = vec4(heaven(normalize(d), time), 1.0);', { time }, { side: THREE.BackSide, depthWrite: false })); // i18n-ignore: shader code
  dome.renderOrder = -1;
  scene.add(dome);

  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL, 40, 24), shader(
    'varying vec3 o; varying vec3 w; varying vec3 n; void main() { o = normalize(position); n = mat3(modelMatrix) * normal; vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', // i18n-ignore: shader code
    'varying vec3 o; varying vec3 w; varying vec3 n; void main() { gl_FragColor = vec4(lamp(leather(normalize(o)), normalize(n), normalize(cameraPosition - w)), 1.0);', {})); // i18n-ignore: shader code
  scene.add(ball);

  const spots = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shader(
    'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', // i18n-ignore: shader code
    'varying vec2 u; void main() { float d = length(u - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.0), 0.62 * smoothstep(1.0, 0.1, d));', {}, { transparent: true, depthWrite: false }), MOST + 1); // i18n-ignore: shader code
  spots.frustumCulled = false;
  spots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(spots);

  const kinds = await Promise.all(Array.from({ length: PEOPLE }, async (_, i) => {
    const [model, map] = await Promise.all([files.model(`man${i}.glb`), files.picture(`man${i}.png`)]);
    map.colorSpace = THREE.NoColorSpace; // it holds the root of the colours
    const look = shader(SKINNED, 'uniform sampler2D map; varying vec2 u; varying vec3 c; varying vec3 w; varying vec3 n; void main() { vec4 t = texture2D(map, u); if (t.a < 0.42) discard; gl_FragColor = vec4(lamp(t.rgb * t.rgb * c, normalize(n) * (gl_FrontFacing ? 1.0 : -1.0), normalize(cameraPosition - w)), 1.0);', { map: { value: map } }, { side: THREE.DoubleSide }); // i18n-ignore: shader code
    return { model, map, look };
  }));

  interface Person { root: THREE.Object3D; mixer: THREE.AnimationMixer; actions: THREE.AnimationAction[]; clip: number }
  const people: Person[] = [];
  const around = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.7);
  const person = (i: number): Person => {
    const kind = kinds[i % PEOPLE]!;
    // the same triangles and picture for everybody of a kind, bones of one's own
    const root = kind.model.scene.clone(true);
    const own = new Map<string, THREE.Object3D>();
    root.traverse((o) => own.set(o.name, o));
    const from: THREE.SkinnedMesh[] = [];
    kind.model.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) from.push(o as THREE.SkinnedMesh); });
    for (const f of from) {
      const m = own.get(f.name) as THREE.SkinnedMesh;
      m.bind(new THREE.Skeleton(f.skeleton.bones.map((b) => own.get(b.name) as THREE.Bone), f.skeleton.boneInverses), f.bindMatrix);
      m.material = kind.look;
      m.boundingSphere = around;
    }
    const mixer = new THREE.AnimationMixer(root);
    const actions = ['idle', 'run', 'jump'].map((name) => mixer.clipAction(kind.model.animations.find((a) => a.name === name)!)); // i18n-ignore: clip names
    actions[1]!.timeScale = 1.45;
    actions[2]!.setLoop(THREE.LoopOnce, 1); actions[2]!.clampWhenFinished = true;
    actions[0]!.play();
    mixer.update(i * 0.37);
    scene.add(root);
    return { root, mixer, actions, clip: 0 };
  };

  let world = createWorld(0);
  let yaw = 0;
  let clock = 0;
  const [eye, at, up, turn] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4(), new THREE.Vector3()];
  const size = new THREE.Vector2();
  return {
    scene, camera,
    /** So many people from now on; those who are there already stay. */
    setCount(count: number) {
      const n = Math.min(MOST, count);
      world = createWorld(n);
      yaw = 0;
      while (people.length < n) people.push(person(people.length));
      people.forEach((p, i) => { p.root.visible = i < n; });
    },
    resize(w: number, h: number) { camera.aspect = w / Math.max(1, h); camera.fov = w > h ? 50 : 70; camera.updateProjectionMatrix(); },
    /** `move`: the thumb (-1..1, y down). Null: nobody steers, the camera goes round by itself. `look`: the finger's turn (radians). */
    frame(dt: number, move: { x: number; y: number; jump: boolean } | null, look: number) {
      clock += dt;
      time.value = clock % 1000;
      yaw += move ? look : dt * 0.15;
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
      const steer: Steer | null = move ? { x: move.x * c + move.y * s, z: -move.x * s + move.y * c, jump: move.jump } : null;
      stepWorld(world, dt, steer);
      const { men, ball: b } = world;
      for (let i = 0; i < men.length; i += 1) {
        const m = men[i]!;
        const p = people[i]!;
        p.root.position.set(m.x, m.y, m.z);
        p.root.rotation.y = m.yaw;
        if (p.clip !== m.clip) {
          const [a, z] = [p.actions[p.clip]!, p.actions[m.clip]!];
          z.reset().play();
          a.crossFadeTo(z, 0.18, false);
          p.clip = m.clip;
        }
        p.mixer.update(dt);
        const r = 1.5 / (1 + m.y * 0.5);
        up.makeScale(r, 1, r).setPosition(m.x, 0.03, m.z);
        spots.setMatrixAt(i, up);
      }
      const r = (BALL * 2.2) / (1 + (b.y - BALL) * 0.05);
      up.makeScale(r, 1, r).setPosition(b.x, 0.03, b.z);
      spots.setMatrixAt(men.length, up);
      spots.count = men.length + 1;
      spots.instanceMatrix.needsUpdate = true;
      ball.position.set(b.x, b.y, b.z);
      const roll = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
      if (roll > 0.01) ball.rotateOnWorldAxis(turn.set(b.vz / roll, 0, -b.vx / roll), (roll * dt) / BALL);
      const me = men[0];
      at.set(me?.x ?? 0, 1.5, me?.z ?? 0);
      eye.set(at.x + s * 7, 3.6, at.z + c * 7);
      camera.position.copy(eye);
      camera.lookAt(at);
      dome.position.copy(eye);
      renderer.render(scene, camera);
      return renderer.getSize(size);
    },
    dispose() {
      for (const p of people) p.mixer.stopAllAction();
      scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
      for (const k of kinds) k.map.dispose();
      for (const t of [tiles, light, signs, asphalt]) t.dispose();
    },
  };
}
export type EngineScene = Awaited<ReturnType<typeof createEngineScene>>;

import * as THREE from 'three';

import { loadModel, loadPicture, packed } from '../../../kit/stage/assets';
import { createCrowd, type Seat } from '../../../kit/stage/crowd';
import { TEAMS, type Floor, type Light } from '../skins';

const MODEL = packed('dodgeball', 'hall.glb');
const PICTURE = packed('dodgeball', 'hall.jpg');
const COURT = packed('dodgeball', 'court.jpg');
const LIGHT = { hall: packed('dodgeball', 'light_hall.jpg'), court: packed('dodgeball', 'light_court.jpg') };
/** The brightest value of each of the three lights in the pictures (`tools/games/dodgeball/finish.py`). */
const RANGE = [2.2, 1.6, 1.6] as const;
/** The stands, as in `tools/games/dodgeball/hall.py`. */
const STAND = { rows: 6, rise: 0.5, deep: 0.85, first: 0.75 } as const;

export interface Hall {
  group: THREE.Group;
  /** The neon of one half (or, with -1, of both) flares up. */
  flare(team: number, power: number): void;
  /** Trusses and banners under the roof; away while the camera stands among them. */
  roof(on: boolean): void;
  /** The stands jump for so many seconds. */
  cheer(seconds: number): void;
  wins(blue: number, red: number, need: number): void;
  update(dt: number, time: number, motion: boolean): void;
  lighten(): void;
  dispose(): void;
}

/** The sports hall. Its light is baked: the lamps and the neon of each half are three pictures in one, added up here in any colour. */
export async function loadHall(quality: { reflections: boolean; detail: number }, floor: Floor, light: Light): Promise<Hall> {
  const [model, picture, paint, hallLight, courtLight] = await Promise.all([loadModel(MODEL), loadPicture(PICTURE), loadPicture(COURT, { color: false }), loadPicture(LIGHT.hall), loadPicture(LIGHT.court)]);
  for (const t of [hallLight, courtLight]) { t.channel = 1; t.anisotropy = 1; }
  paint.anisotropy = 8;
  const group = new THREE.Group();
  const lamps = new THREE.Color(light.hall).multiplyScalar(light.power * RANGE[0]);
  const base = [new THREE.Color(light.blue).multiplyScalar(RANGE[1] * 1.5), new THREE.Color(light.red).multiplyScalar(RANGE[2] * 1.5)];
  const uniforms = { uHall: { value: lamps }, uBlue: { value: base[0]!.clone() }, uRed: { value: base[1]!.clone() } };
  const baked = (s: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }): void => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uHall; uniform vec3 uBlue; uniform vec3 uRed;')
      .replace('lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI', '( uHall * lightMapTexel.r + uBlue * lightMapTexel.g + uRed * lightMapTexel.b )');
  };
  const wall = new THREE.MeshBasicMaterial({ map: picture, lightMap: hallLight });
  wall.onBeforeCompile = baked;
  wall.customProgramCacheKey = () => 'dodgeball-hall';
  const court = new THREE.MeshBasicMaterial({ map: paint, lightMap: courtLight });
  const tones = { uWood: { value: new THREE.Color(floor.wood) }, uPaintB: { value: new THREE.Color(floor.blue) }, uPaintR: { value: new THREE.Color(floor.red) }, uLine: { value: new THREE.Color(floor.line) } };
  court.onBeforeCompile = (s) => {
    baked(s);
    Object.assign(s.uniforms, tones);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uWood; uniform vec3 uPaintB; uniform vec3 uPaintR; uniform vec3 uLine;')
      .replace('#include <map_fragment>', `vec3 mask = texture2D( map, vMapUv ).rgb;
        float grain = 0.42 + mask.b * 1.0;
        vec3 ground = uWood * grain;
        vec3 dye = mix( uPaintR, uPaintB, step( 0.5, vMapUv.y ) ) * ( 0.72 + grain * 0.3 );
        ground = mix( ground, dye, mask.r * 0.86 );
        diffuseColor.rgb = mix( ground, uLine, smoothstep( 0.25, 0.85, mask.g ) * 0.94 ) * 0.52;`);
  };
  court.customProgramCacheKey = () => 'dodgeball-court';
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(light.hall).multiplyScalar(1.5), toneMapped: false });
  const neon = [0, 1].map((i) => new THREE.MeshBasicMaterial({ color: base[i]!.clone(), toneMapped: false }));
  // the cube above the middle shows the rounds won, as lamps
  const screen = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, wins: { value: new THREE.Vector2() }, need: { value: 2 }, blue: { value: new THREE.Color(TEAMS[0]) }, red: { value: new THREE.Color(TEAMS[1]) } },
    vertexShader: 'varying vec2 p; void main() { p = clamp((fract(uv * 4.0) - 0.012) / 0.976, 0.0, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float t; uniform vec2 wins; uniform float need; uniform vec3 blue; uniform vec3 red; varying vec2 p;
      void main() {
        float side = step(0.5, p.x); vec3 tone = mix(blue, red, side);
        vec2 q = vec2(side > 0.5 ? p.x * 2.0 - 1.0 : p.x * 2.0, p.y);
        float n = floor(q.x * need); vec2 c = vec2((fract(q.x * need) - 0.5) * 1.4 / need, (q.y - 0.5) * 1.27);
        float on = side > 0.5 ? step(n, wins.y - 0.5) : step(need - 1.0 - n, wins.x - 0.5);
        float r = min(0.3, 0.5 / need); float d = length(c);
        float disc = smoothstep(r, r - 0.03, d); float edge = smoothstep(0.03, 0.0, abs(d - r));
        vec3 col = tone * (0.16 + 0.1 * sin(p.y * 60.0 + t * 3.0) + 0.12 * p.y);
        col += mix(tone * 0.25 * disc, (tone + 0.6) * disc, on) + tone * edge * 0.9 + smoothstep(0.012, 0.0, abs(p.x - 0.5)) * 0.8;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const parts: THREE.Mesh[] = [];
  // Triangles that hang between the camera behind a team and the court go to the end of the list, where `roof` can leave them out.
  const lofts: { geo: THREE.BufferGeometry; low: number; all: number }[] = [];
  const under = (m: THREE.Mesh) => {
    const [pos, index] = [m.geometry.getAttribute('position'), m.geometry.getIndex()];
    if (!index || m.name.startsWith('court')) return;
    const [low, high]: [number[], number[]] = [[], []];
    const v = new THREE.Vector3();
    for (let i = 0; i < index.count; i += 3) {
      let loft = true;
      for (let k = 0; k < 3; k += 1) { v.fromBufferAttribute(pos, index.getX(i + k)).applyMatrix4(m.matrix); loft = loft && v.y > 4.2 && v.y < 9 && Math.abs(v.z) > 3.2 && Math.abs(v.z) < 16.6 && Math.abs(v.x) < 12.9; }
      (loft ? high : low).push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
    }
    m.geometry = m.geometry.clone();
    m.geometry.setIndex([...low, ...high]);
    if (high.length) lofts.push({ geo: m.geometry, low: low.length, all: index.count });
  };
  model.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push(o as THREE.Mesh); });
  for (const m of parts) {
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    under(m);
    m.material = m.name.startsWith('hall') ? wall : m.name.startsWith('court') ? court : m.name === 'neonb' ? neon[0]! : m.name === 'neonr' ? neon[1]! : m.name.startsWith('screen') ? screen : lampMat;
  }
  group.add(model);

  // A polished floor: boards, stands and neon once more, upside down, seen faintly through the wood.
  const mirror = new THREE.Group();
  if (quality.reflections) {
    mirror.scale.y = -1;
    for (const m of parts) if (!/^(court|screen)/.test(m.name)) { const twin = new THREE.Mesh(m.geometry.clone(), m.material); twin.renderOrder = -2; mirror.add(twin); }
    group.add(mirror);
    court.transparent = true;
    court.opacity = 0.84;
    for (const m of parts) if (m.name.startsWith('court')) m.renderOrder = -1;
  }

  /* ---- the stands */
  let seed = 11;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const seats: Seat[] = [];
  const fans: number[] = [];
  const weak = quality.detail < 1;
  const full = weak ? 0.34 : 0.74;
  const sit = (u: number, r: number, x: (d: number) => number, z: (d: number) => number, team: number) => {
    if (rand() > full) return;
    const d = (r + 0.5) * STAND.deep;
    seats.push({ x: x(d) + (rand() - 0.5) * 0.1, y: STAND.first + r * STAND.rise, z: z(d) + (rand() - 0.5) * 0.1, s: 0.9 + rand() * 0.28, phase: rand() * 6.3 });
    fans.push(rand() < 0.62 ? team : 2 + Math.floor(rand() * 5));
  };
  for (let r = 0; r < STAND.rows; r += 1) for (const s of [-1, 1]) {
    for (let u = -7; u <= 7; u += 0.56) sit(u, r, () => u, (d) => s * (11.6 + d), s > 0 ? 0 : 1);
    for (let u = -9; u <= 9; u += 0.58) sit(u, r, (d) => s * (8.1 + d), () => u, u > 0 ? 0 : 1);
  }
  const c = new THREE.Color();
  const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.2, 0.26, 2, 6), new THREE.MeshLambertMaterial(), seats.length);
  const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.155, 7, 5), new THREE.MeshLambertMaterial(), seats.length);
  const SHIRTS = [TEAMS[0], TEAMS[1], '#F2F4FF', '#FFD21F', '#25C08A', '#8A5CFF', '#FF8A2B'];
  const FACES = ['#F6CBA6', '#E0A273', '#A9693F', '#6E4128'];
  const HAIR = 0.35;
  seats.forEach((q, i) => {
    body.setColorAt(i, c.set(SHIRTS[fans[i]!]!).multiplyScalar(0.5 + rand() * 0.18));
    head.setColorAt(i, c.set(FACES[Math.floor(rand() * 4)]!).multiplyScalar(rand() < HAIR ? 0.36 : 0.56));
  });
  group.add(body, head);
  const crowd = createCrowd(body, head, seats, 0.33, 0.44);

  const flares = [0, 0];
  let wild = 0;
  return {
    group,
    flare(team, power) { for (const i of [0, 1]) if (team === -1 || team === i) flares[i] = Math.max(flares[i]!, power); },
    roof(on) { for (const l of lofts) l.geo.setDrawRange(0, on ? l.all : l.low); },
    cheer(seconds) { wild = Math.max(wild, seconds); },
    wins(blue, red, need) { (screen.uniforms.wins!.value as THREE.Vector2).set(blue, red); screen.uniforms.need!.value = need; },
    update(dt, time, motion) {
      screen.uniforms.t!.value = motion ? time : 0;
      wild = Math.max(0, wild - dt);
      const wake = Math.min(1, wild);
      crowd.step(dt, time, wild > 0 ? 8.2 : 1.6, motion ? 0.03 + wake * 0.3 : 0, motion && wild > 0);
      for (const i of [0, 1]) {
        flares[i] = Math.max(0, flares[i]! - dt * 2.6);
        const k = 1 + flares[i]! * flares[i]! * 3.2 + (motion ? Math.sin(time * 1.7 + i * 2) * 0.06 : 0);
        (i === 0 ? uniforms.uBlue : uniforms.uRed).value.copy(base[i]!).multiplyScalar(k);
        neon[i]!.color.copy(base[i]!).multiplyScalar(0.5 + k * 0.5);
      }
    },
    lighten() { mirror.visible = false; court.opacity = 1; body.count = head.count = Math.min(body.count, 240); },
    dispose() { for (const t of [picture, paint, hallLight, courtLight]) t.dispose(); },
  };
}

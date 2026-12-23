import * as T from 'three';

import { PI, V, cos, road, sin } from '../engine/course.ts';
import type { Pose, Run } from '../engine/sim.ts';
import { JETS } from '../skins.ts';

/*
 * Light trails, ghost line, spark bursts, sea spray and the blob shadow of the "Subway Game" (MIT, (c) 2026 avenoxai, see docs/SUBWAY-GAME.md).
 * One ribbon mesh per trail (billboarded in the vertex shader) and one instanced mesh for every spark and streak.
 */
type Vec = T.Vector3;
/** A point on a ribbon: position, direction and metres along the line. */
interface Fibre {
  p: Vec;
  f: Vec;
  d?: number;
}
/** Points per piece of a ribbon. A phone sends a changed piece to the graphics chip as a whole: a long trail in one piece was sent again with every picture. */
const PIECE = 200;
function fiber(scene: T.Object3D, n: number, color: readonly [number, number, number], width: number, ghost = false): (arr: Fibre[], t: number, volatile?: boolean) => void {
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      width: { value: width },
      tint: { value: new T.Color(color[0], color[1], color[2]) },
      clock: { value: 0 },
      end: { value: 0 },
      tail: { value: ghost ? 16 : 2000 },
    },
    vertexShader: `attribute float side,meters; attribute vec3 tangent3;
   uniform float width;varying float x,d;
   void main(){
    vec3 r=cross(normalize(cameraPosition-position),normalize(tangent3));
    float w=max(width,.0045*distance(cameraPosition,position));
    x=side;d=meters;
    gl_Position=projectionMatrix*viewMatrix*vec4(position+side*normalize(r)*w,1.);
   }`,
    fragmentShader: `uniform vec3 tint;uniform float clock,end,tail;varying float x,d;
  void main(){
   float z=abs(x);
   float core=1.-smoothstep(.13,.27,z);
   float flare=exp(-4.45*z);
   float k=1.-smoothstep(tail*.46,tail,end-d);
   vec3 c=tint*(.65+flare*.39)+vec3(1.3)*pow(flare,1.6);
   c+=tint*.83*pow(max(0.,cos(.39*d-clock*10.)),9.)*core;
   float a=clamp(.91*core+.75*flare,0.,1.)*k;
   gl_FragColor=vec4(c,a);
  }`,
  });
  const size = Math.min(PIECE, n);
  const idx: number[] = [],
    side: number[] = [];
  for (let i = 0; i < size; i++) {
    side.push(-1, 1);
    const a = i * 2;
    if (i > 0) idx.push(a - 2, a - 1, a, a, a - 1, a + 1);
  }
  const index = new T.BufferAttribute(new Uint16Array(idx), 1),
    sides = new T.Float32BufferAttribute(side, 1);
  // Neighbouring pieces share a point, so the ribbon has no gap.
  const pieces = Array.from({ length: Math.ceil((n - 1) / (size - 1)) }, () => {
    const geom = new T.BufferGeometry(),
      pos = new T.BufferAttribute(new Float32Array(size * 6), 3),
      dir = new T.BufferAttribute(new Float32Array(size * 6), 3),
      length = new T.BufferAttribute(new Float32Array(size * 2), 1);
    geom.setIndex(index);
    geom.setAttribute('side', sides);
    geom.setAttribute('position', pos);
    geom.setAttribute('tangent3', dir);
    geom.setAttribute('meters', length);
    geom.setDrawRange(0, 0);
    const mesh = new T.Mesh(geom, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    mesh.visible = false;
    scene.add(mesh);
    return { geom, pos, dir, length, mesh };
  });
  let previous = 0;
  return (arr, t, volatile = false) => {
    if (volatile || arr.length < previous) previous = 0;
    const len = Math.min(arr.length, n);
    if (len !== previous) {
      pieces.forEach(({ geom, pos, dir, length, mesh }, k) => {
        const from = k * (size - 1),
          have = Math.min(size, len - from);
        mesh.visible = have > 1;
        if (previous - from >= size || have < 1) return;
        for (let i = Math.max(0, previous - from); i < have; i++) {
          const a = arr[from + i]!;
          for (let j = 2 * i; j < 2 * i + 2; j++) {
            pos.setXYZ(j, a.p.x, a.p.y, a.p.z);
            dir.setXYZ(j, a.f.x, a.f.y, a.f.z);
            length.setX(j, a.d ?? from + i);
          }
        }
        geom.setDrawRange(0, Math.max(0, have - 1) * 6);
        const first = Math.max(0, previous - from) * 2;
        for (const a of [pos, dir, length]) {
          // Pictures may be skipped in between: what was not sent yet stays in the list.
          if (first === 0) a.clearUpdateRanges();
          a.addUpdateRange(first * a.itemSize, (have * 2 - first) * a.itemSize);
        }
        pos.needsUpdate = dir.needsUpdate = length.needsUpdate = true;
      });
      previous = len;
    }
    mat.uniforms.end!.value = arr[len - 1]?.d ?? len;
    mat.uniforms.clock!.value = t;
  };
}

/** Thin streaks of suspended spray in a repeating volume around the camera, moved by the graphics chip alone. */
function makeSpray(scene: T.Object3D, count: number, hash: (x: number) => number): (dir: Vec, t: number) => void {
  const geom = new T.InstancedBufferGeometry(),
    box = new T.BoxGeometry(),
    seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) seed.set([hash(i), hash(i + 746), hash(i + 1626), hash(6 * i + 81)], i * 4);
  geom.index = box.index;
  geom.setAttribute('position', box.attributes.position!);
  geom.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4));
  geom.instanceCount = count;
  const uniforms = { dir: { value: V(0, 0, 1) }, clock: { value: 0 } };
  const mesh = new T.Mesh(
    geom,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `attribute vec4 seed;uniform vec3 dir;uniform float clock;
   void main(){
    vec3 p=mod(seed.xyz*56.-cameraPosition+vec3(0.,clock*1.24,0.)+28.,56.)-28.;
    vec3 a=normalize(cross(abs(dir.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.),dir)),b=cross(dir,a);
    float w=(.009+seed.w*.013)*step(3.1,length(p));
    vec3 q=p+cameraPosition+(a*position.x+b*position.y)*w+dir*position.z*(.11+seed.w*.73)*step(3.1,length(p));
    gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
   }`,
      fragmentShader: `void main(){
    gl_FragColor=vec4(.29,.41,.41,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  scene.add(mesh);
  return (dir, t) => {
    uniforms.dir.value.copy(dir).normalize();
    uniforms.clock.value = t;
  };
}
export class Effects {
  update: (g: Run, cam: T.Camera, board: T.Object3D, echo: Pose | null, reset: boolean) => void;
  /** Nothing but what the game needs: no lamp in the jet, less spray. */
  constructor(scene: T.Object3D, jetKind = 'aqua', plain = false) {
    const light = JETS[jetKind] ?? JETS.aqua!;
    const trail = fiber(scene, 4000, light.trail, 0.215),
      violet = fiber(scene, 150, [2.05, 0.28, 5.5], 0.42, true);
    const shadow = new T.Mesh(
      new T.PlaneGeometry(1.72, 3.76),
      new T.ShaderMaterial({
        vertexShader:
          'varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          'varying vec2 v;void main(){gl_FragColor=vec4(0.,.008,.019,.89*(1.-smoothstep(.04,.25,dot(v,v))));}',
        transparent: true,
        depthWrite: false,
      }),
    );
    scene.add(shadow);
    const hash = (x: number): number => {
      let f = sin(x * 127.163 + 71.83) * 43758.543;
      return f - Math.floor(f);
    };
    const spark = new T.MeshBasicMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false }),
      cube = new T.BoxGeometry();
    // The jet and the wake are always there and few; the big bursts have a buffer of their own that is only sent while one flies.
    const swarm = (most: number): T.InstancedMesh => {
      const m = new T.InstancedMesh(cube, spark, most);
      m.setColorAt(0, new T.Color(1, 1, 1));
      m.count = 0;
      m.frustumCulled = false;
      m.renderOrder = 4;
      scene.add(m);
      return m;
    };
    const wake = swarm(plain ? 90 : 180),
      bursts = swarm(900);
    let streaks = wake;
    const spray = makeSpray(scene, plain ? 160 : 430, hash);
    const unit = V(0, 0, 1),
      m = new T.Matrix4(),
      q = new T.Quaternion(),
      b = new T.Color();
    const instances = (p: Vec, v: Vec, w: number, col: number[], l = 1): void => {
      if (streaks.count >= streaks.instanceMatrix.count || v.lengthSq() < 0.000001) return;
      let z = v.length();
      m.compose(p, q.setFromUnitVectors(unit, v.normalize()), V(w, w, l * z));
      streaks.setMatrixAt(streaks.count, m);
      streaks.setColorAt(streaks.count++, b.setRGB(col[0]!, col[1]!, col[2]!));
    };
    const jet = new T.PointLight(light.lamp, 6, 3);
    if (!plain) scene.add(jet);
    let history: { p: Vec; f: Vec; u: Vec; r: Vec; t: number; tick: number }[] = [],
      burn: Fibre[] = [];
    const flame = fiber(scene, 90, [5.1, 0.57, 0.065], 0.165, true);
    this.update = (g, cam, board, echo, reset) => {
      if (reset) {
        history = [];
        burn = [];
      }
      if (g.mode === 'flight' && g.startD > 0)
        burn.push({ p: g.p.clone().addScaledVector(g.f, -1.07), f: g.f, d: g.time * 62 });
      burn = burn.filter((v) => g.time - v.d! / 62 < 0.18);
      flame(burn, g.time, true);
      const t = g.time;
      trail(g.samples, t, reset);
      const e = [];
      if (echo && g.ghostTime() <= (g.gate ?? 0)) {
        for (let j = 48; j >= 0; j--) e.push(g.byD(Math.max(0, echo.d - j * 0.36)));
      }
      violet(e, t, true);
      jet.position.copy(g.p).addScaledVector(g.f, -0.93).addScaledVector(g.u, 0.13);
      shadow.visible = g.lap === 1 && g.h < 0.91 && g.mode === 'road';
      if (shadow.visible) {
        const r = road(g.s);
        shadow.position.copy(r.p).addScaledVector(r.r, g.x).addScaledVector(r.u, -0.169);
        shadow.quaternion.copy(r.q);
        shadow.rotateX(-PI / 2);
      }
      wake.count = bursts.count = 0;
      streaks = bursts;
      for (let event of g.events) {
        let age = t - event.t;
        if (age < 0 || age > 1.27) continue;
        const boom = event.type === 'win',
          big = ['shortcut', 'catch', 'fail'].includes(event.type);
        if (!boom && !big && event.type !== 'land' && event.type !== 'gate') continue;
        for (let i = 0; i < (boom ? 300 : big ? 161 : 75); i++) {
          const k = i * 6.23 + event.t;
          let z = (hash(k + 2) - 0.5) * 2,
            theta = hash(k) * 2 * PI;
          let speed = (boom ? 28 : 20) * (0.24 + hash(k + 1));
          let v = V(sin(theta), z, cos(theta)).multiplyScalar(speed);
          const life = (boom ? 0.56 : 0.245) + hash(k + 3) * (boom ? 0.79 : 0.39);
          if (age > life) continue;
          if (boom) v.y += 11;
          v.addScaledVector(road(event.s).f, boom ? 14 : 24);
          let p = V(...event.p).addScaledVector(v, age);
          p.y -= 18 * age * age;
          v.y -= 36 * age;
          instances(
            p,
            v,
            (boom ? 0.038 : 0.027) * (1 - age / life),
            i % 5 ? [5, 1.45, 0.12] : [0.4, 3.5, 5],
            0.012,
          );
        }
      }
      streaks = wake;
      // Standing still (before the start) nothing is thrown up; else it would pile up in one place for as long as one waits.
      if (g.tick !== history.at(-1)?.tick && (g.mode === 'rail' || g.mode === 'done' || (g.lap === 1 && g.h === 0))) {
        history.push({ p: board.position.clone(), f: g.f, u: g.u, r: g.r, t, tick: g.tick });
      }
      history = history.filter((h) => t - h.t < 0.34);
      for (let h of history) {
        const age = t - h.t;
        for (let j = 0; j < (g.lap === 2 ? 6 : 3); j++) {
          let k = h.tick * 129 + j * 57;
          const life = 0.088 + hash(k + 1) * 0.21;
          if (age > life) continue;
          const v = h.f
            .clone()
            .multiplyScalar(hash(k + 5) * 13 + 23)
            .addScaledVector(h.r, (hash(k) - 0.5) * 12)
            .addScaledVector(h.u, hash(k + 2) * 6);
          let p = h.p.clone().addScaledVector(v, age).addScaledVector(h.f, -0.93);
          p.y -= age * age * 10;
          instances(
            p,
            v,
            0.017 * (1 - age / life),
            g.lap === 2 && j % 4 !== 0 ? [3.4, 0.81, 0.031] : [0.1, 2.65, 4.3],
            0.009,
          );
        }
      }
      if (g.mode !== 'done')
        for (const side of [-1, 1]) {
          let v = V(0, 0, 1).applyQuaternion(board.quaternion);
          for (let j = 0; j < 7; j++) {
            let p = V(0.17 * side, 0.105, 1.27 + j * 0.16)
              .applyQuaternion(board.quaternion)
              .add(board.position);
            instances(p, v.clone(), 0.092 - j * 0.013, [0.13, 1.54 - j * 0.21, 3 - j * 0.42], 0.17);
          }
        }
      spray(g.f, t);
      for (const m of [wake, bursts]) {
        if (m.count === 0) continue;
        for (const [a, size] of [[m.instanceMatrix, 16], [m.instanceColor!, 3]] as const) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, m.count * size);
          a.needsUpdate = true;
        }
      }
    };
  }
}

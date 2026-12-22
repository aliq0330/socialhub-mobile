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
function fiber(scene: T.Object3D, n: number, color: readonly [number, number, number], width: number, ghost = false): (arr: Fibre[], t: number, volatile?: boolean) => void {
  const geom = new T.BufferGeometry(),
    idx = [],
    side: number[] = [],
    pos = new T.BufferAttribute(new Float32Array(n * 6), 3),
    dir = new T.BufferAttribute(new Float32Array(n * 6), 3),
    length = new T.BufferAttribute(new Float32Array(n * 2), 1);
  for (let i = 0; i < n; i++) {
    side.push(-1, 1);
    let a = i * 2;
    if (i > 0) idx.push(a - 2, a - 1, a, a, a - 1, a + 1);
  }
  geom.setIndex(idx);
  geom.setAttribute('side', new T.Float32BufferAttribute(side, 1));
  geom.setAttribute('position', pos);
  geom.setAttribute('tangent3', dir);
  geom.setAttribute('meters', length);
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
  const mesh = new T.Mesh(geom, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  scene.add(mesh);
  let previous = 0;
  return (arr, t, volatile = false) => {
    if (volatile || arr.length < previous) previous = 0;
    const len = Math.min(arr.length, n);
    if (len !== previous) {
      for (let i = previous; i < len; i++) {
        const a = arr[i]!;
        for (let j = 2 * i; j < 2 * i + 2; j++) {
          pos.setXYZ(j, a.p.x, a.p.y, a.p.z);
          dir.setXYZ(j, a.f.x, a.f.y, a.f.z);
          length.setX(j, a.d ?? i);
        }
      }
      geom.setDrawRange(0, Math.max(0, len - 1) * 6);
      pos.needsUpdate = dir.needsUpdate = length.needsUpdate = true;
      previous = len;
    }
    mesh.visible = len > 1;
    mat.uniforms.end!.value = arr[len - 1]?.d ?? len;
    mat.uniforms.clock!.value = t;
  };
}
export class Effects {
  update: (g: Run, cam: T.Camera, board: T.Object3D, echo: Pose | null, reset: boolean) => void;
  constructor(scene: T.Object3D, jetKind = 'aqua') {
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
    const streaks = new T.InstancedMesh(
      new T.BoxGeometry(),
      new T.MeshBasicMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false }),
      1600,
    );
    streaks.frustumCulled = false;
    streaks.renderOrder = 4;
    scene.add(streaks);
    const unit = V(0, 0, 1),
      m = new T.Matrix4(),
      q = new T.Quaternion(),
      b = new T.Color();
    const instances = (p: Vec, v: Vec, w: number, col: number[], l = 1): void => {
      if (streaks.count >= 1600 || v.lengthSq() < 0.000001) return;
      let z = v.length();
      m.compose(p, q.setFromUnitVectors(unit, v.normalize()), V(w, w, l * z));
      streaks.setMatrixAt(streaks.count, m);
      streaks.setColorAt(streaks.count++, b.setRGB(col[0]!, col[1]!, col[2]!));
    };
    const jet = new T.PointLight(light.lamp, 6, 3);
    scene.add(jet);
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
      streaks.count = 0;
      const hash = (x: number): number => {
        let f = sin(x * 127.163 + 71.83) * 43758.543;
        return f - Math.floor(f);
      };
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
      if (g.mode === 'rail' || g.mode === 'done' || (g.lap === 1 && g.h === 0)) {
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
      // Thin streaks of suspended spray in a repeating volume around the ship.
      for (let i = 0; i < 430; i++) {
        const wrap = (x: number): number => x - 56 * Math.floor((x + 28) / 56);
        const p = V(
          wrap(hash(i) * 56 - cam.position.x),
          wrap(hash(i + 746) * 56 - cam.position.y + t * 1.24),
          wrap(hash(i + 1626) * 56 - cam.position.z),
        );
        if (p.length() < 3.1) continue;
        const l = hash(6 * i + 81);
        instances(
          p.add(cam.position),
          g.f.clone(),
          0.009 + l * 0.013,
          [0.29, 0.41, 0.41],
          0.11 + l * 0.73,
        );
      }
      streaks.instanceMatrix.needsUpdate = true;
      streaks.instanceColor!.needsUpdate = true;
    };
  }
}

import * as THREE from 'three';

import { DEN, FIZZ, HOLES, JAIL, JAIL_DOOR, PLACES, PLACE_R, WIRES, floorAt } from '../engine/town';
import { JEWEL, type Drop } from '../engine/sim';

/** Everything one can take or use: gold, the jewel, bottles, the circles in front of the doors, alarm bells, the beginnings of the wires and the drains. A handful of draw calls for all of them together. */
const DROPS = 26;
/** So many pieces of what was brought home are seen in the depot. */
const PILE = 18;

/** Colours at the corners; every part adds its own points. */
class Lump {
  private at: number[] = []; private tone: number[] = []; private face: number[] = [];
  add(g: THREE.BufferGeometry, color: string): this {
    const c = new THREE.Color(color); const from = this.at.length / 3; const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i += 1) { this.at.push(p.getX(i), p.getY(i), p.getZ(i)); this.tone.push(c.r, c.g, c.b); }
    const index = g.index; for (let i = 0; i < (index?.count ?? p.count); i += 1) this.face.push(from + (index ? index.getX(i) : i));
    g.dispose(); return this;
  }
  geometry(flat = true): THREE.BufferGeometry {
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.tone, 3)); g.setIndex(this.face);
    if (flat) g = g.toNonIndexed(); g.computeVertexNormals(); return g;
  }
}
const bar = (x: number, y: number, z: number, a: number): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry(); const [w, h, l] = [0.075, 0.075, 0.17]; const k = 0.68;
  const v = [[-w, 0, -l], [w, 0, -l], [w, 0, l], [-w, 0, l], [-w * k, h, -l * 0.86], [w * k, h, -l * 0.86], [w * k, h, l * 0.86], [-w * k, h, l * 0.86]].flat();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex([4, 7, 6, 4, 6, 5, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0, 0, 1, 2, 0, 2, 3]);
  return g.rotateY(a).translate(x, y, z);
};

export function createThings(side: { fill: string; bell: string }) {
  const group = new THREE.Group();
  const time = { value: 0 };
  /** Metal that shines without a picture of the sky: a bright edge that wanders over it. */
  const metal = (color: string, glint: string) => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, color });
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { time, glint: { value: new THREE.Color(glint) } }); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float time; uniform vec3 glint;').replace('#include <opaque_fragment>', /* i18n-ignore: shader code */ 'vec3 nn = normalize(vNormal); vec3 ee = normalize(vViewPosition); float rim = pow(1.0 - max(dot(nn, ee), 0.0), 2.0); float sweep = pow(max(0.0, sin(nn.x * 5.0 + nn.y * 4.0 + time * 2.6)), 14.0); outgoingLight = outgoingLight * 0.75 + diffuseColor.rgb * 0.42 + glint * (rim * 0.55 + sweep * 0.9);\n#include <opaque_fragment>'); };
    m.customProgramCacheKey = () => 'copsrobbers-metal';
    return m;
  };
  const gold = new THREE.InstancedMesh(new Lump().add(bar(-0.085, 0, 0, 0.06), '#F2A81D').add(bar(0.085, 0, 0, -0.05), '#F7B62B').add(bar(0, 0.076, 0, 0.12), '#FFC93C').geometry(), metal('#FFFFFF', '#FFF2B0'), PLACES.length + DROPS + PILE);
  gold.frustumCulled = false; group.add(gold);
  const gemGeo = new THREE.CylinderGeometry(0.15, 0.27, 0.12, 8, 1).translate(0, 0.33, 0);
  const jewel = new THREE.Mesh(new Lump().add(gemGeo, '#8FF6FF').add(new THREE.CylinderGeometry(0.27, 0.001, 0.33, 8, 1).translate(0, 0.105, 0), '#28C8F0').geometry(), metal('#FFFFFF', '#FFFFFF'));
  jewel.visible = false; group.add(jewel);
  const bottle = (p: readonly [number, number][]) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 9);
  const fizz = new THREE.InstancedMesh(new Lump().add(bottle([[0, 0], [0.085, 0.01], [0.09, 0.2], [0.075, 0.27], [0.035, 0.36], [0.033, 0.43]]), '#FF7A1E').add(bottle([[0.093, 0.09], [0.094, 0.17]]), '#FFFFFF').add(bottle([[0.043, 0.42], [0.045, 0.455], [0.001, 0.46]]), '#D8DEE8').geometry(false), metal('#FFFFFF', '#FFE6C0'), FIZZ.length);
  fizz.frustumCulled = false; group.add(fizz);

  /* ------------------------------------------------ on the ground and in the air, all in one shader: circles with a share that is done, beams of light, bells */
  const N = PLACES.length + 3;
  const rings = new THREE.InstancedBufferGeometry();
  rings.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3)); rings.setIndex([0, 3, 2, 0, 2, 1]);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); const tone = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); const done = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage);
  rings.setAttribute('at', at); rings.setAttribute('tone', tone); rings.setAttribute('done', done); rings.instanceCount = N;
  const ringMesh = new THREE.Mesh(rings, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, toneMapped: false, uniforms: { time },
    vertexShader: 'attribute vec4 at; attribute vec4 tone; attribute vec2 done; varying vec2 u; varying vec4 c; varying vec2 k; void main() { u = position.xz; c = tone; k = done; gl_Position = tone.a <= 0.0 ? vec4(2.0) : projectionMatrix * viewMatrix * vec4(at.x + position.x * at.w, at.y, at.z + position.z * at.w, 1.0); }', // i18n-ignore: shader code
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform float time; varying vec2 u; varying vec4 c; varying vec2 k;
      void main() {
        float d = length(u); if (d > 1.0) discard; float e = fwidth(d) + 0.004; float an = atan(u.x, -u.y) / 6.2831853 + 0.5;
        float line = smoothstep(0.86 - e, 0.86, d) * smoothstep(1.0, 1.0 - e, d); float dash = smoothstep(0.30, 0.36, abs(fract(an * 14.0 + time * 0.10) - 0.5) * 2.0);
        float share = smoothstep(0.80 - e, 0.80, d) * smoothstep(1.0, 1.0 - e, d) * step(an, k.x) * step(0.001, k.x);
        float pulse = smoothstep(0.10, 0.0, abs(d - fract(time * 1.4))) * k.y;
        float a = max(line * dash * 0.95, (1.0 - d * 0.6) * 0.13 * (0.7 + 0.3 * sin(time * 3.0))); vec3 col = c.rgb; col = mix(col, vec3(1.0), share * 0.55); a = max(a, share); a = max(a, pulse * 0.8);
        gl_FragColor = vec4(col, a * c.a);
        #include <colorspace_fragment>
      }`,
  }));
  ringMesh.frustumCulled = false; ringMesh.renderOrder = 3; group.add(ringMesh);
  const beamGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 14, 1, true).translate(0, 0.5, 0);
  const beams = new THREE.InstancedMesh(beamGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time },
    // no hard edge at the sides, and nothing when the camera stands in it or close by
    vertexShader: 'varying float y; varying vec3 c; varying vec2 n; varying vec2 e; void main() { y = position.y; c = instanceColor; n = position.xz * 2.0; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); e = cameraPosition.xz - w.xz; gl_Position = projectionMatrix * viewMatrix * w; }', // i18n-ignore: shader code
    fragmentShader: 'varying float y; varying vec3 c; varying vec2 n; varying vec2 e; void main() { float far = length(e); float side = abs(dot(normalize(n), e / max(far, 0.01))); gl_FragColor = vec4(c * pow(1.0 - y, 1.7) * side * side * 1.3 * smoothstep(1.6, 5.5, far), 1.0); }', // i18n-ignore: shader code
  }), N);
  beams.frustumCulled = false; beams.renderOrder = 6; group.add(beams);
  for (let i = 0; i < N; i += 1) beams.setColorAt(i, new THREE.Color(0, 0, 0));

  // where a wire begins and where a drain is: a small arrow that hops
  const tip = new THREE.InstancedMesh(new THREE.ConeGeometry(0.17, 0.26, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ toneMapped: false }), WIRES.length + HOLES.length);
  tip.frustumCulled = false; group.add(tip);
  WIRES.forEach((_, i) => tip.setColorAt(i, new THREE.Color('#59E1FF'))); HOLES.forEach((_, i) => tip.setColorAt(WIRES.length + i, new THREE.Color('#A8FF5A')));

  // the gate of the cage slides open when nobody sits in it
  const bars = new Lump();
  for (let i = 0; i < 12; i += 1) bars.add(new THREE.CylinderGeometry(0.032, 0.032, 3.4, 5).translate(0, 1.72, -0.8 + i * 0.1455), '#9AA4B2');
  for (const y of [0.35, 1.7, 3.2]) bars.add(new THREE.BoxGeometry(0.05, 0.09, 1.72).translate(0.04, y, 0), '#6C7684');
  bars.add(new THREE.BoxGeometry(0.12, 0.26, 0.18).translate(-0.03, 1.45, -0.72), '#F2B632');
  const gate = new THREE.Mesh(bars.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true })); gate.position.set(JAIL.x0 - 0.02, 0, 5.28); group.add(gate);
  let open = 0;

  const o = new THREE.Object3D();
  const tint = new THREE.Color();
  const [fill, bell, blue, green] = [new THREE.Color(side.fill), new THREE.Color(side.bell), new THREE.Color('#39D7FF'), new THREE.Color('#8CFF6A')];
  const size = PLACES.map(() => 0);
  const hide = (m: THREE.InstancedMesh, i: number) => { o.position.set(0, -50, 0); o.scale.setScalar(0); o.rotation.set(0, 0, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
  const beam = (i: number, x: number, y: number, z: number, w: number, h: number, c: THREE.Color, k: number) => { if (k <= 0) { hide(beams, i); return; } o.position.set(x, y, z); o.rotation.set(0, 0, 0); o.scale.set(w, h, w); o.updateMatrix(); beams.setMatrixAt(i, o.matrix); beams.setColorAt(i, tint.copy(c).multiplyScalar(k)); };
  return {
    group,
    /** Only for the light of the place: gold lies in the shade or in the sun. */
    update(dt: number, v: { places: readonly number[]; fizz: readonly number[]; drops: readonly Drop[]; gem: number; loot: number; thief: boolean; busy: { at: number; share: number } | null; save: number; jailed: boolean; /** The cage is shut; I sit in it. */ locked: boolean; inside: boolean; playing: boolean; motion: boolean; tips: boolean }) {
      time.value = (time.value + dt) % 2000;
      const t = v.motion ? time.value : 0;
      PLACES.forEach((p, i) => {
        const full = v.playing && ((v.places[i] ?? 0) & 1) === 1;
        const rings_ = v.playing && ((v.places[i] ?? 0) & 2) === 2;
        size[i] = size[i]! + ((full ? 1 : 0) - size[i]!) * Math.min(1, dt * 7);
        const s = size[i]! * (p.worth > 1 ? 1.7 : 1.25);
        const y = floorAt(p.x, p.z, 0);
        if (s < 0.02) hide(gold, i); else { o.position.set(p.x, y + 0.62 + Math.sin(t * 2.2 + i) * 0.07, p.z); o.rotation.set(0, t * 1.1 + i, 0); o.scale.setScalar(s); o.updateMatrix(); gold.setMatrixAt(i, o.matrix); }
        at.setXYZW(i, p.x, y + 0.03, p.z, PLACE_R); const c = rings_ ? bell : fill; tone.setXYZW(i, c.r, c.g, c.b, full || rings_ ? 1 : 0); done.setXY(i, v.busy?.at === i ? v.busy.share : 0, rings_ ? 1 : 0);
        beam(i, p.x, y, p.z, PLACE_R * 1.7, rings_ ? 9 : 3.4, c, rings_ ? 0.42 + 0.22 * Math.sin(t * 9) : full ? 0.17 : 0);
      });
      let used = PLACES.length;
      let lies: Drop | null = null;
      for (const d of v.drops) {
        if (d[4] === JEWEL) { lies = d; continue; }
        if (used >= PLACES.length + DROPS) break;
        const blink = d[5] < 3 && Math.sin(time.value * 14) > 0.2 ? 0.55 : 1;
        o.position.set(d[1], d[3] + 0.16 + Math.abs(Math.sin(t * 3 + d[0])) * 0.09, d[2]); o.rotation.set(0, d[0] * 2.3 + t, 0); o.scale.setScalar(1.05 * blink); o.updateMatrix(); gold.setMatrixAt(used, o.matrix); used += 1;
      }
      // the depot fills up
      for (let i = 0; i < Math.min(PILE, v.loot); i += 1) { const row = i < 9 ? 0 : i < 15 ? 1 : 2; const n = i - [0, 9, 15][row]!; const wide = [3, 3, 3][row]!; o.position.set(DEN.x - 3.3 - Math.floor(n / wide) * 0.42 - row * 0.12, 0.14 + row * 0.24, DEN.z - 0.55 + (n % wide) * 0.5 + (row % 2) * 0.1); o.rotation.set(0, 1.57 + Math.sin(i * 5) * 0.12, 0); o.scale.setScalar(1.55); o.updateMatrix(); gold.setMatrixAt(used, o.matrix); used += 1; }
      gold.count = used; gold.instanceMatrix.needsUpdate = true;
      const g = PLACES.length;
      jewel.visible = lies !== null;
      if (lies) {
        const y = lies[3] === 0 ? floorAt(lies[1], lies[2], 0) : lies[3];
        jewel.position.set(lies[1], y + 0.5 + Math.sin(t * 2) * 0.1, lies[2]); jewel.rotation.y = t * 1.5; jewel.scale.setScalar(1.35);
        at.setXYZW(g, lies[1], y + 0.03, lies[2], 1.0); tone.setXYZW(g, blue.r, blue.g, blue.b, 1); done.setXY(g, v.busy?.at === JEWEL ? v.busy.share : 0, 0.6); beam(g, lies[1], y, lies[2], 1.2, 13, blue, 0.4);
      } else { tone.setW(g, 0); hide(beams, g); }
      open += ((v.locked ? 0 : 1) - open) * Math.min(1, dt * 6); gate.position.z = 5.28 - open * 1.55;
      // the depot and the door of the cage
      at.setXYZW(g + 1, JAIL_DOOR.x, floorAt(JAIL_DOOR.x, JAIL_DOOR.z, 0) + 0.03, JAIL_DOOR.z, JAIL_DOOR.r); tone.setXYZW(g + 1, green.r, green.g, green.b, v.playing && v.jailed && v.thief && !v.inside ? 1 : 0); done.setXY(g + 1, v.save, 0.5);
      beam(g + 1, JAIL_DOOR.x, 0.1, JAIL_DOOR.z, 2.2, 5, green, v.playing && v.jailed && v.thief && !v.inside ? 0.22 : 0);
      tone.setW(g + 2, 0); beam(g + 2, DEN.x + 1.2, 0, DEN.z, 3, 7, fill, v.playing && v.thief ? 0.10 + 0.05 * Math.sin(t * 3) : 0);
      at.needsUpdate = tone.needsUpdate = done.needsUpdate = true; beams.instanceMatrix.needsUpdate = true; if (beams.instanceColor) beams.instanceColor.needsUpdate = true;
      FIZZ.forEach(([x, z, y], i) => { if (!v.playing || !v.fizz[i]) { hide(fizz, i); return; } o.position.set(x, floorAt(x, z, y) + 0.3 + Math.sin(t * 2.6 + i) * 0.08, z); o.rotation.set(0.22, t * 1.8, 0); o.scale.setScalar(1.45); o.updateMatrix(); fizz.setMatrixAt(i, o.matrix); });
      fizz.instanceMatrix.needsUpdate = true;
      const hop = Math.abs(Math.sin(t * 3)) * 0.16;
      WIRES.forEach((w, i) => { if (!v.tips) { hide(tip, i); return; } o.position.set(w.a[0], w.a[2] + 2.75 + hop, w.a[1]); o.rotation.set(0, t, 0); o.scale.setScalar(1); o.updateMatrix(); tip.setMatrixAt(i, o.matrix); });
      HOLES.forEach(([x, z], i) => { const k = WIRES.length + i; if (!v.tips || !v.thief) { hide(tip, k); return; } o.position.set(x, 1.5 + hop, z); o.rotation.set(0, t, 0); o.scale.setScalar(1); o.updateMatrix(); tip.setMatrixAt(k, o.matrix); });
      tip.instanceMatrix.needsUpdate = true;
    },
    dispose() { /* everything here is thrown away with the scene */ },
  };
}

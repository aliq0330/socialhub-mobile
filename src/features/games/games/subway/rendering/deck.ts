import * as T from 'three';

import { PIECE, type Layout } from '../engine/layout.ts';
import { HALF, LEVELS, type CourseId } from '../engine/rules.ts';
import { bladeAt, HURDLE, LEAN, pillarAt, wallEdge, type Run } from '../engine/sim.ts';
import { AIR, OUT, solid, type Env, type Feature } from './material.ts';
import { frame, type Frame, type Road } from './path.ts';
import { ball, box, globe, ring, rod, Shape, spike, tube } from './shape.ts';

/*
 * The road, the rail of light and everything that stands on them. The road is built once in pieces of four metres; a run only chooses which
 * pieces exist. Obstacles are a few shapes used again and again for what is near the rider.
 */
const CHUNK = 25;
const SUB = 2;
/** Metres ahead in which obstacles are shown. */
const SIGHT = 330;
export const RAIL_R = 0.115;
/** Height of the board above the road, and of its bottom above the rail's middle. */
export const FLOAT = 0.32;
export const RAIL_FLOAT = 0.4;

/** The road seen from the front: x, y pairs, and what each strip is (0 surface, 1 light, 2 side, 3 rail at the edge). */
const STRIPS: readonly { a: readonly [number, number]; b: readonly [number, number]; part: number }[] = [
  { a: [-HALF, 0], b: [HALF, 0], part: 0 },
  { a: [-HALF - 0.42, 0.13], b: [-HALF, 0.0], part: 1 },
  { a: [HALF, 0.0], b: [HALF + 0.42, 0.13], part: 1 },
  { a: [-HALF - 0.05, -0.5], b: [-HALF - 0.42, 0.13], part: 2 },
  { a: [HALF + 0.42, 0.13], b: [HALF + 0.05, -0.5], part: 2 },
  { a: [-HALF + 2.1, -1.15], b: [-HALF - 0.05, -0.5], part: 2 },
  { a: [HALF + 0.05, -0.5], b: [HALF - 2.1, -1.15], part: 2 },
  { a: [HALF - 2.1, -1.15], b: [-HALF + 2.1, -1.15], part: 2 },
  { a: [-HALF - 0.36, 0.86], b: [-HALF - 0.34, 1.0], part: 3 },
  { a: [HALF + 0.34, 1.0], b: [HALF + 0.36, 0.86], part: 3 },
];
const FENCE = 8;

const SURFACE: Record<CourseId, string> = {
  // Pearl plates with shells pressed into them.
  reef: `float cell=texture2D(noise,q*.09).g;c=mix(c,panelTint*1.7,cell*.4);c*=.86+.3*texture2D(noise,q*.03).r;`,
  // Old bronze and stone with a carved band.
  canyon: `float carve=smoothstep(.44,.5,abs(fract(vQ.y/2.)-.5))+smoothstep(.40,.44,abs(fract(vQ.x*.5+.5*step(.5,fract(vQ.y/4.)))-.5));c*=1.-.3*min(carve,1.);c*=.7+.6*texture2D(noise,q*.05).r;`,
  // Wet asphalt.
  bosphorus: `wet=smoothstep(.35,.6,texture2D(noise,q*.022).r);c*=.75+.5*texture2D(noise,q*.4).b;n=normalize(n+vU*0.+(texture2D(noise,q*.6+vec2(0.,time*.9)).a-.5)*.1*wet);`,
  // Clear ice with cracks and light far below.
  glacier: `float crack=pow(texture2D(noise,q*.035).g,2.5)+.6*pow(texture2D(noise,q.yx*.09+.3).g,4.);c=mix(c*.75,vec3(.6,.85,.95),crack*.42);c+=vec3(.02,.16,.24)*texture2D(noise,q*.02+v.xz*.25).r;wet=.6;`,
  // Cooled lava that is still open here and there.
  volcano: `float vein=pow(texture2D(noise,q*.04).g,2.2);add+=vec3(1.5,.22,.02)*vein*(.45+.55*sin(time*1.4+vQ.y*.11))*smoothstep(.35,.6,texture2D(noise,q*.017).r);c*=.6+.8*texture2D(noise,q*.09).r;`,
};

function deckMaterial(env: Env): T.ShaderMaterial {
  const d = env.theme.deck;
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      ...env.uniforms,
      baseTint: { value: new T.Color(d.base) }, panelTint: { value: new T.Color(d.panel) }, lineTint: { value: new T.Color(d.line) }, pulseTint: { value: new T.Color(d.pulse) }, gloss: { value: d.gloss },
    },
    vertexShader: `attribute vec3 way;varying vec3 vP,vN,vU;varying vec3 vQ;void main(){vP=position;vN=normal;vU=normal;vQ=way;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: `${AIR}
uniform vec3 baseTint,panelTint,lineTint,pulseTint;uniform float gloss;
varying vec3 vP,vN,vU;varying vec3 vQ;
void main(){
 vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;
 vec3 v=normalize(cameraPosition-vP);vec3 add=vec3(0.);float wet=0.;vec3 o;
 float ax=abs(vQ.x);
 if(vQ.z<.5&&gl_FrontFacing){
  vec2 q=vQ.xy;
  float lane=step(1.75,ax);
  vec3 c=mix(baseTint,panelTint,.35+.4*lane);
  // Plates and their seams.
  float seam=smoothstep(.06,.02,abs(fract(q.y/8.+.5*lane)-.5)*8.)+smoothstep(.06,.02,abs(ax-1.75));
  c*=1.-.55*min(seam,1.);
  ${SURFACE[env.course]}
  vec3 light=sunTint*max(dot(n,sunDir)*.8+.2,0.)+upLight*.8;
  o=c*light;
  float f=.04+.96*pow(1.-max(dot(n,v),0.),4.2);
  vec3 r=reflect(-v,n);
  o+=skyBase(r)*f*gloss*(.4+.6*wet);
  o+=sunTint*pow(max(dot(r,sunDir),0.),130.)*gloss*.9;
  // Dashes, arrows that run ahead, and a bright border.
  float px=max(fwidth(q.x),.001);
  float dash=smoothstep(px,0.,ax-1.75-.05)*smoothstep(px,0.,1.75-.05-ax)*step(fract(q.y/8.),.5);
  add+=lineTint*dash*1.1;
  float arrow=fract((q.y+ax*1.15)/24.);float tip=smoothstep(.012,.0,abs(arrow-.5)-.018)*step(ax,1.2);
  float run=pow(max(0.,cos((q.y-time*34.)*.0436)),14.);
  add+=mix(lineTint,pulseTint,run)*tip*(.16+1.5*run);
  add+=lineTint*(smoothstep(4.95,5.12,ax)*1.+.12*smoothstep(3.6,5.2,ax));
  o+=add;
 }else if(vQ.z>.5&&vQ.z<1.5){
  float run=pow(max(0.,cos((vQ.y-time*46.)*.0628)),10.);
  o=mix(lineTint*1.05,pulseTint*1.7,run);
 }else if(vQ.z>2.5){
  float post=step(.93,fract(vQ.y/4.));
  o=lineTint*(.8+post*1.2);
 }else{
  float rib=smoothstep(.08,.0,abs(fract(vQ.y/4.)-.5)-.4);
  vec3 c=mix(baseTint*.8,panelTint,.4*rib);
  o=c*(mix(downLight,upLight,n.y*.5+.5)+sunTint*max(dot(n,sunDir),0.))+rimTint*pow(1.-max(dot(n,v),0.),3.)*.5;
  o+=lineTint*step(.965,fract(vQ.y/16.))*.9;
 }
 gl_FragColor=vec4(inAir(o,vP),1.);
 ${OUT}
}`,
  });
}

/** One shape for many places near the rider. */
class Pool {
  readonly mesh: T.InstancedMesh;
  private n = 0;
  constructor(parent: T.Object3D, geo: T.BufferGeometry, material: T.Material, private readonly size: number) {
    this.mesh = new T.InstancedMesh(geo, material, size);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    parent.add(this.mesh);
  }
  begin(): void { this.n = 0; }
  put(m: T.Matrix4): void {
    if (this.n < this.size) { this.mesh.setMatrixAt(this.n, m); this.n += 1; }
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) {
      this.mesh.instanceMatrix.clearUpdateRanges();
      this.mesh.instanceMatrix.addUpdateRange(0, this.n * 16);
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

interface Things { block: Shape; pillar: Shape; features: readonly Feature[] }
/** What blocks the road in each world. A block is 1.3 m wide and stands in a row; a pillar is 1 m in radius. */
function thingsOf(course: CourseId, danger: number): Things {
  const block = new Shape();
  const pillar = new Shape();
  switch (course) {
    case 'reef':
      block.add(ball(2), [0x2f5a70, 0x8fb6b4], { at: [0, 0.8, 0], size: [0.92, 1.25, 0.8], rough: 0.25, bumps: 2.6 });
      for (let i = 0; i < 5; i += 1) { const a = i * 1.3; block.add(tube([[0, 1.2, 0], [Math.cos(a) * 0.3, 2, Math.sin(a) * 0.3], [Math.cos(a) * 0.72, 2.7 + (i % 3) * 0.34, Math.sin(a) * 0.4]], 0.11, 5, 6), [0xd22f58, 0xff8a9c], { glow: 0.25 }); block.add(globe(7, 5), 0xffd0b0, { at: [Math.cos(a) * 0.72, 2.7 + (i % 3) * 0.34, Math.sin(a) * 0.4], size: 0.16, glow: 1.3 }); }
      // A sea urchin.
      pillar.add(ball(2), [0x3a1646, 0x7a2a8a], { at: [0, 1.3, 0], size: [0.72, 1.1, 0.72], rough: 0.1 });
      for (let i = 0; i < 34; i += 1) { const y = 1 - (i / 33) * 1.7; const r = Math.sqrt(Math.max(0, 1 - y * y)); const a = i * 2.4; const d = new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); const e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d)); pillar.add(spike(4), [0x8a2f9e, danger], { at: [d.x * 0.82, 1.35 + d.y * 1.3, d.z * 0.82], turn: [e.x, e.y, e.z], size: [0.09, 1.25, 0.09], glow: 0.5 }); }
      return { block, pillar, features: ['CAUSTICS'] };
    case 'canyon':
      block.add(box(), [0x8a4c38, 0xe0a070], { at: [0, 1.5, 0], size: [1.24, 3, 1.1], rough: 0.04, bumps: 7 }).add(box(), 0xf0c394, { at: [0, 3.15, 0], size: [1.36, 0.34, 1.24] });
      block.add(box(), 0x5a2c24, { at: [0, 1.7, 0.56], size: [0.72, 1.3, 0.08] }).add(new T.OctahedronGeometry(1), danger, { at: [0, 1.7, 0.6], size: [0.24, 0.44, 0.1], glow: 1.7 });
      pillar.add(rod(0.78, 0.94, 12, 4), [0x9c5a42, 0xf0c090], { at: [0, 2.2, 0], size: [1, 4.4, 1], rough: 0.05, bumps: 5 }).add(rod(1.05, 0.8, 12), 0xf0c394, { at: [0, 4.6, 0], size: [1, 0.5, 1] });
      for (const y of [1, 2.2, 3.4]) pillar.add(ring(0.07, 5, 18), danger, { at: [0, y, 0], turn: [Math.PI / 2, 0, 0], size: 0.93 - y * 0.02, glow: 1.6 });
      return { block, pillar, features: [] };
    case 'bosphorus':
      block.add(box(), [0x14162e, 0x343a74], { at: [0, 1.6, 0], size: [1.24, 3.2, 0.5] });
      for (let i = 0; i < 4; i += 1) block.add(box(), i % 2 ? danger : 0xffb84a, { at: [0, 0.55 + i * 0.76, 0.27], turn: [0, 0, 0.55], size: [1.05, 0.2, 0.06], glow: 2 });
      block.add(box(), danger, { at: [0, 3.26, 0], size: [1.3, 0.1, 0.56], glow: 2.4 });
      pillar.add(rod(0.72, 0.86, 8), [0x171a38, 0x4a52a0], { at: [0, 2.1, 0], size: [1, 4.2, 1] });
      for (let i = 0; i < 6; i += 1) pillar.add(ring(0.06, 5, 16), i % 2 ? danger : 0xffb84a, { at: [0, 0.4 + i * 0.7, 0], turn: [Math.PI / 2, 0, 0], size: 0.92, glow: 2.2 });
      return { block, pillar, features: [] };
    case 'glacier':
      for (const [x, h, w, t] of [[0, 3.6, 0.55, 0], [-0.4, 2.6, 0.42, 0.2], [0.42, 2.9, 0.42, -0.16]] as const) block.add(spike(5), [0x3a8fd0, 0xf0ffff], { at: [x, h / 2, 0], size: [w, h, w * 0.9], turn: [0, h, t], glow: 0.12 });
      block.add(box(), danger, { at: [0, 0.1, 0.45], size: [1.3, 0.14, 0.14], glow: 2 });
      block.add(spike(4), danger, { at: [0.12, 1, 0.42], size: [0.17, 1.6, 0.17], glow: 1.1 });
      pillar.add(rod(0.5, 0.95, 6), [0x3a8fd0, 0xe4fbff], { at: [0, 1.7, 0], size: [1, 3.4, 1] }).add(spike(6), 0xf4ffff, { at: [0, 4.3, 0], size: [0.5, 1.9, 0.5] });
      for (let i = 0; i < 5; i += 1) { const a = i * 1.257; pillar.add(spike(5), [danger, 0xffd0e8], { at: [Math.cos(a) * 0.72, 0.9, Math.sin(a) * 0.72], turn: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], size: [0.2, 1.9, 0.2], glow: 0.9 }); }
      return { block, pillar, features: ['ICE'] };
    default:
      for (const [x, h] of [[-0.42, 2.9], [0.02, 3.5], [0.44, 2.6]] as const) block.add(rod(0.3, 0.32, 6), [0x18141a, 0x6a5a68], { at: [x, h / 2, (x * 7) % 0.3], size: [1, h, 1] });
      // Blue dragon fire burns on what must not be touched: nothing else in this world is blue.
      for (let i = 0; i < 4; i += 1) block.add(spike(5), [danger, 0xe8ffff], { at: [(i - 1.5) * 0.32, 3.5 + (i % 2) * 0.3, 0], size: [0.2, 1.1 + (i % 2) * 0.5, 0.2], glow: 1.9 });
      block.add(box(), danger, { at: [0, 0.12, 0.4], size: [1.3, 0.16, 0.12], glow: 2 });
      pillar.add(rod(0.42, 0.95, 6, 3), [0x18141a, 0x7a6876], { at: [0, 2, 0], size: [1, 4, 1], rough: 0.05 });
      for (let i = 0; i < 6; i += 1) { const a = i * 1.047; pillar.add(spike(5), [danger, 0xe8ffff], { at: [Math.cos(a) * 0.42, 4.2, Math.sin(a) * 0.42], size: [0.3, 1.9, 0.3], glow: 1.8 }); pillar.add(spike(4), 0x8a7a88, { at: [Math.cos(a) * 0.85, 1.4, Math.sin(a) * 0.85], turn: [Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1], size: [0.16, 1.1, 0.16] }); }
      pillar.add(ring(0.07, 5, 18), danger, { at: [0, 0.25, 0], turn: [Math.PI / 2, 0, 0], size: 0.98, glow: 2 });
      return { block, pillar, features: [] };
  }
}

export interface Deck {
  group: T.Group;
  setLayout(layout: Layout): void;
  update(run: Run, t: number): void;
}

const m1 = new T.Matrix4();
const m2 = new T.Matrix4();
const back = new T.Vector3();
const pose = (f: Frame, x: number, y: number, out: T.Matrix4): T.Matrix4 => {
  out.makeBasis(f.r, f.u, back.copy(f.f).negate());
  out.setPosition(f.p.x + f.r.x * x + f.u.x * y, f.p.y + f.r.y * x + f.u.y * y, f.p.z + f.r.z * x + f.u.z * y);
  return out;
};
/** Turns and stretches a matrix in its own space. */
const twist = (m: T.Matrix4, z: number, sx = 1, sy = 1, sz = 1, y = 0): T.Matrix4 => m.multiply(m2.makeRotationZ(z)).multiply(m2.makeRotationY(y)).multiply(m2.makeScale(sx, sy, sz));

export function makeDeck(env: Env, road: Road): Deck {
  const group = new T.Group();
  const theme = env.theme;
  const material = deckMaterial(env);
  const start = -40;
  const pieces = Math.ceil((road.length + 180 - start) / PIECE);
  const f = frame();
  const chunks: { from: number; mesh: T.Mesh; index: T.BufferAttribute }[] = [];
  const S = STRIPS.length;
  for (let c = 0; c * CHUNK < pieces; c += 1) {
    const pos: number[] = [];
    const nor: number[] = [];
    const way: number[] = [];
    for (let i = 0; i <= CHUNK * SUB; i += 1) {
      const s = start + (c * CHUNK + i / SUB) * PIECE;
      road.at(s, f);
      for (const { a, b, part } of STRIPS) {
        const nx = -(b[1] - a[1]);
        const ny = b[0] - a[0];
        const l = Math.hypot(nx, ny);
        for (const [x, y] of [a, b]) {
          pos.push(f.p.x + f.r.x * x + f.u.x * y, f.p.y + f.r.y * x + f.u.y * y, f.p.z + f.r.z * x + f.u.z * y);
          nor.push((f.r.x * nx + f.u.x * ny) / l, (f.r.y * nx + f.u.y * ny) / l, (f.r.z * nx + f.u.z * ny) / l);
          way.push(x, s, part);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('way', new T.Float32BufferAttribute(way, 3));
    const index = new T.BufferAttribute(new Uint16Array(CHUNK * SUB * S * 6), 1).setUsage(T.DynamicDrawUsage);
    g.setIndex(index);
    g.computeBoundingSphere();
    const mesh = new T.Mesh(g, material);
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    chunks.push({ from: c * CHUNK, mesh, index });
  }

  // The rail: a tube along the whole course of which a run shows only its own stretches.
  const railMat = solid(env);
  const SIDES = 7;
  const railPos: number[] = [];
  const railNor: number[] = [];
  const railTint: number[] = [];
  const hue = new T.Color(theme.rail);
  for (let i = 0; i <= pieces * SUB; i += 1) {
    road.at(start + (i / SUB) * PIECE, f);
    for (let j = 0; j < SIDES; j += 1) {
      const a = (j / SIDES) * Math.PI * 2;
      const n = f.r.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.u, Math.sin(a));
      railPos.push(f.p.x + n.x * RAIL_R, f.p.y + n.y * RAIL_R, f.p.z + n.z * RAIL_R);
      railNor.push(n.x, n.y, n.z);
      railTint.push(hue.r, hue.g, hue.b, 1.6);
    }
  }
  const railGeo = new T.BufferGeometry();
  railGeo.setAttribute('position', new T.Float32BufferAttribute(railPos, 3));
  railGeo.setAttribute('normal', new T.Float32BufferAttribute(railNor, 3));
  railGeo.setAttribute('tint', new T.Float32BufferAttribute(railTint, 4));
  const rail = new T.Mesh(railGeo, railMat);
  rail.frustumCulled = false;
  group.add(rail);

  const { block, pillar, features } = thingsOf(env.course, theme.danger);
  const themed = solid(env, features);
  const two = solid(env, [], {}, T.DoubleSide);
  const blocks = new Pool(group, block.build(), themed, 110);
  const pillars = new Pool(group, pillar.build(), themed, 10);

  // The end of a wall: a post and arrows that point to the open side.
  const edge = new Shape().add(box(), theme.deck.pulse, { at: [0, 1.9, 0], size: [0.16, 3.8, 0.3], glow: 2.4 });
  for (let i = 0; i < 3; i += 1) edge.add(rod(1, 1, 3), theme.deck.pulse, { at: [0.55 + i * 0.52, 0.06, 0.2], turn: [0, Math.PI / 2, 0], size: [0.3, 0.05, 0.42], glow: 2.2 - i * 0.5 });
  const edges = new Pool(group, edge.build(), two, 14);

  // Something to jump over: two posts and three beams.
  const low = new Shape();
  for (const side of [-1, 1]) low.add(rod(0.26, 0.4, 8), [0x20222c, 0x8a90a4], { at: [side * (HALF - 0.1), 0.85, 0], size: [1, 1.7, 1] }).add(globe(8, 6), theme.danger, { at: [side * (HALF - 0.1), 1.82, 0], size: 0.34, glow: 2.2 });
  for (const y of [0.38, 0.82, HURDLE - 0.08]) low.add(rod(0.075, 0.075, 6), theme.danger, { at: [0, y, 0], turn: [0, 0, Math.PI / 2], size: [1, HALF * 2, 1], glow: 2.6 });
  for (let i = 0; i < 5; i += 1) low.add(rod(1, 1, 3), theme.danger, { at: [(i - 2) * 2, 0.6, 0.04], turn: [Math.PI / 2, 0, 0], size: [0.4, 0.06, 0.4], glow: 1.5 });
  const hurdles = new Pool(group, low.build(), two, 8);

  // The ends of the road at a hole, and a frame of light where one lands.
  const lip = new Shape().add(box(), [theme.deck.base, theme.deck.panel], { at: [0, -0.55, 0], size: [HALF * 1.72, 1.12, 0.36] }).add(box(), theme.danger, { at: [0, 0.03, 0], size: [HALF * 2.05, 0.1, 0.44], glow: 2.6 });
  for (let i = 0; i < 6; i += 1) lip.add(box(), i % 2 ? 0xffffff : theme.danger, { at: [(i - 2.5) * 1.8, 0.03, 1], turn: [0, 0.7, 0], size: [0.36, 0.03, 1.5], glow: 1.5 });
  const lips = new Pool(group, lip.build(), two, 8);
  const landing = new Shape().add(box(), [theme.deck.base, theme.deck.panel], { at: [0, -0.55, 0], size: [HALF * 1.72, 1.12, 0.36] }).add(box(), theme.deck.pulse, { at: [0, 0.03, 0], size: [HALF * 2.05, 0.1, 0.4], glow: 2.4 });
  const landings = new Pool(group, landing.build(), two, 8);

  // The blade on the rail and the hoop that carries it.
  const hoop = new Shape().add(ring(0.022, 5, 30), theme.danger, { size: 2.9, glow: 1.1 }).add(ring(0.035, 6, 30), [0x20222c, 0x7a8096], { size: 3.05 });
  const hoops = new Pool(group, hoop.build(), two, 14);
  const saw = new Shape().add(rod(1, 1, 18), [0x3a3e4c, 0xc8d0e0], { turn: [Math.PI / 2, 0, 0], size: [0.66, 0.1, 0.66] }).add(ring(0.09, 5, 20), theme.danger, { size: 0.68, glow: 2.4 }).add(rod(1, 1, 10), theme.danger, { turn: [Math.PI / 2, 0, 0], size: [0.2, 0.16, 0.2], glow: 2 });
  for (let i = 0; i < 10; i += 1) { const a = (i / 10) * Math.PI * 2; saw.add(spike(3), 0xf0f4ff, { at: [Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0], turn: [0, 0, a - Math.PI / 2 - 0.5], size: [0.17, 0.42, 0.05], glow: 0.35 }); }
  const saws = new Pool(group, saw.build(), two, 14);
  const arm = new Pool(group, new Shape().add(box(), [0x3a3e4c, 0xb0b8c8], { at: [0, 2.4, 0], size: [0.16, 1.4, 0.16] }).build(), two, 14);

  // Rings that hold the rail.
  const hold = new Shape().add(ring(0.028, 5, 22, Math.PI * 1.5), theme.rail, { size: 1.9, turn: [0, 0, Math.PI * 0.75 + Math.PI / 2 + Math.PI * 0.25], glow: 1 }).add(ring(0.025, 4, 22), 0xffffff, { size: 0.5, glow: 0.8 });
  const holds = new Pool(group, hold.build(), two, 22);

  // What one collects: a nazar bead, the blue glass eye.
  const bead = new Shape();
  for (const [r, c, z, g] of [[1, 0x1238d8, 0, 0.35], [0.7, 0xffffff, 0.05, 0.75], [0.46, 0x55c4ff, 0.09, 0.8], [0.22, 0x050a1e, 0.13, 0.4]] as const) bead.add(rod(1, 1, 18), c, { turn: [Math.PI / 2, 0, 0], size: [r * 0.46, 0.13 + z, r * 0.46], glow: g });
  bead.add(ring(0.12, 6, 20), 0xffd66b, { size: 0.47, glow: 1.2 }).add(ring(0.2, 5, 10), 0xffd66b, { at: [0, 0.58, 0], size: 0.1, glow: 1.2 });
  const beads = new Pool(group, bead.build(), two, 70);

  const pad = new Shape().add(box(), 0x101420, { at: [0, 0.03, 0], size: [3.3, 0.05, 4.6] });
  for (let i = 0; i < 3; i += 1) for (const side of [-1, 1]) pad.add(box(), theme.deck.pulse, { at: [side * 0.62, 0.08, 1.35 - i * 1.3], turn: [0, side * -0.62, 0], size: [1.65, 0.05, 0.36], glow: 2 + i * 0.6 });
  for (const side of [-1, 1]) pad.add(box(), theme.deck.pulse, { at: [side * 1.66, 0.2, 0], size: [0.1, 0.4, 4.6], glow: 1.6 });
  const pads = new Pool(group, pad.build(), two, 6);

  // The start and the finish.
  const gate = (a: number, b: number): Shape => {
    const g = new Shape();
    for (const side of [-1, 1]) g.add(box(), [theme.deck.base, theme.deck.panel], { at: [side * 6.6, 3.8, 0], size: [1.1, 9.4, 1.5] }).add(box(), a, { at: [side * 6, 3.8, 0.78], size: [0.14, 9, 0.06], glow: 2.4 }).add(box(), a, { at: [side * 7.2, 3.8, 0.78], size: [0.14, 9, 0.06], glow: 2.4 });
    g.add(box(), [theme.deck.base, theme.deck.panel], { at: [0, 8.8, 0], size: [15.4, 2.6, 1.7] });
    for (let i = 0; i < 24; i += 1) for (let k = 0; k < 3; k += 1) g.add(box(), (i + k) % 2 ? b : 0x0c0e18, { at: [(i - 11.5) * 0.58, 9.45 - k * 0.6, 0.88], size: [0.56, 0.58, 0.05], glow: (i + k) % 2 ? 1.5 : 0.1 });
    g.add(box(), a, { at: [0, 7.45, 0.6], size: [13, 0.16, 0.5], glow: 2.6 }).add(box(), a, { at: [0, 10.2, 0.6], size: [15.4, 0.16, 0.5], glow: 2.6 });
    for (let i = 0; i < 18; i += 1) for (let k = 0; k < 2; k += 1) g.add(box(), (i + k) % 2 ? b : 0x0c0e18, { at: [(i - 8.5) * 0.58, 0.02, k * 0.58], size: [0.58, 0.04, 0.58], glow: (i + k) % 2 ? 0.8 : 0.1 });
    return g;
  };
  for (const [s, g] of [[6, gate(theme.deck.line, 0xffffff)], [road.length, gate(theme.deck.pulse, 0xffffff)]] as const) {
    const mesh = new T.Mesh(g.build(), two);
    mesh.applyMatrix4(pose(road.at(s, f), 0, 0, new T.Matrix4()));
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }

  const pools = [blocks, pillars, edges, hurdles, lips, landings, hoops, saws, arm, holds, beads, pads];
  let layout: Layout | null = null;

  function setLayout(next: Layout): void {
    layout = next;
    const guarded = LEVELS[next.setup.level].guarded;
    const gone = (i: number): boolean => {
      const s = start + (i + 0.5) * PIECE;
      return next.rails.some(([a, b]) => s > a && s < b) || next.obstacles.some((o) => o.kind === 'gap' && s > o.s && s < o.end);
    };
    for (const { from, mesh, index } of chunks) {
      const a = index.array as Uint16Array;
      let n = 0;
      for (let i = 0; i < CHUNK; i += 1) {
        if (gone(from + i)) continue;
        for (let k = 0; k < SUB; k += 1) for (let j = 0; j < S; j += 1) {
          if (j >= FENCE && !guarded) continue;
          const o = ((i * SUB + k) * S + j) * 2;
          const p = o + S * 2;
          a[n] = o; a[n + 1] = o + 1; a[n + 2] = p; a[n + 3] = p; a[n + 4] = o + 1; a[n + 5] = p + 1;
          n += 6;
        }
      }
      mesh.geometry.setDrawRange(0, n);
      mesh.visible = n > 0;
      index.needsUpdate = true;
    }
    const idx: number[] = [];
    for (const [a, b] of next.rails) {
      const from = Math.round(((a - 6 - start) / PIECE) * SUB);
      const to = Math.round(((b + 4 - start) / PIECE) * SUB);
      for (let i = from; i < to; i += 1) for (let j = 0; j < SIDES; j += 1) {
        const o = i * SIDES + j;
        const p = i * SIDES + ((j + 1) % SIDES);
        idx.push(o, p, o + SIDES, o + SIDES, p, p + SIDES);
      }
    }
    railGeo.setIndex(idx);
  }

  function update(run: Run, t: number): void {
    if (run.layout !== layout) setLayout(run.layout);
    const l = run.layout;
    const lo = run.s - 26;
    const hi = run.s + SIGHT;
    for (const p of pools) p.begin();
    for (const c of chunks) {
      const a = start + c.from * PIECE;
      c.mesh.visible = c.mesh.geometry.drawRange.count > 0 && a < run.s + 820 && a + CHUNK * PIECE > run.s - 140;
    }
    for (const o of l.obstacles) {
      if ((o.kind === 'gap' ? o.end : o.s) < lo) continue;
      if (o.s > hi) break;
      road.at(o.s, f);
      if (o.kind === 'wall') {
        const e = wallEdge(o, run.time);
        const from = -o.side * (HALF + 0.1);
        const wide = Math.abs(e - from);
        const n = Math.max(1, Math.ceil(wide / 1.3));
        for (let i = 0; i < n; i += 1) {
          const x = from + ((e - from) * (i + 0.5)) / n;
          const k = ((i * 7 + Math.floor(o.s)) % 5) * 0.05;
          blocks.put(twist(pose(f, x, 0, m1), 0, wide / n / 1.3, 0.92 + k, 1));
        }
        edges.put(twist(pose(f, e, 0, m1), 0, o.side, 1, 1));
      } else if (o.kind === 'pillar') pillars.put(twist(pose(f, pillarAt(o, run.time), 0, m1), 0, o.half, 1, o.half, o.sway ? t * 1.6 : 0));
      else if (o.kind === 'hurdle') hurdles.put(pose(f, 0, 0, m1));
      else if (o.kind === 'gap') {
        lips.put(pose(f, 0, 0, m1));
        landings.put(pose(road.at(o.end, f), 0, 0, m1));
      } else {
        const a = -bladeAt(o, run.time, run.level.moving);
        hoops.put(pose(f, 0, 0, m1));
        pose(f, 0, 0, m1);
        arm.put(twist(m1, a));
        pose(f, 0, 0, m1).multiply(m2.makeRotationZ(a)).multiply(m2.makeTranslation(0, 1.36, 0)).multiply(m2.makeRotationZ(t * 9));
        saws.put(m1);
      }
    }
    for (const [a, b] of l.rails) {
      if (b < lo || a > hi) continue;
      lips.put(pose(road.at(a, f), 0, 0, m1));
      landings.put(pose(road.at(b, f), 0, 0, m1));
      for (let s = a + 10; s < b; s += 20) if (s > lo && s < hi) holds.put(pose(road.at(s, f), 0, 0, m1));
    }
    for (let i = 0; i < l.sparks.length; i += 1) {
      const p = l.sparks[i]!;
      if (p.s < run.s - 8 || run.taken[i]) continue;
      if (p.s > run.s + 190) break;
      road.at(p.s, f);
      if (l.rails.some(([a, b]) => p.s > a && p.s < b)) pose(f, Math.sin(p.x * LEAN) * 1.5, Math.cos(p.x * LEAN) * 1.5, m1);
      else pose(f, p.x, 1.05 + p.h + Math.sin(t * 3 + p.s) * 0.1, m1);
      beads.put(m1.multiply(m2.makeRotationY(Math.sin(t * 2.4 + p.s * 0.2) * 0.7)));
    }
    for (const p of l.pads) if (p.s > lo && p.s < hi) pads.put(pose(road.at(p.s, f), p.x, 0, m1));
    for (const p of pools) p.end();
  }
  return { group, setLayout, update };
}

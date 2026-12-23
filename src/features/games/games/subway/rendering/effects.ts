import * as T from 'three';

import { JETS } from '../skins.ts';
import { OUT, type Env } from './material.ts';

/*
 * What a rider leaves behind and stirs up: the ribbon of light behind the board, bursts of sparks, the shadow, the shield after a fall, and the
 * veil over the picture (edges, speed lines, flashes). The ribbon that always faces the camera follows an idea of the original "Subway Game"
 * (MIT, (c) 2026 avenoxai, see THIRD_PARTY.md).
 */
const POINTS = 44;

/** A ribbon of light through the last places of a board. */
export class Trail {
  readonly mesh: T.Mesh;
  private readonly at = new Float32Array(POINTS * 6);
  private readonly dir = new Float32Array(POINTS * 6);
  private readonly pos: T.BufferAttribute;
  private readonly tan: T.BufferAttribute;
  private filled = 0;
  private readonly boost = { value: 0 };
  private readonly last = new T.Vector3();

  constructor(env: Env, jet: string, width: number, faint = 1) {
    const g = new T.BufferGeometry();
    this.pos = new T.BufferAttribute(this.at, 3).setUsage(T.DynamicDrawUsage);
    this.tan = new T.BufferAttribute(this.dir, 3).setUsage(T.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('along', this.tan);
    const where: number[] = [];
    const index: number[] = [];
    for (let i = 0; i < POINTS; i += 1) {
      where.push(-1, i / (POINTS - 1), 1, i / (POINTS - 1));
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    }
    g.setAttribute('where', new T.Float32BufferAttribute(where, 2));
    g.setIndex(index);
    const light = (JETS[jet] ?? JETS.aqua!).trail;
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      uniforms: { ...env.uniforms, hue: { value: new T.Color(light[0] * faint, light[1] * faint, light[2] * faint) }, width: { value: width }, boost: this.boost },
      vertexShader: `attribute vec3 along;attribute vec2 where;uniform float width,boost;varying vec2 vW;
void main(){vW=where;vec3 side=normalize(cross(cameraPosition-position,along)+vec3(1e-5));
 float w=width*(1.+boost*1.2)*(1.-where.y*.8)*(1.+.12*sin(where.y*40.));
 gl_Position=projectionMatrix*viewMatrix*vec4(position+side*where.x*w,1.);}`,
      fragmentShader: `uniform vec3 hue;uniform float time,boost;varying vec2 vW;
void main(){float x=abs(vW.x);float core=smoothstep(.34,.0,x);float flare=(1.-x)*(1.-x);float k=pow(1.-vW.y,1.5);
 vec3 c=hue*(core*.16+flare*.1)+vec3(1.)*pow(core,3.)*(.2+boost*.5);c+=hue*pow(max(0.,sin(vW.y*30.+time*26.)),8.)*core*.2;
 gl_FragColor=vec4(c*k,1.);${OUT}}`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  reset(): void { this.filled = 0; }

  /** The board's tail is at `p` now and moves along `f`. */
  push(p: T.Vector3, f: T.Vector3, boost: number): void {
    const { at, dir } = this;
    if (this.filled === 0) {
      for (let i = 0; i < POINTS * 2; i += 1) { p.toArray(at, i * 3); f.toArray(dir, i * 3); }
      this.filled = 1;
      this.last.copy(p);
    } else if (this.last.distanceToSquared(p) > 0.3) {
      at.copyWithin(6, 0, POINTS * 6 - 6);
      dir.copyWithin(6, 0, POINTS * 6 - 6);
      this.last.copy(p);
    }
    for (let i = 0; i < 2; i += 1) { p.toArray(at, i * 3); f.toArray(dir, i * 3); }
    this.pos.needsUpdate = this.tan.needsUpdate = true;
    this.boost.value += (boost - this.boost.value) * 0.12;
  }
}

const GRAINS = 160;
/** Sparks that fly apart; the graphics chip moves them. */
export class Bursts {
  readonly mesh: T.Mesh;
  private readonly from: T.InstancedBufferAttribute;
  private readonly move: T.InstancedBufferAttribute;
  private readonly hue: T.InstancedBufferAttribute;
  private next = 0;
  private r = 11;
  constructor(private readonly env: Env) {
    const g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    this.from = new T.InstancedBufferAttribute(new Float32Array(GRAINS * 4).fill(-100), 4);
    this.move = new T.InstancedBufferAttribute(new Float32Array(GRAINS * 4), 4);
    this.hue = new T.InstancedBufferAttribute(new Float32Array(GRAINS * 3), 3);
    g.setAttribute('from', this.from);
    g.setAttribute('move', this.move);
    g.setAttribute('hue', this.hue);
    g.instanceCount = GRAINS;
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: env.uniforms,
      vertexShader: `attribute vec4 from,move;attribute vec3 hue;uniform float time;varying vec2 vQ;varying vec3 vH;
void main(){float a=(time-from.w)/move.w;vQ=position.xy;vH=hue*step(0.,a)*max(0.,1.-a);
 float t=time-from.w;vec3 v=move.xyz*exp(-t*2.2)-vec3(0.,5.*t,0.);vec3 p=from.xyz+move.xyz*(1.-exp(-t*2.2))/2.2-vec3(0.,2.5*t*t,0.);
 vec4 m=viewMatrix*vec4(p,1.);vec3 d=mat3(viewMatrix)*v;vec2 y=normalize(d.xy+vec2(1e-4));vec2 x=vec2(-y.y,y.x);
 float s=.055*step(0.,a)*step(a,1.);m.xy+=x*position.x*s+y*position.y*(s+length(d.xy)*.018*step(a,1.)*step(0.,a));
 gl_Position=projectionMatrix*m;}`,
      fragmentShader: `varying vec2 vQ;varying vec3 vH;void main(){float r=max(0.,1.-length(vQ));gl_FragColor=vec4(vH*(r+r*r*2.),1.);${OUT}}`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
  }
  private roll(): number { this.r = (this.r * 48271) % 2147483647; return this.r / 2147483647; }
  /** `n` sparks from `p`, thrown along `push` and to all sides with `wild`. */
  add(p: T.Vector3, push: T.Vector3, wild: number, n: number, hex: number, gain = 2, life = 0.7): void {
    const c = new T.Color(hex).multiplyScalar(gain);
    const now = this.env.uniforms.time!.value as number;
    const first = this.next;
    for (let i = 0; i < n; i += 1) {
      const k = this.next;
      this.next = (this.next + 1) % GRAINS;
      const a = this.roll() * 6.283;
      const y = this.roll() * 2 - 1;
      const r = Math.sqrt(1 - y * y) * wild * (0.4 + this.roll() * 0.6);
      this.from.setXYZW(k, p.x, p.y, p.z, now);
      this.move.setXYZW(k, push.x + Math.cos(a) * r, push.y + y * wild * 0.8 + wild * 0.3, push.z + Math.sin(a) * r, life * (0.5 + this.roll()));
      this.hue.setXYZ(k, c.r, c.g, c.b);
    }
    for (const x of [this.from, this.move, this.hue]) {
      if (first + n <= GRAINS) x.addUpdateRange(first * x.itemSize, n * x.itemSize);
      else x.clearUpdateRanges();
      x.needsUpdate = true;
    }
  }
}

/** The dark spot under a board. */
export function makeShadow(): T.Mesh {
  const m = new T.Mesh(new T.PlaneGeometry(1.5, 3.1).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { k: { value: 1 } }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 vU;void main(){vU=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float k;varying vec2 vU;void main(){float r=max(0.,1.-length(vU));gl_FragColor=vec4(0.,0.,.02,smoothstep(0.,.75,r)*.62*k);}',
  }));
  m.renderOrder = 1;
  return m;
}

/** The bubble around a rider that cannot be touched after a fall. */
export function makeShield(env: Env, hex: number): T.Mesh {
  const m = new T.Mesh(new T.SphereGeometry(1.5, 24, 16), new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ...env.uniforms, hue: { value: new T.Color(hex) }, k: { value: 1 } },
    vertexShader: 'varying vec3 vN,vV,vL;void main(){vec4 m=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vV=-m.xyz;vL=position;gl_Position=projectionMatrix*m;}',
    fragmentShader: `uniform vec3 hue;uniform float k,time;uniform sampler2D noise;varying vec3 vN,vV,vL;void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.8);
 float net=texture2D(noise,vec2(atan(vL.x,vL.z)*.32,vL.y*.32+time*.12)).g;gl_FragColor=vec4(hue*(f*.8+net*.4*(.06+f))*k,1.);${OUT}}`,
  }));
  m.renderOrder = 9;
  return m;
}

/** Drawn over the whole picture: darker corners, lines of speed, a flash of colour. */
export function makeVeil(env: Env): { mesh: T.Mesh; set(speed: number, flash: T.Color, amount: number, aspect: number, dark: number): void } {
  const u = { speed: { value: 0 }, flash: { value: new T.Color() }, amount: { value: 0 }, aspect: { value: 1 }, dark: { value: 0 } };
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: { ...env.uniforms, ...u },
    vertexShader: 'varying vec2 vU;void main(){vU=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `uniform float time,speed,amount,aspect,dark;uniform vec3 flash;uniform sampler2D noise;varying vec2 vU;
void main(){
 float r=length(vU*vec2(mix(.8,1.,aspect),1.));
 float edge=smoothstep(.75,1.55,r)*.5;
 float a=atan(vU.y+.06,vU.x);float l=texture2D(noise,vec2(a*1.6,floor(time*24.)*.137)).b;
 float line=step(.9,l)*smoothstep(.55,1.25,r)*speed*(l-.8)*2.4;
 vec3 c=mix(vec3(0.),vec3(1.),line/max(line+edge,.001));float al=max(edge,line);
 c=mix(c,flash,amount*step(.001,amount));al=max(al,amount*(.35+.65*smoothstep(.1,1.2,r)));
 c*=1.-dark;al=max(al,dark);
 gl_FragColor=vec4(c,al);
}`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;
  return {
    mesh,
    set: (speed, flash, amount, aspect, dark) => {
      u.speed.value = speed;
      u.flash.value.copy(flash);
      u.amount.value = amount;
      u.aspect.value = Math.min(1, aspect);
      u.dark.value = dark;
      mesh.visible = !env.plain || amount > 0.01 || dark > 0.01;
    },
  };
}

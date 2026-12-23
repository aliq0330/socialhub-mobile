import * as T from 'three';

import type { CourseId } from '../engine/rules.ts';
import { THEMES, type Theme } from './themes.ts';

/*
 * One light for a whole world, written as a small shader of our own: a key light, a sky and a ground light, a bright outline and air that has the
 * colour of the sky behind it. Every solid thing of a world shares it, with a few extras switched on by name (caustics, strata, windows, snow, lava...).
 */

/** Soft noise pictures made by code: r and a = clouds, g = the net of light on a sea floor (also cracks), b = grain. */
export function noiseTexture(size = 128): T.DataTexture {
  const px = new Uint8Array(size * size * 4);
  const hash = (x: number, y: number, k: number): number => {
    let h = Math.imul(x * 374761393 + y * 668265263 + k * 1274126177, 1103515245);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const value = (x: number, y: number, n: number, k: number): number => {
    const fx = (x / size) * n;
    const fy = (y / size) * n;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const u = (fx - ix) ** 2 * (3 - 2 * (fx - ix));
    const v = (fy - iy) ** 2 * (3 - 2 * (fy - iy));
    const g = (a: number, b: number): number => hash((ix + a) % n, (iy + b) % n, k);
    return (g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v;
  };
  const CELLS = 7;
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const o = (y * size + x) * 4;
    const fbm = (k: number): number => value(x, y, 4, k) * 0.5 + value(x, y, 8, k + 1) * 0.26 + value(x, y, 16, k + 2) * 0.15 + value(x, y, 32, k + 3) * 0.09;
    // Distance to the border between two cells: bright lines like light through water.
    const cx = (x / size) * CELLS;
    const cy = (y / size) * CELLS;
    let a = 9;
    let b = 9;
    for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) {
      const gx = Math.floor(cx) + i;
      const gy = Math.floor(cy) + j;
      const wx = (gx + CELLS) % CELLS;
      const wy = (gy + CELLS) % CELLS;
      const d = Math.hypot(gx + hash(wx, wy, 90) - cx, gy + hash(wx, wy, 91) - cy);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    px[o] = fbm(1) * 255;
    px[o + 1] = Math.max(0, 1 - (b - a) * 2.6) ** 2 * 255;
    px[o + 2] = hash(x, y, 50) * 255;
    px[o + 3] = fbm(20) * 255;
  }
  const t = new T.DataTexture(px, size, size, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export type Uniforms = Record<string, { value: unknown }>;
/** What every shader of a world shares; one object, so one change reaches all of them. */
export interface Env {
  course: CourseId;
  theme: Theme;
  uniforms: Uniforms;
  plain: boolean;
  time(t: number): void;
  dispose(): void;
}

const lit = (hex: number, gain = 1): T.Color => new T.Color(hex).multiplyScalar(gain);

export function makeEnv(course: CourseId, plain: boolean): Env {
  const theme = THEMES[course];
  const noise = noiseTexture();
  const uniforms: Uniforms = {
    time: { value: 0 },
    noise: { value: noise },
    skyTop: { value: lit(theme.sky.top) },
    skyMid: { value: lit(theme.sky.mid) },
    skyLow: { value: lit(theme.sky.low) },
    skyDeep: { value: lit(theme.sky.deep) },
    sunDir: { value: new T.Vector3(...theme.sun.dir).normalize() },
    sunTint: { value: lit(theme.sun.color, theme.sun.gain) },
    upLight: { value: lit(theme.ambient.sky, theme.ambient.gain) },
    downLight: { value: lit(theme.ambient.ground, theme.ambient.gain) },
    rimTint: { value: lit(theme.rim.color, theme.rim.gain) },
    fogK: { value: theme.fog },
    viewH: { value: 800 },
  };
  return { course, theme, uniforms, plain, time: (t) => { uniforms.time!.value = t; }, dispose: () => noise.dispose() };
}

/** The sky and the air, for every shader. */
export const AIR = `
uniform float time,fogK;uniform sampler2D noise;
uniform vec3 skyTop,skyMid,skyLow,skyDeep,sunDir,sunTint,upLight,downLight,rimTint;
vec3 skyBase(vec3 d){
 vec3 c=mix(skyLow,skyMid,smoothstep(0.,.3,d.y));
 c=mix(c,skyTop,smoothstep(.16,.86,d.y));
 c=mix(c,skyDeep,smoothstep(.02,-.4,d.y));
 float s=max(dot(d,sunDir),0.);
 return c+sunTint*(.1*pow(s,3.)+.2*pow(s,22.));
}
vec3 inAir(vec3 c,vec3 p){
 vec3 v=p-cameraPosition;float l=length(v);
 float f=1.-exp(-pow(l*fogK,1.55));
 return mix(c,skyBase(normalize(vec3(v.x,v.y*.55,v.z))),f);
}`;
export const OUT = `
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
`;

export type Feature =
  | 'CAUSTICS' | 'STRATA' | 'WINDOWS' | 'SNOW' | 'LAVA' | 'RIVER' | 'ICE' | 'SAND'
  /** Moves: weeds in a current, a jellyfish's bell, things that fly in circles (attribute `orbit`). */
  | 'SWAY' | 'PULSE' | 'ORBIT'
  /** Edges of the shape stay sharp without their own corners. */
  | 'FACETS'
  /** Seen through. */
  | 'GLASS';

/** The material of the solid things of a world. `tint` (attribute): colour and, in its fourth number, how much it glows by itself. */
export function solid(env: Env, features: readonly Feature[] = [], extra: Uniforms = {}, side: T.Side = T.FrontSide): T.ShaderMaterial {
  const has = (f: Feature): boolean => features.includes(f);
  const defines: Record<string, string> = {};
  for (const f of features) defines[f] = '';
  if (env.plain) defines.PLAIN = '';
  return new T.ShaderMaterial({
    defines,
    side,
    transparent: has('GLASS'),
    depthWrite: !has('GLASS'),
    uniforms: { ...env.uniforms, ...extra },
    vertexShader: `
attribute vec4 tint;
#ifdef ORBIT
attribute vec4 orbit;
#endif
uniform float time;
varying vec3 vP,vN;varying vec4 vC;varying vec3 vL;
void main(){
 vec3 p=position,n=normal;vC=tint;vL=position;
 #ifdef USE_INSTANCING
 vec3 home=instanceMatrix[3].xyz;
 #else
 vec3 home=vec3(0.);
 #endif
 #ifdef USE_INSTANCING_COLOR
 vC.rgb*=instanceColor;
 #endif
 #ifdef PULSE
 float beat=sin(time*2.1+home.x+home.z);
 p.xz*=1.+.16*beat*smoothstep(-.1,-1.,p.y);p.y+=.35*beat*step(p.y,-.1)*.4;
 #endif
 #ifdef ORBIT
 float a=orbit.z+time*orbit.w;float ca=cos(a),sa=sin(a);
 p.z+=orbit.x;
 #ifdef SWAY
 p.x+=sin(time*9.+orbit.z*7.)*abs(position.x)*.2+sin(time*7.+position.z*2.+orbit.z*9.)*.12*step(.0,-position.z);
 #endif
 p.xz=vec2(p.x*ca+p.z*sa,-p.x*sa+p.z*ca);n.xz=vec2(n.x*ca+n.z*sa,-n.x*sa+n.z*ca);
 p.y+=orbit.y+sin(time*.7+orbit.z*5.)*.6;
 #endif
 vec4 w=vec4(p,1.);
 #ifdef USE_INSTANCING
 w=instanceMatrix*w;n=mat3(instanceMatrix)*n;
 #endif
 w=modelMatrix*w;
 #if defined(SWAY) && !defined(ORBIT)
 float k=position.y*position.y*.018;
 w.x+=sin(time*1.1+home.x*.4+position.y*.5)*k;w.z+=cos(time*.9+home.z*.4+position.y*.4)*k;
 #endif
 vP=w.xyz;vN=mat3(modelMatrix)*n;
 gl_Position=projectionMatrix*viewMatrix*w;
}`,
    fragmentShader: `${AIR}
varying vec3 vP,vN;varying vec4 vC;varying vec3 vL;
void main(){
 #ifdef FACETS
 vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));
 #else
 vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;
 #endif
 vec3 v=normalize(cameraPosition-vP);
 float up=smoothstep(.35,.8,abs(n.y));
 float grain=mix(texture2D(noise,vec2(vP.x+vP.z*.7,vP.y*1.6)*.045).r,texture2D(noise,vP.xz*.05).r,up);
 #ifndef PLAIN
 grain=mix(grain,mix(texture2D(noise,vec2(vP.x-vP.z*.6,vP.y)*.31).a,texture2D(noise,vP.zx*.27).a,up),.45);
 #endif
 vec3 c=vC.rgb*(.55+.9*grain);
 float glow=vC.a;
 #ifdef STRATA
 float band=vP.y*.12+grain*.9+texture2D(noise,vP.xz*.006).r*1.6;
 vec3 layer=mix(vec3(1.12,.84,.72),vec3(.74,.52,.5),smoothstep(.25,.75,fract(band)));
 layer=mix(layer,vec3(1.35,1.16,.94),smoothstep(.8,.9,fract(band*.37))*.8);
 c*=mix(layer,vec3(1.05,.98,.9),up*.75);
 #endif
 #ifdef SAND
 c*=.9+.2*sin(vP.x*.9+vP.z*.5+grain*9.)*up;
 #endif
 float key=dot(n,sunDir);
 #ifdef ICE
 float through=pow(max(dot(-v,normalize(sunDir+n*.5)),0.),3.);
 key=key*.6+.4;
 #endif
 #ifdef SNOW
 float cap=smoothstep(.32,.62,n.y+grain*.3-.12);
 c=mix(c,vec3(.7,.82,.95),cap);
 #endif
 vec3 light=sunTint*max(key*.86+.14,0.)+mix(downLight,upLight,n.y*.5+.5);
 #ifdef CAUSTICS
 float net=texture2D(noise,vP.xz*.021+vec2(time*.013,time*.009)).g*texture2D(noise,vP.zx*.017-vec2(time*.011,-time*.008)).g;
 light+=sunTint*net*3.2*smoothstep(-.1,.7,n.y);
 #endif
 vec3 o=c*light;
 float edge=pow(1.-max(dot(n,v),0.),3.);
 o+=rimTint*edge*(.35+.65*max(n.y*.5+.5,0.));
 #ifdef ICE
 o+=vC.rgb*(through*1.3+edge*.5)+sunTint*pow(max(dot(reflect(-v,n),sunDir),0.),40.)*.8;
 #endif
 #ifdef WINDOWS
 if(abs(n.y)<.4){
  vec2 q=vec2(dot(vP.xz,abs(n.x)>abs(n.z)?vec2(0.,1.):vec2(1.,0.)),vP.y)*vec2(.42,.36);
  vec2 cell=floor(q),in1=fract(q);
  float r=texture2D(noise,(cell+.5)/128.).b;
  float on=step(.56,r)*smoothstep(.12,.2,in1.x)*smoothstep(.88,.8,in1.x)*smoothstep(.2,.3,in1.y)*smoothstep(.85,.75,in1.y);
  float far=smoothstep(260.,620.,distance(vP,cameraPosition));
  vec3 lamp=mix(vec3(1.5,.86,.38),r>.86?vec3(.35,1.1,1.6):vec3(1.7,1.2,.7),step(.72,r));
  o+=lamp*mix(on,.17,far)*(1.-glow)*(.45+.55*fract(r*37.));
 }
 #endif
 #ifdef LAVA
 {
  vec2 flow=vP.xz*.02;float s1=texture2D(noise,flow+vec2(0.,time*.012)).r,s2=texture2D(noise,flow*2.3-vec2(time*.02,time*.01)).a;
  float hot=smoothstep(.42,.86,s1*.62+s2*.5+glow*.12);
  vec3 melt=mix(vec3(.3,.02,.004),mix(vec3(1.05,.13,.005),vec3(1.7,.62,.07),smoothstep(.62,1.05,hot)),hot);
  o=mix(o,melt,smoothstep(.15,.6,glow));
  o+=vec3(1.7,.3,.03)*pow(texture2D(noise,vP.xz*.03+vP.y*.02).g,3.)*smoothstep(.02,.16,glow)*.8;
 }
 #elif defined(RIVER)
 {
  vec3 rn=normalize(vec3(texture2D(noise,vP.xz*.03+vec2(time*.02,0.)).r-.5,2.2,texture2D(noise,vP.zx*.04+vec2(0.,time*.03)).a-.5));
  vec3 rr=reflect(-v,rn);rr.y=abs(rr.y);
  vec3 water=skyBase(rr)*.75+vC.rgb*.18+sunTint*pow(max(dot(rr,sunDir),0.),90.)*1.1;
  o=mix(o,water,smoothstep(.3,.6,glow));
 }
 #else
 o=mix(o,vC.rgb*(.85+glow*.42),min(glow,1.));
 #endif
 o=inAir(o,vP);
 float alpha=1.;
 #ifdef GLASS
 alpha=clamp(.3+edge*.7+glow*.3,0.,1.);
 #endif
 gl_FragColor=vec4(o,alpha);
 ${OUT}
}`,
  });
}

/** The dome of the sky with its clouds, stars, northern lights or the surface of the sea. Drawn around the camera. */
export function makeSky(env: Env): T.Mesh {
  const paint: Record<CourseId, string> = {
    reef: `
 float up=smoothstep(.12,.75,d.y);vec2 q=d.xz/max(d.y+.12,.12);
 float w=texture2D(noise,q*.16+time*.008).g*.6+texture2D(noise,q*.23-time*.011).g*.6;
 c+=vec3(.75,1.2,1.1)*w*w*up*1.1;
 float ray=texture2D(noise,vec2(atan(d.x,-d.z)*1.1+time*.004,.3)).r*texture2D(noise,vec2(atan(d.x,-d.z)*2.3-time*.006,.7)).a;
 c+=vec3(.35,.8,.78)*smoothstep(.2,.42,ray)*smoothstep(-.25,.45,d.y)*.5;`,
    canyon: `
 vec2 q=d.xz/(d.y+.16);
 float k=texture2D(noise,vec2(q.x*.05+time*.0008,q.y*.16)).r*.6+texture2D(noise,vec2(q.x*.12,q.y*.31)).a*.4;
 k=smoothstep(.47,.7,k)*smoothstep(.03,.2,d.y)*smoothstep(1.,.45,d.y);
 c=mix(c,vec3(1.35,.62,.42)+sunTint*.28*pow(s,5.),k*.62);
 c+=sunTint*(smoothstep(.9982,.9992,s)*5.+pow(s,240.)*1.4);`,
    bosphorus: `
 vec2 q=d.xz/(d.y+.2);
 float k=texture2D(noise,q*.07+time*.0016).r*.6+texture2D(noise,q*.19).a*.4;
 k=smoothstep(.45,.72,k)*smoothstep(.0,.2,d.y);
 c=mix(c,vec3(.34,.16,.5)+vec3(.5,.55,.9)*pow(s,6.),k*.7);
 float star=texture2D(noise,q*1.3).b;c+=vec3(.9,.95,1.2)*smoothstep(.994,1.,star)*(1.-k)*smoothstep(.12,.4,d.y);
 float moon=smoothstep(.9965,.997,s);float crater=texture2D(noise,d.xy*7.).r;
 c=mix(c,vec3(1.5,1.6,1.9)*(.7+.5*crater),moon)+vec3(.35,.4,.7)*pow(s,90.);`,
    glacier: `
 vec2 q=d.xz/(d.y+.22);
 float star=texture2D(noise,q*1.1).b;c+=vec3(1.)*smoothstep(.988,1.,star)*smoothstep(.1,.45,d.y);
 for(int i=0;i<3;i++){
  float fi=float(i);float e=q.y+(texture2D(noise,vec2(q.x*.05+fi*.37,time*.0035)).r-.5)*3.4+1.15+fi*.95;
  float curtain=smoothstep(-.02,.16,e)*exp(-max(e,0.)*(2.1-fi*.35));
  float ray=texture2D(noise,vec2(q.x*.42+e*.08+fi*.2,time*.01+fi*.3)).a*.7+texture2D(noise,vec2(q.x*1.5,fi*.4)).r*.5;
  vec3 hue=mix(vec3(.05,1.15,.5),vec3(.6,.12,1.2),smoothstep(.15,1.,e));
  c+=hue*curtain*(.12+1.9*pow(ray,2.4))*smoothstep(.03,.2,d.y);
 }`,
    volcano: `
 vec2 q=d.xz/(d.y+.24);
 float k=texture2D(noise,q*.1+vec2(time*.004,time*.002)).r*.55+texture2D(noise,q*.26-vec2(0.,time*.007)).a*.45;
 float smoke=smoothstep(.36,.66,k)*smoothstep(-.02,.14,d.y);
 c=mix(c,mix(vec3(.05,.03,.045),vec3(.85,.2,.06),smoothstep(.62,.4,k)*smoothstep(.7,.05,d.y)),smoke*.85);
 float flash=step(.985,fract(sin(floor(time*7.)*12.9898)*43758.5453));
 c+=vec3(.6,.42,.8)*flash*smoothstep(.45,.6,texture2D(noise,q*.09+floor(time)*.37).r)*smoothstep(.05,.3,d.y);`,
  };
  const mesh = new T.Mesh(
    new T.SphereGeometry(1, 24, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: env.uniforms,
      vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
      fragmentShader: `${AIR}varying vec3 vD;void main(){vec3 d=normalize(vD);vec3 c=skyBase(d);float s=max(dot(d,sunDir),0.);${paint[env.course]}gl_FragColor=vec4(c,1.);${OUT}}`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

/** Soft lights in the air (lamps, crystals, lava): one drawing for all of them. */
export class Glows {
  private readonly at: number[] = [];
  private readonly color: number[] = [];
  add(p: T.Vector3 | readonly [number, number, number], hex: number, size: number, gain = 1): void {
    if (p instanceof T.Vector3) this.at.push(p.x, p.y, p.z, size);
    else this.at.push(p[0], p[1], p[2], size);
    const c = lit(hex, gain);
    this.color.push(c.r, c.g, c.b);
  }
  mesh(env: Env): T.Points {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.at.filter((_, i) => i % 4 !== 3), 3));
    g.setAttribute('size', new T.Float32BufferAttribute(this.at.filter((_, i) => i % 4 === 3), 1));
    g.setAttribute('hue', new T.Float32BufferAttribute(this.color, 3));
    const points = new T.Points(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: env.uniforms,
      vertexShader: `attribute float size;attribute vec3 hue;uniform float viewH,time,fogK;varying vec3 vH;
void main(){vec4 m=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;float l=length(m.xyz);
 gl_PointSize=min(size*viewH*projectionMatrix[1][1]*.5/max(l,1.),viewH*.42);
 vH=hue*exp(-pow(l*fogK*.8,1.5))*(.86+.14*sin(time*2.3+position.x*3.+position.z));}`,
      fragmentShader: `varying vec3 vH;void main(){float r=length(gl_PointCoord-.5)*2.;float a=max(0.,1.-r);gl_FragColor=vec4(vH*(a*a*.36+pow(a,7.)*.9),1.);${OUT}}`,
    }));
    points.frustumCulled = false;
    points.renderOrder = 6;
    return points;
  }
}

/** Beams of light: from the surface of the sea, from searchlights, through dust. `at` = foot, `top` = where it comes from. */
export function makeShafts(env: Env, beams: readonly { at: T.Vector3; top: T.Vector3; width: number }[], hex: number, gain: number): T.Mesh {
  const pos: number[] = [];
  const axis: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (const b of beams) {
    const o = pos.length / 3;
    const d = b.top.clone().sub(b.at);
    for (const [e, v] of [[-1, 0], [1, 0], [-1, 1], [1, 1]] as const) {
      const p = v ? b.top : b.at;
      pos.push(p.x, p.y, p.z);
      axis.push(d.x, d.y, d.z);
      uv.push(e, v, b.width);
    }
    index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('axis', new T.Float32BufferAttribute(axis, 3));
  g.setAttribute('where', new T.Float32BufferAttribute(uv, 3));
  g.setIndex(index);
  const m = new T.Mesh(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { ...env.uniforms, hue: { value: lit(hex, gain) } },
    vertexShader: `attribute vec3 axis,where;uniform float time;varying vec3 vW;varying float vA;
void main(){vec3 side=normalize(cross(normalize(axis),cameraPosition-position));
 vec3 p=position+side*where.x*where.z*(1.-.45*where.y);vW=where;
 float l=distance(cameraPosition,position);vA=smoothstep(14.,60.,l)*exp(-l*.0032)*(.7+.3*sin(time*.5+position.x));
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform vec3 hue;varying vec3 vW;varying float vA;void main(){float x=1.-abs(vW.x);gl_FragColor=vec4(hue*x*x*vA*smoothstep(0.,.25,vW.y),1.);${OUT}}`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 5;
  return m;
}

/** What floats in the air, in a box that repeats around the camera; it draws out into streaks when the rider is fast. */
export function makeAirborne(env: Env, count: number): { mesh: T.Mesh; update(flow: T.Vector3): void } {
  const kind = {
    bubbles: { move: [0.2, 1.9, 0.1], size: 0.07, tint: 0xbff8ff, gain: 0.8, round: 1, long: 0.004 },
    dust: { move: [1.6, 0.25, 0.8], size: 0.045, tint: 0xffd9a0, gain: 0.8, round: 1, long: 0.012 },
    rain: { move: [1.5, -26, 1], size: 0.012, tint: 0x9fb8ff, gain: 0.7, round: 0, long: 0.034 },
    snow: { move: [1.4, -2.4, 0.9], size: 0.06, tint: 0xffffff, gain: 1, round: 1, long: 0.008 },
    embers: { move: [0.9, 3.4, 0.5], size: 0.045, tint: 0xff8a2a, gain: 3, round: 1, long: 0.012 },
  }[env.theme.air];
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  const seed = new Float32Array(count * 4);
  let r = 7;
  for (let i = 0; i < seed.length; i += 1) { r = (r * 48271) % 2147483647; seed[i] = r / 2147483647; }
  g.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4));
  g.instanceCount = count;
  const flow = { value: new T.Vector3() };
  const mesh = new T.Mesh(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { ...env.uniforms, flow, move: { value: new T.Vector3(...kind.move) }, hue: { value: lit(kind.tint, kind.gain) }, look: { value: new T.Vector3(kind.size, kind.long, kind.round) } },
    vertexShader: `attribute vec4 seed;uniform vec3 flow,move,look;uniform float time;varying vec2 vQ;varying float vA;
void main(){
 vec3 b=vec3(46.,30.,46.);
 vec3 p=mod(seed.xyz*b*7.+move*time*(.6+seed.w)+vec3(sin(time*.8+seed.x*40.),0.,cos(time*.7+seed.y*40.))*.5-cameraPosition,b)-b*.5;
 float l=length(p);
 vec3 run=move-flow;vec3 dir=run*look.y;float len=length(dir);
 vec3 view=normalize(p);vec3 side=normalize(cross(view,len>.0001?dir:vec3(0.,1.,0.))+vec3(1e-5));vec3 up=len>.0001?normalize(dir):vec3(0.,1.,0.);
 float s=look.x*(.45+seed.w);
 vec3 w=cameraPosition+p+side*position.x*s+up*position.y*(s+len*.5);
 vQ=position.xy;vA=smoothstep(1.6,4.5,l)*smoothstep(22.,13.,l)*(.3+.7*seed.w);
 gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
}`,
    fragmentShader: `uniform vec3 hue,look;varying vec2 vQ;varying float vA;void main(){float r=length(vQ);float a=mix(1.-abs(vQ.y),max(0.,1.-r),look.z);gl_FragColor=vec4(hue*a*vA,1.);${OUT}}`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return { mesh, update: (f) => { flow.value.copy(f); } };
}

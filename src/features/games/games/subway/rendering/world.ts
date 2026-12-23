import * as THREE from 'three';

// Pelagos. The upper city was quarried out of an endless fall of water.
// Everything is built once. The world contains no prerecorded plates.
/*
 * The sky, the endless well of water, the aqueduct towers, floating shrines, cloud decks and spray of the "Subway Game"
 * (MIT, (c) 2026 avenoxai, see docs/SUBWAY-GAME.md). Built once from seeded random numbers; no prerecorded plates, no files.
 */
type Num3 = [number, number, number];
type Num4 = [number, number, number, number];
export interface World {
  /** Per frame: the clock drives clouds, spray and floating islands. */
  update(t: number): void;
  /** What an old phone can do without. */
  extras: THREE.Object3D[];
}
export function makeWorld(scene: THREE.Scene): World {
  const TAU = Math.PI * 2,
    sin = Math.sin,
    cos = Math.cos;
  let seed = 0x16341;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const rand = (a: number, b: number): number => a + random() * (b - a);
  scene.fog = new THREE.FogExp2(0x79b7b7, 0.00235);
  const time = { value: 0 },
    skyDir = new THREE.Vector3(-400, 320, -600).normalize();
  const noise = makeNoise(random);
  const uniforms = { clock: time, clouds: { value: noise }, sun: { value: skyDir } };
  const common = `
    uniform float clock;
    uniform sampler2D clouds;
    uniform vec3 sun;
    const vec3 horizon = vec3(.191,.474,.474);
    const vec3 abyss = vec3(.014,.075,.12);
    float sq(float f){ return f*f; }
    // Atmospheric perspective follows the eyeline into the well.
    vec3 atmosphere(vec3 d) {
      float s = max(0., dot(d,sun));
      vec3 haze = mix(abyss, horizon, smoothstep(-.95,.04,d.y));
      haze += vec3(.31,.18,.09)*smoothstep(-.25,.15,d.y);
      return haze + vec3(.37,.125,.036)*pow(s,4.);
    }
  `;
  const output = `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  `;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1, 36, 20),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position,1.)).xyww;
        }`,
      fragmentShader:
        common +
        `
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float y = d.y, s = max(dot(d,sun),0.);
          vec3 c = atmosphere(d);
          if(y > -0.14) {
            float sky = smoothstep(-.03,.64,y+.036);
            c = mix(c, mix(vec3(.054,.33,.424),vec3(.008,.053,.169),sky),sky);
            // Light spilling through the high haze.
            c += vec3(.58,.21,.044) * pow(s,7.) * (.65+.35*sky) * smoothstep(-.14,.03,y);
            c += vec3(.76,.36,.11) * pow(s,58.);
            float a = length(d-sun);
            float sunDisc = 1.-smoothstep(.126,.1276,a);
            c = mix(c, vec3(2.75,2.17,1.1),sunDisc);
            c += vec3(.75,.43,.13) * (1.-smoothstep(.0002,.0018,abs(a-.159)));
            c += vec3(.42,.24,.08) * (1.-smoothstep(.0002,.0013,abs(a-.163)));
            // Broad billows and a thinner wind-sheared upper layer.
            vec2 p = normalize(d.xz+.00001)*(1.02 - .96 * y);
            p += vec2(.0016,.00045)*clock + .000056*cameraPosition.xz;
            float h = texture2D(clouds,p).r;
            float h2 = texture2D(clouds,p + normalize(p)*.015).r;
            float m = h - .26*smoothstep(.18,.6,y);
            float edge = smoothstep(.425,.592,m);
            float body = smoothstep(.57,.84,m);
            vec3 tint = mix(vec3(.67,.832,.756),vec3(1.54,.87,.47),smoothstep(.17,1.,s));
            vec3 shade = mix(vec3(.125,.383,.445),vec3(.715,.386,.26),s);
            vec3 cloud = mix(tint,shade,clamp(body*.91 + (h2-h)*2.4 + .25,.0,1.));
            c = mix(c,cloud,edge*smoothstep(-.02,.14,y)*.90);
            vec2 w = d.xz/(.18+max(y,0.)) * vec2(.19,.49) + vec2(clock*.003,.24);
            float curl = texture2D(clouds,w).r;
            c = mix(c,tint,.28*smoothstep(.23,.7,y)*smoothstep(.45,.92,curl));
          }
          gl_FragColor = vec4(c,1.);
          ` +
        output +
        `
        }`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = 25;
  scene.add(sky);

  // Vertex-coloured stone, brass, and luminous inlay share a single opaque batch.
  const architecture = batch(),
    water = batch(),
    islands = batch();
  const palette = {
    blue: 0x0c3246,
    body: 0x135269,
    brass: 0xd7954c,
    copper: 0x946943,
    core: 0x061930,
    lit: 0xffcb74,
    jade: 0x83e3ca,
    tile: 0x84a59d,
    rock: 0x29495b,
    rim: 0xefcc88,
  };
  type PaletteKey = keyof typeof palette;
  const pigment = {} as Record<PaletteKey, THREE.Color>;
  for (const k of Object.keys(palette) as PaletteKey[]) pigment[k] = new THREE.Color(palette[k]);
  function ink(k: PaletteKey, light = 1): Num3 {
    const c = pigment[k];
    return [c.r * light, c.g * light, c.b * light];
  }
  function lit(key: PaletteKey, nx: number, ny: number, nz: number, k = 1): Num3 {
    const c = pigment[key];
    if (key === 'lit' || key === 'jade') return ink(key, 1.74 * k);
    const f = Math.max(0, nx * skyDir.x + ny * skyDir.y + nz * skyDir.z);
    return [c.r * (0.24 + f * 1.7) * k, c.g * (0.4 + f * 1.27) * k, c.b * (0.58 + f * 0.86) * k];
  }
  // A fluted shaft is assembled from sloping lathed rings and raised inset panels.
  function builder(buf: Buf, x: number, z: number, n: number, phase: number) {
    const step = TAU / n;
    function point(a: number, r: number, y: number): Num3 {
      return [x + cos(a) * r, y, z + sin(a) * r];
    }
    function band(y: number, h: number, r: number, R: number, key: PaletteKey, base = 1): void {
      const slope = Math.atan2(r - R, h),
        v = sin(slope),
        g = cos(slope);
      for (let i = 0; i < n; i++) {
        const a = i * step + phase,
          b = a + step,
          c = a + step * 0.5;
        const color = lit(key, cos(c) * g, v, sin(c) * g, base);
        buf.quad(point(a, r, y), point(a, R, y + h), point(b, R, y + h), point(b, r, y), color);
      }
    }
    function rib(i: number, y: number, h: number, r: number, width: number, depth: number, key: PaletteKey, k = 1): void {
      const a = phase + i * step + step * 0.5,
        sx = cos(a),
        sz = sin(a);
      const p = (u: number, v: number, d: number): Num3 => [x + sx * (r + d) - sz * u, y + v, z + sz * (r + d) + sx * u];
      const w = width * 0.5;
      const l = p(-w, 0, depth),
        L = p(-w, h, depth),
        R = p(w, h, depth),
        q = p(w, 0, depth);
      buf.quad(l, L, R, q, lit(key, sx, 0, sz, k));
      if (depth > 0.03) {
        buf.quad(p(-w, 0, 0), p(-w, h, 0), L, l, lit(key, sz, 0, -sx, k));
        buf.quad(q, R, p(w, h, 0), p(w, 0, 0), lit(key, -sz, 0, sx, k));
        buf.quad(L, p(-w, h, 0), p(w, h, 0), R, lit(key, 0, 1, 0, k));
      }
    }
    function spill(i: number, y: number, radius: number, width: number): void {
      const a = phase + (i + 0.5) * step;
      const p = (u: number, v: number): Num3 =>
        point(
          a + (u * width) / (radius + v * radius * 0.32),
          radius + Math.pow(v, 0.42) * radius * 0.36,
          y - v * 740,
        );
      for (let j = 0; j < 14; j++) {
        let t = (j / 14) ** 2,
          t2 = ((j + 1) / 14) ** 2;
        water.quad(
          p(-0.5, t),
          p(0.5, t),
          p(0.5, t2),
          p(-0.5, t2),
          [0.85 * width, 0, 0],
          [0, t, 1, t, 1, t2, 0, t2],
        );
      }
    }
    return { point, band, rib, spill };
  }

  function aqueduct(a: number, d: number, r: number, y: number, major: boolean): void {
    const x = cos(a) * d,
      z = sin(a) * d;
    const n = major ? 16 : 10;
    const { band, rib, spill } = builder(architecture, x, z, n, a + 0.06);
    const width = 2 * r * sin(Math.PI / n);
    const base = -820;
    const span = y - base;
    const face = r * cos(Math.PI / n);
    band(base, span, r, r, 'core');
    for (let i = 0; i < n; i++) {
      const h = y + rand(0.05, 0.56) * r;
      rib(i, base, h - base, face - 0.02, width * rand(0.6, 0.84), r * 0.085, 'body', rand(0.72, 1.14));
      if (major) {
        rib(i, base, span, face + r * 0.087, width * 0.24, 0, 'core');
        const incise = ((i % 3) + 2) * 3.81;
        for (let j = 0; j < 5; j++) {
          const baseY = y - r * (0.82 + incise * 2.3 - (j + 1) * 5.07);
          if (baseY > y - r * 2.8) break;
          rib(i, baseY, r * 0.62, face + r * 0.093, width * 0.071, 0, 'brass');
          rib(i, baseY + r * 0.16, r * 0.05, face + r * 0.116, width * 0.103, 0, 'lit', 0.58);
        }
        rib(i, y - r * rand(0.3, 2.1), r * 1.31, face + r * 0.102, width * 0.095, 0, 'brass');
        if (i % 2 === 0) {
          const lightY = y - r * rand(1.6, 4.4);
          rib(i, lightY, r * 0.73, face + r * 0.111, width * 0.062, 0, 'lit', 0.52);
        }
      }
    }
    band(y - 0.2 * r, 0.26 * r, r * 1.06, r * 1.25, 'blue');
    band(y + 0.06 * r, 0.1 * r, r * 1.25, r * 1.25, 'copper');
    band(y + 0.16 * r, 0.03 * r, r * 1.25, r * 1.25, 'rim');
    band(y + 0.19 * r, 0.12 * r, r * 1.25, r * 1.19, 'core');
    band(y + 0.31 * r, 0.03 * r, r * 1.19, r * 1.19, 'lit', 0.78);
    band(y + 0.34 * r, 0.1 * r, r * 1.19, r * 1.32, 'body');
    band(y + 0.44 * r, 0.05 * r, r * 1.32, r * 1.32, 'brass');
    band(y + 0.49 * r, 0, r * 1.32, 0, 'tile');
    const spire = r * rand(0.45, 2.8);
    band(y + 0.49 * r, spire, r * 0.69, r * 0.55, 'blue');
    band(y + 0.49 * r + spire, r * 0.11, r * 0.58, r * 0.59, 'brass');
    band(y + 0.6 * r + spire, r * 0.18, r * 0.59, r * 0.25, 'tile');
    band(y + 0.78 * r + spire, r * 1.18, r * 0.25, 0.015, 'copper');
    if (major) {
      for (let i = 0; i < n; i += 2) {
        const tall = spire * rand(0.31, 0.93);
        rib(i, y + 0.49 * r, tall, r * 0.77, width * 0.46, r * 0.15, 'tile');
        rib(i, y + 0.49 * r + tall, 0.21 * r, r * 0.81, width * 0.23, r * 0.065, 'brass');
      }
      const drop = y - rand(1.8, 3.7) * r;
      for (let Y = drop; Y > -530; Y -= r * rand(3.2, 7.3)) {
        band(Y, 0.24 * r, r * 1.07, r * 1.31, 'blue');
        band(Y + 0.24 * r, 0.095 * r, r * 1.31, r * 1.31, 'core');
        band(Y + 0.335 * r, 0.045 * r, r * 1.31, r * 1.31, 'copper');
        band(Y + 0.38 * r, 0.03 * r, r * 1.31, r * 1.02, 'tile');
      }
      if (random() < 0.82) {
        const spout = n / 2 - 1 + Math.floor(rand(-1, 2));
        spill(spout, y + 0.425 * r, r * 1.32, r * 0.4);
        spill(spout + 1, y + 0.425 * r, r * 1.32, r * 0.12);
      }
    }
  }
  // Keep the central cylinder completely clear, including the waterfall lips.
  for (let i = 0; i < 15; i++) {
    const a = (TAU * (i + rand(-0.29, 0.29))) / 15;
    const r = rand(18, 43),
      d = 286 + 1.95 * r + rand(0, 83);
    if (Math.abs(a - 4.12) < 0.28) continue; // open sun window
    aqueduct(a, d, r, rand(-56, 224), true);
    aqueduct(a + rand(0.08, 0.21), d + rand(54, 110), r * 0.61, rand(-94, 185), false);
  }
  for (let i = 0; i < 61; i++) {
    const a = (TAU * (i + rand(-0.32, 0.32))) / 61;
    const d = rand(550, 1060),
      r = rand(12, 56);
    let height = rand(86, 566);
    if (Math.abs(a - 4.12) < 0.32) height *= 0.34;
    aqueduct(a, d, r, height, false);
  }

  // Cantilevered shrines. Use the same horizontal wind function in all views.
  function shrine(x: number, y: number, z: number, r: number): void {
    const phase = rand(0, TAU),
      n = 9;
    const { band, rib, point } = builder(islands, x, z, n, phase);
    const edge: Num3[] = [],
      middle: Num3[] = [],
      bottom: Num3[] = [];
    for (let i = 0; i < n; i++) {
      const a = phase + (TAU * i) / n;
      edge.push(point(a, r * rand(0.92, 1.17), y));
      middle.push(point(a, r * rand(0.63, 1.05), y - r * rand(0.42, 0.91)));
      bottom.push(point(a, r * rand(0.1, 0.33), y - r * rand(1.4, 2.6)));
    }
    for (let i = 0; i < n; i++) {
      const a = phase + (TAU * (i + 0.5)) / n,
        j = (i + 1) % n;
      islands.quad(
        edge[i]!,
        edge[j]!,
        middle[j]!,
        middle[i]!,
        lit('rock', cos(a), -0.22, sin(a), rand(0.64, 1.19)),
      );
      islands.quad(
        middle[i]!,
        middle[j]!,
        bottom[j]!,
        bottom[i]!,
        lit('core', cos(a), -0.47, sin(a), rand(0.71, 1.34)),
      );
    }
    band(y - 0.11 * r, 0.11 * r, r * 1.09, r * 1.18, 'brass');
    band(y, 0, r * 1.18, 0, 'tile');
    band(y, 0.19 * r, 0.73 * r, 0.68 * r, 'blue');
    band(y + 0.19 * r, 0.06 * r, 0.68 * r, 0.68 * r, 'lit', 0.55);
    band(y + 0.25 * r, 0.19 * r, 0.72 * r, 0.34 * r, 'brass');
    band(y + 0.44 * r, 0.03 * r, 0.34 * r, 0.33 * r, 'core');
    band(y + 0.47 * r, 0.02 * r, 0.33 * r, 0.16 * r, 'jade', 0.51);
    band(y + 0.49 * r, 1.17 * r, 0.16 * r, 0, 'blue');
    for (let i = 0; i < n; i += 3) rib(i, y, r * 0.92, r * 0.8, r * 0.1, r * 0.1, 'body');
  }
  for (let i = 0; i < 48; i++) {
    const a = rand(0, TAU),
      d = rand(324, 565);
    const y = rand(-174, 242);
    if (Math.abs(a - 4.12) > 0.28) shrine(cos(a) * d, y, sin(a) * d, rand(2, 14));
  }
  for (let i = 0; i < 64; i++) {
    const a = rand(0, TAU),
      d = rand(25, 349);
    shrine(cos(a) * d, rand(-566, -201), sin(a) * d, rand(4, 25));
  }

  function cityBatch(buf: Buf, floating: boolean): void {
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexColors: true,
      side: THREE.DoubleSide,
      vertexShader:
        common +
        `
        varying vec3 vCol, vPos;
        void main(){
          vec3 p=position;
          ` +
        (floating
          ? `p += vec3(19.*sin(.02*clock),2.7*sin(.34*clock+.006*p.z),7.*sin(.02*clock));`
          : '') +
        `
          vPos = p;
          vCol = color;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader:
        common +
        `
        varying vec3 vCol, vPos;
        void main(){
          vec3 d = vPos-cameraPosition;
          float r2=dot(d,d);
          float fog = 1. - exp(-.0000033*r2);
          vec3 mist = atmosphere(normalize(d));
          // Let the tall facades retain their own deep blue silhouette in the haze.
          vec3 haze = mix(mist*vec3(.15,.26,.33),mist*.74,smoothstep(130000.,1140000.,r2));
          float level = smoothstep(-520.,110.,vPos.y);
          haze *= .44+.56*level;
          vec3 pigment = vCol * (.28+.72*level);
          vec3 c = mix(pigment,haze,min(.989,fog));
          c = mix(mist,c,smoothstep(-809.,-440.,vPos.y));
          gl_FragColor=vec4(c,1.);
          ` +
        output +
        `
        }`,
    });
    scene.add(new THREE.Mesh(buf.geometry(), mat));
  }
  cityBatch(architecture, false);
  cityBatch(islands, true);
  const falls = new THREE.Mesh(
    water.geometry(),
    new THREE.ShaderMaterial({
      uniforms,
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      vertexShader: `
      varying vec2 vUv;
      varying vec3 vPos;
      varying float width;
      void main(){
        width=color.r;
        vUv=uv;
        vPos=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
      }`,
      fragmentShader:
        common +
        `
      varying vec2 vUv;
      varying vec3 vPos;
      varying float width;
      void main(){
        float t=clock;
        float v=vUv.y, u=vUv.x;
        vec2 st = vec2(u*width*.017, sqrt(v+.02)*.73 - .17*t);
        float f = texture2D(clouds,st).r;
        float g = texture2D(clouds,st*vec2(3.6,1.)+vec2(.6,.05*t)).r;
        float edge = smoothstep(.0,.24,min(u,1.-u)+.13*(g-.55));
        float opacity = (.17+.51*f+.20*g)*edge*(1.-smoothstep(.18,1.,v));
        vec3 toEye=cameraPosition-vPos;
        opacity *= exp(-sq(length(toEye)*.00196));
        vec3 color=mix(vec3(.31,.68,.67),vec3(1.,1.28,1.17),f*.52+g*.33);
        gl_FragColor=vec4(color,opacity);
        ` +
        output +
        `
      }`,
    }),
  );
  falls.renderOrder = -12;
  scene.add(falls);

  // A moving layer of stratocumulus in the well. Perspective from real,
  // separated sheets creates parallax when looking almost straight down.
  const extras: THREE.Object3D[] = [];
  for (let i = 0; i < 2; i++) {
    const vapor = new THREE.Mesh(
      new THREE.PlaneGeometry(3080, 3080),
      new THREE.ShaderMaterial({
        uniforms: { ...uniforms, layer: { value: i } },
        transparent: true,
        depthWrite: false,
        vertexShader: `
        varying vec3 vPos;
        void main(){
          vPos=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
        }`,
        fragmentShader:
          common +
          `
        varying vec3 vPos;
        uniform float layer;
        void main(){
          vec3 d=vPos-cameraPosition;
          vec2 st=vPos.xz*(.00091+layer*.00048)+vec2(-.003,-.00093)*clock+layer*.47;
          float f=texture2D(clouds,st).r;
          float g=texture2D(clouds,st+sun.xz*.027).r;
          float h=texture2D(clouds,st*2.45-clock*.0011).r;
          float alpha = smoothstep(.31+.14*layer,.73+.10*layer,.8*f+.2*h);
          alpha *= 1.-smoothstep(460.,1150.,length(d));
          float diffuse = clamp(.51+2.1*(f-g)+.32*(h-.5),0.,1.);
          vec3 c=mix(vec3(.012,.095,.16),vec3(.15,.43,.464),diffuse);
          float scattering = max(dot(normalize(d),sun),0.);
          c += vec3(.32,.205,.13)*scattering*scattering;
          gl_FragColor = vec4(c,alpha*(.87-.18*layer));
          ` +
          output +
          `
        }`,
      }),
    );
    vapor.rotation.x = -Math.PI * 0.5;
    vapor.position.y = i ? -223 : -471;
    vapor.renderOrder = -11 + i;
    scene.add(vapor);
    if (i === 1) extras.push(vapor);
  }
  // Pinpricks of sunlit spray drift up between the pillars. Keep a broad
  // central volume empty to avoid competing with the rider or the rail.
  const spray = [];
  for (let i = 0; i < 1910; i++) {
    const a = TAU * random(),
      d = rand(285, 448);
    spray.push(cos(a) * d, rand(-340, 266), sin(a) * d);
  }
  const mist = new THREE.BufferGeometry();
  mist.setAttribute('position', new THREE.Float32BufferAttribute(spray, 3));
  const flecks = new THREE.Points(
    mist,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
      uniform float clock;
      varying float a;
      void main(){
        float phase=position.x*7.3+position.z*4.2;
        vec3 p=position+vec3(6.*sin(clock*.34+phase),19.*sin(clock*.38+phase),5.*cos(clock*.37+phase));
        vec4 v=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(1140./max(-v.z,1.),1.,6.);
        a=(.48+.39*cos(clock*2.7+phase))*(1.-smoothstep(170.,510.,-v.z));
      }`,
      fragmentShader:
        `
      varying float a;
      void main(){
        float q=clamp(1.-length(gl_PointCoord-.5)*2.,0.,1.);
        gl_FragColor=vec4(1.3,.89,.56,a*q*q);
        ` +
        output +
        `
      }`,
    }),
  );
  flecks.renderOrder = -8;
  scene.add(flecks);
  extras.push(flecks);
  return {
    update(t) {
      time.value = t;
    },
    extras,
  };
}

type Buf = ReturnType<typeof batch>;
function batch() {
  const xyz: number[] = [],
    colors: number[] = [],
    idx: number[] = [],
    st: number[] = [];
  return {
    quad(a: number[], b: number[], c: number[], d: number[], col: number[], uv?: number[]): void {
      const n = xyz.length / 3;
      xyz.push(...a, ...b, ...c, ...d);
      colors.push(...col, ...col, ...col, ...col);
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
      if (uv) st.push(...uv);
    },
    geometry(): THREE.BufferGeometry {
      const g = new THREE.BufferGeometry();
      g.setIndex(idx);
      g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      if (st.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(st, 2));
      return g;
    },
  };
}

// Seamless fractal gradient noise, computed once instead of ray-marching per pixel.
function makeNoise(random: () => number): THREE.DataTexture {
  const n = 512,
    out = new Float32Array(n * n),
    bytes = new Uint8Array(n * n);
  const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
  for (let k = 0; k < 6; k++) {
    const cells = 8 << k,
      m = cells - 1,
      amp = 0.74 * Math.pow(0.52, k);
    const xg = new Float32Array(cells * cells),
      yg = new Float32Array(cells * cells);
    for (let i = 0; i < xg.length; i++) {
      const a = random() * Math.PI * 2;
      xg[i] = Math.cos(a);
      yg[i] = Math.sin(a);
    }
    for (let y = 0; y < n; y++) {
      const Y = (y * cells) / n,
        j = Math.floor(Y),
        v = Y - j,
        sy = fade(v);
      const row = j * cells,
        next = ((j + 1) & m) * cells;
      for (let x = 0; x < n; x++) {
        const X = (x * cells) / n,
          i = Math.floor(X),
          u = X - i,
          sx = fade(u);
        const a = row + i,
          b = row + ((i + 1) & m),
          c = next + i,
          d = next + ((i + 1) & m);
        const p = (xg[a]! * u + yg[a]! * v) * (1 - sx) + (xg[b]! * (u - 1) + yg[b]! * v) * sx;
        const q = (xg[c]! * u + yg[c]! * (v - 1)) * (1 - sx) + (xg[d]! * (u - 1) + yg[d]! * (v - 1)) * sx;
        out[y * n + x] = out[y * n + x]! + (p + (q - p) * sy) * amp;
      }
    }
  }
  for (let i = 0; i < bytes.length; i++)
    bytes[i] = Math.max(0, Math.min(255, Math.round(127.5 + 255 * out[i]!)));
  const tex = new THREE.DataTexture(bytes, n, n, THREE.RedFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

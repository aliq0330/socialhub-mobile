import * as THREE from 'three';

import { BALL } from '../engine/court';
import { BALLS, pick } from '../skins';

/** The balls: one shape, painted by its shader (seams, stripes, stars or a swirl), with a rim of light in the colour of who threw it. */
export function createBalls(count: number, look: string, weak: boolean) {
  const [skin, seam, pattern] = pick(BALLS, look);
  const mat = weak ? new THREE.MeshPhongMaterial({ shininess: 60, specular: '#555555' }) : new THREE.MeshStandardMaterial({ roughness: 0.36 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uSkin: { value: new THREE.Color(skin) }, uSeam: { value: new THREE.Color(seam) }, uKind: { value: pattern } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 glow; attribute float trick; varying vec4 vGlow; varying vec3 vAt; varying float vTrick;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = normalize(position); vGlow = glow; vTrick = trick;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vGlow; varying vec3 vAt; varying float vTrick; uniform vec3 uSkin; uniform vec3 uSeam; uniform float uKind;')
      .replace('#include <map_fragment>', `vec3 q = normalize( vAt );
        float a = atan( q.z, q.x );
        float line = 0.0;
        if ( uKind < 0.5 ) { float n = atan( q.z, q.x ); float star = length( q.xz ) - 0.36 * ( 0.62 + 0.38 * cos( n * 5.0 ) ); line = max( smoothstep( 0.03, 0.0, star ), smoothstep( 0.05, 0.03, abs( abs( q.y ) - 0.5 ) ) ); line = max( line, smoothstep( 0.05, 0.03, abs( abs( q.y ) - 0.36 ) ) ); }
        else if ( uKind < 1.5 ) line = smoothstep( 0.02, 0.05, abs( q.y ) - 0.2 ) * smoothstep( 0.5, 0.46, abs( q.y ) );
        else if ( uKind < 2.5 ) { vec3 w = abs( q ); float m = max( w.x, max( w.y, w.z ) ); vec2 p = m == w.x ? q.yz : m == w.y ? q.xz : q.xy; float n = atan( p.y, p.x ); float r = length( p ); line = smoothstep( 0.03, 0.0, r - 0.34 * ( 0.62 + 0.38 * cos( n * 5.0 ) ) ); }
        else if ( uKind < 3.5 ) line = smoothstep( 0.1, 0.24, sin( a * 3.0 + q.y * 7.0 ) );
        else if ( uKind < 4.5 ) line = smoothstep( 0.05, 0.25, sin( atan( q.z, q.x ) * 8.0 + 1.1 * sin( q.y * 11.0 ) * ( 1.0 - abs( q.y ) ) ) );
        else if ( uKind < 5.5 ) line = smoothstep( 0.02, 0.06, 0.13 - min( abs( q.y ), min( abs( q.y - 0.52 ), abs( q.y + 0.52 ) ) ) );
        else if ( uKind < 6.5 ) { vec3 w = abs( q ); float m = max( w.x, max( w.y, w.z ) ); vec2 p = ( m == w.x ? q.yz : m == w.y ? q.xz : q.xy ); float r = length( p ); float n = mod( atan( p.y, p.x ), 1.0472 ) - 0.5236; vec2 e = r * vec2( cos( n ), abs( sin( n ) ) ); line = step( e.x, 0.62 ) * max( smoothstep( 0.045, 0.025, e.y ), max( smoothstep( 0.035, 0.015, abs( e.y - ( e.x - 0.28 ) * 0.9 ) ) * step( 0.28, e.x ) * step( e.x, 0.44 ), smoothstep( 0.035, 0.015, abs( e.y - ( e.x - 0.44 ) * 0.9 ) ) * step( 0.44, e.x ) * step( e.x, 0.56 ) ) ); }
        else { float h = q.y + 0.05 * sin( atan( q.z, q.x ) * 3.0 + q.y * 9.0 ); line = smoothstep( 0.25, 0.75, sin( h * 15.0 ) ) * 0.75; line = max( line, smoothstep( 0.24, 0.2, length( vec2( atan( q.z, q.x ) - 0.6, ( q.y + 0.25 ) * 1.9 ) ) ) ); }
        vec3 skinned = uSkin; vec3 seamed = uSeam;
        // the balls with a trick look the same on every phone: a boomerang, two halves, an iron weight, a spring
        if ( vTrick > 3.5 ) { skinned = vec3( 0.50, 0.95, 0.10 ); seamed = vec3( 0.03, 0.20, 0.05 ); line = smoothstep( 0.30, 0.42, abs( sin( q.y * 7.5 + a * 0.5 ) ) ) * 0.0 + step( 0.62, abs( sin( q.y * 6.5 + a * 0.5 ) ) ); }
        else if ( vTrick > 2.5 ) { skinned = vec3( 0.11, 0.12, 0.16 ); seamed = vec3( 0.95, 0.62, 0.12 ); vec3 w = abs( q ); float m = max( w.x, max( w.y, w.z ) ); vec2 p = m == w.x ? q.yz : m == w.y ? q.xz : q.xy; line = max( smoothstep( 0.03, 0.0, length( p ) - 0.17 ), smoothstep( 0.04, 0.02, abs( length( p ) - 0.52 ) ) ); }
        else if ( vTrick > 1.5 ) { skinned = vec3( 1.0, 0.72, 0.05 ); seamed = vec3( 0.42, 0.10, 0.85 ); line = step( 0.0, q.x + 0.25 * sin( q.y * 4.0 ) ); }
        else if ( vTrick > 0.5 ) { skinned = vec3( 0.03, 0.55, 0.62 ); seamed = vec3( 1.0, 0.95, 0.80 ); float r = length( q.xy ); float turn = atan( q.y, q.x ) + r * 2.4 * sign( q.z ); line = smoothstep( 0.30, 0.55, sin( turn * 3.0 ) ) * smoothstep( 0.12, 0.2, r ); }
        diffuseColor.rgb = mix( skinned, seamed, line ) * ( 0.82 + 0.18 * q.y );`)
      .replace('#include <opaque_fragment>', `float rim = pow( 1.0 - abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 1.7 );
        outgoingLight += diffuseColor.rgb * 0.22 + vGlow.rgb * vGlow.a * ( rim * 2.2 + 0.25 );
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'dodgeball-ball2';
  const geo = new THREE.SphereGeometry(BALL * 1.14, weak ? 18 : 28, weak ? 12 : 20);
  const glow = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  geo.setAttribute('glow', glow);
  const trick = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
  geo.setAttribute('trick', trick);
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.name = 'balls'; // i18n-ignore: name for the store's photographs
  mesh.frustumCulled = false;
  const m = new THREE.Matrix4();
  const size = new THREE.Vector3(1, 1, 1);
  /** Size by trick: the weight is big, the twins are small. */
  const SIZE = [1, 1, 0.94, 1.32, 1.06];
  const c = new THREE.Color();
  return {
    mesh,
    set(i: number, at: THREE.Vector3, turn: THREE.Quaternion, tone: string, power: number, kind = 0, squash = 0) {
      const s = SIZE[kind] ?? 1;
      mesh.setMatrixAt(i, m.compose(at, turn, size.set(s * (1 + squash * 0.3), s * (1 - squash * 0.35), s * (1 + squash * 0.3))));
      trick.setX(i, kind);
      c.set(tone);
      glow.setXYZW(i, c.r, c.g, c.b, power);
    },
    end() { mesh.instanceMatrix.needsUpdate = true; glow.needsUpdate = true; trick.needsUpdate = true; },
  };
}

const POINTS = 18;
/** The tails of light behind the balls: ribbons that always look at the camera, all in one drawing call. */
export function createTrails(count: number) {
  const rows = count * POINTS * 2;
  const place = new THREE.BufferAttribute(new Float32Array(rows * 3), 3);
  const color = new THREE.BufferAttribute(new Float32Array(rows * 3), 3);
  const core = new THREE.BufferAttribute(new Float32Array(rows * 3), 3);
  const across = new THREE.BufferAttribute(new Float32Array(rows * 2), 2);
  const index: number[] = [];
  for (let b = 0; b < count; b += 1) for (let i = 0; i < POINTS; i += 1) {
    const k = (b * POINTS + i) * 2;
    across.setXY(k, -1, i / (POINTS - 1)); across.setXY(k + 1, 1, i / (POINTS - 1));
    if (i < POINTS - 1) index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', place); geo.setAttribute('tone', color); geo.setAttribute('core', core); geo.setAttribute('across', across);
  geo.setIndex(index);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
    vertexShader: 'attribute vec3 tone; attribute vec3 core; attribute vec2 across; varying vec3 a; varying vec3 b; varying vec2 u; void main() { a = tone; b = core; u = across; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float t; varying vec3 a; varying vec3 b; varying vec2 u;
      void main() {
        float w = abs(u.x); float fade = (1.0 - u.y) * (1.0 - u.y);
        float soft = pow(1.0 - w, 1.6);
        float wave = 0.78 + 0.22 * sin(u.y * 26.0 - t * 34.0);
        float hot = smoothstep(0.42, 0.0, w) * smoothstep(0.75, 0.0, u.y);
        gl_FragColor = vec4((a * soft * 1.25 * wave + b * hot) * fade, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  const path = Array.from({ length: count }, () => ({ at: Array.from({ length: POINTS }, () => new THREE.Vector3()), power: 0, tone: new THREE.Color(), core: new THREE.Color(), wait: 0, on: false }));
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  return {
    mesh,
    /** `power` 0 = the tail runs out. */
    follow(i: number, at: THREE.Vector3, power: number, tone: string, core: string, dt: number) {
      const p = path[i]!;
      if (power > 0 && !p.on) { p.on = true; for (const q of p.at) q.copy(at); }
      if (power > 0) { p.tone.set(tone); p.core.set(core); }
      p.power += (power - p.power) * Math.min(1, dt * (power > p.power ? 20 : 7));
      if (p.power < 0.02 && power === 0) p.on = false;
      p.at[0]!.copy(at);
      // a point every fortieth of a second, whatever the picture rate
      p.wait += dt;
      if (p.wait > 1 / 44) { p.wait = 0; for (let k = POINTS - 1; k > 0; k -= 1) p.at[k]!.copy(p.at[k - 1]!); }
    },
    cut(i: number, at: THREE.Vector3) { for (const q of path[i]!.at) q.copy(at); },
    draw(eye: THREE.Vector3, time: number) {
      mat.uniforms.t!.value = time;
      let any = false;
      path.forEach((p, b) => {
        for (let i = 0; i < POINTS; i += 1) {
          const k = (b * POINTS + i) * 2;
          if (!p.on) { place.setXYZ(k, 0, -50, 0); place.setXYZ(k + 1, 0, -50, 0); continue; }
          any = true;
          const q = p.at[i]!;
          v.subVectors(p.at[Math.max(0, i - 1)]!, p.at[Math.min(POINTS - 1, i + 1)]!);
          s.subVectors(eye, q).cross(v);
          const l = s.length();
          const w = l > 1e-5 ? ((0.1 + 0.2 * p.power) * (1 - (i / POINTS) * 0.72)) / l : 0;
          place.setXYZ(k, q.x - s.x * w, q.y - s.y * w, q.z - s.z * w);
          place.setXYZ(k + 1, q.x + s.x * w, q.y + s.y * w, q.z + s.z * w);
          for (const n of [k, k + 1]) { color.setXYZ(n, p.tone.r * p.power, p.tone.g * p.power, p.tone.b * p.power); core.setXYZ(n, p.core.r * p.power, p.core.g * p.power, p.core.b * p.power); }
        }
      });
      mesh.visible = any;
      place.needsUpdate = true; color.needsUpdate = true; core.needsUpdate = true;
    },
  };
}
export type Balls = ReturnType<typeof createBalls>;

import * as THREE from 'three';

export interface Seat { x: number; y: number; z: number; s: number; phase: number }

/** One picture of the sheet, metres: an avatar of 1.8 m with its arms up. */
const TALL = 2.22;
const WIDE = 1.11;
export const LOOKS = 8;

/**
 * The people in the stands: pictures of the app's own two avatars (`tools/games/crowd/`), turned to the camera, all in one drawing. They clap, jump and throw
 * their arms up in the shader: after the start nothing about them is sent to the graphics chip but the time and how wild they are.
 * `tops` = the colour of each one's top, `dim` = how dark the stand is, `size` = 1 for people of full height.
 */
export function createCrowd(sheet: { people: THREE.Texture; mask: THREE.Texture }, seats: readonly Seat[], tops: readonly THREE.Color[], o: { dim: number; size?: number; haze?: THREE.Color; hazy?: number }) {
  const plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(plane.index);
  g.setAttribute('position', plane.attributes.position!);
  const place = new Float32Array(seats.length * 4);
  const who = new Float32Array(seats.length * 2);
  const top = new Float32Array(seats.length * 3);
  seats.forEach((q, i) => {
    place.set([q.x, q.y, q.z, q.s * (o.size ?? 1)], i * 4);
    // neighbours never look the same
    who.set([(i * 3 + Math.floor(q.phase)) % LOOKS, q.phase], i * 2);
    tops[i]!.toArray(top, i * 3);
  });
  g.setAttribute('place', new THREE.InstancedBufferAttribute(place, 4));
  g.setAttribute('who', new THREE.InstancedBufferAttribute(who, 2));
  g.setAttribute('top', new THREE.InstancedBufferAttribute(top, 3));
  g.instanceCount = seats.length;
  const uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), people: { value: sheet.people }, mask: { value: sheet.mask }, time: { value: 0 }, wild: { value: 0 }, dim: { value: o.dim }, haze: { value: o.haze ?? new THREE.Color(0, 0, 0) }, hazy: { value: o.hazy ?? 0 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms, fog: true,
    vertexShader: /* i18n-ignore: shader code */ `attribute vec4 place; attribute vec2 who; attribute vec3 top; uniform float time, wild; varying vec2 at; varying vec3 shirt;
      #include <fog_pars_vertex>
      void main() {
        float own = fract(who.y * 7.31);
        // at rest most of them watch, here and there somebody claps; after a goal all of them clap and throw their arms up
        float beat = fract(time * mix(0.16, 1.5, wild) + own);
        float pose = wild > 0.05 ? step(0.45, beat) + 1.0 : step(0.8, beat) * step(0.25, fract(time * 2.6 + own));
        float hop = abs(sin(time * mix(1.3, 7.6, wild) + who.y)) * mix(0.02, 0.3, wild);
        vec3 eye = cameraPosition - place.xyz;
        vec2 side = normalize(vec2(eye.z, -eye.x));
        float x = position.x * ${WIDE.toFixed(2)} + sin(time * 1.1 + who.y) * 0.05 * position.y;
        vec4 mvPosition = viewMatrix * vec4(place.xyz + vec3(side.x * x, position.y * ${TALL.toFixed(2)} + hop, side.y * x) * place.w, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        at = vec2((who.x + position.x + 0.5) / ${LOOKS}.0, (pose + 1.0 - position.y) / 3.0);
        shirt = top;
        #include <fog_vertex>
      }`,
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D people, mask; uniform float dim, hazy; uniform vec3 haze; varying vec2 at; varying vec3 shirt;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        vec2 m = texture2D(mask, at).rg;
        if (m.r < 0.5) discard;
        vec3 c = texture2D(people, at).rgb;
        c = mix(c, shirt * min(1.0, dot(c, vec3(0.4)) * 1.5), clamp(m.g / m.r, 0.0, 1.0));
        gl_FragColor = vec4(mix(c, haze, hazy) * dim, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }));
  mesh.name = 'crowd';
  mesh.frustumCulled = false;
  return {
    mesh,
    /** `wild` 0 = they watch, 1 = a goal. */
    step(time: number, wild: number): void { uniforms.time.value = time; uniforms.wild.value = wild; },
  };
}

import * as THREE from 'three';

/** The flags in the stands: poles and waving cloth, all in one drawing, moved by the graphics chip. */
export function createFlags(all: readonly { x: number; y: number; z: number; phase: number; color: string }[], dim: number) {
  const g = new THREE.InstancedBufferGeometry();
  const cloth = new THREE.PlaneGeometry(1.15, 0.7, 8, 1).translate(0.58, 1.2, 0);
  const pole = new THREE.PlaneGeometry(0.05, 1.7).translate(0, 0.7, 0);
  const n = cloth.attributes.position!.count;
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from([...cloth.attributes.position!.array, ...pole.attributes.position!.array]), 3));
  g.setAttribute('soft', new THREE.BufferAttribute(Float32Array.from({ length: n + 4 }, (_, i) => (i < n ? 1 : 0)), 1));
  g.setIndex([...cloth.index!.array, ...[...pole.index!.array].map((i) => i + n)]);
  g.setAttribute('place', new THREE.InstancedBufferAttribute(Float32Array.from(all.flatMap((f) => [f.x, f.y, f.z, f.phase])), 4));
  g.setAttribute('tone', new THREE.InstancedBufferAttribute(Float32Array.from(all.flatMap((f) => new THREE.Color(f.color).multiplyScalar(dim).toArray())), 3));
  g.instanceCount = all.length;
  const uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time: { value: 0 }, wild: { value: 0 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms, fog: true, side: THREE.DoubleSide,
    vertexShader: /* i18n-ignore: shader code */ `attribute float soft; attribute vec4 place; attribute vec3 tone; uniform float time, wild; varying vec3 paint;
      #include <fog_pars_vertex>
      void main() {
        float w = position.x * 4.0 - time * 6.0 + place.w;
        vec3 p = position + vec3(0.0, 0.03, 0.12) * sin(w) * position.x * soft;
        float a = sin(time * mix(1.6, 5.0, wild) + place.w) * (0.12 + wild * 0.25);
        p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xy;
        vec4 mvPosition = viewMatrix * vec4(p + place.xyz, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        // the folds: bright where the cloth turns to the lamps
        paint = mix(vec3(0.5), tone * (0.8 + 0.35 * cos(w) * min(1.0, position.x * 2.0)), soft);
        #include <fog_vertex>
      }`,
    fragmentShader: /* i18n-ignore: shader code */ `varying vec3 paint;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        gl_FragColor = vec4(paint, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }));
  mesh.name = 'flags';
  mesh.frustumCulled = false;
  return { mesh, step(time: number, wild: number): void { uniforms.time.value = time; uniforms.wild.value = wild; } };
}

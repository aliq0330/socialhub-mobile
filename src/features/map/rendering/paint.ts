import * as THREE from 'three';

/** One material for everything that is built: the colour lies in the mesh, its fourth part is what glows at night. */
export function paint(glow: { value: number }): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = glow;
    s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n\tvColor.rgb *= vColor.rgb;');
    s.fragmentShader = `uniform float uGlow;\n${s.fragmentShader}`.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vColor.a * uGlow;');
  };
  return m;
}

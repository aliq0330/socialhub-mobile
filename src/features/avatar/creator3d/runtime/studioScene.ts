import * as THREE from 'three';

/**
 * The studio of the creator screen: soft sky light, a warm key, a warm and a cool rim, a fill, and the round shadow under the
 * feet. The lamps hang on `lamps`, which turns with the camera: the back is lit as well as the front. The picture tool
 * (`tools/avatars/pictures/`) uses the same studio, so the cards and the live character match.
 */
export interface Studio {
  lamps: THREE.Group;
  shadow: THREE.Mesh;
  dispose(): void;
}

export function setUpStudioRenderer(renderer: THREE.WebGLRenderer): void {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
}

function lamp(color: string, intensity: number, x: number, y: number, z: number): THREE.DirectionalLight {
  const l = new THREE.DirectionalLight(color, intensity);
  l.position.set(x, y, z);
  return l;
}

export function addStudio(scene: THREE.Scene): Studio {
  scene.add(new THREE.HemisphereLight('#fff3e6', '#6b6670', 0.70));
  const lamps = new THREE.Group();
  lamps.add(lamp('#fff1e2', 2.35, 2.3, 2.5, 2.3), lamp('#ffd9b8', 2, -2.4, 2, -1.8), lamp('#eaeeff', 1.15, 2.4, 1.6, -2.2), lamp('#ffffff', 0.4, -2, 1.2, 2));
  scene.add(lamps);
  // drawn by a shader: a phone has no 2D canvas to paint a shadow picture with
  const geometry = new THREE.PlaneGeometry(1.1, 0.9);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; void main() { float r = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(0.0, 0.0, 0.0, 0.55 * clamp((1.0 - r) / 0.9375, 0.0, 1.0)); }',
  });
  const shadow = new THREE.Mesh(geometry, material);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  scene.add(shadow);
  return {
    lamps,
    shadow,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

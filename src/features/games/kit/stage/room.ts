import * as THREE from 'three';

import { loadPicture } from './assets';
import { ROOMS } from './rooms';

/* eslint-disable @typescript-eslint/no-require-imports */
const PICTURES: Readonly<Record<string, number>> = {
  tavern: require('../../../../../assets/games/rooms/tavern.jpg') as number,
  ballroom: require('../../../../../assets/games/rooms/ballroom.jpg') as number,
  market: require('../../../../../assets/games/rooms/market.jpg') as number,
  garden: require('../../../../../assets/games/rooms/garden.jpg') as number,
  harbour: require('../../../../../assets/games/rooms/harbour.jpg') as number,
  concert: require('../../../../../assets/games/rooms/concert.jpg') as number,
  arena: require('../../../../../assets/games/rooms/arena.jpg') as number,
  umbrellas: require('../../../../../assets/games/rooms/umbrellas.jpg') as number,
  lounge: require('../../../../../assets/games/rooms/lounge.jpg') as number,
  fireside: require('../../../../../assets/games/rooms/fireside.jpg') as number,
};

/** The stored curve is 1 - exp(-light), then gamma: back to light. */
// i18n-ignore: shader
const LIGHT = `
  uniform sampler2D map; uniform float ahead; uniform float power;
  vec3 lightFrom(vec3 d) {
    float u = fract(atan(d.x, -d.z) / 6.2831853 + ahead);
    float v = acos(clamp(d.y, -1.0, 1.0)) / 3.1415927;
    vec3 c = pow(textureLod(map, vec2(u, v), 0.0).rgb, vec3(2.2));
    return -log(max(1.0 - c, 0.004)) * power;
  }`;

export interface Room {
  /** The player sits on another side of the table: they still look at the best side of the place. */
  face(yaw: number): void;
  dispose(): void;
}

/**
 * Puts a scene into a real place: its light falls on everything (reflections), and it is seen, out of focus, behind the table. The picture behind is
 * drawn with a wider lens than the game, otherwise a phone held upright would only show one lamp of it. No shadow maps, no point lights (RULES.md K).
 */
export async function lightRoom(renderer: THREE.WebGLRenderer, scene: THREE.Scene, id: string, o: { reflections: boolean; wide?: number; lift?: number; dim?: number; /** A lamp at the player's shoulder, for things that stand upright and look at them. */ front?: number }): Promise<Room> {
  const look = ROOMS[id] ?? ROOMS.tavern!;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const map = await loadPicture(PICTURES[id] ?? PICTURES.tavern!, { color: false });
  map.wrapS = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearFilter;
  map.generateMipmaps = false;
  const uniforms = (power: number) => ({ map: { value: map }, ahead: { value: look.ahead }, power: { value: power } });

  let env: THREE.WebGLRenderTarget | null = null;
  if (o.reflections) {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const room = new THREE.Scene();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, uniforms: uniforms(1),
        // i18n-ignore: shader
        vertexShader: `varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        // i18n-ignore: shader
        fragmentShader: `/* i18n-ignore: shader */ varying vec3 way; ${LIGHT} void main() { gl_FragColor = vec4(lightFrom(normalize(way)), 1.0); }`,
      }));
      room.add(ball);
      env = pmrem.fromScene(room, 0, 0.1, 100);
      scene.environment = env.texture;
      scene.environmentIntensity = look.glow;
      ball.geometry.dispose();
      ball.material.dispose();
      pmrem.dispose();
    } catch {
      env = null; // the lamps below are enough
    }
  }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false, uniforms: { ...uniforms(look.back * (o.dim ?? 1)), wide: { value: o.wide ?? 4.2 }, lift: { value: o.lift ?? 0.42 } },
    // i18n-ignore: shader
    vertexShader: `uniform float wide; uniform float lift; varying vec3 way;
      void main() {
        vec3 v = vec3((position.x + projectionMatrix[2][0]) / projectionMatrix[0][0] * wide, (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1] * wide, -1.0);
        // Looking down at a table one would only see floor: the picture is raised a little.
        v.yz = vec2(v.y * cos(lift) - v.z * sin(lift), v.y * sin(lift) + v.z * cos(lift));
        way = (vec4(v, 0.0) * viewMatrix).xyz;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }`,
    // i18n-ignore: shader
    fragmentShader: `/* i18n-ignore: shader */ varying vec3 way; ${LIGHT}
      void main() {
        gl_FragColor = vec4(lightFrom(normalize(way)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  back.frustumCulled = false;
  back.renderOrder = -1000;
  scene.add(back);
  const all = new THREE.HemisphereLight('#FFFFFF', '#5A4A3C', env ? 0.1 : 1.4);
  scene.add(all);
  // The lamp hangs behind the table, a little to the left: tops shine towards the player and every edge shows.
  const lamps = new THREE.Group();
  const key = new THREE.DirectionalLight(look.key, look.keyPower * (env ? 1 : 1.4));
  key.position.set(-3.2, 6, -3.4);
  // The room's light is taken away later (`plainScene`): sky and lamp make up for it.
  // With a lamp at the player's shoulder (white cards) less of it, or the print turns pale.
  scene.userData.withoutRoom = () => { all.intensity = o.front ? 1.25 : 2.2; key.intensity = look.keyPower * (o.front ? 0.8 : 1.15); };
  const rim = new THREE.DirectionalLight(look.rim, 0.75);
  rim.position.set(3.2, 4, 4.5);
  lamps.add(key, rim);
  if (o.front) { const lamp = new THREE.DirectionalLight('#FFFFFF', o.front); lamp.position.set(-2.5, 4.5, 7); lamps.add(lamp); }
  scene.add(lamps);
  return {
    face(yaw) { lamps.rotation.y = yaw; (back.material as THREE.ShaderMaterial).uniforms.ahead!.value = look.ahead + yaw / (Math.PI * 2); },
    dispose() { env?.dispose(); map.dispose(); },
  };
}

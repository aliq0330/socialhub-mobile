/** One venue drawn exactly as in the app (same loader-free scene builder, shaders and light), for screenshots: tools/venues/preview/run.cjs venue ... */
import * as THREE from 'three';
import { parseGlb } from '../../../src/features/world/rendering/three/venue/glb.ts';
import type { VenueSceneData } from '../../../src/features/world/rendering/three/venue/sceneFile.ts';
import { createDanceLights } from '../../../src/features/world/rendering/three/danceLights.ts';
import { LIGHTS } from '../../../src/features/places/engine/club.ts';
import { sceneClock } from '../../../src/features/world/rendering/three/threeShared.ts';
import { buildVenue, cornerLight, VENUE_HIGH, VENUE_LOW, VENUE_MEDIUM, type VenueScene } from '../../../src/features/world/rendering/three/venue/venueScene.ts';

const load = (url: string, repeat = true) =>
  new THREE.TextureLoader().loadAsync(url).then((t) => {
    t.flipY = false;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 8;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
let r: THREE.WebGLRenderer;
let venue: VenueScene;
let dance: ReturnType<typeof createDanceLights> | null = null;
const scene = new THREE.Scene();

export async function open(root: string, id: string): Promise<object> {
  r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  document.body.appendChild(r.domElement);
  const file = parseGlb(await (await fetch(`${root}/${id}/scene.glb`)).arrayBuffer());
  const data = file.extras as unknown as VenueSceneData;
  const names = [...new Set(file.meshes[0]!.map((p) => p.extras.tex as string).filter(Boolean))];
  const surfaces = new Map(await Promise.all(names.map(async (n) => [n, await load(`${root}/textures/${n}.jpg`).catch(() => load(`${root}/art/${n}.jpg`, false))] as const)));
  const models = new Map(
    await Promise.all(
      data.props.map(async (b) => {
        const f = parseGlb(await (await fetch(`${root}/models/${b.m}.glb`)).arrayBuffer());
        return [b.m, { file: f, color: await load(`${root}/models/${b.m}_c.jpg`), detail: (f.extras as { nr?: boolean }).nr ? await load(`${root}/models/${b.m}_n.jpg`) : null }] as const;
      }),
    ),
  );
  const light = await load(`${root}/${id}/light.jpg`, false);
  light.generateMipmaps = false;
  light.minFilter = THREE.LinearFilter;
  const env = await load(`${root}/${id}/env.jpg`);
  env.wrapT = THREE.ClampToEdgeWrapping;
  const sky = data.sky ? await load(`${root}/skies/${data.sky.name}.jpg`) : null;
  const bumps = new Map<string, THREE.Texture>();
  let dir: THREE.Texture | null = null;
  let corners: THREE.DataTexture | null = null;
  if (data.fine) {
    for (const n of names) await load(`${root}/textures/${n}_n.jpg`).then((t) => bumps.set(n, t)).catch(() => undefined);
    dir = await load(`${root}/${id}/dir.jpg`, false);
    dir.generateMipmaps = false;
    dir.minFilter = THREE.LinearFilter;
    corners = cornerLight(new Uint8Array(await (await fetch(`${root}/${id}/light.bin`)).arrayBuffer()));
  }
  venue = buildVenue({ file, light, env, sky, dir, corners, surfaces, bumps, models }, VENUE_HIGH);
  scene.add(venue.root);
  return { room: data.room };
}

/** Camera in engine coordinates. */
function shot(w: number, h: number, fov: number, eye: number[], at: number[], ratio = 1, clock = 12, quality = 'high', music: { beat: number; energy: number; light: number; fog?: boolean; wild?: number; hands?: number } | null = null): { url: string; calls: number; tris: number } {
  r.setPixelRatio(ratio);
  r.setSize(w, h);
  venue.setQuality(quality === 'high' ? VENUE_HIGH : quality === 'medium' ? VENUE_MEDIUM : VENUE_LOW);
  while (venue.dress());
  sceneClock.value = clock;
  const cam = new THREE.PerspectiveCamera(fov, w / h, 0.2, 200);
  cam.position.set(eye[0]!, eye[1]!, -eye[2]!);
  cam.lookAt(at[0]!, at[1]!, -at[2]!);
  venue.sort(cam);
  if (music) {
    const now = 500 * music.beat;
    const mood = { colors: LIGHTS[music.light]!, bpm: 120, beatAt: 0, energy: music.energy, fog: music.fog ?? false, wildAt: music.wild === undefined ? null : now - music.wild, handsAt: music.hands === undefined ? null : now - music.hands };
    dance ??= createDanceLights();
    scene.add(dance.root);
    venue.show(mood, now, 100);
    for (let i = 0; i < 40; i += 1) dance.update(mood, now, 0.5);
  }
  r.info.reset();
  r.render(scene, cam);
  return { url: r.domElement.toDataURL('image/jpeg', 0.92), calls: r.info.render.calls, tris: r.info.render.triangles };
}
/** What `open` made, for a page that puts people into it (tools/avatars/pictures/ceremonyPage.ts). */
export const made = () => ({ renderer: r, scene, venue });

Object.assign(window, { open_: open, shot, ready: true });

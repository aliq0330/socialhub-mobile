import { Platform } from 'react-native';
import * as THREE from 'three';

import { SHARED_PACKS, VENUE_ART, VENUE_MODELS, VENUE_PACKS, VENUE_SCENES, VENUE_SKIES, VENUE_SURFACES, type FileRef } from './assets';
import { parseGlb, type GlbFile } from './glb';
import { openPack, type OpenPack } from './packFile';
import type { VenueSceneData } from './sceneFile';
import type { VenueParts } from './venueScene';

/**
 * Brings the files of one venue from the app bundle to the renderer. The files travel in a few packs (packFile.ts). React Native has no decoder for pictures inside a
 * GLB, so the pictures are JPEG files of their own; on phones expo-gl reads them from the cache. Everything loaded here belongs to the caller, who frees it with `free`.
 */
export interface LoadedVenue {
  parts: VenueParts;
  /** Every picture, for uploading them one at a time before the first frame. */
  textures: readonly THREE.Texture[];
  free(): void;
}

type Wrap = 'tile' | 'clamp' | 'round';

/** The venue's own pack and the shared ones, as one shelf of files. */
interface Shelf {
  packs: readonly OpenPack[];
  find(name: FileRef): OpenPack;
}

async function openShelf(sceneId: string): Promise<Shelf> {
  const opened = await Promise.allSettled([VENUE_PACKS[sceneId]!, ...SHARED_PACKS].map(openPack));
  // without a shared pack the venue is poorer, without its own there is none (its files are then not found below)
  const packs = opened.flatMap((o) => (o.status === 'fulfilled' ? [o.value] : []));
  return {
    packs,
    find: (name) => {
      const p = packs.find((x) => x.index.has(name));
      if (!p) throw new Error(`${name} is in no pack`);
      return p;
    },
  };
}

async function picture(shelf: Shelf, ref: FileRef, wrap: Wrap, mipmaps = true): Promise<THREE.Texture> {
  const source = await shelf.find(ref).picture(ref);
  let tex: THREE.Texture;
  if (Platform.OS === 'web') {
    tex = await new THREE.TextureLoader().loadAsync(source.uri).finally(source.release);
  } else {
    tex = new THREE.Texture();
    (tex as unknown as { isDataTexture: boolean }).isDataTexture = true;
    (tex as unknown as { image: unknown }).image = { data: { localUri: source.uri }, width: source.width, height: source.height };
  }
  tex.flipY = false; // the files count from the picture's top left, as glTF does
  tex.colorSpace = THREE.NoColorSpace; // the venue shaders do their own conversion
  tex.wrapS = wrap === 'clamp' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = wrap === 'tile' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = mipmaps;
  tex.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = mipmaps ? 4 : 1;
  tex.needsUpdate = true;
  return tex;
}

const model = async (shelf: Shelf, ref: FileRef): Promise<GlbFile> => parseGlb(await shelf.find(ref).bytes(ref));

/** Runs the jobs a few at a time: a phone that opens a hundred files at once stutters. */
async function inTurn(jobs: ReadonlyArray<() => Promise<void>>, lanes: number): Promise<void> {
  let next = 0;
  const lane = async () => {
    while (next < jobs.length) await jobs[next++]!();
  };
  await Promise.all(Array.from({ length: lanes }, lane));
}

const LANES = 6;

/** Is there a dressed scene for this venue? */
export const hasVenueScene = (id: string): boolean => id in VENUE_SCENES;

/** The park has its own light in the evening; the clock of the phone decides. */
export function sceneIdFor(venueId: string, hour: number): string {
  const evening = `${venueId}-evening`;
  return (hour >= 18 || hour < 6) && hasVenueScene(evening) ? evening : venueId;
}

/**
 * Loads a venue. The building, its light and its mirror picture are needed; a surface, a sky or a piece of furniture that cannot be read is left out
 * (a wall without pattern is better than no venue). `onProgress` gets 0..1; `cancelled` is asked between files.
 */
export async function loadVenue(sceneId: string, onProgress: (done: number) => void, cancelled: () => boolean): Promise<LoadedVenue | null> {
  const files = VENUE_SCENES[sceneId];
  if (!files) throw new Error(`no scene for ${sceneId}`);
  const textures: THREE.Texture[] = [];
  const own = (t: THREE.Texture) => {
    textures.push(t);
    return t;
  };
  const free = () => {
    for (const t of textures) t.dispose();
    textures.length = 0;
  };
  let shelf: Shelf | null = null;
  try {
    const from = (shelf = await openShelf(sceneId));
    const [file, light, env] = await Promise.all([model(from, files.scene), picture(from, files.light, 'clamp', false).then(own), picture(from, files.env, 'round').then(own)]);
    const data = file.extras as unknown as VenueSceneData;
    const surfaces = new Map<string, THREE.Texture>();
    const models = new Map<string, { file: GlbFile; color: THREE.Texture; detail: THREE.Texture | null }>();
    let sky: THREE.Texture | null = null;

    const names = new Set(file.meshes[0]!.map((p) => p.extras.tex as string | undefined).filter((n): n is string => !!n));
    const jobs: Array<() => Promise<void>> = [];
    for (const n of names) {
      const ref = VENUE_SURFACES[n];
      if (ref !== undefined) jobs.push(async () => void surfaces.set(n, own(await picture(from, ref, VENUE_ART.has(n) ? 'clamp' : 'tile'))));
    }
    const skyRef = data.sky ? VENUE_SKIES[data.sky.name] : undefined;
    if (skyRef !== undefined) jobs.push(async () => void (sky = own(await picture(from, skyRef, 'round'))));
    for (const id of new Set(data.props.map((b) => b.m))) {
      const refs = VENUE_MODELS[id];
      if (!refs) continue;
      jobs.push(async () => {
        const [m, color, detail] = await Promise.all([model(from, refs[0]), picture(from, refs[1], 'tile').then(own), refs[2] === null ? null : picture(from, refs[2], 'tile').then(own)]);
        models.set(id, { file: m, color, detail });
      });
    }
    let done = 0;
    onProgress(0);
    await inTurn(
      jobs.map((job) => async () => {
        if (cancelled()) return;
        await job().catch(() => undefined);
        onProgress((done += 1) / jobs.length);
      }),
      LANES,
    );
    if (cancelled()) {
      free();
      return null;
    }
    return { parts: { file, light, env, sky, surfaces, models }, textures, free };
  } catch (e) {
    free();
    throw e;
  } finally {
    for (const p of shelf?.packs ?? []) p.close();
  }
}

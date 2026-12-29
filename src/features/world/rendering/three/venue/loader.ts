import { Platform } from 'react-native';
import * as THREE from 'three';

import { packedBytes, packedPicture, SHARED_VENUE_PACKS, VENUE_PACKS, type PackRef } from '@/core/packs';

import { large } from '@/core/gl/halve';

import { VENUE_ART, VENUE_BUMPS, VENUE_MODELS, VENUE_SCENES, VENUE_SKIES, VENUE_SURFACES, type FileRef } from './assets';
import { parseGlb, type GlbFile } from './glb';
import type { VenueSceneData } from './sceneFile';
import { cornerLight, type VenueParts } from './venueScene';

/**
 * Brings the files of one venue from the app bundle to the renderer. The files travel in a few packs (`src/core/packs`). React Native has no decoder for pictures inside a
 * GLB, so the pictures are JPEG files of their own; on phones expo-gl reads them from the cache. Everything loaded here belongs to the caller, who frees it with `free`.
 */
export interface LoadedVenue {
  parts: VenueParts;
  /** Every picture, for uploading them one at a time before the first frame. */
  textures: readonly THREE.Texture[];
  free(): void;
}

type Wrap = 'tile' | 'clamp' | 'round';

/** Where a venue's files are: its own pack and the shared ones. */
type Shelf = readonly PackRef[];

async function picture(shelf: Shelf, ref: FileRef, wrap: Wrap, mipmaps = true): Promise<THREE.Texture> {
  const source = await packedPicture(shelf, ref);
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

const model = async (shelf: Shelf, ref: FileRef): Promise<GlbFile> => parseGlb(await packedBytes(shelf, ref));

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

/** When the sun goes down in Istanbul, by month (hours of the clock on the wall; the light of a venue need not be right to the minute). */
const SUNSET: readonly number[] = [17.9, 18.5, 19.1, 19.7, 20.2, 20.6, 20.6, 20.1, 19.3, 18.4, 17.7, 17.6];
/**
 * The same venue in the light of the hour: by day, at sunset (from an hour before the sun is gone until half an hour after) and in the evening, as far as it has a scene for it.
 * The clock of the phone decides. `hour` may have a fraction; `month` counts from 0.
 */
export function sceneIdFor(venueId: string, hour: number, month = 3): string {
  const evening = `${venueId}-evening`;
  const sunset = `${venueId}-sunset`;
  if (!hasVenueScene(sunset)) return (hour >= 18 || hour < 6) && hasVenueScene(evening) ? evening : venueId;
  const down = SUNSET[month] ?? 19;
  if (hour >= down - 1.1 && hour < down + 0.5) return sunset;
  return hour >= down + 0.5 || hour < 7 ? evening : venueId;
}

/**
 * Loads a venue. The building, its light and its mirror picture are needed; a surface, a sky or a piece of furniture that cannot be read is left out
 * (a wall without pattern is better than no venue). `onProgress` gets 0..1; `cancelled` is asked between files.
 */
export async function loadVenue(sceneId: string, onProgress: (done: number) => void, cancelled: () => boolean): Promise<LoadedVenue | null> {
  const files = VENUE_SCENES[sceneId];
  if (!files) throw new Error(`no scene for ${sceneId}`);
  const textures: THREE.Texture[] = [];
  const own = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };
  const free = () => {
    for (const t of textures) t.dispose();
    textures.length = 0;
  };
  try {
    const from: Shelf = [VENUE_PACKS[sceneId]!, ...SHARED_VENUE_PACKS];
    const [file, light, env] = await Promise.all([model(from, files.scene), picture(from, files.light, 'clamp', false).then(own), picture(from, files.env, 'round').then(own)]);
    const data = file.extras as unknown as VenueSceneData;
    const bumps = new Map<string, THREE.Texture>();
    let dir: THREE.Texture | null = null;
    let corners: THREE.DataTexture | null = null;
    const surfaces = new Map<string, THREE.Texture>();
    const models = new Map<string, { file: GlbFile; color: THREE.Texture; detail: THREE.Texture | null }>();
    let sky: THREE.Texture | null = null;

    const names = new Set(file.meshes[0]!.map((p) => p.extras.tex as string | undefined).filter((n): n is string => !!n));
    const jobs: Array<() => Promise<void>> = [];
    for (const n of names) {
      const ref = VENUE_SURFACES[n];
      if (ref !== undefined) jobs.push(async () => void surfaces.set(n, own(VENUE_ART.has(n) ? await picture(from, ref, 'clamp') : large(await picture(from, ref, 'tile')))));
      const bump = data.fine ? VENUE_BUMPS[n] : undefined;
      if (bump !== undefined) jobs.push(async () => void bumps.set(n, own(large(await picture(from, bump, 'tile')))));
    }
    if (files.dir) jobs.push(async () => void (dir = own(await picture(from, files.dir!, 'clamp', false))));
    if (files.corners) jobs.push(async () => void (corners = own(cornerLight(new Uint8Array(await packedBytes(from, files.corners!))))));
    const skyRef = data.sky ? VENUE_SKIES[data.sky.name] : undefined;
    if (skyRef !== undefined) jobs.push(async () => void (sky = own(large(await picture(from, skyRef, 'round')))));
    for (const id of new Set(data.props.map((b) => b.m))) {
      const refs = VENUE_MODELS[id];
      if (!refs) continue;
      jobs.push(async () => {
        const [m, color, detail] = await Promise.all([model(from, refs[0]), picture(from, refs[1], 'tile').then(large).then(own), refs[2] === null ? null : picture(from, refs[2], 'tile').then(large).then(own)]);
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
    return { parts: { file, light, env, sky, dir, corners, surfaces, bumps, models }, textures, free };
  } catch (e) {
    free();
    throw e;
  }
}

import { Asset } from 'expo-asset';
import { Platform } from 'react-native';
import * as THREE from 'three';

import { VENUE_ART, VENUE_MODELS, VENUE_SCENES, VENUE_SKIES, VENUE_SURFACES, type FileRef } from './assets';
import { parseGlb, type GlbFile } from './glb';
import type { VenueSceneData } from './sceneFile';
import type { VenueParts } from './venueScene';

/**
 * Brings the files of one venue from the app bundle to the renderer. React Native has no decoder for pictures inside a GLB, so the pictures are separate JPEG files;
 * on phones expo-gl uploads them from the Expo asset itself. Everything loaded here belongs to the caller, who frees it with `free`.
 */
export interface LoadedVenue {
  parts: VenueParts;
  /** Every picture, for uploading them one at a time before the first frame. */
  textures: readonly THREE.Texture[];
  free(): void;
}

type Wrap = 'tile' | 'clamp' | 'round';

async function open(ref: FileRef): Promise<Asset> {
  const asset = Asset.fromModule(ref);
  await asset.downloadAsync();
  return asset;
}

async function picture(ref: FileRef, wrap: Wrap, mipmaps = true): Promise<THREE.Texture> {
  const asset = await open(ref);
  let tex: THREE.Texture;
  if (Platform.OS === 'web') {
    tex = await new THREE.TextureLoader().loadAsync(asset.localUri ?? asset.uri);
  } else {
    tex = new THREE.Texture();
    (tex as unknown as { isDataTexture: boolean }).isDataTexture = true;
    (tex as unknown as { image: unknown }).image = { data: asset, width: asset.width ?? 512, height: asset.height ?? 512 };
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

async function model(ref: FileRef): Promise<GlbFile> {
  const asset = await open(ref);
  const res = await fetch(asset.localUri ?? asset.uri);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseGlb(await res.arrayBuffer());
}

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
  try {
    const [file, light, env] = await Promise.all([model(files.scene), picture(files.light, 'clamp', false).then(own), picture(files.env, 'round').then(own)]);
    const data = file.extras as unknown as VenueSceneData;
    const surfaces = new Map<string, THREE.Texture>();
    const models = new Map<string, { file: GlbFile; color: THREE.Texture; detail: THREE.Texture | null }>();
    let sky: THREE.Texture | null = null;

    const names = new Set(file.meshes[0]!.map((p) => p.extras.tex as string | undefined).filter((n): n is string => !!n));
    const jobs: Array<() => Promise<void>> = [];
    for (const n of names) {
      const ref = VENUE_SURFACES[n];
      if (ref !== undefined) jobs.push(async () => void surfaces.set(n, own(await picture(ref, VENUE_ART.has(n) ? 'clamp' : 'tile'))));
    }
    const skyRef = data.sky ? VENUE_SKIES[data.sky.name] : undefined;
    if (skyRef !== undefined) jobs.push(async () => void (sky = own(await picture(skyRef, 'round'))));
    for (const id of new Set(data.props.map((b) => b.m))) {
      const refs = VENUE_MODELS[id];
      if (!refs) continue;
      jobs.push(async () => {
        const [m, color, detail] = await Promise.all([model(refs[0]), picture(refs[1], 'tile').then(own), refs[2] === null ? null : picture(refs[2], 'tile').then(own)]);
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
  }
}

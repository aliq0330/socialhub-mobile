/**
 * The dances of the avatar creator ("Animasyon" tab): twenty looping clips the owner of an avatar picks, played on their avatar
 * on their profile page. Pure TypeScript (runs under `node --test`). The clips live in `assets/avatar-creator/<sex>/dances.glb`
 * under the name `dance.<id>` (the file is loaded only when a dance is played); sources and licence: assets/characters/THIRD_PARTY.md.
 */

/** Dance ids, in the order the tab shows them (easy, well-known ones first). */
export const DANCES = [
  'macarena',
  'ymca',
  'chicken',
  'kpop',
  'twist',
  'cabbagePatch',
  'armWave',
  'raiseRoof',
  'ribPops',
  'runningMan',
  'bodyWave',
  'kickStep',
  'slideStep',
  'salsa',
  'salsaTwirl',
  'rumba',
  'charleston',
  'shimSham',
  'rockette',
  'africanNoodle',
] as const;
export type DanceId = (typeof DANCES)[number];

const PREFIX = 'dance.';

export function isDanceId(v: unknown): v is DanceId {
  return typeof v === 'string' && (DANCES as readonly string[]).includes(v);
}

/** Name of a dance's clip inside `dances.glb`. */
export function danceClip(id: DanceId): string {
  return PREFIX + id;
}

/** Is this clip name one of the dance clips (they are in `dances.glb`, not in `anims.glb`)? */
export function isDanceClip(clip: string): boolean {
  return clip.startsWith(PREFIX) && isDanceId(clip.slice(PREFIX.length));
}

/** The clip an avatar plays: its chosen dance when it has one, else its idle clip. */
export function avatarClip(config: { idleClip: string; stylized?: { dance?: DanceId } }): string {
  const dance = config.stylized?.dance;
  return dance && isDanceId(dance) ? danceClip(dance) : config.idleClip;
}

/**
 * Files that may contain plain-text strings that are NOT run through `t()`. Every entry says why. The hardcoded-text check
 * (`npm test` and `npm run i18n:check`) ignores these files; anything else with user-visible text fails it.
 *
 * Adding a file here is a decision to record, not a way to silence the check. User-facing wording belongs in `locales/`.
 */
export interface AllowEntry {
  /** Matched against the repo-relative path. */
  pattern: RegExp;
  reason: string;
}

export const HARDCODED_TEXT_ALLOWLIST: readonly AllowEntry[] = [
  {
    pattern: /^src\/features\/venues\/engine\/venue-types\//,
    reason: 'Venue definitions are data. The English text is the fallback; every string is translated by id from venues.types.<venueId>.* (see venue-core/localize.ts).',
  },
  {
    pattern: /^src\/features\/venues\/engine\/venue-registry\/custom\.ts$/,
    reason: 'Default roles of custom venues; translated from venues.defaults.roles.* by venue-core/localize.ts.',
  },
  {
    pattern: /^src\/features\/avatar\/catalog\/catalog\.ts$/,
    reason: 'Avatar catalogue labels are data. Shown through catalogLabel(), translated from avatar.catalog.*.',
  },
  {
    pattern: /\/manifest\.ts$/,
    reason: 'Module names and descriptions are data. Shown through modules.<id>.name / .description (translateOr) with the English text as fallback.',
  },
  {
    pattern: /^src\/features\/world\/engine\/layouts\/index\.ts$/,
    reason: 'Landmark names on world maps are data. Shown through landmarkLabel(), translated from multiplayer.landmarks.*.',
  },
  {
    pattern: /^src\/features\/(chat|communities|events|games|social|voice|rewards)\/services\/[A-Za-z]+Service\.ts$/,
    reason: 'MOCK demo content (fake people, rooms, posts, events). It stands in for user-generated content, which is never translated.',
  },
  {
    pattern: /^src\/features\/avatar\/creator3d\/runtime\//,
    reason: 'Names inside the 3D files (node and clip names such as Hips, Idle) and a user-agent value for the glTF loader. Never shown to people.',
  },
  {
    pattern: /^src\/features\/(avatar\/creator3d\/engine\/animations|world\/rendering\/three\/roomAvatars)\.ts$/,
    reason: 'Tables of clip names inside assets/avatars/clips.glb. Shown to people only through avatarCreator.clip.* and multiplayer.interactions.*.',
  },
  { pattern: /^src\/features\/account\/services\/index\.ts$/, reason: 'MOCK demo profiles (user-generated content).' },
  { pattern: /^src\/features\/venues\/services\/mock\//, reason: 'MOCK demo rooms (user-generated content).' },
  { pattern: /^src\/features\/world\/services\/mock\//, reason: 'MOCK demo world content (user-generated content).' },
  { pattern: /^src\/core\/mock\//, reason: 'MOCK demo identity (user-generated content).' },
  { pattern: /^src\/features\/chat\/services\/mock\//, reason: 'MOCK demo conversations (user-generated content).' },
  { pattern: /^src\/features\/communities\/services\/mock\//, reason: 'MOCK demo communities (user-generated content).' },
  { pattern: /^src\/features\/friends\/services\/mock\//, reason: 'MOCK demo people and messages (user-generated content).' },
  {
    pattern: /^src\/features\/avatar\/domain\/animation\.ts$/,
    reason: 'Animation labels are the English fallback; shown through animationLabel(), translated from avatar.animations.*.',
  },
  { pattern: /^src\/features\/world\/engine\/mock\.ts$/, reason: 'MOCK demo bots and their chat lines (user-generated content).' },
  { pattern: /^src\/features\/games\/games\/categories\/engine\/book\.ts$/, reason: 'Word lists of the İsim Şehir game, one per word language of a room (data, like a dictionary); the room setting chooses, not the interface language.' },
  { pattern: /^src\/features\/games\/games\/(word_chain\/engine\/dictionary|categories\/engine\/atlas)\.ts$/, reason: 'Generated dictionaries of the word games, one per word language of a room (data on the server; never shown as text of the app).' },
  { pattern: /^src\/features\/games\/games\/trivia\/engine\/questions\.ts$/, reason: 'The questions of Bil Bakalım, each row in both languages (data, like the word lists): the screen picks the language of the interface. Server only, so never in locales/, which are part of the app.' },
  { pattern: /^src\/features\/world\/engine\/layout\.ts$/, reason: 'Developer diagnostics of layout validation; never shown to users.' },
  { pattern: /^src\/features\/venues\/engine\/venue-registry\/validate\.ts$/, reason: 'Developer diagnostics of venue definition validation; never shown to users.' },
  { pattern: /^src\/features\/avatar\/domain\/assetManifest\.ts$/, reason: 'Developer diagnostics of the asset-pack manifest check (licences, paths); never shown to users.' },
  { pattern: /^src\/features\/avatar\/domain\/sceneRecipe\.ts$/, reason: 'Developer errors for a missing 3D model id; never shown to users.' },
  { pattern: /^src\/features\/world\/engine\/registry\.ts$/, reason: 'Developer error for registering a duplicate layout; never shown to users.' },
  { pattern: /^src\/features\/venues\/services\/realtime\/supabaseRealtime\.ts$/, reason: 'Developer error of an unimplemented backend adapter; never shown to users.' },
  { pattern: /^src\/core\/config\//, reason: 'Developer configuration diagnostics (environment variables); never shown in the UI.' },
  { pattern: /^src\/services\/supabase\//, reason: 'Developer errors about missing configuration; never shown in the UI.' },
  { pattern: /^src\/core\/i18n\//, reason: 'The i18n system itself (language names are written in their own language on purpose).' },
  { pattern: /^src\/core\/theme\//, reason: 'Colour values, not text.' },
  { pattern: /\/characters\/(characterSpec|loadCharacter)\.ts$/, reason: 'Mesh and animation clip names inside the GLB files (technical identifiers).' },
  { pattern: /^src\/features\/world\/rendering\/three\/atmosphere\.ts$/, reason: 'GLSL shader source of the sky, sea, sand and gulls (GPU code, not text); never shown to users.' },
  {
    pattern: /^src\/features\/games\/games\/racing\/rendering\/(environment|trackMesh|trackDressing|effects|materials|racingView|shading|assets|scenery\/(blocks|kit|surfaces))\.ts$/,
    reason: 'GLSL shader source of SocialHub Racing (road, barriers, sky, terrain, sea, buildings, signs, crowd, glows, particles), built with template literals, and a three.js loader platform tag; never shown to users.',
  },
  { pattern: /^src\/features\/games\/games\/subway\/rendering\//, reason: 'GLSL shader source and debug names of the 3D objects of Rüzgâr Kuryeleri; never shown to users.' },
  {
    pattern: /^src\/features\/games\/games\/okey\/engine\/bots\.ts$/,
    reason: 'Okey computer players sit under plain first names, like any other player name (user-generated content, never translated).',
  },
  {
    pattern: /^src\/features\/homes\/rendering\/(materials|people|sky|post|glsl|surfaces|light\/gi)\.ts$/,
    reason: 'GLSL shader source of the home builder (surfaces, light, sky, water, glass, effects); never shown to users.',
  },
  { pattern: /^src\/features\/map\/rendering\/(paint|water|fall|post|noise)\.ts$/, reason: 'GLSL shader source of the world map (GPU code, not text); never shown to users.' },
  { pattern: /^src\/features\/places\/engine\/(barista|clubStaff)\.ts$/, reason: 'Names of movements in assets/avatars (Idle, Walk). What they say is a key of places.barista.*, bartender.*, houseDj.* and doorman.*.' },
  { pattern: /^src\/features\/world\/rendering\/three\/danceLights\.ts$/, reason: 'GLSL shader source of the beams and the smoke of the night club (GPU code, not text); never shown to users.' },
  { pattern: /^src\/features\/places\/engine\/(films|tracks|cafeMusic)\.ts$/, reason: 'Titles of films and tracks and the names their licences ask for: proper names, the same in every language.' },
];

export function allowReason(file: string): string | null {
  const hit = HARDCODED_TEXT_ALLOWLIST.find((e) => e.pattern.test(file));
  return hit ? hit.reason : null;
}

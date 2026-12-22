/**
 * Bringing a garment from the studio into the app (pure: no file access, so the checks and the text changes are tested in node).
 *
 * A package (`*.garment.json`, the studio's "Gönder" or "İndir") is checked against the app's own rules for garment files
 * (`creator3d/__tests__/avatars.test.ts`, RULES M.5): one skinned mesh on exactly the body's 52 joints and inverse bind matrices,
 * at most 12,000 triangles, a GLB under 600 KB, UVs, a body mask for that body, two square power-of-two JPEGs under 300 KB.
 * Registering it is a set of text changes to the files that list garments; each one fails loudly if its anchor is not found.
 */
import { readAccessor, readGlb, type Glb } from '../engine/glb.ts';
import { ID_PATTERN, type GarmentPackage } from '../engine/export.ts';
import { fromBase64 } from '../engine/hide.ts';
import { LIMITS, SLOTS, type Slot } from '../engine/params.ts';

export type Sex = 'female' | 'male';

export interface CheckedPackage {
  id: string;
  sex: Sex;
  slot: Slot;
  names: { tr: string; en: string };
  glb: Uint8Array;
  base: Uint8Array;
  normal: Uint8Array;
  triangles: number;
  source: { fileName: string; triangles: number };
  createdAt: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Reads and checks the package's own fields (not yet the GLB against the body). Throws with every problem found. */
export function parsePackage(json: string): CheckedPackage {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('the package is not JSON');
  }
  const bad: string[] = [];
  if (!isObj(raw)) throw new Error('the package is not an object');
  const p = raw as Partial<GarmentPackage> & Record<string, unknown>;
  if (p.format !== 'socialhub-garment') bad.push(`format ${JSON.stringify(p.format)} is not "socialhub-garment"`);
  if (p.version !== 1) bad.push(`version ${JSON.stringify(p.version)} is not 1`);
  const meta: Record<string, unknown> = isObj(p.meta) ? p.meta : {};
  const id = typeof meta.id === 'string' ? meta.id : '';
  const sex = meta.sex === 'female' || meta.sex === 'male' ? meta.sex : null;
  const slot = (SLOTS as readonly unknown[]).includes(meta.slot) ? (meta.slot as Slot) : null;
  if (!ID_PATTERN.test(id)) bad.push(`id ${JSON.stringify(id)} does not match <sex>_<slot>_<words>`);
  if (!sex) bad.push(`sex ${JSON.stringify(meta.sex)} is not female or male`);
  if (!slot) bad.push(`slot ${JSON.stringify(meta.slot)} is not one of ${SLOTS.join(', ')}`);
  if (sex && slot && ID_PATTERN.test(id) && !id.startsWith(`${sex}_${slot}_`)) bad.push(`id ${id} does not start with ${sex}_${slot}_`);
  if (id.length > 64) bad.push('id is longer than 64 characters');
  const names = isObj(meta.names) ? meta.names : {};
  const tr = typeof names.tr === 'string' ? names.tr.trim() : '';
  const en = typeof names.en === 'string' ? names.en.trim() : '';
  for (const [lang, n] of [['tr', tr], ['en', en]] as const) {
    if (!n) bad.push(`the ${lang} name is empty`);
    else if (n.length > 60) bad.push(`the ${lang} name is longer than 60 characters`);
    // names go into TypeScript string literals and a Markdown table: no line breaks or control characters
    else if (/[\u0000-\u001f\u007f|`]/.test(n)) bad.push(`the ${lang} name holds a control character, | or \``);
  }
  const bytes = (k: 'glb' | 'base' | 'normal'): Uint8Array => {
    const v = p[k];
    if (typeof v !== 'string' || !v) {
      bad.push(`${k} is missing`);
      return new Uint8Array(0);
    }
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(v)) {
      bad.push(`${k} is not base64`);
      return new Uint8Array(0);
    }
    return fromBase64(v);
  };
  const glb = bytes('glb'), base = bytes('base'), normal = bytes('normal');
  const src = isObj(meta.source) ? meta.source : {};
  if (bad.length) throw new Error(`the package was refused:\n- ${bad.join('\n- ')}`);
  return {
    id, sex: sex!, slot: slot!, names: { tr, en }, glb, base, normal,
    triangles: typeof meta.triangles === 'number' ? meta.triangles : 0,
    source: { fileName: typeof src.fileName === 'string' ? src.fileName : '', triangles: typeof src.triangles === 'number' ? src.triangles : 0 },
    createdAt: typeof meta.createdAt === 'string' ? meta.createdAt : '',
  };
}

/** Width and height of a JPEG (its first SOF marker), or null when it is not a JPEG. */
export function jpegSize(b: Uint8Array): [number, number] | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1]!;
    const length = (b[i + 2]! << 8) | b[i + 3]!;
    if (marker >= 0xc0 && marker <= 0xc3) return [(b[i + 7]! << 8) | b[i + 8]!, (b[i + 5]! << 8) | b[i + 6]!];
    i += 2 + length;
  }
  return null;
}

function trianglesOf(g: Glb): number {
  const prim = g.doc.meshes?.[0]?.primitives?.[0];
  return prim?.indices === undefined ? 0 : readAccessor(g, prim.indices).count / 3;
}

/** Checks the garment GLB and pictures against the body they were fitted to (the body's GLB bytes). Throws with every problem. */
export function checkFiles(pkg: CheckedPackage, bodyBytes: Uint8Array): { triangles: number; hidden: number } {
  const bad: string[] = [];
  let g: Glb;
  try {
    g = readGlb(pkg.glb);
  } catch (e) {
    throw new Error(`the garment GLB cannot be read: ${e instanceof Error ? e.message : String(e)}`);
  }
  const body = readGlb(bodyBytes);
  const doc = g.doc;
  if (pkg.glb.length > LIMITS.maxGlbBytes) bad.push(`GLB is ${pkg.glb.length} bytes (limit ${LIMITS.maxGlbBytes})`);
  if (doc.meshes?.length !== 1) bad.push(`${doc.meshes?.length ?? 0} meshes (one expected)`);
  if (doc.skins?.length !== 1) bad.push(`${doc.skins?.length ?? 0} skins (one expected)`);
  if (doc.images?.length || doc.animations?.length) bad.push('the GLB carries pictures or animations (they are separate files / the body\'s clips)');
  const joints = doc.skins?.[0]?.joints.map((j) => doc.nodes?.[j]?.name) ?? [];
  const bodyJoints = body.doc.skins![0]!.joints.map((j) => body.doc.nodes![j]!.name);
  if (JSON.stringify(joints) !== JSON.stringify(bodyJoints)) bad.push(`its joints are not the ${pkg.sex}'s ${bodyJoints.length} joints`);
  if (JSON.stringify((doc.nodes ?? []).map((n) => n.name)) !== JSON.stringify((body.doc.nodes ?? []).map((n) => n.name))) bad.push(`its nodes are not the ${pkg.sex}'s`);
  const ibm = doc.skins?.[0]?.inverseBindMatrices;
  if (ibm === undefined) bad.push('no inverse bind matrices');
  else {
    const a = readAccessor(g, ibm).data, b = readAccessor(body, body.doc.skins![0]!.inverseBindMatrices!).data;
    if (a.length !== b.length || a.some((v, i) => Math.abs(v - b[i]!) > 1e-6)) bad.push(`its inverse bind matrices are not the ${pkg.sex}'s`);
  }
  const prim = doc.meshes?.[0]?.primitives?.[0];
  for (const attr of ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0']) if (prim?.attributes?.[attr] === undefined) bad.push(`no ${attr}`);
  const triangles = trianglesOf(g);
  if (!triangles) bad.push('no triangles');
  if (triangles > LIMITS.maxTriangles) bad.push(`${triangles} triangles (limit ${LIMITS.maxTriangles})`);
  let hidden = 0;
  const ex = (doc.meshes?.[0]?.extras ?? {}) as { hidesBodyTriangles?: { count?: unknown; mask?: unknown } };
  const mask = ex.hidesBodyTriangles;
  const bodyTriangles = trianglesOf(body);
  if (!mask || mask.count !== bodyTriangles || typeof mask.mask !== 'string') bad.push(`no body mask for the ${pkg.sex}'s ${bodyTriangles} triangles`);
  else {
    const bits = fromBase64(mask.mask);
    if (bits.length !== Math.ceil(bodyTriangles / 8)) bad.push('the body mask has the wrong length');
    for (const x of bits) for (let k = 0; k < 8; k += 1) hidden += (x >> k) & 1;
  }
  for (const [kind, pic] of [['base', pkg.base], ['normal', pkg.normal]] as const) {
    const size = jpegSize(pic);
    if (!size) bad.push(`the ${kind} picture is not a JPEG`);
    else if (size[0] !== size[1] || (size[0] & (size[0] - 1)) !== 0 || size[0] > 1024) bad.push(`the ${kind} picture is ${size[0]}x${size[1]} (square, a power of two, at most 1024)`);
    if (pic.length >= LIMITS.maxPictureBytes) bad.push(`the ${kind} picture is ${pic.length} bytes (limit ${LIMITS.maxPictureBytes})`);
  }
  if (bad.length) throw new Error(`the garment files were refused:\n- ${bad.join('\n- ')}`);
  return { triangles, hidden };
}

// ---------- the registry: text changes

/** The repository files the registry changes (paths from the repository root). */
export const REGISTRY_FILES = {
  types: 'src/features/avatar/creator3d/engine/types.ts',
  clothes: 'src/features/avatar/creator3d/engine/clothes.ts',
  assets: 'src/features/avatar/creator3d/runtime/avatarAssets.ts',
  tr: 'src/core/i18n/locales/tr/avatarCreator.ts',
  en: 'src/core/i18n/locales/en/avatarCreator.ts',
  thirdParty: 'assets/avatars/THIRD_PARTY.md',
} as const;
export type RegistryFile = keyof typeof REGISTRY_FILES;

const lit = (s: string) => JSON.stringify(s);

function once(text: string, re: RegExp, what: string): RegExpExecArray {
  const m = re.exec(text);
  if (!m) throw new Error(`${what}: the place to edit was not found (has the file changed shape?)`);
  return m;
}

/** True when the id is already in the registry (its id list). */
export function isRegistered(typesText: string, id: string): boolean {
  const m = once(typesText, /export const CLOTH_IDS = \[([^\]]*)\] as const;/, REGISTRY_FILES.types);
  return m[1]!.includes(`'${id}'`);
}

export function addToTypes(text: string, id: string): string {
  const m = once(text, /export const CLOTH_IDS = \[([^\]]*)\] as const;/, REGISTRY_FILES.types);
  const ids = m[1]!.split(',').map((s) => s.trim()).filter(Boolean);
  if (ids.includes(`'${id}'`)) return text;
  return text.replace(m[0], `export const CLOTH_IDS = [\n${[...ids, `'${id}'`].map((x) => `  ${x},\n`).join('')}] as const;`);
}

export function addToClothes(text: string, pkg: Pick<CheckedPackage, 'id' | 'slot' | 'sex'>): string {
  const m = once(text, /export const CLOTHES: readonly ClothDef\[\] = \[\n([\s\S]*?)\n\];/, REGISTRY_FILES.clothes);
  if (m[1]!.includes(`id: '${pkg.id}'`)) return text;
  return text.replace(m[0], `export const CLOTHES: readonly ClothDef[] = [\n${m[1]}\n  { id: '${pkg.id}', slot: '${pkg.slot}', sex: '${pkg.sex}' },\n];`);
}

export function addToAssets(text: string, id: string): string {
  const m = once(text, /export const CLOTH_FILES: Readonly<Record<ClothId, ClothFiles>> = \{\n([\s\S]*?)\n\};/, REGISTRY_FILES.assets);
  if (m[1]!.includes(`  ${id}: {`)) return text;
  const req = (f: string) => `require('../../../../../assets/avatars/clothes/${f}')`;
  const entry = `  ${id}: {\n    mesh: ${req(`${id}.glb`)},\n    base: ${req(`${id}_base.jpg`)},\n    normal: ${req(`${id}_normal.jpg`)},\n  },`;
  return text.replace(m[0], `export const CLOTH_FILES: Readonly<Record<ClothId, ClothFiles>> = {\n${m[1]}\n${entry}\n};`);
}

/** The garment's name in one language's `cloth` table (replaced when the id is already there). */
export function addName(text: string, id: string, name: string, file: string): string {
  const m = once(text, /\n  cloth: \{\n([\s\S]*?)\n  \},/, file);
  const lines = m[1]!.split('\n').filter((l) => !l.trimStart().startsWith(`${id}:`));
  lines.push(`    ${id}: ${lit(name)},`);
  return text.replace(m[0], `\n  cloth: {\n${lines.join('\n')}\n  },`);
}

/** The licence rows (RULES A.7): the GLB and its two pictures, after the last garment row. */
export function addThirdParty(text: string, pkg: CheckedPackage, triangles: number): string {
  if (text.includes(`| \`clothes/${pkg.id}.glb\` |`)) return text;
  const lines = text.split('\n');
  let last = -1;
  // the table of the free clothes is written whole by tools/free-clothes/register.py: a studio garment never goes into it
  const free = lines.findIndex((l) => l.startsWith('<!-- free-clothes:start'));
  lines.forEach((l, i) => {
    if (l.startsWith('| `clothes/') && (free < 0 || i < free)) last = i;
  });
  if (last < 0) throw new Error(`${REGISTRY_FILES.thirdParty}: no garment row to add after`);
  const date = /^\d{4}-\d{2}-\d{2}/.exec(pkg.createdAt)?.[0] ?? 'unknown date';
  const file = pkg.source.fileName ? `as \`${pkg.source.fileName.replace(/[`|]/g, '')}\`` : 'as a GLB';
  const what = { top: 'top', bottom: 'bottom', shoes: 'pair of shoes', hair: 'hair' }[pkg.slot];
  const whose = pkg.sex === 'female' ? "woman's" : "man's";
  const rows = [
    `| \`clothes/${pkg.id}.glb\` | The ${whose} ${what} "${pkg.names.en}": a Meshy model supplied by the owner ${file}` +
      `${pkg.source.triangles ? ` (${pkg.source.triangles.toLocaleString('en-US')} triangles)` : ''}, fitted to the ${pkg.sex === 'female' ? 'woman' : 'man'} in the garment studio (\`tools/garment-studio\`, sent ${date}): ` +
      `${triangles.toLocaleString('en-US')} triangles, skinned with the body's weights | Generated by the owner with **Meshy AI**. Same licence status as the rest of this file |`,
    `| \`clothes/${pkg.id}_base.jpg\`, \`clothes/${pkg.id}_normal.jpg\` | The ${what}'s colour and normal map | Made by the garment studio from the owner's file (its own pictures, or the studio's procedural knit) |`,
  ];
  lines.splice(last + 1, 0, ...rows);
  return lines.join('\n');
}

/** Every text change of the registry, applied to the current texts. */
export function registryChanges(texts: Record<RegistryFile, string>, pkg: CheckedPackage, triangles: number): Record<RegistryFile, string> {
  return {
    types: addToTypes(texts.types, pkg.id),
    clothes: addToClothes(texts.clothes, pkg),
    assets: addToAssets(texts.assets, pkg.id),
    tr: addName(texts.tr, pkg.id, pkg.names.tr, REGISTRY_FILES.tr),
    en: addName(texts.en, pkg.id, pkg.names.en, REGISTRY_FILES.en),
    thirdParty: addThirdParty(texts.thirdParty, pkg, triangles),
  };
}

/** The limit of the whole `assets/avatars` folder (RULES M.3, tested by the app): 46 MB since 2026-12-22 (the owner's requests: 80 free clothes and hairs, then the themed costumes). */
export const AVATAR_FOLDER_LIMIT = 46 * 1024 * 1024;

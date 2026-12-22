/**
 * The body triangles a garment covers (pure, no three.js). `tools/avatars/fit_garment.py` stores them in the garment mesh's
 * glTF `extras.hidesBodyTriangles` as `{ count, mask }`: `count` is the body's triangle count, `mask` a base64 bit mask (bit t of
 * byte t >> 3, lowest bit first). While the garment is worn these triangles are left out of the body's index, so nothing of the
 * body (or the underwear painted on it) pokes through the garment in any pose.
 */
export interface BodyMask {
  count: number;
  mask: string;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 to bytes (Hermes has no reliable `atob` on every version, so it is done here). Unknown characters are skipped. */
export function decodeBase64(text: string): Uint8Array {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let bits = 0;
  let value = 0;
  let o = 0;
  for (let i = 0; i < clean.length; i += 1) {
    value = (value << 6) | B64.indexOf(clean[i]!);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o] = (value >> bits) & 0xff;
      o += 1;
    }
  }
  return out.subarray(0, o);
}

/** Reads `extras.hidesBodyTriangles` (three.js puts mesh extras into `userData`); anything malformed reads as no mask. */
export function readBodyMask(userData: unknown): BodyMask | null {
  const raw = (userData as { hidesBodyTriangles?: unknown } | null | undefined)?.hidesBodyTriangles as { count?: unknown; mask?: unknown } | undefined;
  if (!raw || typeof raw.count !== 'number' || typeof raw.mask !== 'string' || !Number.isInteger(raw.count) || raw.count <= 0) return null;
  return { count: raw.count, mask: raw.mask };
}

/**
 * The body index without the masked triangles. Returns null (draw the whole body) when the mask was made for another body
 * (a different triangle count) or is too short for it.
 */
export function maskBodyIndex<T extends Uint16Array | Uint32Array>(index: T, mask: BodyMask): T | null {
  const triangles = Math.floor(index.length / 3);
  if (mask.count !== triangles) return null;
  const bits = decodeBase64(mask.mask);
  if (bits.length < Math.ceil(triangles / 8)) return null;
  let kept = 0;
  for (let t = 0; t < triangles; t += 1) if (!((bits[t >> 3]! >> (t & 7)) & 1)) kept += 1;
  const out = new (index.constructor as { new (n: number): T })(kept * 3);
  let o = 0;
  for (let t = 0; t < triangles; t += 1) {
    if ((bits[t >> 3]! >> (t & 7)) & 1) continue;
    out[o] = index[t * 3]!;
    out[o + 1] = index[t * 3 + 1]!;
    out[o + 2] = index[t * 3 + 2]!;
    o += 3;
  }
  return out;
}

/**
 * Which triangle of the body as it was made each triangle of this mesh lies on (`extras.bodyTriangles` of a body or a head of
 * `tools/avatars/heads/`: `{ count, of }`, `of` = base64 of one little-endian 16-bit number per triangle). The garments' masks speak of those.
 */
export interface TriangleSource {
  count: number;
  of: Uint16Array;
}

export function readTriangleSource(userData: unknown): TriangleSource | null {
  const raw = (userData as { bodyTriangles?: unknown } | null | undefined)?.bodyTriangles as { count?: unknown; of?: unknown } | undefined;
  if (!raw || typeof raw.count !== 'number' || typeof raw.of !== 'string' || !Number.isInteger(raw.count) || raw.count <= 0) return null;
  const bytes = decodeBase64(raw.of);
  const of = new Uint16Array(bytes.length >> 1);
  for (let i = 0; i < of.length; i += 1) of[i] = bytes[i * 2]! | (bytes[i * 2 + 1]! << 8);
  return { count: raw.count, of };
}

/** The index without the triangles of any of the masks (each garment worn hides its own); null: nothing to hide. Masks made for another body are skipped. */
export function maskBodyIndexAll<T extends Uint16Array | Uint32Array>(index: T, masks: readonly BodyMask[], source: TriangleSource | null = null): T | null {
  const triangles = Math.floor(index.length / 3);
  const count = source?.count ?? triangles;
  if (source && source.of.length !== triangles) return null;
  // the union of the masks as one mask over the original triangles, then one pass
  const union = new Uint8Array(Math.ceil(count / 8));
  let any = false;
  for (const m of masks) {
    if (m.count !== count) continue;
    const bits = decodeBase64(m.mask);
    if (bits.length < union.length) continue;
    for (let i = 0; i < union.length; i += 1) union[i]! |= bits[i]!;
    any = true;
  }
  if (!any) return null;
  if (!source) return maskBodyIndex(index, { count, mask: encodeBase64(union) });
  const kept: number[] = [];
  for (let t = 0; t < triangles; t += 1) {
    const s = source.of[t]!;
    if (!((union[s >> 3]! >> (s & 7)) & 1)) kept.push(index[t * 3]!, index[t * 3 + 1]!, index[t * 3 + 2]!);
  }
  return kept.length === index.length ? null : new (index.constructor as { new (values: number[]): T })(kept);
}

/** Bytes to base64 (the inverse of `decodeBase64`). */
export function encodeBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    out += B64[a >> 2]! + B64[((a & 3) << 4) | (b >> 4)]!;
    out += i + 1 < bytes.length ? B64[((b & 15) << 2) | (c >> 6)]! : '=';
    out += i + 2 < bytes.length ? B64[c & 63]! : '=';
  }
  return out;
}

/** How a garment's pictures are drawn (`extras.garmentLook` of its mesh; absent: the knit of `fit_garment.py`). */
export interface GarmentLook {
  /** `repeat`: a tiling picture (knit); `clamp`: one picture over the UV square (a garment painted by Meshy). */
  wrap: 'repeat' | 'clamp';
  roughness: number;
  metalness: number;
  /** Only with an `alpha` picture (hair cards, lace): texels below this are not drawn. */
  alphaTest?: number;
  /** Trousers that fall over the shoes: the height of their hem (body file units). See `indexBelow`. */
  hem?: number;
}

export const DEFAULT_GARMENT_LOOK: GarmentLook = { wrap: 'repeat', roughness: 0.95, metalness: 0 };

/** Reads `extras.garmentLook`; null when it is absent or not an object. Bad fields take the defaults. */
export function readGarmentLook(userData: unknown): GarmentLook | null {
  const raw = (userData as { garmentLook?: unknown } | null | undefined)?.garmentLook as { wrap?: unknown; roughness?: unknown; metalness?: unknown; alphaTest?: unknown; hem?: unknown } | undefined;
  if (!raw || typeof raw !== 'object') return null;
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
  const look: GarmentLook = { wrap: raw?.wrap === 'clamp' ? 'clamp' : 'repeat', roughness: num(raw?.roughness, 0.95), metalness: num(raw?.metalness, 0) };
  if (typeof raw.alphaTest === 'number' && raw.alphaTest > 0 && raw.alphaTest < 1) look.alphaTest = raw.alphaTest;
  if (typeof raw.hem === 'number' && raw.hem > 0 && raw.hem < 1) look.hem = raw.hem;
  return look;
}

/** How far above a trouser hem a shoe is still drawn (body file units): the hem moves a little over the shaft in a stride. */
export const HEM_OVERLAP = 0.03;

/**
 * The triangles that reach below `top` (any corner's y under it). A boot worn under trousers keeps only what shows below the hem,
 * so its shaft never pokes through the fabric. `heights` is the y of every vertex. Null when nothing has to go.
 */
export function indexBelow<T extends Uint16Array | Uint32Array>(index: T, heights: (vertex: number) => number, top: number): T | null {
  const kept: number[] = [];
  for (let i = 0; i + 2 < index.length; i += 3) {
    const a = index[i]!;
    const b = index[i + 1]!;
    const c = index[i + 2]!;
    if (Math.min(heights(a), heights(b), heights(c)) < top) kept.push(a, b, c);
  }
  if (kept.length === index.length) return null;
  return new (index.constructor as { new (values: number[]): T })(kept);
}

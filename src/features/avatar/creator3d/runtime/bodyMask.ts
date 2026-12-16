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

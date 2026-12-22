/** The list at the start of a venue pack (tools/venues/packs.mjs writes them). Pure: the reading itself is in packFile.ts. */
export interface PackEntry {
  /** Where the file starts, counted from the start of the pack. */
  offset: number;
  bytes: number;
  /** Of a picture; 0 for a model. */
  width: number;
  height: number;
}

export type PackIndex = ReadonlyMap<string, PackEntry>;

/** Enough for the list of every pack; a longer one asks for a second read. */
export const PACK_HEAD_BYTES = 32768;

/** The number of bytes the list and its header take, or an error when this is no pack. */
export function packHeadSize(data: ArrayBuffer): number {
  const dv = new DataView(data);
  if (data.byteLength < 8 || dv.getUint32(0, false) !== 0x53485650) throw new Error('not a venue pack');
  return 8 + dv.getUint32(4, true);
}

/** `data` holds at least the first `packHeadSize` bytes of the pack. */
export function readPackIndex(data: ArrayBuffer): PackIndex {
  const start = packHeadSize(data);
  const text = new Uint8Array(data, 8, start - 8);
  let json = '';
  for (let i = 0; i < text.length; i += 4096) json += String.fromCharCode(...text.subarray(i, i + 4096));
  const list = JSON.parse(json) as Record<string, [number, number, number, number]>;
  return new Map(Object.entries(list).map(([name, [offset, bytes, width, height]]) => [name, { offset: start + offset, bytes, width, height }]));
}

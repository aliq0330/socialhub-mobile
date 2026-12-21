/**
 * The studio's worker: reads one garment file per slot (top, bottom, shoes and hair can be worn at once), keeps one fit job per
 * body for each (so a slider only redoes the stage it touches), makes the pictures with OffscreenCanvas and writes the package.
 * Everything heavy runs here; the page stays responsive.
 */
import { loadBody, type Body } from '../engine/body.ts';
import { readSourceMesh, type SourceImage, type SourceMesh } from '../engine/glb.ts';
import { writeGarmentGlb, ID_PATTERN, type GarmentLook, type GarmentPackage } from '../engine/export.ts';
import { toBase64 } from '../engine/hide.ts';
import { bakeAtlas, blendNormals, encodeDetail, flipGreen, sampleDetail, scaleDetail, type AtlasBake, type DetailBake, type DetailSamples, type Picture } from '../engine/bake.ts';
import { knitPictures } from '../engine/knit.ts';
import { bodyDefaults, makeFromBody, quiltPictures, type MadeGarment } from '../engine/fromBody.ts';
import { FitError, geometryKey, LIMITS, type FitParams, type Slot } from '../engine/params.ts';
import { FitJob, prepareSource, topologyKey, type FitResult, type UvMode } from '../engine/pipeline.ts';
import { simplifierReady, simplifyMesh } from '../engine/simplify.ts';
import { fileResolver } from './files.ts';
import type { DetailState, FromWorker, Pictures, Sex, SourceInfo, ToWorker } from './protocol.ts';

interface Loaded {
  src: SourceMesh;
  info: SourceInfo;
  picture: ImageBitmap | null;
  normalPicture: ImageBitmap | null;
  jobs: Map<string, FitJob>;
  prepared: ReturnType<typeof prepareSource>;
  /** the full surface sampled into the picture (per picture size), and the last normal map made from it */
  samples: DetailSamples | null;
  baked: { key: string; bake: DetailBake } | null;
  /** tops and bottoms: the file baked into the garment's own atlas */
  atlas: { key: string; bake: AtlasBake } | null;
  /** the file's pictures as pixels (at most 2048 px a side), for the atlas */
  pixels: { colour: Picture | null; normal: Picture | null } | null;
}

const scope = self as unknown as { postMessage(m: FromWorker, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent<ToWorker>) => void) | null; location: Location };
const bodies = new Map<Sex, Promise<Body>>();
/** the file of each slot, and its last fit */
const files = new Map<Slot, Loaded>();
const lastFits = new Map<Slot, { key: string; prm: string; result: FitResult }>();
/** slots whose garment is made from the body (no file), and the last one made */
const made = new Map<Slot, { key: string; prm: string; garment: MadeGarment } | null>();
/** the navy of the puffer coat: a made garment's colour until the owner picks one */
const MADE_COLOUR: [number, number, number] = [30, 38, 70];

function fileOf(slot: Slot): Loaded {
  const l = files.get(slot);
  if (!l) throw new Error(`no garment file in slot ${slot}`);
  return l;
}

function post(m: FromWorker, transfer: Transferable[] = []): void {
  scope.postMessage(m, transfer);
}

const fileUrl = fileResolver(scope.location.href);

function body(sex: Sex): Promise<Body> {
  let p = bodies.get(sex);
  if (!p) {
    p = fileUrl(`${sex}.glb`)
      .then((u) => fetch(u))
      .then((r) => {
        if (!r.ok) throw new Error(`body ${sex}: HTTP ${r.status}`);
        return r.arrayBuffer();
      })
      .then((b) => loadBody(sex, new Uint8Array(b)));
    bodies.set(sex, p);
    p.catch(() => bodies.delete(sex));
  }
  return p;
}

async function bitmapOf(img: SourceImage | null): Promise<ImageBitmap | null> {
  if (!img) return null;
  try {
    return await createImageBitmap(new Blob([img.bytes.slice().buffer as ArrayBuffer], { type: img.mime }));
  } catch {
    return null;
  }
}

/** Mean colour of the picture over the garment's own triangles (the picture's unused margins are left out). */
function meanColour(src: SourceMesh, picture: ImageBitmap | null): [number, number, number] {
  const f = src.colour;
  if (!picture || !src.uv) return [Math.round(f[0] * 255), Math.round(f[1] * 255), Math.round(f[2] * 255)];
  const S = 256;
  const c = new OffscreenCanvas(S, S);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(picture, 0, 0, S, S);
  const px = g.getImageData(0, 0, S, S).data;
  const nt = src.idx.length / 3;
  const step = Math.max(1, Math.floor(nt / 6000));
  let r = 0, gg = 0, b = 0, n = 0;
  for (let t = 0; t < nt; t += step) {
    let u = 0, v = 0;
    for (let k = 0; k < 3; k += 1) {
      const i = src.idx[t * 3 + k]!;
      u += src.uv[i * 2]!;
      v += src.uv[i * 2 + 1]!;
    }
    u = u / 3 - Math.floor(u / 3);
    v = v / 3 - Math.floor(v / 3);
    const o = (Math.min(S - 1, Math.floor(v * S)) * S + Math.min(S - 1, Math.floor(u * S))) * 4;
    r += px[o]!;
    gg += px[o + 1]!;
    b += px[o + 2]!;
    n += 1;
  }
  return [Math.round((r / n) * f[0]), Math.round((gg / n) * f[1]), Math.round((b / n) * f[2])];
}

async function jpeg(canvas: OffscreenCanvas): Promise<ArrayBuffer> {
  let q = 0.9;
  for (;;) {
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: q });
    if (blob.size <= LIMITS.maxPictureBytes || q <= 0.45) return blob.arrayBuffer();
    q -= 0.08;
  }
}

function flat(size: number, rgb: readonly number[]): OffscreenCanvas {
  const c = new OffscreenCanvas(size, size);
  const g = c.getContext('2d')!;
  g.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  g.fillRect(0, 0, size, size);
  return c;
}

function fromPixels(size: number, px: Uint8ClampedArray): OffscreenCanvas {
  const c = new OffscreenCanvas(size, size);
  c.getContext('2d')!.putImageData(new ImageData(px as Uint8ClampedArray<ArrayBuffer>, size, size), 0, 0);
  return c;
}

function pixelsOf(bmp: ImageBitmap, size: number): Uint8ClampedArray {
  const c = new OffscreenCanvas(size, size);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(bmp, 0, 0, size, size);
  return g.getImageData(0, 0, size, size).data;
}

/**
 * The file's fine geometry as a normal map at full strength (cached: the full surface is sampled once per picture size, the map
 * is made again only when the triangle budget or the placement changes the garment's parts).
 */
function detailBake(slot: Slot, prm: FitParams, seq: number): DetailBake {
  const l = fileOf(slot);
  const last = lastFits.get(slot);
  const S = prm.textureSize;
  const job = last ? l.jobs.get(last.key) : undefined;
  const key = `${last?.key}|${topologyKey(prm)}|${S}`;
  if (l.baked && l.baked.key === key) return l.baked.bake;
  if (!l.samples || l.samples.size !== S) {
    post({ t: 'progress', seq, stage: 'detail', f: 0.9 });
    l.samples = null;
    l.samples = sampleDetail(l.prepared.full, S);
  }
  const ref = simplifyMesh(l.prepared.mesh, prm.triangles);
  const bake = encodeDetail(l.samples, ref, job?.topologyMesh ?? null);
  l.baked = { key, bake };
  return bake;
}

function pictureOf(bmp: ImageBitmap | null): Picture | null {
  if (!bmp) return null;
  const k = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const c = new OffscreenCanvas(w, h);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(bmp, 0, 0, w, h);
  return { width: w, height: h, data: g.getImageData(0, 0, w, h).data };
}

/** Tops and bottoms: the file's surface and pictures baked into the garment's atlas (cached per garment shape and size). */
function atlasBake(slot: Slot, prm: FitParams, seq: number): AtlasBake {
  const l = fileOf(slot);
  const last = lastFits.get(slot);
  const S = prm.textureSize;
  const job = last ? l.jobs.get(last.key) : undefined;
  const key = `${last?.key}|${topologyKey(prm)}|${S}`;
  if (l.atlas && l.atlas.key === key) return l.atlas.bake;
  const a = job?.atlasTarget;
  if (!a) throw new Error('atlas: no garment fitted');
  post({ t: 'progress', seq, stage: 'detail', f: 0.9 });
  if (!l.pixels) l.pixels = { colour: pictureOf(l.picture), normal: pictureOf(l.normalPicture) };
  const bake = bakeAtlas({ hi: l.prepared.full, low: a.low, rest: a.rest, chart: a.chart, size: S, picture: l.pixels.colour, normalPicture: l.pixels.normal, turned: a.turned });
  l.atlas = { key, bake };
  return bake;
}

const FLAT_NORMAL = [128, 128, 255];

/** A garment made from the body: its own atlas, one colour (tinted) and the quilting as the normal map. */
async function madePictures(slot: Slot, prm: FitParams, seq: number): Promise<Pictures> {
  const g = made.get(slot);
  if (!g) throw new Error('made: no garment made yet');
  post({ t: 'progress', seq, stage: 'detail', f: 0.9 });
  const S = prm.textureSize;
  const colour = (prm.knitColour ?? MADE_COLOUR).map((c, k) => Math.min(255, c * prm.tint[k]!));
  const q = quiltPictures(g.garment.mesh, await body(g.key.startsWith('male') ? 'male' : 'female'), g.garment.quilt, colour, 0.006 * prm.detail, S);
  const [b, n] = await Promise.all([jpeg(fromPixels(S, q.base)), jpeg(fromPixels(S, q.normal))]);
  return { base: b, normal: n, baseBytes: b.byteLength, normalBytes: n.byteLength, wrap: 'clamp', detail: { state: 'made', covered: q.covered, quilted: g.garment.quilt.spacing > 0 } };
}

async function pictures(slot: Slot, prm: FitParams, uvMode: UvMode, seq: number): Promise<Pictures> {
  if (made.has(slot)) return madePictures(slot, prm, seq);
  const S = prm.textureSize;
  const loaded = fileOf(slot);
  const info = loaded.info;
  let base: OffscreenCanvas, normal: OffscreenCanvas;
  let detail: DetailState;
  const f = loaded.src.colour;
  const tint = [prm.tint[0] * f[0], prm.tint[1] * f[1], prm.tint[2] * f[2]];
  const tinted = (px: Uint8ClampedArray) => {
    if (tint.some((x) => Math.abs(x - 1) > 1e-3)) for (let i = 0; i < px.length; i += 4) {
      px[i] = px[i]! * tint[0]!;
      px[i + 1] = px[i + 1]! * tint[1]!;
      px[i + 2] = px[i + 2]! * tint[2]!;
    }
    return px;
  };
  if (uvMode === 'knit') {
    const k = knitPictures(prm.knitColour ?? info.meanColour, S);
    base = fromPixels(S, k.base);
    normal = fromPixels(S, k.normal);
    detail = { state: 'knit' };
  } else if (uvMode === 'atlas') {
    const b = atlasBake(slot, prm, seq);
    base = b.colour ? fromPixels(S, tinted(b.colour.slice())) : flat(64, tint.map((x) => Math.round(Math.min(1, x) * 255)));
    if (prm.detail <= 0) {
      // the file's own normal map is in the baked one: with the detail off, the cloth is smooth
      normal = flat(64, FLAT_NORMAL);
      detail = { state: 'off' };
    } else {
      normal = fromPixels(S, Math.abs(prm.detail - 1) > 1e-3 ? scaleDetail(b.normal, prm.detail) : b.normal);
      detail = {
        state: 'atlas', fileTriangles: loaded.prepared.triangles, texels: b.texels, share: b.detailShare, meanTiltDeg: b.meanTiltDeg,
        covered: b.covered, used: b.used, ms: b.ms,
      };
    }
  } else {
    if (loaded.picture) {
      base = new OffscreenCanvas(S, S);
      const g = base.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(loaded.picture, 0, 0, S, S);
      const d = g.getImageData(0, 0, S, S);
      tinted(d.data);
      g.putImageData(d, 0, 0);
    } else {
      base = flat(64, tint.map((x) => Math.round(Math.min(1, x) * 255)));
    }
    // the file's own normal map is a glTF one (green up the picture): turned into the studio's convention
    const own = loaded.normalPicture ? flipGreen(pixelsOf(loaded.normalPicture, S)) : null;
    const plain = () => (own ? fromPixels(S, own) : flat(64, FLAT_NORMAL));
    if (!info.hasUv) {
      detail = { state: 'no_uv' };
      normal = plain();
    } else if (prm.detail <= 0) {
      detail = { state: 'off' };
      normal = plain();
    } else {
      const b = detailBake(slot, prm, seq);
      if (b.conflicts > 0.05 * (b.texels + b.conflicts)) {
        // the file's UVs put several places of the cloth on one spot: no detail can be written there
        detail = { state: 'overlap' };
        normal = plain();
      } else {
        const px = Math.abs(prm.detail - 1) > 1e-3 ? scaleDetail(b.pixels, prm.detail) : b.pixels;
        normal = fromPixels(S, own ? blendNormals(px, own) : px);
        detail = {
          state: 'baked', fileTriangles: loaded.prepared.triangles, texels: b.texels, share: b.detailShare, meanTiltDeg: b.meanTiltDeg,
          conflicts: b.conflicts, turned: b.turned, ms: b.ms + (loaded.samples?.ms ?? 0),
        };
      }
    }
  }
  const [b, n] = await Promise.all([jpeg(base), jpeg(normal)]);
  return { base: b, normal: n, baseBytes: b.byteLength, normalBytes: n.byteLength, wrap: uvMode === 'knit' ? 'repeat' : 'clamp', detail };
}

function look(prm: FitParams, uvMode: UvMode): GarmentLook {
  return { wrap: uvMode === 'knit' ? 'repeat' : 'clamp', roughness: prm.roughness, metalness: prm.metalness };
}

async function fit(seq: number, sex: Sex, slot: Slot, prm: FitParams): Promise<FitResult> {
  if (made.has(slot)) {
    const key = `${sex}/${slot}`;
    const prmKey = geometryKey(prm);
    const last = made.get(slot);
    if (last && last.key === key && last.prm === prmKey) return last.garment.result;
    await simplifierReady;
    const b = await body(sex);
    const garment = makeFromBody(b, slot, prm, (stage, f) => post({ t: 'progress', seq, stage, f }));
    made.set(slot, { key, prm: prmKey, garment });
    return garment.result;
  }
  const loaded = fileOf(slot);
  const key = `${sex}/${slot}`;
  const last = lastFits.get(slot);
  const prmKey = geometryKey(prm);
  if (last && last.key === key && last.prm === prmKey) return last.result;
  await simplifierReady;
  const b = await body(sex);
  let job = loaded.jobs.get(key);
  if (!job) {
    job = new FitJob(loaded.prepared.mesh, b, slot);
    loaded.jobs.set(key, job);
  }
  const result = job.run(prm, (stage, f) => post({ t: 'progress', seq, stage, f }));
  lastFits.set(slot, { key, prm: prmKey, result });
  return result;
}

async function handle(m: ToWorker): Promise<void> {
  switch (m.t) {
    case 'load': {
      post({ t: 'progress', seq: m.seq, stage: 'read', f: 0.05 });
      await simplifierReady;
      const src = readSourceMesh(new Uint8Array(m.file));
      post({ t: 'progress', seq: m.seq, stage: 'prepare', f: 0.3 });
      const prepared = prepareSource(src);
      const [picture, normalPicture] = await Promise.all([bitmapOf(src.image), bitmapOf(src.normalImage)]);
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < src.pos.length; i += 3) for (let k = 0; k < 3; k += 1) {
        lo[k] = Math.min(lo[k]!, src.pos[i + k]!);
        hi[k] = Math.max(hi[k]!, src.pos[i + k]!);
      }
      const info: SourceInfo = {
        fileName: m.name,
        triangles: src.idx.length / 3,
        workingTriangles: prepared.mesh.faces.length / 3,
        hasUv: !!src.uv,
        hasPicture: !!picture,
        hasNormalPicture: !!normalPicture,
        meanColour: meanColour(src, picture),
        size: [hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!],
      };
      files.set(m.slot, { src, info, picture, normalPicture, jobs: new Map(), prepared, samples: null, baked: null, atlas: null, pixels: null });
      lastFits.delete(m.slot);
      made.delete(m.slot);
      post({ t: 'loaded', seq: m.seq, info });
      return;
    }
    case 'fit': {
      const r = await fit(m.seq, m.sex, m.slot, m.prm);
      const b = await body(m.sex);
      const glbBytes = writeGarmentGlb(b, r, 'preview', r.hides, look(m.prm, r.uvMode), {}).length;
      const mesh = {
        pos: r.pos.slice(), nor: r.nor.slice(), uv: r.uv.slice(), index: r.index.slice(), joints: r.joints.slice(), weights: r.weights.slice(),
        gap: r.gap.slice(), hidden: r.hides.flags.slice(), uvMode: r.uvMode, report: r.report, glbBytes,
      };
      post({ t: 'fitted', seq: m.seq, mesh }, [mesh.pos.buffer, mesh.nor.buffer, mesh.uv.buffer, mesh.index.buffer, mesh.joints.buffer, mesh.weights.buffer, mesh.gap.buffer, mesh.hidden.buffer]);
      return;
    }
    case 'make': {
      if (m.slot !== 'top' && m.slot !== 'bottom') throw new Error('only a top or a bottom is made from the body');
      const b = await body(m.sex);
      files.delete(m.slot);
      lastFits.delete(m.slot);
      made.set(m.slot, null);
      const d = bodyDefaults(b, m.slot);
      const info: SourceInfo = {
        fileName: m.slot === 'top' ? 'Bedenden üretildi (üst)' : 'Bedenden üretildi (alt)',
        triangles: 0, workingTriangles: 0, hasUv: true, hasPicture: false, hasNormalPicture: false, meanColour: MADE_COLOUR,
        size: [0, 0, 0], made: d,
      };
      post({ t: 'loaded', seq: m.seq, info });
      return;
    }
    case 'unload': {
      files.delete(m.slot);
      made.delete(m.slot);
      lastFits.delete(m.slot);
      post({ t: 'unloaded', seq: m.seq });
      return;
    }
    case 'pictures': {
      const uvMode = made.has(m.slot) ? 'atlas' : lastFits.get(m.slot)?.result.uvMode ?? (m.prm.texture === 'knit' ? 'knit' : 'source');
      const p = await pictures(m.slot, m.prm, uvMode, m.seq);
      post({ t: 'pictures', seq: m.seq, pictures: p }, [p.base, p.normal]);
      return;
    }
    case 'package': {
      if (!ID_PATTERN.test(m.meta.id)) throw new Error(`id "${m.meta.id}" does not match ${ID_PATTERN}`);
      if (!m.meta.id.startsWith(`${m.sex}_${m.slot}_`)) throw new Error(`id must start with ${m.sex}_${m.slot}_`);
      const r = await fit(m.seq, m.sex, m.slot, m.prm);
      const b = await body(m.sex);
      const lk = look(m.prm, r.uvMode);
      const glb = writeGarmentGlb(b, r, m.meta.id, r.hides, lk, { version: 1, settings: m.prm, report: r.report }, m.slot === 'top' ? m.prm.armSpread : 0);
      if (glb.length > LIMITS.maxGlbBytes) throw new Error(`GLB ${Math.round(glb.length / 1024)} KB > ${LIMITS.maxGlbBytes / 1024} KB: lower the triangle budget`);
      const p = await pictures(m.slot, m.prm, r.uvMode, m.seq);
      const pkg: GarmentPackage = {
        format: 'socialhub-garment',
        version: 1,
        meta: {
          id: m.meta.id,
          slot: m.slot,
          sex: m.sex,
          names: m.meta.names,
          triangles: r.report.triangles,
          source: made.has(m.slot) ? { fileName: 'made from the body', triangles: 0 } : { fileName: fileOf(m.slot).info.fileName, triangles: fileOf(m.slot).info.triangles },
          settings: { ...m.prm, look: lk },
          report: { ...r.report },
          createdAt: new Date().toISOString(),
        },
        glb: toBase64(glb),
        base: toBase64(new Uint8Array(p.base)),
        normal: toBase64(new Uint8Array(p.normal)),
      };
      post({ t: 'package', seq: m.seq, json: JSON.stringify(pkg), glbBytes: glb.length, baseBytes: p.baseBytes, normalBytes: p.normalBytes });
      return;
    }
  }
}

scope.onmessage = (e) => {
  const m = e.data;
  handle(m).catch((err: unknown) =>
    post({ t: 'error', seq: m.seq, message: err instanceof Error ? err.message : String(err), code: err instanceof FitError ? err.code : undefined }),
  );
};

// Prepares character assets for the app. NOT part of the app bundle and not a dependency of the project.
//
//   cd <scratch dir>; npm i @gltf-transform/core @gltf-transform/functions meshoptimizer sharp
//   node prepare-characters.mjs <dir with <id>.glb and anims.glb> <output dir> <id> [<id> ...]
//
// For each character it (1) simplifies the meshes (skin weights are kept: only the index buffer changes),
// (2) moves the textures out of the GLB into small JPEG/PNG files, one per mesh, and (3) writes a manifest
// that says which texture belongs to which mesh. Why external textures: the app cannot rely on the glTF loader's
// browser-only image decoding on a phone, so textures are attached at runtime through the graphics context.
import { NodeIO } from '@gltf-transform/core';
import { simplify, weld, prune, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [srcDir, outDir, ...ids] = process.argv.slice(2);
if (!srcDir || !outDir || ids.length === 0) throw new Error('usage: node prepare-characters.mjs <srcDir> <outDir> <id>...');
const RATIO = Number(process.env.RATIO ?? 0.5);
const MAX_HEAD = Number(process.env.MAX_HEAD ?? 512);
const MAX_OTHER = Number(process.env.MAX_OTHER ?? 256);

await MeshoptSimplifier.ready;
const io = new NodeIO();
fs.mkdirSync(outDir, { recursive: true });

function triangles(doc) {
  let n = 0;
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (mesh) for (const p of mesh.listPrimitives()) n += (p.getIndices()?.getCount() ?? 0) / 3;
  }
  return n;
}

for (const id of ids) {
  const doc = await io.read(path.join(srcDir, `${id}.glb`));
  const before = triangles(doc);
  const manifest = { id, nodes: {} };
  const texDir = path.join(outDir, id);
  fs.mkdirSync(texDir, { recursive: true });

  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const mat = mesh.listPrimitives()[0]?.getMaterial();
    const tex = mat?.getBaseColorTexture();
    if (!mat || !tex) continue;
    const name = node.getName();
    const alpha = mat.getAlphaMode();
    const isHead = name === 'Body';
    const size = isHead ? MAX_HEAD : MAX_OTHER;
    const png = alpha !== 'OPAQUE';
    const file = `${name}.${png ? 'png' : 'jpg'}`;
    const img = sharp(Buffer.from(tex.getImage())).resize(size, size, { fit: 'inside' });
    const buf = png ? await img.png({ compressionLevel: 9 }).toBuffer() : await img.jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    fs.writeFileSync(path.join(texDir, file), buf);
    manifest.nodes[name] = { file, alphaMode: alpha, alphaCutoff: mat.getAlphaCutoff(), doubleSided: mat.getDoubleSided() };
  }

  for (const mat of doc.getRoot().listMaterials()) mat.setBaseColorTexture(null);
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: RATIO, error: 0.01 }), dedup(), prune({ keepAttributes: true }));
  await io.write(path.join(outDir, `${id}.glb`), doc);
  fs.writeFileSync(path.join(texDir, 'manifest.json'), JSON.stringify(manifest, null, 1));
  const glbSize = fs.statSync(path.join(outDir, `${id}.glb`)).size;
  const texSize = fs.readdirSync(texDir).filter((f) => !f.endsWith('.json')).reduce((s, f) => s + fs.statSync(path.join(texDir, f)).size, 0);
  console.log(`${id}: triangles ${before} -> ${triangles(doc)}, glb ${(glbSize / 1024).toFixed(0)} KB, textures ${(texSize / 1024).toFixed(0)} KB`);
}
fs.copyFileSync(path.join(srcDir, 'anims.glb'), path.join(outDir, 'anims.glb'));
console.log('animations copied');

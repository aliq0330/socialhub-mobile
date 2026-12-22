import { readFileSync, writeFileSync } from 'node:fs';
import { simplifierReady, simplifyMesh } from '../garment-studio/src/engine/simplify.ts';
const [,, inp, out, n] = process.argv; await simplifierReady;
const j = JSON.parse(readFileSync(inp, 'utf8'));
const m = simplifyMesh({ pos: Float64Array.from(j.pos), faces: Uint32Array.from(j.faces), uv: Float32Array.from(j.uv) }, Number(n));
writeFileSync(out, JSON.stringify({ pos: Array.from(m.pos), faces: Array.from(m.faces), uv: Array.from(m.uv) }));

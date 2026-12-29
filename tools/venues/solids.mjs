#!/usr/bin/env node
/**
 * The solid furniture of a venue without baking its light again: node tools/venues/solids.mjs <venue> ...
 * Runs the scene file (Python with numpy, no Blender), writes its boxes into assets/venues/<venue>/scene.glb and then the lists (build.mjs). For a scene whose
 * furniture has not moved; anything one can see needs bake.py.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'solids-'));
execFileSync('node', [path.join(ROOT, 'tools/venues/layouts.mjs'), path.join(work, 'layouts.json')]);
for (const id of process.argv.slice(2)) {
  const out = execFileSync(process.env.VENUE_PYTHON ?? 'python3', ['-c', `
import importlib, json, sys
sys.path.insert(0, sys.argv[1])
S = importlib.import_module(sys.argv[2]).build(json.load(open(sys.argv[3])))
print(json.dumps([[round(float(v), 3) for v in s] for s in S.solids]))
`, path.join(ROOT, 'tools/venues/scenes'), id.replaceAll('-', '_'), path.join(work, 'layouts.json')], { encoding: 'utf8' });
  const file = path.join(ROOT, 'assets/venues', id, 'scene.glb');
  const b = fs.readFileSync(file);
  const n = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + n).toString());
  json.scenes[0].extras.solids = JSON.parse(out);
  let text = JSON.stringify(json);
  text += ' '.repeat((4 - (Buffer.byteLength(text) % 4)) % 4);
  const head = Buffer.alloc(20);
  b.copy(head, 0, 0, 20);
  const body = Buffer.from(text);
  const rest = b.subarray(20 + n);
  head.writeUInt32LE(20 + body.length + rest.length, 8);
  head.writeUInt32LE(body.length, 12);
  fs.writeFileSync(file, Buffer.concat([head, body, rest]));
  console.log(id, json.scenes[0].extras.solids.length, 'solid boxes');
}
fs.rmSync(work, { recursive: true });
execFileSync('node', [path.join(ROOT, 'tools/venues/build.mjs')], { stdio: 'inherit' });

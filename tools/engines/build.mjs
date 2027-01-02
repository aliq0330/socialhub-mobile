/**
 * Builds the two web pages of the engine trial (docs/ENGINE-TRIAL.md) into `public/engines/`:  GODOT=<Godot 4.5.1> node tools/engines/build.mjs
 * Needs the files of `assets.mjs`. Without GODOT only the three.js page is made. Godot works on a copy in a temporary folder.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

import { COMMON } from '../../src/features/moderation/engines/shades.ts';

const here = import.meta.dirname;
const out = path.join(here, '../../public/engines');
const bundle = (entry, to) => build({ entryPoints: [path.join(here, entry)], outfile: path.join(out, to), bundle: true, minify: true, format: 'iife', target: 'safari16', logLevel: 'error' });
const head = (title) => `<!doctype html>\n<html lang="tr">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">\n<meta name="robots" content="noindex">\n<title>${title}</title>\n<style>html,body{margin:0;height:100%;overflow:hidden;background:#080512}canvas{display:block;touch-action:none}</style>\n</head>\n`;
fs.mkdirSync(path.join(out, 'web'), { recursive: true });
await bundle('web.ts', 'web/page.js');
fs.writeFileSync(path.join(out, 'web/index.html'), `${head('Catpa: Three.js')}<body>\n<canvas></canvas>\n<script src="page.js"></script>\n</body>\n</html>\n`);

const godot = process.env.GODOT;
if (!godot) { console.log('three.js page made; GODOT is not set, its page stays as it was'); process.exit(0); }

/* ---- the same colours in Godot's shader language */
const P = 'varying vec3 w;';
const VERTEX = (more = '') => `void vertex() { w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; ${more} }`;
const MAP = 'uniform sampler2D map : filter_linear_mipmap_anisotropic, repeat_enable;';
const LIGHT = 'uniform sampler2D light : filter_linear_mipmap;';
const FAR = 'distance(w, CAMERA_POSITION_WORLD)';
const SHADERS = {
  solid: ['cull_back', `${MAP} ${LIGHT} ${P} ${VERTEX()}`, `ALBEDO = wall(texture(map, UV).rgb, COLOR.rgb, texture(light, UV2).rgb, ${FAR});`],
  glow: ['cull_back', `${MAP} ${P} ${VERTEX()}`, `ALBEDO = sign_(texture(map, UV).rgb, COLOR.rgb, ${FAR});`],
  team: ['cull_back', `${P} ${VERTEX()}`, `ALBEDO = team(w, ${FAR});`],
  wire: ['cull_back', '', 'ALBEDO = vec3(0.003);'],
  floor: ['cull_back', `${MAP} ${LIGHT} ${P} ${VERTEX()}`, `ALBEDO = ground(w, texture(map, w.xz * 0.21).rgb, texture(map, w.zx * 0.023 + 0.3).rgb, texture(light, UV).rgb, ${FAR});`],
  sky: ['cull_front, depth_draw_never', 'varying vec3 d; void vertex() { d = VERTEX; }', 'ALBEDO = heaven(normalize(d), mod(TIME, 1000.0));'],
  ball: ['cull_back', `${P} varying vec3 o; varying vec3 n; ${VERTEX('o = normalize(VERTEX); n = mat3(MODEL_MATRIX) * NORMAL;')}`, 'ALBEDO = lamp(leather(normalize(o)), normalize(n), normalize(CAMERA_POSITION_WORLD - w));'],
  spot: ['cull_back, depth_draw_never, blend_mix', '', 'ALBEDO = vec3(0.0); ALPHA = 0.62 * smoothstep(1.0, 0.1, length(UV - 0.5) * 2.0);'],
  man: ['cull_disabled', `uniform sampler2D map : filter_linear_mipmap_anisotropic; ${P} varying vec3 n; ${VERTEX('n = mat3(MODEL_MATRIX) * NORMAL;')}`,
    'vec4 t = texture(map, UV); if (t.a < 0.42) { discard; } ALBEDO = lamp(t.rgb * t.rgb * COLOR.rgb * 2.0, normalize(n) * (FRONT_FACING ? 1.0 : -1.0), normalize(CAMERA_POSITION_WORLD - w));'],
};
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'engines-'));
fs.cpSync(path.join(here, 'godot'), work, { recursive: true });
fs.cpSync(path.join(out, 'files'), path.join(work, 'files'), { recursive: true });
fs.mkdirSync(path.join(work, 'shaders'));
for (const [name, [modes, top, body]] of Object.entries(SHADERS)) fs.writeFileSync(path.join(work, `shaders/${name}.gdshader`), `shader_type spatial;\nrender_mode unshaded, fog_disabled, ${modes};\n${COMMON}\n${top}\nvoid fragment() { ${body} }\n`);

const run = (...a) => execFileSync(godot, ['--headless', '--path', work, ...a], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 170_000 }).toString();
run('--import');
/* ---- pictures as three.js gets them (small versions, nothing packed on the chip), meshes with every triangle and without lighter copies */
const set = (file, pairs) => { const f = path.join(work, 'files', `${file}.import`); let s = fs.readFileSync(f, 'utf8'); for (const [k, v] of Object.entries(pairs)) s = new RegExp(`^${k.replace(/[/]/g, '\\/')}=.*$`, 'm').test(s) ? s.replace(new RegExp(`^${k.replace(/[/]/g, '\\/')}=.*$`, 'm'), `${k}=${v}`) : `${s}\n${k}=${v}\n`; fs.writeFileSync(f, s); };
for (const f of fs.readdirSync(path.join(work, 'files'))) {
  if (/\.(jpg|png)$/.test(f)) set(f, { 'compress/mode': 1, 'compress/lossy_quality': 0.92, 'mipmaps/generate': 'true', 'detect_3d/compress_to': 0, 'process/fix_alpha_border': 'false' });
  if (/\.glb$/.test(f)) set(f, { 'meshes/generate_lods': 'false', 'meshes/create_shadow_meshes': 'false', 'meshes/light_baking': 0, 'meshes/force_disable_compression': 'true', 'animation/fps': 30 });
}
run('--import');
const made = path.join(work, 'made');
fs.mkdirSync(made);
const said = run('--export-release', 'Web', path.join(made, 'index.html'));
if (/ERROR/.test(said)) console.log(said);
const to = path.join(out, 'godot');
fs.rmSync(to, { recursive: true, force: true });
fs.mkdirSync(to, { recursive: true });
for (const f of ['index.html', 'index.js', 'index.pck']) fs.copyFileSync(path.join(made, f), path.join(to, f));
fs.writeFileSync(path.join(to, 'index.wasm.gz'), gzipSync(fs.readFileSync(path.join(made, 'index.wasm')), { level: 9 }));
await bundle('godot.ts', 'godot/page.js');
fs.copyFileSync(path.join(import.meta.dirname, 'godot/LICENSE.txt'), path.join(to, 'LICENSE.txt'));
fs.rmSync(work, { recursive: true, force: true });
console.log(fs.readdirSync(to).map((f) => `${f} ${Math.round(fs.statSync(path.join(to, f)).size / 1024)} KB`).join(', '));

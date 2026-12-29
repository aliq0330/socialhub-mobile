#!/usr/bin/env node
/**
 * node tools/venues/credits.mjs
 * Writes ASSET_CREDITS.md and the list behind the app's "Credits" screen (src/features/world/credits.data.json) from what the venues really use:
 * assets/venues/<venue>/scene.glb says which models, surfaces and skies stand where; sources.json (made from the Poly Haven, ambientCG and Objaverse/Sketchfab
 * records when the files were downloaded) says who made them; art.json names the paintings. A file without a source, or with a licence other than CC0 or CC BY, is an error.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const OUT = path.join(ROOT, 'assets/venues');
const json = (f) => JSON.parse(fs.readFileSync(path.join(HERE, f), 'utf8'));
const models = json('models.json');
const sources = json('sources.json');
const art = json('art.json');
const paintings = json('paintings.json');
/** Music and films played in the venues: title, author, licence, page, venue. */
const media = json('media.json');
const LICENCE = { cc0: 'CC0 1.0', by: 'CC BY 4.0', by3: 'CC BY 3.0' };
for (const m of media) if (!LICENCE[m[2]]) throw new Error(`${m[0]}: licence ${m[2]}`);

/** Surfaces drawn by tools/venues/posters.py and own_surfaces.py, not downloaded. */
const DRAWN = new Set(['seatrow', 'arcadeweave', 'zellige', 'felt', 'damask', 'deco']);

const venues = fs.readdirSync(OUT).filter((d) => fs.existsSync(path.join(OUT, d, 'scene.glb'))).sort();
const where = { models: new Map(), textures: new Map(), skies: new Map(), art: new Map() };
const add = (kind, name, venue) => where[kind].set(name, (where[kind].get(name) ?? new Set()).add(venue));
for (const v of venues) {
  const b = fs.readFileSync(path.join(OUT, v, 'scene.glb'));
  const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  const x = j.scenes[0].extras;
  for (const p of x.props) add('models', p.m, v);
  for (const m of j.materials) if (m.extras?.tex) add(fs.existsSync(path.join(OUT, 'textures', `${m.extras.tex}.jpg`)) ? 'textures' : 'art', m.extras.tex, v);
  if (x.sky) add('skies', x.sky.name, v);
}
// models that only the home builder still shows
for (const f of fs.readdirSync(path.join(OUT, 'models'))) if (f.endsWith('.glb') && !where.models.has(f.slice(0, -4))) add('models', f.slice(0, -4), 'homes');

const cell = (s) => String(s).replaceAll('|', '/').replace(/\s+/g, ' ').trim();
const at = (kind, name) => [...where[kind].get(name)].join(', ');
/** The same canal at sunset and at night, painted over the picture of the day by tools/venues/hours.py. */
const HOURS = { 'canal-sunset': 'canal', 'canal-night': 'canal' };
const need = (kind, name) => {
  const s = sources[kind][HOURS[name] ?? name];
  if (!s) throw new Error(`${kind} ${name}: no source`);
  if (!LICENCE[s.licence]) throw new Error(`${kind} ${name}: licence ${s.licence}`);
  return s;
};
const row = (kind, name) => {
  const s = need(kind, name);
  return `| \`${name}\` | [${cell(s.name)}](${s.url}) | ${cell(s.by)} | ${LICENCE[s.licence]} | ${s.got ?? '2026-12-21'} | ${at(kind, name)} |`;
};
const names = (kind) => [...where[kind].keys()].sort();
const own = names('models').filter((m) => ['own', 'tree'].includes(models[m].src));
const drawn = names('textures').filter((t) => !sources.textures[t]);
for (const t of drawn) if (!DRAWN.has(t)) throw new Error(`surface ${t}: no source`);
const surfaces = names('textures').filter((t) => sources.textures[t]);
const outside = names('models').filter((m) => !own.includes(m));
const painted = names('art').filter((a) => art[a]);
const posters = names('art').filter((a) => !art[a]);
const HEAD = '| File | Title and source | Author | Licence | Downloaded | Venues |\n| --- | --- | --- | --- | --- | --- |';

fs.writeFileSync(
  path.join(ROOT, 'ASSET_CREDITS.md'),
  `# Asset credits of the 3D venues

Written by \`node tools/venues/credits.mjs\` from the scene files themselves; do not edit by hand. The files lie in \`assets/venues/\`.
Every outside file is CC0 1.0 (public domain) or CC BY 4.0 (free for commercial use with the author's name). The app shows the same names under Settings > Features > Credits.
The home builder uses many of these models too, next to furniture and surfaces of its own: \`assets/homes/THIRD_PARTY.md\`.

**Changes to the originals** (CC BY asks to say so): every model was cleaned up, scaled to real size, reduced to a light mesh and a far mesh, and its pictures were baked into one colour picture and one
surface picture of 256 to 1024 pixels; some were recoloured, had parts taken off, or had printed brand-like labels painted over (\`tools/venues/convert.py\`, \`pictures.py\`, \`models.json\`). Surfaces were resized and evened out in brightness.

Where the licence comes from: Poly Haven and ambientCG publish everything as CC0. The other models were taken from the Objaverse set (Allen Institute for AI), which records title, author and licence of each Sketchfab model at the time
of its collection; only models recorded as \`by\` or \`cc0\` were used. The link opens the model's page.

## Models from outside (${outside.length})

${HEAD}
${outside.map((m) => row('models', m)).join('\n')}

## Models made for this project (${own.length})

| File | What | Venues |
| --- | --- | --- |
${own.map((m) => `| \`${m}\` | ${models[m].src === 'tree' ? `Grown with [EZ-Tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck (MIT licence; preset ${models[m].preset}, own settings; bark and leaf pictures from the same package)` : 'Built by `tools/venues/own_models.py` (project\'s own)'} | ${at('models', m)} |`).join('\n')}

The buildings, stages, counters, signs, stands and everything not listed here are the project's own geometry (\`tools/venues/scenes/\`), as is the light (rendered with Blender Cycles).

## Surfaces (${surfaces.length})

${HEAD}
${surfaces.map((t) => row('textures', t)).join('\n')}

Drawn for this project (\`tools/venues/posters.py\`): ${drawn.map((t) => `\`${t}\``).join(', ')}.

## Skies and far views (${where.skies.size})

${HEAD}
${names('skies').map((t) => row('skies', t)).join('\n')}

The sunset and the night of the canal (\`canal-sunset\`, \`canal-night\`) were made from its picture by day (\`tools/venues/hours.py\`).

## Paintings (${painted.length})

Public-domain works; pictures released as CC0 by the Art Institute of Chicago.

| File | Work | Artist | Date | Venues |
| --- | --- | --- | --- | --- |
${painted.map((a) => { const p = paintings[art[a].id]; return `| \`${a}\` | [${cell(p[0])}](https://www.artic.edu/artworks/${art[a].id}) | ${cell(p[1])} | ${cell(p[2])} | ${at('art', a)} |`; }).join('\n')}

## Music, sounds and films (${media.length})

The music and the sounds were cut to length, levelled and coded again; each track of the night club also in a muffled version for the bar and the booths (\`public/media/\`, served by our own site, and \`assets/venues/sounds/\`); the films are streamed unchanged from the Internet Archive.

| Title and source | Author | Licence | Venue |
| --- | --- | --- | --- |
${media.map((m) => `| [${cell(m[0])}](${m[3]}) | ${cell(m[1])} | ${LICENCE[m[2]]} | ${m[4]} |`).join('\n')}

Posters, murals and boards drawn for this project (\`tools/venues/posters.py\`, \`chalk.py\`): ${posters.map((p) => `\`${p}\``).join(', ')}.
`,
);

const people = new Map();
for (const m of outside) {
  const s = need('models', m);
  if (!people.has(s.url)) people.set(s.url, [s.name, s.by, s.licence, s.url]);
}
const surf = new Map([...surfaces.map((t) => need('textures', t)), ...names('skies').map((t) => need('skies', t))].map((s) => [s.url, [s.name, s.by, s.licence, s.url]]));
const byName = (a, b) => a[0].localeCompare(b[0], 'en');
const list = (rows) => rows.sort(byName);
fs.writeFileSync(
  path.join(ROOT, 'src/features/world/credits.data.json'),
  JSON.stringify({ models: list([...people.values()]), surfaces: list([...surf.values()]), paintings: list(painted.map((a) => [paintings[art[a].id][0], paintings[art[a].id][1], 'cc0', `https://www.artic.edu/artworks/${art[a].id}`])), media: media.map((m) => m.slice(0, 4)) }).replaceAll('],[', '],\n['),
);
console.log('models', outside.length, 'own', own.length, 'surfaces', surfaces.length, '+', drawn.length, 'skies', where.skies.size, 'paintings', painted.length, 'posters', posters.length);

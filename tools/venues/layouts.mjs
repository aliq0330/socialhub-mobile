#!/usr/bin/env node
/** The engine's venue layouts (bounds, seats, meeting points) as JSON for the Python scene files: node tools/venues/layouts.mjs <out.json> */
import fs from 'node:fs';

const { BUILT_IN_LAYOUTS } = await import('../../src/features/world/engine/layouts/index.ts');
fs.writeFileSync(process.argv[2], JSON.stringify(Object.fromEntries(BUILT_IN_LAYOUTS.map((l) => [l.venueId, l]))));

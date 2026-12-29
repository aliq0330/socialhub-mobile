// The measures of the isles for Blender: they are written once, in the game's engine (docs/BALLOONS.md).
import { DRAFTS, GIFTS, ISLES, STONES } from '../../../src/features/games/games/balloons/engine/isles.ts';

process.stdout.write(JSON.stringify({ isles: ISLES, stones: STONES, drafts: DRAFTS, gifts: GIFTS }));

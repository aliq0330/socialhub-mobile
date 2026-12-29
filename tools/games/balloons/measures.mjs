// The measures of the arenas for Blender: they are written once, in the game's engine (docs/BALLOONS.md).
import { ARENAS } from '../../../src/features/games/games/balloons/engine/maps.ts';

process.stdout.write(JSON.stringify(ARENAS));

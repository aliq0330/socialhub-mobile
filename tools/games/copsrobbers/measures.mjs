/** Hırsız Polis: the measures of the neighbourhood out of the engine, for Blender.  node --experimental-strip-types tools/games/copsrobbers/measures.mjs > measures.json */
import * as t from '../../../src/features/games/games/copsrobbers/engine/town.ts';

const { HOUSES, STAIRS, LANDING, BLOCKS, ROUNDS, PAVE, KERB, DEN, JAIL, JAIL_DOOR, PLACES, HOLES, WIRES, WIRE_UP, PARAPET, EDGE, FIZZ } = t;
process.stdout.write(JSON.stringify({ HOUSES: HOUSES.map((h) => ({ ...h, walls: h.top === null ? [] : t.parapets(h) })), STAIRS, LANDING, BLOCKS, ROUNDS, PAVE, KERB, DEN, JAIL, JAIL_DOOR, PLACES, HOLES, WIRES, WIRE_UP, PARAPET, EDGE, FIZZ }));

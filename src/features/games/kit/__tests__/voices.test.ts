import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createVoiceDesk, type Voice } from '../voices.ts';

const voice = (log: string[], name: string): Voice => {
  let volume = 1;
  return {
    get volume() { return volume; },
    set volume(v: number) { volume = v; log.push(`${name} volume`); },
    play: () => void log.push(`${name} play`),
    seekTo: async () => void log.push(`${name} seek`),
    setPlaybackRate: () => void log.push(`${name} rate`),
  } as Voice;
};

describe('sounds asked for in a fight', () => {
  it('rings the important ones first and at most two per frame', () => {
    const log: string[] = [];
    const desk = createVoiceDesk();
    for (const [name, rank] of [['wall', 1], ['mine', 5], ['step', 2], ['blast', 4]] as const) { const v = voice(log, name); desk.ask(name, () => v, 1, 1, rank, 0); }
    desk.run(0);
    assert.deepEqual(log.filter((l) => l.endsWith('play')), ['mine play', 'blast play']);
    desk.run(16);
    assert.deepEqual(log.filter((l) => l.endsWith('play')), ['mine play', 'blast play', 'step play', 'wall play']);
  });
  it('rings the same sound once within a blink, at the louder of the two volumes', () => {
    const log: string[] = [];
    const v = voice(log, 'a');
    const desk = createVoiceDesk();
    desk.ask('a', () => v, 0.3, 1, 1, 0);
    desk.ask('a', () => v, 0.8, 1, 1, 0);
    desk.run(0);
    desk.ask('a', () => v, 1, 1, 1, 20);
    desk.run(20);
    assert.equal(log.filter((l) => l === 'a play').length, 1);
    assert.equal(v.volume, 0.8);
    desk.ask('a', () => v, 0.8, 1, 1, 100);
    desk.run(100);
    assert.equal(log.filter((l) => l === 'a play').length, 2);
  });
  it('does not tell a player what it knows, and lets go what would come too late', () => {
    const log: string[] = [];
    const v = voice(log, 'a');
    const desk = createVoiceDesk();
    desk.ask('a', () => v, 0.5, 1, 1, 0);
    desk.run(0);
    assert.deepEqual(log, ['a volume', 'a play']);
    log.length = 0;
    desk.ask('a', () => v, 0.5, 1, 1, 200);
    desk.run(200);
    assert.deepEqual(log, ['a seek', 'a play']);
    log.length = 0;
    desk.ask('a', () => v, 0.5, 1, 1, 400);
    desk.run(900);
    assert.deepEqual(log, []);
  });
});

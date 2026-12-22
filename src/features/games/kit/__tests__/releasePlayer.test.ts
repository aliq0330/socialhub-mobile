import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { releasePlayer } from '../releasePlayer.ts';

function fake(broken: string[] = []) {
  const calls: string[] = [];
  const say = (name: string) => () => {
    calls.push(name);
    if (broken.includes(name)) throw new Error(name);
  };
  return { calls, player: { loop: true, volume: 1, pause: say('pause'), remove: say('remove'), release: say('release') } };
}

describe('releasePlayer', () => {
  it('stops the sound before it lets go of the player', () => {
    const { calls, player } = fake();
    releasePlayer(player);
    assert.deepEqual(calls, ['pause', 'remove', 'release']);
    assert.equal(player.loop, false);
    assert.equal(player.volume, 0);
  });

  it('goes on when a step fails, and takes nothing for a missing player', () => {
    const { calls, player } = fake(['pause', 'remove']);
    releasePlayer(player);
    assert.deepEqual(calls, ['pause', 'remove', 'release']);
    releasePlayer(null);
  });

  it('is the only way the app lets go of a player it made itself', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__') && !f.endsWith('kit/releasePlayer.ts'));
    const bare: string[] = [];
    let makers = 0;
    for (const f of files) {
      const text = readFileSync(join('src', f), 'utf8');
      if (!text.includes('createAudioPlayer(')) continue;
      makers += 1;
      // Listeners (`sub.remove()`) are fine; a player is not.
      for (const m of text.matchAll(/([\w.?!]+)\.remove\(\)/g)) if (!/sub\??!?$/i.test(m[1]!)) bare.push(`${f}: ${m[0]}`);
      if (!text.includes('releasePlayer(')) bare.push(`${f}: never releases`);
    }
    assert.ok(makers >= 3);
    assert.deepEqual(bare, []);
  });
});

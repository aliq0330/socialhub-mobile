import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

/** Round pictures that are not a person: a community, a race track. */
const NOT_A_PERSON = ['b.community.name', 'games.racing.tracks.'];

test('every profile picture says whose it is, so the frame that person wears is drawn (docs/PHASE-8-ECONOMY.md)', () => {
  const missing: string[] = [];
  let seen = 0;
  for (const file of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
    if (!file.endsWith('.tsx')) continue;
    for (const [tag] of readFileSync(`src/${file}`, 'utf8').matchAll(/<Avatar\s[^]*?\/>/g)) {
      seen += 1;
      if (!/\buserId=/.test(tag) && !NOT_A_PERSON.some((x) => tag.includes(x))) missing.push(`${file}: ${tag}`);
    }
  }
  assert.ok(seen > 80, `only ${seen} pictures found`);
  assert.deepEqual(missing, []);
});

test('a frame is not left out because a picture is small', () => {
  const avatar = readFileSync('src/shared/components/Avatar.tsx', 'utf8');
  assert.match(avatar, /const art = square \? undefined : FRAME_ART\[/);
});

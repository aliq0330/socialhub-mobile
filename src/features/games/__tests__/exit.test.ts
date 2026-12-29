import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'node:test';

const src = (f: string) => readFileSync(join(import.meta.dirname, '..', f), 'utf8');

/** RULES of the venues (docs/PLACES.md §10): a match that began at a table in a venue ends there, whichever way one leaves it. */
it('every way out of a match goes through leaveGame, which knows the venue', () => {
  for (const f of ['screens/GameRoomScreen.tsx', 'components/ResultsView.tsx']) {
    const text = src(f);
    assert.match(text, /leaveGame\(/, f);
    assert.doesNotMatch(text, /(dismissTo|replace|push)\(ROUTES\.games\)/, `${f}: leaves past the venue`);
  }
  assert.match(src('exit.ts'), /room \? ROUTES\.worldRoom\(room\) : chat \? ROUTES\.chat\(chat\) : ROUTES\.games/);
});

it('a game against the computer opened from a table goes back to the screen under it', () => {
  const text = src('solo/PracticeScreen.tsx');
  assert.match(text, /const out = \(\) => \(atOnce \? close\(\) : setSetup\(null\)\)/);
  assert.match(text, /canGoBack\(\) \? router\.back\(\)/);
});

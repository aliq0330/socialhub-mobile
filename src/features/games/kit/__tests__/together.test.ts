import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { together } from '../stage/together.ts';

describe('waiting for everybody behind the loading screen', () => {
  it('waits for all, but not for ever, and not for somebody who cannot be loaded', async () => {
    let done = false;
    await together(Promise.resolve(), new Promise<void>((r) => { setTimeout(() => { done = true; r(); }, 15); }), 1000);
    assert.ok(done);
    const from = Date.now();
    await together(Promise.resolve(), new Promise<void>(() => {}), 30);
    assert.ok(Date.now() - from < 500);
    await together(Promise.resolve(), Promise.reject(new Error('x')), 1000);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mayAutoOpenCreator, parseCrumb, serializeCrumb } from '../engine/launchGuard.ts';

describe('creator crash guard', () => {
  it('opens the creator automatically only when no earlier launch was left unfinished', () => {
    assert.equal(mayAutoOpenCreator(null), true);
    assert.equal(mayAutoOpenCreator({ stage: 'rig:files', at: 1, auto: true }), false);
    assert.equal(mayAutoOpenCreator({ stage: 'open', at: 1, auto: false }), false);
  });

  it('round-trips a breadcrumb and shortens a long stage', () => {
    const c = parseCrumb(serializeCrumb({ stage: 'apply:look', at: 1234, auto: true }));
    assert.deepEqual(c, { stage: 'apply:look', at: 1234, auto: true });
    assert.equal(parseCrumb(serializeCrumb({ stage: 'x'.repeat(200), at: 1, auto: false }))!.stage.length, 60);
  });

  it('treats anything that is not a breadcrumb as none (never blocks, never throws)', () => {
    for (const raw of [null, undefined, '', 'nope', '{}', '[]', 'null', '{"stage":3,"at":1}', '{"stage":"a","at":"x"}', '{"stage":"a","at":null}']) {
      assert.equal(parseCrumb(raw as string | null | undefined), null, String(raw));
    }
  });
});

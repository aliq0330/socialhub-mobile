import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  MAX_MESSAGE_LENGTH,
  MAX_STAGES,
  addStage,
  describeError,
  diedDuringLaunch,
  newTrail,
  parseTrail,
  serializeTrail,
  trailReport,
  withError,
} from '../bootTrail.ts';

describe('start-up diagnostics trail', () => {
  it('records stages in order, skips an immediate repeat and keeps only the newest ones', () => {
    let t = newTrail('android', 1000);
    t = addStage(addStage(addStage(t, 'js'), 'js'), 'auth:signedIn');
    assert.deepEqual(t.stages, ['js', 'auth:signedIn']);
    for (let i = 0; i < MAX_STAGES + 5; i += 1) t = addStage(t, `route:/r${i}`);
    assert.equal(t.stages.length, MAX_STAGES);
    assert.equal(t.stages[t.stages.length - 1], `route:/r${MAX_STAGES + 4}`);
  });

  it('a launch that never became stable is reported at the next launch; a stable one or none is not', () => {
    assert.equal(diedDuringLaunch(null), false);
    assert.equal(diedDuringLaunch(newTrail('android', 1)), true);
    assert.equal(diedDuringLaunch({ ...newTrail('android', 1), stable: true }), false);
  });

  it('round-trips a trail with its error', () => {
    const t = withError(addStage(newTrail('android', 1234), 'js'), new TypeError('boom'), true);
    const back = parseTrail(serializeTrail(t));
    assert.ok(back);
    assert.deepEqual(back.stages, ['js']);
    assert.equal(back.platform, 'android');
    assert.equal(back.error?.message, 'TypeError: boom');
    assert.equal(back.error?.fatal, true);
  });

  it('describes non-Error values and shortens long messages', () => {
    assert.equal(describeError('plain', false).message, 'plain');
    assert.equal(describeError({ code: 7 }, false).message, '{"code":7}');
    assert.equal(describeError(undefined, false).message, 'undefined');
    assert.equal(describeError(new Error('x'.repeat(1000)), false).message.length, MAX_MESSAGE_LENGTH);
  });

  it('treats anything that is not a trail as none (never throws)', () => {
    for (const raw of [null, undefined, '', 'nope', '{}', '[]', 'null', '{"startedAt":"x","stages":[]}', '{"startedAt":1}', '{"startedAt":1,"stages":"a"}']) {
      assert.equal(parseTrail(raw), null, String(raw));
    }
    const odd = parseTrail('{"startedAt":5,"stages":["a",3,"b"],"error":{"message":4}}');
    assert.deepEqual(odd?.stages, ['a', 'b']);
    assert.equal(odd?.error, null);
    assert.equal(odd?.stable, false);
  });

  it('builds a plain-text report with the stages and the error', () => {
    const t = withError(addStage(addStage(newTrail('android', 0), 'js'), 'route:/'), new Error('bad'), true);
    const report = trailReport(t);
    assert.match(report, /platform: android/);
    assert.match(report, /stages: js > route:\//);
    assert.match(report, /error \(fatal\): Error: bad/);
  });
});

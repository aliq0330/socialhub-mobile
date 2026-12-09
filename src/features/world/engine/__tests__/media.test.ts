import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { unavailableMedia } from '../media.ts';

describe('media (architecture only)', () => {
  it('reports honestly that voice and video do not work', async () => {
    assert.equal(unavailableMedia.capabilities.audio, false);
    assert.equal(unavailableMedia.capabilities.video, false);
    assert.ok(unavailableMedia.capabilities.reason);
    assert.equal(await unavailableMedia.setMicEnabled(true), 'unavailable');
    assert.equal(await unavailableMedia.setCameraEnabled(true), 'unavailable');
    const joined = await unavailableMedia.join('room', { onSpeaking() {}, onError() {} });
    assert.equal(joined.ok, false);
  });
});

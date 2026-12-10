import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapAvatarError } from '../errors.ts';

describe('error mapping', () => {
  it('maps database, rate and network errors without leaking raw messages', () => {
    assert.equal(mapAvatarError({ code: '23514', message: 'violates check constraint "avatars_configs_small"' }).code, 'invalid_avatar');
    assert.equal(mapAvatarError({ code: '42501', message: 'permission denied' }).code, 'forbidden');
    assert.equal(mapAvatarError({ message: 'Failed to fetch' }).code, 'network');
    const unknown = mapAvatarError({ code: 'XX000', message: 'internal stack trace' });
    assert.equal(unknown.code, 'unknown');
    assert.ok(!unknown.message.includes('stack trace'));
  });
});

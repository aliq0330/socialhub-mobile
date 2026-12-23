import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { selectMovementProvider } from '../transportProvider.ts';

describe('selectMovementProvider', () => {
  it('uses the Cloudflare relay when nothing is configured', () => {
    for (const nothing of ['', undefined, null]) assert.deepEqual(selectMovementProvider(nothing), { id: 'cloudflare', requested: '', fellBack: false });
  });

  it('accepts the known names in any case and with spaces (supabase is the way back)', () => {
    assert.deepEqual(selectMovementProvider(' Supabase '), { id: 'supabase', requested: 'supabase', fellBack: false });
    assert.deepEqual(selectMovementProvider('CLOUDFLARE'), { id: 'cloudflare', requested: 'cloudflare', fellBack: false });
  });

  it('falls back (and says so) for a provider that does not exist', () => {
    assert.deepEqual(selectMovementProvider('nonsense'), { id: 'cloudflare', requested: 'nonsense', fellBack: true });
  });
});

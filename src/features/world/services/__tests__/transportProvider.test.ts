import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { selectMovementProvider } from '../transportProvider.ts';

describe('selectMovementProvider', () => {
  it('uses Supabase when nothing is configured', () => {
    assert.deepEqual(selectMovementProvider(''), { id: 'supabase', requested: '', fellBack: false });
    assert.deepEqual(selectMovementProvider(undefined), { id: 'supabase', requested: '', fellBack: false });
    assert.deepEqual(selectMovementProvider(null), { id: 'supabase', requested: '', fellBack: false });
  });

  it('accepts the known name in any case and with spaces', () => {
    assert.deepEqual(selectMovementProvider(' Supabase '), { id: 'supabase', requested: 'supabase', fellBack: false });
  });

  it('falls back (and says so) for a provider that is not available yet', () => {
    assert.deepEqual(selectMovementProvider('cloudflare'), { id: 'supabase', requested: 'cloudflare', fellBack: true });
    assert.deepEqual(selectMovementProvider('nonsense'), { id: 'supabase', requested: 'nonsense', fellBack: true });
  });
});

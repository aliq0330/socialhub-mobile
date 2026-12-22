import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'node:test';

import { normalizeCreatorConfig, serializeCreatorConfig } from '../engine/config.ts';

it('the avatars of the demo accounts are exactly what the creator would store', () => {
  const sql = readFileSync(new URL('../../../../../supabase/migrations/20261226000000_demo_content.sql', import.meta.url), 'utf8');
  const avatars = [...sql.matchAll(/'(\{"schemaVersion"[^']*\})'/g)].map((m) => JSON.parse(m[1]!) as Record<string, unknown>);
  assert.equal(avatars.length, 16);
  assert.equal(new Set(avatars.map((a) => JSON.stringify([a.hair, a.top]))).size, 16, 'no two look the same');
  for (const a of avatars) {
    const kept = serializeCreatorConfig(normalizeCreatorConfig(a));
    delete kept.updatedAt;
    assert.deepEqual(kept, a);
  }
});

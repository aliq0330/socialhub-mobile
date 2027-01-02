import { registerFaceLoader, type Portrait } from '@/core/faces';
import { supabase } from '@/services/supabase/client';

import { normalizeCreatorConfig } from '../engine/config';
import { portraitOf } from '../engine/portrait';

/** Only what the round picture shows is read, not the whole avatar. */
const PARTS = ['sex', 'faceId', 'skinTone', 'top', 'bottom', 'hair', 'hairColor', 'beard', 'mustache', 'beardColor', 'glasses', 'frameColor', 'lensColor'] as const;
const COLUMNS = `user_id, ${PARTS.map((p) => `${p.toLowerCase()}:creator_config->>${p}`).join(', ')}`;

/**
 * The pictures of people in lists: the face, hair and top of their stored avatar. Row Level Security of `avatars` applies
 * (`can_view_profile`), so a person I may not see simply stays without a face.
 */
export function installFaceLoader(): void {
  const client = supabase;
  if (!client) return;
  registerFaceLoader(async (userIds) => {
    const { data, error } = await client.from('avatars').select(COLUMNS).in('user_id', [...userIds].slice(0, 200));
    if (error) throw error;
    const found = new Map<string, Portrait>();
    for (const row of (data ?? []) as unknown as Array<Record<string, string | null> & { user_id: string }>) {
      if (row.sex !== 'female' && row.sex !== 'male') continue;
      found.set(row.user_id, portraitOf(normalizeCreatorConfig(Object.fromEntries(PARTS.map((p) => [p, row[p.toLowerCase()]])))));
    }
    return found;
  });
}

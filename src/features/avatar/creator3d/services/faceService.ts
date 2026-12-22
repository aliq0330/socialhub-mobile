import { registerFaceLoader, type FaceSex } from '@/core/faces';
import { supabase } from '@/services/supabase/client';

/**
 * Which face the list pictures show for a person: the sex in their stored avatar. Row Level Security of `avatars` applies
 * (`can_view_profile`), so a person I may not see simply stays without a face.
 */
export function installFaceLoader(): void {
  const client = supabase;
  if (!client) return;
  registerFaceLoader(async (userIds) => {
    const { data, error } = await client.from('avatars').select('user_id, sex:creator_config->>sex').in('user_id', [...userIds].slice(0, 200));
    if (error) throw error;
    const found = new Map<string, FaceSex>();
    for (const row of (data ?? []) as Array<{ user_id: string; sex: string | null }>) {
      if (row.sex === 'female' || row.sex === 'male') found.set(row.user_id, row.sex);
    }
    return found;
  });
}

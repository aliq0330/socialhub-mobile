import { registerFrameLoader } from '@/core/frames';
import { supabase } from '@/services/supabase/client';

/** Who wears which frame: the server answers only for people whose profile I may see (`people_frames`). */
export function installFrameLoader(): void {
  const client = supabase;
  if (!client) return;
  registerFrameLoader(async (userIds) => {
    const found = new Map<string, string>();
    for (let i = 0; i < userIds.length; i += 200) {
      const { data, error } = await client.rpc('people_frames', { people: userIds.slice(i, i + 200) });
      if (error) throw error;
      for (const [id, item] of Object.entries((data ?? {}) as Record<string, unknown>)) if (typeof item === 'string') found.set(id, item);
    }
    return found;
  });
}

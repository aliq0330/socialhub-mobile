import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import { DEMO_USER_ID } from '@/features/account/public';
import { supabase } from '@/services/supabase/client';

import type { SocialServices } from './socialServices';
import { DEMO_PEOPLE, MockSocialGraph } from './mock/mockSocialGraph';
import { SupabaseBlockService, SupabaseFriendshipService, SupabasePresenceService, SupabaseUserSearchService } from './supabase/supabaseSocialServices';

/** The one place that chooses between the real backend (RPC functions) and the labelled demo graph. */
function createServices(): SocialServices {
  if (isSupabaseConfigured && supabase && supabaseConfig.configured) {
    const client = supabase;
    return {
      friendship: new SupabaseFriendshipService(client),
      search: new SupabaseUserSearchService(client),
      blocks: new SupabaseBlockService(client),
      presence: new SupabasePresenceService(client),
    };
  }
  const graph = new MockSocialGraph(DEMO_USER_ID, DEMO_PEOPLE);
  graph.seedFriend('demo-maya');
  graph.seedFriend('demo-diego');
  graph.seedFriend('demo-sofia');
  graph.seedIncoming('demo-kai');
  return graph.services();
}

export const socialServices: SocialServices = createServices();
export const isDemoSocial = socialServices.friendship.source === 'mock';

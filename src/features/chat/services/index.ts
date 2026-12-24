import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import { createLive } from '@/core/relay/openLive';
import { xhrUploadTransport } from '@/features/account/public';
import { supabase } from '@/services/supabase/client';
import { newId } from '@/shared/utils/id';

import type { ChatServices } from './chatService';
import { MockAttachmentService, MockChatService, MockRealtimeService } from './mock/mockChatService';
import { SupabaseAttachmentService } from './supabase/supabaseAttachments';
import { SupabaseChatService } from './supabase/supabaseChatService';
import { SupabaseRealtimeService } from './supabase/supabaseRealtime';

const randomId = newId;

/** The one place that chooses between the real backend and the labelled in-memory demo. */
function createServices(): ChatServices {
  if (isSupabaseConfigured && supabase && supabaseConfig.configured) {
    const client = supabase;
    const attachments = new SupabaseAttachmentService({
      client,
      supabaseUrl: supabaseConfig.url,
      anonKey: supabaseConfig.anonKey,
      transport: xhrUploadTransport,
      randomId,
    });
    return {
      chat: new SupabaseChatService(client, attachments, async () => (await client.auth.getSession()).data.session?.user.id ?? null),
      attachments,
      realtime: new SupabaseRealtimeService(client, createLive(client)),
    };
  }
  return { chat: new MockChatService(), attachments: new MockAttachmentService(), realtime: new MockRealtimeService() };
}

export const chatServices: ChatServices = createServices();
export const isDemoChat = chatServices.chat.source === 'mock';
export { randomId as newMessageId };

import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import { xhrUploadTransport } from '@/features/account/public';
import { supabase } from '@/services/supabase/client';

import { BugService } from './bugService';

/** Without a backend there is nowhere to send a report: no button, no page. */
export type { BugReport } from './bugService';
export const bugService: BugService | null =
  isSupabaseConfigured && supabase && supabaseConfig.configured
    ? new BugService({ client: supabase, supabaseUrl: supabaseConfig.url, anonKey: supabaseConfig.anonKey, transport: xhrUploadTransport })
    : null;

import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'account',
  name: 'Accounts & profiles',
  description: 'Sign up, sign in, sessions, profiles, privacy settings and profile photos.',
  version: '0.1.0',
  category: 'platform',
  status: 'active',
  icon: 'person-circle-outline',
  dependencies: [],
  defaultEnabled: true,
  // Without it the app cannot know who the user is, so it can never be turned off.
  locked: true,
  // Real accounts need Supabase. Without it the app offers a clearly labelled demo mode.
  requires: { backend: true },
};

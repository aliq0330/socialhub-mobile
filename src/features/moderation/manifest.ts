import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'moderation',
  name: 'Trust & Safety',
  description: 'Reporting for every target, personal mute, account restrictions and appeals, and the staff panel (reports, appeals, users, rooms, communities, economy, security events, audit). Every rule is enforced by the database.',
  version: '1.0.0',
  category: 'platform',
  status: 'preview',
  icon: 'shield-checkmark-outline',
  dependencies: ['account'],
  optionalDependencies: ['friends', 'chat', 'communities', 'rewards'],
  defaultEnabled: true,
  locked: true,
  requires: { backend: true },
};

import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { chatError } from '../../../../shared/utils/messagingErrors.ts';
import type { CommunityService } from '../communityService.ts';
import type { Community, CommunityCategory } from '../../types/index.ts';

/**
 * Labelled DEMO data: a few fake communities so the discovery screen can be shown without a backend.
 * Joining, creating and channel chat need the server and are refused here instead of pretending to work.
 */
const base = { slug: '', avatarPath: null, coverPath: null, visibility: 'public' as const, createdAt: '2026-01-01T00:00:00.000Z', myRole: null, myStatus: 'none' as const, requestStatus: null, rules: null, ownerId: null, full: true };
const DEMO: Community[] = [
  { ...base, id: 'demo-pixel', name: 'Pixel Pioneers', description: 'Retro games, speedruns and weekly co-op nights.', category: 'gaming', memberCount: 18400 },
  { ...base, id: 'demo-owls', name: 'Night Owls Radio', description: 'Share tracks and chat while the city sleeps.', category: 'music', memberCount: 9200 },
  { ...base, id: 'demo-ship', name: 'Ship It Studio', description: 'Indie makers sharing progress, demos and feedback.', category: 'tech', memberCount: 6100 },
  { ...base, id: 'demo-poly', name: 'Polyglot Café', description: 'Practice languages with friendly native speakers.', category: 'learning', memberCount: 12750 },
  { ...base, id: 'demo-lab', name: 'Creator Lab', description: 'Photographers, editors and video makers helping each other.', category: 'creators', memberCount: 7300 },
];

const unavailable = <T>(): Promise<ServiceResult<T>> => Promise.resolve(fail<T>('not_configured', chatError('not_configured').message));

export class MockCommunityService implements CommunityService {
  readonly source = 'mock' as const;

  async discover(options: { search?: string; category?: CommunityCategory | null; sort?: 'popular' | 'new'; size?: number }) {
    const term = (options.search ?? '').trim().toLowerCase();
    return ok({ items: DEMO.filter((c) => (!options.category || c.category === options.category) && (!term || c.name.toLowerCase().includes(term))).slice(0, options.size), next: null });
  }
  async mine() { return ok([] as Community[]); }
  async get(ref: string) {
    const c = DEMO.find((x) => x.id === ref);
    return c ? ok(c) : fail<Community>('not_found', chatError('not_found').message);
  }
  async myInvites() { return ok([]); }
  async listChannels() { return ok([]); }
  async listMembers() { return ok({ items: [], next: null }); }
  async channelPreviews() { return ok([]); }
  async imageUrls() { return ok({}); }
  async listRequests() { return ok({ items: [], next: null }); }
  async listInvites() { return ok({ items: [], next: null }); }
  async listReports() { return ok({ items: [], next: null }); }
  async waiting() { return ok({ requests: null, reports: null }); }

  create() { return unavailable<Community>(); }
  update() { return unavailable<true>(); }
  close() { return unavailable<true>(); }
  transferOwnership() { return unavailable<true>(); }
  join() { return unavailable<true>(); }
  requestJoin() { return unavailable<true>(); }
  cancelRequest() { return unavailable<true>(); }
  leave() { return unavailable<true>(); }
  reviewRequest() { return unavailable<true>(); }
  createInvite() { return unavailable<string>(); }
  revokeInvite() { return unavailable<true>(); }
  previewInvite() { return unavailable<Community>(); }
  joinByInvite() { return unavailable<string>(); }
  inviteUser() { return unavailable<true>(); }
  respondToInvite() { return unavailable<true>(); }
  setRole() { return unavailable<true>(); }
  kick() { return unavailable<true>(); }
  ban() { return unavailable<true>(); }
  unban() { return unavailable<true>(); }
  mute() { return unavailable<true>(); }
  uploadImage() { return unavailable<string>(); }
  createChannel() { return unavailable<string>(); }
  updateChannel() { return unavailable<true>(); }
  deleteChannel() { return unavailable<true>(); }
  reorderChannels() { return unavailable<true>(); }
  resolveReport() { return unavailable<true>(); }
}

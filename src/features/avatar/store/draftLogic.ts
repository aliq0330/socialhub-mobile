import { normalizeAvatarConfig } from '../domain/avatarLogic.ts';
import type { AvatarConfig } from '../domain/types.ts';

/** Offline, per-user local state of the avatar creator. Pure, so it is unit-tested. */
export interface DraftState {
  drafts: Record<string, { config: AvatarConfig; savedAt: string }>;
  /** Users who chose "skip for now" at onboarding. The prompt does not return, but editing stays available. */
  onboardingSkipped: Record<string, true>;
}

export const EMPTY_DRAFT_STATE: DraftState = { drafts: {}, onboardingSkipped: {} };

export function putDraft(state: DraftState, userId: string, config: AvatarConfig, now: string): DraftState {
  return { ...state, drafts: { ...state.drafts, [userId]: { config, savedAt: now } } };
}

export function removeDraft(state: DraftState, userId: string): DraftState {
  if (!(userId in state.drafts)) return state;
  const { [userId]: _removed, ...rest } = state.drafts;
  return { ...state, drafts: rest };
}

export function markOnboardingSkipped(state: DraftState, userId: string): DraftState {
  return { ...state, onboardingSkipped: { ...state.onboardingSkipped, [userId]: true } };
}

/** The stored draft, repaired by the same normaliser used for server data (old app versions, hand edits). */
export function readDraft(state: DraftState, userId: string): { config: AvatarConfig; savedAt: string } | null {
  const draft = state.drafts[userId];
  if (!draft) return null;
  return { config: normalizeAvatarConfig(draft.config), savedAt: draft.savedAt };
}

/** Defensive parse of persisted JSON: anything unexpected becomes an empty state, never a crash. */
export function parsePersisted(value: unknown): DraftState {
  if (typeof value !== 'object' || value === null) return EMPTY_DRAFT_STATE;
  const raw = value as Partial<DraftState>;
  const drafts: DraftState['drafts'] = {};
  if (raw.drafts && typeof raw.drafts === 'object') {
    for (const [userId, entry] of Object.entries(raw.drafts)) {
      if (entry && typeof entry === 'object' && 'config' in entry && typeof (entry as { savedAt?: unknown }).savedAt === 'string') {
        drafts[userId] = { config: entry.config as AvatarConfig, savedAt: (entry as { savedAt: string }).savedAt };
      }
    }
  }
  const onboardingSkipped: DraftState['onboardingSkipped'] = {};
  if (raw.onboardingSkipped && typeof raw.onboardingSkipped === 'object') {
    for (const [userId, v] of Object.entries(raw.onboardingSkipped)) if (v === true) onboardingSkipped[userId] = true;
  }
  return { drafts, onboardingSkipped };
}

/** Whether to send a signed-in user to the avatar creator: no avatar yet, and they have not skipped. */
export function shouldPromptOnboarding(input: { hasAvatar: boolean | null; skipped: boolean; loading: boolean }): boolean {
  if (input.loading || input.hasAvatar === null) return false;
  return !input.hasAvatar && !input.skipped;
}

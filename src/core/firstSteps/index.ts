import { create } from 'zustand';

import type { IconName } from '@/shared/components/Icon';

/** Extension point: what somebody new does first (their avatar, a game, a friend). Each module brings its own step; the account module draws the card on the Home tab. */
export const FIRST_STEPS_EXTENSION = 'home.first-steps';

export interface FirstStep {
  id: string;
  /** Lower comes first. */
  order: number;
  icon: IconName;
  title: () => string;
  text: () => string;
  /** Whether I have done it; null while that is not known. */
  useDone: () => boolean | null;
  open: () => void;
}

/** While the card is on the Home tab, sections marked `later` wait: somebody new sees a few things first. */
export const useFirstStepsOpen = create<{ open: boolean }>(() => ({ open: false }));

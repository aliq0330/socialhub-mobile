import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { FIRST_SPOT, readSpot, type Spot } from './engine/spot';

interface BugButtonState {
  /** The person's own switch in the settings. */
  shown: boolean;
  spot: Spot;
  /** A report is being made: no button stands on its pages. */
  busy: boolean;
}

/** Where the button stands and whether it is there at all: kept on this phone. */
export const useBugButton = create<BugButtonState>()(
  persist((): BugButtonState => ({ shown: true, spot: FIRST_SPOT, busy: false }), {
    name: 'socialhub.bugs.v1',
    storage: createJSONStorage(() => AsyncStorage),
    partialize: ({ shown, spot }) => ({ shown, spot }),
    merge: (saved, now) => ({ ...now, shown: (saved as Partial<BugButtonState> | null)?.shown !== false, spot: readSpot((saved as Partial<BugButtonState> | null)?.spot) }),
  }),
);

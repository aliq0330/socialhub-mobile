import { create } from 'zustand';

import type { Voice } from '@/features/voice';

/** What `CrewRuntime` holds for the whole app: the voice of my group, and whether its news arrive by themselves. */
export const useCrewLine = create<{ voice: Voice | null; live: boolean }>(() => ({ voice: null, live: false }));

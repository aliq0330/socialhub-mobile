import { useEffect } from 'react';
import { create } from 'zustand';

/** The microphone of the room as one button, for a page that gives it a place of its own in its header. */
export interface VoiceKnob {
  mic: 'off' | 'opening' | 'on' | 'held';
  /** How many have their microphone open. */
  open: number;
  /** Who talks now. */
  speaking: readonly string[];
  tap(): void;
  /** The people of the conversation: who is loud, who is mute. */
  people(): void;
}

const useKnobs = create<{ knob: VoiceKnob | null; homes: number }>(() => ({ knob: null, homes: 0 }));

/** The voice chat of a game hands its button over while `knob` is not null. */
export const giveKnob = (knob: VoiceKnob | null): void => useKnobs.setState({ knob });
/** A page shows the button itself: the handle at the edge stays away. */
export const useHasHome = (): boolean => useKnobs((s) => s.homes > 0);

/** For a page with a place for the microphone; null while there is no voice chat here. */
export function useVoiceKnob(here: boolean): VoiceKnob | null {
  useEffect(() => {
    if (!here) return undefined;
    useKnobs.setState((s) => ({ homes: s.homes + 1 }));
    return () => useKnobs.setState((s) => ({ homes: s.homes - 1 }));
  }, [here]);
  return useKnobs((s) => (here ? s.knob : null));
}

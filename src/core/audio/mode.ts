import { setAudioModeAsync, type AudioMode } from 'expo-audio';

/**
 * A phone has ONE audio mode for the whole app. Games, music and the voice recorder say what they want here instead of asking the system themselves,
 * because a game that asks for "only play" would cut off the microphone of a running conversation. While somebody talks, the conversation decides:
 * recording is allowed, the sound comes out of the loudspeaker, and the game goes on underneath.
 */
type Wish = Partial<AudioMode>;
const TALKING: Wish = { allowsRecording: true, playsInSilentMode: true, interruptionMode: 'mixWithOthers', shouldRouteThroughEarpiece: false, shouldPlayInBackground: false };

let wish: Wish | null = null;
let talking = false;

export function setAppAudioMode(mode: Wish): Promise<void> {
  wish = mode;
  return talking ? Promise.resolve() : setAudioModeAsync(mode);
}

/** The voice chat begins or ends. While it runs, call it again after every new connection: the sound library sets the phone its own way then. */
export function setTalking(on: boolean): void {
  if (!on && !talking) return;
  talking = on;
  void setAudioModeAsync(on ? TALKING : { allowsRecording: false, ...(wish ?? { playsInSilentMode: false, interruptionMode: 'mixWithOthers' }) }).catch(() => undefined);
}

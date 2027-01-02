import type { FeatureModule } from '@/core/modules';

import { manifest } from './manifest';

export const voiceModule: FeatureModule = { manifest };

export { VoiceDock, VoiceDockView, type VoiceFace } from './live/VoiceDock';
export { useVoiceAside } from './live/aside';
export { useVoiceKnob, type VoiceKnob } from './live/knob';
export { VoiceSheet } from './live/VoiceSheet';
export { useVoice, type Voice, type VoicePlace } from './live/useVoice';
export { ME as VOICE_ME, type VoiceState } from './live/call';

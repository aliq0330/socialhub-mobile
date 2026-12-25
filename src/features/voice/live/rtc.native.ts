import { NativeModules } from 'react-native';

import { setTalking } from '@/core/audio/mode';

import type { Rtc } from './call.ts';

/**
 * WebRTC of the app, from `react-native-webrtc`. It is native code: a build of our own has it, Expo Go does not. So the library is loaded only when its
 * native part is there; without it there is no voice chat and nothing else changes.
 */
export function openRtc(): Rtc | null {
  if (!(NativeModules as Record<string, unknown>).WebRTCModule) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const lib = require('react-native-webrtc') as typeof import('react-native-webrtc');
  return {
    peer: (ice) => new lib.RTCPeerConnection({ iceServers: ice, bundlePolicy: 'max-bundle' } as ConstructorParameters<typeof lib.RTCPeerConnection>[0]) as unknown as RTCPeerConnection,
    async mic() {
      try {
        const s = await lib.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } as never, video: false });
        return s.getAudioTracks()[0]! as unknown as MediaStreamTrack;
      } catch (e) {
        const x = e as { name?: string; message?: string };
        throw new Error(/NotAllowed|Permission|Security/i.test(`${x.name} ${x.message}`) ? 'denied' : 'device');
      }
    },
    // The library lets every voice it receives sound by itself; it is only switched on and off.
    play(track) {
      track.enabled = true;
      return { stop: () => { track.enabled = false; } };
    },
    active: setTalking,
  };
}

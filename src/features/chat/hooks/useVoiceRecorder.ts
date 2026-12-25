import { RecordingPresets, requestRecordingPermissionsAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { useCallback, useState } from 'react';

import { setAppAudioMode } from '@/core/audio/mode';

import { translate } from '../../../core/i18n/translate.ts';
import type { PickedFile } from '../types';
import { sizeOfUri } from '../services/pickedFiles';

const MIN_MS = 800;

/**
 * Voice message recording with expo-audio. Records AAC in an .m4a container (sent as audio/mp4).
 * Whether this works inside Expo Go on a phone has not been verified on a device.
 */
export function useVoiceRecorder() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 250);
  const [error, setError] = useState<string | null>(null);

  /** Returns `null` when recording started, otherwise the message to show. */
  const start = useCallback(async (): Promise<string | null> => {
    setError(null);
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        const message = translate('messages.attach.permissionMic');
        setError(message);
        return message;
      }
      await setAppAudioMode({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      return null;
    } catch {
      const message = translate('messages.attach.pickFailed');
      setError(message);
      return message;
    }
  }, [recorder]);

  /** Stops and returns the recording. `file` is `null` when it was cancelled or too short (then `message` says why, if it should be shown). */
  const finish = useCallback(
    async (keep: boolean): Promise<{ file: PickedFile | null; message: string | null }> => {
      const durationMs = state.durationMillis;
      try {
        await recorder.stop();
        await setAppAudioMode({ allowsRecording: false });
      } catch {
        return { file: null, message: translate('messages.attach.pickFailed') };
      }
      const uri = recorder.uri;
      if (!keep || !uri) return { file: null, message: null };
      if (durationMs < MIN_MS) {
        const message = translate('messages.attach.recordTooShort');
        setError(message);
        return { file: null, message };
      }
      return { file: { uri, name: `voice-${Date.now()}.m4a`, mime: 'audio/mp4', size: await sizeOfUri(uri), durationMs }, message: null };
    },
    [recorder, state.durationMillis],
  );

  return { recording: state.isRecording, durationMs: state.durationMillis, error, start, finish };
}

import AsyncStorage from '@react-native-async-storage/async-storage';

import { markBoot } from '@/core/diagnostics';

import { parseCrumb, serializeCrumb, type LaunchCrumb } from '../engine/launchGuard';

const KEY = 'avatar-creator-launch';

/** Storage failures never matter to the app: the guard then simply does not guard. */
export async function readCrumb(): Promise<LaunchCrumb | null> {
  try {
    return parseCrumb(await AsyncStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function writeCrumb(stage: string, auto: boolean): void {
  markBoot(`creator:${stage}`);
  void AsyncStorage.setItem(KEY, serializeCrumb({ stage, at: Date.now(), auto })).catch(() => {});
}

export function clearCrumb(): void {
  void AsyncStorage.removeItem(KEY).catch(() => {});
}

import { Platform } from 'react-native';

import { onShortMemory } from '@/core/gl';

import type { SignedUrls } from './signedUrls.ts';

/** The image view that keeps what it has downloaded on the phone. Null in a browser (it keeps files itself) and in an installed app without the module. */
export const KeptImage = ((): typeof import('expo-image').Image | null => {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('expo-image') as typeof import('expo-image')).Image;
  } catch {
    return null;
  }
})();

// Photos that are not on the screen are read from the phone's storage again when they are.
if (KeptImage) onShortMemory(() => void KeptImage?.clearMemoryCache().catch(() => undefined));

const stores = new Set<SignedUrls>();
/** A store of addresses that must not outlive the account they were made for. */
export function ofAccount(store: SignedUrls): SignedUrls {
  stores.add(store);
  return store;
}

/** Pictures one account has seen are not left on the phone for the next one. */
export function forgetPhotos(): void {
  for (const s of stores) s.forget();
  if (!KeptImage) return;
  void Promise.all([KeptImage.clearMemoryCache(), KeptImage.clearDiskCache()]).catch(() => undefined);
}

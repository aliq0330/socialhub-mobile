import { Platform } from 'react-native';
import { create } from 'zustand';

type BatteryModule = typeof import('expo-battery');

/**
 * Whether the phone is saving power (iPhone: "Low Power Mode", Android: "Battery Saver"). While it is, a 3D view on automatic quality shows 30
 * pictures a second with fewer pixels, and goes back by itself when it is switched off. A quality chosen by hand is never touched.
 */
export const useLowPower = create<{ on: boolean }>(() => ({ on: false }));
export const lowPowerNow = (): boolean => useLowPower.getState().on;

/** Pictures a second and share of the picture's sharpness (each side) while the phone saves power: about 72 % of the pixels. */
export const SAVING = { fps: 30, share: 0.85 } as const;

function listen(): void {
  if (Platform.OS === 'web') return;
  try {
    // an app build made before this module was added does not have its native half: then nothing is ever saved
    const battery = require('expo-battery') as BatteryModule; // eslint-disable-line @typescript-eslint/no-require-imports
    const set = (on: boolean) => {
      if (useLowPower.getState().on !== on) useLowPower.setState({ on });
    };
    void battery.isLowPowerModeEnabledAsync().then(set, () => undefined);
    battery.addLowPowerModeListener((e) => set(e.lowPowerMode));
  } catch {
    // no such module here
  }
}
listen();

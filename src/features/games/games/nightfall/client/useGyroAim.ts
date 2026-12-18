import { useEffect, useRef, type MutableRefObject } from 'react';
import { Platform } from 'react-native';

import type { GyroSettings } from './settingsModel.ts';
import { addLook, type InputState } from './input.ts';

/**
 * Gyroscope aim: turning the phone turns the view, on top of the touch controls (expo-sensors Gyroscope). Rotation rates come in
 * the device's own axes; which axis is "up" depends on how the phone is turned, so the screen orientation picks the mapping.
 * Calibration measures the sensor's drift while the phone lies still and subtracts it; tiny rates (hand tremor) are ignored.
 */
type SensorsModule = typeof import('expo-sensors');
type OrientationModule = typeof import('expo-screen-orientation');

let sensors: SensorsModule | null | undefined;
let orientationMod: OrientationModule | null | undefined;

function sensorsModule(): SensorsModule | null {
  if (Platform.OS === 'web') return null;
  if (sensors === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      sensors = require('expo-sensors') as SensorsModule;
    } catch {
      sensors = null;
    }
  }
  return sensors;
}

function screenOrientation(): OrientationModule | null {
  if (Platform.OS === 'web') return null;
  if (orientationMod === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      orientationMod = require('expo-screen-orientation') as OrientationModule;
    } catch {
      orientationMod = null;
    }
  }
  return orientationMod;
}

/** Drift of the sensor (rad/s) measured by `calibrateGyro`. */
const bias = { x: 0, y: 0, z: 0 };
const DEAD = 0.015;

/** Device rates → view rates (yaw left positive, pitch up positive) for a screen orientation code of expo-screen-orientation. */
export function gyroToLook(x: number, y: number, orientation: number): [number, number] {
  // 1 portrait up, 2 portrait down, 3 landscape left (top of the phone to the right), 4 landscape right (top to the left).
  if (orientation === 3) return [-x, y];
  if (orientation === 4) return [x, -y];
  if (orientation === 2) return [-y, -x];
  return [y, x];
}

export async function gyroAvailable(): Promise<boolean> {
  const m = sensorsModule();
  if (!m) return false;
  try {
    return await m.Gyroscope.isAvailableAsync();
  } catch {
    return false;
  }
}

/** Measures the resting drift for `ms` milliseconds (keep the phone still). Resolves false when there is no gyroscope. */
export function calibrateGyro(ms = 1500): Promise<boolean> {
  const m = sensorsModule();
  if (!m) return Promise.resolve(false);
  return new Promise((resolve) => {
    let n = 0;
    const sum = { x: 0, y: 0, z: 0 };
    let sub: { remove(): void } | null = null;
    try {
      m.Gyroscope.setUpdateInterval(16);
      sub = m.Gyroscope.addListener((r) => {
        n++;
        sum.x += r.x;
        sum.y += r.y;
        sum.z += r.z;
      });
    } catch {
      resolve(false);
      return;
    }
    setTimeout(() => {
      sub?.remove();
      if (n < 5) {
        resolve(false);
        return;
      }
      bias.x = sum.x / n;
      bias.y = sum.y / n;
      bias.z = sum.z / n;
      resolve(true);
    }, ms);
  });
}

export function useGyroAim(input: MutableRefObject<InputState>, settings: GyroSettings, active: boolean, aiming: () => boolean): void {
  const cfg = useRef(settings);
  cfg.current = settings;
  const aimRef = useRef(aiming);
  aimRef.current = aiming;
  useEffect(() => {
    const m = sensorsModule();
    if (!m || !active || !settings.enabled) return undefined;
    let orientation = 1;
    const so = screenOrientation();
    let orientSub: { remove(): void } | null = null;
    if (so) {
      so.getOrientationAsync()
        .then((o) => {
          orientation = o;
        })
        .catch(() => undefined);
      try {
        orientSub = so.addOrientationChangeListener((e) => {
          orientation = e.orientationInfo.orientation;
        });
      } catch {
        orientSub = null;
      }
    }
    let last = 0;
    let sub: { remove(): void } | null = null;
    try {
      m.Gyroscope.setUpdateInterval(16);
      sub = m.Gyroscope.addListener((r) => {
        const now = Date.now();
        const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
        last = now;
        if (!dt) return;
        const c = cfg.current;
        let [yawRate, pitchRate] = gyroToLook(r.x - bias.x, r.y - bias.y, orientation);
        if (Math.abs(yawRate) < DEAD) yawRate = 0;
        if (Math.abs(pitchRate) < DEAD) pitchRate = 0;
        const k = aimRef.current() ? c.adsSensitivity : c.sensitivity;
        const dy = c.horizontal ? yawRate * dt * k * (c.invertX ? -1 : 1) : 0;
        const dp = c.vertical ? pitchRate * dt * k * (c.invertY ? -1 : 1) : 0;
        if (dy || dp) addLook(input.current, dy, dp);
      });
    } catch {
      sub = null;
    }
    return () => {
      sub?.remove();
      orientSub?.remove();
    };
  }, [input, active, settings.enabled]);
}

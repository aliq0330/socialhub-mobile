import { useEffect, useRef, type MutableRefObject } from 'react';
import { Platform } from 'react-native';

import type { GyroSettings } from './settingsModel.ts';
import { gyroToLook, screenRight, upFromAccel, type Vec3 } from './gyroMath.ts';
import { addLook, type InputState } from './input.ts';

/**
 * Gyroscope aim: turning the phone turns the view, on top of the touch controls (expo-sensors Gyroscope). Rotation rates come in
 * the device's own axes; the accelerometer (gravity) tells which way is up and which way the screen's right is, in any holding
 * (gyroMath.ts), so no screen-orientation flag is needed. Calibration measures the sensor's drift while the phone lies still and
 * subtracts it; tiny rates (hand tremor) are ignored.
 */
type SensorsModule = typeof import('expo-sensors');

let sensors: SensorsModule | null | undefined;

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

/** Drift of the sensor (rad/s) measured by `calibrateGyro`. */
const bias = { x: 0, y: 0, z: 0 };
const DEAD = 0.015;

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
    // Gravity (low-pass filtered accelerometer) → which way is up and where the screen's right is.
    let up: Vec3 = [0, 0, 0];
    let right: Vec3 = [0, -1, 0];
    let accSub: { remove(): void } | null = null;
    try {
      m.Accelerometer.setUpdateInterval(32);
      accSub = m.Accelerometer.addListener((a) => {
        const u = upFromAccel([a.x, a.y, a.z], Platform.OS === 'ios');
        if (u[0] === 0 && u[1] === 0 && u[2] === 0) return;
        up = up[0] === 0 && up[1] === 0 && up[2] === 0 ? u : [up[0] * 0.85 + u[0] * 0.15, up[1] * 0.85 + u[1] * 0.15, up[2] * 0.85 + u[2] * 0.15];
        right = screenRight(up, right);
      });
    } catch {
      accSub = null;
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
        if (up[0] === 0 && up[1] === 0 && up[2] === 0) return; // gravity not read yet
        let [yawRate, pitchRate] = gyroToLook([r.x - bias.x, r.y - bias.y, r.z - bias.z], up, right);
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
      accSub?.remove();
    };
  }, [input, active, settings.enabled]);
}

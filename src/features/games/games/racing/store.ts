import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';

import { BEST_KEY, improveBestTable, parseBestTable, type BestTable } from './engine/best';
import { parseSavedRace, type SavedRace } from './engine/resume';
import type { RaceResult } from './engine/race';
import { STEER_SENSITIVITY, STEERINGS, type Steering, type SteerSensitivity } from './engine/input';
import { RIVAL_LEVELS, type RivalLevel } from './engine/rivals';
import { DEFAULT_LAPS, LAP_OPTIONS } from './engine/config';
import { getMode } from './engine/modes';
import { QUALITY_CHOICES, type QualityChoice } from './engine/quality';
import { RESOLUTIONS, loudness, type Resolution } from '../../kit/options';
import { DEFAULT_TRACK_ID, getTrackDef } from './engine/tracks';
import { DEFAULT_VEHICLE_ID, PAINTS, getVehicle } from './engine/vehicles';
import { isCameraMode, type CameraMode } from './rendering/chaseCamera';

/** Personal bests (this phone only). Storage failures never matter to the game. */
export function useRacingBests(): { table: BestTable; record: (key: string, result: RaceResult) => boolean } {
  const [table, setTable] = useState<BestTable>({});
  const ref = useRef(table);
  ref.current = table;
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(BEST_KEY)
      .then((raw) => alive && setTable(parseBestTable(raw)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const record = useCallback((key: string, result: RaceResult) => {
    const next = improveBestTable(ref.current, key, result);
    if (next.isNew) {
      setTable(next.table);
      ref.current = next.table;
      void AsyncStorage.setItem(BEST_KEY, JSON.stringify(next.table)).catch(() => {});
    }
    return next.isNew;
  }, []);
  return { table, record };
}

const PREFS_KEY = 'games.racing.prefs.v1';
export interface RacingPrefs {
  trackId: string;
  vehicleId: string;
  paint: number;
  laps: number;
  mode: string;
  /** How fine the picture is (`auto` follows the phone) and how sharp. Before this there was `quality`, which was Medium for everybody. */
  picture: QualityChoice;
  resolution: Resolution;
  sensitivity: SteerSensitivity;
  /** Race sounds (engine, tyres, nitro, hits) and music, 0..1. Until 2026-12-31 both were a switch: on becomes the first value. */
  sound: number;
  music: number;
  fps: '30' | '60';
  showFps: boolean;
  haptics: boolean;
  /** Two buttons, a slide under the thumb, or the phone itself as the wheel. */
  steering: Steering;
  /** The car gives gas by itself; only the brake takes it away. */
  autoGas: boolean;
  /** The computer's drivers of a race alone (never online). */
  rivals: RivalLevel;
  /** Race screens in landscape (phase 7); the rest of the app stays portrait. */
  landscape: boolean;
  /** Where the camera is while driving. */
  camera: CameraMode;
}

/** The last choices of the setup screen and the steering sensitivity (this phone only). The third value: the stored choices are read. */
export function useRacingPrefs(defaults: RacingPrefs): [RacingPrefs, (patch: Partial<RacingPrefs>) => void, boolean] {
  const [prefs, setPrefs] = useState<RacingPrefs>(defaults);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(PREFS_KEY)
      .then((raw) => {
        if (!alive || !raw) return;
        const v = JSON.parse(raw) as Partial<RacingPrefs>;
        setPrefs((p) => ({ ...p, ...v }));
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, []);
  const update = useCallback((patch: Partial<RacingPrefs>) => {
    setPrefs((p) => {
      const next = { ...p, ...patch };
      void AsyncStorage.setItem(PREFS_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);
  return [prefs, update, loaded];
}

export const DEFAULT_RACING_PREFS: RacingPrefs = { music: 0.6, fps: '60', showFps: false, haptics: true, steering: 'buttons', autoGas: false, rivals: 'medium', trackId: 'coastal_highway', vehicleId: DEFAULT_VEHICLE_ID, paint: 0, laps: DEFAULT_LAPS, mode: 'classic', picture: 'auto', resolution: 'auto', sensitivity: 'medium', sound: 0.9, landscape: true, camera: 'chase' };
const SENSITIVITIES = Object.keys(STEER_SENSITIVITY) as SteerSensitivity[];

/** Stored choices from an older app version or a damaged value are mapped back to valid ones. */
export function sanitizeRacingPrefs(p: RacingPrefs): RacingPrefs {
  return {
    trackId: getTrackDef(p.trackId).id,
    vehicleId: getVehicle(p.vehicleId).id,
    paint: Number.isInteger(p.paint) && p.paint >= 0 && p.paint < PAINTS.length ? p.paint : 0,
    laps: (LAP_OPTIONS as readonly number[]).includes(p.laps) ? p.laps : DEFAULT_LAPS,
    mode: getMode(p.mode).id,
    picture: QUALITY_CHOICES.includes(p.picture) ? p.picture : 'auto',
    resolution: RESOLUTIONS.includes(p.resolution) ? p.resolution : 'auto',
    sensitivity: SENSITIVITIES.includes(p.sensitivity) ? p.sensitivity : 'medium',
    music: loudness(p.music, DEFAULT_RACING_PREFS.music),
    haptics: typeof p.haptics === 'boolean' ? p.haptics : true,
    steering: STEERINGS.includes(p.steering) ? p.steering : 'buttons',
    autoGas: p.autoGas === true,
    rivals: RIVAL_LEVELS.includes(p.rivals) ? p.rivals : 'medium',
    sound: loudness(p.sound, DEFAULT_RACING_PREFS.sound),
    fps: p.fps === '30' ? '30' : '60',
    showFps: p.showFps === true,
    landscape: typeof p.landscape === 'boolean' ? p.landscape : true,
    camera: isCameraMode(p.camera) ? p.camera : 'chase',
  };
}

/**
 * The tape of the online race running now (phase 3): kept on the phone so the race can go on after the app was closed in the
 * background or the race screen was opened again (engine/resume.ts). One race at a time; storage failures never matter.
 */
const LIVE_KEY = 'games.racing.live.v1';

export async function loadSavedRace(expect: { session: string; user: string; slot: number }): Promise<SavedRace | null> {
  try {
    return parseSavedRace(await AsyncStorage.getItem(LIVE_KEY), expect);
  } catch {
    return null;
  }
}

export function keepSavedRace(race: SavedRace): void {
  void AsyncStorage.setItem(LIVE_KEY, JSON.stringify(race)).catch(() => {});
}

export function dropSavedRace(): void {
  void AsyncStorage.removeItem(LIVE_KEY).catch(() => {});
}

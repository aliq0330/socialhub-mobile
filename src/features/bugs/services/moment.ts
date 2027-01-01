import { PixelRatio, Platform, useWindowDimensions } from 'react-native';

import { knownChip, liveView, lowPowerNow, holdScenes } from '@/core/gl';
import { lastSteps, whereNow } from '@/core/diagnostics';
import { useNetworkStore } from '@/core/network';
import { supabaseConfig } from '@/core/config';

import { oppositeOf, PLAIN } from '../engine/colour';
import { readPng } from '../engine/png';
import type { BugInfo } from '../engine/types';
import { takePicture } from './capture';

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
/** Nothing here may keep the person waiting: what is not there in time is unknown. */
const within = <T>(ms: number, work: () => Promise<T>): Promise<T | null> =>
  Promise.race([Promise.resolve().then(work).catch(() => null), wait(ms).then(() => null)]);

/** Pictures a second of an ordinary page, counted for a quarter of a second. */
async function pace(): Promise<number | null> {
  // not while the page of the report is being built
  await wait(600);
  return new Promise((done) => {
    const begun = Date.now();
    let n = 0;
    const next = () => {
      n += 1;
      const ms = Date.now() - begun;
      if (ms >= 250) done(Math.round((n * 1000) / ms));
      else requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
    setTimeout(() => done(n > 1 ? Math.round((n * 1000) / (Date.now() - begun)) : null), 1500);
  });
}

export interface Shot { uri: string; width: number; height: number }

/** The screen as it is now: 3D views lay a still of themselves under their buttons first, or they would be black. */
export async function photograph(size: { width: number; height: number }): Promise<Shot | null> {
  const release = await holdScenes();
  try {
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const uri = await within(8000, takePicture);
    return uri ? { uri, ...size } : null;
  } finally {
    release();
  }
}

/** The colour the marks start with. */
export async function markColour(uri: string): Promise<string> {
  const colour = await within(3000, async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { ImageManipulator, SaveFormat } = require('expo-image-manipulator') as typeof import('expo-image-manipulator');
    const image = await ImageManipulator.manipulate(uri).resize({ width: 48 }).renderAsync();
    const { base64 } = await image.saveAsync({ format: SaveFormat.PNG, base64: true });
    image.release();
    const pixels = base64 ? readPng(Uint8Array.from(atob(base64.replace(/^data:[^,]*,/, '')), (c) => c.charCodeAt(0))) : null;
    return pixels ? oppositeOf(pixels) : null;
  });
  return colour ?? PLAIN;
}

/** An Expo module that this app build has (an older one may lack the newest); asked first, because loading one that is missing stops the app. */
function has(name: string): boolean {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return Platform.OS === 'web' || (require('expo') as typeof import('expo')).requireOptionalNativeModule(name) !== null;
}

/* eslint-disable @typescript-eslint/no-require-imports */
const battery = () => within(1500, async () => {
  if (!has('ExpoBattery')) return null; // i18n-ignore: a native module's name
  const b = require('expo-battery') as typeof import('expo-battery');
  const [level, state] = [await b.getBatteryLevelAsync(), await b.getBatteryStateAsync()];
  return {
    level: level >= 0 ? Math.round(level * 100) / 100 : null,
    charging: state === b.BatteryState.UNKNOWN ? null : state === b.BatteryState.CHARGING || state === b.BatteryState.FULL,
  };
});

const connection = () => within(1500, async (): Promise<BugInfo['net']['type']> => {
  if (!has('ExpoNetwork')) return null; // i18n-ignore: a native module's name
  const n = require('expo-network') as typeof import('expo-network');
  const { type } = await n.getNetworkStateAsync();
  if (type === undefined || type === n.NetworkStateType.UNKNOWN) return null;
  return type === n.NetworkStateType.WIFI ? 'wifi' : type === n.NetworkStateType.CELLULAR ? 'mobile' : type === n.NetworkStateType.NONE ? 'none' : 'other';
});

/** The way to our server and back (ms). Any answer counts. */
const ping = () => within(4000, async () => {
  if (!supabaseConfig.configured) return null;
  const begun = Date.now();
  await fetch(`${supabaseConfig.url}/auth/v1/health`, { headers: { apikey: supabaseConfig.anonKey } });
  return Date.now() - begun;
});

const phone = () => within(1500, async () => {
  const d = has('ExpoDevice') ? (require('expo-device') as typeof import('expo-device')) : null; // i18n-ignore: a native module's name
  let free: number | null = null;
  if (Platform.OS !== 'web' && has('FileSystem')) free = (require('expo-file-system') as typeof import('expo-file-system')).Paths.availableDiskSpace; // i18n-ignore: a native module's name
  const mb = (bytes: number | null | undefined) => (bytes ? Math.round(bytes / 1_048_576) : null);
  return { model: [d?.brand, d?.modelName].filter((x, i, all) => x && !(i === 0 && all[1]?.startsWith(x))).join(' ') || null, system: [d?.osName, d?.osVersion].filter(Boolean).join(' ') || null, memoryMb: mb(d?.totalMemory), freeMb: mb(free) };
});

function build(): Pick<BugInfo['app'], 'version' | 'update' | 'updatedAt'> {
  const c = (require('expo-constants') as typeof import('expo-constants')).default;
  // the update Expo Go or our own build is running, as EAS named it
  const update = c.manifest2 as { id?: string; createdAt?: string } | null;
  return { version: c.expoConfig?.version ?? null, update: update?.id?.slice(0, 8) ?? null, updatedAt: update?.createdAt ?? null };
}
/* eslint-enable @typescript-eslint/no-require-imports */

export interface PageNow { route: string; before: string | null; since: number; id: string | null }
/** What is known at once, at the very moment of the tap. */
export function momentNow(page: PageNow) {
  const where = whereNow();
  return { at: Date.now(), page, where, view: liveView(Date.now(), where !== null), steps: [...lastSteps()], online: useNetworkStore.getState().state.status !== 'offline' };
}

/** Everything the report says about the phone and the moment. */
export async function collect(now: ReturnType<typeof momentNow>, screen: ReturnType<typeof useWindowDimensions>, app: Pick<BugInfo['app'], 'language' | 'theme'>): Promise<BugInfo> {
  const [b, type, ms, d, fps] = await Promise.all([battery(), connection(), ping(), phone(), now.view ? null : pace()]);
  const place = now.where?.where;
  return {
    at: new Date(now.at).toISOString(),
    page: {
      route: now.page.route, before: now.page.before, seconds: Math.round((now.at - (now.where?.since ?? now.page.since)) / 1000),
      kind: place?.kind ?? null, id: place?.id ?? now.page.id, room: place?.room ?? null, people: place?.people ?? null, state: place?.state ?? null,
    },
    picture: { fps: now.view?.fps ?? fps, average: now.view?.average ?? null, lowest: now.view?.lowest ?? null, stops: now.view?.stops ?? null, level: now.view?.level ?? null },
    phone: { model: d?.model ?? null, system: d?.system ?? null, chip: knownChip() || null, memoryMb: d?.memoryMb ?? null, freeMb: d?.freeMb ?? null, width: Math.round(screen.width), height: Math.round(screen.height), scale: PixelRatio.get() },
    battery: { level: b?.level ?? null, charging: b?.charging ?? null, saving: Platform.OS === 'web' ? null : lowPowerNow() },
    net: { type, ping: ms, online: now.online },
    app: { ...build(), ...app, text: Math.round(screen.fontScale * 100) / 100 },
    steps: now.steps.map((s) => ({ at: s.at, kind: s.kind, text: s.text ?? null, of: s.of ?? null })),
  };
}

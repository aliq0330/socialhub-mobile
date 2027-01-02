import { useMemo } from 'react';

import { translateDynamic, useT } from '@/core/i18n';
import { useEconomyLabels, useScopeItems } from '@/features/rewards';

import { useCounter } from '../../shop/ItemSheet';
import { valueOf } from '../../shop/shelf';
import { FPS_LIMITS, qualitiesOf, RESOLUTIONS, SPEEDS, ULTRA_GAMES, type GameOption } from '../options';
import type { OptionsHandle } from '../useGameOptions';
import { TABS, type SettingRow, type SettingTabs, type TabId } from './tabs';

const NONE: readonly CommonOption[] = [];

/** Settings every game has unless its kit says they mean nothing there: then they are not shown. */
export type CommonOption = 'speed' | 'hints' | 'confirm' | 'bigText' | 'calmMotion' | 'haptics' | 'zoom';

/** Own settings that several games share: one name everywhere (`arcade.kit.<key>`) and one page. Everything else is "This game". */
export const SHARED: Readonly<Record<string, { keys: TabId; other: TabId }>> = {
  hold: { keys: 'keys', other: 'picture' }, stick: { keys: 'keys', other: 'play' }, buttons: { keys: 'keys', other: 'play' }, swap: { keys: 'keys', other: 'play' }, labels: { keys: 'keys', other: 'play' },
  countdown: { keys: 'sound', other: 'sound' }, flair: { keys: 'picture', other: 'picture' }, tableView: { keys: 'picture', other: 'picture' }, names: { keys: 'picture', other: 'picture' }, shake: { keys: 'picture', other: 'picture' }, turn: { keys: 'play', other: 'play' },
};

/** Text of a game's own option; the tests check that every one exists in every language. */
export const optionText = (gameId: string, key: string): string => {
  const shared = SHARED[key.split('_')[0]!] !== undefined;
  return translateDynamic(shared ? `arcade.kit.${key}` : `arcade.${gameId}.options.${key}`);
};

/** The looks I own in this game: per slot as choices, and the slots that no free setting of the game has. */
function useOwnedLooks(gameId: string, own: readonly GameOption[]): { slots: string[]; looks: (slot: string) => { value: string; label: string }[] } {
  const labels = useEconomyLabels();
  const mine = (useScopeItems(gameId).data?.items ?? []).filter((i) => i.owned && i.globalSlot === null && i.slot !== 'collection');
  const looks = (slot: string) => mine.filter((i) => i.slot === slot).map((i) => ({ value: valueOf(i), label: labels.item(i.id) }));
  return { slots: [...new Set(mine.map((i) => i.slot))].filter((s) => !own.some((x) => x.key === s)), looks };
}

export interface KitTabsSpec {
  own: readonly GameOption[];
  is3d: boolean;
  without?: readonly CommonOption[];
  extra?: SettingTabs;
  /** The game has a stick and keys that can be arranged. */
  onArrange?: () => void;
}

/** The pages of a game that uses the shared options. */
export function useKitTabs(handle: OptionsHandle, { own, is3d, without = NONE, extra, onArrange }: KitTabsSpec): SettingTabs {
  const t = useT();
  const { gameId, options: o, set } = handle;
  const { slots, looks } = useOwnedLooks(gameId, own);
  const counter = useCounter();
  const bought = slots.join();
  return useMemo(() => {
    const has = (k: CommonOption) => !without.includes(k);
    const toggle = (key: 'haptics' | 'showFps' | 'bigText' | 'calmMotion' | 'hints' | 'confirm', hint?: string): SettingRow => ({ key, kind: 'toggle', title: t(`arcade.kit.${key}`), hint, value: o[key], onChange: (v) => set({ [key]: v }) });
    const pages: Record<TabId, SettingRow[]> = {
      sound: [
        { key: 'music', kind: 'level', title: t('arcade.kit.music'), value: o.music, onChange: (music) => set({ music }) },
        { key: 'effects', kind: 'level', title: t('arcade.kit.effects'), value: o.effects, onChange: (effects) => set({ effects }) },
        ...(has('haptics') ? [toggle('haptics')] : []),
      ],
      picture: [
        { key: 'quality', kind: 'pick', title: t('arcade.kit.quality'), hint: is3d ? (ULTRA_GAMES.has(gameId) && o.quality === 'ultra' ? t('arcade.kit.ultraHint') : t('arcade.kit.qualityHint')) : t('arcade.kit.qualityFlatHint'), value: o.quality, options: qualitiesOf(gameId, is3d).map((v) => ({ value: v, label: t(`arcade.kit.quality_${v}`) })), onChange: (quality) => set({ quality }) },
        ...(is3d ? [
          { key: 'resolution', kind: 'pick', title: t('arcade.kit.resolution'), hint: t('arcade.kit.resolutionHint'), value: o.resolution, options: RESOLUTIONS.map((v) => ({ value: v, label: v === 'auto' ? t('arcade.kit.quality_auto') : t('arcade.kit.percent', { value: v }) })), onChange: (resolution) => set({ resolution }) },
          { key: 'fps', kind: 'pick', title: t('arcade.kit.fps'), value: o.fps, options: FPS_LIMITS.map((v) => ({ value: v, label: v === 'max' ? t('arcade.kit.fpsMax') : t('arcade.kit.fpsValue', { value: v }) })), onChange: (fps) => set({ fps }) },
        ] satisfies SettingRow[] : []),
        toggle('showFps'),
        ...(has('bigText') ? [toggle('bigText')] : []),
        ...(has('calmMotion') ? [toggle('calmMotion', t('arcade.kit.calmMotionHint'))] : []),
      ],
      play: [
        ...(is3d && has('zoom') ? [{ key: 'zoom', kind: 'level', title: t('arcade.kit.zoom'), value: o.zoom, said: o.zoom < 0.4 ? t('arcade.kit.zoomNear') : o.zoom > 0.6 ? t('arcade.kit.zoomFar') : t('arcade.kit.zoomNormal'), onChange: (zoom) => set({ zoom }) } satisfies SettingRow] : []),
        ...(has('speed') ? [{ key: 'speed', kind: 'pick', title: t('arcade.kit.speed'), value: o.speed, options: SPEEDS.map((v) => ({ value: v, label: t(`arcade.kit.speed_${v}`) })), onChange: (speed) => set({ speed }) } satisfies SettingRow] : []),
        ...(has('hints') ? [toggle('hints', t('arcade.kit.hintsHint'))] : []),
        ...(has('confirm') ? [toggle('confirm', t('arcade.kit.confirmHint'))] : []),
      ],
      game: [],
      keys: [],
    };
    for (const x of own) {
      if (x.quiet) continue;
      const page = SHARED[x.key]?.[onArrange ? 'keys' : 'other'] ?? 'game';
      pages[page].push(x.kind === 'toggle'
        ? { key: x.key, kind: 'toggle', title: optionText(gameId, x.key), value: o[x.key] === true, onChange: (v) => set({ [x.key]: v }) }
        : { key: x.key, kind: 'pick', title: optionText(gameId, x.key), value: String(o[x.key]), options: [...x.options.map((v) => ({ value: v, label: optionText(gameId, `${x.key}_${v}`) })), ...looks(x.key)], onChange: (v) => set({ [x.key]: v }) });
    }
    for (const id of TABS) pages[id].push(...(extra?.[id] ?? []));
    for (const slot of slots) pages.game.push({ key: `store_${slot}`, kind: 'pick', title: counter(gameId, slot).title, hint: t('gameShop.fromStore'), value: String(o[slot] ?? ''), options: [{ value: '', label: t('gameShop.standard') }, ...looks(slot)], onChange: (v) => set({ [slot]: v }) });
    if (onArrange) {
      const order = ['hold', 'stick', 'buttons', 'labels', 'swap'];
      pages.keys.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
      pages.keys.unshift({ key: 'arrange', kind: 'act', title: t('arcade.kit.arrange'), hint: t('arcade.kit.arrangeNote'), label: t('arcade.kit.arrangeOpen'), icon: 'move-outline', onPress: onArrange });
    }
    return pages;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `looks` and `counter` are new functions in every render; what they answer changes with `slots` and the language
  }, [t, gameId, o, set, own, is3d, without, extra, onArrange, bought]);
}

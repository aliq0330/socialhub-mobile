import type { IconName } from '@/shared/components';

/** The settings of every game are the same pages in the same order (docs/GAME-KIT.md, RULES.md J.27). A page without a row is not there. */
export const TABS = ['sound', 'picture', 'play', 'game', 'keys'] as const;
export type TabId = (typeof TABS)[number];

interface Base { key: string; title: string; hint?: string }
export interface PickRow extends Base { kind: 'pick'; value: string; options: readonly { value: string; label: string }[]; onChange(v: string): void }
export interface ToggleRow extends Base { kind: 'toggle'; value: boolean; onChange(v: boolean): void }
/** 0..1 in steps of ten percent; `said` stands instead of the percentage. */
export interface LevelRow extends Base { kind: 'level'; value: number; said?: string; onChange(v: number): void }
export interface ActRow extends Base { kind: 'act'; label: string; icon: IconName; onPress(): void }
export type SettingRow = PickRow | ToggleRow | LevelRow | ActRow;

export type SettingTabs = Partial<Record<TabId, readonly SettingRow[]>>;

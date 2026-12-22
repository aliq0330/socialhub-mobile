import type { SFSymbol } from 'sf-symbols-typescript';

import type { IconName } from '@/shared/components/Icon';
import type { TFunction, TText } from '../i18n/useT.ts';

export interface TabItem {
  /** File name under `app/(tabs)/` (without extension). */
  name: string;
  title: TText;
  icon: IconName;
  iconFocused: IconName;
  /** SF Symbols for the native iOS tab bar (`default` = not selected, `selected` = filled). */
  sf: { default: SFSymbol; selected: SFSymbol };
  /** The big lime button that stands out of the middle of the bar. */
  raised?: boolean;
}

/** The five main tabs, in display order. The middle tab is the games; Explore is a page of its own (the button at the top of Home). */
export const TAB_ITEMS: readonly TabItem[] = [
  { name: 'index', title: (t: TFunction) => t('navigation.tabs.home'), icon: 'home', iconFocused: 'home', sf: { default: 'house', selected: 'house.fill' } },
  { name: 'world', title: (t: TFunction) => t('navigation.tabs.world'), icon: 'world', iconFocused: 'world', sf: { default: 'cube', selected: 'cube.fill' } },
  { name: 'games', title: (t: TFunction) => t('common.shared.games'), icon: 'gamepad', iconFocused: 'gamepad', sf: { default: 'gamecontroller', selected: 'gamecontroller.fill' }, raised: true },
  { name: 'messages', title: (t: TFunction) => t('common.shared.messages'), icon: 'messages', iconFocused: 'messages', sf: { default: 'bubble.left', selected: 'bubble.left.fill' } },
  { name: 'profile', title: (t: TFunction) => t('common.shared.profile'), icon: 'profile', iconFocused: 'profile', sf: { default: 'person', selected: 'person.fill' } },
];

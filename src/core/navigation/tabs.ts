import type { IconName } from '@/shared/components/Icon';
import type { TFunction, TText } from '../i18n/useT.ts';

export interface TabItem {
  /** File name under `app/(tabs)/` (without extension). */
  name: string;
  title: TText;
  icon: IconName;
  iconFocused: IconName;
}

/** The five main tabs, in display order. The middle tab is the world (venues and 3D rooms). */
export const TAB_ITEMS: readonly TabItem[] = [
  { name: 'index', title: (t: TFunction) => t('navigation.tabs.home'), icon: 'home', iconFocused: 'home' },
  { name: 'explore', title: (t: TFunction) => t('common.shared.explore'), icon: 'explore', iconFocused: 'explore' },
  { name: 'world', title: (t: TFunction) => t('navigation.tabs.world'), icon: 'world', iconFocused: 'world' },
  { name: 'messages', title: (t: TFunction) => t('common.shared.messages'), icon: 'messages', iconFocused: 'messages' },
  { name: 'profile', title: (t: TFunction) => t('common.shared.profile'), icon: 'profile', iconFocused: 'profile' },
];

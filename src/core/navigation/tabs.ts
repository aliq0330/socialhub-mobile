import type { IconName } from '@/shared/components/Icon';
import type { TFunction, TText } from '../i18n/useT.ts';

export interface TabItem {
  /** File name under `app/(tabs)/` (without extension). */
  name: string;
  title: TText;
  icon: IconName;
  iconFocused: IconName;
  /** Rendered as the raised centre action button. */
  prominent?: boolean;
}

/** The five main tabs, in display order. */
export const TAB_ITEMS: readonly TabItem[] = [
  { name: 'index', title: (t: TFunction) => t('navigation.tabs.home'), icon: 'home-outline', iconFocused: 'home' },
  { name: 'explore', title: (t: TFunction) => t('common.shared.explore'), icon: 'compass-outline', iconFocused: 'compass' },
  { name: 'create', title: (t: TFunction) => t('common.shared.create'), icon: 'add', iconFocused: 'add', prominent: true },
  { name: 'messages', title: (t: TFunction) => t('common.shared.messages'), icon: 'chatbubble-ellipses-outline', iconFocused: 'chatbubble-ellipses' },
  { name: 'profile', title: (t: TFunction) => t('common.shared.profile'), icon: 'person-outline', iconFocused: 'person' },
];

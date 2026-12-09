import type { IconName } from '@/shared/components/Icon';

export interface TabItem {
  /** File name under `app/(tabs)/` (without extension). */
  name: string;
  title: string;
  icon: IconName;
  iconFocused: IconName;
  /** Rendered as the raised centre action button. */
  prominent?: boolean;
}

/** The five main tabs, in display order. */
export const TAB_ITEMS: readonly TabItem[] = [
  { name: 'index', title: 'Home', icon: 'home-outline', iconFocused: 'home' },
  { name: 'explore', title: 'Explore', icon: 'compass-outline', iconFocused: 'compass' },
  { name: 'create', title: 'Create', icon: 'add', iconFocused: 'add', prominent: true },
  { name: 'messages', title: 'Messages', icon: 'chatbubble-ellipses-outline', iconFocused: 'chatbubble-ellipses' },
  { name: 'profile', title: 'Profile', icon: 'person-outline', iconFocused: 'person' },
];

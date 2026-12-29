import { router, type Href } from 'expo-router';

import type { AppLink } from '../utils/appLinks';
import { Text, type TextProps } from './Text';

/** The name of a link into the app inside a sentence; a tap opens the place without leaving the app. */
export function AppLinkText({ link, ...text }: TextProps & { link: AppLink }) {
  const { path } = link;
  return <Text {...text} accessibilityRole={path ? 'link' : undefined} onPress={path ? () => router.push(path as Href) : undefined} />;
}

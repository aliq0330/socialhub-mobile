import { View } from 'react-native';

import type { AvatarConfig } from '../domain/types';

import { getActiveRenderer } from './registry';
import type { AvatarFraming } from './types';

interface AvatarViewProps {
  config: AvatarConfig;
  size?: number;
  framing?: AvatarFraming;
  label?: string;
}

/** Draws an avatar from its config with whichever renderer is active. Screens only use this. */
export function AvatarView({ config, size = 160, framing = 'full', label }: AvatarViewProps) {
  const renderer = getActiveRenderer();
  const Component = renderer.Component;
  if (!Component) return null;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label ?? 'Your avatar'} style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Component config={config} size={size} framing={framing} />
    </View>
  );
}

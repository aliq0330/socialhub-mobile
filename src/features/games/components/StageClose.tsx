import { Pressable } from 'react-native';

import { useT } from '@/core/i18n';
import { Icon } from '@/shared/components';

/** The way out of a full-screen game (asks first, `onLeave`). Each game gives it its own colours. */
export function StageClose({ onLeave, color, background }: { onLeave?: () => void; color: string; background: string }) {
  const t = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('games.play.leave')}
      onPress={onLeave}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: background, opacity: pressed ? 0.8 : 1 })}
    >
      <Icon name="close" size={22} color={color} />
    </Pressable>
  );
}

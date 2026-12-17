import { Image, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';

import { Text } from './Text';

interface AvatarProps {
  name: string;
  size?: number;
  online?: boolean;
  /** Photo URL. Falls back to the monogram when missing. */
  uri?: string | null;
  /** Rounded square instead of a circle (groups, communities). */
  square?: boolean;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + second).toUpperCase();
}

/** Photo when `uri` is given, otherwise the monogram: raised fill, hairline border, text-colour letters. */
export function Avatar({ name, size = 40, online, uri, square }: AvatarProps) {
  const t = useT();
  const { colors } = useTheme();
  const dot = Math.max(10, Math.round(size * 0.26));
  const r = square ? Math.round(size * 0.3) : size / 2;
  return (
    <View
      accessibilityLabel={t('common.avatar.avatarOf', { name })}
      style={{
        width: size,
        height: size,
        borderRadius: r,
        backgroundColor: colors.surfaceRaised,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        variant="captionStrong"
        style={{ color: colors.text, fontWeight: '700', fontSize: Math.round(size * 0.36), lineHeight: Math.round(size * 0.46) }}
      >
        {initials(name)}
      </Text>
      {uri ? (
        <Image
          source={{ uri }}
          accessibilityIgnoresInvertColors
          style={{ position: 'absolute', width: size - 2, height: size - 2, borderRadius: r }}
        />
      ) : null}
      {online ? (
        <View
          style={{
            position: 'absolute',
            right: -2,
            bottom: -2,
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            backgroundColor: colors.success,
            borderWidth: 2,
            borderColor: colors.background,
          }}
        />
      ) : null}
    </View>
  );
}

import { Image, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';

import { Text } from './Text';

interface AvatarProps {
  name: string;
  size?: number;
  online?: boolean;
  /** Photo URL. Falls back to initials when missing. */
  uri?: string | null;
}

function hash(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i += 1) h = (h * 31 + value.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + second).toUpperCase();
}

/** Photo when `uri` is given, otherwise a deterministic initials avatar. */
export function Avatar({ name, size = 40, online, uri }: AvatarProps) {
  const t = useT();
  const { colors } = useTheme();
  const accent = colors.accents[hash(name) % colors.accents.length] ?? colors.primary;
  const dot = Math.max(10, size * 0.28);
  return (
    <View
      accessibilityLabel={t('common.avatar.avatarOf', { name })}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: accent,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        variant="captionStrong"
        style={{ color: colors.onAccent, fontSize: Math.round(size * 0.38), lineHeight: Math.round(size * 0.46) }}
      >
        {initials(name)}
      </Text>
      {uri ? (
        <Image
          source={{ uri }}
          accessibilityIgnoresInvertColors
          style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2 }}
        />
      ) : null}
      {online ? (
        <View
          style={{
            position: 'absolute',
            right: -1,
            bottom: -1,
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            backgroundColor: colors.success,
            borderWidth: 2,
            borderColor: colors.surface,
          }}
        />
      ) : null}
    </View>
  );
}

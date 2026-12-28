import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/core/theme';

import { Avatar } from './Avatar';
import { IconButton } from './IconButton';
import { Text } from './Text';

/** How far the photo reaches up into the hero, over the avatar's chest. */
const RISE = 48;
const PHOTO = 128;

interface ProfileHeadProps {
  userId: string;
  name: string;
  photo: string | null;
  /** The line under the name: the bio, or the handle. */
  line?: string | null;
  /** My own page: the button on the photo that changes it. */
  onChangePhoto?: () => void;
  changeLabel?: string;
  /** Badges under the line. */
  children?: ReactNode;
}

/** Under the hero of a profile page, in the middle: the photo with its frame, the name, a line about the person, badges. */
export function ProfileHead({ userId, name, photo, line, onChangePhoto, changeLabel, children }: ProfileHeadProps) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 4, marginTop: -RISE }}>
      <View style={{ marginBottom: 14 }}>
        <Avatar name={name} userId={userId} uri={photo} size={PHOTO} />
        {onChangePhoto ? (
          <View style={{ position: 'absolute', right: -2, bottom: -2, borderRadius: 24, borderWidth: 4, borderColor: colors.background }}>
            <IconButton icon="camera" variant="solid" size={38} label={changeLabel ?? ''} onPress={onChangePhoto} />
          </View>
        ) : null}
      </View>
      <Text variant="title" accessibilityRole="header" numberOfLines={2} style={{ letterSpacing: -1.4, textAlign: 'center' }}>
        {name}
      </Text>
      {line ? (
        <Text variant="caption" tone="secondary" style={{ fontSize: 13, lineHeight: 18, textAlign: 'center' }} numberOfLines={4}>
          {line}
        </Text>
      ) : null}
      {children ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 6 }}>{children}</View> : null}
    </View>
  );
}

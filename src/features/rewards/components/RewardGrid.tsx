import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useTheme } from '@/core/theme';
import { Button, Icon, Text, type IconName } from '@/shared/components';

/** Two columns of reward tiles (store, showcase): a coloured picture block, the name and one action. */
export function RewardGrid({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{children}</View>;
}

interface Props {
  name: string;
  icon: IconName;
  color: string;
  /** Drawn in place of the icon (my face in a frame). */
  picture?: ReactNode;
  action: string;
  primary: boolean;
  busy?: boolean;
  onAction: () => void;
  onPress?: () => void;
}

export function RewardTile({ name, icon, color, picture, action, primary, busy, onAction, onPress }: Props) {
  const { colors } = useTheme();
  return (
    <View style={{ flexBasis: '45%', flexGrow: 1, maxWidth: '49%', padding: 12, borderRadius: 24, backgroundColor: colors.surface, borderBottomWidth: 4, borderBottomColor: colors.edge, gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={name} disabled={!onPress} onPress={onPress} style={{ height: picture ? 124 : 96, borderRadius: 18, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        {picture ?? <Icon name={icon} size={34} color={colors.onAccent} />}
      </Pressable>
      <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: 13 }}>
        {name}
      </Text>
      <Button label={action} variant={primary ? 'primary' : 'secondary'} compact loading={busy} onPress={onAction} />
    </View>
  );
}

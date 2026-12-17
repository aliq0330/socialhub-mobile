import { Pressable, View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Badge, Button, Icon, Text } from '@/shared/components';

import type { RoomSummary } from '../engine/ports';
import { translate, useT } from '@/core/i18n';

const ACCESS_LABEL: Record<RoomSummary['access'], string> = { get public() { return translate('common.shared.public'); }, get friends() { return translate('common.shared.friends'); }, get invite() { return translate('common.shared.inviteOnly'); }, get password() { return translate('common.shared.password'); } };

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: t.colors.border },
  body: { flex: 1, minWidth: 0, gap: 3 },
  title: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6 },
});

interface Props {
  room: RoomSummary;
  onPress: () => void;
}

/** One open room: name (with a lock when it needs a password), who can join, how full it is, and the join button. */
export function RoomListItem({ room, onPress }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const full = room.members >= room.capacity;
  const locked = room.status === 'locked';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={room.name} onPress={onPress} style={styles.row}>
      <View style={styles.body}>
        <View style={styles.title}>
          <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
            {room.name}
          </Text>
          {room.access === 'password' ? <Icon name="lock" size={15} color={colors.textMuted} /> : null}
        </View>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {ACCESS_LABEL[room.access]}
          {room.eventId ? ` · ${t('multiplayer.roomListItem.event')}` : ''}
        </Text>
      </View>
      <Text variant="captionStrong" tone="secondary" style={{ fontVariant: ['tabular-nums'] }}>
        {room.members}/{room.capacity}
      </Text>
      {full ? <Badge label={t('common.shared.full')} /> : locked ? <Badge label={t('common.shared.locked')} /> : <Button label={t('common.shared.join')} variant="secondary" compact onPress={onPress} />}
    </Pressable>
  );
}

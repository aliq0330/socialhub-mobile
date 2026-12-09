import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Badge, Card, GradientCover, Icon, Text } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';
import { formatCount } from '@/shared/utils';

import type { VoiceRoom } from '../types';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  card: { width: 240 },
  cover: { height: 92 },
  liveRow: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const },
  body: { padding: t.spacing.md, gap: t.spacing.sm },
  avatars: { flexDirection: 'row' as const },
  overlap: { marginLeft: -8 },
  footer: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const },
  language: { color: t.colors.onAccent },
  listeners: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4 },
});

export function RoomCard({ room, fullWidth }: { room: VoiceRoom; fullWidth?: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const accent = useAccentColor(room.accent);
  return (
    <Card
      padded={false}
      style={fullWidth ? undefined : styles.card}
      onPress={() => router.push(ROUTES.room(room.id))}
      accessibilityLabel={t('voice.roomCard.hosted', { title: room.title, hostName: room.hostName })}
    >
      <GradientCover color={accent} icon="mic" height={92}>
        <View style={styles.liveRow}>
          {room.isLive ? <Badge label="LIVE" tone="danger" icon="radio" /> : <View />}
          <Text variant="captionStrong" style={styles.language}>
            {room.language}
          </Text>
        </View>
      </GradientCover>
      <View style={styles.body}>
        <Text variant="subheading" numberOfLines={2}>
          {room.title}
        </Text>
        <View style={styles.footer}>
          <View style={styles.avatars}>
            {room.speakerNames.slice(0, 4).map((name, i) => (
              <View key={name} style={i > 0 ? styles.overlap : undefined}>
                <Avatar name={name} size={28} />
              </View>
            ))}
          </View>
          <View style={styles.listeners}>
            <Icon name="headset-outline" size={14} tone="secondary" />
            <Text variant="captionStrong" tone="secondary">
              {formatCount(room.listenerCount)}
            </Text>
          </View>
        </View>
      </View>
    </Card>
  );
}

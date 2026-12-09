import { View } from 'react-native';

import { isSupabaseConfigured } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Card, DemoDataNotice, Icon, Screen, Text, type IconName } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';
import { withAlpha } from '@/shared/utils';

import type { CreateOption } from '../types';

const OPTIONS: CreateOption[] = [
  { id: 'post', title: 'Text post', description: 'Share a thought with your followers.', icon: 'create-outline' },
  { id: 'photo', title: 'Photo', description: 'Upload photos from your library.', icon: 'image-outline' },
  { id: 'video', title: 'Video', description: 'Record or upload a short clip.', icon: 'videocam-outline' },
  { id: 'room', title: 'Voice room', description: 'Go live and talk with a crowd.', icon: 'mic-outline' },
  { id: 'event', title: 'Event', description: 'Schedule a game night or meetup.', icon: 'calendar-outline' },
];

const createStyles = (t: Theme) => ({
  option: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: t.radius.md,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  text: { flex: 1, gap: 2 },
  list: { gap: t.spacing.md },
});

function OptionRow({ option, index }: { option: CreateOption; index: number }) {
  const styles = useStyles(createStyles);
  const accent = useAccentColor(index);
  return (
    <Card>
      <View style={styles.option} accessibilityState={{ disabled: true }}>
        <View style={[styles.iconBox, { backgroundColor: withAlpha(accent, 0.15) }]}>
          <Icon name={option.icon as IconName} size={24} color={accent} />
        </View>
        <View style={styles.text}>
          <Text variant="subheading">{option.title}</Text>
          <Text variant="caption" tone="secondary">
            {option.description}
          </Text>
        </View>
        <Badge label="Soon" />
      </View>
    </Card>
  );
}

export function CreateScreen() {
  const styles = useStyles(createStyles);
  return (
    <Screen title="Create" subtitle="Share something with the community" safeTop>
      <DemoDataNotice
        message={
          isSupabaseConfigured
            ? 'Supabase is configured, but publishing flows are not built yet.'
            : 'Publishing needs a backend. Connect Supabase in a later phase.'
        }
      />
      <View style={styles.list}>
        {OPTIONS.map((option, index) => (
          <OptionRow key={option.id} option={option} index={index} />
        ))}
      </View>
    </Screen>
  );
}

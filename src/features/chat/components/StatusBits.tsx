import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { Icon, Text } from '@/shared/components';
import { useStyles, type Theme } from '@/core/theme';

import type { RealtimeStatus } from '../services/chatService';

const createStyles = (t: Theme) => ({
  banner: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.sm, backgroundColor: t.colors.surfaceSecondary },
  typing: { paddingHorizontal: 16, paddingVertical: 4 },
  dots: { alignSelf: 'flex-start' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 22, backgroundColor: t.colors.surface },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: t.colors.textSecondary },
});

/** Shown while the realtime channel is not connected. Demo mode has no channel at all, so it says so. */
export function ConnectionBanner({ status, demo }: { status: RealtimeStatus; demo: boolean }) {
  const styles = useStyles(createStyles);
  const t = useT();
  if (demo) {
    return (
      <View style={styles.banner}>
        <Icon name="flask-outline" size={16} tone="warning" />
        <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{t('messages.room.demoBanner')}</Text>
      </View>
    );
  }
  if (status === 'connected') return null;
  return (
    <View style={styles.banner} accessibilityLiveRegion="polite">
      <Icon name="cloud-offline-outline" size={16} tone="warning" />
      <Text variant="caption" tone="secondary" style={{ flex: 1 }}>
        {status === 'connecting' ? t('messages.room.connecting') : t('messages.room.reconnecting')}
      </Text>
    </View>
  );
}

/** Three-dot bubble while someone writes (the names go to the screen-reader label). */
export function TypingLine({ names }: { names: string[] }) {
  const styles = useStyles(createStyles);
  const t = useT();
  if (names.length === 0) return null;
  const text = names.length === 1 ? t('messages.room.typingOne', { name: names[0] ?? '' }) : t('messages.room.typingMany');
  return (
    <View style={styles.typing} accessibilityLiveRegion="polite" accessibilityLabel={text}>
      <View style={styles.dots}>
        <View style={styles.dot} />
        <View style={[styles.dot, { opacity: 0.7 }]} />
        <View style={[styles.dot, { opacity: 0.45 }]} />
      </View>
    </View>
  );
}

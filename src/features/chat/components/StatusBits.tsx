import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { Icon, Text } from '@/shared/components';
import { useStyles, type Theme } from '@/core/theme';

import type { DeliveryStatus } from '../types';
import type { RealtimeStatus } from '../services/chatService';

const createStyles = (t: Theme) => ({
  banner: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.sm, backgroundColor: t.colors.surfaceSecondary },
  typing: { paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.xs, minHeight: 22 },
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

export function TypingLine({ names }: { names: string[] }) {
  const styles = useStyles(createStyles);
  const t = useT();
  const text = names.length === 0 ? '' : names.length === 1 ? t('messages.room.typingOne', { name: names[0] ?? '' }) : t('messages.room.typingMany');
  return (
    <View style={styles.typing} accessibilityLiveRegion="polite">
      {text ? <Text variant="caption" tone="secondary">{text}</Text> : null}
    </View>
  );
}

/** Ticks next to my message: clock (sending), one tick (sent), two (delivered), accent two (read), warning (failed). */
export function DeliveryTicks({ status }: { status: DeliveryStatus }) {
  const t = useT();
  const label = {
    sending: t('messages.room.statusSending'), sent: t('messages.room.statusSent'), delivered: t('messages.room.statusDelivered'),
    read: t('messages.room.statusRead'), failed: t('messages.room.statusFailed'),
  }[status];
  const icon = status === 'sending' ? 'time-outline' : status === 'sent' ? 'checkmark' : status === 'failed' ? 'alert-circle' : 'checkmark-done';
  const tone = status === 'read' ? 'accent' : status === 'failed' ? 'danger' : 'muted';
  return (
    <View accessibilityLabel={label}>
      <Icon name={icon} size={14} tone={tone} />
    </View>
  );
}

import { createContext, useContext } from 'react';
import { View } from 'react-native';
import { useStore } from 'zustand';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

import { goers } from '../kit/arena/goers';
import type { RealtimeStatus } from '../services';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8, alignSelf: 'center' as const, minHeight: 32, paddingHorizontal: 14, paddingVertical: 6, borderRadius: t.radius.md, maxWidth: '100%' as const },
  text: { flexShrink: 1 },
});

/** Names of people whose line is gone and for whom the computer plays (docs/TABLE-SERVER.md). */
export const ComputerPlaysFor = createContext<string>('');

/** One line for the things every full-screen game must say: a refused move, a lost connection, "you are watching". The most important one wins. */
export function StageNotice({ error, connection, watching }: { error: string | null; connection?: RealtimeStatus; watching: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const names = useContext(ComputerPlaysFor);
  const left = useStore(goers);
  let line: { icon: IconName; text: string; bg: string; fg: string } | null = null;
  if (error) line = { icon: 'alert-circle', text: error, bg: colors.danger, fg: colors.background };
  else if (connection === 'reconnecting') line = { icon: 'sync', text: t('games.lobby.connection.reconnecting'), bg: colors.surfaceRaised, fg: colors.text };
  else if (connection === 'closed') line = { icon: 'cloud-offline-outline', text: t('games.lobby.connection.closed'), bg: colors.surfaceRaised, fg: colors.text };
  else if (left.me) line = { icon: 'log-out-outline', text: t('games.play.droppedOut'), bg: colors.surfaceRaised, fg: colors.text };
  else if (left.names) line = { icon: 'log-out-outline', text: t('games.play.wentOut', { name: left.names }), bg: colors.surfaceRaised, fg: colors.text };
  else if (watching) line = { icon: 'eye-outline', text: t('games.play.spectating'), bg: colors.surfaceRaised, fg: colors.text };
  else if (names) line = { icon: 'hardware-chip-outline', text: t('games.play.computerFor', { name: names }), bg: colors.surfaceRaised, fg: colors.text };
  if (!line) return null;
  return (
    <View style={[styles.row, { backgroundColor: line.bg }]} accessibilityRole={error ? 'alert' : undefined} accessibilityLiveRegion="polite">
      <Icon name={line.icon} size={16} color={line.fg} />
      <Text variant="captionStrong" style={[styles.text, { color: line.fg }]}>{line.text}</Text>
    </View>
  );
}

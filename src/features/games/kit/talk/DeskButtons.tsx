import { Pressable, View } from 'react-native';
import { useStore } from 'zustand';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon } from '@/shared/components';

import { useDesk, type Desk } from './desk';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: 6 },
  round: { alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.surfaceRaised, 0.85) },
  dot: { position: 'absolute' as const, right: 7, top: 7, width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: t.colors.background, backgroundColor: t.colors.danger },
});

/** Scoreboard and chat of the match, beside the settings in a game's top row. Nothing where the match has neither. */
export function DeskButtons({ size = 44, background, color, column = false }: { size?: number; background?: string; color?: string; column?: boolean }) {
  const desk = useDesk();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  if (!desk || (!desk.scores && !desk.chat)) return null;
  const look = { size, ink: color ?? colors.text, style: [styles.round, { width: size, height: size, borderRadius: size / 2 }, background ? { backgroundColor: background } : null] };
  return (
    <View style={[styles.row, column ? { flexDirection: 'column' } : null]}>
      {desk.scores ? <ScoreButton desk={desk} look={look} /> : null}
      {desk.chat ? <ChatButton desk={desk} look={look} /> : null}
    </View>
  );
}

interface Look { size: number; ink: string; style: object[] | unknown }

function ScoreButton({ desk, look }: { desk: Desk; look: Look }) {
  const t = useT();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.score.open')} onPress={() => desk.store.setState({ score: true, chat: false })} style={({ pressed }) => [look.style as object, { opacity: pressed ? 0.75 : 1 }]}>
      <Icon name="podium-outline" size={Math.round(look.size * 0.47)} color={look.ink} />
    </Pressable>
  );
}

function ChatButton({ desk, look }: { desk: Desk; look: Look }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const unread = useStore(desk.store, (s) => s.unread && !s.chat);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t(unread ? 'games.talk.unread' : 'games.talk.open')} onPress={() => desk.store.setState({ chat: true, score: false, unread: false })} style={({ pressed }) => [look.style as object, { opacity: pressed ? 0.75 : 1 }]}>
      <Icon name="chatbubble-outline" size={Math.round(look.size * 0.47)} color={look.ink} />
      {unread ? <View style={styles.dot} /> : null}
    </Pressable>
  );
}

import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Confetti, Lettering, Notice, Text } from '@/shared/components';
import { tapFeedback } from '@/shared/utils/haptics';

import { personName } from '../../labels';
import { shownScore } from '../engine/kinds';
import { outcomeOf, type ChatCard } from '../engine/wire';
import { Duel, Ranking } from './Seats';
import { SheetsTable } from './SheetsTable';

/** The panel reaches this far below the edge, so that nothing shows under it while it swings into its place. */
const BELOW = 48;

const createStyles = (t: Theme) => ({
  panel: { position: 'absolute' as const, left: 0, right: 0, bottom: -BELOW, gap: 14, paddingHorizontal: 16, paddingTop: 20, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: t.colors.surface, borderTopWidth: 1, borderColor: t.colors.border },
});

/** What my round or the match came to, over the last picture of the game: the winner, the numbers, once more. */
export function EndPanel({ card, me, busy, error, onAgain, onWatch, onClose }: { card: ChatCard; me: string | null; busy: boolean; error: string | null; onAgain(): void; onWatch(userId: string): void; onClose(): void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const reduce = useReducedMotion();
  const outcome = outcomeOf(card, me);
  const mine = card.seats.find((s) => s.id === me);
  const others = card.seats.filter((s) => s.id !== me);
  const watched = others.find((s) => s.status === 'done');
  const rise = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    rise.value = withSpring(1, { damping: 15, stiffness: 150 });
    tapFeedback(outcome === 'win' ? 'medium' : 'light');
  }, [rise, outcome]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, rise.value * 2), transform: [{ translateY: (1 - rise.value) * 260 }] }));
  const points = mine?.score !== null && mine?.score !== undefined ? shownScore(card.gameId, mine.score) : null;
  const title = outcome === 'win' ? t('games.inChat.won') : outcome === 'loss' ? t('games.inChat.lost') : outcome === 'draw' ? t('games.inChat.draw')
    : !points ? t('games.inChat.roundOver') : card.gameId === 'golf' ? t('games.inChat.strokes', { count: points }) : card.gameId === 'memory' ? t('games.inChat.moves', { count: points }) : t('games.inChat.points', { count: points });
  const wait = card.status === 'playing' && others.length > 0 && card.kind === 'solo'
    ? card.group ? t('games.inChat.tellMany') : others[0]!.hidden ? null : t('games.inChat.tellOne', { name: personName(others[0]!.person) })
    : card.status === 'playing' ? t('games.inChat.tellMany') : null;
  const record = card.record && card.record.me + card.record.other > 1 ? t('games.inChat.between', { me: formatNumber(card.record.me), other: formatNumber(card.record.other) }) : null;
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {outcome === 'win' ? <Confetti colors={[colors.primary, colors.medals[0].top, colors.badge, colors.accents[1], colors.accents[2], colors.onAccent]} /> : null}
      <Animated.View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, 12) + 4 + BELOW }, style]} accessibilityLiveRegion="polite">
        <Lettering size={38} color={outcome === 'loss' ? colors.text : colors.medals[0].top} edge={colors.quickMatch.edge}>{title}</Lettering>
        {card.group && card.kind === 'solo' ? <Ranking card={card} me={me} onWatch={onWatch} /> : <Duel card={card} me={me} size={46} big />}
        {card.gameId === 'categories' && card.status === 'over' ? <SheetsTable messageId={card.messageId} me={me} height={window.height * 0.3} /> : null}
        {wait || record ? <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{wait ?? record}</Text> : null}
        {error ? <Notice tone="error" message={error} /> : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {card.status === 'over' && !card.group && watched && card.canWatch ? <Button flex variant="secondary" label={t('games.inChat.watch')} onPress={() => onWatch(watched.id)} /> : <Button flex variant="secondary" label={t('games.inChat.toChat')} onPress={onClose} />}
          {card.status === 'over' ? <Button flex icon="refresh" label={t('games.inChat.again')} loading={busy} onPress={onAgain} /> : null}
        </View>
        {card.status === 'over' && !card.group && watched && card.canWatch ? <Button compact variant="ghost" label={t('games.inChat.toChat')} onPress={onClose} /> : null}
      </Animated.View>
    </View>
  );
}

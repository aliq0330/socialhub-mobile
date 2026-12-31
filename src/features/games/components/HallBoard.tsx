import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, ProgressBar, Text, type IconName } from '@/shared/components';

import { formatClock } from '../engine/sync';
import type { HallChoice, RoomSnapshot } from '../engine/types';
import { useCountdown } from '../hooks/useGameRoom';
import { gamesService } from '../services';

const createStyles = (t: Theme) => ({
  pill: { alignSelf: 'flex-start' as const, maxWidth: '100%' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, minHeight: 34, paddingHorizontal: 14, paddingVertical: 6, borderRadius: t.radius.pill, backgroundColor: t.colors.surfaceRaised },
  clock: { fontVariant: ['tabular-nums' as const] },
  shrink: { flexShrink: 1 },
  card: { alignSelf: 'center' as const, width: '100%' as const, maxWidth: 440, gap: 7, paddingHorizontal: 14, paddingVertical: 10, borderRadius: t.radius.xl, backgroundColor: t.colors.surfaceRaised, borderWidth: 1, borderColor: t.colors.border },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 },
  choice: { minHeight: 52, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, paddingHorizontal: 14, paddingVertical: 5, borderRadius: t.radius.lg, borderWidth: 2, borderColor: 'transparent', backgroundColor: t.colors.surface },
  mine: { borderColor: t.colors.primary },
  pressed: { opacity: 0.75 },
});

const ICONS: Record<HallChoice, IconName> = { bots: 'hardware-chip-outline', plain: 'people-outline', more: 'time-outline' };
const VOTE_MS = 15_000;

/**
 * What the hall waits for (docs/GAME-HALLS.md): somebody else, the time, or everybody's answer to how the match begins. The answer shows at once and is
 * taken back when the server refuses it.
 */
export function HallBoard({ snapshot, me, offset, refresh }: { snapshot: RoomSnapshot; me: string | null; offset: number; refresh: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const hall = snapshot.lobby.hall ?? null;
  const left = useCountdown(hall?.until ?? null, offset, 250);
  const [tapped, setTapped] = useState<HallChoice | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const question = hall?.phase === 'vote' ? `${hall.kind}${hall.round}` : '';
  useEffect(() => { setTapped(null); setRefused(null); }, [question]);
  if (!hall) return null;

  const playing = snapshot.participants.filter((p) => p.role === 'player' && p.isReady);
  const seconds = Math.ceil((left ?? 0) / 1000);
  if (hall.phase !== 'vote') {
    const alone = hall.phase === 'alone';
    return (
      <View style={styles.pill} accessible>
        <Icon name={alone ? 'hourglass-outline' : 'time-outline'} size={16} color={colors.text} />
        {alone ? null : <Text variant="bodyStrong" style={styles.clock}>{formatClock(seconds)}</Text>}
        <Text variant="captionStrong" style={styles.shrink}>{alone ? t('games.quickHall.alone') : t('games.quickHall.people', { count: playing.length, max: snapshot.room.maxPlayers })}</Text>
      </View>
    );
  }

  const may = playing.some((p) => p.userId === me);
  const mine = tapped ?? hall.mine;
  const count = (c: HallChoice) => (hall.votes[c] ?? 0) + (tapped && tapped !== hall.mine ? (c === tapped ? 1 : c === hall.mine ? -1 : 0) : 0);
  const vote = async (c: HallChoice) => {
    setTapped(c);
    setRefused(null);
    const r = await gamesService.hallVote(snapshot.room.id, c);
    if (!r.ok) setRefused(r.error.message);
    refresh();
    setTapped(null);
  };
  const free = Math.max(0, hall.figures - playing.length);
  const texts: Record<HallChoice, [string, string]> = {
    bots: [t('games.quickHall.bots'), t('games.quickHall.botsNote', { count: free })],
    plain: [t('games.quickHall.plain'), t('games.quickHall.plainNote', { count: playing.length })],
    more: [t('games.quickHall.more'), t('games.quickHall.moreNote')],
  };
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text variant="heading" style={{ flex: 1 }}>{t('games.quickHall.ask')}</Text>
        <Text variant="heading" style={styles.clock}>{formatClock(seconds)}</Text>
      </View>
      <ProgressBar value={Math.min(1, (left ?? 0) / VOTE_MS)} />
      {hall.options.map((c) => (
        <Pressable
          key={c} accessibilityRole="button" accessibilityState={{ selected: mine === c, disabled: !may }} accessibilityLabel={`${texts[c][0]}. ${texts[c][1]}`} disabled={!may} onPress={() => void vote(c)}
          style={({ pressed }) => [styles.choice, mine === c && styles.mine, pressed && styles.pressed]}
        >
          <Icon name={ICONS[c]} size={20} color={mine === c ? colors.primary : colors.text} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="bodyStrong">{texts[c][0]}</Text>
            <Text variant="caption" tone="secondary">{texts[c][1]}</Text>
          </View>
          <Text variant="heading" style={styles.clock}>{count(c)}</Text>
        </Pressable>
      ))}
      <Text variant="caption" tone={refused ? 'danger' : 'secondary'}>{refused ?? t('games.quickHall.silence')}</Text>
    </View>
  );
}

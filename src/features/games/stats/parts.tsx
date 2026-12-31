import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDate, formatNumber, formatPercent, translate, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import type { PublicProfileSectionProps } from '@/features/account/public';
import { Badge, Card, ListGroup, ListRow, Segmented, StatCell, StatStrip, Text } from '@/shared/components';

import { GameThumb } from '../components/Covers';
import type { HistoryEntry } from '../engine/types';
import { useKeepHistoryEntry } from '../hooks/gameQueries';
import { gameName } from '../labels';
import { firstKind, playTime, winShare, type MatchKind, type Outcome, type Tally } from './engine';
import { useGameStats } from './hooks';

const share = (t: { games: number; wins: number }) => { const s = winShare(t); return s === null ? '–' : formatPercent(s); };
export const winLine = (g: { games: number; wins: number }) => `${translate('games.together.count', { count: g.games })} · ${translate('games.stats.wonShare', { share: share(g) })}`;

export function timeText(seconds: number): string {
  const { hours, minutes } = playTime(seconds);
  return hours > 0 ? translate('games.stats.hours', { hours: formatNumber(hours), minutes }) : translate('games.stats.minutes', { minutes });
}

/** Quick matches or matches among friends: the two are never added up. */
export function KindTabs({ value, onChange }: { value: MatchKind; onChange(kind: MatchKind): void }) {
  const t = useT();
  return (
    <View style={{ gap: 8 }}>
      <Segmented accessibilityLabel={t('games.stats.kinds')} value={value} onChange={onChange} options={[{ value: 'quick', label: t('games.stats.quick') }, { value: 'room', label: t('games.stats.room') }]} />
      <Text variant="caption" tone="secondary">{t(value === 'quick' ? 'games.stats.quickText' : 'games.stats.roomText')}</Text>
    </View>
  );
}

/** Matches, share of wins and longest run, then the last ten and the time played. */
export function TallyCards({ tally }: { tally: Tally }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const look: Record<Outcome, { ground: string; ink: string; letter: string; label: string }> = {
    win: { ground: colors.primary, ink: colors.onPrimary, letter: t('games.stats.winLetter'), label: t('games.stats.win') },
    loss: { ground: colors.surfaceSecondary, ink: colors.textSecondary, letter: t('games.stats.lossLetter'), label: t('games.stats.loss') },
    draw: { ground: colors.border, ink: colors.text, letter: t('games.stats.drawLetter'), label: t('games.stats.draw') },
  };
  return (
    <>
      <StatStrip>
        <StatCell value={formatNumber(tally.games)} label={t('games.stats.matches')} />
        <StatCell value={share(tally)} label={t('games.stats.winRate')} />
        <StatCell value={formatNumber(tally.bestStreak)} label={t('games.stats.bestStreak')} />
      </StatStrip>
      <Card style={{ gap: 12 }}>
        <Text variant="captionStrong" tone="secondary">{t('games.stats.lastTen')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }} accessible accessibilityLabel={`${t('games.stats.lastTen')}: ${tally.form.map((o) => look[o].label).join(', ')}`}>
          {tally.form.map((o, i) => (
            <View key={i} style={{ width: 26, height: 26, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: look[o].ground }}>
              <Text variant="captionStrong" allowFontScaling={false} style={{ color: look[o].ink, fontSize: 12 }}>{look[o].letter}</Text>
            </View>
          ))}
        </View>
        <Text variant="caption" tone="secondary">
          {[t('games.stats.record', { wins: formatNumber(tally.wins), draws: formatNumber(tally.draws), losses: formatNumber(tally.losses) }), t('games.stats.time', { time: timeText(tally.seconds) }), tally.streak > 1 ? t('games.stats.streakNow', { wins: formatNumber(tally.streak) }) : null].filter(Boolean).join(' · ')}
        </Text>
      </Card>
    </>
  );
}

/** Finished matches as rows. Only one's own open their result. */
export function MatchRows({ title, matches, named = true }: { title: string; matches: HistoryEntry[]; /** The game's name; else the day. */ named?: boolean }) {
  const t = useT();
  const keep = useKeepHistoryEntry();
  const outcome = { win: <Badge label={t('games.stats.win')} tone="live" />, loss: <Badge label={t('games.stats.loss')} />, draw: <Badge label={t('games.stats.draw')} /> };
  const open = (h: HistoryEntry) => {
    keep(h);
    router.push(ROUTES.gameResult(h.sessionId));
  };
  return (
    <ListGroup title={title}>
      {matches.map((h) => {
        const day = formatDate(h.playedAt, 'medium');
        const facts = [named ? day : null, t('games.history.players', { count: h.players }), h.left ? t('games.results.leftGame') : h.counted ? null : t('games.stats.notCounted')];
        return (
          <ListRow key={h.sessionId} leading={<GameThumb gameId={h.gameId} size={48} />} title={named ? gameName(h.gameId) : day} subtitle={facts.filter(Boolean).join(' · ')}
            trailing={outcome[h.outcome]} onPress={h.open ? () => open(h) : undefined} />
        );
      })}
    </ListGroup>
  );
}

/** My profile's row to my statistics. */
export function StatsRow() {
  const t = useT();
  const { colors } = useTheme();
  return <ListRow icon="chart" iconColor={colors.accents[2]} title={t('games.stats.title')} onPress={() => router.push(ROUTES.gameStats())} />;
}

/** Somebody else's profile: their share of wins in quick match and the way to the page. Nothing when they do not show it. */
export function ProfileStats({ userId, isMine }: PublicProfileSectionProps) {
  const t = useT();
  const { colors } = useTheme();
  const s = useGameStats(isMine ? null : userId).data;
  if (!s || s.hidden || s.quick.games + s.room.games === 0) return null;
  return (
    <ListGroup>
      <ListRow icon="chart" iconColor={colors.accents[2]} title={t('games.stats.title')} subtitle={winLine(s[firstKind(s)])} onPress={() => router.push(ROUTES.gameStats(isMine ? undefined : userId))} />
    </ListGroup>
  );
}

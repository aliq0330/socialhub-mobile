import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

import { useNightfallNet } from '../client/net.ts';
import type { Team } from '../engine/map.ts';
import type { ScoreWire } from '../engine/protocol.ts';

/** Both teams with kills, deaths, assists, score, MVPs, damage, ping and (teammates only) money; sorted by score. */
const createStyles = (t: Theme) => ({
  wrap: { gap: t.spacing.md },
  team: { gap: 2 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, paddingVertical: 4, paddingHorizontal: t.spacing.sm, borderRadius: t.radius.sm },
  me: { backgroundColor: t.colors.primarySoft },
  name: { flex: 1, minWidth: 90 },
  cell: { width: 42, textAlign: 'right' as const, fontVariant: ['tabular-nums' as const] },
  wide: { width: 58, textAlign: 'right' as const, fontVariant: ['tabular-nums' as const] },
  dead: { opacity: 0.5 },
});

export function Scoreboard() {
  const t = useT();
  const styles = useStyles(createStyles);
  const scores = useNightfallNet((s) => s.scores);
  const match = useNightfallNet((s) => s.match);
  const myId = useNightfallNet((s) => s.myId);
  if (!match) return null;
  const teamOf = (id: number): Team | null => match.roster.find((r) => r.id === id)?.team ?? null;
  const nameOf = (id: number): string => {
    const r = match.roster.find((e) => e.id === id);
    if (!r) return '?';
    return r.bot ? `${r.name} · ${t('nightfall.scoreboard.botTag')}` : r.name;
  };
  const myTeam = teamOf(myId);
  const team = (tm: Team) => scores.filter((r) => teamOf(r[0]) === tm).sort((a, b) => b[4] - a[4] || b[1] - a[1]);
  const header = (
    <View style={styles.row}>
      <Text variant="caption" tone="secondary" style={styles.name}>{t('nightfall.scoreboard.player')}</Text>
      <Text variant="caption" tone="secondary" style={styles.cell}>{t('nightfall.scoreboard.kills')}</Text>
      <Text variant="caption" tone="secondary" style={styles.cell}>{t('nightfall.scoreboard.deaths')}</Text>
      <Text variant="caption" tone="secondary" style={styles.cell}>{t('nightfall.scoreboard.assists')}</Text>
      <Text variant="caption" tone="secondary" style={styles.wide}>{t('nightfall.scoreboard.score')}</Text>
      <Text variant="caption" tone="secondary" style={styles.cell}>{t('nightfall.scoreboard.mvp')}</Text>
      <Text variant="caption" tone="secondary" style={styles.wide}>{t('nightfall.scoreboard.damage')}</Text>
      <Text variant="caption" tone="secondary" style={styles.wide}>{t('nightfall.scoreboard.money')}</Text>
      <Text variant="caption" tone="secondary" style={styles.cell}>{t('nightfall.scoreboard.ping')}</Text>
    </View>
  );
  const row = (r: ScoreWire) => (
    <View key={r[0]} style={[styles.row, r[0] === myId && styles.me, !r[7] && styles.dead]}>
      <Text variant="bodyStrong" style={styles.name} numberOfLines={1}>
        {r[7] ? nameOf(r[0]) : `${nameOf(r[0])} · ${t('nightfall.scoreboard.deadTag')}`}
      </Text>
      <Text style={styles.cell}>{formatNumber(r[1])}</Text>
      <Text style={styles.cell}>{formatNumber(r[2])}</Text>
      <Text style={styles.cell}>{formatNumber(r[3])}</Text>
      <Text style={styles.wide}>{formatNumber(r[4])}</Text>
      <Text style={styles.cell}>{formatNumber(r[8])}</Text>
      <Text style={styles.wide}>{formatNumber(r[9])}</Text>
      <Text style={styles.wide}>{r[6] >= 0 && teamOf(r[0]) === myTeam ? formatNumber(r[6]) : ''}</Text>
      <Text style={styles.cell}>{formatNumber(r[5])}</Text>
    </View>
  );
  return (
    <View style={styles.wrap}>
      {(['attackers', 'defenders'] as const).map((tm) => (
        <View key={tm} style={styles.team}>
          <Text variant="bodyStrong" tone={tm === 'attackers' ? 'accent' : 'info'}>{t(`nightfall.lobby.${tm}`)}</Text>
          {header}
          {team(tm).map(row)}
        </View>
      ))}
    </View>
  );
}

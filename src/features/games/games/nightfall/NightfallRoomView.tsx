import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { displayText, useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { getSupabase } from '@/services/supabase/client';
import { Button, Icon, ListGroup, ListRow, Spinner, Text } from '@/shared/components';

import type { RoomSnapshot } from '../../engine/types';
import { ARENA_URL } from '../../kit/arena/link';
import type { ArenaView } from '../../kit/arena/referee';
import { personName } from '../../labels';
import type { GameViewProps } from '../types';

import { useNightfallHud } from './client/hud.ts';
import { useNightfallMusic } from './client/music.ts';
import { NightfallClient, useNightfallNet } from './client/net.ts';
import { useNightfallSettings } from './client/settingsStore.ts';
import { useCareer } from './client/useCareer.ts';
import { MatchView } from './components/MatchView.tsx';
import type { Group } from './engine/seats.ts';

const createStyles = (t: Theme) => ({
  wait: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 18, padding: 24, backgroundColor: t.colors.background },
  people: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, justifyContent: 'center' as const, gap: 8, maxWidth: 460 },
  person: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, minHeight: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: t.colors.surface },
  finale: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const },
  sign: { paddingHorizontal: 34, paddingVertical: 18, gap: 4, borderRadius: t.radius.xl, alignItems: 'center' as const, borderWidth: 2, backgroundColor: withAlpha(t.colors.background, 0.88) },
  big: { ...displayText(t), fontSize: 44, lineHeight: 50 },
  center: { textAlign: 'center' as const },
  table: { alignSelf: 'stretch' as const, borderRadius: t.radius.xl, borderWidth: 1.5, borderColor: t.colors.border, backgroundColor: t.colors.surface, paddingHorizontal: 14, paddingVertical: 6 },
  line: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, paddingVertical: 8 },
  cell: { width: 44, textAlign: 'right' as const, fontVariant: ['tabular-nums' as const] },
  dot: { width: 12, height: 12, borderRadius: 6 },
});

/** NIGHTFALL in a room like every other game: the people of the room walk straight into one match on its server; the referee books what it says. */
export function NightfallRoomView({ snapshot, session, playing, act, onLeave }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [client] = useState(() => new NightfallClient());
  const load = useNightfallSettings((s) => s.load);
  const status = useNightfallNet((s) => s.status);
  const error = useNightfallNet((s) => s.error);
  const lobby = useNightfallNet((s) => s.lobby);
  const over = useNightfallNet((s) => s.over);
  const match = useNightfallNet((s) => s.match);
  const planted = useNightfallHud((s) => s.frame.phase === 'planted');
  const ended = (session.view as unknown as ArenaView | null)?.how != null;
  useNightfallMusic(match && planted && !over ? 'tension' : null);
  useCareer(client);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (ended || !playing) return;
    client.enter(process.env.EXPO_PUBLIC_ARENA_URL || ARENA_URL, snapshot.room.id, async () => (await getSupabase().auth.getSession()).data.session?.access_token ?? null);
    // The line goes, the place stays: the computer takes it over only after a while.
    return () => client.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one line per match
  }, [session.id]);

  const report = useRef(act);
  report.current = act;
  useEffect(() => {
    if (!over || !playing || ended) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const go = async (n: number) => {
      const code = await report.current({ type: 'report' }).catch(() => 'offline');
      if (alive && code && code !== 'duplicate' && code !== 'not_in_progress' && n < 10) timer = setTimeout(() => void go(n + 1), 1500);
    };
    void go(0);
    return () => { alive = false; clearTimeout(timer); };
  }, [over, playing, ended]);

  const leave = useCallback(() => onLeave?.(), [onLeave]);
  if (match) {
    const outcome = !over ? null : over.win === null ? 'draw' : over.win === over.myTeam ? 'victory' : 'defeat';
    const ink = outcome === 'victory' ? colors.success : outcome === 'defeat' ? colors.danger : colors.primary;
    return (
      <View style={{ flex: 1 }}>
        <MatchView client={client} onLeft={leave} leave={leave} />
        {over && outcome ? (
          <View style={styles.finale} pointerEvents="none">
            <View style={[styles.sign, { borderColor: ink }]} accessibilityLiveRegion="polite">
              <Text style={[styles.big, { color: ink }]}>{t(`nightfall.results.${outcome}`)}</Text>
              <Text variant="title">{t('nightfall.results.final', { a: over.sa, d: over.sd })}</Text>
              {over.mvp > 0 ? <Text variant="bodyStrong" tone="accent">{t('nightfall.results.mvp', { name: client.nameOf(over.mvp) })}</Text> : null}
            </View>
          </View>
        ) : null}
      </View>
    );
  }
  const here = new Set((lobby?.players ?? []).filter((p) => p.connected).map((p) => p.seat));
  return (
    <View style={[styles.wait, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
      {error && status === 'error' ? null : <Spinner />}
      <Text variant="heading" style={styles.center}>{status === 'error' && error ? t(`nightfall.errors.${error}`) : lobby ? t('nightfall.room.waiting') : t('nightfall.menu.connecting')}</Text>
      {lobby ? <Text variant="body" tone="secondary" style={styles.center}>{t('nightfall.room.waitingLine')}</Text> : null}
      {lobby ? (
        <View style={styles.people}>
          {session.players.map((p, i) => (
            <View key={p.id} style={styles.person}>
              <Icon name={here.has(i) ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={here.has(i) ? colors.success : colors.textMuted} />
              <Text variant="bodyStrong" numberOfLines={1}>{personName(p)}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <Button label={t('nightfall.lobby.leave')} variant="ghost" onPress={leave} />
    </View>
  );
}

/** The table of a finished match: both groups with their won rounds, everybody's numbers, computers too. */
export function NightfallResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const session = snapshot.session;
  const v = session?.view as unknown as ArenaView | null | undefined;
  if (!session || !v?.how) return null;
  if (v.how === 'lost') return <Text variant="body" tone="secondary" style={styles.center}>{t('arcade.arena.lost')}</Text>;
  const r = v.result;
  const rounds = r?.stats.rounds;
  if (!r || !rounds) return null;
  const people = session.players.length;
  const group = (i: number): Group => (r.stats.group?.[i] === 1 ? 1 : 0);
  const won = ([0, 1] as const).map((g) => rounds[r.score.findIndex((_, i) => group(i) === g)] ?? 0);
  const name = (i: number) => { const p = session.players[i]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t('arcade.kit.computer', { n: i - people + 1 }); };
  const inks = [colors.primary, colors.info] as const;
  const cols = [['kills', 'colKills'], ['deaths', 'colDeaths'], ['assists', 'colAssists']] as const;
  const order = r.score.map((_, i) => i).sort((a, b) => (r.score[b]! - r.score[a]!) || a - b);
  return (
    <View style={{ gap: 10, alignSelf: 'stretch' }}>
      <Text variant="title" style={styles.center}>{t('nightfall.room.rounds', { a: formatNumber(won[0]!), b: formatNumber(won[1]!) })}</Text>
      <View style={styles.table}>
        <View style={styles.line}>
          <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{t('nightfall.room.colPlayer')}</Text>
          {cols.map(([k, label]) => <Text key={k} variant="caption" tone="secondary" numberOfLines={1} adjustsFontSizeToFit style={styles.cell}>{t(`nightfall.room.${label}`)}</Text>)}
          <Text variant="caption" tone="secondary" numberOfLines={1} adjustsFontSizeToFit style={styles.cell}>{t('nightfall.room.colPoints')}</Text>
        </View>
        {order.map((i) => (
          <View key={i} style={[styles.line, { borderTopWidth: 1, borderTopColor: colors.border }]} accessible accessibilityLabel={`${name(i)}, ${cols.map(([k, label]) => `${t(`nightfall.room.${label}`)} ${r.stats[k]?.[i] ?? 0}`).join(', ')}, ${t('nightfall.room.colPoints')} ${r.score[i]}`}>
            <View style={[styles.dot, { backgroundColor: inks[group(i)] }]} />
            <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{name(i)}</Text>
            {cols.map(([k]) => <Text key={k} variant="body" style={styles.cell}>{r.stats[k]?.[i] ?? 0}</Text>)}
            <Text variant="bodyStrong" style={styles.cell}>{r.score[i]}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** On the game's page: what a fighter sets up before a match. */
export function NightfallDetail() {
  const t = useT();
  const open = (page: string) => router.push(ROUTES.nightfall(page));
  return (
    <ListGroup>
      <ListRow title={t('nightfall.menu.loadout')} subtitle={t('nightfall.menu.loadoutHint')} icon="target" onPress={() => open('loadout')} />
      <ListRow title={t('nightfall.menu.settings')} icon="gear" onPress={() => open('settings')} />
      <ListRow title={t('nightfall.menu.career')} icon="chart" onPress={() => open('career')} />
    </ListGroup>
  );
}

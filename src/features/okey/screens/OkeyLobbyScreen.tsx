import { router, Stack } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useCurrentUserId, useMyProfile } from '@/features/account/public';
import { Badge, Button, Card, Chip, EmptyState, IconButton, ListGroup, ListRow, Notice, Screen, SectionHeader, Segmented, Sheet, StatCell, Text, TextField } from '@/shared/components';

import { supabase } from '@/services/supabase/client';

import { isServerUrl, okeyServerUrl, savedServerUrl } from '../client/config.ts';
import { loadServerUrl, saveServerUrl } from '../client/serverStore.ts';
import { connectOnline, startPractice } from '../client/start.ts';
import { useTableView, type TableMode } from '../client/tableViewPref.ts';
import { currentSession, setSession, useSessionHandle, useSessionState } from '../client/host.ts';
import { RulesForm } from '../components/RulesForm.tsx';
import { botLevelLabel, configBadges, modeLabel } from '../components/labels.ts';
import { BOT_LEVELS } from '../engine/bots.ts';
import type { BotLevel } from '../engine/bots.ts';
import { makeConfig } from '../engine/config.ts';
import type { GameConfig, Mode } from '../engine/types.ts';
import type { RoomFilter, RoomListEntry } from '../room/protocol.ts';
import { totals, useOkeyHistory, useOkeyStats } from '../services/stats.ts';

const createStyles = (t: Theme) => ({
  col: { gap: t.spacing.md },
  row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8, alignItems: 'center' as const },
  footer: { flexDirection: 'row' as const, gap: 10 },
  hero: { height: 220, borderRadius: 28, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 22 },
  tiles: { flexDirection: 'row' as const, gap: 8 },
  tile: { width: 44, height: 68, borderRadius: 9, borderBottomWidth: 6, alignItems: 'center' as const, justifyContent: 'center' as const },
  tileNumber: { fontSize: 21, lineHeight: 26, fontWeight: '800' as const },
  heroTitle: { fontSize: 30, lineHeight: 36, letterSpacing: -1.4 },
  sheetScroll: { flexGrow: 0 },
  table: { padding: 12, gap: 6, borderRadius: t.radius.lg, backgroundColor: t.colors.surfaceSecondary },
  between: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, gap: 8 },
  stats: { flexDirection: 'row' as const, gap: 8 },
});

type Tri = 'all' | 'yes' | 'no';
interface Filters { mode: 'all' | Mode; team: Tri; fold: Tri; assisted: Tri; players: 'all' | 'humans' | 'bots'; bot: 'all' | BotLevel; fill: 'all' | 'empty' | 'open' | 'almost' }
const HERO_TILES = [
  { n: 7, ink: 'red' as const, turn: '-10deg' },
  { n: 8, ink: 'red' as const, turn: '-4deg' },
  { n: 9, ink: 'red' as const, turn: '2deg' },
  { n: 13, ink: 'blue' as const, turn: '9deg' },
];

const NO_FILTER: Filters = { mode: 'all', team: 'all', fold: 'all', assisted: 'all', players: 'all', bot: 'all', fill: 'all' };

function toFilter(f: Filters): RoomFilter {
  const out: RoomFilter = {};
  if (f.mode !== 'all') out.mode = f.mode;
  if (f.team !== 'all') out.team = f.team === 'yes';
  if (f.fold !== 'all') out.fold = f.fold === 'yes';
  if (f.assisted !== 'all') out.assisted = f.assisted === 'yes';
  if (f.players !== 'all') out.players = f.players;
  if (f.bot !== 'all') out.botLevel = f.bot;
  if (f.fill !== 'all') out.fill = f.fill;
  return out;
}

function FilterRow<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void }) {
  const styles = useStyles(createStyles);
  return (
    <View style={{ gap: 4 }}>
      <Text variant="caption" tone="secondary">{label}</Text>
      <View style={styles.row}>{options.map((o) => (<Chip key={o.value} label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} />))}</View>
    </View>
  );
}

/** The Okey lobby: mode cards, quick play, private tables, join by code, the list of open tables with filters, practice against computer players, and my numbers. */
export function OkeyLobbyScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const userId = useCurrentUserId();
  const profile = useMyProfile();
  const name = profile.data?.displayName ?? profile.data?.username ?? t('okey.you');
  const session = useSessionHandle();
  const state = useSessionState();
  const [config, setConfig] = useState<GameConfig>(() => makeConfig('classic'));
  const [level, setLevel] = useState<BotLevel>('medium');
  const [fill, setFill] = useState<'none' | BotLevel>('none');
  const [visibility, setVisibility] = useState<'private' | 'public'>('private');
  const [code, setCode] = useState('');
  const [filters, setFilters] = useState<Filters>(NO_FILTER);
  const [showFilters, setShowFilters] = useState(false);
  const [sheet, setSheet] = useState<'create' | 'join' | 'rules' | 'tables' | 'server' | 'stats' | null>(null);
  const { colors } = useTheme();
  const view = useTableView((v) => v.mode);
  const setView = useTableView((v) => v.setMode);
  const loadView = useTableView((v) => v.load);
  const [serverText, setServerText] = useState('');
  const [serverReady, setServerReady] = useState(false);
  const stats = useOkeyStats(userId);
  const history = useOkeyHistory(userId, 8);
  const sum = useMemo(() => totals(stats.data ?? []), [stats.data]);
  const online = state.link === 'open' && !state.local;
  const backend = supabase !== null;

  // One connection to the game server for as long as the lobby is open and the person is signed in.
  useEffect(() => { void loadView(); }, [loadView]);
  useEffect(() => { void loadServerUrl().then(() => setServerReady(true)); }, []);
  useEffect(() => {
    if (userId === null || !backend || !serverReady) return;
    // Only when nothing is open: a practice game (local session) that was just started must not be replaced.
    if (!currentSession()) connectOnline(name);
  }, [userId, backend, serverReady, name, session]);
  useEffect(() => () => {
    const s = currentSession();
    if (s && !s.getState().room) setSession(null);
  }, []);

  // A table was created or joined: go to it (once).
  const went = useRef<string | null>(null);
  useEffect(() => {
    if (state.room && went.current !== state.room.id) {
      went.current = state.room.id;
      router.push(ROUTES.okeyTable);
    }
    if (!state.room) went.current = null;
  }, [state.room]);

  // The list of open tables follows the filters and is refreshed while the lobby is open.
  const filterKey = JSON.stringify(filters);
  useEffect(() => {
    if (!online || !session || state.room) return undefined;
    const ask = () => session.listRooms(toFilter(filters));
    ask();
    const h = setInterval(ask, 8000);
    return () => clearInterval(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, session, filterKey, state.room]);

  const practice = () => { startPractice(config, [level, level, level], name); router.push(ROUTES.okeyTable); };
  const quick = () => session?.quick(config);
  const create = () => session?.create({ game: config, visibility, botFill: fill === 'none' ? null : fill });
  const join = (c: string) => session?.join(c.trim().toUpperCase());
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setFilters((f) => ({ ...f, [k]: v }));
  const tri = (label: string, k: 'team' | 'fold' | 'assisted', yes: string, no: string) => (
    <FilterRow<Tri> label={label} value={filters[k]} onChange={(v) => set(k, v)} options={[{ value: 'all', label: t('okey.filter.all') }, { value: 'yes', label: yes }, { value: 'no', label: no }]} />
  );

  const openTables = state.rooms.filter((r) => r.free > 0).length;
  const status = !backend ? t('okey.noBackend') : userId === null ? t('okey.signIn') : state.link !== 'open' || state.local ? (state.link === 'reconnecting' ? t('okey.status.reconnecting') : t('okey.status.connecting')) : null;

  return (
    <Screen
      gap={12}
      footer={
        <View style={styles.footer}>
          <Button label={t('okey.action.bots')} variant="secondary" flex onPress={practice} />
          <Button label={t('okey.action.setUp')} flex onPress={() => setSheet('create')} />
        </View>
      }
    >
      {userId === null ? null : (
        <Stack.Screen options={{ headerRight: () => <IconButton icon="chart" label={t('okey.section.stats')} onPress={() => setSheet('stats')} /> }} />
      )}
      <View style={[styles.hero, { backgroundColor: colors.covers.okey }]}>
        <View style={styles.tiles} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {HERO_TILES.map((tile) => (
            <View key={tile.n} style={[styles.tile, { backgroundColor: colors.okeyTile.face, borderBottomColor: colors.okeyTile.edge, transform: [{ rotate: tile.turn }] }]}>
              <Text variant="title" style={[styles.tileNumber, { color: colors.okeyTile[tile.ink] }]}>{formatNumber(tile.n)}</Text>
            </View>
          ))}
        </View>
        <Text variant="title" accessibilityRole="header" style={[styles.heroTitle, { color: colors.onAccent }]}>{t('okey.title')}</Text>
      </View>

      <Segmented<Mode>
        accessibilityLabel={t('okey.form.mode')}
        value={config.mode}
        onChange={(m) => setConfig(makeConfig(m, config))}
        options={[{ value: 'classic', label: t('okey.mode.classicShort') }, { value: 'e101', label: t('okey.mode.e101Short') }]}
      />

      <SectionHeader flush title={t('okey.view.title')} />
      <Segmented<TableMode>
        accessibilityLabel={t('okey.view.title')}
        value={view}
        onChange={setView}
        options={[{ value: '3d', label: t('okey.view.three') }, { value: '2d', label: t('okey.view.top') }]}
      />

      <ListGroup>
        <ListRow icon="people" title={t('okey.section.tables')} subtitle={online ? t('okey.tables.withSpace', { count: openTables }) : t('okey.tables.offline')} onPress={() => setSheet('tables')} />
        <ListRow icon="lock" title={t('okey.join.title')} onPress={() => setSheet('join')} />
        <ListRow icon="smile" title={t('okey.section.rules')} onPress={() => setSheet('rules')} />
      </ListGroup>
      {status ? <Notice tone="info" message={status} /> : null}

      <Sheet visible={sheet === 'stats'} title={t('okey.section.stats')} onClose={() => setSheet(null)}>
        <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.col}>
          <View style={styles.stats}>
            <StatCell label={t('okey.stats.games')} value={formatNumber(sum.games)} />
            <StatCell label={t('okey.stats.wins')} value={formatNumber(sum.wins)} />
            <StatCell label={t('okey.stats.winRate')} value={formatNumber(sum.winRate, { style: 'percent', maximumFractionDigits: 0 })} />
          </View>
          {stats.isError ? <Notice tone="warning" message={t('okey.stats.error')} /> : null}
          <Text variant="caption" tone="secondary">{t('okey.stats.note')}</Text>
          {(history.data ?? []).map((g) => (
            <Card key={g.id}>
              <View style={styles.between}>
                <Text variant="bodyStrong" numberOfLines={1}>{modeLabel(t, g.mode)}</Text>
                <Badge label={g.winners.length && g.players?.some((p) => p.userId === userId && p.won) ? t('okey.history.won') : t('okey.history.lost')} />
              </View>
              <Text variant="caption" tone="secondary" numberOfLines={2}>{(g.players ?? []).map((p) => `${p.name} ${p.score}`).join(' · ')}</Text>
              {!g.complete ? <Text variant="caption" tone="secondary">{t('okey.history.incomplete')}</Text> : null}
            </Card>
          ))}
        </ScrollView>
      </Sheet>

      <Sheet visible={sheet === 'create'} title={t('okey.action.setUp')} onClose={() => setSheet(null)}>
        <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.col}>
          {status ? <Notice tone="info" message={status} /> : null}
          <Button label={t('okey.action.quick')} icon="flash-outline" onPress={() => { setSheet(null); quick(); }} disabled={!online} />
          <Segmented<'private' | 'public'> accessibilityLabel={t('okey.form.visibility')} value={visibility} onChange={setVisibility}
            options={[{ value: 'private', label: t('okey.form.private') }, { value: 'public', label: t('okey.form.public') }]} />
          <View style={styles.row}>
            <Chip label={t('okey.form.noBots')} selected={fill === 'none'} onPress={() => setFill('none')} />
            {BOT_LEVELS.map((l) => (<Chip key={l} label={t('okey.form.fillWith', { level: botLevelLabel(t, l) })} selected={fill === l} onPress={() => setFill(l)} />))}
          </View>
          <Button label={t('okey.action.create')} variant="secondary" onPress={() => { setSheet(null); create(); }} disabled={!online} />
        </ScrollView>
      </Sheet>

      <Sheet visible={sheet === 'join'} title={t('okey.join.title')} onClose={() => setSheet(null)}>
        <View style={styles.col}>
          <TextField label={t('okey.join.label')} value={code} onChangeText={(v) => setCode(v.toUpperCase())} autoCapitalize="characters" autoCorrect={false} maxLength={5} returnKeyType="go" onSubmitEditing={() => { setSheet(null); join(code); }} helper={t('okey.join.helper')} />
          <Button label={t('okey.join.button')} onPress={() => { setSheet(null); join(code); }} disabled={!online || code.trim().length !== 5} />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'rules'} title={t('okey.section.rules')} onClose={() => setSheet(null)}>
        <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.col}>
          <RulesForm value={config} onChange={setConfig} />
          <Text variant="captionStrong" tone="secondary">{t('okey.practice.level')}</Text>
          <Segmented<BotLevel> accessibilityLabel={t('okey.practice.level')} value={level} onChange={setLevel} options={BOT_LEVELS.map((l) => ({ value: l, label: botLevelLabel(t, l) }))} />
          <Text variant="caption" tone="muted">{t('okey.practice.note')}</Text>
        </ScrollView>
      </Sheet>

      <Sheet visible={sheet === 'tables'} title={t('okey.section.tables')} onClose={() => setSheet(null)}>
        <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.col}>
          <Chip label={showFilters ? t('okey.filter.hide') : t('okey.filter.show')} icon="options-outline" selected={showFilters} onPress={() => setShowFilters((v) => !v)} />
          {showFilters ? (
            <View style={styles.col}>
              <FilterRow<Filters['mode']> label={t('okey.form.mode')} value={filters.mode} onChange={(v) => set('mode', v)} options={[{ value: 'all', label: t('okey.filter.all') }, { value: 'classic', label: t('okey.mode.classic') }, { value: 'e101', label: t('okey.mode.e101') }]} />
              {tri(t('okey.form.team'), 'team', t('okey.badge.team'), t('okey.badge.single'))}
              {tri(t('okey.badge.fold'), 'fold', t('okey.filter.yes'), t('okey.filter.no'))}
              {tri(t('okey.badge.assisted'), 'assisted', t('okey.badge.assisted'), t('okey.badge.plain'))}
              <FilterRow<Filters['players']> label={t('okey.filter.players')} value={filters.players} onChange={(v) => set('players', v)} options={[{ value: 'all', label: t('okey.filter.all') }, { value: 'humans', label: t('okey.filter.humans') }, { value: 'bots', label: t('okey.filter.withBots') }]} />
              <FilterRow<Filters['bot']> label={t('okey.filter.botLevel')} value={filters.bot} onChange={(v) => set('bot', v)} options={[{ value: 'all', label: t('okey.filter.all') }, ...BOT_LEVELS.map((l) => ({ value: l, label: botLevelLabel(t, l) }))]} />
              <FilterRow<Filters['fill']> label={t('okey.filter.fill')} value={filters.fill} onChange={(v) => set('fill', v)} options={[{ value: 'all', label: t('okey.filter.all') }, { value: 'empty', label: t('okey.filter.empty') }, { value: 'open', label: t('okey.filter.open') }, { value: 'almost', label: t('okey.filter.almost') }]} />
              <Button label={t('okey.filter.clear')} variant="ghost" compact onPress={() => setFilters(NO_FILTER)} />
            </View>
          ) : null}
          {state.rooms.length === 0 ? <EmptyState title={t('okey.tables.empty')} description={online ? t('okey.tables.emptyHint') : t('okey.tables.offline')} /> : state.rooms.map((r) => (
            <TableRow key={r.id} room={r} onJoin={() => { setSheet(null); join(r.code); }} />
          ))}
          <Text variant="captionStrong" tone="secondary">{t('okey.section.server')}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={2}>{okeyServerUrl()}</Text>
          <Button label={t('okey.server.change')} variant="ghost" compact onPress={() => { setServerText(savedServerUrl() ?? okeyServerUrl()); setSheet('server'); }} />
        </ScrollView>
      </Sheet>

      <Sheet visible={sheet === 'server'} title={t('okey.server.title')} onClose={() => setSheet(null)}>
        <View style={styles.col}>
          <Text variant="caption" tone="secondary">{t('okey.server.note')}</Text>
          <TextField label={t('okey.server.label')} value={serverText} onChangeText={setServerText} autoCapitalize="none" autoCorrect={false} keyboardType="url"
            error={serverText.trim().length > 0 && !isServerUrl(serverText) ? t('okey.server.invalid') : null} />
          <Button label={t('okey.server.save')} disabled={!isServerUrl(serverText)} onPress={() => { void saveServerUrl(serverText).then(() => { setSheet(null); setSession(null); }); }} />
          <Button label={t('okey.server.reset')} variant="ghost" onPress={() => { void saveServerUrl(null).then(() => { setSheet(null); setSession(null); }); }} />
        </View>
      </Sheet>
    </Screen>
  );
}

function TableRow({ room, onJoin }: { room: RoomListEntry; onJoin: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const badges = configBadges(t, room.settings.game);
  return (
    <View style={styles.table}>
      <View style={styles.between}>
        <Text variant="bodyStrong">{t('okey.tables.seats', { humans: room.humans, free: room.free })}</Text>
        <Button label={t('okey.join.button')} compact onPress={onJoin} disabled={room.free === 0} />
      </View>
      <View style={styles.row}>
        {badges.map((b) => (<Badge key={b.key} label={b.label} />))}
        {room.settings.botFill ? <Badge label={t('okey.form.fillWith', { level: botLevelLabel(t, room.settings.botFill) })} /> : null}
      </View>
    </View>
  );
}

import { Stack, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCurrentUserId } from '@/features/account/public';
import { ROUTES } from '@/core/config';
import { translateDynamic, useT } from '@/core/i18n';
import { GameLookProvider, useStyles, type Theme } from '@/core/theme';
import { Avatar, Badge, Button, Card, EmptyState, ListGroup, ListRow, LookBanner, NavBar, Screen, SectionHeader, Segmented, Text, Toggle } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { ResultStage } from '../components/ResultSummary';
import { SettingsForm } from '../components/SettingsForm';
import { GAME_MANIFESTS, defaultSettings } from '../engine/catalog';
import { formatClock } from '../engine/sync';
import type { Person } from '../engine/types';
import { gameLook } from '../games/looks';
import { gameRegistry } from '../games/registry';
import { gameTexts, personName } from '../labels';
import type { BotLevel } from '../referee/types';

import { useLocalMatch, type LocalSetup } from './useLocalMatch';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  top: { paddingHorizontal: t.layout.screenPadding, paddingBottom: 10 },
  body: { paddingHorizontal: t.layout.screenPadding, paddingBottom: 24, gap: 16 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  bar: { flexDirection: 'row' as const, gap: 10, paddingTop: 10, paddingHorizontal: t.layout.screenPadding, borderTopWidth: 1, borderTopColor: t.colors.border, backgroundColor: t.colors.background },
});

const LEVELS: readonly BotLevel[] = ['easy', 'medium', 'hard'];
const NAMES = 12;
/** More opponents than this do not fit the picker; games that need more fill the chairs themselves. */
const MOST = 7;

/** The computers of one match: names from the texts, different ones each time. */
function pickBots(count: number, level: BotLevel): { person: Person; level: BotLevel }[] {
  const from = Math.floor(Math.random() * NAMES);
  return Array.from({ length: count }, (_, i) => {
    const name = translateDynamic(`arcade.kit.bot${((from + i * 5) % NAMES) + 1}`);
    return { person: { id: `bot-${i + 1}`, username: `bot-${i + 1}`, displayName: name, avatarUrl: null }, level };
  });
}

/** A referee game against the computer: choose the opponents and the rules, play, see the ranking. Nothing leaves the phone and nothing is earned. */
export function PracticeScreen({ gameId }: { gameId: string }) {
  const manifest = GAME_MANIFESTS.find((m) => m.id === gameId && m.referee);
  const t = useT();
  if (!manifest) return <Screen><EmptyState icon="gamepad" title={t('games.detail.notFound')} actionLabel={t('games.results.backToGames')} onAction={() => router.dismissTo(ROUTES.games)} /></Screen>;
  return (
    <>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <GameLookProvider look={gameLook(gameId)}>
        <Practice gameId={gameId} min={manifest.minPlayers} max={manifest.maxPlayers} turns={manifest.turnBased} />
      </GameLookProvider>
    </>
  );
}

function Practice({ gameId, min, max, turns }: { gameId: string; min: number; max: number; turns: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const userId = useCurrentUserId();
  const me = useMemo<Person>(() => ({ id: userId ?? 'me', username: 'me', displayName: t('games.results.you'), avatarUrl: null }), [userId, t]);
  const module = gameRegistry.get(gameId)?.module;
  const own = module?.practice;
  const [bots, setBots] = useState(own?.opponents ?? Math.min(max, Math.max(min, 4)) - 1);
  const [level, setLevel] = useState<BotLevel>('medium');
  const [clock, setClock] = useState(true);
  const [settings, setSettings] = useState<Record<string, string | number>>(() => defaultSettings(gameId));
  const [setup, setSetup] = useState<LocalSetup | null>(null);
  const [finale, setFinale] = useState(false);
  const { snapshot, offset, act } = useLocalMatch(setup);
  const texts = gameTexts(gameId);
  const running = snapshot?.room.status === 'in_progress';

  // The winner's moment before the ranking, as in a room.
  useEffect(() => {
    if (running) { setFinale(true); return; }
    const id = setTimeout(() => setFinale(false), module?.finaleMs ?? 0);
    return () => clearTimeout(id);
  }, [running, module]);

  const start = () => setSetup({ gameId, me, bots: pickBots(bots, level), settings, clock: clock || !turns });
  const leave = () => {
    if (!running) return setSetup(null);
    confirmAction({ title: t('games.play.leave'), message: t('arcade.kit.leavePractice'), confirmLabel: t('games.play.leave'), cancelLabel: t('common.shared.cancel'), destructive: true, onConfirm: () => setSetup(null) });
  };

  if (setup && snapshot?.session && module && (running || finale)) {
    return <module.View snapshot={snapshot} session={snapshot.session} me={me.id} playing={running} offset={offset} act={act} pending={false} onLeave={leave} />;
  }

  if (setup && snapshot?.session && module) {
    const byId = new Map(snapshot.session.players.map((p) => [p.id, p]));
    const first = snapshot.results[0];
    const mine = snapshot.results.find((r) => r.userId === me.id);
    const headline = first?.outcome === 'draw' ? t('games.results.draw') : first?.userId === me.id ? t('games.results.youWon') : t('games.results.won', { name: personName(byId.get(first?.userId ?? '')) });
    return (
      <View style={styles.root}>
        <View style={[styles.top, { paddingTop: insets.top }]}><NavBar title={t('games.results.screenTitle')} onBack={() => setSetup(null)} /></View>
        <ScrollView contentContainerStyle={styles.body}>
          <ResultStage
            title={headline}
            subtitle={`${texts.name} · ${formatClock(mine?.durationSeconds ?? 0)}`}
            entries={snapshot.results.slice(0, 3).map((r) => ({ userId: r.userId, name: personName(byId.get(r.userId)), avatarUrl: null, score: r.score, rank: r.rank, isMe: r.userId === me.id }))}
          />
          {snapshot.results.length > 3 ? (
            <ListGroup>
              {snapshot.results.slice(3).map((r) => (
                <ListRow key={r.userId} leading={<Avatar name={personName(byId.get(r.userId))} userId={r.userId} size={36} />} title={`${r.rank}. ${personName(byId.get(r.userId))}`} trailing={<Badge label={String(r.score)} />} />
              ))}
            </ListGroup>
          ) : null}
          {module.Results ? <module.Results snapshot={snapshot} me={me.id} /> : null}
          <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{t('arcade.kit.practiceNote')}</Text>
        </ScrollView>
        <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <Button label={t('arcade.kit.change')} variant="secondary" flex onPress={() => setSetup(null)} />
          <Button label={t('games.results.playAgain')} flex onPress={start} />
        </View>
      </View>
    );
  }

  const least = own?.least ?? Math.max(2, min) - 1;
  const counts = Array.from({ length: Math.min(MOST, max - 1) - least + 1 }, (_, i) => least + i);
  return (
    <View style={styles.root}>
      <View style={[styles.top, { paddingTop: insets.top }]}><NavBar title={t('arcade.kit.practice')} onBack={() => (router.canGoBack() ? router.back() : router.dismissTo(ROUTES.games))} /></View>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <LookBanner title={texts.name} subtitle={texts.tagline} />
        {counts.length > 1 ? (
          <View style={{ gap: 8 }}>
            <SectionHeader flush title={t('arcade.kit.opponents')} />
            <Segmented options={counts.map((n) => ({ value: String(n), label: String(n) }))} value={String(bots)} onChange={(v) => setBots(Number(v))} accessibilityLabel={t('arcade.kit.opponents')} />
          </View>
        ) : null}
        <View style={{ gap: 8 }}>
          <SectionHeader flush title={t('arcade.kit.level')} />
          <Segmented options={LEVELS.map((v) => ({ value: v, label: t(`arcade.kit.level_${v}`) }))} value={level} onChange={setLevel} accessibilityLabel={t('arcade.kit.level')} />
        </View>
        <Card>
          <View style={{ gap: 16 }}>
            <SettingsForm gameId={gameId} value={settings} onChange={setSettings} without={own?.without} />
            {turns ? (
              <View style={styles.row}>
                <View style={styles.grow}>
                  <Text variant="bodyStrong">{t('arcade.kit.clock')}</Text>
                  <Text variant="caption" tone="secondary">{t('arcade.kit.clockHint')}</Text>
                </View>
                <Toggle value={clock} onValueChange={setClock} accessibilityLabel={t('arcade.kit.clock')} />
              </View>
            ) : null}
          </View>
        </Card>
        <SectionHeader flush title={t('games.detail.rules')} />
        <ListGroup>
          {texts.rules.map((r, i) => (
            <View key={i} style={[styles.row, { paddingVertical: 12 }]}>
              <Text variant="bodyStrong" tone="accent">{i + 1}</Text>
              <Text variant="body" style={styles.grow}>{r}</Text>
            </View>
          ))}
        </ListGroup>
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <Button label={t('arcade.kit.start')} icon="play" flex onPress={start} />
      </View>
    </View>
  );
}

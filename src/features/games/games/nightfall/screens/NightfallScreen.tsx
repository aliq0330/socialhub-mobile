import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { useStyles, type Theme } from '@/core/theme';
import { supabase } from '@/services/supabase/client';
import { IconButton, NavBar } from '@/shared/components';

import { useNightfallHud } from '../client/hud.ts';
import { useNightfallMusic } from '../client/music.ts';
import { NightfallClient, useNightfallNet } from '../client/net.ts';
import { useNightfallSettings } from '../client/settingsStore.ts';
import { LayoutScreen } from '../components/HudEditor.tsx';
import { LoadoutView } from '../components/LoadoutView.tsx';
import { MatchView } from '../components/MatchView.tsx';
import { CareerView, HowToView, LobbyView, MenuView, PracticeView, ResultsView, type MenuPage } from '../components/MenuViews.tsx';
import { SettingsPanel } from '../components/SettingsPanel.tsx';

/**
 * NIGHTFALL: the whole game behind one route (/games/solo/nightfall). Menu → room lobby → match → results, all against the game
 * server (docs/NIGHTFALL-SERVER.md). One connection for the screen's life; leaving the screen leaves the room. Signed-in players
 * send their session token so the server can mark their name as verified; guests play too.
 */
const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  header: { paddingHorizontal: t.layout.screenPadding, paddingBottom: 10 },
  body: { paddingHorizontal: t.layout.screenPadding, gap: 12, width: '100%' as const, maxWidth: 820, alignSelf: 'center' as const },
});

let shared: NightfallClient | null = null;
/** One client for the app's life (a remount must not open a second connection). */
function nightfallClient(): NightfallClient {
  shared ??= new NightfallClient();
  return shared;
}

export function NightfallScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  useNoSwipeBack();
  const client = nightfallClient();
  const load = useNightfallSettings((s) => s.load);
  const loaded = useNightfallSettings((s) => s.loaded);
  const addMatch = useNightfallSettings((s) => s.addMatch);
  const status = useNightfallNet((s) => s.status);
  const over = useNightfallNet((s) => s.over);
  const myId = useNightfallNet((s) => s.myId);
  const [page, setPage] = useState<MenuPage>('home');
  const [token, setToken] = useState<string | null>(null);
  const [showResults, setShowResults] = useState(false);
  const recorded = useRef<object | null>(null);
  /** Back from the arrangement screen: the settings open where they were left. */
  const [fromLayout, setFromLayout] = useState(false);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    let alive = true;
    supabase?.auth
      .getSession()
      .then(({ data }) => alive && setToken(data.session?.access_token ?? null))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  // Leaving the screen leaves the room (the seat stays reserved for 90 s only after a lost connection, not after closing the game).
  useEffect(() => () => client.leave(), [client]);

  // Career numbers: once per finished match.
  useEffect(() => {
    if (!over || recorded.current === over) return;
    recorded.current = over;
    setShowResults(true);
    // Training and matches against computer players are practice: they stay out of the career numbers.
    if (useNightfallNet.getState().match?.mode !== 'normal') return;
    const s = client.matchStats;
    const result = over.win === null ? 'draw' : over.win === over.myTeam ? 'win' : 'loss';
    addMatch({
      matches: 1,
      wins: result === 'win' ? 1 : 0,
      losses: result === 'loss' ? 1 : 0,
      draws: result === 'draw' ? 1 : 0,
      kills: s.kills,
      deaths: s.deaths,
      assists: s.assists,
      headshots: s.headshots,
      damage: s.damage,
      plants: s.plants,
      defuses: s.defuses,
      mvps: over.mvp > 0 && over.mvp === myId ? 1 : 0,
    });
  }, [over, client, addMatch, myId]);

  const close = () => {
    client.leave();
    if (router.canGoBack()) router.back();
    else router.dismissTo(ROUTES.games);
  };

  const inMatch = (status === 'match' || (status === 'reconnecting' && useNightfallNet.getState().match !== null)) && !(over && showResults);
  const ticking = useNightfallHud((s) => s.frame.phase === 'planted');
  useNightfallMusic(inMatch ? (ticking ? 'tension' : null) : 'menu');
  if (inMatch) return <MatchView client={client} onLeft={() => setPage('home')} />;

  if (page === 'layout' && status !== 'lobby' && !(over && showResults)) return <LayoutScreen onClose={() => setPage('settings')} />;

  let title = t('nightfall.title');
  let content: React.ReactNode;
  let back: (() => void) | null = null;
  if (over && showResults) {
    content = <ResultsView client={client} over={over} onBack={() => setShowResults(false)} />;
  } else if (status === 'lobby' || (status === 'reconnecting' && useNightfallNet.getState().lobby)) {
    title = t('nightfall.lobby.title', { code: useNightfallNet.getState().lobby?.code ?? '' });
    content = <LobbyView client={client} />;
  } else if (page === 'practice') {
    title = t('nightfall.menu.practiceTitle');
    content = <PracticeView client={client} onPage={setPage} token={token} />;
    back = () => setPage('home');
  } else if (page === 'loadout') {
    title = t('nightfall.loadout.title');
    content = <LoadoutView />;
    back = () => setPage('home');
  } else if (page === 'settings') {
    title = t('nightfall.settings.title');
    content = <SettingsPanel initial={fromLayout ? 'controls' : undefined} onEditLayout={() => {
      setFromLayout(true);
      setPage('layout');
    }} />;
    back = () => {
      setFromLayout(false);
      setPage('home');
    };
  } else if (page === 'career') {
    title = t('nightfall.career.title');
    content = <CareerView />;
    back = () => setPage('home');
  } else if (page === 'howto') {
    title = t('nightfall.howto.title');
    content = <HowToView />;
    back = () => setPage('home');
  } else content = loaded ? <MenuView client={client} onPage={setPage} token={token} /> : null;

  const home = !back && !(over && showResults) && status !== 'lobby' && !(status === 'reconnecting' && useNightfallNet.getState().lobby);
  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <NavBar title={home ? undefined : title} onBack={back ?? close} right={home ? <IconButton icon="gamepad" label={t('nightfall.menu.practiceTitle')} onPress={() => setPage('practice')} /> : undefined} />
      </View>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled">
        {content}
      </ScrollView>
    </View>
  );
}

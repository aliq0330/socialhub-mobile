import type { ReactElement } from 'react';
import { Stack, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';

import { startAnalytics, useScreenTracking } from '@/core/analytics';
import { AppGateScreen, startAppGate, useAppGateDecision } from '@/core/appGate';
import { bootstrapModules } from '@/core/bootstrap';
import { BootReport, markBoot, startBootDiagnostics } from '@/core/diagnostics';
import { useNativeUiAppearance, useStackScreenOptions } from '@/core/navigation';
import { OfflineBanner, startNetworkMonitor } from '@/core/network';
import { AppProviders } from '@/core/providers/AppProviders';
import { useAppFonts, useTheme } from '@/core/theme';
import { AuthErrorScreen, AuthLoadingScreen, BugRuntime, CrewRuntime, InboxRuntime, useAccountRuntime, useAuthState, usePresenceHeartbeat } from '@/features';
import { GuestGate } from '@/features/account/public';
import { useT } from '@/core/i18n';
import { startTelemetry } from '@/services';
import { installWebAlert } from '@/shared/utils';

// Start-up trail first: if a later step kills the app, the next launch shows where it stopped (Android closed by itself, no device log).
startBootDiagnostics();
// Register feature modules once, before the first render.
bootstrapModules();
markBoot('modules');
// Remote switchboard (minimum version, maintenance, feature kill switches). Never blocks start-up; fails open (docs/INFRASTRUCTURE-SEAMS.md).
startAppGate();
// React Native Web's Alert.alert does nothing; show those dialogs with the browser's alert/confirm instead.
installWebAlert();
// Error reports and anonymous analytics go to the project's own Supabase; nothing is installed without a backend (docs/ANALYTICS_SPECIFICATION.md).
startTelemetry();
startAnalytics();
// Connection state: pauses queries while offline, shows the offline notice, probes until the server answers again.
startNetworkMonitor();

/** Screens a guest (browsing without an account) may open; every other one asks them to sign in. */
const GUEST_ROUTES = new Set([
  '(tabs)', '(auth)', 'auth-callback', 'reset-password', '+not-found', 'settings', 'terms', 'privacy-text', 'world', 'homes',
  'explore', 'games/[gameId]/index', 'games/shop/index', 'games/shop/[gameId]', 'games/shop/[gameId]/try', 'games/solo/subway', 'games/solo/racing',
]);

function guestLayout({ children, route }: { children: ReactElement; route: { name: string } }) {
  return GUEST_ROUTES.has(route.name) ? children : <GuestGate>{children}</GuestGate>;
}

function RootStack() {
  const t = useT();
  const { isDark } = useTheme();
  useNativeUiAppearance(isDark);
  const screenOptions = useStackScreenOptions();
  const { status } = useAuthState();
  // Starts the session check, keeps token refresh in step with the app state, mirrors the profile.
  useAccountRuntime();
  // Lets friends see you as online (only if you allow it in privacy settings).
  usePresenceHeartbeat();
  // Route patterns only (`/chat/[id]`), never ids; respects the analytics switch in Settings.
  useScreenTracking();
  const gate = useAppGateDecision();
  const pathname = usePathname();
  const fontsReady = useAppFonts();
  useEffect(() => markBoot(`auth:${status}`), [status]);
  useEffect(() => markBoot(`route:${pathname}`), [pathname]);

  // The splash screen stays up for the moment the typeface takes to load (bundled files; a failure falls back to the system font).
  if (!fontsReady) return null;

  // The owner can stop an old or broken release remotely; this shows instead of the whole app.
  if (gate.state !== 'ok') return <AppGateScreen decision={gate} />;
  // Never guess: show a loading screen until the stored session has been checked.
  if (status === 'loading') return <AuthLoadingScreen />;
  if (status === 'error') return <AuthErrorScreen />;

  const inApp = status === 'signedIn' || status === 'demo';
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={screenOptions} screenLayout={guestLayout}>
        {/* Every screen of the app lives behind this guard: signed-out users cannot reach them. */}
        <Stack.Protected guard={inApp}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="create" options={{ headerShown: false, presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }} />
          <Stack.Screen name="post/[id]" options={{ title: t('posts.detail.title') }} />
          <Stack.Screen name="post/[id]/media" options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="compose" options={{ title: t('posts.compose.title') }} />
          <Stack.Screen name="tag/[tag]" options={{ title: t('posts.tag.title') }} />
          <Stack.Screen name="community/[id]/posts" options={{ title: t('posts.community.title') }} />
          <Stack.Screen name="events/index" options={{ headerShown: false }} />
          <Stack.Screen name="events/new" options={{ title: t('events.form.newTitle') }} />
          <Stack.Screen name="events/[id]/index" options={{ headerShown: false }} />
          <Stack.Screen name="events/[id]/edit" options={{ title: t('events.form.editTitle') }} />
          <Stack.Screen name="events/[id]/people" options={{ title: t('events.people.title') }} />
          <Stack.Screen name="rewards/index" options={{ headerShown: false }} />
          <Stack.Screen name="rewards/game/[gameId]" options={{ title: t('rewards.career.screenTitle') }} />
          <Stack.Screen name="rewards/items/[scope]" options={{ title: t('rewards.center.store') }} />
          <Stack.Screen name="rewards/leaderboard" options={{ title: t('rewards.leaderboard.title') }} />
          <Stack.Screen name="rewards/wallet" options={{ title: t('rewards.wallet.title') }} />
          <Stack.Screen name="rewards/gifts" options={{ title: t('rewards.gifts.title') }} />
          <Stack.Screen name="rewards/showcase" options={{ title: t('rewards.showcase.title') }} />
           <Stack.Screen name="features" options={{ title: t('settings.settingsScreen.features') }} />
          <Stack.Screen name="safety/index" options={{ title: t('moderation.settings.title') }} />
          <Stack.Screen name="safety/reports" options={{ title: t('moderation.titles.myReports') }} />
          <Stack.Screen name="safety/muted" options={{ title: t('moderation.titles.muted') }} />
          <Stack.Screen name="safety/status" options={{ title: t('moderation.titles.accountStatus') }} />
          <Stack.Screen name="admin/index" options={{ title: t('moderation.titles.admin') }} />
          <Stack.Screen name="admin/users" options={{ title: t('moderation.titles.adminUsers') }} />
          <Stack.Screen name="admin/user/[id]" options={{ title: t('moderation.titles.adminUser') }} />
          <Stack.Screen name="admin/reports" options={{ title: t('moderation.titles.adminReports') }} />
          <Stack.Screen name="admin/report/[id]" options={{ title: t('moderation.titles.adminReport') }} />
          <Stack.Screen name="admin/appeals" options={{ title: t('moderation.titles.adminAppeals') }} />
          <Stack.Screen name="admin/security" options={{ title: t('moderation.titles.adminSecurity') }} />
          <Stack.Screen name="admin/audit" options={{ title: t('moderation.titles.adminAudit') }} />
          <Stack.Screen name="admin/rooms" options={{ title: t('moderation.titles.adminRooms') }} />
          <Stack.Screen name="admin/room/[id]" options={{ title: t('moderation.titles.adminRoom') }} />
          <Stack.Screen name="admin/communities" options={{ title: t('moderation.titles.adminCommunities') }} />
          <Stack.Screen name="admin/community/[id]" options={{ title: t('moderation.titles.adminCommunity') }} />
          <Stack.Screen name="admin/economy" options={{ title: t('moderation.titles.adminEconomy') }} />
          <Stack.Screen name="admin/staff" options={{ title: t('moderation.titles.adminStaff') }} />
          <Stack.Screen name="admin/features" options={{ title: t('moderation.titles.adminFeatures') }} />
          <Stack.Screen name="admin/games" options={{ title: t('moderation.titles.adminGames') }} />
          <Stack.Screen name="admin/match" options={{ title: t('moderation.titles.adminMatch') }} />
          <Stack.Screen name="admin/usage" options={{ title: t('moderation.titles.adminUsage') }} />
          <Stack.Screen name="admin/performance" options={{ title: t('moderation.titles.adminPerf') }} />
          <Stack.Screen name="admin/engines" options={{ title: t('moderation.titles.adminEngines') }} />
          <Stack.Screen name="admin/engine/[way]" options={{ headerShown: false }} />
          <Stack.Screen name="admin/bugs" options={{ title: t('bugs.staff.title') }} />
          <Stack.Screen name="admin/bug/[id]" options={{ title: t('bugs.staff.one') }} />
          <Stack.Screen name="admin/demo" options={{ title: t('moderation.titles.adminDemo') }} />
          <Stack.Screen name="games/[gameId]/index" options={{ title: '' }} />
          <Stack.Screen name="games/[gameId]/new" options={{ title: t('games.create.title') }} />
          <Stack.Screen name="games/[gameId]/match" options={{ title: t('games.match.title') }} />
          <Stack.Screen name="games/chat/[messageId]" options={{ headerShown: false, gestureEnabled: false, presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }} />
          <Stack.Screen name="games/room/[roomId]" options={{ title: t('common.shared.games') }} />
          <Stack.Screen name="games/shop/index" options={{ title: t('gameShop.hubTitle'), headerShown: false }} />
          <Stack.Screen name="games/shop/[gameId]" options={{ title: t('gameShop.title'), headerShown: false }} />
          <Stack.Screen name="games/shop/[gameId]/try" options={{ headerShown: false }} />
          <Stack.Screen name="games/leaderboard" options={{ title: t('games.leaderboard.title') }} />
          <Stack.Screen name="games/solo/index" options={{ title: t('games.local.title') }} />
          <Stack.Screen name="games/result/[sessionId]" options={{ title: t('games.results.screenTitle') }} />
          <Stack.Screen name="games/together/[userId]" options={{ title: t('games.together.title') }} />
          <Stack.Screen name="games/group" options={{ title: t('games.group.title'), headerShown: false }} />
          <Stack.Screen name="games/stats/index" options={{ title: t('games.stats.title') }} />
          <Stack.Screen name="games/stats/[gameId]" options={{ title: t('games.stats.title') }} />
          <Stack.Screen name="games/history" options={{ title: t('games.history.title') }} />
          <Stack.Screen name="games/solo/subway" options={{ headerShown: false }} />
          <Stack.Screen name="games/solo/racing" options={{ headerShown: false }} />
          <Stack.Screen name="games/solo/subway-leaderboard" options={{ title: t('games.subway.board.title') }} />
          <Stack.Screen name="games/solo/racing-leaderboard" options={{ title: t('games.racingRoom.board.title') }} />
          <Stack.Screen name="communities" options={{ headerShown: false }} />
          <Stack.Screen name="community/new" options={{ title: t('communities.create.title') }} />
          <Stack.Screen name="community/[id]/index" options={{ headerShown: false }} />
          <Stack.Screen name="community/[id]/members" options={{ title: t('communities.members.title') }} />
          <Stack.Screen name="community/[id]/manage" options={{ title: t('communities.manage.title') }} />
          <Stack.Screen name="community/[id]/channel/[channelId]" options={{ title: t('communities.detail.channels') }} />
          <Stack.Screen name="community/join/[token]" options={{ title: t('communities.join.title') }} />
          <Stack.Screen name="explore" options={{ headerShown: false }} />
          <Stack.Screen name="search" options={{ title: t('explore.search.title') }} />
          <Stack.Screen name="world" options={{ headerShown: false }} />
          <Stack.Screen name="homes" options={{ headerShown: false }} />
          <Stack.Screen name="wedding" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ headerShown: false }} />
          <Stack.Screen name="edit-profile" options={{ title: t('common.shared.editProfile') }} />
          <Stack.Screen name="privacy" options={{ title: t('common.shared.privacy') }} />
          <Stack.Screen name="delete-account" options={{ title: '' }} />
          <Stack.Screen name="user/[username]" options={{ title: t('common.shared.profile'), headerShown: false }} />
          <Stack.Screen name="friends" options={{ title: t('common.shared.friends') }} />
          <Stack.Screen name="find-friends" options={{ title: t('friends.findFriendsScreen.title') }} />
          <Stack.Screen name="chat/[id]" options={{ title: t('messages.room.title') }} />
          <Stack.Screen name="chat/file" options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="chat/search/[id]" options={{ title: t('messages.room.searchInChat') }} />
          <Stack.Screen name="chat/new" options={{ title: t('messages.newChat.title') }} />
          <Stack.Screen name="chat/new-group" options={{ title: t('messages.group.newTitle') }} />
          <Stack.Screen name="chat/info/[id]" options={{ title: t('messages.group.infoTitle') }} />
          <Stack.Screen name="chat/notifications" options={{ title: t('messages.notifications.heading') }} />
          <Stack.Screen name="chat/join/[token]" options={{ title: t('messages.group.joinTitle') }} />
          <Stack.Screen name="avatar" options={{ headerShown: false }} />
        </Stack.Protected>

        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>

        <Stack.Protected guard={status === 'recovery'}>
          <Stack.Screen name="reset-password" options={{ headerShown: false }} />
        </Stack.Protected>

        <Stack.Screen name="+not-found" options={{ headerShown: false }} />

        {/* Email links land here in any state; the screen finishes the sign-in and routes onward. */}
        <Stack.Screen name="auth-callback" options={{ headerShown: false }} />
        {/* Read before signing up, so outside every guard. */}
        <Stack.Screen name="terms" options={{ title: t('legal.terms.title') }} />
        <Stack.Screen name="privacy-text" options={{ title: t('legal.privacy.title') }} />
      </Stack>
      {/* Lists and badges stay live on every screen; a banner says what just arrived. */}
      {status === 'signedIn' ? <InboxRuntime /> : null}
      {/* The voice of my group goes on while I look at other pages. */}
      {status === 'signedIn' ? <CrewRuntime /> : null}
      <OfflineBanner />
      {/* A small movable button over every page: a picture of the moment and what went wrong. */}
      {status === 'signedIn' ? <BugRuntime /> : null}
    </>
  );
}

export default function RootLayout() {
  return (
    <AppProviders>
      <RootStack />
      <BootReport />
    </AppProviders>
  );
}

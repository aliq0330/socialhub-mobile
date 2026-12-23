import { NativeTabs } from 'expo-router/native-tabs';
import { Tabs } from 'expo-router/js-tabs';

import { disableNativeUi, NativeTabsScope, NativeUiBoundary, AppTabBar, TAB_ITEMS, useNativeUiResolved } from '@/core/navigation';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useAvatarOnboardingRedirect, useInboxCounts } from '@/features';

/** Conversations with something new, on the Messages tab. */
function useTabBadges() {
  const counts = useInboxCounts().data;
  return { messages: counts?.conversations ?? 0 };
}

/** The regular tabs: our own floating glass bar (web, Android, and iOS when the native look is off or failed). */
function JsTabs() {
  const t = useT();
  const { colors } = useTheme();
  const badges = useTabBadges();
  return (
    <Tabs
      tabBar={(props) => <AppTabBar {...props} badges={badges} />}
      // A short cross-fade between tabs (the content used to swap instantly). The scene colour is set so that, while two
      // screens are half transparent, no light default of the navigation theme shows through the glass bar.
      screenOptions={{ headerShown: false, animation: 'fade', sceneStyle: { backgroundColor: colors.background } }}
    >
      {TAB_ITEMS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title(t) }} />
      ))}
    </Tabs>
  );
}

/** iOS only: the system's own UITabBarController. On iOS 26+ UIKit draws the Liquid Glass bar, its selection pill and its morphing. */
function SystemTabs() {
  const t = useT();
  const { colors } = useTheme();
  const badges: Partial<Record<string, number>> = useTabBadges();
  return (
    <NativeTabsScope.Provider value>
    <NativeTabs tintColor={colors.primary}>
      {TAB_ITEMS.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name} disableAutomaticContentInsets>
          <NativeTabs.Trigger.Icon sf={tab.sf} />
          <NativeTabs.Trigger.Label>{tab.title(t)}</NativeTabs.Trigger.Label>
          {badges[tab.name] ? <NativeTabs.Trigger.Badge>{String(badges[tab.name])}</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
    </NativeTabsScope.Provider>
  );
}

export default function TabsLayout() {
  // Everyone has a 3D avatar: an account without one goes to the 3D creator first (required).
  useAvatarOnboardingRedirect();
  // Decided once per app start, after the saved settings are loaded (Settings → native iOS look).
  const native = useNativeUiResolved();
  if (native === null) return null;
  if (!native) return <JsTabs />;
  // If the native bar cannot be created (module missing in the app binary), fall back to our own bar instead of crashing.
  return (
    <NativeUiBoundary fallback={<JsTabs />} onError={disableNativeUi}>
      <SystemTabs />
    </NativeUiBoundary>
  );
}

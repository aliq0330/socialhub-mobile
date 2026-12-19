import { Tabs } from 'expo-router/js-tabs';

import { AppTabBar, TAB_ITEMS } from '@/core/navigation';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useAvatarOnboardingRedirect } from '@/features';

export default function TabsLayout() {
  // Everyone has a 3D avatar: an account without one goes to the 3D creator first (required).
  useAvatarOnboardingRedirect();
  const t = useT();
  const { colors } = useTheme();
  return (
    <Tabs
      tabBar={(props) => <AppTabBar {...props} />}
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

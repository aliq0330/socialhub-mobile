import { Tabs } from 'expo-router/js-tabs';

import { AppTabBar, TAB_ITEMS } from '@/core/navigation';
import { useT } from '@/core/i18n';
import { useAvatarOnboardingRedirect } from '@/features';

export default function TabsLayout() {
  // Everyone has a 3D avatar: an account without one goes to the 3D creator first (required).
  useAvatarOnboardingRedirect();
  const t = useT();
  return (
    <Tabs tabBar={(props) => <AppTabBar {...props} />} screenOptions={{ headerShown: false }}>
      {TAB_ITEMS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title(t) }} />
      ))}
    </Tabs>
  );
}

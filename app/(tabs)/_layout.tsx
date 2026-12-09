import { Tabs } from 'expo-router/js-tabs';

import { AppTabBar, TAB_ITEMS } from '@/core/navigation';
import { useAvatarOnboardingRedirect } from '@/features';

export default function TabsLayout() {
  // First sign-up: offer the avatar creator once (skippable).
  useAvatarOnboardingRedirect();
  return (
    <Tabs tabBar={(props) => <AppTabBar {...props} />} screenOptions={{ headerShown: false }}>
      {TAB_ITEMS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title }} />
      ))}
    </Tabs>
  );
}

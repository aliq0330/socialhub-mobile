import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useContributions, useIsModuleAvailable } from '@/core/modules';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useCurrentUserStore } from '@/store/currentUserStore';
import { Avatar, Chip, EmptyState, GradientCover, Icon, Screen, Text, type IconName } from '@/shared/components';

const createStyles = (t: Theme) => ({
  hero: { borderRadius: t.radius.xl, overflow: 'hidden' as const },
  heroBody: { gap: t.spacing.sm },
  heroTop: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md },
  heroText: { flex: 1 },
  settingsButton: {
    width: t.layout.minTouchTarget,
    height: t.layout.minTouchTarget,
    borderRadius: t.radius.pill,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  actions: { flexDirection: 'row' as const, gap: t.spacing.sm },
});

function greeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 5) return 'Still up';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/** A shortcut that renders only while its module is available. */
function QuickAction({ moduleId, label, icon, href }: { moduleId: string; label: string; icon: IconName; href: string }) {
  const available = useIsModuleAvailable(moduleId);
  if (!available) return null;
  return <Chip label={label} icon={icon} onPress={() => router.push(href)} />;
}

export function HomeScreen() {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const user = useCurrentUserStore((s) => s.user);
  const sections = useContributions('homeSections');
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await queryClient.invalidateQueries();
    } finally {
      setRefreshing(false);
    }
  }, [queryClient]);

  return (
    <Screen safeTop refreshing={refreshing} onRefresh={() => void refresh()}>
      <View style={styles.hero}>
        <GradientCover color={colors.primary} icon="sparkles" height={132}>
          <View style={styles.heroBody}>
            <View style={styles.heroTop}>
              <Avatar name={user?.displayName ?? '?'} size={44} uri={user?.avatarUrl} />
              <View style={styles.heroText}>
                <Text variant="caption" style={{ color: colors.onAccent }}>
                  {greeting()}{user ? ',' : ''}
                </Text>
                <Text variant="heading" style={{ color: colors.onAccent }} numberOfLines={1}>
                  {user?.firstName ?? 'Welcome'}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open settings"
                onPress={() => router.push(ROUTES.settings)}
                style={styles.settingsButton}
              >
                <Icon name="settings-outline" size={22} />
              </Pressable>
            </View>
            <Text variant="body" style={{ color: colors.onAccent }}>
              What do you feel like doing tonight?
            </Text>
          </View>
        </GradientCover>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -16, flexGrow: 0, marginTop: -8 }}
        contentContainerStyle={[styles.actions, { paddingHorizontal: 16 }]}
      >
        <QuickAction moduleId="venues" label="Virtual places" icon="business" href={ROUTES.venues} />
        <QuickAction moduleId="voice" label="Join a room" icon="mic" href={ROUTES.voiceRooms} />
        <QuickAction moduleId="games" label="Play a game" icon="game-controller" href={ROUTES.games} />
        <QuickAction moduleId="events" label="Browse events" icon="calendar" href={ROUTES.events} />
        <QuickAction moduleId="communities" label="Communities" icon="people-circle" href={ROUTES.communities} />
      </ScrollView>

      {sections.length === 0 ? (
        <EmptyState
          icon="apps-outline"
          title="Nothing to show"
          description="All content modules are turned off. Enable some in Settings."
          actionLabel="Open settings"
          onAction={() => router.push(ROUTES.settings)}
        />
      ) : (
        sections.map(({ id, component: Section }) => <Section key={id} />)
      )}
    </Screen>
  );
}

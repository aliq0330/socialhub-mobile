import { router, type Href } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { IconBox, IconButton, Text, type IconName } from '@/shared/components';

const createStyles = (t: Theme) => ({
  scrim: { flex: 1, justifyContent: 'flex-end' as const, backgroundColor: t.colors.overlay },
  sheet: { minHeight: 520, maxHeight: '90%' as const, borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: t.colors.background, paddingHorizontal: 16, paddingTop: 10, gap: 12 },
  handle: { alignSelf: 'center' as const, width: 40, height: 5, borderRadius: 3, backgroundColor: t.colors.border },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '800' as const, letterSpacing: -1 },
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 10 },
  tile: { height: 120, padding: 14, borderRadius: 24, backgroundColor: t.colors.surface, justifyContent: 'space-between' as const },
  tileTitle: { fontSize: 14, fontWeight: '700' as const },
  tileText: { fontSize: 11, lineHeight: 15 },
});

interface Action {
  id: string;
  on: boolean;
  icon: IconName;
  title: string;
  subtitle: string;
  href: string;
}

/** The sheet behind the + on Home: everything that can be started right now. */
export function CreateScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const world = useIsModuleAvailable('world');
  const games = useIsModuleAvailable('games');
  const events = useIsModuleAvailable('events');
  const chat = useIsModuleAvailable('chat');
  const communities = useIsModuleAvailable('communities');
  const close = () => (router.canGoBack() ? router.back() : router.replace(ROUTES.home));

  // The order and the colour of each tile follow the design.
  const actions: Array<Action & { color: string }> = [
    { id: 'post', on: true, icon: 'pen', color: colors.accents[0], title: t('create.screen.postTitle'), subtitle: t('create.screen.postText'), href: ROUTES.compose() },
    { id: 'room', on: world, icon: 'world', color: colors.accents[1], title: t('create.screen.roomTitle'), subtitle: t('create.screen.roomText'), href: ROUTES.world },
    { id: 'event', on: events, icon: 'calendar', color: colors.accents[2], title: t('create.screen.eventTitle'), subtitle: t('create.screen.eventText'), href: ROUTES.eventNew },
    { id: 'game', on: games, icon: 'play', color: colors.accents[4], title: t('create.screen.gameTitle'), subtitle: t('create.screen.gameText'), href: ROUTES.games },
    { id: 'group', on: chat, icon: 'people', color: colors.accents[3], title: t('create.screen.groupTitle'), subtitle: t('create.screen.groupText'), href: ROUTES.chatNewGroup },
    { id: 'community', on: communities, icon: 'globe', color: colors.accents[5], title: t('create.screen.communityTitle'), subtitle: t('create.screen.communityText'), href: ROUTES.communityNew },
  ];
  const shown = actions.filter((a) => a.on);
  const rows: (typeof shown)[] = [];
  for (let i = 0; i < shown.length; i += 2) rows.push(shown.slice(i, i + 2));

  return (
    <Pressable style={styles.scrim} onPress={close} accessibilityLabel={t('common.shared.close')}>
      <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]} onPress={() => undefined} accessible={false}>
        <View style={styles.handle} />
        <View style={styles.head}>
          <Text variant="title" accessibilityRole="header" style={styles.title}>
            {t('create.screen.heading')}
          </Text>
          <IconButton icon="close" label={t('common.shared.close')} onPress={close} />
        </View>
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 10 }} showsVerticalScrollIndicator={false}>
          {rows.map((row) => (
            <View key={row[0]!.id} style={styles.grid}>
              {row.map((a) => (
                <Pressable
                  key={a.id}
                  accessibilityRole="button"
                  accessibilityLabel={a.title}
                  onPress={() => (a.id === 'game' ? router.dismissTo(ROUTES.games) : router.replace(a.href as Href))}
                  style={({ pressed }) => [styles.tile, { flex: 1, opacity: pressed ? 0.85 : 1 }]}
                >
                  <IconBox icon={a.icon} color={a.color} />
                  <View>
                    <Text variant="bodyStrong" numberOfLines={1} style={styles.tileTitle}>
                      {a.title}
                    </Text>
                    <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.tileText}>
                      {a.subtitle}
                    </Text>
                  </View>
                </Pressable>
              ))}
              {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
            </View>
          ))}
        </ScrollView>
      </Pressable>
    </Pressable>
  );
}

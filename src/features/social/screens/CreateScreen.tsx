import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { useStyles, type Theme } from '@/core/theme';
import { Card, Icon, IconButton, Screen, Text, type IconName } from '@/shared/components';

const createStyles = (t: Theme) => ({
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 12 },
  cell: { width: '47.8%' as const },
  action: { height: 150, justifyContent: 'space-between' as const },
  glyph: {
    width: 44,
    height: 44,
    borderRadius: t.radius.button,
    backgroundColor: t.colors.primarySoft,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
});

interface Action {
  id: string;
  moduleId: string;
  icon: IconName;
  title: string;
  subtitle: string;
  href: string;
}

/** The page behind the + on Home: everything that can be started right now. */
export function CreateScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const venues = useIsModuleAvailable('world');
  const games = useIsModuleAvailable('games');
  const events = useIsModuleAvailable('events');
  const chat = useIsModuleAvailable('chat');

  const actions: Action[] = [
    { id: 'post', moduleId: 'social', icon: 'pen', title: t('create.createScreen.textPost'), subtitle: t('create.createScreen.shareThoughtFollowers'), href: ROUTES.compose() },
    { id: 'photo', moduleId: 'social', icon: 'image', title: t('create.createScreen.photo'), subtitle: t('create.createScreen.uploadPhotosLibrary'), href: ROUTES.compose({ pick: 'photo' }) },
    { id: 'video', moduleId: 'social', icon: 'video', title: t('common.shared.video'), subtitle: t('create.createScreen.recordUploadShortClip'), href: ROUTES.compose({ pick: 'video' }) },
    { id: 'room', moduleId: 'world', icon: 'cube', title: t('create.screen.roomTitle'), subtitle: t('create.screen.roomText'), href: ROUTES.world },
    { id: 'game', moduleId: 'games', icon: 'gamepad', title: t('create.screen.gameTitle'), subtitle: t('create.screen.gameText'), href: ROUTES.games },
    { id: 'event', moduleId: 'events', icon: 'calendar', title: t('create.screen.eventTitle'), subtitle: t('create.screen.eventText'), href: ROUTES.eventNew },
    { id: 'group', moduleId: 'chat', icon: 'messages', title: t('create.screen.groupTitle'), subtitle: t('create.screen.groupText'), href: ROUTES.chatNewGroup },
  ];
  const on: Record<string, boolean> = { social: true, world: venues, games, events, chat };

  return (
    <Screen safeTop>
      <View style={{ marginLeft: -8, marginTop: -8, marginBottom: -12 }}>
        <IconButton icon="close" variant="ghost" label={t('common.shared.close')} onPress={() => (router.canGoBack() ? router.back() : router.replace(ROUTES.home))} />
      </View>
      <View style={{ gap: 6 }}>
        <Text variant="title" accessibilityRole="header">
          {t('create.screen.heading')}
        </Text>
        <Text variant="body" tone="secondary">
          {t('create.screen.subheading')}
        </Text>
      </View>

      <View style={styles.grid}>
        {actions
          .filter((a) => on[a.moduleId])
          .map((a) => (
            <View key={a.id} style={styles.cell}>
              <Card onPress={() => router.replace(a.href)} accessibilityLabel={a.title}>
                <View style={styles.action}>
                  <View style={styles.glyph}>
                    <Icon name={a.icon} size={22} tone="accent" />
                  </View>
                  <View style={{ gap: 2 }}>
                    <Text variant="bodyStrong">{a.title}</Text>
                    <Text variant="caption" tone="secondary" numberOfLines={2}>
                      {a.subtitle}
                    </Text>
                  </View>
                </View>
              </Card>
            </View>
          ))}
      </View>
    </Screen>
  );
}

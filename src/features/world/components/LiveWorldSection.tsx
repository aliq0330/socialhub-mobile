import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { AvatarFigure, Badge, Button, Stage, Text } from '@/shared/components';

import { useWorldContext } from '../hooks';

const createStyles = (t: Theme) => ({
  card: { height: 208, borderRadius: 24, borderWidth: 1, borderColor: t.colors.border },
  copy: { position: 'absolute' as const, left: 18, top: 18, bottom: 18, width: 168, justifyContent: 'space-between' as const },
  text: { gap: 4 },
});

/** Home contribution: the way into the realtime world (stage with the two avatars, what is going on, one button). */
export function LiveWorldSection() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { live } = useWorldContext();
  const open = () => router.push(ROUTES.world);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('multiplayer.liveWorldSection.openVirtualWorld')} onPress={open}>
      <Stage radius={24} style={styles.card}>
        <AvatarFigure sex="female" height={300} style={{ position: 'absolute', right: 44, bottom: -140 }} />
        <AvatarFigure sex="male" height={350} style={{ position: 'absolute', right: -48, bottom: -160 }} />
        <View style={styles.copy}>
          {live ? <Badge label={t('home.hero.live')} tone="live" dot /> : <Badge label={t('home.hero.demo')} />}
          <View style={styles.text}>
            <Text variant="heading">{t('common.shared.virtualWorld')}</Text>
            <Text variant="caption" tone="secondary" numberOfLines={3}>
              {t('multiplayer.liveWorldSection.walkAroundSharedPlacesOther')}
            </Text>
            <View style={{ alignSelf: 'flex-start', marginTop: 8 }}>
              <Button label={t('home.hero.enter')} compact onPress={open} />
            </View>
          </View>
        </View>
      </Stage>
    </Pressable>
  );
}

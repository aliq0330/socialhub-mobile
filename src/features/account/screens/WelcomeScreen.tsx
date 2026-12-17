import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LANGUAGE_NAMES, SUPPORTED_LANGUAGES, useLanguage, useLanguageStore, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { AvatarFigure, Button, Chip, Notice, Stage, Text } from '@/shared/components';

import { useAuthState } from '../hooks/useAuth';
import { authController } from '../services';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  stage: { flex: 1, overflow: 'hidden' as const },
  top: { position: 'absolute' as const, left: 20, right: 20, flexDirection: 'row' as const, alignItems: 'center' as const },
  shadow: { position: 'absolute' as const, left: 60, right: 60, bottom: 28, height: 30, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.26)' },
  sheet: { paddingTop: 26, paddingHorizontal: 24, gap: 22, backgroundColor: t.colors.background },
  titles: { gap: 10 },
  actions: { gap: 10 },
});

/** First screen for signed-out users: both avatars on the stage, the promise, three actions. Says so when no backend is configured. */
export function WelcomeScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const language = useLanguage();
  const chooseLanguage = useLanguageStore((s) => s.choose);
  useAuthState();
  const configured = authController.isBackendConfigured;
  const [stageHeight, setStageHeight] = useState(500);
  // The two figures keep the mockup's size when the stage is tall enough and shrink so the feet stay in view when it is not.
  const female = Math.max(180, Math.min(420, stageHeight - 120));
  const male = Math.max(190, Math.min(450, stageHeight - 100));
  const nextLanguage = SUPPORTED_LANGUAGES.find((code) => code !== language) ?? language;

  return (
    <View style={styles.root}>
      <View style={styles.stage} onLayout={(e) => setStageHeight(e.nativeEvent.layout.height)}>
        <Stage style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
        <View style={styles.shadow} />
        <AvatarFigure sex="female" height={female} style={{ position: 'absolute', left: -22, bottom: 36 }} />
        <AvatarFigure sex="male" height={male} style={{ position: 'absolute', right: -30, bottom: 28 }} />
        <View style={[styles.top, { top: insets.top + 14 }]}>
          <Text variant="subheading" style={{ flex: 1, fontWeight: '700', letterSpacing: -0.3 }}>{t('auth.welcomeScreen.brand')}</Text>
          <Chip label={LANGUAGE_NAMES[language]} onPress={() => chooseLanguage(nextLanguage)} />
        </View>
      </View>
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}>
        <View style={styles.titles}>
          <Text variant="display" accessibilityRole="header">{t('auth.welcomeScreen.headline')}</Text>
          <Text variant="body" tone="secondary">{t('auth.welcomeScreen.tagline')}</Text>
        </View>
        {!configured ? (
          <Notice tone="warning" message={t('auth.welcomeScreen.noBackendShort')} />
        ) : null}
        <View style={styles.actions}>
          <Button label={t('common.shared.createAccount')} fullWidth onPress={() => router.push('/sign-up')} disabled={!configured} />
          <Button label={t('common.shared.sign')} variant="secondary" fullWidth onPress={() => router.push('/login')} disabled={!configured} />
          {!configured ? (
            <Text variant="captionStrong" tone="secondary" accessibilityRole="link" onPress={() => authController.enterDemo()} style={{ alignSelf: 'center', padding: 10, color: colors.textSecondary }}>
              {t('auth.welcomeScreen.browseDemo')}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

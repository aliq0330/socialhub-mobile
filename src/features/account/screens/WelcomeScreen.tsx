import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LANGUAGE_NAMES, SUPPORTED_LANGUAGES, useLanguage, useLanguageStore, useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { ActionMenu, Button, Notice, Text } from '@/shared/components';

import { useAuthState } from '../hooks/useAuth';
import { authController } from '../services';

const HERO = require('../../../../assets/canli/f_concert.webp') as number;

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  hero: { position: 'absolute' as const, left: 0, right: 0, top: 0 },
  top: { position: 'absolute' as const, left: 16, right: 16, flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'flex-start' as const },
  brand: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 999, backgroundColor: t.colors.glassBar },
  language: { height: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center' as const, backgroundColor: t.colors.glassBar },
  bottom: { position: 'absolute' as const, left: 20, right: 20, gap: 10 },
  headline: { fontSize: 40, lineHeight: 44, letterSpacing: -2, marginBottom: 4 },
  tagline: { marginBottom: 8 },
});

/** First screen for signed-out users: the concert arena, the promise, three ways in. Says so when no backend is configured. */
export function WelcomeScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const language = useLanguage();
  const chooseLanguage = useLanguageStore((s) => s.choose);
  useAuthState();
  const configured = authController.isBackendConfigured;
  const [pickLanguage, setPickLanguage] = useState(false);
  // The design's proportions (a 560 px picture and a fade starting at 300 px on an 844 px tall screen).
  const heroHeight = Math.round((height * 560) / 844);
  const fadeTop = Math.round((height * 300) / 844);

  return (
    <View style={styles.root}>
      <Image source={HERO} resizeMode="cover" accessible accessibilityLabel={t('auth.welcomeScreen.heroAlt')} style={[styles.hero, { width: '100%', height: heroHeight }]} />
      <LinearGradient
        pointerEvents="none"
        colors={[withAlpha(colors.background, 0), colors.background]}
        style={{ position: 'absolute', left: 0, right: 0, top: fadeTop, height: heroHeight - fadeTop + 2 }}
      />
      <View style={[styles.top, { top: insets.top + 4 }]}>
        <View style={styles.brand}>
          <Text variant="bodyStrong" style={{ fontWeight: '800' }}>{t('auth.welcomeScreen.brand')}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('auth.welcomeScreen.changeLanguage')} onPress={() => setPickLanguage(true)} style={styles.language}>
          <Text variant="bodyStrong" style={{ fontSize: 13, fontWeight: '700' }}>{LANGUAGE_NAMES[language]}</Text>
        </Pressable>
      </View>
      <View style={[styles.bottom, { bottom: Math.max(insets.bottom, 28) }]}>
        <Text variant="display" accessibilityRole="header" style={styles.headline}>{t('auth.welcomeScreen.headline')}</Text>
        <Text variant="body" tone="secondary" style={styles.tagline}>{t('auth.welcomeScreen.tagline')}</Text>
        {!configured ? <Notice tone="warning" message={t('auth.welcomeScreen.noBackendShort')} /> : null}
        <Button label={t('common.shared.createAccount')} fullWidth onPress={() => router.push('/sign-up')} disabled={!configured} />
        <Button label={t('common.shared.sign')} variant="secondary" fullWidth onPress={() => router.push('/login')} disabled={!configured} />
        <Button label={t('auth.welcomeScreen.browseDemo')} variant="ghost" compact fullWidth onPress={() => authController.enterGuest()} />
      </View>
      <ActionMenu
        visible={pickLanguage}
        title={t('settings.language.title')}
        onClose={() => setPickLanguage(false)}
        actions={SUPPORTED_LANGUAGES.map((code) => ({ key: code, label: LANGUAGE_NAMES[code], selected: language === code, onPress: () => chooseLanguage(code) }))}
      />
    </View>
  );
}

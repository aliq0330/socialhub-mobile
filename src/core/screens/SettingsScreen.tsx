import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { LANGUAGE_NAMES, SUPPORTED_LANGUAGES, translate, useLanguage, useLanguageStore, useT } from '@/core/i18n';
import { useContributions } from '@/core/modules';
import { useGlass, type GlassIntensity, type GlassSetting } from '@/core/theme';
import { ActionMenu, ListGroup, ListRow, NavBar, Screen, SectionHeader, Segmented, Sheet, Text, Toggle } from '@/shared/components';
import { useSettingsStore, type ThemePreference } from '@/store/settingsStore';

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', get label() { return translate('settings.settingsScreen.system'); } },
  { value: 'light', get label() { return translate('settings.settingsScreen.light'); } },
  { value: 'dark', get label() { return translate('settings.settingsScreen.dark'); } },
];

const GLASS_OPTIONS: { value: GlassSetting; label: string }[] = [
  { value: 'auto', get label() { return translate('settings.settingsScreen.glassAuto'); } },
  { value: 'on', get label() { return translate('settings.settingsScreen.glassOn'); } },
  { value: 'off', get label() { return translate('settings.settingsScreen.glassOff'); } },
];
const GLASS_INTENSITY_OPTIONS: { value: GlassIntensity; label: string }[] = [
  { value: 'soft', get label() { return translate('settings.settingsScreen.glassSoft'); } },
  { value: 'regular', get label() { return translate('settings.settingsScreen.glassRegular'); } },
  { value: 'strong', get label() { return translate('settings.settingsScreen.glassStrong'); } },
];

/** The liquid glass choices (and, on iOS, the native bar and sheets), behind the "glass effect" row. */
function GlassSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useT();
  const glass = useGlass();
  const setting = useSettingsStore((s) => s.glassSetting);
  const setSetting = useSettingsStore((s) => s.setGlassSetting);
  const intensity = useSettingsStore((s) => s.glassIntensity);
  const setIntensity = useSettingsStore((s) => s.setGlassIntensity);
  const nativeUi = useSettingsStore((s) => s.nativeUi);
  const setNativeUi = useSettingsStore((s) => s.setNativeUi);
  return (
    <Sheet scroll visible={visible} title={t('settings.settingsScreen.glass')} onClose={onClose}>
      <View style={{ gap: 12 }}>
        <Segmented options={GLASS_OPTIONS} value={setting} onChange={setSetting} accessibilityLabel={t('settings.settingsScreen.glass')} />
        <Text variant="caption" tone="secondary">
          {glass.mode === 'native' ? t('settings.settingsScreen.glassNowNative') : glass.mode === 'blur' ? t('settings.settingsScreen.glassNowBlur') : t('settings.settingsScreen.glassNowFlat')}
        </Text>
        {glass.mode !== 'flat' ? (
          <>
            <Text variant="bodyStrong">{t('settings.settingsScreen.glassIntensity')}</Text>
            <Segmented options={GLASS_INTENSITY_OPTIONS} value={intensity} onChange={setIntensity} accessibilityLabel={t('settings.settingsScreen.glassIntensity')} />
          </>
        ) : null}
        <Text variant="caption" tone="muted">{t('settings.settingsScreen.glassHint')}</Text>
        {Platform.OS === 'ios' ? (
          <ListGroup>
            <ListRow
              title={t('settings.settingsScreen.nativeUi')}
              subtitle={t('settings.settingsScreen.nativeUiHint')}
              trailing={<Toggle value={nativeUi} onValueChange={setNativeUi} accessibilityLabel={t('settings.settingsScreen.nativeUi')} />}
            />
          </ListGroup>
        ) : null}
      </View>
    </Sheet>
  );
}

/**
 * Settings. Modules fill it through slots: `settingsHeader` (who I am), `settingsSections` (their own groups),
 * `settingsLinks` (rows of the privacy, safety and features list), `settingsStaff` and `settingsFooter`.
 * Rarely used things (modules, 3D quality, usage data, about) are on the Features screen.
 */
export function SettingsScreen() {
  const t = useT();
  const header = useContributions('settingsHeader');
  const sections = useContributions('settingsSections');
  const links = useContributions('settingsLinks');
  const staff = useContributions('settingsStaff');
  const footer = useContributions('settingsFooter');
  const themePreference = useSettingsStore((s) => s.themePreference);
  const setThemePreference = useSettingsStore((s) => s.setThemePreference);
  const glassSetting = useSettingsStore((s) => s.glassSetting);
  const language = useLanguage();
  const chooseLanguage = useLanguageStore((s) => s.choose);
  const [pickLanguage, setPickLanguage] = useState(false);
  const [glassOpen, setGlassOpen] = useState(false);

  return (
    <Screen safeTop gap={12}>
      <NavBar title={t('navigation.rootStack.settings')} />

      {header.map(({ id, component: Section }) => (
        <Section key={id} />
      ))}

      <SectionHeader flush title={t('settings.settingsScreen.appearance')} />
      <Segmented options={THEME_OPTIONS} value={themePreference} onChange={setThemePreference} accessibilityLabel={t('settings.settingsScreen.theme')} />
      <ListGroup>
        <ListRow icon="globe" title={t('settings.language.title')} subtitle={LANGUAGE_NAMES[language]} onPress={() => setPickLanguage(true)} />
        <ListRow icon="image" title={t('settings.settingsScreen.glass')} subtitle={GLASS_OPTIONS.find((o) => o.value === glassSetting)?.label} onPress={() => setGlassOpen(true)} />
      </ListGroup>

      {sections.map(({ id, component: Section }) => (
        <Section key={id} />
      ))}

      <ListGroup>
        {links.map(({ id, component: Row }) => (
          <Row key={id} />
        ))}
        <ListRow icon="cube" title={t('settings.settingsScreen.features')} subtitle={t('settings.settingsScreen.featuresHint')} onPress={() => router.push(ROUTES.features)} />
      </ListGroup>

      {staff.map(({ id, component: Section }) => (
        <Section key={id} />
      ))}
      {footer.map(({ id, component: Section }) => (
        <Section key={id} />
      ))}

      <GlassSheet visible={glassOpen} onClose={() => setGlassOpen(false)} />
      <ActionMenu
        visible={pickLanguage}
        title={t('settings.language.title')}
        onClose={() => setPickLanguage(false)}
        actions={SUPPORTED_LANGUAGES.map((code) => ({ key: code, label: LANGUAGE_NAMES[code], selected: language === code, onPress: () => chooseLanguage(code) }))}
      />
    </Screen>
  );
}

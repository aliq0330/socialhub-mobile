import Constants from 'expo-constants';
import { Alert, Switch, View } from 'react-native';

import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import {
  moduleRegistry,
  resetModulesToDefaults,
  setModuleEnabled,
  useContributions,
  useModuleStates,
  type ModuleState,
} from '@/core/modules';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Badge, Button, Card, Chip, Icon, ListItem, Screen, SectionHeader, Text, type IconName } from '@/shared/components';
import { useSettingsStore, type ThemePreference } from '@/store/settingsStore';

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: IconName }[] = [
  { value: 'dark', label: 'Dark', icon: 'moon' },
  { value: 'light', label: 'Light (preview)', icon: 'sunny' },
  { value: 'system', label: 'System', icon: 'phone-portrait-outline' },
];

const createStyles = (t: Theme) => ({
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  moduleRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md, paddingVertical: t.spacing.md },
  moduleBody: { flex: 1, gap: t.spacing.xs },
  badges: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.xs },
  divider: { height: 1, backgroundColor: t.colors.border },
  note: { marginBottom: t.spacing.md },
});

function nameOf(id: string): string {
  return moduleRegistry.getManifest(id)?.name ?? id;
}

function toggleModule(id: string, enabled: boolean): void {
  const result = setModuleEnabled(id, enabled);
  if (result.ok || result.blockedBy.length === 0 || result.blockedBy.includes(id)) {
    if (!result.ok) Alert.alert('Cannot change module', result.reason);
    return;
  }
  const names = result.blockedBy.map(nameOf).join(', ');
  Alert.alert(
    enabled ? `Enable ${nameOf(id)}?` : `Disable ${nameOf(id)}?`,
    enabled
      ? `It needs ${names}. Turn ${result.blockedBy.length > 1 ? 'those' : 'it'} on too?`
      : `${names} depend${result.blockedBy.length > 1 ? '' : 's'} on it. Turn ${result.blockedBy.length > 1 ? 'those' : 'it'} off too?`,
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: enabled ? 'Enable all' : 'Disable all',
        style: enabled ? 'default' : 'destructive',
        onPress: () => {
          const cascaded = setModuleEnabled(id, enabled, { cascade: true });
          if (!cascaded.ok) Alert.alert('Cannot change module', cascaded.reason);
        },
      },
    ],
  );
}

function ModuleRow({ state }: { state: ModuleState }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { manifest, enabled, available } = state;
  const planned = manifest.status === 'planned';
  const deps = manifest.dependencies.map(nameOf);

  return (
    <View style={styles.moduleRow}>
      <Icon name={manifest.icon as IconName} size={24} color={available ? colors.primary : colors.textMuted} />
      <View style={styles.moduleBody}>
        <Text variant="bodyStrong">{manifest.name}</Text>
        <Text variant="caption" tone="secondary">
          {manifest.description}
        </Text>
        <View style={styles.badges}>
          <Badge label={manifest.status.charAt(0).toUpperCase() + manifest.status.slice(1)} tone={planned ? 'neutral' : 'primary'} />
          {manifest.locked ? <Badge label="Core" icon="lock-closed" /> : null}
          {manifest.requires?.nativeBuild ? <Badge label="Needs dev build" tone="warning" /> : null}
          {manifest.requires?.backend ? <Badge label="Needs backend" tone="info" /> : null}
          {enabled && !available ? <Badge label="Missing dependency" tone="danger" /> : null}
        </View>
        {deps.length > 0 ? (
          <Text variant="caption" tone="muted">
            Requires: {deps.join(', ')}
          </Text>
        ) : null}
      </View>
      <Switch
        value={enabled}
        disabled={manifest.locked || planned}
        onValueChange={(value) => toggleModule(manifest.id, value)}
        trackColor={{ true: colors.primary, false: colors.surfaceSecondary }}
        accessibilityLabel={`${manifest.name} module`}
      />
    </View>
  );
}

export function SettingsScreen() {
  const styles = useStyles(createStyles);
  const modules = useModuleStates();
  const sections = useContributions('settingsSections');
  const themePreference = useSettingsStore((s) => s.themePreference);
  const setThemePreference = useSettingsStore((s) => s.setThemePreference);

  const backendLabel = isSupabaseConfigured
    ? 'Supabase configured'
    : supabaseConfig.configured === false && supabaseConfig.reason === 'secret-key-rejected'
      ? 'Secret key rejected'
      : 'Demo mode (no backend)';

  return (
    <Screen>
      {sections.map(({ id, component: Section }) => (
        <Section key={id} />
      ))}

      <View>
        <SectionHeader title="Appearance" />
        <View style={styles.chips}>
          {THEME_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              icon={option.icon}
              selected={themePreference === option.value}
              onPress={() => setThemePreference(option.value)}
            />
          ))}
        </View>
      </View>

      <View>
        <SectionHeader title="Modules" subtitle="Turn features on or off. Dependencies are enforced." />
        <Card>
          {modules.map((state, index) => (
            <View key={state.manifest.id}>
              {index > 0 ? <View style={styles.divider} /> : null}
              <ModuleRow state={state} />
            </View>
          ))}
        </Card>
        <View style={{ marginTop: 12 }}>
          <Button label="Reset modules to defaults" variant="ghost" compact onPress={resetModulesToDefaults} />
        </View>
      </View>

      <View>
        <SectionHeader title="About" />
        <Card>
          <ListItem title="Backend" subtitle={backendLabel} />
          <ListItem title="Version" subtitle={Constants.expoConfig?.version ?? 'unknown'} />
          <ListItem title="Data" subtitle="Content in this build is demo data stored in the app." />
        </Card>
      </View>
    </Screen>
  );
}

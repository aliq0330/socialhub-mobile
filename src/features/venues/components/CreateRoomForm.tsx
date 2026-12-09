import { useState } from 'react';
import { Switch, TextInput, View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Card, Chip, Icon, Text } from '@/shared/components';

import type { RoomConfigInput, SettingDefinition, SettingValue, VenueDefinition } from '../engine';
import { useT } from '@/core/i18n';

interface CreateRoomFormProps {
  definition: VenueDefinition;
  disabled?: boolean;
  /** Resolves to an error message, or null on success. */
  onCreate: (config: RoomConfigInput) => Promise<string | null>;
}

const createStyles = (t: Theme) => ({
  form: { gap: t.spacing.lg },
  field: { gap: t.spacing.sm },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: t.spacing.md },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  input: {
    minHeight: 44,
    paddingHorizontal: t.spacing.md,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: t.colors.border,
    color: t.colors.text,
    fontSize: 16,
  },
  stepper: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md },
});

function Stepper({ value, min, max, step, onChange }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.stepper}>
      <Button label="−" variant="secondary" compact disabled={value <= min} onPress={() => onChange(Math.max(min, value - step))} />
      <Text variant="subheading" style={{ minWidth: 44, textAlign: 'center' }}>
        {value}
      </Text>
      <Button label="+" variant="secondary" compact disabled={value >= max} onPress={() => onChange(Math.min(max, value + step))} />
    </View>
  );
}

/**
 * Generic room-creation form. Everything venue-specific (capacity range and
 * the settings fields) comes from the venue's own manifest, so each venue is
 * configured independently without any per-venue UI code.
 */
export function CreateRoomForm({ definition, disabled, onCreate }: CreateRoomFormProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [title, setTitle] = useState('');
  const [capacity, setCapacity] = useState(definition.capacity.default);
  const [values, setValues] = useState<Record<string, SettingValue>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valueOf = (s: SettingDefinition): SettingValue => values[s.key] ?? s.default;
  const set = (key: string, value: SettingValue) => setValues((prev) => ({ ...prev, [key]: value }));
  const step = Math.max(1, Math.round((definition.capacity.max - definition.capacity.min) / 20));

  const submit = async () => {
    setBusy(true);
    setError(null);
    setError(await onCreate({ title: title.trim() || undefined, capacity, settings: values }));
    setBusy(false);
  };

  return (
    <Card>
      <View style={styles.form}>
        <View style={styles.field}>
          <Text variant="captionStrong" tone="secondary">
            {t('common.shared.roomName')}</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={definition.name}
            placeholderTextColor={colors.textMuted}
            maxLength={60}
            style={styles.input}
            accessibilityLabel={t('common.shared.roomName')}
          />
        </View>

        <View style={styles.row}>
          <View>
            <Text variant="captionStrong" tone="secondary">
              {t('venues.createRoomForm.capacity')}</Text>
            <Text variant="caption" tone="muted">
              {definition.capacity.min} to {definition.capacity.max}
            </Text>
          </View>
          <Stepper value={capacity} min={definition.capacity.min} max={definition.capacity.max} step={step} onChange={setCapacity} />
        </View>

        {definition.settings.map((setting) => (
          <View key={setting.key} style={styles.field}>
            {setting.type === 'boolean' ? (
              <View style={styles.row}>
                <Text variant="bodyStrong" style={{ flex: 1 }}>
                  {setting.label}
                </Text>
                <Switch
                  value={Boolean(valueOf(setting))}
                  onValueChange={(v) => set(setting.key, v)}
                  trackColor={{ true: colors.primary, false: colors.surfaceSecondary }}
                  accessibilityLabel={setting.label}
                />
              </View>
            ) : (
              <>
                <Text variant="captionStrong" tone="secondary">
                  {setting.label}
                </Text>
                {setting.type === 'choice' ? (
                  <View style={styles.chips}>
                    {setting.options.map((option) => (
                      <Chip key={option} label={option} selected={valueOf(setting) === option} onPress={() => set(setting.key, option)} />
                    ))}
                  </View>
                ) : null}
                {setting.type === 'text' ? (
                  <TextInput
                    value={String(valueOf(setting))}
                    onChangeText={(v) => set(setting.key, v)}
                    maxLength={setting.maxLength}
                    placeholderTextColor={colors.textMuted}
                    style={styles.input}
                    accessibilityLabel={setting.label}
                  />
                ) : null}
                {setting.type === 'number' ? (
                  <Stepper value={Number(valueOf(setting))} min={setting.min} max={setting.max} step={1} onChange={(v) => set(setting.key, v)} />
                ) : null}
              </>
            )}
          </View>
        ))}

        {error ? (
          <View style={styles.row}>
            <Icon name="alert-circle" size={16} tone="danger" />
            <Text variant="caption" tone="danger" style={{ flex: 1 }} accessibilityRole="alert">
              {error}
            </Text>
          </View>
        ) : null}
        <Button label={t('venues.createRoomForm.createRoom')} icon="add-circle-outline" fullWidth loading={busy} disabled={disabled} onPress={() => void submit()} />
      </View>
    </Card>
  );
}

import { View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Chip, Text } from '@/shared/components';

import { shownSettings, type SettingField } from '../engine/catalog';
import { settingLabel, settingNote, settingValueLabel } from '../labels';

const createStyles = (t: Theme) => ({ field: { gap: t.spacing.xs }, chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.xs }, wrap: { gap: t.spacing.lg } });

function options(f: SettingField): (string | number)[] {
  if (f.kind === 'choice') return [...f.options];
  const out: number[] = [];
  for (let v = f.min; v <= f.max; v += f.step) out.push(v);
  return out;
}

/** The settings of one game as chips. Values are limited to what the server accepts (`_game_settings`). */
export function SettingsForm({ gameId, value, onChange, disabled, without }: { gameId: string; value: Record<string, string | number>; onChange: (next: Record<string, string | number>) => void; disabled?: boolean; /** Keys that mean nothing here. */ without?: readonly string[] }) {
  const styles = useStyles(createStyles);
  const fields = shownSettings(gameId, value).filter((f) => !without?.includes(f.key));
  return (
    <View style={styles.wrap}>
      {fields.map((f) => {
        const note = settingNote(f.key, value[f.key]!, gameId);
        return (
        <View key={f.key} style={styles.field}>
          <Text variant="captionStrong" tone="secondary">{settingLabel(f.key, gameId)}</Text>
          <View style={styles.chips}>
            {options(f).map((o) => (
              <Chip key={String(o)} label={settingValueLabel(f.key, o, gameId)} selected={value[f.key] === o} onPress={disabled ? undefined : () => onChange({ ...value, [f.key]: o })} />
            ))}
          </View>
          {note ? <Text variant="caption" tone="secondary">{note}</Text> : null}
        </View>
        );
      })}
    </View>
  );
}

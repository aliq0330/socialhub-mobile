import { View } from 'react-native';

import { useT, useTDynamic } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Chip, Text, Toggle } from '@/shared/components';

import { STEERINGS, STEER_SENSITIVITY, type SteerSensitivity } from '../engine/input';
import type { RacingPrefs } from '../store';

const createStyles = (t: Theme) => ({
  wrap: { gap: t.spacing.md },
  section: { gap: t.spacing.sm },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: t.spacing.md, minHeight: 44 },
});
const SENSITIVITIES = Object.keys(STEER_SENSITIVITY) as SteerSensitivity[];

/** How one drives on this phone: the wheel, the gas, what one hears and feels. Counts at once, also in the middle of a race. */
export function DriveOptions({ prefs, onChange }: { prefs: RacingPrefs; onChange(patch: Partial<RacingPrefs>): void }) {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const row = (label: string, value: boolean, set: (v: boolean) => void, note?: string) => (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text variant="body">{label}</Text>
        {note ? <Text variant="caption" tone="secondary">{note}</Text> : null}
      </View>
      <Toggle value={value} onValueChange={set} accessibilityLabel={label} />
    </View>
  );
  return (
    <View style={styles.wrap}>
      <View style={styles.section}>
        <Text variant="captionStrong" tone="secondary">{t('games.racing.drive.steering')}</Text>
        <View style={styles.chips}>
          {STEERINGS.map((s) => <Chip key={s} label={t(`games.racing.drive.steer_${s}`)} selected={prefs.steering === s} onPress={() => onChange({ steering: s })} />)}
        </View>
        <Text variant="caption" tone="secondary">{t(`games.racing.drive.steerNote_${prefs.steering}`)}</Text>
      </View>
      <View style={styles.section}>
        <Text variant="captionStrong" tone="secondary">{t('games.racing.pause.sensitivity')}</Text>
        <View style={styles.chips}>
          {SENSITIVITIES.map((s) => <Chip key={s} label={td(`games.racing.pause.sensitivityLevels.${s}`)} selected={prefs.sensitivity === s} onPress={() => onChange({ sensitivity: s })} />)}
        </View>
      </View>
      {row(t('games.racing.drive.autoGas'), prefs.autoGas, (autoGas) => onChange({ autoGas }), t('games.racing.drive.autoGasNote'))}
      {row(t('games.racing.sound.label'), prefs.sound, (sound) => onChange({ sound }))}
      {row(t('games.racing.drive.music'), prefs.music, (music) => onChange({ music }))}
      {row(t('games.racing.drive.haptics'), prefs.haptics, (haptics) => onChange({ haptics }))}
    </View>
  );
}

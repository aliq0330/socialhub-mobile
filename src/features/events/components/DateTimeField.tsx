import { ScrollView, View } from 'react-native';

import { formatDate, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Chip, Text } from '@/shared/components';

import { addDays, startOfDay } from '../engine/calendar';

const createStyles = (t: Theme) => ({
  box: { gap: t.spacing.sm },
  row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm, alignItems: 'center' as const },
});

const DAYS_AHEAD = 30;
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const MINUTES = [0, 15, 30, 45];

/**
 * Day, or hour and minute, as chips: no native date picker is needed, it works the same on Android, iOS and the web, and every
 * part is a plain 44 pt target. Works in the device's clock; the event's time zone is stored separately.
 */
export function DateTimeField({ part, value, onChange }: { part: 'date' | 'time'; value: Date; onChange: (next: Date) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const base = startOfDay(Date.now());
  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(base, i));
  // A value outside the window (editing an old event) stays selectable as its own first chip.
  const valueDay = startOfDay(value.getTime());
  const allDays = days.some((d) => startOfDay(d) === valueDay) ? days : [valueDay, ...days];

  const set = (patch: { day?: number; hour?: number; minute?: number }) => {
    const d = new Date(patch.day ?? value.getTime());
    onChange(new Date(d.getFullYear(), d.getMonth(), d.getDate(), patch.hour ?? value.getHours(), patch.minute ?? value.getMinutes()));
  };

  if (part === 'date') {
    return (
      <View style={styles.row}>
        {allDays.map((d) => (
          <Chip key={d} label={formatDate(d, 'weekday')} selected={startOfDay(d) === valueDay} onPress={() => set({ day: d })} />
        ))}
      </View>
    );
  }
  return (
    <View style={styles.box}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={{ flexGrow: 0 }}>
        {HOURS.map((h) => (
          <Chip key={h} label={String(h).padStart(2, '0')} selected={value.getHours() === h} onPress={() => set({ hour: h })} />
        ))}
      </ScrollView>
      <Text variant="caption" tone="secondary">
        {t('events.form.minute')}
      </Text>
      <View style={styles.row}>
        {MINUTES.map((m) => (
          <Chip key={m} label={String(m).padStart(2, '0')} selected={value.getMinutes() === m} onPress={() => set({ minute: m })} />
        ))}
      </View>
    </View>
  );
}

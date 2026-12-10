import { ScrollView, View } from 'react-native';

import { formatDate, formatTime, useT } from '@/core/i18n';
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
 * Day, hour and minute chips: no native date picker is needed, it works the same on Android, iOS and the web, and every part is
 * a plain 44 pt target. Works in the device's clock; the event's time zone is stored separately.
 */
export function DateTimeField({ label, value, onChange, minDay }: { label: string; value: Date; onChange: (next: Date) => void; minDay?: Date }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const base = startOfDay((minDay ?? new Date()).getTime());
  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(base, i));
  // A value outside the window (editing an old event) stays selectable as its own first chip.
  const valueDay = startOfDay(value.getTime());
  const allDays = days.some((d) => startOfDay(d) === valueDay) ? days : [valueDay, ...days];

  const set = (patch: { day?: number; hour?: number; minute?: number }) => {
    const d = new Date(patch.day ?? value.getTime());
    const next = new Date(d.getFullYear(), d.getMonth(), d.getDate(), patch.hour ?? value.getHours(), patch.minute ?? value.getMinutes());
    onChange(next);
  };

  return (
    <View style={styles.box} accessibilityLabel={label}>
      <Text variant="bodyStrong">{label}</Text>
      <Text variant="caption" tone="secondary" accessibilityLiveRegion="polite">
        {formatDate(value, 'long')} · {formatTime(value)}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {allDays.map((d) => (
          <Chip key={d} label={formatDate(d, 'weekday')} selected={startOfDay(d) === valueDay} onPress={() => set({ day: d })} />
        ))}
      </ScrollView>
      <Text variant="caption" tone="secondary">
        {t('events.form.hour')}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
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

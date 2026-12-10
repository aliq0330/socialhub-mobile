import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { formatDate, getActiveLanguage, INTL_LOCALES, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Card, Chip, Icon, Text } from '@/shared/components';

import { addDays, countsByDay, dayKey, groupByDay, monthGrid, startOfDay, weekDays } from '../engine/calendar';
import type { EventItem } from '../engine/types';

import { EventCard } from './EventCard';

type Mode = 'month' | 'week';

const createStyles = (t: Theme) => ({
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const },
  arrow: { minWidth: 44, minHeight: 44, alignItems: 'center' as const, justifyContent: 'center' as const },
  modes: { flexDirection: 'row' as const, gap: t.spacing.sm },
  week: { flexDirection: 'row' as const },
  cell: { flex: 1, minHeight: 44, alignItems: 'center' as const, justifyContent: 'center' as const, borderRadius: t.radius.md, gap: 2 },
  selected: { backgroundColor: t.colors.primary },
  today: { borderWidth: 1, borderColor: t.colors.primary },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: t.colors.primary },
  dotOnSelected: { backgroundColor: t.colors.onPrimary },
  list: { gap: t.spacing.md },
});

/** Month / week agenda of the loaded events: pick a day, see what starts that day. Times are shown in the viewer's own time zone. */
export function AgendaView({ events }: { events: readonly EventItem[] }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [mode, setMode] = useState<Mode>('month');
  const [anchor, setAnchor] = useState(() => Date.now());
  const [selected, setSelected] = useState(() => dayKey(Date.now()));
  const counts = useMemo(() => countsByDay(events), [events]);
  const todayKey = dayKey(Date.now());
  const locale = INTL_LOCALES[getActiveLanguage()];

  const date = new Date(anchor);
  const weeks = mode === 'month' ? monthGrid(date.getFullYear(), date.getMonth(), 1) : [weekDays(anchor, 1)];
  const weekdayNames = useMemo(() => {
    const monday = weekDays(Date.now(), 1);
    return monday.map((c) => new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(new Date(c.at)));
  }, [locale]);

  const step = (dir: -1 | 1) => {
    const next = mode === 'month' ? new Date(date.getFullYear(), date.getMonth() + dir, 1, 12).getTime() : addDays(anchor, 7 * dir);
    setAnchor(next);
    setSelected(dayKey(next));
  };

  const title = mode === 'month' ? formatDate(anchor, 'monthYear') : `${formatDate(weeks[0]![0]!.at, 'weekday')} – ${formatDate(weeks[0]![6]!.at, 'weekday')}`;
  const dayEvents = groupByDay(events).find((g) => g.key === selected)?.events ?? [];

  return (
    <View style={styles.list}>
      <Card>
        <View style={{ gap: 12 }}>
          <View style={styles.head}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('events.agenda.previous')} onPress={() => step(-1)} style={styles.arrow}>
              <Icon name="chevron-back" />
            </Pressable>
            <Text variant="subheading" accessibilityLiveRegion="polite">
              {title}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('events.agenda.next')} onPress={() => step(1)} style={styles.arrow}>
              <Icon name="chevron-forward" />
            </Pressable>
          </View>
          <View style={styles.modes}>
            <Chip label={t('events.agenda.month')} selected={mode === 'month'} onPress={() => setMode('month')} />
            <Chip label={t('events.agenda.week')} selected={mode === 'week'} onPress={() => setMode('week')} />
            <Chip label={t('events.agenda.today')} onPress={() => { setAnchor(Date.now()); setSelected(todayKey); }} />
          </View>
          <View style={styles.week}>
            {weekdayNames.map((n, i) => (
              <Text key={i} variant="caption" tone="secondary" style={{ flex: 1, textAlign: 'center' }}>
                {n}
              </Text>
            ))}
          </View>
          {weeks.map((week) => (
            <View key={week[0]!.key} style={styles.week}>
              {week.map((cell) => {
                const n = counts.get(cell.key) ?? 0;
                const isSelected = cell.key === selected;
                return (
                  <Pressable
                    key={cell.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`${formatDate(cell.at, 'long')}${n > 0 ? `, ${t('events.agenda.eventCount', { count: n })}` : ''}`}
                    onPress={() => setSelected(cell.key)}
                    style={[styles.cell, isSelected && styles.selected, cell.key === todayKey && !isSelected && styles.today]}
                  >
                    <Text variant="body" tone={isSelected ? 'onPrimary' : cell.inMonth ? 'primary' : 'secondary'}>
                      {cell.day}
                    </Text>
                    {n > 0 ? <View style={[styles.dot, isSelected && styles.dotOnSelected]} /> : <View style={{ height: 6 }} />}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </Card>
      <Text variant="subheading">{formatDate(startOfDay(Date.parse(`${selected}T12:00:00`)), 'long')}</Text>
      {dayEvents.length === 0 ? (
        <Text variant="body" tone="secondary">
          {t('events.agenda.nothingThatDay')}
        </Text>
      ) : (
        dayEvents.map((e) => <EventCard key={e.id} event={e} fullWidth />)
      )}
    </View>
  );
}

import { formatDate, translate } from '@/core/i18n';

const DAY = 86_400_000;

/** "Today", "Yesterday", the weekday within a week, else the day and month. */
export function dayLabel(iso: string, now = new Date()): string {
  const then = new Date(iso);
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(then.toDateString()).getTime()) / DAY);
  if (days <= 0) return translate('rewards.day.today');
  if (days === 1) return translate('rewards.day.yesterday');
  return formatDate(then, days < 7 ? 'weekdayLong' : 'dayMonth');
}

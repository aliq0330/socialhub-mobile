import { formatCompactNumber, formatDate, formatRelative, formatTime } from '../../core/i18n/format.ts';
import { translate } from '../../core/i18n/translate.ts';

/** 1200 -> "1.2K" (English) / "1,2 B" (Turkish): locale-aware compact number. */
export function formatCount(value: number): string {
  if (value < 1_000) return formatCompactNumber(value);
  return formatCompactNumber(value);
}

/** Hours from now -> a stable ISO string. Used by mock data so it never looks stale. */
export function hoursFromNow(hours: number): string {
  return new Date(Date.now() + hours * 3_600_000).toISOString();
}

/** "Today · 8:30 PM" / "Bugün · 20:30" in the viewer's time zone. */
export function formatEventTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  const tomorrow = new Date(now.getTime() + 86_400_000).toDateString() === date.toDateString();
  const time = formatTime(date);
  if (sameDay) return `${translate('common.time.today')} · ${time}`;
  if (tomorrow) return `${translate('common.time.tomorrow')} · ${time}`;
  return `${formatDate(date, 'weekday')} · ${time}`;
}

/** "5 min. ago" / "5 dk. önce". */
export function formatRelativeTime(iso: string): string {
  return formatRelative(iso);
}

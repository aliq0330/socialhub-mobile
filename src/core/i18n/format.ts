import { INTL_LOCALES, type Language } from './languages.ts';
import { getActiveLanguage, translateIn } from './translate.ts';

/**
 * Locale-aware formatting. Dates and numbers are never built from translated words; they go through `Intl`.
 * All functions default to the active language and the device time zone (event times are stored as UTC ISO strings and shown
 * in the viewer's own time zone).
 */
function locale(language?: Language): string {
  return INTL_LOCALES[language ?? getActiveLanguage()];
}

export type DateStyle = 'short' | 'medium' | 'long' | 'weekday' | 'monthYear' | 'dayNumber' | 'monthShort' | 'weekdayShort' | 'weekdayLong' | 'dayMonthWeekday' | 'dayMonth';

const DATE_OPTIONS: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  short: { day: 'numeric', month: 'numeric', year: 'numeric' },
  medium: { day: 'numeric', month: 'short', year: 'numeric' },
  long: { day: 'numeric', month: 'long', year: 'numeric' },
  weekday: { weekday: 'short', month: 'short', day: 'numeric' },
  monthYear: { month: 'long', year: 'numeric' },
  dayNumber: { day: 'numeric' },
  monthShort: { month: 'short' },
  weekdayShort: { weekday: 'short' },
  weekdayLong: { weekday: 'long' },
  dayMonthWeekday: { day: 'numeric', month: 'long', weekday: 'long' },
  dayMonth: { day: 'numeric', month: 'long' },
};

export function formatDate(value: Date | string | number, style: DateStyle = 'long', language?: Language, timeZone?: string): string {
  const lang = language ?? getActiveLanguage();
  // Turkish writes a two-digit day in the long form ("09 Aralık 2026"); English does not ("December 9, 2026").
  const options: Intl.DateTimeFormatOptions = style === 'long' && lang === 'tr' ? { ...DATE_OPTIONS.long, day: '2-digit' } : DATE_OPTIONS[style];
  return new Intl.DateTimeFormat(locale(lang), { ...options, ...(timeZone ? { timeZone } : {}) }).format(new Date(value));
}

export function formatTime(value: Date | string | number, language?: Language, timeZone?: string): string {
  // Turkish writes the clock with two digits (09:00); some engines drop the leading zero for `numeric`
  const hour = (language ?? getActiveLanguage()) === 'tr' ? '2-digit' : 'numeric';
  return new Intl.DateTimeFormat(locale(language), { hour, minute: '2-digit', ...(timeZone ? { timeZone } : {}) }).format(new Date(value));
}

/** "Today", "Yesterday", the weekday within a week, else the day and month. */
export function formatDayLabel(value: string | number | Date, now: Date = new Date(), language?: Language): string {
  const lang = language ?? getActiveLanguage();
  const then = new Date(value);
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(then.toDateString()).getTime()) / 86_400_000);
  if (days <= 0) return translateIn(lang, 'common.time.today');
  if (days === 1) return translateIn(lang, 'common.time.yesterday');
  return formatDate(then, days < 7 ? 'weekdayLong' : 'dayMonth', lang);
}

export function formatDateTime(value: Date | string | number, language?: Language, timeZone?: string): string {
  return `${formatDate(value, 'medium', language, timeZone)}, ${formatTime(value, language, timeZone)}`;
}

/** The short line under a venue picture: when (the time today, the weekday within a week, else the day) and what; when comes first, so a long title never hides it. */
export function eventWhen(title: string, startsAt: Date | string, now = new Date(), language?: Language): string {
  const start = new Date(startsAt);
  if (start.toDateString() === now.toDateString()) return `${formatTime(start, language)} · ${title}`;
  return `${formatDate(start, start.getTime() - now.getTime() < 7 * 86_400_000 ? 'weekdayLong' : 'dayMonth', language)} · ${title}`;
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions, language?: Language): string {
  return new Intl.NumberFormat(locale(language), options).format(value);
}

/** Compact suffixes per language (CLDR short forms): thousand, million, billion. */
const COMPACT: Record<Language, readonly [string, string, string]> = {
  en: ['K', 'M', 'B'], tr: [' B', ' Mn', ' Mr'], es: [' mil', ' M', ' mil M'], pt: [' mil', ' mi', ' bi'], id: [' rb', ' jt', ' M'],
  fr: ['\u00a0k', '\u00a0M', '\u00a0Md'], ru: ['\u00a0тыс.', '\u00a0млн', '\u00a0млрд'], ar: ['\u00a0ألف', '\u00a0مليون', '\u00a0مليار'], hi: ['\u00a0हज़ार', '\u00a0मि॰', '\u00a0अ॰'], vi: ['\u00a0N', '\u00a0Tr', '\u00a0T'], th: ['K', 'M', 'B'],
};

/**
 * 1200 -> "1.2K" / "1,2 B". Written by hand instead of `notation: 'compact'` so the result is the same on every JS engine.
 * Small numbers are plain.
 */
export function formatCompactNumber(value: number, language?: Language): string {
  const lang = language ?? getActiveLanguage();
  const abs = Math.abs(value);
  const fmt = (n: number) => formatNumber(n, { maximumFractionDigits: 1 }, lang);
  if (abs < 1_000) return fmt(value);
  const [k, m, b] = COMPACT[lang];
  if (abs < 1_000_000) return fmt(value / 1_000) + k;
  if (abs < 1_000_000_000) return fmt(value / 1_000_000) + m;
  return fmt(value / 1_000_000_000) + b;
}

export function formatPercent(fraction: number, language?: Language): string {
  return new Intl.NumberFormat(locale(language), { style: 'percent', maximumFractionDigits: 0 }).format(fraction);
}

/**
 * "3 min. ago" / "3 dk. önce" (day granularity for older values). Built from translated phrases, not `Intl.RelativeTimeFormat`,
 * which the Hermes engine does not ship everywhere.
 */
export function formatRelative(iso: string | number | Date, now: number = Date.now(), language?: Language): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const abs = Math.abs(seconds);
  const past = seconds <= 0;
  const lang = language ?? getActiveLanguage();
  if (abs < 45) return translateIn(lang, 'common.time.justNow');
  const [unit, count] = abs < 3600 ? (['minutes', Math.round(abs / 60)] as const) : abs < 86_400 ? (['hours', Math.round(abs / 3600)] as const) : abs < 60 * 86_400 ? (['days', Math.round(abs / 86_400)] as const) : (['months', Math.round(abs / (30.44 * 86_400))] as const);
  return translateIn(lang, `common.time.${past ? 'ago' : 'in'}.${unit}`, { count });
}

/**
 * The short age used in lists: "Just now", "12 min", "3 h", "Yesterday", then the weekday name, then the date. Days are
 * counted by the calendar in the viewer's time zone, not by 24-hour blocks.
 */
export function formatAge(iso: string | number | Date, now: number = Date.now(), language?: Language): string {
  const lang = language ?? getActiveLanguage();
  const then = new Date(iso);
  const seconds = Math.max(0, Math.round((now - then.getTime()) / 1000));
  if (seconds < 45) return translateIn(lang, 'common.time.justNow');
  if (seconds < 3600) return translateIn(lang, 'common.time.short.minutes', { count: Math.max(1, Math.round(seconds / 60)) });
  const dayOf = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((dayOf(new Date(now)) - dayOf(then)) / 86_400_000);
  if (days === 0) return translateIn(lang, 'common.time.short.hours', { count: Math.max(1, Math.floor(seconds / 3600)) });
  if (days === 1) return translateIn(lang, 'common.time.yesterday');
  if (days < 7) return formatDate(then, 'weekdayLong', lang);
  return formatDate(then, 'medium', lang);
}

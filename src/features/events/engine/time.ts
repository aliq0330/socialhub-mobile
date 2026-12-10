/** Time zone helpers. Events are stored as an instant plus the zone the host meant; each viewer sees their own clock first. */

export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function isValidTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** "20:30" in `zone` (24 h; `locale` only decides digits and separators). Falls back to the UTC clock for an unknown zone. */
export function clockInZone(iso: string, zone: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const timeZone = isValidTimeZone(zone) ? zone : 'UTC';
  try {
    return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(date);
  } catch {
    return date.toISOString().slice(11, 16);
  }
}

/** True when the event's own zone and the viewer's zone show a different clock time at that instant. */
export function clockDiffers(iso: string, eventZone: string, viewerZone: string, locale: string): boolean {
  return clockInZone(iso, eventZone, locale) !== clockInZone(iso, viewerZone, locale);
}

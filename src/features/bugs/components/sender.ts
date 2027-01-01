import type { BugRow, Person } from '../engine/types';

export const senderName = (p: Person | null): string => (p ? p.displayName || (p.username ? `@${p.username}` : p.id.slice(0, 8)) : '—');
/** Height by width of the phone's screen, which is the picture's shape. */
export function ratioOf({ info: { phone } }: BugRow): number {
  const r = phone.width && phone.height ? phone.height / phone.width : 2;
  return Math.max(0.35, Math.min(2.6, r));
}

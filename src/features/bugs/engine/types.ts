/** Reasons, states and the facts of a bug report. Pure. */
export const REASONS = ['frozen', 'button', 'picture', 'text', 'sound', 'connection', 'slow', 'other'] as const;
export type BugReason = (typeof REASONS)[number];
export const STATUSES = ['new', 'looking', 'fixed'] as const;
export type BugStatus = (typeof STATUSES)[number];
export const MOST_NOTE = 500;

/** What the phone says about itself and the moment. `null` = it could not be read ("Unknown" on the page). */
export interface BugInfo {
  at: string;
  page: { route: string; before: string | null; seconds: number | null; kind: 'game' | 'venue' | null; id: string | null; room: string | null; people: number | null; state: string | null };
  picture: { fps: number | null; average: number | null; lowest: number | null; stops: number | null; level: string | null };
  phone: { model: string | null; system: string | null; chip: string | null; memoryMb: number | null; freeMb: number | null; width: number | null; height: number | null; scale: number | null };
  battery: { level: number | null; charging: boolean | null; saving: boolean | null };
  net: { type: 'wifi' | 'mobile' | 'none' | 'other' | null; ping: number | null; online: boolean | null };
  app: { version: string | null; update: string | null; updatedAt: string | null; language: string | null; theme: 'dark' | 'light' | null; text: number | null };
  steps: { at: number; kind: string; text: string | null; of: string | null }[];
}

export interface Person { id: string; username: string | null; displayName: string | null; avatarUrl: string | null }
export interface BugRow {
  id: string;
  reason: BugReason;
  note: string | null;
  status: BugStatus;
  createdAt: string;
  reporter: Person | null;
  image: string | null;
  marks: import('./marks.ts').Mark[];
  info: BugInfo;
}
export interface BugPage { items: BugRow[]; counts: Record<BugStatus, number> }

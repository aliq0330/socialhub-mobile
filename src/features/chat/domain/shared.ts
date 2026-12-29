import type { ChatMessage } from '../types/index.ts';
import { splitMentions } from './mentions.ts';
import { roomInviteIn } from './roomInvite.ts';

/** How many the server is asked for at a time; a full page means there may be more. */
export const SHARED_PAGE = 30;

export interface SharedLink {
  key: string;
  url: string;
  /** "youtube.com" */
  host: string;
  /** What was written around the address, if anything. */
  note: string | null;
  sender: string | null;
  at: string;
}

const hostOf = (url: string) => (/^https?:\/\/(?:[^/?#@]*@)?([^/?#:]+)/i.exec(url)?.[1] ?? url).replace(/^www\./i, '').toLowerCase();

/** Every web address of these messages, one line each. Links into the app itself (an invitation to a room) are cards in the chat, not links. */
export function linksOf(messages: readonly ChatMessage[]): SharedLink[] {
  return messages.flatMap((m) => {
    if (m.deletedAt || !m.content || roomInviteIn(m.content)) return [];
    const parts = splitMentions(m.content);
    const note = parts.filter((p) => !p.url && !p.app).map((p) => p.text).join(' ').replace(/\s+/g, ' ').trim();
    return parts.filter((p) => p.url).map((p, i) => ({ key: `${m.id}:${i}`, url: p.url!, host: hostOf(p.url!), note: note || null, sender: m.sender?.displayName ?? m.sender?.username ?? null, at: m.createdAt }));
  });
}

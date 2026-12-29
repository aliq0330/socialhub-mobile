/**
 * What is made in the chat itself and drawn as a card: a place, a person, a poll. It travels as an ordinary text message: the words are what an older
 * version, the search and a notification show, the metadata is what the card is drawn from. Everything read from a message was written by somebody else.
 */
export type ChatAttached =
  | { kind: 'place'; lat: number; lng: number }
  | { kind: 'contact'; username: string }
  /** `version` grows with every vote; the numbers come from the server (`poll_state`). */
  | { kind: 'poll'; version: number }
  /** A game played in this chat (docs/CHAT-GAMES.md) and a gift: the modules that own them draw the card, from the server. `version` grows with every change. */
  | { kind: 'game'; version: number; gameId: string }
  | { kind: 'gift'; version: number };

const isIn = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max;

export function attachedIn(metadata: unknown): ChatAttached | null {
  if (typeof metadata !== 'object' || metadata === null) return null;
  const { place, contact, poll, chat_game: game, game_id: gameId, gift } = metadata as Record<string, unknown>;
  if (typeof poll === 'number') return { kind: 'poll', version: poll };
  if (typeof game === 'number' && typeof gameId === 'string' && /^[a-z0-9_]{1,40}$/.test(gameId)) return { kind: 'game', version: game, gameId };
  if (typeof gift === 'number') return { kind: 'gift', version: gift };
  if (typeof contact === 'string' && /^[a-z0-9_.]{1,40}$/i.test(contact)) return { kind: 'contact', username: contact };
  if (Array.isArray(place) && place.length === 2 && isIn(place[0], 90) && isIn(place[1], 180)) return { kind: 'place', lat: place[0], lng: place[1] };
  return null;
}

/** About ten metres: enough to meet, and no more than that is sent. */
const round = (n: number) => Math.round(n * 1e4) / 1e4;

export interface AttachedMessage {
  content: string;
  meta: Record<string, unknown>;
}

export function placeMessage(lat: number, lng: number): AttachedMessage {
  const at = [round(lat), round(lng)];
  return { content: `📍 ${at[0]}, ${at[1]}`, meta: { place: at } };
}

export const contactMessage = (person: { username: string; displayName: string | null }): AttachedMessage => ({
  content: person.displayName ? `👤 ${person.displayName} (@${person.username})` : `👤 @${person.username}`,
  meta: { contact: person.username },
});

/** The phone's own map app; a browser where there is none. */
export function mapLink(os: string, lat: number, lng: number): string {
  if (os === 'ios') return `https://maps.apple.com/?ll=${lat},${lng}&q=${lat},${lng}`;
  if (os === 'android') return `geo:${lat},${lng}?q=${lat},${lng}`;
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`;
}

export const POLL = { question: 200, option: 80, least: 2, most: 8 } as const;

export interface Poll {
  question: string;
  options: { text: string; votes: number; mine: boolean }[];
  multiple: boolean;
  closed: boolean;
  canClose: boolean;
  voters: number;
}

export function mapPoll(raw: unknown): Poll {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const counts = list(r.counts).map(Number);
  const mine = list(r.mine).map(Number);
  return {
    question: String(r.question ?? ''),
    options: list(r.options).map((o, i) => ({ text: String(o), votes: counts[i] || 0, mine: mine.includes(i + 1) })),
    multiple: r.multiple === true, closed: r.closed === true, canClose: r.can_close === true, voters: Number(r.voters) || 0,
  };
}

/** My choices (1, 2, ...) after a tap on answer `index`: a second tap takes it back. */
export function tapVote(poll: Poll, index: number): number[] {
  const now = poll.options.flatMap((o, i) => (o.mine ? [i + 1] : []));
  const n = index + 1;
  if (now.includes(n)) return now.filter((x) => x !== n);
  return poll.multiple ? [...now, n].sort((a, b) => a - b) : [n];
}

/** What the poll looks like the moment I vote, before the server answers. */
export function withVote(poll: Poll, choices: readonly number[]): Poll {
  const had = poll.options.some((o) => o.mine);
  return {
    ...poll,
    voters: poll.voters + (choices.length > 0 ? 1 : 0) - (had ? 1 : 0),
    options: poll.options.map((o, i) => {
      const mine = choices.includes(i + 1);
      return { ...o, mine, votes: o.votes + (mine ? 1 : 0) - (o.mine ? 1 : 0) };
    }),
  };
}

/** The answers as they would be sent (empty lines do not count), or null while the poll is not ready. The server checks the same. */
export function pollReady(question: string, options: readonly string[]): { question: string; options: string[] } | null {
  const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
  const q = clean(question);
  const all = options.map(clean).filter((o) => o !== '');
  const different = new Set(all.map((o) => o.toLowerCase())).size === all.length;
  return q !== '' && q.length <= POLL.question && all.length >= POLL.least && all.length <= POLL.most && different && all.every((o) => o.length <= POLL.option) ? { question: q, options: all } : null;
}

/**
 * Limo's moving stickers. Each one is sent as an ordinary text message whose text is its emoji and whose `meta.sticker` names it, so an
 * older app (and the conversation list, a notification, the search) still shows something sensible. The same fifteen are the reactions:
 * there the emoji is what is stored. `_reaction_allowed` in the database holds the same list.
 */
export const STICKERS = [
  { id: 'love', emoji: '❤️' },
  { id: 'laugh', emoji: '😂' },
  { id: 'like', emoji: '👍' },
  { id: 'fire', emoji: '🔥' },
  { id: 'clap', emoji: '👏' },
  { id: 'shock', emoji: '😮' },
  { id: 'cry', emoji: '😢' },
  { id: 'angry', emoji: '😡' },
  { id: 'win', emoji: '🎉' },
  { id: 'kiss', emoji: '😘' },
  { id: 'hello', emoji: '👋' },
  { id: 'dance', emoji: '🎶' },
  { id: 'gift', emoji: '🎁' },
  { id: 'sleep', emoji: '😴' },
  { id: 'play', emoji: '🎲' },
] as const;

export type StickerId = (typeof STICKERS)[number]['id'];

/** The sticker with this id, or null for anything this version does not know. */
export function stickerById(id: unknown): StickerId | null {
  return STICKERS.find((s) => s.id === id)?.id ?? null;
}

/** The sticker that draws a reaction. */
export function stickerForEmoji(emoji: string): StickerId | null {
  return STICKERS.find((s) => s.emoji === emoji)?.id ?? null;
}

export function stickerEmoji(id: StickerId): string {
  return STICKERS.find((s) => s.id === id)!.emoji;
}

/** Every sheet has this many pictures of the loop, `STICKER_COLUMNS` in a row. */
export const STICKER_FRAMES = 16;
export const STICKER_COLUMNS = 4;
/** One round of the loop, in milliseconds. */
export const STICKER_LOOP_MS = 1400;

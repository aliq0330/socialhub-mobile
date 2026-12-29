/** A room invite travels as the room's link inside an ordinary message; the chat then draws it as a card. */
const LINK = /world\/join\/([0-9a-fA-F-]{36})\?(?:[^\s]*&)?v=([a-z0-9-]{2,40})/;

/** The invitation as it is sent. Always the app's own scheme: Expo Go's address is longer than the 80 characters a list of chats has. */
export const roomInviteLink = (roomId: string, venueId: string): string => `socialhub://world/join/${roomId}?v=${venueId}`;

export function roomInviteIn(content: string | null | undefined): { roomId: string; venueId: string } | null {
  const match = content ? LINK.exec(content) : null;
  return match ? { roomId: match[1]!.toLowerCase(), venueId: match[2]! } : null;
}

/** The token in a pasted group invite (the whole link, or the token alone). */
export function inviteTokenIn(input: string): string | null {
  const text = input.trim();
  const match = /chat\/join\/([^/?#\s]+)/.exec(text) ?? /^([A-Za-z0-9_-]{16,200})$/.exec(text);
  return match ? decodeURIComponent(match[1]!) : null;
}

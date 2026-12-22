/** Length of a room's join code (`virtual_rooms.code`). */
export const ROOM_CODE_LENGTH = 6;

/** What the code field keeps of what was typed: letters and digits, upper case, at most six. */
export function typedRoomCode(text: string): string {
  return text.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, ROOM_CODE_LENGTH);
}

/**
 * The code inside a pasted text: a bare code, a room link (`?c=…`) or the share message ("Kod: …" / "Code: …").
 * Null when there is none, so that a stray sentence is not turned into a code.
 */
export function roomCodeIn(text: string): string | null {
  const link = /[?&]c=([A-Za-z0-9]{6})(?![A-Za-z0-9])/.exec(text);
  const labelled = /(?:kod|code)\s*:\s*([A-Za-z0-9]{6})(?![A-Za-z0-9])/i.exec(text);
  const found = link?.[1] ?? labelled?.[1] ?? (/^\s*[A-Za-z0-9]{3}[\s-]?[A-Za-z0-9]{3}\s*$/.test(text) ? typedRoomCode(text) : null);
  return found ? found.toUpperCase() : null;
}

/** The chats that are open on the stack of screens, the newest last: a match that was begun in one leads back into it. */
const open: string[] = [];

export function chatOpened(conversationId: string): () => void {
  open.push(conversationId);
  return () => {
    const at = open.lastIndexOf(conversationId);
    if (at >= 0) open.splice(at, 1);
  };
}

export const chatBelow = (): string | null => open.at(-1) ?? null;

/** The look somebody gives one chat: a ground (colours: `colors.chatGrounds`) and a pattern of small drawings on it. Only they see it. */

export const CHAT_GROUNDS = ['violet', 'ocean', 'forest', 'rose', 'amber', 'night'] as const;
export type ChatGround = (typeof CHAT_GROUNDS)[number];

export const CHAT_PATTERNS = ['none', 'mix', 'games', 'space', 'love', 'cafe', 'home'] as const;
export type ChatPattern = (typeof CHAT_PATTERNS)[number];

export interface ChatLook {
  ground: ChatGround;
  pattern: ChatPattern;
}

export const DEFAULT_LOOK: ChatLook = { ground: 'violet', pattern: 'none' };

/** What the server keeps: "<ground>.<pattern>", nothing for the default. A name this version does not know falls back on its own. */
export function parseLook(value: string | null | undefined): ChatLook {
  const [ground, pattern] = (value ?? '').split('.');
  return {
    ground: CHAT_GROUNDS.find((g) => g === ground) ?? DEFAULT_LOOK.ground,
    pattern: CHAT_PATTERNS.find((p) => p === pattern) ?? DEFAULT_LOOK.pattern,
  };
}

export function lookValue(look: ChatLook): string | null {
  return look.ground === DEFAULT_LOOK.ground && look.pattern === DEFAULT_LOOK.pattern ? null : `${look.ground}.${look.pattern}`;
}

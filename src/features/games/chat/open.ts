import { router } from 'expo-router';

import { ROUTES } from '@/core/config';

/** The match of one card, over the chat. `watch`: somebody's finished round. */
export const openChatGame = (messageId: string, watch?: string): void => router.push(ROUTES.chatGame(messageId, watch));

/** What the message says in words (the card is drawn from the server): the preview in the list and an older version show it. */
export const gameWords = (name: string): string => `🎮 ${name}`;

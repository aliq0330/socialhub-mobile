import * as Linking from 'expo-linking';

import { useT } from '@/core/i18n';
import { ShareSheet } from '@/features/chat/public';

import { gameName } from '../labels';
import { COVER_ART } from './coverArt';

/** The share sheet of my own result of a finished game. */
export function ResultShareSheet({ visible, onClose, gameId, rank, players, score }: { visible: boolean; onClose(): void; gameId: string; rank: number; players: number; score: number }) {
  const t = useT();
  const game = gameName(gameId);
  const link = Linking.createURL(`games/${gameId}`);
  const message = t('games.results.shareText', { score, rank, game });
  return (
    <ShareSheet
      visible={visible}
      onClose={onClose}
      share={{ kind: 'game', gameId, rank, players, score }}
      text={t('games.results.chatText')}
      preview={{ title: game, text: message, image: COVER_ART[gameId]?.picture }}
      outside={{ message: `${message} ${link}`, link }}
    />
  );
}

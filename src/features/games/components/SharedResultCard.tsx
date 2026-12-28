import { router } from 'expo-router';
import { Image, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { ShareCard, type ChatShare } from '@/features/chat/public';

import { gameName } from '../labels';
import { COVER_ART } from './coverArt';

/** How the sender's game ended, inside a chat: what they say about it, in the colours of the game, and the way to play it oneself. */
export function SharedResultCard({ share }: { share: Extract<ChatShare, { kind: 'game' }> }) {
  const t = useT();
  const { colors } = useTheme();
  const art = COVER_ART[share.gameId]?.picture;
  const tone = colors.gameCards[share.gameId] ?? colors.quickMatch;
  // A game this version does not know has no page to open.
  if (!art) return <ShareCard title={t('messages.share.kindGame')} />;
  const game = gameName(share.gameId);
  return (
    <ShareCard
      picture={
        <View style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: tone.bottom }}>
          <Image source={art} resizeMode="contain" style={{ width: 140, height: 112 }} accessibilityIgnoresInvertColors />
        </View>
      }
      title={share.players < 2 ? t('games.results.cardSolo', { game }) : share.rank === 1 ? t('games.results.cardWon', { game }) : t('games.results.cardRank', { game, rank: share.rank })}
      lines={[t('games.results.points', { count: share.score })]}
      action={{ label: t('games.results.cardPlay'), main: true, onPress: () => router.push(ROUTES.gameDetail(share.gameId)) }}
    />
  );
}

import { Pressable, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Avatar, Icon, Text } from '@/shared/components';

import { personName } from '../../labels';
import { shownScore } from '../engine/kinds';
import { ranked, type ChatCard, type ChatSeat } from '../engine/wire';

/** The number of a seat as people read it: a question mark while it is not for me to see. */
export function seatScore(card: ChatCard, seat: ChatSeat): string | null {
  const shown = seat.score === null ? null : shownScore(card.gameId, seat.score);
  return seat.hidden ? '?' : shown === null ? null : formatNumber(shown);
}

export function useSeatWords() {
  const t = useT();
  return (card: ChatCard, seat: ChatSeat, me: string | null): string => {
    if (card.status === 'over' && card.kind === 'turn') return t(card.winners.length === 0 ? 'games.inChat.seat.draw' : card.winners.includes(seat.id) ? 'games.inChat.seat.won' : 'games.inChat.seat.lost');
    if (card.kind === 'live') return t(card.status === 'open' ? 'games.inChat.seat.ready' : card.status === 'over' ? 'games.inChat.seat.played' : 'games.inChat.seat.playing');
    // My round lies ready: that is my turn, not a wait.
    if (seat.status === 'waiting' && card.canPlay && seat.id === me) return t('games.inChat.seat.turn');
    switch (seat.status) {
      case 'turn': return t('games.inChat.seat.turn');
      case 'done': return t('games.inChat.seat.played');
      case 'missed': return t('games.inChat.seat.missed');
      case 'playing': return t('games.inChat.seat.playing');
      default: return t('games.inChat.seat.waiting');
    }
  };
}

function Side({ card, seat, me, right, size }: { card: ChatCard; seat: ChatSeat; me: string | null; right: boolean; size: number }) {
  const t = useT();
  const { colors } = useTheme();
  const words = useSeatWords();
  const name = seat.id === me ? t('games.results.you') : personName(seat.person);
  const won = card.winners.includes(seat.id);
  return (
    <View style={{ flex: 1, minWidth: 0, flexDirection: right ? 'row-reverse' : 'row', alignItems: 'center', gap: 7 }}>
      <Avatar name={personName(seat.person) || '?'} userId={seat.id} uri={seat.person?.avatarUrl} size={size} ring={won || seat.status === 'turn'} snug />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14, textAlign: right ? 'right' : 'left' }}>{name}</Text>
        <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 12, lineHeight: 16, textAlign: right ? 'right' : 'left', color: won || seat.status === 'turn' ? colors.primaryInk : colors.text }}>{words(card, seat, me)}</Text>
      </View>
    </View>
  );
}

/** Two people against each other: the other one on the left, I on the right, the numbers between us. */
export function Duel({ card, me, size = 32, big = false }: { card: ChatCard; me: string | null; size?: number; big?: boolean }) {
  const { colors } = useTheme();
  const mine = card.seats.find((s) => s.id === me);
  const [a, b] = mine ? [card.seats.find((s) => s.id !== me), mine] : [card.seats[0], card.seats[1]];
  const numbers = a && b && card.kind !== 'turn' ? [seatScore(card, a), seatScore(card, b)] : [];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {a ? <Side card={card} seat={a} me={me} right={false} size={size} /> : <View style={{ flex: 1 }} />}
      <Text variant="heading" style={{ fontSize: big ? 30 : 19, lineHeight: big ? 38 : 25, fontWeight: '800', color: colors.primaryInk, fontVariant: ['tabular-nums'] }}>
        {numbers.some((n) => n !== null && n !== undefined) ? `${numbers[0] ?? '–'} : ${numbers[1] ?? '–'}` : '–'}
      </Text>
      {b ? <Side card={card} seat={b} me={me} right size={size} /> : <View style={{ flex: 1 }} />}
    </View>
  );
}

/** Everybody of a group game, the best first; a played round can be watched once I have played my own. */
export function Ranking({ card, me, onWatch }: { card: ChatCard; me: string | null; onWatch?(userId: string): void }) {
  const t = useT();
  const { colors } = useTheme();
  const words = useSeatWords();
  return (
    <View>
      {ranked(card).map((s) => {
        const place = s.score === null ? null : 1 + card.seats.filter((o) => o.score !== null && o.score > s.score!).length;
        const medal = place !== null && place <= 3 ? colors.medals[(place - 1) as 0 | 1 | 2] : null;
        const watch = onWatch && card.canWatch && s.status === 'done' && s.id !== me;
        const name = s.id === me ? t('games.results.you') : personName(s.person);
        return (
          <Pressable
            key={s.id}
            disabled={!watch}
            accessibilityRole={watch ? 'button' : undefined}
            accessibilityLabel={watch ? t('games.inChat.watchOf', { name }) : undefined}
            onPress={() => onWatch?.(s.id)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 6, borderRadius: 13, opacity: pressed ? 0.7 : 1, backgroundColor: s.id === me ? colors.surfaceSecondary : 'transparent' })}
          >
            <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: medal ? medal.top : colors.surfaceSecondary }}>
              <Text variant="captionStrong" maxFontSizeMultiplier={1} style={{ fontSize: 12, lineHeight: 16, color: medal ? colors.onMedal : colors.textSecondary }}>{place ?? '·'}</Text>
            </View>
            <Avatar name={personName(s.person) || '?'} userId={s.id} uri={s.person?.avatarUrl} size={28} snug />
            <Text variant={s.id === me ? 'captionStrong' : 'caption'} numberOfLines={1} style={{ flex: 1 }}>{name}</Text>
            {watch ? <Icon name="play" size={13} color={colors.textSecondary} /> : null}
            {seatScore(card, s) !== null ? <Text variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>{seatScore(card, s)}</Text> : <Text variant="caption" tone="secondary">{words(card, s, me)}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

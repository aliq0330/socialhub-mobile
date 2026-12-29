import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useState } from 'react';
import { Image, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useCurrentUserId } from '@/features/account/public';
import { chatServices, newMessageId, SHARE_CARD_WIDTH, type ChatAttachedCardProps } from '@/features/chat/public';
import { Button, Icon, Overlay, Rays, Text } from '@/shared/components';

import { GiftBurst, type GiftMoment } from '../components/GiftBurst';
import { useEconomyLabels } from '../components/economyLabels';
import { giftArt } from '../components/giftArt';
import { useAcceptGift, useChatGift } from '../hooks/useEconomy';

const createStyles = (t: Theme) => ({
  card: { width: SHARE_CARD_WIDTH, borderRadius: 24, overflow: 'hidden' as const, backgroundColor: t.colors.surface, borderBottomWidth: 3, borderBottomColor: t.colors.giftCard.edge },
  cover: { height: 150, alignItems: 'center' as const, justifyContent: 'center' as const, overflow: 'hidden' as const },
  body: { padding: 12, gap: 8 },
  note: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: t.colors.surfaceSecondary },
});

const nameOf = (p: { displayName: string | null; username: string } | null | undefined) => (p ? (p.displayName ?? p.username) : '');

/** A gift in a chat: what it is, from whom to whom, the words with it. Whoever got it opens it here and can say thank you with one tap. */
export function ChatGiftCard({ messageId, conversationId, version, words }: ChatAttachedCardProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const me = useCurrentUserId();
  const q = useChatGift(messageId, version);
  const accept = useAcceptGift();
  const [moment, setMoment] = useState<GiftMoment | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Opened just now, on this phone: only then the thank-you is offered. */
  const [thanks, setThanks] = useState<'no' | 'ask' | 'busy' | 'sent'>('no');
  const done = useCallback(() => setMoment(null), []);
  const g = q.data;
  const name = g ? labels.gift(g.giftId) : words;
  const mine = g?.recipientId === me;
  const line = !g ? '' : mine ? t('rewards.inChat.from', { name: nameOf(g.sender) }) : g.senderId === me ? t('rewards.inChat.to', { name: nameOf(g.recipient) }) : t('rewards.inChat.between', { from: nameOf(g.sender), to: nameOf(g.recipient) });

  const open = () => {
    if (!g) return;
    setError(null);
    accept.mutate({ senderId: g.senderId, giftRequestId: messageId }, {
      onSuccess: () => { setMoment({ giftId: g.giftId, animation: g.animation, message: line }); setThanks('ask'); },
      onError: (e) => setError(e.message),
    });
  };
  const thank = async () => {
    setThanks('busy');
    const r = await chatServices.chat.send({ conversationId, type: 'text', content: t('rewards.inChat.thankYouText'), clientId: newMessageId(), replyToId: messageId });
    if (!r.ok) setError(r.error.message);
    setThanks(r.ok ? 'sent' : 'ask');
  };
  const waits = g !== undefined && mine && !g.accepted && thanks === 'no';
  return (
    <View style={styles.card}>
      <LinearGradient colors={[colors.giftCard.top, colors.giftCard.bottom]} style={styles.cover}>
        <Rays color={colors.onAccent} opacity={0.28} fade />
        {g ? <Image source={giftArt(g.giftId)} accessibilityIgnoresInvertColors style={{ width: 134, height: 134 }} /> : null}
      </LinearGradient>
      <View style={styles.body}>
        <View>
          <Text variant="bodyStrong" style={{ fontSize: 17, lineHeight: 23 }}>{name}</Text>
          {line ? <Text variant="caption" tone="secondary" numberOfLines={2}>{line}</Text> : null}
        </View>
        {g?.note ? <View style={styles.note}><Text variant="body">{g.note}</Text></View> : null}
        {error ? <Text variant="caption" tone="danger">{error}</Text> : null}
        {waits ? <Button compact label={t('rewards.inChat.open')} icon="gift" loading={accept.isPending} onPress={open} /> : null}
        {thanks === 'ask' || thanks === 'busy' ? <Button compact variant="secondary" label={t('rewards.inChat.thankYou')} icon="heart" loading={thanks === 'busy'} onPress={() => void thank()} /> : null}
        {g && !waits ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Icon name={g.accepted || mine ? 'check' : 'clock'} size={13} color={colors.textSecondary} />
            <Text variant="caption" tone="secondary" style={{ fontSize: 12 }}>{t(g.accepted || mine ? 'rewards.inChat.opened' : 'rewards.inChat.notOpened')}</Text>
          </View>
        ) : null}
      </View>
      {moment ? <Overlay onClose={done}><GiftBurst moment={moment} onDone={done} /></Overlay> : null}
    </View>
  );
}

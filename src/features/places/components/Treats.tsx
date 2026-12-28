import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeOut, ZoomIn, useReducedMotion } from 'react-native-reanimated';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import type { PlaceContext } from '@/features/world';
import { useRefreshEconomy } from '@/features/rewards';
import { useRoomPrices } from '@/features/world';
import { Avatar, Button, Coins, HorizontalList, Notice, Sheet, Text } from '@/shared/components';
import { newId } from '@/shared/utils/id';

import { isTreat, treatPrice, TREATS, type TreatId } from '../engine/treats';
import { places } from '../services/placesService';

import { TreatArt } from './TreatArt';

const createStyles = (t: Theme) => ({
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 10 },
  tile: { flexGrow: 1, flexBasis: '45%' as const, alignItems: 'center' as const, gap: 4, paddingVertical: 12, borderRadius: t.radius.xl, borderWidth: 2, borderColor: t.colors.surface, backgroundColor: t.colors.surface },
  chosen: { borderColor: t.colors.primaryInk },
  person: { alignItems: 'center' as const, width: 74, gap: 4, paddingVertical: 8, borderRadius: 20, borderWidth: 2, borderColor: 'transparent' },
  line: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, paddingHorizontal: 4 },
  card: { position: 'absolute' as const, alignSelf: 'center' as const, top: '32%' as const, alignItems: 'center' as const, gap: 6, paddingHorizontal: 26, paddingVertical: 20, borderRadius: 30, backgroundColor: t.colors.hud },
  cardText: { color: t.colors.onHud, textAlign: 'center' as const, maxWidth: 220 },
});

/** The counter: choose something, choose who gets it. */
export function TreatSheet({ c, venue, visible, onClose }: { c: PlaceContext; venue: string; visible: boolean; onClose: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { prices, balance } = useRoomPrices(visible);
  const refresh = useRefreshEconomy();
  const items = TREATS[venue] ?? [];
  const [item, setItem] = useState<TreatId>(items[0] ?? 'tea');
  const others = c.present.filter((p) => p.userId !== c.me.userId);
  const [to, setTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<string | null>(null);
  const target = to && others.some((p) => p.userId === to) ? to : c.me.userId;
  const price = treatPrice(prices, item) ?? 0;
  const pay = async () => {
    setBusy(true);
    setError(null);
    request.current ??= newId();
    const r = await places.treat(c.room.room.id, item, target, request.current, price);
    setBusy(false);
    if (!r.ok) {
      if (r.code !== 'network') request.current = null;
      return setError(r.message);
    }
    request.current = null;
    refresh();
    onClose();
  };
  return (
    <Sheet scroll visible={visible} title={t(venue === 'cinema-hall' ? 'places.treat.titleSnacks' : 'places.treat.title')} onClose={onClose} dim={false}>
      <View style={styles.grid} accessibilityRole="radiogroup">
        {items.map((id) => (
          <Pressable key={id} style={[styles.tile, id === item && styles.chosen]} onPress={() => { request.current = null; setItem(id); }} accessibilityRole="radio" accessibilityState={{ checked: id === item }} accessibilityLabel={`${t(`places.treat.items.${id}`)}, ${treatPrice(prices, id) ?? 0}`}>
            <TreatArt id={id} size={58} />
            <Text variant="bodyStrong">{t(`places.treat.items.${id}`)}</Text>
            <Coins value={treatPrice(prices, id) ?? 0} size={13} />
          </Pressable>
        ))}
      </View>
      <Text variant="captionStrong" tone="secondary">{t('places.treat.forWhom')}</Text>
      <HorizontalList
        data={[c.me, ...others]}
        keyExtractor={(p) => p.userId}
        renderItem={(p) => (
          <Pressable style={[styles.person, target === p.userId && styles.chosen]} onPress={() => { request.current = null; setTo(p.userId); }} accessibilityRole="radio" accessibilityState={{ checked: target === p.userId }} accessibilityLabel={p.userId === c.me.userId ? t('places.treat.myself') : p.displayName}>
            <Avatar name={p.displayName} uri={null} userId={p.userId} size={46} />
            <Text variant="caption" numberOfLines={1}>{p.userId === c.me.userId ? t('places.treat.myself') : p.displayName}</Text>
          </Pressable>
        )}
      />
      <View style={styles.line}>
        <Text variant="caption" tone="secondary">{t('multiplayer.roomTime.yourCoins')}</Text>
        <Coins value={balance} size={15} />
      </View>
      {error ? <Notice tone="error" message={error} /> : null}
      <Button label={target === c.me.userId ? t('places.treat.buy') : t('places.treat.treat')} loading={busy} disabled={!prices || balance < price} onPress={() => void pay()} />
    </Sheet>
  );
}

/** What has just been treated: a word at the top for everybody, a picture in the middle for the one who gets it; where a barista brings it (`brought`), when it is there. */
export function useTreats(c: PlaceContext, brought?: { served: { n: number; item: TreatId; from: string; to: string } | null }): ReactNode {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const [card, setCard] = useState<{ id: TreatId; text: string; n: number } | null>(null);
  const { n, what, detail } = c.news;
  useEffect(() => {
    if (what !== 'treat') return undefined;
    const id = String(detail.item ?? '').replace('treat_', '');
    if (!isTreat(id)) return undefined;
    const name = (u: unknown) => c.present.find((p) => p.userId === u)?.displayName ?? t('multiplayer.chatPanel.someone');
    const item = t(`places.treat.items.${id}`);
    const self = detail.from === detail.to;
    const mine = detail.to === c.me.userId;
    if (self && !mine) return undefined;
    if (brought) {
      // the barista brings it: the picture comes when it stands on the table
      if (!mine && detail.from !== c.me.userId) c.toast(t('places.treat.other', { from: name(detail.from), to: name(detail.to), item }));
      return undefined;
    }
    const text = self ? t('places.treat.enjoy') : mine ? t('places.treat.forYou', { name: name(detail.from), item }) : t('places.treat.other', { from: name(detail.from), to: name(detail.to), item });
    if (!mine && detail.from !== c.me.userId) return c.toast(text);
    setCard({ id, text, n });
    const id2 = setTimeout(() => setCard(null), 3400);
    return () => clearTimeout(id2);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per hint
  }, [n]);
  const served = brought?.served ?? null;
  useEffect(() => {
    if (!served || (served.to !== c.me.userId && served.from !== c.me.userId)) return undefined;
    const name = (u: string) => c.present.find((p) => p.userId === u)?.displayName ?? t('multiplayer.chatPanel.someone');
    const item = t(`places.treat.items.${served.item}`);
    const text = served.from === served.to ? t('places.treat.enjoy') : served.to === c.me.userId ? t('places.treat.forYou', { name: name(served.from), item }) : t('places.treat.other', { from: name(served.from), to: name(served.to), item });
    setCard({ id: served.item, text, n: served.n });
    const id = setTimeout(() => setCard(null), 3400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each order
  }, [served]);
  if (!card) return null;
  return (
    <Animated.View key={card.n} pointerEvents="none" entering={reduce ? undefined : ZoomIn.springify().damping(12)} exiting={reduce ? undefined : FadeOut} style={[styles.card, { shadowColor: colors.edge }]} accessibilityLiveRegion="polite">
      <TreatArt id={card.id} size={96} />
      <Text variant="bodyStrong" style={styles.cardText}>{card.text}</Text>
    </Animated.View>
  );
}

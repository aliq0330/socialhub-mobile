import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, ZoomIn, cancelAnimation, useAnimatedProps, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { useStore } from 'zustand';

import { ROUTES } from '@/core/config';
import { formatNumber, useT, useTDynamic } from '@/core/i18n';
import { displayText, useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { chatServices, newMessageId } from '@/features/chat/public';
import { giftArt, useEconomyLabels, useGiftCatalog, usePublicEconomy } from '@/features/rewards';
import { Avatar, Button, Coins, Icon, Text, withFont } from '@/shared/components';
import { KeyboardScreen } from '@/shared/components/KeyboardScreen';
import { useBackCloses } from '@/shared/venue/RoomHud';
import { tapFeedback } from '@/shared/utils/haptics';

import { bondOf } from '../../engine/bond';
import type { Person } from '../../engine/types';
import { useTogether } from '../../hooks/gameQueries';
import { personName } from '../../labels';

import { COMBO_MS, type Combo } from './combo';
import type { Desk } from './desk';

const FACE = 84;
const BIG = 82;

const createStyles = (t: Theme) => ({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: withAlpha(t.colors.background, 0.45) },
  middle: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, padding: 12 },
  card: { width: '100%' as const, borderRadius: 28, borderWidth: 1.5, borderColor: t.colors.border, backgroundColor: t.colors.surfaceRaised, padding: 14 },
  face: { alignSelf: 'center' as const, padding: 4, borderRadius: (FACE + 8) / 2, backgroundColor: t.colors.surfaceRaised },
  close: { position: 'absolute' as const, right: 6, top: 6, width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const, zIndex: 2 },
  center: { textAlign: 'center' as const },
  row: { flexDirection: 'row' as const, gap: 8 },
  gifts: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, justifyContent: 'center' as const, marginHorizontal: -3 },
  gift: { alignItems: 'center' as const, paddingTop: 4, paddingBottom: 5, borderRadius: 16, borderWidth: 2.5, borderColor: 'transparent', backgroundColor: t.colors.surface },
  box: { flex: 1, minWidth: 0, height: 46, borderRadius: 23, borderWidth: 1.3, borderColor: t.colors.border, paddingHorizontal: 16, justifyContent: 'center' as const, backgroundColor: t.colors.surface },
  big: { width: BIG, height: BIG, borderRadius: BIG / 2, alignItems: 'center' as const, justifyContent: 'center' as const },
  disc: { width: BIG - 14, height: BIG - 14, borderRadius: (BIG - 14) / 2, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary },
});

/** Somebody's card over the match: who they are, a message to them, and gifts one after another (docs/MATCH-TALK.md). */
export function PersonCard({ desk, me, combo }: { desk: Desk; me: string | null; combo: Combo }) {
  const person = useStore(desk.store, (s) => s.person);
  const close = () => desk.store.setState({ person: null });
  useBackCloses(person !== null, close);
  return person ? <Card key={person.id} person={person} mine={person.id === me} combo={combo} onClose={close} /> : null;
}

function Card({ person, mine, combo, onClose }: { person: Person; mine: boolean; combo: Combo; onClose: () => void }) {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [writing, setWriting] = useState(false);
  const wide = box.w > box.h;
  const level = usePublicEconomy(person.id).data?.level;
  const together = useTogether(mine ? '' : person.id).data;
  const bond = together?.points ? bondOf(together.points) : null;
  const facts = [level ? t('games.talk.level', { level }) : null, bond ? td(`games.bond.levels.${bond.level}`) : null].filter((x) => x !== null).join(' · ');

  return (
    <KeyboardScreen style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View entering={FadeIn.duration(120)} exiting={FadeOut.duration(120)} style={{ flex: 1 }} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; setBox((x) => (x.w === w && x.h === h ? x : { w, h })); }}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('games.talk.close')} />
        <View style={[styles.middle, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]} pointerEvents="box-none">
          {box.w > 0 ? (
            <Animated.View entering={still ? undefined : ZoomIn.duration(170)} style={{ width: '100%', maxWidth: wide ? 540 : 372, maxHeight: '100%' }} accessibilityViewIsModal>
              <View style={[styles.face, wide ? { alignSelf: 'flex-start', marginLeft: 14, marginBottom: -FACE + 12, zIndex: 1 } : { marginBottom: -FACE / 2 - 4, zIndex: 1 }]}>
                <Avatar name={personName(person)} userId={person.id} uri={person.avatarUrl} size={wide ? FACE - 12 : FACE} />
              </View>
              <View style={[styles.card, { flexShrink: 1 }]}>
                <Pressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('games.talk.close')}><Icon name="close" size={22} color={colors.textSecondary} /></Pressable>
                <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 10 }}>
                  <View style={wide ? { marginLeft: FACE + 14, marginRight: 40, minHeight: 58, justifyContent: 'center' } : { paddingTop: FACE / 2, paddingHorizontal: 30 }}>
                    <Text variant="heading" numberOfLines={1} style={wide ? null : styles.center}>{personName(person)}</Text>
                    <Text variant="caption" tone="secondary" numberOfLines={1} style={wide ? null : styles.center}>{facts || `@${person.username}`}</Text>
                  </View>
                  {writing ? <Letter person={person} onDone={() => setWriting(false)} /> : (
                    <View style={styles.row}>
                      {mine ? null : <View style={{ flex: 1 }}><Button compact label={t('games.talk.write')} icon="messages" onPress={() => setWriting(true)} /></View>}
                      {person.username ? <View style={{ flex: 1 }}><Button compact variant="secondary" label={t('games.talk.profile')} icon="profile" onPress={() => { onClose(); router.push(ROUTES.user(person.username)); }} /></View> : null}
                    </View>
                  )}
                  {mine || writing ? null : <Gifts person={person} combo={combo} wide={wide} />}
                </ScrollView>
              </View>
            </Animated.View>
          ) : null}
        </View>
      </Animated.View>
    </KeyboardScreen>
  );
}

/** A direct message without leaving the match. */
function Letter({ person, onDone }: { person: Person; onDone: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  // One id per letter: pressing again after a lost answer never writes it twice.
  const id = useRef<string | null>(null);
  const send = async () => {
    const content = text.trim();
    if (!content || state === 'busy') return;
    setState('busy');
    setError(null);
    id.current ??= newMessageId();
    const chat = await chatServices.chat.startDirect(person.id);
    const r = chat.ok ? await chatServices.chat.send({ conversationId: chat.value, type: 'text', content, clientId: id.current }) : chat;
    if (!r.ok) { setState('idle'); setError(r.error.message); return; }
    setState('sent');
  };
  useEffect(() => {
    if (state !== 'sent') return undefined;
    const timer = setTimeout(onDone, 1100);
    return () => clearTimeout(timer);
  }, [state, onDone]);
  if (state === 'sent') return <View style={[styles.row, { minHeight: 46, alignItems: 'center', justifyContent: 'center' }]} accessibilityLiveRegion="polite"><Icon name="checkmark-circle" size={22} color={colors.success} /><Text variant="bodyStrong">{t('games.talk.sent')}</Text></View>;
  return (
    <View style={{ gap: 6 }}>
      <View style={[styles.row, { alignItems: 'center' }]}>
        <View style={styles.box}>
          <TextInput
            autoFocus value={text} onChangeText={(v) => { setText(v); id.current = null; }} maxLength={1000} placeholder={t('games.talk.write')} placeholderTextColor={colors.textMuted} selectionColor={colors.primary}
            accessibilityLabel={t('games.talk.messageTo', { name: personName(person) })} returnKeyType="send" submitBehavior="submit" onSubmitEditing={() => void send()}
            style={withFont({ color: colors.text, fontSize: 16, paddingVertical: 0, outlineWidth: 0, outlineStyle: 'solid' })}
          />
        </View>
        <Button compact label={t('games.talk.send')} loading={state === 'busy'} disabled={!text.trim()} onPress={() => void send()} />
      </View>
      {error ? <Text variant="caption" tone="danger" accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
}

function Gifts({ person, combo, wide }: { person: Person; combo: Combo; wide: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const theme = useTheme();
  const { colors } = theme;
  const labels = useEconomyLabels();
  const catalog = useGiftCatalog();
  const gifts = [...(catalog.data ?? [])].sort((a, b) => a.price - b.price);
  const [picked, setPicked] = useState<string | null>(null);
  const gift = gifts.find((g) => g.id === picked) ?? null;
  const row = combo.row && combo.row.to === person.id && combo.row.gift === gift?.id ? combo.row : null;
  const short = gift !== null && gift.price > combo.coins;
  const give = () => { if (gift && combo.tap(person.id, gift.id, gift.price)) tapFeedback('medium'); };
  if (gifts.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      <View style={[styles.row, { alignItems: 'center', justifyContent: 'space-between' }]}>
        <View style={{ flexShrink: 1 }}>
          <Text variant="captionStrong">{t('games.talk.gifts')}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14 }}>{t('games.talk.giftsHint')}</Text>
        </View>
        <Coins value={combo.coins} size={16} />
      </View>
      <View style={wide ? { flexDirection: 'row', alignItems: 'center', gap: 8 } : { gap: 6 }}>
        <View style={[styles.gifts, wide ? { flex: 1 } : null]} accessibilityRole="radiogroup" accessibilityLabel={t('games.talk.pick')}>
          {gifts.map((g) => {
            const on = g.id === picked;
            return (
              <View key={g.id} style={{ width: '25%', padding: 3 }}>
                <Pressable
                  accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${labels.gift(g.id)}, ${t('rewards.gifts.cost', { coins: formatNumber(g.price) })}`}
                  onPress={() => { tapFeedback(); setPicked(g.id); }} style={[styles.gift, on ? { borderColor: colors.primary } : null, { opacity: g.price > combo.coins && !on ? 0.5 : 1 }]}
                >
                  <Image source={giftArt(g.id)} accessibilityIgnoresInvertColors style={{ width: wide ? 34 : 42, height: wide ? 34 : 42 }} />
                  <Coins value={g.price} size={12} color={colors.textSecondary} />
                </Pressable>
              </View>
            );
          })}
        </View>
        <View style={{ alignItems: 'center', width: wide ? 104 : undefined }}>
          <Pressable
            disabled={!gift || short} onPress={give} accessibilityRole="button" accessibilityState={{ disabled: !gift || short }}
            accessibilityLabel={!gift ? t('games.talk.pick') : short ? t('games.talk.noCoins') : row ? t('games.talk.more') : t('games.talk.give', { gift: labels.gift(gift.id), coins: formatNumber(gift.price) })}
            style={({ pressed }) => [styles.big, { opacity: !gift || short ? 0.45 : 1, transform: pressed ? [{ scale: 0.92 }] : [] }]}
          >
            {row ? <Ring taps={combo.taps} color={colors.success} track={colors.border} /> : null}
            <View style={styles.disc}>
              {row
                ? <Text numberOfLines={1} adjustsFontSizeToFit style={[displayText(theme), { color: colors.onPrimary, fontSize: 24, lineHeight: 30 }]}>{`×${row.total}`}</Text>
                : <Icon name="gift" size={30} color={colors.onPrimary} />}
            </View>
          </Pressable>
          <Text variant="caption" tone={combo.error ? 'danger' : 'secondary'} accessibilityLiveRegion="polite" style={styles.center}>
            {combo.error ? combo.error.message : !gift ? t('games.talk.pick') : short ? t('games.talk.noCoins') : row ? t('games.talk.more') : t('games.talk.send')}
          </Text>
        </View>
      </View>
    </View>
  );
}

const Arc = Animated.createAnimatedComponent(Circle);

/** Runs empty while one can still add to the row. */
function Ring({ taps, color, track }: { taps: number; color: string; track: string }) {
  const p = useSharedValue(1);
  const r = BIG / 2 - 3;
  const around = 2 * Math.PI * r;
  useEffect(() => {
    cancelAnimation(p);
    p.value = 1;
    p.value = withTiming(0, { duration: COMBO_MS, easing: Easing.linear });
  }, [taps, p]);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: around * (1 - p.value) }));
  return (
    <Svg width={BIG} height={BIG} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={BIG / 2} cy={BIG / 2} r={r} stroke={track} strokeWidth={5} fill="none" />
      <Arc cx={BIG / 2} cy={BIG / 2} r={r} stroke={color} strokeWidth={5} strokeLinecap="round" fill="none" strokeDasharray={`${around} ${around}`} animatedProps={arc} />
    </Svg>
  );
}

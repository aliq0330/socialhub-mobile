import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, ZoomIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { formatDate, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { normalizeCreatorConfig, type AvatarCreatorConfig } from '@/features/avatar/public';
import { useCreatorAvatarOf } from '@/features/avatar';
import { useRefreshEconomy } from '@/features/rewards';
import { useRoomPrices, WORLD_PLACE_NOTHING, type PlaceContext, type PlaceView, type CrewMember } from '@/features/world';
import { Avatar, Button, Coins, Confetti, Icon, Notice, Sheet, Text } from '@/shared/components';
import { newId } from '@/shared/utils/id';

import { CATCH_AT, FLASHES, guestSeats, musicOf, poseOf, registerAt, registrarAt, shotOf, STEP_SECONDS, THROW_AT, type Side } from '../engine/ceremony';
import { weddingUrl } from '../engine/tracks';
import { GIFTS, type GiftId, type Step, type WeddingNow } from '../engine/wedding';
import { useGreeter } from './useGreeter';
import { HOST_AT } from '../engine/venueStaff';
import { useOnce } from '../hooks/useOnce';
import { usePlaceMusic } from '../hooks/usePlaceMusic';
import { usePlaceState } from '../hooks/usePlaceState';
import { weddings } from '../services/placesService';

import { GiftArt } from './WeddingArt';

const REGISTRAR_LOOK: AvatarCreatorConfig = normalizeCreatorConfig({
  sex: 'female', top: 'female_top_black_blazer', bottom: 'female_bottom_black_pencil_skirt', shoes: 'female_shoes_black_ballet_flats', hair: 'female_hair_messy_updo',
});
const HOST_LOOK: AvatarCreatorConfig = normalizeCreatorConfig({ sex: 'male', top: 'male_top_black_tuxedo', bottom: 'male_bottom_black_dress_trousers', shoes: 'male_shoes_black_oxfords', hair: 'male_hair_black_crop' });
/** Steps that are shown like a film: the couple is led, the others may look away. */
const SHOWN: readonly Step[] = ['entrance', 'speech', 'ask_a', 'yes_a', 'ask_b', 'yes_b', 'witness', 'sign', 'pronounce', 'dance', 'bouquet', 'photo'];

const createStyles = (t: Theme) => ({
  bar: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, maxWidth: '100%' as const, minHeight: 46, paddingVertical: 6, paddingHorizontal: 16, borderRadius: 23, backgroundColor: t.colors.hud },
  onHud: { color: t.colors.onHud },
  faint: { color: t.colors.onHud, opacity: 0.75, fontSize: 11, lineHeight: 14 },
  /** Beside the chat button, which stays at the left edge. */
  foot: { position: 'absolute' as const, left: 80, right: 16, alignItems: 'center' as const, gap: 12 },
  line: { maxWidth: 440, paddingHorizontal: 20, paddingVertical: 14, borderRadius: 24, backgroundColor: t.colors.hud, gap: 3 },
  words: { color: t.colors.onHud, textAlign: 'center' as const },
  row: { flexDirection: 'row' as const, gap: 10, width: '100%' as const, maxWidth: 440 },
  big: { position: 'absolute' as const, alignSelf: 'center' as const, top: '52%' as const, alignItems: 'center' as const, gap: 10, paddingHorizontal: 30, paddingVertical: 18, borderRadius: 32, backgroundColor: t.colors.hud },
  flash: { backgroundColor: t.colors.onHud },
  photo: { position: 'absolute' as const, left: 14, right: 14, borderWidth: 10, borderBottomWidth: 74, borderRadius: 14, borderColor: t.colors.onHud, justifyContent: 'flex-end' as const },
  caption: { position: 'absolute' as const, bottom: -62, left: 0, right: 0, textAlign: 'center' as const, color: t.colors.hud },
  tiles: { flexDirection: 'row' as const, gap: 10 },
  tile: { flex: 1, alignItems: 'center' as const, gap: 6, paddingVertical: 14, borderRadius: t.radius.xl, borderWidth: 2, borderColor: t.colors.surface, backgroundColor: t.colors.surface },
  chosen: { borderColor: t.colors.primaryInk },
  wallet: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, paddingHorizontal: 4 },
});

/** Who leads the dance: the man of a couple of both, otherwise the one who proposed. */
export const leadOf = (a: AvatarCreatorConfig['sex'] | undefined, b: AvatarCreatorConfig['sex'] | undefined): Side => (a === 'female' && b === 'male' ? 'b' : 'a');

/** The wedding hall (docs/PLACES.md §7): the ceremony at the same second for everybody, from the walk along the carpet to the first dance. */
export function useWeddingPlace(c: PlaceContext): PlaceView {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const { colors } = useTheme();
  const state = usePlaceState(c, 'wedding', weddings.now, 15_000, ['wedding', 'gift']);
  const w = state.data ?? null;
  const [away, setAway] = useState(false);
  const [music, setMusic] = useState(true);
  const [gift, setGift] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const now = Date.now();
  const step: Step = w?.step ?? 'party';
  const at = w ? (now - w.stepAt) / 1000 : 0;
  const lookA = useCreatorAvatarOf(w?.a.id ?? null);
  const lookB = useCreatorAvatarOf(w?.b.id ?? null);
  const lead = leadOf(lookA.data?.config.sex, lookB.data?.config.sex);
  const mine: Side | null = w?.a.id === c.me.userId ? 'a' : w?.b.id === c.me.userId ? 'b' : null;

  const tune = w ? musicOf(step, w.stepAt, now) : null;
  usePlaceMusic(tune && music && !c.covered ? weddingUrl(tune.id) : null, tune?.startedAt ?? 0, tune?.level ?? 0);

  // The couple is led while it is shown; afterwards everybody has their own feet again.
  const engine = c.engine;
  const me = c.me.userId;
  const a = w?.a.id;
  const b = w?.b.id;
  const stepAt = w?.stepAt ?? 0;
  const led = !!w && SHOWN.includes(step);
  useEffect(() => {
    if (!engine || !led || !a || !b) return undefined;
    engine.setStage((userId, time) => (userId === a || userId === b ? poseOf(step, (time - stepAt) / 1000, userId === a ? 'a' : 'b', lead) : null));
    return () => engine.setStage(null);
  }, [engine, led, step, stepAt, a, b, lead]);

  // Whoever still stands about when the couple comes in is led to a chair: everybody to another one, the carpet stays free.
  const takeSeat = () => {
    if (!c.frame || !engine || !w || c.ghost || mine !== null || c.frame.self.movement === 'sit') return;
    const taken = new Set(c.frame.others.map((o) => o.seatId));
    const free = guestSeats(engine.layout.seats).filter((id) => !taken.has(id));
    const standing = [me, ...c.frame.others.filter((o) => o.movement !== 'sit' && o.userId !== a && o.userId !== b).map((o) => o.userId)].sort();
    const seat = free[standing.indexOf(me)];
    if (seat) engine.goToSeat(seat);
  };

  // The next step is asked for the moment this one is over.
  const seconds = STEP_SECONDS[step];
  const over = !!w && seconds !== null && at > seconds + 0.25;
  const again = state.again;
  useEffect(() => {
    if (!over || c.covered) return undefined;
    again();
    const id = setInterval(again, 2000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `again` is new on every render
  }, [over, c.covered]);
  useOnce(step === 'entrance', () => {
    setAway(false);
    takeSeat();
  });

  // A "no": the ceremony goes back to its beginning.
  const before = useRef<Step>(step);
  useEffect(() => {
    if (step === 'gather' && before.current.startsWith('ask_')) c.toast(t('places.wedding.saidNo'));
    if (step === 'party' && before.current === 'photo') c.toast(t('places.wedding.party'));
    before.current = step;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per step
  }, [step]);
  const { n, what, detail } = c.news;
  useEffect(() => {
    if (what !== 'gift' || detail.from === c.me.userId) return;
    const name = c.present.find((p) => p.userId === detail.from)?.displayName ?? t('multiplayer.chatPanel.someone');
    const item = GIFTS.find((g) => g === detail.item);
    if (item) c.toast(t('places.wedding.gifts.from', { name, item: t(`places.wedding.gifts.${item}`) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per hint
  }, [n]);

  // nobody stands behind the two on their photograph
  const her = w && step !== 'photo' ? registrarAt(step, at) : null;
  const host = useGreeter(c, !led, { id: 'host', look: HOST_LOOK, post: HOST_AT, reach: 7, title: t('places.host.title'), hello: (name) => (w ? t('places.host.hello', { name, a: w.a.name, b: w.b.name }) : t('places.host.free', { name })) });
  const crew: CrewMember[] = [...host, ...(her ? [{ id: 'registrar', avatar: REGISTRAR_LOOK, x: her.x, z: her.z, rot: her.rot, movement: her.movement === 'walk' ? ('walk' as const) : ('idle' as const), animation: her.animation ?? ('idle' as const), held: her.held ?? null }] : [])];

  if (!c.live || !c.frame) return WORLD_PLACE_NOTHING;
  const page = { key: 'wedding', icon: 'heart' as const, label: t('places.wedding.openPage'), onPress: () => { c.leaveView(); router.push(ROUTES.wedding); } };
  if (!w) {
    return {
      scene: { crew, boards: [{ id: 'hall', x: 0, y: 3.3, z: 11, title: t('places.wedding.hallFree'), note: t('places.wedding.hallFreeHint'), tone: 'wait' }], onSelectBoard: (id) => (id === 'host' ? undefined : page.onPress()) },
      menu: [page],
    };
  }

  const act = async (what2: string) => {
    setBusy(what2);
    const r = await weddings.act(c.room.room.id, what2);
    setBusy(null);
    if (!r.ok) return c.toast(r.message);
    if (r.value) state.put(r.value);
  };
  const film = led && !away;
  const shot = film ? shotOf(step, at, lead) : null;
  const witness = w.witnesses.findIndex((p) => p?.id === c.me.userId);
  const canSign = step === 'witness' && witness >= 0 && !w.signed[witness];
  const asked = mine !== null && step === `ask_${mine}`;
  const bottom = Math.max(insets.bottom, 12) + 14;
  const person = (s: Side) => (s === 'a' ? w.a : w.b);

  return {
    quiet: film,
    scene: { crew, shot, register: registerAt(step, at, lead) },
    banner: step === 'gather' ? <Waiting w={w} mine={mine} busy={busy === 'start'} onStart={() => void act('start')} onDress={() => { c.leaveView(); router.push(ROUTES.weddingClothes); }} /> : null,
    actions: [
      ...(led && away ? [{ key: 'watch', main: true, icon: 'video' as const, label: t('places.wedding.watch'), onPress: () => setAway(false) }] : []),
      ...(mine === null && !c.ghost ? [{ key: 'gift', icon: 'gift' as const, label: t('places.wedding.gifts.title'), onPress: () => setGift(true) }] : []),
    ],
    overlay: (
      <>
        {(step === 'yes_a' || step === 'yes_b') && at > 0.5 && at < 4.6 ? (
          <Animated.View key={step} pointerEvents="none" entering={reduce ? undefined : ZoomIn.springify().damping(9)} exiting={reduce ? undefined : FadeOut} style={styles.big}>
            <Text variant="display" style={styles.words}>{t('places.wedding.lines.yes')}</Text>
          </Animated.View>
        ) : null}
        {step === 'pronounce' && at > 3.4 ? <View style={StyleSheet.absoluteFill} pointerEvents="none"><Confetti key={w.stepAt} colors={colors.accents} /></View> : null}
        {film && step === 'bouquet' && at >= THROW_AT + 0.7 && at < CATCH_AT && !reduce ? <Flying /> : null}
        {step === 'bouquet' && at >= CATCH_AT ? <Caught w={w} meId={c.me.userId} reduce={reduce} /> : null}
        {film && step === 'photo' ? <PhotoFrame w={w} at={at} top={insets.top + (c.wide ? 66 : 120)} bottom={bottom + 96} /> : null}
        {film && !c.covered ? (
          <View style={[styles.foot, { bottom }]} pointerEvents="box-none">
            <Subtitle w={w} at={at} person={person} />
            {asked ? (
              <View style={styles.row} accessibilityLabel={t('places.wedding.answerNow')}>
                <Button label={t('places.wedding.notNow')} variant="secondary" flex disabled={busy !== null} onPress={() => void act('no')} />
                <Button label={t('places.wedding.yes')} icon="heart" flex loading={busy === 'yes'} onPress={() => void act('yes')} />
              </View>
            ) : (
              <View style={[styles.row, { justifyContent: 'center' }]}>
                {canSign ? <Button label={t('places.wedding.witness')} icon="pen" loading={busy === 'witness'} onPress={() => void act('witness')} /> : null}
                {step === 'witness' && witness >= 0 && w.signed[witness] ? <View style={styles.bar}><Icon name="check" size={18} color={colors.onHud} /><Text variant="captionStrong" style={styles.onHud}>{t('places.wedding.witnessed')}</Text></View> : null}
                {mine !== null && (step === 'dance' || step === 'bouquet' || step === 'photo') ? <Button label={t('places.wedding.skip')} variant="secondary" compact loading={busy === 'skip'} onPress={() => void act('skip')} /> : null}
                {mine === null && !canSign ? <Button label={t('places.wedding.roam')} variant="secondary" compact icon="walk" onPress={() => setAway(true)} /> : null}
                {mine === null && !canSign ? <Button label={t('multiplayer.interactions.clap')} variant="secondary" compact icon="sparkles" onPress={() => c.engine?.emote(c.ghost ? 'celebrate' : 'clap')} /> : null}
              </View>
            )}
          </View>
        ) : null}
        <GiftSheet c={c} visible={gift} onClose={() => setGift(false)} onGiven={(v) => state.put(v)} />
      </>
    ),
    menu: [
      ...(mine === null && !c.ghost ? [{ key: 'gift', icon: 'gift' as const, label: t('places.wedding.gifts.title'), onPress: () => setGift(true) }] : []),
      { key: 'music', icon: music ? ('volume-off' as const) : ('music' as const), label: t(music ? 'places.club.mute' : 'places.club.unmute'), onPress: () => setMusic((m) => !m) },
      page,
    ],
  };
}

/** Before the ceremony: who is missing, what is missing, and the couple's button to begin. */
function Waiting({ w, mine, busy, onStart, onDress }: { w: WeddingNow; mine: Side | null; busy: boolean; onStart: () => void; onDress: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const i = mine === 'b' ? 1 : 0;
  const other = mine === 'b' ? w.a : w.b;
  const text = mine === null
    ? t('places.wedding.soonStarts')
    : !w.dressed[i] ? t('places.wedding.needMyClothes')
    : !w.here[1 - i] ? t('places.wedding.waitingFor', { name: other.name })
    : !w.dressed[1 - i] ? t('places.wedding.needClothes', { name: other.name })
    : t('places.wedding.startNow');
  const ready = mine !== null && w.here[0] && w.here[1] && w.dressed[0] && w.dressed[1];
  return (
    <View style={styles.bar}>
      <Icon name="heart" size={18} color={colors.onHud} />
      <View style={{ flexShrink: 1 }}>
        <Text variant="captionStrong" numberOfLines={1} style={styles.onHud}>{t('places.wedding.invitationOf', { a: w.a.name, b: w.b.name })}</Text>
        <Text variant="caption" numberOfLines={2} style={styles.faint}>{text}</Text>
      </View>
      {ready ? <Button label={t('places.wedding.start')} compact loading={busy} onPress={onStart} /> : mine !== null && !w.dressed[i] ? <Button label={t('places.wedding.choose')} compact onPress={onDress} /> : null}
    </View>
  );
}

/** What the registrar says, under the picture like in a film. */
function Subtitle({ w, at, person }: { w: WeddingNow; at: number; person: (s: Side) => { name: string } }): ReactNode {
  const t = useT();
  const styles = useStyles(createStyles);
  const reduce = useReducedMotion();
  const says = (): string | null => {
    switch (w.step) {
      case 'entrance': return at > 1 && at < 9 ? t('places.wedding.lines.entrance') : null;
      case 'speech': return at < 6 ? t('places.wedding.lines.speech1') : t('places.wedding.lines.speech2', { a: w.a.name, b: w.b.name });
      case 'ask_a': return t('places.wedding.lines.ask', { name: person('a').name, partner: person('b').name });
      case 'ask_b': return t('places.wedding.lines.ask', { name: person('b').name, partner: person('a').name });
      case 'witness': return t('places.wedding.lines.witness');
      case 'sign': return t('places.wedding.lines.sign');
      case 'pronounce': return t('places.wedding.lines.pronounce');
      default: return null;
    }
  };
  const line = says();
  const title = w.step === 'dance' && at < 6 ? t('places.wedding.firstDance') : w.step === 'bouquet' && at < CATCH_AT ? t('places.wedding.bouquetTitle') : w.step === 'photo' && at < 4 ? t('places.wedding.photoTitle') : null;
  if (!line && !title) return null;
  return (
    <Animated.View key={`${w.step}:${line ?? title}`} entering={reduce ? undefined : FadeIn.duration(300)} exiting={reduce ? undefined : FadeOut.duration(200)} style={styles.line} accessibilityLiveRegion="polite" pointerEvents="none">
      {line ? <Text variant="caption" style={[styles.words, { opacity: 0.7 }]}>{t('places.wedding.registrar')}</Text> : null}
      <Text variant="bodyStrong" style={styles.words}>{line ?? title}</Text>
    </Animated.View>
  );
}

/** The bouquet on its way to the guests: out of the hand, high up, towards the one who looks. */
function Flying() {
  const way = useSharedValue(0);
  useEffect(() => {
    way.value = withTiming(1, { duration: 1300, easing: Easing.linear });
  }, [way]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, way.value * 8),
    transform: [{ translateY: -190 * Math.sin(way.value * Math.PI * 0.9) }, { rotate: `${way.value * 540}deg` }, { scale: 0.3 + way.value * 1.5 }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', alignSelf: 'center', top: '46%' }, style]}>
      <GiftArt id="gift_flowers" size={82} />
    </Animated.View>
  );
}

function Caught({ w, meId, reduce }: { w: WeddingNow; meId: string; reduce: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const name = w.bouquetPerson;
  return (
    <Animated.View pointerEvents="none" entering={reduce ? undefined : ZoomIn.springify().damping(11)} exiting={reduce ? undefined : FadeOut} style={styles.big} accessibilityLiveRegion="polite">
      <GiftArt id="gift_flowers" size={82} />
      {w.bouquetTo && name ? <Avatar name={name.name} uri={name.avatarUrl} userId={w.bouquetTo} size={64} ring /> : null}
      <Text variant="bodyStrong" style={styles.words}>{w.bouquetTo === meId ? t('places.wedding.caughtYou') : w.bouquetTo && name ? t('places.wedding.caught', { name: name.name }) : t('places.wedding.nobody')}</Text>
    </Animated.View>
  );
}

/** Three flashes, then the photograph in its white frame with both names and the day. */
function PhotoFrame({ w, at, top, bottom }: { w: WeddingNow; at: number; top: number; bottom: number }) {
  const styles = useStyles(createStyles);
  const reduce = useReducedMotion();
  const flash = FLASHES.some((f) => at >= f && at < f + 0.14) || at < 0.25;
  return (
    <>
      {at >= FLASHES[2] ? (
        <Animated.View pointerEvents="none" entering={reduce ? undefined : FadeIn} style={[styles.photo, { top, bottom }]}>
          <Text variant="heading" numberOfLines={1} style={styles.caption}>{w.a.name} &amp; {w.b.name} · {formatDate(new Date(), 'medium')}</Text>
        </Animated.View>
      ) : null}
      {flash && !reduce ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash]} /> : null}
    </>
  );
}

/** A keepsake for the couple. */
function GiftSheet({ c, visible, onClose, onGiven }: { c: PlaceContext; visible: boolean; onClose: () => void; onGiven: (w: WeddingNow) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { prices, balance } = useRoomPrices(visible);
  const refresh = useRefreshEconomy();
  const [item, setItem] = useState<GiftId>('gift_gold');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<string | null>(null);
  const price = prices?.[item] ?? 0;
  const give = async () => {
    setBusy(true);
    setError(null);
    request.current ??= newId();
    const r = await weddings.gift(c.room.room.id, item, request.current, price);
    setBusy(false);
    if (r.ok || r.code !== 'network') request.current = null;
    if (!r.ok) return setError(r.message);
    refresh();
    if (r.value) onGiven(r.value);
    onClose();
  };
  return (
    <Sheet scroll visible={visible} title={t('places.wedding.gifts.title')} onClose={onClose} dim={false}>
      <View style={styles.tiles} accessibilityRole="radiogroup">
        {GIFTS.map((id) => (
          <Pressable key={id} style={[styles.tile, id === item && styles.chosen]} onPress={() => { request.current = null; setItem(id); }} accessibilityRole="radio" accessibilityState={{ checked: id === item }} accessibilityLabel={`${t(`places.wedding.gifts.${id}`)}, ${prices?.[id] ?? ''}`}>
            <GiftArt id={id} size={56} />
            <Text variant="captionStrong">{t(`places.wedding.gifts.${id}`)}</Text>
            <Coins value={prices?.[id] ?? 0} size={13} />
          </Pressable>
        ))}
      </View>
      <Text variant="caption" tone="secondary">{t('places.wedding.gifts.keep')}</Text>
      <View style={styles.wallet}>
        <Text variant="caption" tone="secondary">{t('multiplayer.roomTime.yourCoins')}</Text>
        <Coins value={balance} size={15} />
      </View>
      {error ? <Notice tone="error" message={error} /> : null}
      <Button label={t('places.wedding.gifts.give')} loading={busy} disabled={!prices || balance < price} onPress={() => void give()} />
    </Sheet>
  );
}

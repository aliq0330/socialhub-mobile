import { memo, useCallback, useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

import { ArenaWait } from '../../../kit/arena/ArenaCards';
import { HoldButton } from '../../../kit/arena/HoldButton';
import { usePartyPart, type PartyStore } from '../../../kit/arena/partyStore';
import type { PartyHud } from '../../../kit/arena/useParty';
import { Pop } from '../../../kit/Pop';
import type { GameAudio } from '../../../kit/useGameAudio';
import { BAG, BTN } from '../engine/sim';
import { SIDES } from '../skins';

import { clockText, hintOf, type CopsHud } from './hud';

/**
 * Everything around the picture that changes while one plays. Every part follows only its own numbers (`usePartyPart`), so a breath that runs out
 * draws one bar again and not the whole view with the 3D stage in it (RULES.md J.14 c).
 */
type Store = PartyStore<CopsHud>;
export interface DisplayLook { /** Size of a small button. */ u: number; swap: boolean; /** There is a button to run. */ run: boolean; bigText: boolean; motion: boolean }

const createStyles = (t: Theme) => ({
  board: { flexDirection: 'row' as const, alignItems: 'stretch' as const, height: 48, borderRadius: 14, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.background, 0.88) },
  side: { minWidth: 62, paddingHorizontal: 12, flexDirection: 'row' as const, gap: 5, alignItems: 'center' as const, justifyContent: 'center' as const },
  mine: { position: 'absolute' as const, bottom: 4, left: 14, right: 14, height: 3, borderRadius: 2, backgroundColor: t.colors.text },
  figure: { fontSize: 27, lineHeight: 36, fontVariant: ['tabular-nums' as const] },
  time: { minWidth: 84, paddingHorizontal: 10, alignItems: 'center' as const, justifyContent: 'center' as const },
  row: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 10 },
  sign: { paddingHorizontal: 26, paddingVertical: 8, borderRadius: 18, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.9), borderWidth: 3, maxWidth: 540 },
  pill: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 7, paddingHorizontal: 14, minHeight: 34, borderRadius: 17, backgroundColor: withAlpha(t.colors.background, 0.82), maxWidth: 520 },
  center: { textAlign: 'center' as const },
  sack: { flexDirection: 'row' as const, gap: 5, paddingHorizontal: 10, height: 38, borderRadius: 19, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.78) },
  coin: { width: 24, height: 24, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 2 },
  breath: { height: 9, borderRadius: 5, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.background, 0.75), alignSelf: 'flex-end' as const },
});

/* ---- score and clock */

export const Board = memo(function Board({ store, seat }: { store: Store; /** Do I play? */ seat: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const g = usePartyPart(store, (h) => ({ ph: h?.ph, half: h?.half ?? 1, us: h?.us ?? 0, mine: h?.own?.side ?? 0, a: h?.loot[0] ?? 0, b: h?.loot[1] ?? 0 }));
  const team = (n: 0 | 1) => ({ gold: n === 0 ? g.a : g.b, side: (g.half === 3 && seat ? (n === g.us ? g.mine : 1 - g.mine) : g.half === 2 ? 1 - n : n) as 0 | 1 });
  const [us, them] = [team(g.us), team(g.us === 0 ? 1 : 0)];
  const box = (x: ReturnType<typeof team>, mine: boolean) => <View style={[styles.side, { backgroundColor: withAlpha(SIDES[x.side], 0.55) }]}><Icon name="coin" size={16} color={colors.warning} /><Text variant="title" style={styles.figure}>{x.gold}</Text>{mine ? <View style={styles.mine} /> : null}</View>;
  return (
    <View style={styles.board} pointerEvents="none" accessible accessibilityLabel={`${t('arcade.copsrobbers.us')} ${us.gold}, ${t('arcade.copsrobbers.them')} ${them.gold}`}>
      {box(us, seat)}<Clock store={store} />{box(them, false)}
    </View>
  );
});

const Clock = memo(function Clock({ store }: { store: Store }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const g = usePartyPart(store, (h) => ({ ph: h?.ph, t: h?.t ?? 0, last: h?.last ?? false }));
  return (
    <View style={styles.time} accessibilityLabel={t('games.play.timeLeft', { count: g.t })}>
      <Text variant="heading" style={{ color: g.ph === 'play' && g.t <= 10 ? colors.danger : g.last ? colors.warning : colors.text, fontVariant: ['tabular-nums'] }}>{g.ph === 'play' || g.ph === 'head' ? clockText(g.t) : '–:––'}</Text>
      {g.last ? <Text variant="captionStrong" style={{ color: colors.warning, marginTop: -6 }}>{t('arcade.copsrobbers.double')}</Text> : null}
    </View>
  );
});

/* ---- buttons */

type Press = (bit: number, down: boolean) => void;
interface ButtonProps { store: Store; size: number; press: Press }

const UseButton = memo(function UseButton({ store, size, press }: ButtonProps) {
  const t = useT();
  const { colors } = useTheme();
  const o = usePartyPart(store, (h) => ({ cop: h?.own?.side === 1, use: h?.own?.use ?? 0, fill: h?.own?.useFill ?? 8 }));
  const change = useCallback((down: boolean) => press(BTN.use, down), [press]);
  return <HoldButton icon={o.cop ? 'megaphone' : 'cloud'} label={o.use > 0 ? String(o.use) : t(o.cop ? 'arcade.copsrobbers.whistle' : 'arcade.copsrobbers.smoke')} name={t(o.cop ? 'arcade.copsrobbers.whistleName' : 'arcade.copsrobbers.smokeName')} size={{ w: size, h: size }} color={o.use > 0 ? colors.surfaceRaised : colors.primary} ink={o.use > 0 ? colors.text : colors.onPrimary} fill={o.fill < 8 ? o.fill / 8 : undefined} dim={o.use > 0} onChange={change} />;
});

const JumpButton = memo(function JumpButton({ store, size, press }: ButtonProps) {
  const t = useT();
  const { colors } = useTheme();
  const what = usePartyPart(store, (h) => h?.own?.jump ?? 0);
  const change = useCallback((down: boolean) => press(BTN.jump, down), [press]);
  const [icon, label]: [IconName, string] = what === 1 ? ['git-commit', t('arcade.copsrobbers.wire')] : what === 2 ? ['enter', t('arcade.copsrobbers.drain')] : ['arrow-up', t('arcade.copsrobbers.jump')];
  return <HoldButton icon={icon} label={label} name={t('arcade.copsrobbers.jumpName')} size={{ w: size, h: size }} color={what > 0 ? colors.success : colors.surfaceRaised} ink={what > 0 ? colors.background : colors.text} onChange={change} />;
});

const RunButton = memo(function RunButton({ store, size, press }: ButtonProps) {
  const t = useT();
  const { colors } = useTheme();
  const spent = usePartyPart(store, (h) => h?.own?.spent ?? false);
  const change = useCallback((down: boolean) => press(BTN.run, down), [press]);
  return <HoldButton icon="walk" label={t('arcade.copsrobbers.run')} name={t('arcade.copsrobbers.runName')} size={{ w: size, h: size }} color={spent ? colors.danger : colors.surfaceRaised} ink={spent ? colors.background : colors.text} dim={spent} onChange={change} />;
});

const MainButton = memo(function MainButton({ store, size, press }: ButtonProps) {
  const t = useT();
  const { colors } = useTheme();
  const o = usePartyPart(store, (h) => ({ side: h?.own?.side ?? 0, main: h?.own?.main ?? 8, prey: h?.own?.prey ?? false }));
  const change = useCallback((down: boolean) => press(BTN.main, down), [press]);
  const cop = o.side === 1;
  return <HoldButton icon={cop ? 'hand-left' : 'trending-down'} label={t(cop ? 'arcade.copsrobbers.catch' : 'arcade.copsrobbers.slide')} name={t(cop ? 'arcade.copsrobbers.catchName' : 'arcade.copsrobbers.slideName')} size={{ w: size, h: size }} color={o.main === 8 ? (cop && !o.prey ? withAlpha(SIDES[1], 0.75) : SIDES[o.side]) : colors.surfaceRaised} ink={o.main === 8 ? colors.background : colors.text} fill={o.main < 8 ? o.main / 8 : undefined} dim={o.main < 8} onChange={change} />;
});

const Breath = memo(function Breath({ store, width }: { store: Store; width: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const o = usePartyPart(store, (h) => ({ wind: (h?.own?.wind ?? 12) / 12, spent: h?.own?.spent ?? false }));
  const share = Math.round(o.wind * 100);
  return (
    <View style={[styles.breath, { width }]} accessible accessibilityLabel={t('arcade.copsrobbers.breath', { count: share })}>
      <View style={{ height: '100%', width: `${share}%`, backgroundColor: o.spent ? colors.danger : o.wind < 0.35 ? colors.warning : colors.success }} />
    </View>
  );
});

export const Buttons = memo(function Buttons({ store, look, press }: { store: Store; look: DisplayLook; press: Press }) {
  const styles = useStyles(createStyles);
  const free = usePartyPart(store, (h) => !!h?.own && h.own.jail === 0 && !h.own.held);
  if (!free) return <View />;
  const { u } = look;
  const [big, run] = [Math.round(u * 1.42), Math.round(u * 1.18)];
  const row = [styles.row, look.swap ? { flexDirection: 'row-reverse' as const } : null];
  return (
    <View style={{ gap: 9, alignItems: look.swap ? 'flex-start' : 'flex-end' }} pointerEvents="box-none">
      <View style={row} pointerEvents="box-none">
        <UseButton store={store} size={u} press={press} />
        <JumpButton store={store} size={u} press={press} />
      </View>
      <View style={row} pointerEvents="box-none">
        {look.run ? <RunButton store={store} size={run} press={press} /> : null}
        <MainButton store={store} size={big} press={press} />
      </View>
      <Breath store={store} width={big + (look.run ? run + 10 : 0)} />
    </View>
  );
});

export const Bag = memo(function Bag({ store }: { store: Store }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const o = usePartyPart(store, (h) => ({ free: !!h?.own && h.own.jail === 0 && !h.own.held, bag: h?.own?.bag ?? 0, gem: h?.own?.gem ?? false }));
  if (!o.free) return null;
  return (
    <View style={styles.sack} accessible accessibilityLabel={t('arcade.copsrobbers.bag', { count: o.bag })}>
      {Array.from({ length: BAG }, (_, i) => <View key={i} style={[styles.coin, i < o.bag ? { backgroundColor: colors.warning, borderColor: colors.warning } : { borderColor: withAlpha(colors.text, 0.35) }]}>{i < o.bag ? <Icon name="coin" size={16} color={colors.background} /> : null}</View>)}
      {o.gem ? <View style={[styles.coin, { backgroundColor: colors.info, borderColor: colors.info }]}><Icon name="diamond" size={14} color={colors.background} /></View> : null}
    </View>
  );
});

/* ---- words */

export const Hint = memo(function Hint({ store, look, style }: { store: Store; look: DisplayLook; style: StyleProp<ViewStyle> }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const g = usePartyPart(store, (h) => ({ id: hintOf(h), jail: h?.own?.jail ?? 0 }));
  if (!g.id) return null;
  return <View style={style} pointerEvents="none"><View style={styles.pill}><Text variant={look.bigText ? 'bodyStrong' : 'captionStrong'} style={styles.center}>{g.id === 'hintJail' ? t('arcade.copsrobbers.hintJail', { count: g.jail }) : t(`arcade.copsrobbers.${g.id}`)}</Text></View></View>;
});

const countOf = (h: CopsHud | null, seated: boolean): number => (h?.ph === 'head' && seated && h.own?.side === 1 ? h.t : 0);

/** The line to the server, and the count before the police may leave. */
export const Wait = memo(function Wait({ store, hud, other, motion, seated }: { store: Store; hud: Pick<PartyHud<CopsHud>, 'status' | 'error' | 'waitUntil' | 'tries'>; other: string; motion: boolean; seated: boolean }) {
  const count = usePartyPart(store, (h) => countOf(h, seated));
  return <ArenaWait hud={{ status: hud.status, count, error: hud.error, waitUntil: hud.waitUntil, tries: hud.tries }} other={other} motion={motion} />;
});

/** The clock is heard before the police may leave and in the last ten seconds. */
export function Ticks({ store, audio, seated }: { store: Store; audio: GameAudio<'tick'>; seated: boolean }) {
  const count = usePartyPart(store, (h) => countOf(h, seated));
  const last = usePartyPart(store, (h) => (h?.ph === 'play' && h.t <= 10 ? h.t : 0));
  useEffect(() => { if (count > 0) audio.play('tick', { volume: 0.8 }); }, [count, audio]);
  useEffect(() => { if (last > 0) audio.play('tick', { volume: 0.55, rate: 1.3 }); }, [last, audio]);
  return null;
}

/* ---- what just happened */

export interface SignsNow { call: { k: string; text: string; line?: string; color: string; hold: number } | null; note: { k: string; text: string; color: string } | null }
export const createSigns = (): StoreApi<SignsNow> => createStore<SignsNow>(() => ({ call: null, note: null }));

/** The big word in the middle. */
export const Signs = memo(function Signs({ signs, look, style }: { signs: StoreApi<SignsNow>; look: DisplayLook; style: StyleProp<ViewStyle> }) {
  const styles = useStyles(createStyles);
  const call = useStore(signs, (s) => s.call);
  if (!call) return null;
  return (
    <View style={style} pointerEvents="none">
      <Pop k={call.k} hold={call.hold} still={!look.motion}>
        <View style={[styles.sign, { borderColor: call.color }]}>
          <Text variant="display" style={styles.center}>{call.text}</Text>
          {call.line ? <Text variant="heading" style={styles.center}>{call.line}</Text> : null}
        </View>
      </Pop>
    </View>
  );
});

/** The line at the top. */
export const Notes = memo(function Notes({ signs, look }: { signs: StoreApi<SignsNow>; look: DisplayLook }) {
  const styles = useStyles(createStyles);
  const note = useStore(signs, (s) => s.note);
  if (!note) return null;
  return <Pop k={note.k} hold={2300} still={!look.motion}><View style={styles.pill}><Text variant={look.bigText ? 'bodyStrong' : 'captionStrong'} style={[styles.center, { color: note.color }]}>{note.text}</Text></View></Pop>;
});

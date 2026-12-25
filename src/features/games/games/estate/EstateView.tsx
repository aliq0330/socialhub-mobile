import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { formatNumber, translateDynamic, useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { useTryingSlot } from '@/features/rewards';
import { Button, Icon, Text, type IconName } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import { MatchFrame } from '../../kit/MatchFrame';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { Seats } from '../../kit/Seats';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { TimeRing } from '../../kit/TimeRing';
import { useHeld, useWide } from '../../kit/orientation';
import { useMatchKit } from '../../kit/useMatchKit';
import { usePlayback } from '../../kit/usePlayback';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { AIRPORT, FIELDS, STORM, TILES, baseRent, buildCost, regionOf, sightRent } from './engine/board';
import { BUY_LEVEL, FLIGHT_FEE, SALARY, STORM_FEE, buyPrice, landOf, rentOf, sellPrice, sightsOf, takePrice, wealth, type EstateEvent, type View as Match } from './engine/engine';
import { FLIGHT, STEP, THROW, lengthOf } from './engine/pace';
import { estateKit } from './kit';
import { SEAT_INKS } from './skins';
import { Deed, groundInk, tileName, useMoney } from './view/Deed';
import { LevelIcon } from './view/LevelIcon';
import { after, shownOf, type Shown } from './view/replay';
import { buildEstate, type EstateScene } from './view/scene';
import { showcase } from './view/showcase';

const createStyles = (t: Theme) => ({
  foot: { position: 'absolute' as const, bottom: 0, left: 0, right: 0, alignItems: 'center' as const, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: t.colors.background },
  panel: { width: '100%' as const, maxWidth: 560, paddingHorizontal: 12, paddingTop: 12, gap: 8 },
  beside: { gap: 8 },
  stacked: { flexDirection: 'column-reverse' as const, gap: 6 },
  purseTall: { flexDirection: 'column' as const, alignItems: 'stretch' as const, gap: 4 },
  row: { flexDirection: 'row' as const, gap: 8, alignItems: 'center' as const },
  over: { position: 'absolute' as const, left: 12, right: 12, top: 8, alignItems: 'center' as const },
  low: { position: 'absolute' as const, left: 12, right: 12, bottom: 34, alignItems: 'center' as const },
  call: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, maxWidth: 440, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 22, borderWidth: 2.5, backgroundColor: withAlpha(t.colors.background, 0.94) },
  card: { width: 246, borderRadius: 24, borderWidth: 3, padding: 18, gap: 8, alignItems: 'center' as const, backgroundColor: t.colors.surface },
  seal: { width: 64, height: 64, borderRadius: 32, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary },
  choice: { flex: 1, minWidth: 0, alignItems: 'center' as const, gap: 1, paddingVertical: 7, paddingHorizontal: 4, borderRadius: 16, borderWidth: 2, borderColor: 'transparent', backgroundColor: t.colors.surface },
  chip: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, minHeight: 50, paddingLeft: 7, paddingRight: 13, borderRadius: 16, borderWidth: 2, backgroundColor: t.colors.surface },
  purse: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18, backgroundColor: t.colors.surface },
});

const CARD_ICONS: Readonly<Record<string, IconName>> = {
  prize: 'trophy', refund: 'cash-outline', birthday: 'gift-outline', fine: 'alert-circle-outline', repairs: 'hammer-outline', toStart: 'flag-outline', back: 'arrow-undo-outline', toStorm: 'thunderstorm-outline', toAirport: 'airplane-outline', guest: 'bed-outline',
  coupon: 'pricetag-outline', gift: 'construct-outline', toFestival: 'musical-notes-outline', interest: 'trending-up-outline',
};
const CALLED = ['rent', 'guest', 'take', 'tax', 'festival', 'storm', 'stay', 'bankrupt', 'region', 'last', 'owe', 'present', 'gain', 'salary'] as const;

export function EstateView({ session, me, playing, offset, act, pending, onLeave, connection, fitting = false }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const money = useMoney();
  const wide = useWide(fitting);
  const kit = useMatchKit(estateKit, { inline: wide });
  const held = useHeld('estate', kit.options.hold, fitting);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const over = session.phase === 'done';
  const trying = useTryingSlot('estate');

  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<EstateScene | null>(null);
  /** Which scene is shown: a number, so that a scene made anew (another quality, another board) always gets everything again. */
  const [live, setLive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [level, setLevel] = useState<number | null>(null);
  const [deed, setDeed] = useState<number | null>(null);
  const [shown, setShown] = useState<Shown>(() => shownOf(v));
  const [call, setCall] = useState<{ k: number; text: string; color: string; icon: IconName; hold: number } | null>(null);
  const [card, setCard] = useState<{ k: number; id: string; name: string } | null>(null);

  const seatOf = (id: string) => v.players.indexOf(id);
  const ink = (id: string) => SEAT_INKS[Math.max(0, seatOf(id))]!;
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));
  const wake = () => stage.current?.wake();
  const say = (e: EstateEvent): string => {
    const vars = { name: name(e.by), other: e.other ? name(e.other) : '', place: e.tile === undefined ? '' : tileName(e.tile), amount: money(e.amount ?? 0), count: e.amount ?? 0, region: e.tile !== undefined && regionOf(e.tile) ? translateDynamic(`arcade.estate.region.${regionOf(e.tile)}`) : '' };
    const who = e.by === me ? 'you' : e.other === me ? 'me' : 'them';
    const key = `arcade.estate.say.${e.kind}`;
    if (e.kind === 'last') return t('arcade.estate.say.last');
    if (e.kind === 'rent' || e.kind === 'take' || e.kind === 'present') return translateDynamic(`${key}_${who}`, vars);
    return translateDynamic(`${key}_${who === 'you' ? 'you' : 'them'}`, vars);
  };

  const { now, pending: coming } = usePlayback(v.log, (e) => ms(lengthOf(e)), (e) => {
    // In the fitting room the match goes on behind the thing that is tried on.
    const s = trying ? null : scene.current;
    const seat = seatOf(e.by);
    const secs = ms(lengthOf(e)) / 1000;
    const amount = e.amount ?? 0;
    const icons: Partial<Record<EstateEvent['kind'], IconName>> = { rent: 'cash-outline', guest: 'bed-outline', take: 'swap-horizontal', tax: 'business-outline', festival: 'musical-notes-outline', storm: 'thunderstorm-outline', stay: 'umbrella-outline', bankrupt: 'trending-down-outline', region: 'ribbon-outline', last: 'hourglass-outline', owe: 'alert-circle-outline', present: 'gift-outline', gain: 'trending-up-outline', salary: 'flag-outline' };
    if (!trying && (CALLED as readonly string[]).includes(e.kind) && (options.rents || !['rent', 'salary', 'gain', 'present'].includes(e.kind) || e.by === me || e.other === me)) setCall({ k: e.seq, text: say(e), color: ink(e.kind === 'rent' && e.other ? e.other : e.by), icon: icons[e.kind] ?? 'flag-outline', hold: Math.max(500, secs * 1000 - 380) });
    switch (e.kind) {
      case 'roll': s?.roll(e.a!, e.b!, e.by === me, ms(THROW) / 1000); audio.play('dice', { rate: 0.94 + Math.random() * 0.12 }); break;
      case 'move':
        s?.walk(seat, e.from!, e.tile!, e.how!, ms(e.how === 'fly' ? FLIGHT : STEP) / 1000);
        if (e.how === 'fly') audio.play('plane', { volume: 0.8 });
        break;
      case 'salary': case 'gain': s?.coins('bank', { seat }, amount, secs); audio.play('cash', { volume: e.by === me ? 1 : 0.5 }); break;
      case 'pay': case 'tax': s?.coins({ seat }, 'bank', amount, secs); audio.play('rent', { volume: e.by === me ? 0.9 : 0.45 }); break;
      case 'rent':
        s?.look(e.tile!);
        s?.coins({ seat }, { seat: seatOf(e.other!) }, amount, secs);
        audio.play('rent', { volume: e.by === me || e.other === me ? 1 : 0.5, rate: amount > 400 ? 0.85 : 1 });
        if (e.by === me) feel(amount > 300 ? 'heavy' : 'bad'); else if (e.other === me) feel('good');
        break;
      case 'present': s?.coins({ seat }, { seat: seatOf(e.other!) }, amount, secs); audio.play('rent', { volume: 0.4, rate: 1.2 }); break;
      case 'buy': case 'build': case 'take':
        s?.raise(e.tile!, seat, e.level!);
        if (e.kind === 'take') s?.coins({ seat }, { seat: seatOf(e.other!) }, amount, secs);
        audio.play(e.kind === 'take' ? 'take' : e.level === 4 ? 'landmark' : e.level === 0 ? 'cash' : 'build', { volume: e.by === me ? 1 : 0.6 });
        if (e.level === 4) feel('good');
        break;
      case 'sell': s?.drop(e.tile!); s?.coins({ tile: e.tile! }, { seat }, amount, secs); audio.play('cash', { volume: 0.6 }); break;
      case 'card': if (!trying) setCard({ k: e.seq, id: e.card!, name: name(e.by) }); audio.play('card'); break;
      case 'festival': s?.festival(e.tile!); s?.look(e.tile!); audio.play('party', { volume: 0.8 }); break;
      case 'storm': s?.thunder(); s?.look(STORM); audio.play('thunder', { volume: 0.8 }); if (e.by === me) feel('heavy'); break;
      case 'bankrupt':
        for (const i of Object.keys(shown.land).map(Number)) if (shown.land[i]!.by === e.by) s?.drop(i);
        s?.out(seat); s?.look(null); audio.play('broke'); feel('heavy');
        break;
      case 'region': s?.look(e.tile!); audio.play('region', { volume: 0.8 }); if (e.by === me) feel('good'); break;
      case 'last': audio.play('last', { volume: 0.8 }); break;
      case 'win': s?.look(null); s?.celebrate(seat); audio.play(e.by === me ? 'win' : 'lose'); feel('good'); break;
      default: break;
    }
    wake();
  }, (e) => setShown((s) => after(s, e)));
  const busy = now !== null || coming.length > 0;

  // The picture always ends where the referee says: after the last movement, and when the scene has just been built.
  useEffect(() => {
    if (!live || busy) return;
    const s = scene.current;
    s?.sync({ land: trying ? showcase(v.players) : v.land, at: v.players.map((p, i) => (trying ? (p === me ? 2 : [16, 24, 8][i % 3]!) : v.at[p]!)), out: v.players.map((p) => v.out.includes(p)), seatOf: (id) => v.players.indexOf(id), festival: v.festival });
    setShown(shownOf(v));
    if (trying) return;
    s?.look(['buy', 'build', 'take'].includes(v.phase) ? v.at[v.turn]! : null);
    stage.current?.wake();
  }, [live, busy, v, trying]);

  const myTurn = playing && v.turn === me && !busy && !over && live > 0;
  const phase = myTurn ? v.phase : null;
  const here = v.at[v.turn]!;
  const cash = me ? v.cash[me]! : 0;
  const own = useMemo(() => (me ? landOf(v, me) : []), [v, me]);
  const targets = useMemo(() => (phase === 'festival' || phase === 'debt' ? own : phase === 'fly' ? Array.from({ length: FIELDS }, (_, i) => i).filter((i) => i !== AIRPORT && i !== STORM) : []), [phase, own]);

  const send = async (action: { type: string; [key: string]: unknown }) => {
    if (pending) return;
    setError(null);
    feel('pick');
    const code = await act(action);
    if (code && code !== 'duplicate') { setError(gameErrorText(code)); audio.play('bad'); feel('bad'); }
  };
  const tapTile = (i: number) => {
    if (targets.length > 0) {
      if (!targets.includes(i)) return;
      setChosen(i); audio.play('tap'); feel('tap');
    } else { setDeed((d) => (d === i ? null : i)); audio.play('tap', { volume: 0.5 }); }
  };
  const acts = useRef({ tapTile, send, audio, feel });
  acts.current = { tapTile, send, audio, feel };

  useEffect(() => { setChosen(null); setLevel(null); }, [v.seq, v.phase]);
  useEffect(() => { if (busy || phase) setDeed(null); }, [busy, phase]);
  useEffect(() => { scene.current?.offer(targets, chosen); scene.current?.ready(phase === 'roll'); stage.current?.wake(); }, [live, targets, chosen, phase]);
  useEffect(() => { scene.current?.view(String(options.view)); stage.current?.wake(); }, [live, options.view]);

  // My turn: a signal, and the throw by itself when the player wishes so.
  const told = useRef('');
  useEffect(() => {
    const key = `${v.seq}${v.phase}`;
    if (!myTurn || told.current === key) return;
    told.current = key;
    if (v.phase !== 'roll') return;
    audio.play('turn', { volume: 0.7 }); feel('tap');
    if (!options.autoRoll || v.storm[me!]! > 0) return;
    const id = setTimeout(() => void acts.current.send({ type: 'roll' }), 450);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per state of the match
  }, [myTurn, v.seq, v.phase]);
  // In the fitting room: a figure is seen from near, a trail by walking, dice by rolling.
  useEffect(() => {
    if (!trying || !live || !me) return;
    const s = scene.current;
    const seat = v.players.indexOf(me);
    let at = 2;
    const show = () => {
      if (trying === 'pawn') s?.look(2);
      else if (trying === 'dice') s?.roll(1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6), true, 1);
      else if (trying === 'trail') { const to = at === 1 ? 7 : 1; s?.walk(seat, at, to, to > at ? 'walk' : 'back', 0.24); at = to; } else s?.look(null);
      stage.current?.wake();
    };
    const first = setTimeout(show, 400);
    const id = (trying === 'dice' && motion) || trying === 'trail' ? setInterval(show, trying === 'dice' ? 5000 : 1900) : null;
    return () => { clearTimeout(first); if (id) clearInterval(id); };
  }, [trying, live, me, v.players, motion]);

  const seat = me ? Math.max(0, v.players.indexOf(me)) : 0;
  const count = v.players.length;
  const shape = `${String(options.table)}|${String(options.board)}|${String(options.sea)}|${String(options.pawn)}|${String(options.dice ?? 'classic')}|${String(options.trail ?? 'dust')}|${motion}|${trying === 'trail'}`;
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [table, board, sea, pawn, dice, trail] = shape.split('|') as [string, string, string, string, string, string];
    return buildEstate(renderer, quality, { table, board, sea, pawn, dice, trail, motion: motion || trying === 'trail', seats: count, me: seat }, {
      tile: (i) => acts.current.tapTile(i),
      tray: () => void acts.current.send({ type: 'roll' }),
      hop: (kind, strength) => {
        const a = acts.current;
        if (kind === 'die') a.feel('tap');
        else if (kind === 'step' || kind === 'land') { a.audio.play('step', { volume: 0.3 + strength * 0.45, rate: 0.92 + strength * 0.25 }); a.feel('tap'); }
      },
    });
  }, [shape, motion, count, seat, trying]);

  const title = over && v.won ? t('games.results.won', { name: name(v.won.by) }) : v.turn === me && playing ? t('games.play.yourTurn') : t('arcade.kit.turnOf', { name: name(v.turn) });
  const line = over && v.won ? translateDynamic(`arcade.estate.why.${v.won.why}`) : v.round >= v.rounds ? t('arcade.estate.lastRound') : t('arcade.estate.round', { n: v.round, all: v.rounds });
  const owner = deed !== null && shown.land[deed] ? { name: name(shown.land[deed]!.by), color: ink(shown.land[deed]!.by) } : null;

  const chips = (price: (i: number) => string, label: string) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>
      {targets.filter((i) => phase !== 'fly' || TILES[i]!.kind === 'city' || TILES[i]!.kind === 'sight' || i === 0 || chosen === i).map((i) => {
        const o = v.land[i];
        return (
          <Pressable key={i} onPress={() => tapTile(i)} accessibilityRole="button" accessibilityLabel={`${label}: ${tileName(i)}, ${price(i)}`} accessibilityState={{ selected: chosen === i }} style={[styles.chip, { borderColor: chosen === i ? colors.primary : withAlpha(groundInk(i), 0.9) }]}>
            <LevelIcon level={o ? o.level : 0} color={o ? ink(o.by) : withAlpha(colors.text, 0.35)} size={28} />
            <View><Text variant="captionStrong" numberOfLines={1}>{tileName(i)}</Text><Text variant="caption" tone="secondary" style={{ fontSize: 11 }}>{price(i)}</Text></View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
  const pass = (label = t('arcade.estate.pass')) => <Button variant="secondary" label={label} onPress={() => void send({ type: 'pass' })} disabled={pending} />;

  // Beside the picture there is no room for two buttons in a row.
  const buttons = wide ? styles.stacked : styles.row;
  const panel = () => {
    if (!playing || over || !me) return null;
    if (phase === 'roll') {
      const stuck = v.storm[me]! > 0;
      return (
        <>
          {stuck ? <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{t('arcade.estate.stormHint', { count: v.storm[me]! })}</Text> : purse}
          <View style={buttons}>
            {stuck ? <Button flex={!wide} variant="secondary" icon="umbrella-outline" label={t('arcade.estate.shelter', { amount: money(STORM_FEE) })} disabled={cash < STORM_FEE || pending} onPress={() => void send({ type: 'shelter' })} /> : null}
            <Button flex={!wide} icon="dice" label={v.doubles > 0 ? t('arcade.estate.again') : t('arcade.estate.roll')} loading={pending} onPress={() => void send({ type: 'roll' })} />
          </View>
        </>
      );
    }
    if (phase === 'buy') {
      const sight = regionOf(here) === null;
      const list = sight ? [0] : Array.from({ length: BUY_LEVEL + 1 }, (_, l) => l);
      const can = (l: number) => buyPrice(v, me, here, l) <= cash;
      const best = level ?? 0;
      return (
        <>
          <Text variant="captionStrong" numberOfLines={1} style={{ textAlign: 'center' }}>{t('arcade.estate.buyTitle', { place: tileName(here) })}{v.coupon[me]! > 0 ? ` · ${t('arcade.estate.couponUsed')}` : ''}</Text>
          <View style={styles.row}>
            {list.map((l) => (
              <Pressable key={l} disabled={!can(l)} onPress={() => { setLevel(l); audio.play('tap'); feel('tap'); }} accessibilityRole="button" accessibilityState={{ selected: best === l, disabled: !can(l) }} style={[styles.choice, best === l ? { borderColor: colors.primary } : null, can(l) ? null : { opacity: 0.4 }, sight ? { flexDirection: 'row', justifyContent: 'center', gap: 12 } : null]}>
                <LevelIcon level={sight ? 4 : l} color={ink(me)} size={30} />
                <View style={{ alignItems: 'center' }}>
                  <Text variant="captionStrong" numberOfLines={1}>{sight ? t('arcade.estate.sight') : translateDynamic(`arcade.estate.level${l}`)}</Text>
                  <Text variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 11 }}>{t('arcade.estate.rent', { amount: money(sight ? sightRent(sightsOf(v, me) + 1) : baseRent(here, l)) })}</Text>
                </View>
              </Pressable>
            ))}
          </View>
          <View style={buttons}>{pass()}<Button flex={!wide} icon="home-outline" label={t('arcade.estate.buy', { amount: money(buyPrice(v, me, here, best)) })} loading={pending} disabled={!can(best)} onPress={() => void send({ type: 'buy', level: best })} /></View>
        </>
      );
    }
    if (phase === 'build' || phase === 'take') {
      const l = v.land[here]!.level;
      const next = phase === 'build' ? l + 1 : l;
      const price = phase === 'build' ? buildCost(here, next) : takePrice(v, here);
      const rent = rentOf({ ...v, land: { ...v.land, [here]: { by: me, level: next } } }, here);
      return (
        <>
          <View style={styles.purse}>
            <LevelIcon level={l} color={ink(v.land[here]!.by)} />
            <Icon name="arrow-forward" size={18} tone="secondary" />
            <LevelIcon level={next} color={ink(me)} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="captionStrong" numberOfLines={1}>{phase === 'build' ? t('arcade.estate.buildTitle', { place: tileName(here), what: translateDynamic(`arcade.estate.level${next}`) }) : t('arcade.estate.takeTitle', { place: tileName(here), name: name(v.land[here]!.by) })}</Text>
              <Text variant="caption" tone="secondary" numberOfLines={1}>{t('arcade.estate.rentFrom', { from: money(rentOf(v, here)), to: money(rent) })}</Text>
            </View>
          </View>
          <View style={buttons}>{pass()}<Button flex={!wide} icon={phase === 'build' ? 'hammer-outline' : 'swap-horizontal'} label={t(phase === 'build' ? 'arcade.estate.build' : 'arcade.estate.take', { amount: money(price) })} loading={pending} disabled={cash < price} onPress={() => void send({ type: phase })} /></View>
        </>
      );
    }
    if (phase === 'festival') return <>{chips((i) => t('arcade.estate.rent', { amount: money(rentOf({ ...v, festival: i }, i)) }), t('arcade.estate.festivalTitle'))}<View style={buttons}>{pass()}<Button flex={!wide} icon="musical-notes-outline" label={chosen === null ? t('arcade.estate.pickCity') : t('arcade.estate.festivalGo', { place: tileName(chosen) })} disabled={chosen === null || pending} onPress={() => void send({ type: 'festival', tile: chosen })} /></View></>;
    if (phase === 'fly') return <>{chips((i) => { const o = v.land[i]; const k = TILES[i]!.kind; return o && o.by !== me ? t('arcade.estate.rent', { amount: money(rentOf(v, i)) }) : o ? t('arcade.estate.mine') : k === 'city' || k === 'sight' ? money(buyPrice(v, me, i, 0)) : i === 0 ? `+${money(SALARY)}` : ' '; }, t('arcade.estate.flyTitle'))}<View style={buttons}>{pass()}<Button flex={!wide} icon="airplane-outline" label={chosen === null ? t('arcade.estate.pickPlace') : t('arcade.estate.flyGo', { place: tileName(chosen), amount: money(FLIGHT_FEE) })} disabled={chosen === null || pending} onPress={() => void send({ type: 'fly', tile: chosen })} /></View></>;
    if (phase === 'debt') return <><Text variant="captionStrong" style={{ textAlign: 'center', color: colors.danger }}>{t('arcade.estate.debt', { amount: money((v.debt?.amount ?? 0) - cash) })}</Text>{chips((i) => money(sellPrice(v, i)), t('arcade.estate.sellTitle'))}<Button icon="cash-outline" label={chosen === null ? t('arcade.estate.pickSell') : t('arcade.estate.sell', { place: tileName(chosen), amount: money(sellPrice(v, chosen)) })} disabled={chosen === null || pending} onPress={() => void send({ type: 'sell', tile: chosen })} /></>;
    return <>{purse}<Text variant="caption" tone="secondary" style={{ textAlign: 'center' }} numberOfLines={wide ? 4 : 2}>{options.hints ? t('arcade.estate.waitHint') : ' '}</Text></>;
  };
  const mineNow = me && shown.cash[me] !== undefined ? landOf(shown, me) : [];
  const purse = me && playing ? (
    <View style={[styles.purse, wide ? styles.purseTall : null]}>
      <View style={{ flexShrink: 0 }}>
        <Text variant="caption" tone="secondary">{t('arcade.estate.purse')}</Text>
        <Text variant="title" style={{ color: colors.primary, fontVariant: ['tabular-nums'] }}>{money(Math.max(0, shown.cash[me] ?? 0))}</Text>
      </View>
      <View style={wide ? null : { flex: 1, minWidth: 0, alignItems: 'flex-end' }}>
        <Text variant="caption" tone="secondary" numberOfLines={1}>{t('arcade.estate.wealth', { amount: money(Math.max(0, wealth(shown, me))) })}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: wide ? 'flex-start' : 'flex-end', gap: 3, marginTop: 5, maxHeight: 25, overflow: 'hidden' }}>
          {mineNow.map((i) => <View key={i} style={{ width: 11, height: 11, borderRadius: 4, backgroundColor: groundInk(i), borderWidth: shown.land[i]!.level === 4 ? 2 : 0, borderColor: colors.warning }} />)}
          {mineNow.length === 0 ? <Text variant="caption" tone="secondary">{t('arcade.estate.noLand')}</Text> : null}
        </View>
      </View>
    </View>
  ) : null;

  return (
    <MatchFrame
      wide={wide} sheet={kit.sheet}
      top={<MatchTop title={title} line={line} big={options.bigText} side={wide} onLeave={onLeave} onSettings={kit.openSettings} clock={<TimeRing deadline={session.deadline} offset={offset} total={v.seconds} />} />}
      people={(
        <>
          <Seats
            me={me} motion={motion} side={wide}
            seats={v.players.map((id) => ({ person: session.players.find((p) => p.id === id)!, color: ink(id), line: shown.out.includes(id) ? t('arcade.estate.outShort') : count > 4 ? formatNumber(Math.max(0, shown.cash[id]!)) : money(Math.max(0, shown.cash[id]!)), active: v.turn === id && !over, out: shown.out.includes(id) }))}
          />
          <View style={{ paddingTop: 4 }}><StageNotice error={error} connection={connection} watching={!playing && !over} /></View>
        </>
      )}
      stage={held ? (
        <Stage3D
          key={shape} ref={stage} build={build} options={options} label={t('arcade.estate.boardLabel')}
          onReady={(s) => { scene.current = s as EstateScene; setLive((n) => n + 1); }}
        />
      ) : null}
      stageBottom={playing && !trying ? 136 + insets.bottom : 0}
      foot={playing && !over && !trying ? <View style={styles.foot}><View style={[styles.panel, { minHeight: 142 + insets.bottom, paddingBottom: insets.bottom + 12 }]}>{panel()}</View></View> : null}
      right={playing && !over && !trying ? <View style={styles.beside}>{panel()}</View> : null}
    >
      {call ? (
        <View style={styles.over} pointerEvents="none" accessibilityLiveRegion="polite">
          <Pop k={call.k} hold={call.hold} still={!motion}><View style={[styles.call, { borderColor: call.color }]}><Icon name={call.icon} size={22} color={call.color} /><Text variant="captionStrong" style={{ flexShrink: 1, fontSize: options.bigText ? 18 : 15, lineHeight: options.bigText ? 23 : 20 }}>{call.text}</Text></View></Pop>
        </View>
      ) : null}
      {card ? (
        <View style={[styles.over, { top: 0, bottom: 0, justifyContent: 'center' }]} pointerEvents="none">
          <Pop k={card.k} hold={ms(2050)} still={!motion}>
            <View style={[styles.card, { borderColor: colors.primary }]}>
              <View style={styles.seal}><Icon name={CARD_ICONS[card.id] ?? 'help-circle-outline'} size={34} color={colors.onPrimary} /></View>
              <Text variant="heading" style={{ textAlign: 'center' }}>{translateDynamic(`arcade.estate.card.${card.id}.title`)}</Text>
              <Text variant="body" tone="secondary" style={{ textAlign: 'center' }}>{translateDynamic(`arcade.estate.card.${card.id}.text`)}</Text>
              <Text variant="caption" tone="secondary">{card.name}</Text>
            </View>
          </Pop>
        </View>
      ) : null}
      {deed !== null && !busy ? <View style={styles.low} pointerEvents="box-none"><Deed tile={deed} v={v} owner={owner} onClose={() => setDeed(null)} /></View> : null}
    </MatchFrame>
  );
}

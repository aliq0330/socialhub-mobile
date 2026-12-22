import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Icon, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { Seats } from '../../kit/Seats';
import { TimeRing } from '../../kit/TimeRing';
import { useMatchKit } from '../../kit/useMatchKit';
import { usePlayback } from '../../kit/usePlayback';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { FLEET, PLACE_SECONDS, SIZE, randomFleet, specialCells, type SeaView, type Ship, type ShotEvent, type Special, type View as Match } from './engine/engine';
import { battleshipKit } from './kit';
import { seaPaint, type SeaPaint } from './skins';
import { Chart } from './view/Chart';
import { Harbour, crossing } from './view/Harbour';
import { Sea, cellName } from './view/Sea';
import { ShipArt } from './view/ShipArt';
import { RadarPulse, Shell } from './view/Shots';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  board: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 10 },
  under: { flexDirection: 'row' as const, gap: 12, alignItems: 'center' as const, paddingHorizontal: 12, width: '100%' as const, maxWidth: 560, alignSelf: 'center' as const },
  side: { flex: 1, minWidth: 0, gap: 6 },
  fleet: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 6, alignItems: 'center' as const },
  foot: { gap: 10, paddingTop: 8 },
  row: { flexDirection: 'row' as const, gap: 10, paddingHorizontal: 12, width: '100%' as const, maxWidth: 560, alignSelf: 'center' as const },
  weapon: { flex: 1, minHeight: 48, borderRadius: t.radius.md, borderWidth: 1.5, borderColor: t.colors.borderStrong, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 1, backgroundColor: t.colors.surface },
  call: { position: 'absolute' as const, left: 0, right: 0, top: '38%' as const, alignItems: 'center' as const },
  callBox: { paddingHorizontal: 26, paddingVertical: 12, borderRadius: t.radius.md, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.background, 0.9) },
});

const FLIGHT = 620;
const GAP = 170;
const AFTER = 620;

/** Which ships are still afloat, as small silhouettes. */
function Fleet({ sea, hiddenShips, cell, paint }: { sea: SeaView; hiddenShips: ReadonlySet<number>; cell: number; paint: SeaPaint }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.fleet}>
      {FLEET.map((len, i) => {
        const gone = sea.sunk.includes(i) && !hiddenShips.has(i);
        return <View key={i} style={{ opacity: gone ? 0.28 : 1 }}><ShipArt id={i} length={len} cell={cell} vertical={false} paint={paint} wreck={gone} /></View>;
      })}
    </View>
  );
}

export function BattleshipView({ session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const kit = useMatchKit(battleshipKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const seaKey = String(options.sea);
  const fleetKey = String(options.fleet ?? 'plain');
  const paint = useMemo(() => seaPaint(seaKey, fleetKey), [seaKey, fleetKey]);
  const left = playing || (me !== null && v.order.includes(me)) ? me! : v.order[0]!;
  const foe = v.order.find((p) => p !== left)!;
  const person = (id: string) => session.players.find((p) => p.id === id);
  const placing = session.phase === 'place';
  const over = v.winner !== null;

  const [area, setArea] = useState({ w: window.width, h: 0 });
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Ship[]>(() => randomFleet(Math.random));
  const [aims, setAims] = useState<number[]>([]);
  const [weapon, setWeapon] = useState<Special | null>(null);
  const [looking, setLooking] = useState<string | null>(null);
  const [call, setCall] = useState<{ k: number; text: string } | null>(null);

  const shake = useSharedValue(0);
  const shaken = useAnimatedStyle(() => ({ transform: [{ translateX: Math.sin(shake.value * 34) * 7 * shake.value }, { translateY: Math.cos(shake.value * 27) * 4 * shake.value }] }));
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const later = useCallback((fn: () => void, wait: number) => {
    const id = setTimeout(() => { timers.current.delete(id); fn(); }, wait);
    timers.current.add(id);
  }, []);
  useEffect(() => { const all = timers.current; return () => { for (const id of all) clearTimeout(id); }; }, []);

  const flight = ms(FLIGHT);
  const gap = ms(GAP);
  const length = (e: ShotEvent): number => (e.kind === 'skip' ? 0 : e.kind === 'radar' ? ms(1100) : flight + (e.cells.length - 1) * gap + ms(AFTER) + (e.sunk.length > 0 ? ms(1100) : 0));
  const { now, pending: coming } = usePlayback(v.log, length, (e) => {
    if (e.kind === 'skip') return;
    if (e.kind === 'radar') { audio.play('sonar'); feel('tap'); return; }
    audio.play('cannon', { volume: 0.7 });
    e.cells.forEach((c, i) => later(() => {
      const hit = e.hits.includes(c);
      audio.play(hit ? 'boom' : 'splash', { rate: 0.94 + ((c * 7) % 13) / 100, volume: hit ? 1 : 0.8 });
      feel(hit ? 'heavy' : 'tap');
      if (hit && motion) shake.value = withSequence(withTiming(1, { duration: 40 }), withTiming(0, { duration: 420 }));
    }, flight + i * gap));
    if (e.sunk.length > 0) later(() => {
      audio.play('sink');
      setCall({ k: e.seq, text: t('arcade.battleship.sunk', { ship: e.sunk.map((i) => t(`arcade.battleship.ship${i as 0 | 1 | 2 | 3 | 4}`)).join(', ') }) });
    }, flight + (e.cells.length - 1) * gap + ms(380));
  }, () => setAims([]));

  const inAir = coming.map((e) => e.seq).join(',');
  // What is still in the air must not be on the board yet, per sea.
  const hiddenFor = useMemo(() => {
    const make = (owner: string) => {
      const list = coming.filter((e) => e.by !== owner && e.kind !== 'radar' && e.kind !== 'skip');
      return { cells: new Set(list.flatMap((e) => e.cells)), ships: new Set(list.flatMap((e) => e.sunk)) };
    };
    return { [left]: make(left), [foe]: make(foe) } as Record<string, { cells: Set<number>; ships: Set<number> }>;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `coming` is a new array at every render; its events decide
  }, [inAir, left, foe]);

  const busy = now !== null || coming.length > 0;
  const myTurn = playing && v.turn === me && !busy && !over;

  // The big sea follows the action: the one that is shot at. A tap on the small one swaps them until the next turn.
  const followed = now && now.kind !== 'skip' ? (now.by === left ? foe : left) : over ? foe : v.turn === left ? foe : v.turn === null ? foe : left;
  const target = looking ?? (options.follow === false ? foe : followed);
  useEffect(() => { setLooking(null); setWeapon(null); }, [v.turn]);

  // Turn and end signals.
  const lastTurn = useRef(v.turn);
  useEffect(() => {
    if (busy || v.turn === lastTurn.current) return;
    lastTurn.current = v.turn;
    if (playing && v.turn === me) { audio.play('turn'); feel('pick'); }
  }, [busy, v.turn, playing, me, audio, feel]);
  const ended = useRef(over);
  useEffect(() => {
    if (!over || busy || ended.current) return;
    ended.current = true;
    const won = v.winner === left;
    audio.play(won ? 'win' : 'lose');
    feel(won ? 'good' : 'bad');
    setCall({ k: 9999, text: won ? t('arcade.battleship.victory') : t('arcade.battleship.defeat', { name: personName(session.players.find((p) => p.id === v.winner)) }) });
  }, [over, busy, v.winner, left, audio, feel, t, session.players]);

  const send = async (action: { type: string; [key: string]: unknown }) => {
    setError(null);
    const code = await act(action);
    if (code && code !== 'duplicate') {
      setError(gameErrorText(code));
      audio.play('bad');
      feel('bad');
    }
  };

  const need = v.salvo[left] ?? 1;
  const shots = new Set(v.seas[foe]?.shots.map((s) => s.cell) ?? []);
  const fire = (cells: number[]) => void send({ type: 'fire', cells });
  const onCell = (cell: number) => {
    if (!myTurn || pending || target !== foe) return;
    if (weapon) {
      if (aims[0] === cell && (options.aim === 'quick' || aims.length === 1)) { void send({ type: 'special', kind: weapon, cell }); setWeapon(null); return; }
      setAims([cell]);
      if (options.aim === 'quick') { void send({ type: 'special', kind: weapon, cell }); setWeapon(null); }
      audio.play('tick');
      return;
    }
    if (shots.has(cell)) { feel('bad'); return; }
    audio.play('tick');
    feel('pick');
    if (aims.includes(cell)) {
      if (need === 1) return fire([cell]);
      return setAims(aims.filter((c) => c !== cell));
    }
    const next = need === 1 ? [cell] : [...aims, cell].slice(-need);
    setAims(next);
    if (options.aim === 'quick' && next.length === need) fire(next);
  };
  const shoot = () => {
    if (weapon && aims.length === 1) { void send({ type: 'special', kind: weapon, cell: aims[0] }); setWeapon(null); }
    else if (aims.length === need) fire(aims);
  };

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setArea((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
  };
  const small = Math.min(118, Math.max(84, area.h * 0.22));
  const side = Math.floor(Math.max(180, Math.min(area.w - 16, 560, area.h - (placing ? 12 : small + 34))) / SIZE) * SIZE;

  const name = (id: string) => (id === me ? t('games.results.you') : personName(person(id)));
  const title = placing ? t('arcade.battleship.placing') : over && !busy ? (v.winner === left ? t('games.results.youWon') : t('games.results.won', { name: name(v.winner!) }))
    : v.turn === me ? t('games.play.yourTurn') : v.turn ? t('arcade.kit.turnOf', { name: personName(person(v.turn)) }) : t('arcade.battleship.placing');
  const ready = v.seas[left]?.ready === true;
  const line = placing ? (ready || !playing ? t('arcade.battleship.waitFleet') : options.hints ? t('arcade.battleship.placeHint') : null)
    : myTurn && options.hints ? (weapon ? t(`arcade.battleship.${weapon}Hint`) : v.mode === 'salvo' ? t('arcade.battleship.salvoHint', { count: need, chosen: aims.length }) : t('arcade.battleship.fireHint')) : t(`arcade.battleship.mode_${v.mode}`);

  const seaOf = (id: string, big: boolean) => {
    const shells = now && now.by !== id && now.kind !== 'skip' && big ? now : null;
    const cells = weapon && aims[0] !== undefined ? specialCells(weapon, aims[0]).map((cell) => ({ cell, strong: cell === aims[0] })) : aims.map((cell) => ({ cell, strong: true }));
    const s = big ? side : small;
    return (
      <Sea
        side={s} paint={paint} sea={v.seas[id]!} hidden={hiddenFor[id]!} radar={id === foe ? v.radar : undefined} aims={big && id === foe && !busy ? cells : undefined}
        letters={options.letters === true} moving={motion && options.waves === true && big} sweep={motion && options.sweep === true && big && id === foe} calm={!motion}
        onCell={big ? (id === foe && myTurn ? onCell : undefined) : () => { setLooking(id); audio.play('swap'); }}
        label={id === left ? t('arcade.battleship.mySea') : t('arcade.battleship.foeSea', { name: name(id) })}
      >
        {shells?.kind === 'radar' ? <RadarPulse key={shells.seq} cell={shells.cells[0]!} size={s / SIZE} color={paint.trim} />
          : shells?.cells.map((c, i) => <Shell key={`${shells.seq}-${c}`} cell={c} size={s / SIZE} hit={shells.hits.includes(c)} fromTop={id === left} delay={i * gap} flight={flight} burst={ms(560)} />)}
      </Sea>
    );
  };

  const seats = [left, foe].map((id) => {
    const p = person(id)!;
    const s = v.seas[id]!;
    const afloat = FLEET.length - s.sunk.filter((i) => !hiddenFor[id]!.ships.has(i)).length;
    return { person: p, color: id === left ? colors.info : colors.primary, line: placing ? (s.ready ? t('games.lobby.ready') : t('arcade.battleship.placingShort')) : t('arcade.battleship.afloat', { count: afloat }), active: v.turn === id && !over, out: !session.active.includes(id) };
  });
  const bad = crossing(draft).size > 0;
  const weapons = v.specials[left] ?? [];

  return (
    <View style={styles.root}>
      <Chart width={window.width} height={window.height} color={colors.borderStrong} />
      <MatchTop
        title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings}
        clock={<TimeRing deadline={session.deadline} offset={offset} total={placing ? PLACE_SECONDS : v.seconds} />}
      />
      <Seats seats={seats} me={me} motion={motion} />
      <View style={{ paddingTop: 6 }}><StageNotice error={error} connection={connection} watching={!playing && !over} /></View>

      <Animated.View style={[styles.board, shaken]} onLayout={onLayout}>
        {area.h > 0 ? (
          placing ? (
            playing && !ready ? (
              <Harbour side={side} paint={paint} ships={draft} letters={options.letters === true} moving={motion && options.waves === true} danger={colors.danger} onChange={setDraft} onFeel={(dropped) => { feel('pick'); audio.play(dropped ? 'place' : 'tap', { volume: 0.7 }); }} />
            ) : seaOf(left, true)
          ) : (
            <>
              {seaOf(target, true)}
              <View style={styles.under}>
                {seaOf(target === foe ? left : foe, false)}
                <View style={styles.side}>
                  <Text variant="captionStrong" tone="secondary" numberOfLines={1}>{target === foe ? t('arcade.battleship.foeFleet', { name: name(foe) }) : t('arcade.battleship.myFleet')}</Text>
                  <Fleet sea={v.seas[target]!} hiddenShips={hiddenFor[target]!.ships} cell={Math.min(15, (area.w - small - 60) / 11)} paint={paint} />
                </View>
              </View>
            </>
          )
        ) : null}
        {call ? (
          <View style={styles.call} pointerEvents="none">
            <Pop k={call.k} hold={call.k === 9999 ? 3600 : 1300} still={!motion}><View style={styles.callBox}><Text variant="title" style={{ color: colors.primaryInk, textAlign: 'center' }}>{call.text}</Text></View></Pop>
          </View>
        ) : null}
      </Animated.View>

      <View style={[styles.foot, { paddingBottom: insets.bottom + 12 }]}>
        {placing && playing && !ready ? (
          <View style={styles.row}>
            <Button label={t('arcade.battleship.shuffle')} icon="refresh" variant="secondary" flex onPress={() => { setDraft(randomFleet(Math.random)); audio.play('swap'); }} />
            <Button label={t('arcade.battleship.ready')} icon="check" flex disabled={bad} loading={pending} onPress={() => { audio.play('place'); void send({ type: 'place', ships: draft }); }} />
          </View>
        ) : null}
        {!placing && playing && v.mode === 'arsenal' ? (
          <View style={styles.row}>
            {(['radar', 'strike', 'bomb'] as const).map((w) => {
              const has = weapons.includes(w);
              const on = weapon === w;
              return (
                <Pressable
                  key={w} accessibilityRole="button" accessibilityLabel={t(`arcade.battleship.${w}`)} accessibilityState={{ selected: on, disabled: !has || !myTurn }} disabled={!has || !myTurn}
                  onPress={() => { setWeapon(on ? null : w); setAims([]); audio.play('tap'); }}
                  style={[styles.weapon, { opacity: has ? (myTurn ? 1 : 0.7) : 0.3 }, on ? { backgroundColor: colors.primary, borderColor: colors.primary } : null]}
                >
                  <Icon name={w === 'radar' ? 'radio' : w === 'strike' ? 'send' : 'target'} size={18} color={on ? colors.onPrimary : colors.primaryInk} />
                  <Text variant="captionStrong" numberOfLines={1} style={{ color: on ? colors.onPrimary : colors.text, fontSize: 11 }}>{t(`arcade.battleship.${w}`)}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        {!placing && playing && !over ? (
          <View style={styles.row}>
            <Button
              label={now && now.by === me ? t('arcade.battleship.firing') : !myTurn ? t('arcade.battleship.wait') : aims.length === (weapon ? 1 : need) ? t('arcade.battleship.fireAt', { cell: aims.map(cellName).join(' ') }) : t('arcade.battleship.choose')}
              icon="target" flex loading={pending} disabled={!myTurn || aims.length !== (weapon ? 1 : need)} onPress={shoot}
            />
          </View>
        ) : null}
      </View>
      {kit.sheet}
    </View>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import { MatchFrame } from '../../kit/MatchFrame';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { Seats } from '../../kit/Seats';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { TimeRing } from '../../kit/TimeRing';
import { useHeld, useWide } from '../../kit/orientation';
import { useScoreHold } from '../../kit/talk/desk';
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { SWEEP_MS, isSplit, lastFrame, type BowlingEvent, type View as Match } from './engine/engine';
import { ALL, SPOTS, count, roll as rollAll, speedOf, type Bang, type Result, type Throw } from './engine/physics';
import { complete, points, rowOf } from './engine/score';
import { bowlingKit } from './kit';
import { buildBowling, type BowlingScene } from './view/scene';
import { SHOES, ScoreSheet, SheetRow } from './view/ScoreSheet';

const createStyles = (t: Theme) => ({
  sheet: { paddingHorizontal: 12, paddingTop: 7 },
  over: { position: 'absolute' as const, left: 14, right: 14, top: '14%' as const, alignItems: 'center' as const },
  sign: { paddingHorizontal: 28, paddingVertical: 10, borderRadius: 22, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.85), borderWidth: 2.5 },
  deck: { position: 'absolute' as const, right: 12, top: 12, width: 78, height: 70, borderRadius: 14, backgroundColor: withAlpha(t.colors.background, 0.78), borderWidth: 1.5, borderColor: t.colors.border },
  meter: { position: 'absolute' as const, left: 14, top: 12, width: 78, borderRadius: 14, padding: 8, gap: 5, backgroundColor: withAlpha(t.colors.background, 0.78), borderWidth: 1.5, borderColor: t.colors.border },
  hint: { position: 'absolute' as const, left: 20, right: 20, bottom: 16, alignItems: 'center' as const },
  pill: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 99, backgroundColor: withAlpha(t.colors.background, 0.82) },
  spins: { position: 'absolute' as const, left: 0, right: 0, bottom: 14, flexDirection: 'row' as const, justifyContent: 'center' as const, gap: 8 },
  spin: { width: 52, height: 48, borderRadius: 16, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.82), borderWidth: 2, borderColor: t.colors.border },
  count: { position: 'absolute' as const, left: 0, right: 0, top: '30%' as const, alignItems: 'center' as const },
  card: { position: 'absolute' as const, left: 12, right: 12, bottom: 16 },
});

const SPINS = [-900, -450, 0, 450, 900] as const;
interface Mine { index: number; balls: number[]; deck: number; sent: boolean }

export function BowlingView({ session, me, playing, offset, act, onLeave, connection, fitting = false }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const wide = useWide(fitting);
  const kit = useMatchKit(bowlingKit, { inline: wide });
  const held = useHeld('bowling', kit.options.hold, fitting);
  const { options, audio, feel, motion } = kit;
  const v = session.view as Match;
  const seat = me ? v.players.indexOf(me) : -1;
  const watching = !playing || seat < 0;
  const last = lastFrame(v);
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));
  // Whoever watches sees the first player's lane in the middle.
  const order = me && seat >= 0 ? [me, ...v.players.filter((p) => p !== me)] : [...v.players];
  const laneOf = (id: string) => order.indexOf(id);

  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<BowlingScene | null>(null);
  /** Which scene is shown: a number, so that a scene made anew (another quality, another board) always gets everything again. */
  const [live, setLive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [power, setPower] = useState<number | null>(null);
  const [spin, setSpin] = useState(0);
  const [call, setCall] = useState<{ k: string; text: string; line?: string; color: string } | null>(null);
  const [, redraw] = useState(0);
  const refresh = () => redraw((n) => n + 1);
  const wake = () => stage.current?.wake();

  // My balls of this frame, as the phone knows them: the ball rolls at once, the referee rolls the same one.
  const mine = useRef<Mine>({ index: -1, balls: [], deck: ALL, sent: true });
  const moving = useRef(new Set<number>());
  if (mine.current.index !== v.index) mine.current = { index: v.index, balls: me && seat >= 0 ? [...v.sheet[me]![v.index]!] : [], deck: me && seat >= 0 ? v.deck[me]! : ALL, sent: true };
  const over = v.phase === 'done';

  const announce = (what: 'strike' | 'spare' | 'gutter' | 'split' | null, down: number, row: number) => {
    const k = `${v.index}:${mine.current.balls.length}:${what ?? down}`;
    if (what === 'strike') {
      setCall({ k, text: t('arcade.bowling.strike'), line: row >= 3 ? t('arcade.bowling.row3', { n: row }) : row === 2 ? t('arcade.bowling.row2') : undefined, color: colors.warning });
      audio.play('strike'); audio.play('cheer', { volume: 0.8 }); feel('heavy'); scene.current?.party(true);
    } else if (what === 'spare') { setCall({ k, text: t('arcade.bowling.spare'), color: colors.success }); audio.play('spare'); feel('good'); scene.current?.party(false); } else if (what === 'gutter') { setCall({ k, text: t('arcade.bowling.gutter'), color: colors.danger }); feel('bad'); } else setCall({ k, text: what === 'split' ? t('arcade.bowling.split') : t('arcade.bowling.down', { count: down }), line: what === 'split' ? t('arcade.bowling.down', { count: down }) : undefined, color: colors.primary });
  };

  const bowl = async (w: Throw) => {
    const m = mine.current;
    const s = scene.current;
    const now = Date.now() - offset;
    if (!s || watching || v.phase !== 'play' || !m.sent || s.busy(0) || complete(m.balls, last) || now < v.begun || now > v.until) return;
    setError(null);
    setCall(null);
    const from = m.deck;
    const r = rollAll(w, from, v.oil, v.rails);
    const ball = m.balls.length;
    const before = { balls: m.balls, deck: from };
    m.balls = [...m.balls, r.down];
    m.deck = r.left === 0 && last ? ALL : r.left;
    m.sent = false;
    moving.current.add(0);
    s.roll(0, w, from, complete(m.balls, last) ? ALL : m.deck, 0);
    audio.play('lane', { volume: 0.55 + (w.power / 1000) * 0.45, rate: 0.9 + (w.power / 1000) * 0.2 });
    feel('hit');
    refresh();
    wake();
    const code = await act({ type: 'roll', frame: v.index, ball, x: w.x, aim: w.aim, power: w.power, spin: w.spin });
    if (mine.current !== m) return;
    m.sent = true;
    if (code && code !== 'duplicate') { Object.assign(m, before); setError(gameErrorText(code)); s.deck(0, from); }
    refresh();
  };

  const ended = (lane: number, r: Result) => {
    moving.current.delete(lane);
    if (lane === 0 && !watching) {
      const m = mine.current;
      const fresh = m.balls.length === 1 || (last && m.balls.length > 1 && r.down === 10);
      const what = r.left === 0 ? (fresh && r.down === 10 ? 'strike' as const : 'spare' as const) : r.gutter && r.down === 0 ? 'gutter' as const : r.down > 0 && m.balls.length === 1 && isSplit(r.left) ? 'split' as const : null;
      const frames = me ? v.sheet[me]!.map((f, i) => (i === v.index ? m.balls : f)) : [];
      announce(what, r.down, rowOf(frames));
    }
    refresh();
  };

  // What the others do on their lanes.
  const seen = useRef(v.log.at(-1)?.seq ?? 0);
  useEffect(() => {
    const s = scene.current;
    if (!s || !live) return;
    for (const e of v.log as BowlingEvent[]) {
      if (e.seq <= seen.current) continue;
      seen.current = e.seq;
      if (e.kind === 'frame') { s.frame(); continue; }
      if (e.kind !== 'roll' || !e.bowl || (e.by === me && !watching)) continue;
      const lane = laneOf(e.by);
      const next = complete(v.sheet[e.by]![v.index]!, last) || (e.bowl.left === 0) ? ALL : e.bowl.left;
      if (!options.rivals && lane !== 0) s.deck(lane, next);
      else { moving.current.add(lane); s.roll(lane, e.bowl.w, e.bowl.from, next, 0); }
    }
    // A ball that rolls hides its own score until it has come to rest.
    refresh();
    wake();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- every message once
  }, [v.log, live]);

  // Countdown of the match and of the frame.
  const stamp = useRef('');
  useEffect(() => {
    if (v.phase !== 'play') return;
    const id = setInterval(() => {
      const now = Date.now() - offset;
      const k = now < v.begun ? `c${Math.ceil((v.begun - now) / 1000)}` : now > v.until ? 'off' : now > v.until - 5000 ? `e${Math.ceil((v.until - now) / 1000)}` : 'on';
      if (stamp.current === `${v.index}${k}`) return;
      stamp.current = `${v.index}${k}`;
      if (k[0] === 'c' && v.index === 0) audio.play('tick', { volume: 0.7 });
      if (k[0] === 'e' && !watching && !complete(mine.current.balls, last)) audio.play('tick', { volume: 0.8, rate: 1.3 });
      refresh();
    }, 80);
    return () => clearInterval(id);
  }, [v.phase, v.begun, v.until, v.index, offset, audio, watching, last]);

  const now = Date.now() - offset;
  const rolling = moving.current.has(0);
  useScoreHold(rolling);
  const done = complete(mine.current.balls, last);
  const can = !watching && v.phase === 'play' && now >= v.begun && now <= v.until && mine.current.sent && !rolling && !done;
  // The machine works a moment after the ball; then the next ball waits on the line.
  useEffect(() => {
    if (!can) { scene.current?.ready(false); wake(); return; }
    let id: ReturnType<typeof setTimeout>;
    const look = () => { const s = scene.current; if (s && !s.busy(0)) { s.ready(true); wake(); } else id = setTimeout(look, 60); };
    look();
    return () => clearTimeout(id);
  }, [can, live, v.index]);
  useEffect(() => { scene.current?.spin(spin); wake(); }, [spin, live]);

  const on = useRef({ bowl, ended, audio, feel });
  on.current = { bowl, ended, audio, feel };
  const colorsKey = order.map((p) => SHOES[v.players.indexOf(p)]).join(',');
  const shape = [options.hall, options.ball, options.pins, options.spin, options.guide, options.follow, options.slow, motion, v.oil, v.rails, colorsKey].map(String).join('|');
  const lastClack = useRef(0);
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [hall, ball, pins, turn, guide, follow, slow, , oil, rails, tones] = shape.split('|') as string[];
    return buildBowling(renderer, quality, { hall: hall!, ball: ball!, pins: pins!, bend: turn === 'swipe', guide: guide === 'true', follow: follow === 'true', slow: slow === 'true', motion, colors: tones!.split(','), oil: oil as Match['oil'], rails: rails === 'true' }, {
      bang: (b: Bang, own) => {
        const { audio: a, feel: f } = on.current;
        const loud = own ? 1 : 0.28;
        if (b.kind === 'pin') { if (b.power > 0.25) a.play('pins', { volume: loud * Math.min(1, 0.35 + b.power), rate: 0.94 + Math.random() * 0.12 }); if (own) f('hit'); } else if (b.kind === 'clack') {
          const at = Date.now();
          if (at - lastClack.current > 45) { lastClack.current = at; a.play('clack', { volume: loud * (0.2 + b.power * 0.7), rate: 0.85 + Math.random() * 0.35 }); }
        } else if (b.kind === 'gutter') a.play('gutter', { volume: loud });
        else if (b.kind === 'rail') a.play('clack', { volume: loud * 0.6, rate: 0.7 });
      },
      end: (lane, r) => on.current.ended(lane, r),
      bowl: (w) => { void on.current.bowl(w); },
      aim: (p) => setPower(p),
      machine: () => on.current.audio.play('machine', { volume: 0.5 }),
    });
  }, [shape, motion]);

  // The last card waits until my ball has come to rest.
  const showCard = (v.phase === 'card' || over) && !rolling;
  const fanfare = useRef(false);
  useEffect(() => {
    if (!over || !showCard || fanfare.current) return;
    fanfare.current = true;
    const best = Math.max(...v.players.map((p) => points(v.sheet[p]!)));
    const won = !me || seat < 0 || points(v.sheet[me]!) === best;
    audio.play(won ? 'win' : 'lose');
    if (won) scene.current?.party(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once at the end
  }, [over, showCard]);

  // A ball that still rolls is not on the sheet yet, so the sheet never tells the end early.
  const shown = (id: string): number[][] => {
    const f = v.sheet[id]!;
    const lane = laneOf(id);
    const own = id === me && seat >= 0 ? f.map((x, i) => (i === v.index ? mine.current.balls : x)) : f;
    return moving.current.has(lane) ? own.map((x, i) => (i === v.index ? x.slice(0, -1) : x)) : own;
  };
  /** A strike is counted when it is seen, not when the referee knows it. */
  const strikesOf = (id: string): number => {
    const x = v.sheet[id]![v.index]!;
    const rolls = moving.current.has(laneOf(id)) && (id !== me || x.length === mine.current.balls.length);
    return v.strikes[id]! - (rolls && x.at(-1) === 10 && (x.length === 1 || (last && x.at(-2) !== 0)) ? 1 : 0);
  };
  const hero = order[0]!;
  const deckNow = watching ? v.deck[hero]! : rolling ? ALL : mine.current.deck;
  const counting = v.phase === 'play' && now < v.begun && v.index === 0 ? Math.ceil((v.begun - now) / 1000) : 0;
  const line = over ? t('arcade.bowling.finished') : watching ? t('arcade.bowling.watching', { name: name(hero) }) : done || v.phase !== 'play' ? t('arcade.kit.waitingOthers') : t('arcade.bowling.ball', { n: Math.min(mine.current.balls.length + 1, last ? 3 : 2) });

  return (
    <MatchFrame
      wide={wide} sheet={kit.sheet}
      top={<MatchTop title={t('arcade.bowling.title', { n: v.index + 1, all: v.frames })} line={line} big={options.bigText} side={wide} onLeave={onLeave} onSettings={kit.openSettings} clock={v.phase === 'play' && now >= v.begun && now <= v.until ? <TimeRing deadline={new Date(v.until).toISOString()} offset={offset} total={v.seconds} /> : undefined} />}
      people={(
        <>
          <Seats me={me} motion={motion} side={wide} seats={v.players.map((id, i) => ({ person: session.players.find((p) => p.id === id)!, color: SHOES[i]!, line: v.gone.includes(id) ? t('arcade.bowling.left') : t('arcade.bowling.strikes', { count: strikesOf(id) }), score: String(points(shown(id))), active: v.phase === 'play' && rowOf(shown(id)) >= 2, out: v.gone.includes(id) }))} />
          <View style={wide ? { paddingHorizontal: 10 } : styles.sheet}><SheetRow frames={shown(hero)} color={SHOES[v.players.indexOf(hero)]!} live={over ? -1 : v.index} /></View>
          <View style={{ paddingTop: 4 }}><StageNotice error={error} connection={connection} watching={!playing && !over} /></View>
        </>
      )}
      stage={held ? (
        <Stage3D
          key={shape} ref={stage} build={build} options={options} label={t('arcade.bowling.sceneLabel', { count: count(deckNow) })}
          onReady={(s) => { const b = s as BowlingScene; scene.current = b; moving.current.clear(); order.forEach((p, i) => b.deck(i, i === 0 && !watching ? mine.current.deck : v.deck[p]!)); setLive((n) => n + 1); }}
        />
      ) : null}
      foot={<View style={{ height: insets.bottom, backgroundColor: colors.background }} />}
    >
      {!showCard ? (
        <View style={styles.deck} pointerEvents="none" accessible accessibilityLabel={t('arcade.bowling.standing', { count: count(deckNow) })}>
          {SPOTS.map(([x, z], i) => { const up = (deckNow & (1 << i)) !== 0; return <View key={i} style={{ position: 'absolute', left: 32 + (x / 0.1524) * 9.4, top: 9 + (-z - 18.288) / 0.2639 * -13 + 39, width: 10, height: 10, borderRadius: 5, backgroundColor: up ? colors.text : 'transparent', borderWidth: 1.5, borderColor: up ? colors.text : colors.borderStrong }} />; })}
        </View>
      ) : null}
      {power !== null ? (
        <View style={styles.meter} pointerEvents="none">
          <Text variant="captionStrong" style={{ fontVariant: ['tabular-nums'] }}>{t('arcade.bowling.speed', { n: Math.round(speedOf(power) * 3.6) })}</Text>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: withAlpha(colors.text, 0.18), overflow: 'hidden' }}><View style={{ height: 8, width: `${Math.max(6, power / 10)}%`, backgroundColor: power > 850 ? colors.danger : power > 350 ? colors.success : colors.warning }} /></View>
        </View>
      ) : null}
      {can && options.spin === 'buttons' ? (
        <View style={styles.spins}>
          {SPINS.map((s) => (
            <Pressable key={s} onPress={() => { setSpin(s); audio.play('tap', { volume: 0.5 }); feel('tap'); }} style={[styles.spin, spin === s ? { borderColor: colors.primary, backgroundColor: withAlpha(colors.primary, 0.25) } : null]} accessibilityRole="button" accessibilityState={{ selected: spin === s }} accessibilityLabel={t(s === 0 ? 'arcade.bowling.spinNone' : s < 0 ? 'arcade.bowling.spinLeft' : 'arcade.bowling.spinRight', { n: Math.abs(s) > 500 ? 2 : 1 })}>
              <Icon name={s === 0 ? 'arrow-up' : s < 0 ? 'return-up-back' : 'return-up-forward'} size={Math.abs(s) > 500 ? 28 : 21} color={spin === s ? colors.primary : colors.text} />
            </Pressable>
          ))}
        </View>
      ) : can && options.hints && power === null && (v.index === 0 || mine.current.balls.length === 0) ? <View style={styles.hint} pointerEvents="none"><View style={styles.pill}><Text variant="caption" style={{ textAlign: 'center' }}>{t('arcade.bowling.hint')}</Text></View></View> : null}
      {call && !showCard ? (
        <View style={styles.over} pointerEvents="none">
          <Pop k={call.k} hold={SWEEP_MS} still={!motion}>
            <View style={[styles.sign, { borderColor: call.color }]}>
              <Text variant="display" style={{ color: call.color, fontSize: 44, lineHeight: 54 }}>{call.text}</Text>
              {call.line ? <Text variant="bodyStrong">{call.line}</Text> : null}
            </View>
          </Pop>
        </View>
      ) : null}
      {counting > 0 ? <View style={styles.count} pointerEvents="none"><Pop k={`c${counting}`} still={!motion}><Text variant="display" style={{ fontSize: 110, lineHeight: 130, color: colors.primary }}>{counting}</Text></Pop></View> : null}
      {showCard ? <View style={styles.card}><ScoreSheet v={v} name={name} wide={wide} /></View> : null}
    </MatchFrame>
  );
}

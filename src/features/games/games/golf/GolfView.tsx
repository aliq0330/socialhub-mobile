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
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { LIMIT, holeOf, pointsOf, type GolfEvent, type View as Match } from './engine/engine';
import type { P2 } from './engine/holes';
import type { Bang } from './engine/physics';
import { golfKit } from './kit';
import { buildGolf, type GolfScene } from './view/scene';
import { BALL_INKS, ScoreCard } from './view/ScoreCard';

const createStyles = (t: Theme) => ({
  over: { position: 'absolute' as const, left: 14, right: 14, top: 12, alignItems: 'center' as const },
  sign: { paddingHorizontal: 22, paddingVertical: 10, borderRadius: 18, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.surface, 0.95), borderWidth: 2, borderColor: t.colors.primary },
  card: { position: 'absolute' as const, left: 12, right: 12, bottom: 20, alignItems: 'center' as const },
  power: { position: 'absolute' as const, left: 0, right: 0, bottom: 22, alignItems: 'center' as const },
  bar: { width: 220, height: 16, borderRadius: 8, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.surface, 0.8), borderWidth: 1.5, borderColor: withAlpha(t.colors.text, 0.35) },
  tool: { position: 'absolute' as const, right: 10, top: 10, width: 46, height: 46, borderRadius: 23, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.surface, 0.9) },
});
const VIEWS = ['course', 'follow', 'top'] as const;

export function GolfView({ session, me, playing, offset, act, onLeave, connection, fitting = false }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const wide = useWide(fitting);
  const kit = useMatchKit(golfKit, { inline: wide });
  const held = useHeld('golf', kit.options.hold, fitting);
  const { options, audio, feel, motion } = kit;
  const v = session.view as Match;
  const hole = holeOf(v);
  const seat = me ? v.players.indexOf(me) : -1;
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));

  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<GolfScene | null>(null);
  /** Which scene is shown: a number, so that a scene made anew (another quality, another board) always gets everything again. */
  const [live, setLive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [power, setPower] = useState(0);
  const [moving, setMoving] = useState(0);
  const [look, setLook] = useState<(typeof VIEWS)[number]>(options.view as (typeof VIEWS)[number]);
  const [call, setCall] = useState<{ k: string; text: string; line?: string; color: string } | null>(null);
  const wake = () => stage.current?.wake();
  /** My putt is on the screen before the referee has answered: its direction and strength, to know it again. */
  const early = useRef<{ angle: number; power: number } | null>(null);
  const waiting = useRef(false);

  const clock = useRef({ begun: v.begun, offset });
  clock.current = { begun: v.begun, offset };

  const say = (e: GolfEvent) => {
    const par = hole.par;
    const n = e.strokes ?? 0;
    const who = e.by === me ? '' : name(e.by);
    const text = e.up ? t('arcade.golf.lifted') : e.out === 'water' ? t('arcade.golf.water') : n === 1 ? t('arcade.golf.ace') : n < par ? t('arcade.golf.under', { n: par - n }) : n === par ? t('arcade.golf.even') : t('arcade.golf.holed', { n });
    setCall({ k: String(e.seq), text, line: who || undefined, color: BALL_INKS[v.players.indexOf(e.by)] === BALL_INKS[0] ? colors.primary : BALL_INKS[v.players.indexOf(e.by)]! });
  };

  // What the end of a roll means is said when the ball gets there, not when the message comes.
  const after = useRef(new Map<number, GolfEvent>());
  const seen = useRef(v.log.at(-1)?.seq ?? 0);
  useEffect(() => {
    const s = scene.current;
    if (!s || !live) return;
    for (const e of v.log) {
      if (e.seq <= seen.current) continue;
      seen.current = e.seq;
      if (e.kind !== 'putt' || !e.putt || !e.from) continue;
      const who = v.players.indexOf(e.by);
      after.current.set(who, e);
      const mine = e.by === me && early.current !== null;
      if (mine) { const same = early.current!; early.current = null; waiting.current = false; if (same.angle === e.putt.angle && same.power === e.putt.power) { if (!s.rolling(who)) landed.current(who); continue; } }
      const late = Math.min(1.5, Math.max(0, (Date.now() - offset - v.begun - e.putt.tick) / 1000));
      s.putt(who, e.from, e.putt, e.by === me ? 0 : late);
      setMoving((n) => n + 1);
      if (e.by !== me) audio.play('putt', { volume: 0.35 });
    }
    wake();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- every message once
  }, [v.log, live]);

  const landed = useRef((_who: number) => {});
  landed.current = (who: number) => {
    const e = after.current.get(who);
    setMoving((n) => n + 1);
    if (!e) return;
    after.current.delete(who);
    const mine = e.by === me;
    if (e.out === 'cup' || e.out === 'water' || e.up) {
      if (mine || e.out === 'cup') say(e);
      if (e.out === 'cup') { audio.play(mine ? 'good' : 'tap', { volume: mine ? 1 : 0.5 }); if (mine) { feel('good'); if ((e.strokes ?? 9) <= hole.par) scene.current?.celebrate(); } }
      else if (mine) { audio.play('bad', { volume: 0.7 }); feel('bad'); }
    }
  };
  const busy = scene.current?.rolling() ?? false;

  // A new hole is built once the last balls have come to rest.
  const built = useRef('');
  const key = `${v.index}:${hole.id}`;
  useEffect(() => {
    const s = scene.current;
    if (!s || !live || built.current === key) return;
    built.current = key;
    after.current.clear();
    early.current = null;
    s.course(hole);
    setCall({ k: key, text: t(`arcade.golf.holes.${hole.id}`), line: t('arcade.golf.intro', { n: v.index + 1, all: v.course.length, par: hole.par }), color: colors.primary });
    audio.play('swap', { volume: 0.7 });
    wake();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per hole
  }, [key, live]);

  const mine = me ? v.lies[me] : undefined;
  const canPutt = playing && live > 0 && v.phase === 'play' && !!mine && !mine.done && !busy && !waiting.current;
  useEffect(() => {
    const s = scene.current;
    if (!s || !live) return;
    s.sync(v.players.map((p) => { const l = v.lies[p]!; return l.done ? null : ([l.x, l.z] as P2); }));
    s.ready(canPutt ? seat : null);
    wake();
  }, [live, v, moving, canPutt, seat]);
  useEffect(() => { setLook(options.view as (typeof VIEWS)[number]); }, [options.view]);
  useEffect(() => { scene.current?.look(look === 'follow', look === 'top'); wake(); }, [look, live]);

  const putt = async (angle: number, p: number, tick: number) => {
    const s = scene.current;
    if (!s || !mine || !canPutt) return;
    setError(null);
    early.current = { angle, power: p };
    waiting.current = true;
    s.putt(seat, [mine.x, mine.z], { angle, power: p, tick }, 0);
    s.ready(null);
    audio.play('putt', { volume: 0.5 + p / 200 });
    feel(p > 60 ? 'hit' : 'tap');
    setMoving((n) => n + 1);
    wake();
    const code = await act({ type: 'putt', angle, power: p, tick });
    if (code && code !== 'duplicate') { early.current = null; waiting.current = false; setError(gameErrorText(code)); setMoving((n) => n + 1); }
  };

  const on = useRef({ putt, audio, feel });
  on.current = { putt, audio, feel };
  const shape = `${String(options.time)}|${String(options.wall)}|${String(options.preview)}|${String(options.trail)}|${String(options.aim)}|${String(options.ball ?? 'seat')}|${motion}`;
  const many = v.players.length;
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [time, wall, preview, trail, aim, ball] = shape.split('|') as [string, string, string, string, string, string];
    let last = 0;
    return buildGolf(renderer, quality, { time, wall, motion, preview: preview === 'true', trail: trail === 'true', anywhere: aim === 'anywhere', colors: BALL_INKS.slice(0, many), me: seat, ball }, {
      clock: () => Date.now() - clock.current.offset - clock.current.begun,
      aim: setPower,
      putt: (a, p, k) => void on.current.putt(a, p, k),
      end: (who) => landed.current(who),
      bang: (b: Bang, own) => {
        const k = on.current;
        const loud = (own ? 1 : 0.4) * Math.min(1, 0.25 + b.speed / 4);
        const at = Date.now();
        if (b.kind === 'cup') { k.audio.play('cup', { volume: own ? 1 : 0.5 }); return; }
        if (b.kind === 'water') { k.audio.play('splash', { volume: own ? 0.9 : 0.4 }); return; }
        if (b.kind === 'sand') { k.audio.play('sand', { volume: loud }); return; }
        if (b.kind === 'pipe') { k.audio.play('swap', { volume: loud }); return; }
        if (at - last < 40) return;
        last = at;
        k.audio.play(b.kind === 'post' ? 'place' : 'bump', { volume: loud, rate: b.kind === 'post' ? 1.5 : 0.95 + Math.random() * 0.12 });
        if (own && b.speed > 0.8) k.feel('tap');
      },
    });
  }, [shape, motion, many]);

  const over = v.phase === 'done';
  const showCard = (v.phase === 'card' || over) && !busy;
  const fanfare = useRef(false);
  useEffect(() => {
    if (!over || !showCard || fanfare.current) return;
    fanfare.current = true;
    const best = Math.max(...v.players.map((p) => session.scores?.[p] ?? pointsOf(v.card[p]!)));
    audio.play(!me || (session.scores?.[me] ?? 0) === best ? 'win' : 'lose');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once at the end
  }, [over, showCard]);

  const title = over ? t('arcade.golf.finished') : t('arcade.golf.title', { n: v.index + 1, name: t(`arcade.golf.holes.${hole.id}`) });
  const line = over ? null : mine?.done ? t('arcade.golf.waiting') : canPutt && options.hints ? t(options.aim === 'anywhere' ? 'arcade.golf.hintAnywhere' : 'arcade.golf.hint') : t('arcade.golf.par', { par: hole.par });
  const next = VIEWS[(VIEWS.indexOf(look) + 1) % VIEWS.length]!;

  return (
    <MatchFrame
      wide={wide} sheet={kit.sheet}
      top={<MatchTop title={title} line={line} big={options.bigText} side={wide} onLeave={onLeave} onSettings={kit.openSettings} clock={v.phase === 'play' ? <TimeRing deadline={session.deadline} offset={offset} total={v.seconds} /> : undefined} />}
      people={(
        <>
          <Seats
            me={me} motion={motion} side={wide}
            seats={v.players.map((id, i) => { const l = v.lies[id]!; const hidden = scene.current?.rolling(i); return { person: session.players.find((p) => p.id === id)!, color: i === 0 ? colors.textSecondary : BALL_INKS[i]!, line: v.gone.includes(id) ? t('arcade.golf.left') : l.done && !hidden ? (l.strokes > LIMIT ? t('arcade.golf.liftedShort') : t('arcade.golf.in', { n: l.strokes })) : t('arcade.golf.strokes', { n: l.strokes }), score: many < 4 ? String(v.card[id]!.reduce((a, n) => a + n, 0)) : undefined, active: !l.done && v.phase === 'play' && id === me, out: v.gone.includes(id) }; })}
          />
          <View style={{ paddingTop: 4 }}><StageNotice error={error} connection={connection} watching={!playing && !over} /></View>
        </>
      )}
      stage={held ? (
        <Stage3D
          key={shape} ref={stage} build={build} options={options} label={t('arcade.golf.sceneLabel', { name: t(`arcade.golf.holes.${hole.id}`), par: hole.par })}
          onReady={(s) => { scene.current = s as GolfScene; built.current = ''; setLive((n) => n + 1); }}
        />
      ) : null}
      foot={<View style={{ height: insets.bottom, backgroundColor: colors.background }} />}
    >
      <Pressable accessibilityRole="button" accessibilityLabel={t(`arcade.golf.look.${next}`)} style={styles.tool} onPress={() => { audio.play('tap'); setLook(next); }}><Icon name={look === 'top' ? 'grid' : 'eye'} size={21} color={colors.text} /></Pressable>
      {call ? (
        <View style={styles.over} pointerEvents="none">
          <Pop k={call.k} hold={1700} still={!motion}>
            <View style={[styles.sign, { borderColor: call.color }]}>
              <Text variant="title" style={{ textAlign: 'center' }}>{call.text}</Text>
              {call.line ? <Text variant="captionStrong" tone="secondary">{call.line}</Text> : null}
            </View>
          </Pop>
        </View>
      ) : null}
      {power > 0 ? (
        <View style={styles.power} pointerEvents="none">
          <View style={styles.bar}><View style={{ height: '100%', width: `${power}%`, backgroundColor: power > 78 ? colors.danger : power > 45 ? colors.warning : colors.success }} /></View>
        </View>
      ) : null}
      {showCard ? <View style={[styles.card, wide ? { bottom: 10 } : null]}><View style={{ width: '100%', maxWidth: 480 }}><ScoreCard v={v} name={name} colors={BALL_INKS} /></View></View> : null}
    </MatchFrame>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import type { RoomSnapshot } from '../../engine/types';
import { ArenaClock, ArenaStats, ArenaWait } from '../../kit/arena/ArenaCards';
import type { ArenaView } from '../../kit/arena/referee';
import { useArena, type Frame } from '../../kit/arena/useArena';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { Seats } from '../../kit/Seats';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import type { GameViewProps } from '../types';

import { placeOf } from '../../kit/arena/place';
import { CLUBS, PLACES, type Place } from './engine/places';
import { hockeySim, matchPoint, type HockeyState } from './engine/sim';
import { hockeyKit } from './kit';
import { PAINT } from './skins';
import { ClubPick } from './view/ClubPick';
import { EXTRA_COLORS, RIVAL, buildHockey, type HockeyScene } from './view/scene';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  stage: { flex: 1, minHeight: 0, marginTop: 6 },
  /** A phone on its side: the picture takes the whole screen, the two players stand beside the table. */
  whole: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
  beside: { position: 'absolute' as const, width: 176 },
  over: { position: 'absolute' as const, left: 14, right: 14, top: '34%' as const, alignItems: 'center' as const },
  choose: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const },
  sign: { paddingHorizontal: 24, paddingVertical: 8, borderRadius: 6, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.88), borderWidth: 2 },
});

/** The colour of a loaded shot. */
const FAST_TONE = '#FFB02E';

/** Both chose the same colour: the other one changes on my screen. */
const rivalColor = (mine: string, his: string): string => { const c = PAINT[his] ? his : RIVAL; return c === mine ? RIVAL : c; };

export function HockeyView({ snapshot, session, me, playing, act, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const wide = win.width > win.height * 1.2;
  const kit = useMatchKit(hockeyKit);
  const { options, audio, feel, motion } = kit;
  const look = `${String(options.color)},${String(options.mallet)}`;
  const { hud, frame } = useArena(hockeySim, { snapshot, session, playing, act }, look);
  const seat = me ? session.players.findIndex((p) => p.id === me) : -1;
  const [near, far] = seat === 1 ? [1, 0] as const : [0, 1] as const;
  const person = (n: number) => session.players[n]!;
  const name = (n: number) => (person(n).id === me ? t('games.results.you') : personName(person(n)));
  const looks = [near, far].map((n) => (hud.looks[n] ?? '').split(','));
  const mineColor = seat >= 0 ? String(options.color) : PAINT[looks[0]![0] ?? ''] ? looks[0]![0]! : 'red';
  const hisColor = rivalColor(mineColor, looks[1]![0] ?? '');

  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<HockeyScene | null>(null);
  const [call, setCall] = useState<{ k: string; text: string; line?: string; color: string } | null>(null);

  const events = (f: Frame<HockeyState>) => {
    for (const [k, kind, a, , power] of f.events) {
      if (kind === 'hit') { audio.play('puck', { volume: Math.min(1, 0.25 + power / 5), rate: 0.92 + Math.random() * 0.16 }); if (power > 1.5) feel('tap'); }
      else if (kind === 'wall') audio.play('boards', { volume: Math.min(0.9, 0.15 + power / 5), rate: 0.95 + Math.random() * 0.1 });
      else if (kind === 'goal') {
        const mine = a === near;
        const n = f.sure.score;
        setCall({ k: `g${k}`, text: t('arcade.hockey.goal'), line: matchPoint(f.sure) ? `${n[near]} : ${n[far]} · ${t('arcade.hockey.last')}` : `${n[near]} : ${n[far]}`, color: PAINT[mine ? mineColor : hisColor]! });
        audio.play('horn');
        audio.play('fall', { volume: 0.7 });
        if (mine) audio.play('cheer', { volume: 0.8 });
        feel(mine ? 'good' : 'bad');
        scene.current?.goal(mine);
      } else if (kind === 'go') audio.play('whistle', { volume: 0.5 });
      else if (kind === 'golden') { audio.play('whistle'); setCall({ k: `o${k}`, text: t('arcade.arena.goldenTitle'), line: t('arcade.arena.goldenLine'), color: colors.warning }); }
      else if (kind === 'jelly') audio.play('bubble', { volume: 0.7, rate: 0.9 + Math.random() * 0.3 });
      else if (kind === 'load') { audio.play('power', { volume: 0.7 }); if (a === seat) { feel('good'); setCall({ k: `l${k}`, text: t('arcade.hockey.load'), line: t('arcade.hockey.fastLine'), color: FAST_TONE }); } }
      else if (kind === 'fast') { audio.play('launch'); feel('good'); setCall({ k: `f${k}`, text: t('arcade.hockey.fast'), line: name(a), color: FAST_TONE }); }
      else if (kind === 'token') audio.play('tick', { volume: 0.6, rate: 1.4 });
      else if (kind[0] === 'x') {
        const i = Number(kind[1]) as 1 | 2 | 3 | 4;
        audio.play('power');
        setCall({ k: `x${k}`, text: t(`arcade.hockey.extra${i}`), line: i === 2 ? undefined : name(a), color: EXTRA_COLORS[i - 1]! });
      }
    }
  };
  const live = useRef({ frame, events, club: 0 });
  live.current = { frame, events, club: Math.max(0, CLUBS.indexOf(String(options.club) as (typeof CLUBS)[number])) };

  useEffect(() => { if (hud.count > 0) audio.play('tick', { volume: 0.8 }); }, [hud.count, audio]);
  const over = hud.result;
  useEffect(() => {
    if (!over) return;
    const won = over.won === -1 ? seat < 0 : over.won === near;
    audio.play(won ? 'win' : 'lose');
    if (won) scene.current?.goal(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once at the end
  }, [over]);

  const place = placeOf<Place>(snapshot.room.settings, PLACES, 'arcade');
  const shape = [place, options.puck, options.tail, options.flash, options.table, mineColor, hisColor, seat >= 0 ? options.mallet : (looks[0]![1] ?? ''), looks[1]![1] ?? '', options.reach, options.camera, options.trail, options.shake, motion].map(String).join('|');
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [at, puck, tail, flash, table, c0, c1, m0, m1, reach, camera, trail, shake] = shape.split('|') as string[] as [Place, ...[string, string, string, string, string, string, string, string, string, string, string, string]];
    return buildHockey(renderer, quality, { place: at, puck, tail, flash, table, colors: [c0, c1], shapes: [m0, m1], reach, camera, trail: trail === 'true', shake: shake === 'true', motion }, { frame: (dt, mine) => live.current.frame(dt, [mine[0] ?? 0, mine[1] ?? 0, live.current.club]), events: (f) => live.current.events(f) });
  }, [shape, motion]);

  const goals = Number(snapshot.room.settings.goals) || 7;
  const last = !over && hud.status === 'play' && Math.max(hud.score[0] ?? 0, hud.score[1] ?? 0) === goals - 1;
  useEffect(() => {
    if (!last) return;
    const id = setInterval(() => audio.play('heart', { volume: 0.4 }), 1200);
    return () => clearInterval(id);
  }, [last, audio]);
  const choosing = seat >= 0 && !over && hud.status === 'play' && hud.count > 0;
  const title = over ? (over.won === -1 ? t('games.results.draw') : over.won === near && seat >= 0 ? t('games.results.youWon') : t('games.results.won', { name: name(over.won) })) : t('arcade.hockey.title', { n: goals });
  const line = over ? (over.how === 'walkover' ? t('arcade.arena.walkover') : t('arcade.arena.finished')) : options.hints && seat >= 0 ? t('arcade.hockey.hint') : null;
  const seatOf = (n: number, i: number) => ({ person: person(n), color: PAINT[i === 0 ? mineColor : hisColor]!, line: i === 0 && hud.ping > 0 && seat >= 0 ? t('arcade.arena.ping', { n: hud.ping }) : t(i === 0 ? 'arcade.hockey.near' : 'arcade.hockey.far'), score: String(hud.score[n]), active: over?.won === n });
  return (
    <View style={styles.root}>
      {wide ? null : <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={over ? undefined : <ArenaClock hud={hud} />} />}
      {wide ? null : <Seats me={me} motion={motion} seats={[near, far].map(seatOf)} />}
      <View style={{ paddingTop: 4 }}><StageNotice error={null} connection={connection} watching={!playing && !over} /></View>
      <View style={wide ? styles.whole : styles.stage}>
        <Stage3D key={shape} ref={stage} build={build} options={options} label={t('arcade.hockey.sceneLabel', { a: hud.score[near], b: hud.score[far] })} onReady={(s) => { scene.current = s as HockeyScene; stage.current?.wake(); }} />
        <ArenaWait hud={hud} other={name(far)} motion={motion} />
        {choosing ? (
          <View style={[styles.choose, { bottom: wide ? Math.max(insets.bottom, 14) : 26 }]} pointerEvents="box-none">
            <ClubPick chosen={String(options.club ?? 'even')} width={Math.min(win.width - 20 - (wide ? insets.left + insets.right + 380 : 0), 480)} tint={PAINT[mineColor]!} onPick={(id) => { feel('tap'); audio.play('puck', { volume: 0.5 }); kit.set({ club: id }); }} />
          </View>
        ) : null}
        {call ? (
          <View style={styles.over} pointerEvents="none">
            <Pop k={call.k} hold={950} still={!motion}>
              <View style={[styles.sign, { borderColor: call.color }]}>
                <Text variant="display" style={{ color: call.color }}>{call.text}</Text>
                {call.line ? <Text variant="heading">{call.line}</Text> : null}
              </View>
            </Pop>
          </View>
        ) : null}
      </View>
      {wide ? (
        <>
          <MatchTop float title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={over ? undefined : <ArenaClock hud={hud} />} />
          <View style={[styles.beside, { start: Math.max(insets.left, 12), bottom: Math.max(insets.bottom, 14) }]} pointerEvents="none"><Seats side me={me} motion={motion} seats={[seatOf(near, 0)]} /></View>
          <View style={[styles.beside, { end: Math.max(insets.right, 12), top: insets.top + 70 }]} pointerEvents="none"><Seats side me={me} motion={motion} seats={[seatOf(far, 1)]} /></View>
        </>
      ) : null}
      <View style={{ height: wide ? 0 : insets.bottom, backgroundColor: colors.background }}>{kit.sheet}</View>
    </View>
  );
}

export function HockeyResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const session = snapshot.session;
  const v = session?.view as ArenaView | null | undefined;
  if (!session || !v?.how) return null;
  if (v.how === 'lost') return <Text variant="body" tone="secondary" style={{ textAlign: 'center' }}>{t('arcade.arena.lost')}</Text>;
  const st = v.result?.stats;
  if (!st?.hits) return null;
  const names = session.players.map((p) => (p.id === me ? t('games.results.you') : personName(p))) as [string, string];
  const pair = (k: string, show: (n: number) => string = String): [string, string] => { const [a = 0, b = 0] = st[k] ?? []; return [show(a), show(b)]; };
  return <ArenaStats names={names} colors={[PAINT.red!, PAINT.blue!]} rows={[{ label: t('arcade.hockey.hits'), values: pair('hits') }, { label: t('arcade.hockey.saves'), values: pair('saves') }, { label: t('arcade.hockey.fastest'), values: pair('fastest', (n) => t('arcade.hockey.speed', { n: Math.round(n * 3.6) })) }]} />;
}

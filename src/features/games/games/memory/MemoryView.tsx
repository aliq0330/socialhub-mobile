import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useWorn } from '@/features/rewards';
import { Avatar, Icon, LookArt, Text } from '@/shared/components';

import { DeskButtons } from '../../kit/talk/DeskButtons';
import { useMatchKit } from '../../kit/useMatchKit';
import { useTicking } from '../../kit/useTicking';
import { StageClose } from '../../components/StageClose';
import { StageNotice } from '../../components/StageNotice';
import { memoryView } from '../../engine/mappers';
import { useCountdown } from '../../hooks/useGameRoom';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { memoryKit } from './kit';
import { tileSide } from './rules';
import { TILE_BACKS, WALLS } from './skins';
import { FLIP_MS, Tile } from './Tile';
import { GLAZE } from './tiles';

const GAP = 3;
const GROUT = 8;
/** Frame colours of found tiles, by seat (at most four players). */
const SEAT_GLAZE = [GLAZE.coral, GLAZE.turquoise, GLAZE.ochre, GLAZE.leaf] as const;

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  head: { overflow: 'hidden' as const, paddingBottom: 12, borderBottomWidth: 4, borderBottomColor: GLAZE.turquoise },
  bar: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, paddingHorizontal: 16 },
  space: { flex: 1 },
  titles: { flexDirection: 'row' as const, alignItems: 'baseline' as const, justifyContent: 'space-between' as const, gap: 12, marginTop: 8, paddingHorizontal: 12, paddingVertical: 6, borderRadius: t.radius.md, backgroundColor: t.colors.primary },
  clock: { minWidth: 52, height: 44, paddingHorizontal: 8, borderRadius: t.radius.md, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surface },
  notice: { paddingTop: 10, paddingHorizontal: 16 },
  board: { flex: 1 },
  boardInner: { flexGrow: 1, alignItems: 'center' as const, justifyContent: 'center' as const, paddingVertical: 12 },
  wall: { padding: GROUT, borderRadius: 10, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.borderStrong, gap: GAP },
  row: { flexDirection: 'row' as const, gap: GAP },
  seats: { flexDirection: 'row' as const, gap: 8, paddingHorizontal: 14, width: '100%' as const, maxWidth: 560, alignSelf: 'center' as const },
  seat: { flex: 1, minWidth: 0, alignItems: 'center' as const, gap: 2, paddingTop: 10, paddingBottom: 8, paddingHorizontal: 6, borderRadius: t.radius.lg, borderTopWidth: 6, backgroundColor: t.colors.surface },
  name: { textAlign: 'center' as const },
});

function Clock({ deadline, offset, hidden }: { deadline: string | null; offset: number; hidden: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const left = useCountdown(hidden ? null : deadline, offset);
  if (hidden || left === null) return null;
  const secs = Math.ceil(left / 1000);
  return (
    <View style={styles.clock}>
      <Text variant="heading" style={{ color: secs <= 5 ? colors.danger : colors.primary }}>{t('games.play.timeLeft', { count: secs })}</Text>
    </View>
  );
}

/**
 * Memory as a wall of İznik tiles: closed tiles join into one pattern, an open one shows its painted motif, a found pair stays on the wall
 * framed in the finder's colour. The board layout is secret on the server; only open and found tiles carry a number.
 */
export function MemoryView({ session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const worn = useWorn('memory');
  const back = TILE_BACKS[worn.back ?? ''] ?? TILE_BACKS.iznik!;
  const wall = WALLS[worn.wall ?? ''];
  const v = memoryView(session.view);
  const [area, setArea] = useState<{ w: number; h: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alone = session.players.length <= 1;
  const mismatch = session.phase === 'mismatch';
  const myTurn = playing && v.current === me && session.phase === 'pick';
  const current = session.players.find((p) => p.id === v.current);
  const order = v.order.length > 0 ? v.order : session.players.map((p) => p.id);
  const kit = useMatchKit(memoryKit);
  const { options, audio, feel, motion, ms } = kit;
  const big = options.bigText;
  useTicking(kit, myTurn ? session.deadline : null, offset);

  // What changed on the wall is heard: a tile opened, a pair found, two that do not fit.
  const up = v.cards.filter((c) => c.state === 'up').length;
  const found = v.cards.filter((c) => c.state === 'matched').length;
  const seen = useRef({ open: up, found, mismatch, myTurn: false, over: false });
  const over = v.cards.length > 0 && v.left === 0;
  useEffect(() => {
    const was = seen.current;
    seen.current = { open: up, found, mismatch, myTurn, over };
    if (found > was.found) { audio.play('pair'); feel('good'); } else if (up > was.open) audio.play('flip', { rate: 0.95 + (up % 3) * 0.05 });
    else if (up < was.open) audio.play('close', { volume: 0.6 });
    if (mismatch && !was.mismatch) audio.play('bad', { volume: 0.4 });
    if (over && !was.over) {
      const best = Math.max(...Object.values(session.scores));
      const won = !me || !session.players.some((p) => p.id === me) || (session.scores[me] ?? 0) === best;
      audio.play(won ? 'win' : 'lose');
      feel(won ? 'good' : 'heavy');
    } else if (myTurn && !was.myTurn && !alone) { audio.play('turn', { volume: 0.5 }); feel('tap'); }
  }, [up, found, mismatch, myTurn, over, alone, me, session.players, session.scores, audio, feel]);

  const glaze = (id: string | null): string | null => (id === null ? null : (SEAT_GLAZE[Math.max(0, order.indexOf(id)) % SEAT_GLAZE.length] ?? null));

  const flip = async (index: number) => {
    setError(null);
    feel('pick');
    const code = await act({ type: 'flip', index });
    if (code && code !== 'duplicate') { setError(gameErrorText(code)); audio.play('bad'); feel('bad'); }
  };

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setArea((p) => (p && p.w === width && p.h === height ? p : { w: width, h: height }));
  };
  const frame = 2 * GROUT + 2;
  const side = area ? tileSide(Math.min(area.w, 560) - 28 - frame, area.h - 24 - frame, v.cols, v.rows, GAP) : 0;
  const rows = Array.from({ length: Math.ceil(v.cards.length / Math.max(1, v.cols)) }, (_, r) => v.cards.slice(r * v.cols, (r + 1) * v.cols));

  const line = mismatch ? t('games.memory.mismatch') : myTurn ? t('games.play.yourTurn') : alone ? t('games.memory.pairsLeft', { count: v.left }) : t('games.play.turnOf', { name: personName(current) });
  const people = [...session.players].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));

  return (
    <View style={styles.root}>
      <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
        <LookArt />
        <View style={styles.bar}>
          <StageClose onLeave={onLeave} color={colors.primary} background={colors.surface} />
          <View style={styles.space} />
          <Clock deadline={session.deadline} offset={offset} hidden={mismatch} />
          <DeskButtons size={40} background={colors.surface} color={colors.primary} />
          <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.kit.settings')} onPress={kit.openSettings} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, opacity: pressed ? 0.75 : 1 })}>
            <Icon name="gear" size={20} color={colors.primary} />
          </Pressable>
        </View>
        <View style={styles.titles}>
          <Text variant="heading" style={{ flexShrink: 1, color: colors.onLobby }} numberOfLines={1} accessibilityLiveRegion="polite">{line}</Text>
          <Text variant="caption" style={{ color: colors.onLobbyDim }}>{t('games.memory.pairsLeft', { count: v.left })}</Text>
        </View>
      </View>

      <View style={styles.notice}><StageNotice error={error} connection={connection} watching={!playing && !over} /></View>

      <View style={styles.board} onLayout={onLayout}>
        {side > 0 ? (
          <ScrollView contentContainerStyle={styles.boardInner} showsVerticalScrollIndicator={false}>
            <View style={[styles.wall, wall ? { backgroundColor: wall.ground, borderColor: wall.edge } : null]}>
              {rows.map((cards, r) => (
                <View key={r} style={styles.row}>
                  {cards.map((c, k) => {
                    const i = r * v.cols + k;
                    return (
                      <Tile
                        key={i}
                        size={side}
                        ms={motion ? ms(FLIP_MS) : 0}
                        number={options.numbers && c.state === 'down' ? i + 1 : null}
                        back={back}
                        symbol={c.state === 'down' ? null : c.symbol}
                        owner={c.state === 'matched' ? glaze(c.owner) : null}
                        disabled={!myTurn || c.state !== 'down' || pending}
                        label={c.state === 'down' ? t('games.memory.card', { index: i + 1 }) : t('games.memory.cardUp', { index: i + 1 })}
                        onPress={() => void flip(i)}
                      />
                    );
                  })}
                </View>
              ))}
            </View>
          </ScrollView>
        ) : null}
      </View>

      <View style={[styles.seats, { paddingBottom: insets.bottom + 12 }]}>
        {people.map((p) => {
          const gone = !session.active.includes(p.id);
          const turn = !alone && v.current === p.id;
          const ink = turn ? colors.onPrimary : colors.text;
          return (
            <View key={p.id} style={[styles.seat, { borderTopColor: glaze(p.id) ?? colors.border, opacity: gone ? 0.5 : 1 }, turn ? { backgroundColor: colors.primary } : null]} accessibilityState={{ selected: turn }}>
              <Avatar name={personName(p)} userId={p.id} uri={p.avatarUrl} size={34} />
              <Text variant={big ? 'bodyStrong' : 'captionStrong'} numberOfLines={1} style={[styles.name, { color: ink }]}>{p.id === me ? t('games.results.you') : personName(p)}</Text>
              <Text variant={big ? 'title' : 'heading'} style={{ color: ink }}>{session.scores[p.id] ?? 0}</Text>
              <Text variant="caption" style={[styles.name, { color: turn ? colors.onLobbyDim : colors.textSecondary }]} numberOfLines={2}>
                {gone ? t('games.play.left') : alone ? `${t('games.memory.pairs', { count: v.pairs[p.id] ?? 0 })} · ${t('games.memory.moves', { count: v.moves[p.id] ?? 0 })}` : t('games.memory.pairs', { count: v.pairs[p.id] ?? 0 })}
              </Text>
            </View>
          );
        })}
      </View>
      {kit.sheet}
    </View>
  );
}

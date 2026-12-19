import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { Icon, Text } from '@/shared/components';

import { groundTile } from '../engine/view.ts';
import type { OkeySession, SessionState } from '../client/session.ts';
import { openableGroups } from '../client/rackModel.ts';
import { relOf, tableLayout } from '../client/tableLayout.ts';
import type { Rect, Rel } from '../client/tableLayout.ts';
import type { Rack } from '../engine/assist.ts';
import { rackOf } from '../engine/assist.ts';
import type { TileId } from '../engine/tiles.ts';
import type { Seat } from '../engine/types.ts';
import { MELD_OWNER, TABLE_ART, TILE } from './art.ts';
import { MeldsView } from './MeldsView.tsx';
import { OkeyTile, TileBack } from './OkeyTile.tsx';
import { RackView } from './RackView.tsx';
import { SeatPlate } from './SeatPlate.tsx';
import { useNow } from './useNow.ts';

type T = ReturnType<typeof useT>;

interface Props {
  session: OkeySession;
  state: SessionState;
  onMenu: () => void;
  onChat: () => void;
  onAssist: () => void;
  onSeat: (seat: Seat) => void;
}

const abs = (r: Rect) => ({ position: 'absolute' as const, left: r.x, top: r.y, width: r.w, height: r.h });

/** Tile that pops in when `tileKey` changes (a new discard lands on the ground). */
function Pop({ tileKey, children }: { tileKey: number | string; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    v.setValue(0.4);
    Animated.spring(v, { toValue: 1, useNativeDriver: true, friction: 5, tension: 160 }).start();
  }, [tileKey, v]);
  return <Animated.View style={{ transform: [{ scale: v }] }}>{children}</Animated.View>;
}

/** The landscape Okey table: felt, four seats, ground piles, indicator and draw pile, melds, the rack with its buttons, and the info badges. */
export function TableView({ session, state, onMenu, onChat, onAssist, onSeat }: Props) {
  const t = useT();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const view = state.view;
  const room = state.room;
  const [selected, setSelected] = useState<TileId | null>(null);
  const L = useMemo(() => tableLayout(width, height, insets), [width, height, insets]);
  const clockOn = state.turnEndsAt > 0;
  const now = useNow(true, clockOn ? 250 : 1000);

  const rack: Rack | null = useMemo(() => (view ? (state.rack && state.rack.length === 30 ? state.rack : rackOf(view.hand, null)) : null), [view, state.rack]);

  // A tile that left the hand (thrown, laid down) cannot stay selected.
  useEffect(() => { if (selected !== null && view && !view.hand.includes(selected)) setSelected(null); }, [view, selected]);

  if (!view || !room || !rack) return null;
  const me = view.seat;
  const mine = view.turn === me && view.status === 'playing';
  const drawing = mine && view.phase === 'draw';
  const acting = mine && view.phase === 'act';
  const ground = groundTile(view);
  const is101 = view.config.mode === 'e101';
  const opened = view.opened[me] === true;
  const byPairs = view.openedByPairs[me] === true;
  const open = is101 ? openableGroups(rack, view.okey) : null;
  const clockFrac = clockOn ? Math.max(0, Math.min(1, (state.turnEndsAt - now) / 45000)) : null;
  const seatOf = (rel: Rel): Seat => (((me + rel) % 4) as Seat);
  const draw = (from: 'pile' | 'discard') => {
    if (!drawing) return;
    if (from === 'discard' && ground === null) return;
    session.move({ t: 'draw', from });
  };
  const throwTile = (id: TileId) => {
    if (!acting) return;
    setSelected(null);
    session.move({ t: 'discard', tile: id });
  };
  const bottom = tableBadges(view.config, t, view.handNo);

  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient colors={[TABLE_ART.bgA, TABLE_ART.bgB]} style={StyleSheet.absoluteFill} />
      <View style={[abs(L.felt), styles.felt]}>
        <View style={styles.gridH} /><View style={styles.gridV} />
      </View>

      {/* seats */}
      {([0, 1, 2, 3] as Rel[]).map((rel) => {
        const seat = seatOf(rel);
        const info = room.seats[seat];
        const c = tableBubbles(state, seat, now, t);
        return (
          <View key={`p${rel}`} style={abs(L.plate[rel])}>
            <SeatPlate
              seat={info}
              score={view.scores[seat] ?? 0}
              tiles={rel === 0 ? null : (view.counts[seat] ?? 0)}
              active={view.turn === seat && view.status === 'playing'}
              clock={view.turn === seat ? clockFrac : null}
              opened={view.opened[seat] === true}
              tint={MELD_OWNER[seat] ?? MELD_OWNER[0] as string}
              width={L.plate[rel].w}
              height={L.plate[rel].h}
              compact={rel === 1 || rel === 3}
              bubble={c}
              onPress={() => onSeat(seat)}
            />
          </View>
        );
      })}

      {/* hidden tiles of the others: only their number is known */}
      {([1, 2, 3] as Rel[]).map((rel) => {
        const n = Math.min(view.counts[seatOf(rel)] ?? 0, 15);
        const r = L.backs[rel];
        const horizontal = rel === 2;
        const bw = horizontal ? Math.max(10, Math.min(20, Math.floor(r.w / 12))) : Math.max(14, Math.floor(r.w / 3));
        const bh = Math.round(bw * 1.38);
        return (
          <View key={`b${rel}`} pointerEvents="none" style={[abs(r), horizontal ? styles.backsRow : styles.backsCol]}>
            {Array.from({ length: n }, (_, i) => (
              <View key={i} style={horizontal ? { marginLeft: i === 0 ? 0 : -Math.round(bw * 0.35) } : { marginTop: i === 0 ? 0 : -Math.round(bh * 0.72) }}>
                <TileBack box={{ w: bw, h: bh }} />
              </View>
            ))}
          </View>
        );
      })}

      {/* ground piles: the top tile of each, and how many lie there */}
      {([0, 1, 2, 3] as Rel[]).map((rel) => {
        const seat = seatOf(rel);
        const pile = view.discards[seat] ?? [];
        const top = pile.length ? (pile[pile.length - 1] as TileId) : null;
        const takeable = rel === 3 && drawing && top !== null;
        return (
          <Pressable key={`d${rel}`} accessibilityRole="button" accessibilityLabel={t('okey.table.ground')} disabled={!takeable} onPress={() => draw('discard')} style={[abs(L.discard[rel]), styles.slot, top === null && styles.slotEmpty, takeable && styles.slotGlow]}>
            {top !== null ? (
              <Pop tileKey={top}><OkeyTile id={top} okey={view.okey} box={L.small} /></Pop>
            ) : null}
            {pile.length > 1 ? <View style={styles.count}><Text variant="caption" style={styles.countText}>{pile.length}</Text></View> : null}
          </Pressable>
        );
      })}

      {/* indicator tile and the draw pile */}
      <View style={abs(L.indicator)} pointerEvents="none">
        <OkeyTile id={view.indicator} okey={view.okey} box={L.small} />
        <Text variant="caption" style={styles.label}>{t('okey.table.indicator')}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('okey.table.pile', { count: view.pileCount })} disabled={!drawing} onPress={() => draw('pile')} style={[abs(L.pile), drawing && styles.slotGlow, styles.slot]}>
        <TileBack box={L.small} />
        <View style={styles.count}><Text variant="caption" style={styles.countText}>{view.pileCount}</Text></View>
      </Pressable>

      {/* melds on the felt */}
      {view.melds.length ? (
        <View style={abs(L.melds)}>
          <MeldsView melds={view.melds} okey={view.okey} me={me} w={L.melds.w} h={L.melds.h} box={{ w: Math.max(14, Math.round(L.small.w * 0.72)), h: Math.max(20, Math.round(L.small.h * 0.72)) }}
            canAdd={acting && selected !== null && opened && !byPairs && view.config.mode === 'e101'}
            onAdd={(id) => { if (selected !== null) { session.move({ t: 'add', tile: selected, meld: id }); setSelected(null); } }} />
        </View>
      ) : null}

      {/* info badges (right side of the felt) */}
      <View style={[abs(L.info), styles.badges]} pointerEvents="none">
        {bottom.map((b) => (<View key={b.key} style={[styles.badge, b.tone === 'on' && styles.badgeOn, b.tone === 'fold' && styles.badgeFold]}><Text variant="caption" style={styles.badgeText} numberOfLines={1}>{b.label}</Text></View>))}
        {is101 ? <View style={styles.badge}><Text variant="caption" style={styles.badgeText} numberOfLines={1}>{t('okey.table.limit', { points: view.limit.points, pairs: view.limit.pairs })}</Text></View> : null}
      </View>

      {/* hint line */}
      <View style={[styles.hint, { left: L.felt.x + L.felt.w / 2 - 120, top: L.felt.y + L.felt.h / 2 + L.small.h / 2 + 26 }]} pointerEvents="none">
        <Text variant="caption" style={styles.hintText} numberOfLines={2}>
          {view.status !== 'playing' ? t('okey.table.handOver') : drawing ? t('okey.table.hintDraw') : acting ? (is101 && !opened ? t('okey.table.hintOpen') : t('okey.table.hintThrow')) : t('okey.table.waiting', { name: room.seats[view.turn]?.name ?? '' })}
        </Text>
      </View>

      {/* top bar */}
      <View style={[abs(L.top), styles.top]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('okey.table.menu')} onPress={onMenu} style={styles.topBtn}><Icon name="menu" size={20} color={TABLE_ART.text} /></Pressable>
        <View style={styles.topRight}>
          {state.local ? null : <Text variant="caption" style={styles.topCode}>{room.code}</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel={t('okey.table.chat')} onPress={onChat} style={styles.topBtn}><Icon name="chatbubble-ellipses-outline" size={20} color={TABLE_ART.text} /></Pressable>
          {state.link !== 'open' ? <View style={styles.topBtn}><Icon name="cloud-offline-outline" size={20} color={TABLE_ART.hurry} /></View> : null}
        </View>
      </View>

      {/* rack, its side buttons and the actions */}
      <View style={abs(L.rack)}>
        <RackView
          rack={rack}
          okey={view.okey}
          metrics={L.metrics}
          selected={selected}
          canThrow={acting}
          onSelect={setSelected}
          onRack={(next) => session.setRack(next)}
          onThrow={throwTile}
          onBlocked={() => undefined}
        />
      </View>
      {view.config.assisted ? (
        <>
          <SideButton rect={L.ciftDiz} label={t('okey.assist.pairs')} onPress={() => session.assist('pairs')} />
          <SideButton rect={L.seriDiz} label={t('okey.assist.straight')} onPress={() => session.assist('straight')} />
        </>
      ) : null}
      <View style={[styles.actions, { left: L.rack.x, width: L.rack.w, top: L.rack.y - 28 }]} pointerEvents="box-none">
        {view.config.assisted ? <Chip label={t('okey.assist.more')} onPress={onAssist} /> : null}
        {acting && selected !== null ? <Chip label={t('okey.action.throw')} primary onPress={() => throwTile(selected)} /> : null}
        {acting && selected !== null && view.config.mode === 'classic' ? <Chip label={t('okey.action.finish')} primary onPress={() => { session.move({ t: 'finish', tile: selected }); setSelected(null); }} /> : null}
        {acting && is101 && open && !byPairs && open.groups.length > 0 ? (
          <Chip label={opened ? t('okey.action.openMore', { points: open.points }) : t('okey.action.open', { points: open.points, limit: view.limit.points })} primary
            onPress={() => session.move({ t: 'open', groups: open.groups })} />
        ) : null}
        {acting && is101 && open && !opened && open.pairs.length > 0 ? (
          <Chip label={t('okey.action.openPairs', { count: open.pairs.length, limit: view.limit.pairs })} primary onPress={() => session.move({ t: 'openPairs', pairs: open.pairs })} />
        ) : null}
      </View>
    </View>
  );
}

function SideButton({ rect, label, onPress }: { rect: Rect; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[abs(rect), styles.side]}>
      <Text variant="caption" style={styles.sideText} numberOfLines={3}>{label}</Text>
    </Pressable>
  );
}

function Chip({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.chip, primary && styles.chipPrimary]}>
      <Text variant="caption" numberOfLines={1} style={[styles.chipText, primary && styles.chipTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

function emoteLabel(t: T, id: string): string {
  const labels: Record<string, string> = {
    clap: t('okey.emote.clap'), laugh: t('okey.emote.laugh'), wow: t('okey.emote.wow'), sad: t('okey.emote.sad'),
    angry: t('okey.emote.angry'), thumb: t('okey.emote.thumb'), fire: t('okey.emote.fire'), gg: t('okey.emote.gg'),
  };
  return labels[id] ?? id;
}

function tableBubbles(state: SessionState, seat: Seat, now: number, t: T): string | null {
  const nowMs = Math.max(now, Date.now());
  const e = [...state.emotes].reverse().find((x) => x.seat === seat && nowMs - x.at < 4000);
  const c = [...state.chat].reverse().find((x) => x.seat === seat && nowMs - x.at < 5000);
  if (e && (!c || e.at >= c.at)) return emoteLabel(t, e.emote);
  return c ? c.text : null;
}

function tableBadges(c: { mode: string; team: boolean; fold: boolean; assisted: boolean; hands: number }, t: T, handNo: number) {
  const out: { key: string; label: string; tone?: 'on' | 'fold' }[] = [
    { key: 'team', label: c.team ? t('okey.badge.team') : t('okey.badge.single') },
    { key: 'assist', label: c.assisted ? t('okey.badge.assisted') : t('okey.badge.plain'), tone: c.assisted ? 'on' : undefined },
  ];
  if (c.fold) out.push({ key: 'fold', label: t('okey.badge.fold'), tone: 'fold' });
  out.push({ key: 'hand', label: t('okey.badge.hand', { no: handNo, total: c.hands }) });
  return out;
}

const styles = StyleSheet.create({
  felt: { borderRadius: 16, backgroundColor: TABLE_ART.feltB, borderWidth: 3, borderColor: TABLE_ART.rim, overflow: 'hidden' },
  gridH: { position: 'absolute', left: 0, right: 0, top: '50%', height: 1, backgroundColor: TABLE_ART.grid },
  gridV: { position: 'absolute', top: 0, bottom: 0, left: '50%', width: 1, backgroundColor: TABLE_ART.grid },
  slot: { alignItems: 'center', justifyContent: 'center' },
  slotEmpty: { borderRadius: 6, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.22)' },
  slotGlow: { borderRadius: 6, borderWidth: 2, borderColor: TILE.select },
  count: { position: 'absolute', right: -6, bottom: -6, minWidth: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: TABLE_ART.rim, alignItems: 'center' },
  countText: { color: TABLE_ART.text, fontSize: 11, lineHeight: 15, fontWeight: '700' },
  label: { position: 'absolute', bottom: -18, left: -24, right: -24, textAlign: 'center', color: TABLE_ART.textDim, fontSize: 10 },
  backsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  backsCol: { alignItems: 'center', justifyContent: 'flex-start', overflow: 'hidden' },
  badges: { gap: 4, alignItems: 'flex-end' },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 9, backgroundColor: TABLE_ART.badge, borderWidth: 1, borderColor: TABLE_ART.plateEdge },
  badgeOn: { backgroundColor: '#1F7A52' },
  badgeFold: { backgroundColor: '#A8342F' },
  badgeText: { color: TABLE_ART.text, fontSize: 11, lineHeight: 15, fontWeight: '700' },
  hint: { position: 'absolute', width: 240, alignItems: 'center' },
  hintText: { color: TABLE_ART.textDim, textAlign: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  topCode: { color: TABLE_ART.textDim, fontWeight: '700', letterSpacing: 1 },
  topBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: TABLE_ART.badge, borderWidth: 1, borderColor: TABLE_ART.plateEdge },
  side: { borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#C98E3C', borderWidth: 2, borderColor: '#E7B766', padding: 2 },
  sideText: { color: '#2B1A05', fontWeight: '800', textAlign: 'center', fontSize: 12, lineHeight: 15 },
  actions: { position: 'absolute', flexDirection: 'row', justifyContent: 'flex-end', gap: 6, height: 26 },
  chip: { height: 26, paddingHorizontal: 10, borderRadius: 13, justifyContent: 'center', backgroundColor: TABLE_ART.badge, borderWidth: 1, borderColor: TABLE_ART.plateEdge },
  chipPrimary: { backgroundColor: TILE.select, borderColor: TILE.select },
  chipText: { color: TABLE_ART.text, fontWeight: '700', fontSize: 12, lineHeight: 16 },
  chipTextPrimary: { color: '#2B1A05' },
});

import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { displayText, useGameLook, useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Avatar, Icon, LookArt, Text } from '@/shared/components';

import type { Person } from '../../engine/types';
import { gameName } from '../../labels';

import { boardStuff, type BoardStuff } from './boards';
import type { ScoreRow, ScoreTable } from './types';

const ROW = 46;
const HEAD = 26;
const NAME_LEAST = 152;
const TOTAL = 66;

const createStyles = (t: Theme) => ({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: withAlpha(t.colors.background, 0.55) },
  middle: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: 12 },
  head: { overflow: 'hidden' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 60, paddingLeft: 16, paddingRight: 6 },
  close: { width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const },
  group: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, minHeight: 38, paddingHorizontal: 12, marginTop: 6 },
  bar: { width: 7, height: 24, borderRadius: 4 },
  row: { height: ROW, flexDirection: 'row' as const, alignItems: 'center' as const },
  who: { gap: 8, paddingLeft: 10, paddingRight: 6 },
  rank: { width: 18, textAlign: 'center' as const, color: t.colors.textMuted },
  names: { flex: 1, minWidth: 0 },
  tag: { fontSize: 11, lineHeight: 14, color: t.colors.textSecondary },
  cell: { textAlign: 'center' as const, fontVariant: ['tabular-nums' as const], color: t.colors.text, paddingHorizontal: 3 },
  label: { textAlign: 'center' as const, color: t.colors.textSecondary, fontSize: 11, lineHeight: 14, paddingHorizontal: 3 },
  total: { width: TOTAL, textAlign: 'center' as const, fontVariant: ['tabular-nums' as const] },
  note: { padding: 12, paddingTop: 8, textAlign: 'center' as const, color: t.colors.textSecondary },
});

const longest = (list: readonly (string | number)[]): number => list.reduce<number>((a, x) => Math.max(a, String(x).length), 0);

/** The scoreboard over a match, in the game's own colours, letters and material. */
export function ScoreSheet({ gameId, table, people, onClose, onPerson }: { gameId: string; table: ScoreTable | null; people: ReadonlyMap<string, Person>; onClose: () => void; onPerson?: (id: string) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const theme = useTheme();
  const { colors } = theme;
  const look = useGameLook();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [width, setWidth] = useState(0);
  const screen = useWindowDimensions();
  // Two teams stand beside each other on a phone on its side.
  const pair = screen.width > screen.height && screen.width > 640 && table?.groups.length === 2;
  const stuff = boardStuff(gameId);
  const onHead = look?.colors.onHeader ?? colors.text;
  const rows = table?.groups.flatMap((g) => g.rows) ?? [];
  const cells = (table?.columns ?? []).map((c, i) => Math.min(92, Math.max(40, 7 * Math.max(longest([c]) * 0.92, longest(rows.map((r) => r.cells[i] ?? '')) * 1.35) + 14)));
  return (
    <Animated.View entering={FadeIn.duration(120)} exiting={FadeOut.duration(120)} style={StyleSheet.absoluteFill}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('games.talk.close')} />
      <View style={[styles.middle, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8, paddingLeft: insets.left + 12, paddingRight: insets.right + 12 }]} pointerEvents="box-none">
        <Animated.View entering={still ? undefined : ZoomIn.duration(180)} style={{ width: '100%', maxWidth: pair ? 760 : 560, maxHeight: '100%' }} accessibilityViewIsModal>
          <Board stuff={stuff}>
            <View style={styles.head}>
              <LookArt quiet />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[displayText(theme), { color: onHead, fontSize: 21, lineHeight: 28 }]}>{t('arcade.score.title')}</Text>
                <Text variant="caption" numberOfLines={1} style={{ color: look?.colors.onHeaderDim ?? colors.textSecondary }}>{[gameName(gameId), table?.now].filter(Boolean).join(' · ')}</Text>
              </View>
              <Pressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('games.talk.close')}><Icon name="close" size={22} color={onHead} /></Pressable>
            </View>
            {!table ? <Text variant="body" style={[styles.note, { paddingVertical: 28 }]}>{t('arcade.score.empty')}</Text> : (
              <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} showsVerticalScrollIndicator={false} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
                {width > 0 && pair ? (
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    {table.groups.map((g, i) => <View key={i} style={{ width: (width - 12) / 2 }}><Table table={{ ...table, groups: [g] }} width={(width - 12) / 2} cells={cells} stuff={stuff} people={people} onPerson={onPerson} /></View>)}
                  </View>
                ) : null}
                {width > 0 && !pair ? <Table table={table} width={width} cells={cells} stuff={stuff} people={people} onPerson={onPerson} /> : null}
                <Text variant="caption" style={styles.note}>{table.note}</Text>
              </ScrollView>
            )}
          </Board>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

/** Names and totals stay, the columns between them can be pushed when there are many. */
function Table({ table, width, cells, stuff, people, onPerson }: { table: ScoreTable; width: number; cells: readonly number[]; stuff: BoardStuff; people: ReadonlyMap<string, Person>; onPerson?: (id: string) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const theme = useTheme();
  const { colors } = theme;
  const totals = table.total !== '';
  const wanted = cells.reduce((a, b) => a + b, 0);
  const middle = Math.min(wanted, Math.max(0, width - NAME_LEAST - (totals ? TOTAL : 0)));
  const names = width - middle - (totals ? TOTAL : 0);
  const line = { borderTopWidth: stuff === 'chalk' ? 1.5 : 1, borderTopColor: withAlpha(colors.text, stuff === 'paper' ? 0.22 : 0.13), borderStyle: stuff === 'chalk' || stuff === 'cloth' ? ('dashed' as const) : ('solid' as const) };
  const ground = (r: ScoreRow) => ({ backgroundColor: r.mine ? withAlpha(colors.primary, 0.16) : undefined, opacity: r.out ? 0.55 : 1 });
  const head = HEAD;
  return (
    <>
      {table.groups.map((g, n) => (
        <View key={n}>
          {g.title ? (
            <View style={[styles.group, g.color ? { backgroundColor: withAlpha(g.color, 0.2) } : null]} accessible accessibilityLabel={[g.title, g.total, g.lead ? t('arcade.score.leader') : null].filter((x) => x !== null && x !== undefined).join(', ')}>
              {g.color ? <View style={[styles.bar, { backgroundColor: g.color }]} /> : null}
              <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{g.title}</Text>
              {g.lead ? <Icon name="trophy" size={17} color={colors.primaryInk} /> : null}
              {g.total !== undefined ? <Text style={[displayText(theme), styles.total, { color: colors.text, fontSize: 25, lineHeight: 32, marginRight: -12 }]}>{g.total}</Text> : null}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row' }}>
            <View style={{ width: names }}>
              <View style={{ height: head, justifyContent: 'center' }}><Text style={[styles.label, { textAlign: 'left', paddingLeft: 12 }]}>{t('arcade.score.player')}</Text></View>
              {g.rows.map((r, k) => {
                const p = r.who ? people.get(r.who) : undefined;
                const said = [r.name, r.tag, r.lead ? t('arcade.score.leader') : null, ...table.columns.map((c, i) => `${c} ${r.cells[i] ?? ''}`), totals ? `${table.total} ${r.total}` : null].filter(Boolean).join(', ');
                return (
                  <Pressable key={r.key} disabled={!p || !onPerson} onPress={() => p && onPerson?.(p.id)} accessibilityRole={p && onPerson ? 'button' : 'text'} accessibilityLabel={said} style={[styles.row, styles.who, line, ground(r)]}>
                    {g.title ? null : <Text variant="captionStrong" style={styles.rank}>{k + 1}</Text>}
                    <View style={r.color ? { borderRadius: 18, borderWidth: 2.5, borderColor: r.color } : null}><Avatar name={r.name} userId={p?.id} uri={p?.avatarUrl ?? null} size={28} /></View>
                    <View style={styles.names}>
                      <Text variant={r.mine ? 'bodyStrong' : 'body'} numberOfLines={1} style={{ fontSize: 14.5, lineHeight: 19 }}>{r.name}</Text>
                      {r.tag ? <Text numberOfLines={1} style={styles.tag}>{r.tag}</Text> : null}
                    </View>
                    {r.lead && !g.title ? <Icon name="trophy" size={14} color={colors.primaryInk} /> : null}
                  </Pressable>
                );
              })}
            </View>
            {middle > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ width: middle }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                <View>
                  <View style={[styles.row, { height: head }]}>{table.columns.map((c, i) => <Text key={i} numberOfLines={2} style={[styles.label, { width: cells[i] }]}>{c}</Text>)}</View>
                  {g.rows.map((r) => <View key={r.key} style={[styles.row, line, ground(r)]}>{r.cells.map((c, i) => <Text key={i} variant="body" numberOfLines={1} style={[styles.cell, { width: cells[i], fontSize: 14 }]}>{c}</Text>)}</View>)}
                </View>
              </ScrollView>
            ) : null}
            {totals ? (
              <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                <View style={{ height: head, justifyContent: 'center' }}><Text numberOfLines={2} style={[styles.label, { width: TOTAL }]}>{table.total}</Text></View>
                {g.rows.map((r) => (
                  <View key={r.key} style={[styles.row, line, ground(r)]}>
                    <Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit style={[styles.total, { color: r.lead ? colors.primaryInk : colors.text, fontSize: typeof r.total === 'number' || /\d/.test(r.total) ? 18 : 13, lineHeight: 26 }]}>{r.total}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </View>
      ))}
    </>
  );
}

/** The frame: a sheet of paper, a wooden board, a panel of lights, a blackboard. Only the game's own colours are used. */
function Board({ stuff, children }: { stuff: BoardStuff; children: ReactNode }) {
  const { colors } = useTheme();
  const look = useGameLook();
  const edge = look?.colors.header ?? colors.surface;
  const light = look?.colors.lineStrong ?? colors.border;
  const shape = {
    paper: { borderRadius: 6, borderWidth: 1.5, borderColor: light },
    wood: { borderRadius: 16, borderWidth: 9, borderColor: edge },
    led: { borderRadius: 12, borderWidth: 4, borderColor: colors.text },
    chalk: { borderRadius: 8, borderWidth: 7, borderColor: light },
    stone: { borderRadius: 4, borderWidth: 3, borderColor: light },
    marquee: { borderRadius: 20, borderWidth: 12, borderColor: edge },
    metal: { borderRadius: 10, borderWidth: 7, borderColor: light },
    glass: { borderRadius: 26, borderWidth: 1.5, borderColor: withAlpha(colors.text, 0.35) },
    cloth: { borderRadius: 14, borderWidth: 6, borderColor: edge },
    cloud: { borderRadius: 34, borderWidth: 5, borderColor: withAlpha(colors.text, 0.85) },
  }[stuff];
  return (
    <View style={{ flexShrink: 1 }}>
      <View style={[{ overflow: 'hidden', flexShrink: 1, backgroundColor: stuff === 'glass' ? withAlpha(colors.surfaceRaised, 0.95) : colors.surface }, shape]}>{children}</View>
      <Trim stuff={stuff} edge={colors.primary} line={colors.text} />
    </View>
  );
}

const BULBS = 13;
/** Small things on the frame: lamps, rivets, a seam, the second line of cut stone, dots of light. */
function Trim({ stuff, edge, line }: { stuff: BoardStuff; edge: string; line: string }) {
  if (stuff === 'marquee' || stuff === 'led') {
    const size = stuff === 'marquee' ? 6 : 3;
    const lamps = Array.from({ length: stuff === 'marquee' ? BULBS : BULBS * 2 }, (_, i) => <View key={i} style={{ width: size, height: size, borderRadius: size, backgroundColor: i % 2 ? edge : withAlpha(edge, 0.5) }} />);
    const row = { position: 'absolute' as const, left: 18, right: 18, flexDirection: 'row' as const, justifyContent: 'space-between' as const };
    const off = stuff === 'marquee' ? 3 : 6;
    return <View style={StyleSheet.absoluteFill} pointerEvents="none">{stuff === 'marquee' ? <><View style={[row, { top: off }]}>{lamps}</View><View style={[row, { bottom: off }]}>{lamps}</View></> : <View style={[row, { bottom: off }]}>{lamps}</View>}</View>;
  }
  if (stuff === 'metal') {
    const rivet = { position: 'absolute' as const, width: 5, height: 5, borderRadius: 3, backgroundColor: line, opacity: 0.65 };
    return <View style={StyleSheet.absoluteFill} pointerEvents="none"><View style={[rivet, { left: 4, top: 4 }]} /><View style={[rivet, { right: 4, top: 4 }]} /><View style={[rivet, { left: 4, bottom: 4 }]} /><View style={[rivet, { right: 4, bottom: 4 }]} /></View>;
  }
  const seam = stuff === 'cloth' ? { margin: 2.5, borderRadius: 11, borderWidth: 1, borderStyle: 'dashed' as const, opacity: 0.6 } : stuff === 'stone' ? { margin: 6, borderRadius: 2, borderWidth: 1, opacity: 0.28 } : stuff === 'wood' ? { margin: 6.5, borderRadius: 10, borderWidth: 1, opacity: 0.3 } : null;
  return seam ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderColor: line }, seam]} /> : null;
}

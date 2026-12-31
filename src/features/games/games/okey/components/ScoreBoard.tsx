import { useEffect, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useT } from '@/core/i18n';
import { Icon, Text } from '@/shared/components';

import type { TableState } from '../client/table.ts';
import type { Seat } from '../engine/types.ts';
import { shownScores } from '../engine/view.ts';
import { MELD_OWNER, SCORE_ART } from './art.ts';
import { tableRules } from './labels.ts';

const NAME_W = 118;
const CELL_W = 52;
const TOTAL_W = 64;

/**
 * The scoreboard as part of the table (not a full-screen sheet): a kahvehane score card in a wooden frame, laid over the felt.
 * Every seat, every hand of the game (also before the first hand is over) and the total; the leader's total is circled in red pen.
 * Lowest wins in 101, highest in classic. Tapping outside the card or the close button puts it away.
 */
export function ScoreBoard({ visible, onClose, state }: { visible: boolean; onClose: () => void; state: TableState }) {
  const t = useT();
  const { width, height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const [pop] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!visible) { pop.setValue(0); return; }
    if (reduce) { pop.setValue(1); return; }
    Animated.spring(pop, { toValue: 1, useNativeDriver: true, friction: 7, tension: 120 }).start();
  }, [visible, reduce, pop]);

  const v = state.view;
  if (!visible) return null;
  const classic = v.config.mode === 'classic';
  const hands = Math.max(v.config.hands, v.history.length, v.handNo);
  const seats = [0, 1, 2, 3] as Seat[];
  const scores = shownScores(v);
  const best = classic ? Math.max(...scores) : Math.min(...scores);
  const played = v.history.length;
  const live = v.status === 'playing';
  const tableW = NAME_W + hands * CELL_W + TOTAL_W;
  const cardW = Math.min(width - 72, tableW + 28);
  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Pressable accessibilityRole="button" accessibilityLabel={t('okey.score.close')} onPress={onClose} style={[StyleSheet.absoluteFill, styles.dim]} />
      <View style={styles.centre} pointerEvents="box-none">
        <Animated.View style={[styles.frame, { width: cardW, maxHeight: height - 56, opacity: pop, transform: [{ scale }] }]}>
          <View style={styles.head}>
            <Icon name="podium-outline" size={16} color={SCORE_ART.title} />
            <Text variant="bodyStrong" numberOfLines={1} style={styles.title}>{t('okey.table.scores')}</Text>
            <Text variant="caption" numberOfLines={1} style={styles.handNo}>{live ? t('okey.score.handOf', { no: v.handNo, of: hands }) : ''}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('okey.score.close')} onPress={onClose} hitSlop={10} style={styles.close}>
              <Icon name="close" size={16} color={SCORE_ART.frameDark} />
            </Pressable>
          </View>
          <View style={styles.paper}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} bounces={false}>
              <View>
                <View style={[styles.row, styles.headRow]}>
                  <View style={styles.name} />
                  {Array.from({ length: hands }, (_, h) => (
                    <Text key={h} variant="caption" numberOfLines={1} style={[styles.cell, styles.colHead, h === played && live && styles.nowText]}>{t('okey.score.hand', { no: h + 1 })}</Text>
                  ))}
                  <Text variant="caption" numberOfLines={1} style={[styles.total, styles.colHead]}>{t(v.config.team ? 'okey.score.team' : 'okey.score.total')}</Text>
                </View>
                {seats.map((s) => {
                  const lead = scores[s] === best && played > 0;
                  return (
                    <View key={s} style={styles.row}>
                      <View style={styles.name}>
                        <View style={[styles.dot, { backgroundColor: MELD_OWNER[s] ?? MELD_OWNER[0] }]} />
                        <Text variant={s === v.seat ? 'bodyStrong' : 'body'} numberOfLines={1} style={styles.ink}>{state.seats[s]?.name ?? ''}</Text>
                      </View>
                      {Array.from({ length: hands }, (_, h) => {
                        const d = v.history[h]?.deltas[s];
                        const now = h === played && live;
                        return (
                          <View key={h} style={[styles.cellBox, now && styles.nowCol]}>
                            <Text variant="body" numberOfLines={1} style={[styles.cell, d === undefined ? styles.inkDim : styles.ink]}>
                              {d === undefined ? (now ? '…' : '–') : `${d > 0 && classic ? '+' : ''}${d}`}
                            </Text>
                          </View>
                        );
                      })}
                      <View style={styles.totalBox}>
                        <View style={lead ? styles.circle : undefined}>
                          <Text variant="bodyStrong" numberOfLines={1} style={[styles.totalText, lead && styles.lead]}>{scores[s]}</Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
            <Text variant="caption" style={styles.note}>{classic ? t('okey.score.ruleClassic') : t('okey.score.rule101')}</Text>
            <Text variant="caption" style={styles.rules}>{[...tableRules(t, v.config), ...(state.code === null ? [] : [state.code])].join(' · ')}</Text>
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: SCORE_ART.dim },
  centre: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  frame: {
    backgroundColor: SCORE_ART.frame, borderRadius: 14, padding: 7, paddingTop: 0,
    borderWidth: 2, borderColor: SCORE_ART.frameLight, borderBottomColor: SCORE_ART.frameDark, borderRightColor: SCORE_ART.frameDark,
    shadowColor: SCORE_ART.shadow, shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 12,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 38, paddingHorizontal: 6 },
  title: { color: SCORE_ART.title, flexShrink: 1 },
  handNo: { color: SCORE_ART.title, opacity: 0.8, flex: 1 },
  close: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: SCORE_ART.paper },
  paper: { backgroundColor: SCORE_ART.paper, borderRadius: 8, paddingHorizontal: 10, paddingTop: 4, paddingBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 34, borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: SCORE_ART.line },
  headRow: { minHeight: 26 },
  name: { width: NAME_W, flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  cellBox: { width: CELL_W, alignSelf: 'stretch', justifyContent: 'center' },
  nowCol: { backgroundColor: SCORE_ART.paperNow },
  cell: { width: CELL_W, textAlign: 'center' },
  colHead: { color: SCORE_ART.inkDim },
  nowText: { color: SCORE_ART.inkRed },
  totalBox: { width: TOTAL_W, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderLeftColor: SCORE_ART.line, alignSelf: 'stretch' },
  total: { width: TOTAL_W, textAlign: 'center' },
  totalText: { color: SCORE_ART.ink, textAlign: 'center', minWidth: 30 },
  circle: { borderWidth: 2, borderColor: SCORE_ART.inkRed, borderRadius: 14, paddingHorizontal: 6, transform: [{ rotate: '-4deg' }] },
  lead: { color: SCORE_ART.inkRed },
  ink: { color: SCORE_ART.ink, flexShrink: 1 },
  inkDim: { color: SCORE_ART.inkDim },
  note: { color: SCORE_ART.inkDim, marginTop: 6 },
  rules: { color: SCORE_ART.inkDim },
});

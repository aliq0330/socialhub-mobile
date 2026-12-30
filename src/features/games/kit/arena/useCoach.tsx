import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { translateDynamic, useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

import { createCoach, type CoachStep } from './coach';
import type { Input } from './types';

const KEY = (id: string) => `games.${id}.coach.v1`;
const createStyles = (t: Theme) => ({
  spot: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const },
  card: { flexDirection: 'row' as const, alignItems: 'center' as const, alignSelf: 'center' as const, gap: 10, minHeight: 44, paddingLeft: 14, paddingRight: 4, borderRadius: 22, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.background, 0.88) },
  hint: { alignSelf: 'center' as const, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: withAlpha(t.colors.background, 0.74) },
  dots: { flexDirection: 'row' as const, gap: 4 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: withAlpha(t.colors.text, 0.28) },
  on: { backgroundColor: t.colors.primary },
  skip: { minWidth: 44, minHeight: 44, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: 8 },
});

/** The very first match against the computer teaches the buttons. `see` takes every input on its way to the match; `show` gives the step to do now, or else the game's own hint, over the picture: under the display (`top`) of an upright phone, on its side between the stick and the buttons (`bottom` points above the edge). */
export function useCoach(id: string, active: boolean, steps: readonly CoachStep[], top: number, bottom = 10): { see<I extends Input>(input: I): I; on: boolean; show(hint: string | null | undefined, big?: boolean): React.ReactNode } {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = win.width > win.height * 1.05;
  const [at, setAt] = useState(-1);
  const coach = useMemo(() => createCoach(steps), [steps]);
  const on = useRef(false);
  useEffect(() => {
    if (!active || at !== -1) return;
    let alive = true;
    AsyncStorage.getItem(KEY(id)).then((v) => { if (alive) setAt(v ? steps.length + 1 : 0); }).catch(() => {});
    return () => { alive = false; };
  }, [active, at, id, steps.length]);
  on.current = active && at >= 0 && at < steps.length;
  const see = useCallback(<I extends Input>(input: I): I => { if (on.current && coach.feed(input, Date.now())) setAt(coach.at); return input; }, [coach]);
  const over = at >= steps.length;
  useEffect(() => {
    if (!over) return;
    void AsyncStorage.setItem(KEY(id), '1').catch(() => {});
    const timer = setTimeout(() => setAt(steps.length + 1), 1800);
    return () => clearTimeout(timer);
  }, [over, id, steps.length]);
  const show = active && at >= 0 && at <= steps.length;
  const spot = [styles.spot, wide ? { bottom: Math.max(insets.bottom, 10) - 10 + bottom } : { top }];
  const most = wide ? Math.max(270, win.width - 440) : win.width - 24;
  const card = show ? (
    <View style={spot} pointerEvents="box-none">
    <View style={[styles.card, { maxWidth: most }]} accessibilityLiveRegion="polite">
      {over ? <Icon name="checkmark-circle" size={20} color={colors.success} /> : <View style={styles.dots}>{steps.map((s, i) => <View key={s.key} style={[styles.dot, i <= at && styles.on]} />)}</View>}
      <Text variant="bodyStrong" style={{ flexShrink: 1, paddingVertical: 6 }}>{over ? t('arcade.kit.coachDone') : translateDynamic(`arcade.${id}.coach.${steps[at]!.key}`)}</Text>
      {over ? <View style={{ width: 8 }} /> : <Pressable accessibilityRole="button" onPress={() => setAt(steps.length + 1)} style={styles.skip}><Text variant="captionStrong" tone="secondary">{t('arcade.kit.coachSkip')}</Text></Pressable>}
    </View>
    </View>
  ) : null;
  return { see, on: card !== null, show: (hint, big) => card ?? (hint ? <View style={spot} pointerEvents="none"><HintLine key={hint.replace(/\d+/g, '')} text={hint} big={big} most={most} /></View> : null) };
}

/** A hint is read once and then gives the picture back; one that counts down stays as long as it counts. */
function HintLine({ text, big, most }: { text: string; big?: boolean; most: number }) {
  const styles = useStyles(createStyles);
  const [seen, setSeen] = useState(false);
  useEffect(() => { setSeen(false); const timer = setTimeout(() => setSeen(true), 6500); return () => clearTimeout(timer); }, [text]);
  return seen ? null : <View style={[styles.hint, { maxWidth: most }]} accessibilityLiveRegion="polite"><Text variant={big ? 'bodyStrong' : 'captionStrong'} style={{ textAlign: 'center' }}>{text}</Text></View>;
}

import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { displayText, useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { useSyncWorn } from '@/features/rewards';
import { Button, Icon, Segmented, Sheet, Text, type IconName } from '@/shared/components';

import { OptionsSheet } from '../../../kit/OptionsSheet';
import { OverSheet } from '../../../kit/OverSheet';
import type { OptionsHandle } from '../../../kit/useGameOptions';
import { bestKey } from '../engine/best';
import { COURSE_IDS, COURSES, LEVEL_IDS, RIDER_IDS, type CourseId, type LevelId, type RiderId } from '../engine/rules';
import { COURSE_LABEL, COURSE_PLACE, LEVEL_LABEL, RIDER_LABEL, RIDER_LINE } from '../labels';
import { COURSE_PICTURE, RIDER_PICTURE } from '../pictures';
import { RIDE_OPTIONS } from '../options';
import { formatRaceTime } from '../room';
import { useSubwayBest, type RideChoice } from '../store';

const CARD = 132;
const WITHOUT = ['speed', 'confirm'] as const;

const createStyles = (t: Theme) => ({
  root: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'space-between' as const },
  shade: { position: 'absolute' as const, left: 0, right: 0 },
  top: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, paddingHorizontal: 14 },
  tools: { flexDirection: 'row' as const, gap: 8 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.hud, borderWidth: 1, borderColor: t.colors.hudHair },
  title: { color: t.colors.onHud, fontSize: 40, lineHeight: 42, ...displayText(t), textShadowColor: withAlpha(t.colors.background, 0.7), textShadowRadius: 14, paddingRight: 8 },
  stars: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5 },
  light: { color: t.colors.onHud, fontWeight: '700' as const },
  panel: { gap: 12 },
  across: { flexDirection: 'row' as const, alignItems: 'flex-end' as const },
  stack: { gap: 12 },
  half: { flex: 1, minWidth: 0, gap: 10 },
  side: { paddingHorizontal: 14 },
  cards: { paddingHorizontal: 14, gap: 10 },
  card: { width: CARD, height: 92, borderRadius: 18, overflow: 'hidden' as const, borderWidth: 2.5, borderColor: t.colors.hudLine, backgroundColor: t.colors.surface, justifyContent: 'flex-end' as const },
  cardOn: { borderColor: t.colors.primary },
  picture: { position: 'absolute' as const, left: 0, top: 0, right: 0, bottom: 0, width: '100%' as const, height: '100%' as const },
  cardName: { color: t.colors.onHud, fontWeight: '800' as const, fontSize: 12, lineHeight: 15, paddingHorizontal: 9, paddingBottom: 7 },
  grade: { position: 'absolute' as const, right: 7, top: 7, flexDirection: 'row' as const, gap: 2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  what: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 },
  grow: { flex: 1, minWidth: 0 },
  name: { color: t.colors.onHud, fontSize: 19, lineHeight: 24, ...displayText(t) },
  dim: { color: t.colors.textSecondary },
  riders: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, gap: 6 },
  rider: { flex: 1, maxWidth: 74, aspectRatio: 0.92, borderRadius: 18, overflow: 'hidden' as const, borderWidth: 2.5, borderColor: t.colors.hudLine, backgroundColor: t.colors.surfaceSecondary },
  row: { flexDirection: 'row' as const, gap: 10 },
  rule: { flexDirection: 'row' as const, gap: 10 },
  bullet: { width: 7, height: 7, borderRadius: 4, marginTop: 8, backgroundColor: t.colors.primary },
});

function Round({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <Pressable style={styles.round} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Icon name={icon} size={21} color={colors.onHud} />
    </Pressable>
  );
}

export function Stars({ count, size = 16 }: { count: number; size?: number }) {
  const { colors } = useTheme();
  return <View style={{ flexDirection: 'row', gap: 2 }}>{[1, 2, 3].map((n) => <Icon key={n} name="star" filled={n <= count} size={size} color={n <= count ? colors.warning : colors.hudLine} />)}</View>;
}

interface Props {
  choice: RideChoice;
  choose: (patch: Partial<RideChoice>) => void;
  handle: OptionsHandle;
  onStart: () => void;
  onClose: () => void;
}

/**
 * The home page: the chosen world is filmed behind it while a courier rides through it, so picking a course, a level or a courier shows it at once.
 */
export function RideHome({ choice, choose, handle, onStart, onClose }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const wide = width > height * 1.05;
  const edge = wide ? Math.max(insets.left, insets.right) : 0;
  const { table, stars, all } = useSubwayBest();
  // What I wear in this game is read here, before a ride.
  useSyncWorn('subway');
  const [sheet, setSheet] = useState<'how' | 'options' | null>(null);
  const best = table[bestKey(choice.course, choice.level)];
  const list = useRef<ScrollViewInstance>(null);
  const shown = useRef(false);
  useEffect(() => {
    const i = COURSE_IDS.indexOf(choice.course);
    list.current?.scrollTo({ x: Math.max(0, i * (CARD + 10) - 90), animated: shown.current });
    shown.current = true;
  }, [choice.course]);
  const clear = withAlpha(colors.background, 0);
  const levels = LEVEL_IDS.map((value) => ({ value, label: LEVEL_LABEL[value] }));

  // On its side a sheet is a view over the game, never a window of its own (kit/OverSheet.tsx).
  const Frame = wide ? OverSheet : Sheet;

  return (
    <View style={styles.root} pointerEvents="box-none">
      <LinearGradient pointerEvents="none" colors={[withAlpha(colors.background, 0.72), clear]} style={[styles.shade, { top: 0, height: 230 }]} />
      <LinearGradient pointerEvents="none" colors={[clear, withAlpha(colors.background, 0.8), withAlpha(colors.background, 0.96)]} locations={[0, 0.3, 1]} style={[styles.shade, { bottom: 0, height: Math.min(520, height * 0.68) }]} />

      <View style={{ paddingTop: Math.max(insets.top, wide ? 6 : 0) + 6, paddingHorizontal: edge, gap: wide ? 4 : 10 }}>
        <View style={styles.top}>
          <Round icon="chevron-left" label={t('games.solo.subway.close')} onPress={onClose} />
          <View style={styles.tools}>
            <Round icon="shirt" label={t('games.solo.subway.home.store')} onPress={() => router.push(ROUTES.gameShop('subway'))} />
            <Round icon="trophy" label={t('games.solo.subway.home.times')} onPress={() => router.push(ROUTES.subwayLeaderboard('solo'))} />
            <Round icon="help" label={t('games.solo.subway.home.how')} onPress={() => setSheet('how')} />
            <Round icon="sliders" label={t('games.solo.subway.home.settings')} onPress={() => setSheet('options')} />
          </View>
        </View>
        <View style={[styles.side, { gap: 4 }]}>
          <Text accessibilityRole="header" style={styles.title}>{t('games.solo.subway.titleBig')}</Text>
          <View style={styles.stars}>
            <Icon name="star" filled size={16} color={colors.warning} />
            <Text variant="caption" style={styles.light}>{t('games.solo.subway.home.stars', { count: stars, total: all })}</Text>
          </View>
        </View>
      </View>

      <View style={[styles.panel, wide ? styles.across : null, { paddingBottom: Math.max(insets.bottom, 12) + (wide ? 0 : 4), paddingHorizontal: edge }]} pointerEvents="box-none">
        <View style={wide ? styles.half : styles.stack}>
          <ScrollView ref={list} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards} style={{ flexGrow: 0 }} accessibilityLabel={t('games.solo.subway.home.courses')}>
            {COURSE_IDS.map((id: CourseId) => {
              const on = id === choice.course;
              const { grade } = COURSES[id];
              return (
                <Pressable key={id} style={[styles.card, on && styles.cardOn]} onPress={() => choose({ course: id })} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${COURSE_LABEL[id]}. ${t('games.solo.subway.home.grade', { grade })}`}>
                  <Image source={COURSE_PICTURE[id]} style={styles.picture} accessibilityIgnoresInvertColors />
                  <LinearGradient colors={[clear, withAlpha(colors.background, 0.85)]} style={[styles.shade, { bottom: 0, height: 54 }]} />
                  <View style={styles.grade}>{[1, 2, 3, 4, 5].map((n) => <View key={n} style={[styles.dot, { backgroundColor: n <= grade ? colors.warning : colors.hudSoft }]} />)}</View>
                  <Text style={styles.cardName} numberOfLines={1}>{COURSE_LABEL[id]}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={[styles.side, styles.what]}>
            <View style={styles.grow}>
              <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit>{COURSE_LABEL[choice.course]}</Text>
              <Text variant="caption" style={styles.dim} numberOfLines={1}>{COURSE_PLACE[choice.course]}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 3 }}>
              <Stars count={best?.stars ?? 0} />
              <Text variant="caption" style={styles.dim}>{best ? t('games.solo.subway.home.best', { time: formatRaceTime(best.time * 1000) }) : t('games.solo.subway.home.noBest')}</Text>
            </View>
          </View>
        </View>
        <View style={wide ? styles.half : styles.stack}>
          <View style={styles.side}>
            <Segmented<LevelId> options={levels} value={choice.level} onChange={(level) => choose({ level })} accessibilityLabel={t('games.solo.subway.home.level')} />
          </View>
          <View style={[styles.side, { gap: 6 }]}>
            <View style={styles.riders} accessibilityLabel={t('games.solo.subway.home.riders')}>
              {RIDER_IDS.map((id: RiderId) => (
                <Pressable key={id} style={[styles.rider, wide ? { maxWidth: 56 } : null, id === choice.rider && styles.cardOn]} onPress={() => choose({ rider: id })} accessibilityRole="radio" accessibilityState={{ checked: id === choice.rider }} accessibilityLabel={`${RIDER_LABEL[id]}. ${RIDER_LINE[id]}`}>
                  <Image source={RIDER_PICTURE[id]} style={styles.picture} accessibilityIgnoresInvertColors />
                </Pressable>
              ))}
            </View>
            <Text variant="caption" style={styles.dim} numberOfLines={1}><Text variant="captionStrong" style={styles.light}>{RIDER_LABEL[choice.rider]}</Text>{`  ${RIDER_LINE[choice.rider]}`}</Text>
          </View>
          <View style={[styles.side, styles.row]}>
            <Button label={t('games.solo.subway.home.friends')} icon="people" variant="secondary" flex onPress={() => router.push(ROUTES.gameNew('subway'))} />
            <View style={{ flex: 1.5 }}><Button label={t('games.solo.subway.home.start')} icon="play" onPress={onStart} fullWidth /></View>
          </View>
        </View>
      </View>

      <Frame visible={sheet === 'how'} title={t('games.solo.subway.home.how')} onClose={() => setSheet(null)}>
        <ScrollView style={{ maxHeight: height * 0.66 }} contentContainerStyle={{ gap: 10, paddingBottom: 12 }}>
          {[t('games.solo.subway.rules.rule1'), t('games.solo.subway.rules.rule2'), t('games.solo.subway.rules.rule3'), t('games.solo.subway.rules.rule4'), t('games.solo.subway.rules.rule5'), t('games.solo.subway.rules.rule6')].map((rule) => (
            <View key={rule} style={styles.rule}>
              <View style={styles.bullet} />
              <Text variant="body" style={styles.grow}>{rule}</Text>
            </View>
          ))}
          <Text variant="caption" tone="muted">{t('games.solo.subway.about')}</Text>
        </ScrollView>
      </Frame>
      <OptionsSheet gameId="subway" own={RIDE_OPTIONS} zoom inline={wide} without={WITHOUT} is3d handle={handle} visible={sheet === 'options'} onClose={() => setSheet(null)} />
    </View>
  );
}

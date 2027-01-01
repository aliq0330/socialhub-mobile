import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInUp, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { useT } from '@/core/i18n';
import { displayText, useTheme } from '@/core/theme';
import { useEconomyLabels } from '@/features/rewards';
import { rarityRank, type EconomyItem } from '@/features/rewards/public';
import { Button, Rays, Text } from '@/shared/components';

import { feel } from '../kit/feel';
import { SkinArt, RARITY_INK } from './SkinArt';
import { valueOf } from './shelf';
import { Studio } from './Studio';
import { VictoryEffect } from './VictoryEffect';



/** One thing coming out of the light: small and turned away, then it springs to its place. */
function Card({ item, width, index }: { item: EconomyItem; width: number; index: number }) {
  const reduce = useReducedMotion();
  const at = useSharedValue(reduce ? 1 : 0);
  useEffect(() => { at.value = reduce ? 1 : withDelay(140 + index * 240, withSpring(1, { damping: 11, stiffness: 110 })); }, [at, index, reduce]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, at.value * 2), transform: [{ perspective: 900 }, { scale: 0.3 + at.value * 0.7 }, { rotateY: `${(1 - at.value) * 200}deg` }] }));
  return (
    <Animated.View style={style}>
      <Studio rarity={item.rarity} width={width} height={width * 0.75} radius={Math.min(22, width * 0.09)} sheen={index === 0}>
        <SkinArt gameId={item.gameId} slot={item.slot} value={valueOf(item)} rarity={item.rarity} width={width - 4} />
      </Studio>
    </Animated.View>
  );
}

/**
 * The moment after buying: turning rays, the thing itself in the light of its rarity, and the way straight into it. `items` are one purchase,
 * or the pieces of a set. The background is the caller's; it fills its parent's width.
 */
export function Reveal({ items, width, title, busy, onWear, onTry, onBag, onClose }: { items: readonly EconomyItem[]; width: number; title: string; busy?: boolean; onWear?: () => void; onTry?: () => void; /** Goes to the bag, where the thing now lies. */ onBag?: () => void; onClose: () => void }) {
  const t = useT();
  const theme = useTheme();
  const { colors } = theme;
  const labels = useEconomyLabels();
  const reduce = useReducedMotion();
  const best = [...items].sort((a, b) => rarityRank(b.rarity) - rarityRank(a.rarity))[0]!;
  const [a, b] = RARITY_INK[best.rarity];
  const turn = useSharedValue(0);
  const glow = useSharedValue(0);
  const [run] = useState(1);
  useEffect(() => { feel('good', true); }, []);
  useEffect(() => {
    if (reduce) return;
    turn.value = withRepeat(withTiming(360, { duration: 38_000, easing: Easing.linear }), -1);
    glow.value = withSequence(withTiming(1, { duration: 420 }), withTiming(0.55, { duration: 900 }));
    return () => { cancelAnimation(turn); cancelAnimation(glow); };
  }, [glow, reduce, turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  const lit = useAnimatedStyle(() => ({ opacity: reduce ? 0.5 : 0.25 + glow.value * 0.75 }));
  const many = items.length > 1;
  const card = many ? Math.min(150, (width - 24) / Math.min(3, items.length)) : Math.min(width - 48, 320);
  const high = many ? card * 0.75 + 110 : card * 0.75 + 90;
  return (
    <View style={{ gap: 14, alignItems: 'center' }}>
      <View style={{ width, height: high, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: width * 1.25, height: width * 1.25 }, spin]}>
          <Animated.View style={[{ flex: 1 }, lit]}><Rays color={a} opacity={0.42} fade /></Animated.View>
        </Animated.View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center' }}>
          {items.map((i, n) => <Card key={i.id} item={i} width={card} index={n} />)}
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: -40, bottom: -40 }}><VictoryEffect show={{ shape: 'star', motion: 'burst', colours: [a, b, '#FFFFFF'] }} run={run} /></View>
      </View>
      <Animated.View entering={reduce ? undefined : FadeInUp.delay(420).duration(320)} style={{ alignItems: 'center', gap: 2, paddingHorizontal: 12 }}>
        <Text variant="captionStrong" style={{ color: a }}>{many ? t('gameShop.newSet') : labels.rarity(best.rarity)}</Text>
        <Text variant="title" accessibilityRole="header" accessibilityLiveRegion="polite" style={{ ...displayText(theme), textAlign: 'center', color: colors.text }}>{title}</Text>
        <Text variant="body" tone="secondary" style={{ textAlign: 'center' }}>{t('gameShop.bag.added')}</Text>
      </Animated.View>
      <Animated.View entering={reduce ? undefined : FadeIn.delay(620)} style={{ alignSelf: 'stretch', gap: 10 }}>
        {onWear ? <Button label={many ? t('gameShop.wearAll') : t('gameShop.wearNow')} icon="check" loading={busy} onPress={onWear} /> : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {onTry ? <Button label={t('gameShop.try')} icon="play" variant="secondary" flex onPress={onTry} /> : null}
          {onBag ? <Button label={t('gameShop.bag.open')} icon="bag-handle-outline" variant="secondary" flex onPress={onBag} /> : <Button label={t('gameShop.done')} variant="secondary" flex onPress={onClose} />}
        </View>
      </Animated.View>
    </View>
  );
}

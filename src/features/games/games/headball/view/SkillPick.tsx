import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

import { SKILLS, costOf, type Pair } from '../engine/skills';

import { KeyCap, PadIcon, toneOf } from './padArt';

const createStyles = (t: Theme) => ({
  cover: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.78) },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, alignSelf: 'stretch' as const },
  clock: { minWidth: 46, height: 40, borderRadius: 14, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceRaised },
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8, justifyContent: 'center' as const },
  card: { borderRadius: 16, borderWidth: 2.5, padding: 7, alignItems: 'center' as const, gap: 3, backgroundColor: withAlpha(t.colors.surface, 0.96) },
  cap: { alignItems: 'center' as const, justifyContent: 'center' as const, paddingBottom: 4 },
  badge: { position: 'absolute' as const, top: -7, right: -5, minWidth: 24, height: 24, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary },
  center: { textAlign: 'center' as const },
});

interface Props {
  pair: Readonly<Pair>;
  seconds: number;
  ready: boolean;
  /** What the other one says: null = a computer, or not known. */
  rival: string | null;
  box: { w: number; h: number };
  top: number;
  side: number;
  onPick(pair: Pair): void;
  onReady(): void;
}

/** Before the first whistle: two of nine skills, the same for everybody. A tap puts a skill in the place of the one chosen longer ago. */
export function SkillPick({ pair, seconds, ready, rival, box, top, side, onPick, onReady }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [last, setLast] = useState<0 | 1>(1);
  const wide = box.w > box.h;
  const inner = Math.min(box.w - side * 2, wide ? 720 : 460);
  const columns = wide ? 5 : 3;
  const w = Math.floor((inner - (columns - 1) * 8) / columns);
  const capH = wide ? 40 : 46;
  const choose = (id: number) => {
    if (ready || pair.includes(id)) return;
    const at = last === 0 ? 1 : 0;
    const next: Pair = [pair[0], pair[1]];
    next[at] = id;
    setLast(at);
    onPick(next);
  };
  return (
    <View style={[styles.cover, { paddingTop: top, paddingHorizontal: side }]}>
      <ScrollView style={{ width: inner, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingVertical: 8 }} showsVerticalScrollIndicator={false}>
        <View style={styles.head}>
          <View style={{ flex: 1 }}>
            <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit>{t('arcade.headball.pick.title')}</Text>
            <Text variant="caption" tone="secondary" numberOfLines={wide ? 1 : 2}>{rival ?? t('arcade.headball.pick.line')}</Text>
          </View>
          <View style={styles.clock} accessibilityRole="timer"><Text variant="heading" style={{ fontVariant: ['tabular-nums'] }}>{seconds}</Text></View>
          {wide ? <Button label={ready ? t('arcade.headball.pick.waiting') : t('arcade.headball.pick.ready')} disabled={ready} onPress={onReady} /> : null}
        </View>
        <View style={styles.grid}>
          {SKILLS.map((name, id) => {
            const at = pair.indexOf(id);
            const on = at !== -1;
            return (
              <Pressable
                key={name} accessibilityRole="button" accessibilityState={{ selected: on, disabled: ready }} accessibilityLabel={`${t(`arcade.headball.skill.${name}`)}. ${t(`arcade.headball.skillLine.${name}`)}`} onPress={() => choose(id)}
                style={({ pressed }) => [styles.card, { width: w, borderColor: on ? colors.primary : withAlpha(colors.text, 0.14), opacity: ready && !on ? 0.45 : pressed ? 0.8 : 1 }]}
              >
                <View style={[styles.cap, { width: Math.min(w - 20, capH * 1.7), height: capH }]}>
                  <KeyCap tone={toneOf(name)} w={Math.min(w - 20, capH * 1.7)} h={capH} />
                  <View><PadIcon name={name} height={capH * 0.66} /></View>
                </View>
                <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.2}>{t(`arcade.headball.skill.${name}`)}</Text>
                <Text variant="caption" tone="secondary" numberOfLines={wide ? 2 : 3} maxFontSizeMultiplier={1.1} style={[styles.center, { fontSize: 11, lineHeight: 14, minHeight: wide ? 28 : 42 }]}>{t(`arcade.headball.skillLine.${name}`)}</Text>
                {on ? <View style={styles.badge}><Text variant="captionStrong" maxFontSizeMultiplier={1} style={{ color: colors.onPrimary }}>{at + 1}</Text></View> : null}
              </Pressable>
            );
          })}
          {wide ? <View style={[styles.card, { width: w, justifyContent: 'center', borderColor: 'transparent', backgroundColor: 'transparent' }]}><Text variant="caption" tone="secondary" style={styles.center}>{t('arcade.headball.pick.cost', { a: costOf(0), b: costOf(1) })}</Text></View> : null}
        </View>
        {wide ? null : <Button label={ready ? t('arcade.headball.pick.waiting') : t('arcade.headball.pick.ready')} disabled={ready} onPress={onReady} />}
      </ScrollView>
    </View>
  );
}

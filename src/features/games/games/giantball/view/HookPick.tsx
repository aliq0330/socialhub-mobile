import { Pressable, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

import { HOOK_IDS, type HookId } from '../engine/places';

const createStyles = (t: Theme) => ({
  box: { gap: 6, alignItems: 'center' as const },
  title: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: 14, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.background, 0.85) },
  row: { flexDirection: 'row' as const, gap: 8, alignSelf: 'stretch' as const },
  card: { flex: 1, minHeight: 64, borderRadius: 16, borderWidth: 2.5, paddingHorizontal: 8, paddingVertical: 7, alignItems: 'center' as const, gap: 2, backgroundColor: withAlpha(t.colors.surface, 0.94) },
  center: { textAlign: 'center' as const },
});

/** One rope and its claw: long and thin, short with lines of speed, two side by side. */
function Sign({ id, color }: { id: HookId; color: string }) {
  const claw = (x: number, y: number) => <Path key={`${x}${y}`} d={`M${x} ${y}V${y - 5}M${x - 7} ${y - 9}Q${x - 8} ${y} ${x} ${y}Q${x + 8} ${y} ${x + 7} ${y - 9}`} stroke={color} strokeWidth={3} strokeLinecap="round" fill="none" />;
  return (
    <Svg width={64} height={26} viewBox="0 0 64 26">
      {id === 'long' ? <><Path d="M3 19Q26 25 44 10" stroke={color} strokeWidth={2.4} strokeLinecap="round" fill="none" />{claw(51, 15)}<Circle cx={4} cy={19} r={3} fill={color} /></> : null}
      {id === 'fast' ? <><Path d="M26 13H42" stroke={color} strokeWidth={2.4} strokeLinecap="round" /><Path d="M4 6H18M9 13H20M2 20H16" stroke={color} strokeWidth={2.6} strokeLinecap="round" opacity={0.6} />{claw(50, 18)}</> : null}
      {id === 'double' ? <><Path d="M4 13H14L30 7M14 13L30 19" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />{claw(38, 14)}{claw(54, 24)}</> : null}
    </Svg>
  );
}

/** Before every kick-off: one of three hooks, free for everybody. What was chosen last time stands there again. */
export function HookPick({ chosen, width, tint, onPick }: { chosen: string; width: number; tint: string; onPick(id: HookId): void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={[styles.box, { width }]}>
      <Text variant="captionStrong" style={styles.title} maxFontSizeMultiplier={1.3}>{t('arcade.giantball.hook.title')}</Text>
      <View style={styles.row} accessibilityRole="radiogroup">
        {HOOK_IDS.map((id) => {
          const on = chosen === id;
          return (
            <Pressable
              key={id} accessibilityRole="radio" accessibilityState={{ selected: on, checked: on }} accessibilityLabel={`${t(`arcade.giantball.hook.${id}`)}. ${t(`arcade.giantball.hook.${id}Line`)}`} onPress={() => onPick(id)}
              style={({ pressed }) => [styles.card, { borderColor: on ? tint : withAlpha(colors.text, 0.16), opacity: pressed ? 0.8 : 1 }]}
            >
              <Sign id={id} color={on ? tint : colors.text} />
              <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.2}>{t(`arcade.giantball.hook.${id}`)}</Text>
              <Text variant="caption" tone="secondary" numberOfLines={3} maxFontSizeMultiplier={1.1} style={[styles.center, { fontSize: 11, lineHeight: 14 }]}>{t(`arcade.giantball.hook.${id}Line`)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

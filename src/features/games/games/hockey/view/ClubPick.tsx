import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

import { CLUBS, type Club } from '../engine/places';

const createStyles = (t: Theme) => ({
  box: { gap: 6, alignItems: 'center' as const },
  title: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: 14, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.background, 0.85) },
  row: { flexDirection: 'row' as const, gap: 6, alignSelf: 'stretch' as const },
  card: { flex: 1, minHeight: 64, borderRadius: 14, borderWidth: 2.5, paddingHorizontal: 4, paddingVertical: 7, alignItems: 'center' as const, gap: 2, backgroundColor: withAlpha(t.colors.surface, 0.94) },
  center: { textAlign: 'center' as const },
});

/** The mallet from the side: even, with a thick foot, slim with lines of speed, wide with arrows to both sides. */
function Sign({ id, color }: { id: Club; color: string }) {
  const body = (foot: number, high: number, knob: number) => <Path d={`M${32 - foot} 24V${24 - high}H${32 - knob}V9Q${32 - knob} 4 32 4Q${32 + knob} 4 ${32 + knob} 9V${24 - high}H${32 + foot}V24Z`} fill={color} />;
  return (
    <Svg width={64} height={28} viewBox="0 0 64 28">
      {id === 'even' ? body(15, 6, 6) : null}
      {id === 'heavy' ? <>{body(16, 11, 9)}<Path d="M20 19H44" stroke="#FFFFFF" strokeWidth={2} opacity={0.5} /></> : null}
      {id === 'light' ? <>{body(12, 4, 4.5)}<Path d="M4 11H17M8 17H17M2 23H15" stroke={color} strokeWidth={2.4} strokeLinecap="round" opacity={0.6} /></> : null}
      {id === 'wide' ? <>{body(20, 5, 6)}<Path d="M8 17L3 21.5L8 26M56 17L61 21.5L56 26" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={0.7} /></> : null}
    </Svg>
  );
}

/** Before the first whistle: one of four mallets, free for everybody. What was chosen last time stands there again. */
export function ClubPick({ chosen, width, tint, onPick }: { chosen: string; width: number; tint: string; onPick(id: Club): void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={[styles.box, { width }]}>
      <Text variant="captionStrong" style={styles.title} maxFontSizeMultiplier={1.3}>{t('arcade.hockey.club.title')}</Text>
      <View style={styles.row} accessibilityRole="radiogroup">
        {CLUBS.map((id) => {
          const on = chosen === id;
          return (
            <Pressable
              key={id} accessibilityRole="radio" accessibilityState={{ selected: on, checked: on }} accessibilityLabel={`${t(`arcade.hockey.club.${id}`)}. ${t(`arcade.hockey.club.${id}Line`)}`} onPress={() => onPick(id)}
              style={({ pressed }) => [styles.card, { borderColor: on ? tint : withAlpha(colors.text, 0.16), opacity: pressed ? 0.8 : 1 }]}
            >
              <Sign id={id} color={on ? tint : colors.text} />
              <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>{t(`arcade.hockey.club.${id}`)}</Text>
              <Text variant="caption" tone="secondary" numberOfLines={3} maxFontSizeMultiplier={1.1} style={[styles.center, { fontSize: 11, lineHeight: 14 }]}>{t(`arcade.hockey.club.${id}Line`)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

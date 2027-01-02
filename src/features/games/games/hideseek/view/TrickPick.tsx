import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

import { TRICKS } from '../engine/sim';

import { SIDE_COLORS } from './hud';

export const TRICK_ICONS: Readonly<Record<'hide' | 'seek', readonly [IconName, IconName, IconName]>> = { hide: ['copy', 'snow', 'megaphone'], seek: ['sparkles', 'notifications', 'videocam'] };

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: 10, justifyContent: 'center' as const },
  card: { flex: 1, maxWidth: 210, borderRadius: 18, borderWidth: 2.5, paddingVertical: 8, paddingHorizontal: 9, alignItems: 'center' as const, gap: 3, backgroundColor: withAlpha(t.colors.background, 0.86) },
  disc: { width: 40, height: 40, borderRadius: 20, alignItems: 'center' as const, justifyContent: 'center' as const },
  center: { textAlign: 'center' as const },
});

/** One of three tricks for the side one is on, chosen before it is needed; the same three for everybody. */
export function TrickPick({ side, chosen, onPick }: { side: 0 | 1; chosen: number; onPick(n: 0 | 1 | 2): void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const tone = SIDE_COLORS[side];
  const list = side === 0 ? TRICKS.hide : TRICKS.seek;
  return (
    <View style={{ gap: 6 }} accessibilityRole="radiogroup">
      <Text variant="bodyStrong" style={styles.center}>{t('arcade.hideseek.trick.title')}</Text>
      <View style={styles.row}>
        {list.map((id, n) => (
          <Pressable
            key={id} accessibilityRole="radio" accessibilityState={{ checked: chosen === n }} accessibilityLabel={`${t(`arcade.hideseek.trick.${id}`)}, ${t(`arcade.hideseek.trick.${id}Line`)}`}
            onPress={() => onPick(n as 0 | 1 | 2)} style={({ pressed }) => [styles.card, { borderColor: chosen === n ? tone : 'transparent', opacity: pressed ? 0.8 : 1 }]}
          >
            <View style={[styles.disc, { backgroundColor: chosen === n ? tone : colors.surfaceRaised }]}><Icon name={TRICK_ICONS[side === 0 ? 'hide' : 'seek'][n]!} size={22} color={chosen === n ? colors.background : colors.text} /></View>
            <Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit style={styles.center}>{t(`arcade.hideseek.trick.${id}`)}</Text>
            <Text variant="caption" tone="secondary" numberOfLines={3} adjustsFontSizeToFit style={styles.center}>{t(`arcade.hideseek.trick.${id}Line`)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

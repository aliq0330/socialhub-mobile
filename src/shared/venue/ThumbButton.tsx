import { Pressable } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

const createStyles = (t: Theme) => ({
  thumbBtn: { height: 48, maxWidth: '100%' as const, borderRadius: 24, paddingHorizontal: 18, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8, backgroundColor: t.colors.hud },
  thumbMain: { height: 56, borderRadius: 28, paddingHorizontal: 20, backgroundColor: t.colors.primary },
  /** In the row of bars at the top: as high as they are. */
  thumbBar: { height: 48, maxWidth: 190, flexShrink: 1, borderRadius: 24, paddingHorizontal: 16 },
  thumbPressed: { opacity: 0.8 },
  thumbText: { color: t.colors.onHud, fontWeight: '700' as const, fontSize: 15, flexShrink: 1 },
  thumbTextMain: { color: t.colors.onPrimary },
  thumbOff: { opacity: 0.55 },
});

/** A pill for the right thumb: something that can be done where you stand. `main` is the brass one (sit, stand up). `bar`: the main step in the row at the top (ready, start). */
export function ThumbButton({ icon, label, spoken, main, disabled, bar, onPress }: { icon: IconName; label: string; spoken?: string; main?: boolean; disabled?: boolean; bar?: boolean; onPress: () => void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <Pressable style={({ pressed }) => [styles.thumbBtn, main && styles.thumbMain, bar && styles.thumbBar, pressed && styles.thumbPressed, disabled && styles.thumbOff]} disabled={disabled} onPress={onPress} accessibilityRole="button" accessibilityLabel={spoken ?? label}>
      <Icon name={icon} size={20} color={main ? colors.onPrimary : colors.onHud} />
      <Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72} style={[styles.thumbText, main && styles.thumbTextMain]}>
        {label}
      </Text>
    </Pressable>
  );
}


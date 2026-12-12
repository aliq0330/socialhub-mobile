import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { paintItem } from '@/features/rewards/public';
import { Icon, Text } from '@/shared/components';

import { PAINTS, paintOf, type VehicleSpec } from '../engine/vehicles';
import { paintCss } from './paint';

const createStyles = (t: Theme) => ({
  wrap: { gap: t.spacing.sm },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  swatch: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: t.colors.border, alignItems: 'center' as const, justifyContent: 'center' as const },
  swatchOn: { borderColor: t.colors.primary, borderWidth: 3 },
  locked: { opacity: 0.45 },
});

/**
 * The paints of a car: the eight free ones and the reward paints (phase 6). A reward paint I have not unlocked is dimmed with a
 * lock; tapping it says how to unlock it (the server refuses it anyway: racing_set_car `item_locked`).
 */
export function PaintPicker({ spec, selected, owned, onSelect }: { spec: VehicleSpec; selected: number; owned: ReadonlySet<string>; onSelect: (paint: number) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [hint, setHint] = useState<number | null>(null);
  const hinted = hint !== null ? paintItem(hint) : undefined;
  return (
    <View style={styles.wrap}>
      <View style={styles.chips}>
        {PAINTS.map((_, i) => {
          const item = paintItem(i);
          const open = !item || owned.has(item.id);
          return (
            <Pressable
              key={i}
              onPress={() => {
                if (open) {
                  setHint(null);
                  onSelect(i);
                } else setHint(i);
              }}
              accessibilityRole="button"
              accessibilityLabel={!open ? t('games.racing.paintLockedLabel') : i === 0 ? t('games.racing.paintDefault') : t('games.racing.paint')}
              accessibilityState={{ selected: selected === i, disabled: !open }}
              style={[styles.swatch, selected === i && styles.swatchOn, !open && styles.locked, { backgroundColor: paintCss(paintOf(spec, i)) }]}
            >
              {!open ? <Icon name="lock-closed" size={14} color={colors.text} /> : null}
            </Pressable>
          );
        })}
      </View>
      {hinted ? (
        <Text variant="caption" tone="secondary">
          {t('games.racing.paintLocked', { level: hinted.levelRequired, coins: formatNumber(hinted.costCoins) })}
        </Text>
      ) : null}
    </View>
  );
}

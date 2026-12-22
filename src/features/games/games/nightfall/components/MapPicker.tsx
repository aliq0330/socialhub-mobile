import { Image, Pressable, ScrollView, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

import { MAP_IDS, type MapChoice, type MapId } from '../engine/map.ts';

/** Pictures of the maps, taken in the game's own renderer (tools/nightfall/preview/run.cjs). */
const PICTURES: Record<MapId, number> = {
  industrial: require('../../../../../../assets/nightfall/maps/card_industrial.jpg') as number,
  bazaar: require('../../../../../../assets/nightfall/maps/card_bazaar.jpg') as number,
  glacier: require('../../../../../../assets/nightfall/maps/card_glacier.jpg') as number,
};

const createStyles = (t: Theme) => ({
  block: { gap: t.spacing.sm },
  row: { gap: t.spacing.sm },
  card: { width: 148, borderRadius: t.radius.lg, overflow: 'hidden' as const, backgroundColor: t.colors.surfaceSecondary, borderWidth: 2, borderColor: 'transparent' },
  on: { borderColor: t.colors.primary },
  off: { opacity: 0.55 },
  picture: { width: '100%' as const, height: 86 },
  any: { alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primarySoft },
  name: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, paddingHorizontal: t.spacing.sm, paddingVertical: t.spacing.sm, minHeight: 36 },
  label: { flex: 1 },
});

/** The maps as cards; with `any` the first card leaves the choice to the server. Without `onChange` the cards only show which map it is. */
export function MapPicker({ value, any, onChange }: { value: MapChoice; any?: boolean; onChange?: (m: MapChoice) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const list: MapChoice[] = any ? ['any', ...MAP_IDS] : [...MAP_IDS];
  return (
    <View style={styles.block}>
      <Text variant="bodyStrong">{t('nightfall.maps.title')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityRole="radiogroup">
        {list.map((m) => {
          const on = m === value;
          return (
            <Pressable
              key={m}
              onPress={() => onChange?.(m)}
              disabled={!onChange}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled: !onChange }}
              accessibilityLabel={t(`nightfall.maps.names.${m}`)}
              style={[styles.card, on && styles.on, !onChange && !on && styles.off]}
            >
              {m === 'any' ? (
                <View style={[styles.picture, styles.any]}>
                  <Icon name="sparkles-outline" size={32} color={colors.primary} />
                </View>
              ) : (
                <Image source={PICTURES[m]} style={styles.picture} resizeMode="cover" accessibilityIgnoresInvertColors />
              )}
              <View style={styles.name}>
                <Text variant="caption" numberOfLines={1} style={styles.label}>{t(`nightfall.maps.names.${m}`)}</Text>
                {on ? <Icon name="checkmark-circle" size={16} color={colors.primary} /> : null}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      <Text variant="caption" tone="secondary">{t(`nightfall.maps.hints.${value}`)}</Text>
    </View>
  );
}

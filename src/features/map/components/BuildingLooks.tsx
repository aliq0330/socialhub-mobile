import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Chip, Text } from '@/shared/components';

import { BUILDING_COLOURS, SHAPES } from '../engine/buildings';

/** Shape and colour of a building; every choice is shown on the map behind the sheet at once. */
export function BuildingLooks({ shape, colour, onChange }: { shape: number; colour: number; onChange: (look: { shape?: number; colour?: number }) => void }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <>
      <Text variant="captionStrong" tone="secondary">
        {t('map.building.shape')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {SHAPES.map((s, i) => (
          <Chip key={s} label={t(`map.building.shapes.${s}`)} selected={shape === i} onPress={() => onChange({ shape: i })} />
        ))}
      </View>
      <Text variant="captionStrong" tone="secondary">
        {t('map.building.colour')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }} accessibilityRole="radiogroup">
        {BUILDING_COLOURS.map(([wall, tint], i) => (
          <Pressable
            key={wall}
            accessibilityRole="radio"
            accessibilityState={{ selected: colour === i }}
            accessibilityLabel={t('map.building.colourNo', { n: i + 1 })}
            onPress={() => onChange({ colour: i })}
            style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 3, borderColor: colour === i ? colors.text : 'transparent', alignItems: 'center', justifyContent: 'center' }}
          >
            {/* the walls, and the colour of doors and cloth */}
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: wall, overflow: 'hidden', justifyContent: 'flex-end' }}>
              <View style={{ height: 11, backgroundColor: tint }} />
            </View>
          </Pressable>
        ))}
      </View>
    </>
  );
}

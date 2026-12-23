import { Pressable, View } from 'react-native';

import { useT, useTDynamic } from '@/core/i18n';
import { useTheme } from '@/core/theme';

import { STICKERS, type StickerId } from '../domain/stickers';
import { StickerView } from './StickerView';

const COLUMNS = 5;

/** Limo's stickers in the place of the keyboard. One tap sends. */
export function StickerPanel({ onPick }: { onPick: (id: StickerId) => void }) {
  const t = useT();
  const td = useTDynamic();
  const { colors } = useTheme();
  return (
    <View accessibilityLabel={t('messages.stickers.title')} style={{ flexDirection: 'row', flexWrap: 'wrap', paddingTop: 4 }}>
      {STICKERS.map((s) => (
        <Pressable
          key={s.id}
          accessibilityRole="button"
          accessibilityLabel={td(`messages.stickers.${s.id}`, s.emoji)}
          onPress={() => onPick(s.id)}
          style={({ pressed }) => ({ width: `${100 / COLUMNS}%`, height: 76, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: pressed ? colors.surfaceSecondary : 'transparent' })}
        >
          <StickerView id={s.id} size={68} />
        </Pressable>
      ))}
    </View>
  );
}

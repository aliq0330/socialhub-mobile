import { Pressable, ScrollView } from 'react-native';

import { useT, useTDynamic } from '@/core/i18n';
import { useTheme } from '@/core/theme';

import { STICKERS, type StickerId } from '../domain/stickers';
import { StickerView } from './StickerView';

const COLUMNS = 5;
const ROW = 76;
/** Half a row shows at the bottom, so it is plain that there are more. */
const ROWS_SHOWN = 3.5;

/** Catpa's stickers in the place of the keyboard. One tap sends. */
export function StickerPanel({ onPick }: { onPick: (id: StickerId) => void }) {
  const t = useT();
  const td = useTDynamic();
  const { colors } = useTheme();
  return (
    <ScrollView accessibilityLabel={t('messages.stickers.title')} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ height: ROW * ROWS_SHOWN, flexGrow: 0 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', paddingTop: 4 }}>
      {STICKERS.map((s) => (
        <Pressable
          key={s.id}
          accessibilityRole="button"
          accessibilityLabel={td(`messages.stickers.${s.id}`, s.emoji)}
          onPress={() => onPick(s.id)}
          style={({ pressed }) => ({ width: `${100 / COLUMNS}%`, height: ROW, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: pressed ? colors.surfaceSecondary : 'transparent' })}
        >
          <StickerView id={s.id} size={68} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { tapFeedback } from '@/shared/utils/haptics';

import { REACTION_EMOJIS } from '../domain/reactions';
import type { ReactionSummary } from '../types';
import { ReactionPicture } from './ReactionPicture';

export const REACTION_BAR_HEIGHT = 58;
const CELL = 46;

/** The row of moving reactions over a pressed message; it scrolls sideways, the most used ones come first. */
export function ReactionBar({ reactions, onPick }: { reactions: readonly ReactionSummary[]; onPick: (emoji: string) => void }) {
  const t = useT();
  const { colors, shadow } = useTheme();
  const { width } = useWindowDimensions();
  return (
    <View style={[{ height: REACTION_BAR_HEIGHT, width: Math.min(width - 24, CELL * 7.5 + 8), borderRadius: REACTION_BAR_HEIGHT / 2, backgroundColor: colors.surface }, shadow.floating]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ borderRadius: REACTION_BAR_HEIGHT / 2 }} contentContainerStyle={{ alignItems: 'center', paddingHorizontal: 8 }}>
        {REACTION_EMOJIS.map((emoji) => {
          const on = reactions.some((r) => r.emoji === emoji && r.mine);
          return (
            <Pressable
              key={emoji}
              accessibilityRole="button"
              accessibilityLabel={t('messages.actions.react', { emoji })}
              accessibilityState={{ selected: on }}
              onPress={() => {
                tapFeedback();
                onPick(emoji);
              }}
              style={({ pressed }) => ({ width: CELL, height: CELL, borderRadius: CELL / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.primarySoft : 'transparent', transform: [{ scale: pressed ? 1.18 : 1 }] })}
            >
              <ReactionPicture emoji={emoji} size={42} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

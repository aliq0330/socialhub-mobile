import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

export const SHARE_CARD_WIDTH = 250;

/** The frame of everything shared into a chat: a picture, a title, a line or two, one way in. The module that owns the thing fills it. */
export function ShareCard({ picture, title, lines = [], action }: { picture?: ReactNode; title: string; lines?: ReadonlyArray<string | null | undefined>; action?: { label: string; onPress(): void; main?: boolean } }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: SHARE_CARD_WIDTH, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.surface }}>
      {picture ? <View style={{ height: 124, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>{picture}</View> : null}
      <View style={{ padding: 12, gap: 10 }}>
        <View style={{ gap: 2 }}>
          <Text variant="bodyStrong" numberOfLines={2}>{title}</Text>
          {lines.map((line, i) => (line ? <Text key={i} variant="caption" tone="secondary" numberOfLines={3}>{line}</Text> : null))}
        </View>
        {action ? <Button label={action.label} compact variant={action.main ? 'primary' : 'secondary'} onPress={action.onPress} /> : null}
      </View>
    </View>
  );
}

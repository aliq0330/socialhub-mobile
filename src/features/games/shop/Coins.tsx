import { Image, View } from 'react-native';

import { ART } from '@/core/art';
import { formatNumber } from '@/core/i18n';
import { Text } from '@/shared/components';

/** The coin with a number: a price, a balance, a reward. */
export function Coins({ value, size = 18, color }: { value: number; size?: number; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Image source={ART.coin} accessibilityIgnoresInvertColors style={{ width: size * 1.25, height: size * 1.25 }} />
      <Text variant="bodyStrong" style={[{ fontSize: size * 0.86, lineHeight: size * 1.2, fontVariant: ['tabular-nums'] }, color ? { color } : null]}>{formatNumber(value)}</Text>
    </View>
  );
}

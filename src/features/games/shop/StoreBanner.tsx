import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Image, Pressable, View } from 'react-native';

import { ART } from '@/core/art';
import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Icon, Lettering, Rays, Text } from '@/shared/components';

/** The way into the stores from the games page. */
export function StoreBanner() {
  const t = useT();
  const { colors, radius } = useTheme();
  const tone = colors.quickMatch;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t('gameShop.hubTitle')}. ${t('gameShop.entryLine')}`} onPress={() => router.push(ROUTES.gameShops)} style={({ pressed }) => ({ transform: pressed ? [{ translateY: 3 }] : [] })}>
      <LinearGradient colors={[tone.top, tone.bottom]} style={{ borderRadius: radius.xl, overflow: 'hidden', borderBottomWidth: 6, borderBottomColor: tone.edge, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Rays color={colors.onAccent} opacity={0.12} />
        <Image source={ART.chest} accessibilityIgnoresInvertColors style={{ width: 76, height: 76 }} />
        <View style={{ flex: 1, minWidth: 0, alignItems: 'flex-start' }}>
          <Lettering size={22} color={colors.onAccent} edge={tone.edge}>{t('gameShop.hubTitle')}</Lettering>
          <Text variant="captionStrong" numberOfLines={2} style={{ color: colors.onAccent }}>{t('gameShop.entryLine')}</Text>
        </View>
        <Icon name="chevron-right" size={22} color={colors.onAccent} />
      </LinearGradient>
    </Pressable>
  );
}

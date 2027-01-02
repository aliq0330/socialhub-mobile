import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';

import { useT } from '@/core/i18n';
import { Text } from '@/shared/components';

import type { MenuSpot } from '../client/tableLayout.ts';
import type { OkeyTheme } from '../themes.ts';
import { SIGN } from './art.ts';
import { OkeyIcon, type OkeyIconName } from './OkeyIcon.tsx';
import { useOkeyTheme, useThemed } from './skin.ts';

/** The small menu of the table, under its button: settings and the way out. A tap beside it puts it away. */
export function MenuCard({ spot, onClose, onSettings, onLeave }: { spot: MenuSpot; onClose: () => void; onSettings: () => void; onLeave: () => void }) {
  const t = useT();
  const a = useOkeyTheme();
  const styles = useThemed(createStyles);
  const row = (icon: OkeyIconName, label: string, color: string, onPress: () => void) => (
    <Pressable key={icon} accessibilityRole="button" accessibilityLabel={label} onPress={() => { onClose(); onPress(); }} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <OkeyIcon name={icon} size={24} />
      <Text variant="bodyStrong" numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ color, fontSize: 14.5, flexShrink: 1 }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Pressable accessibilityRole="button" accessibilityLabel={t('games.talk.close')} onPress={onClose} style={StyleSheet.absoluteFill} />
      <View style={[styles.card, spot]}>
        <LinearGradient colors={[...a.panel]} style={StyleSheet.absoluteFill} />
        {row('gear', t('arcade.kit.settings'), a.text, onSettings)}
        <View style={styles.line} />
        {row('leave', t('okey.menu.leave'), a.danger, onLeave)}
      </View>
    </View>
  );
}

const createStyles = (a: OkeyTheme) => StyleSheet.create({
  card: { position: 'absolute', minWidth: 210, maxWidth: 320, borderRadius: 16, overflow: 'hidden', borderWidth: 1.5, borderColor: a.plateEdge, paddingVertical: 4, shadowColor: SIGN.shade, shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 48, paddingHorizontal: 14 },
  pressed: { backgroundColor: a.tab },
  line: { height: 1, marginHorizontal: 12, backgroundColor: a.grid },
});

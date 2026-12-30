import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Icon, Text } from '@/shared/components';
import { canTurnPhone } from '@/shared/utils/turnPhone';

const createStyles = (t: Theme) => ({
  root: { ...StyleSheet.absoluteFill, zIndex: 100, alignItems: 'center' as const, justifyContent: 'center' as const, padding: 32, gap: 12, backgroundColor: t.colors.background },
  center: { textAlign: 'center' as const },
});

/** A table made for a phone on its side, opened upright where the app cannot turn the phone (the web site): says so. Turning the phone takes it away. */
export function TurnHint() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { width, height } = useWindowDimensions();
  const [closed, setClosed] = useState(false);
  if (closed || canTurnPhone() || width >= height) return null;
  return (
    <View style={styles.root}>
      <Icon name="turn-landscape" size={56} />
      <Text variant="heading" accessibilityRole="header" style={styles.center}>{t('arcade.kit.turnTitle')}</Text>
      <Text variant="body" tone="secondary" style={styles.center}>{t('arcade.kit.turnText')}</Text>
      <Button label={t('arcade.kit.turnAnyway')} variant="secondary" onPress={() => setClosed(true)} />
    </View>
  );
}

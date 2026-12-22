import { StyleSheet, View } from 'react-native';

import { useGameLook, useStyles, type Theme } from '@/core/theme';

import { LookArt } from './LookArt';
import { Text } from './Text';

const createStyles = (t: Theme) => ({
  banner: { minHeight: 148, borderRadius: t.radius.xl, overflow: 'hidden' as const, justifyContent: 'flex-end' as const, backgroundColor: t.colors.lobby },
  words: { paddingHorizontal: 16, paddingTop: 60, paddingBottom: 24, gap: 2 },
  title: { color: t.colors.onLobby, fontSize: Math.round((t.typography.title.fontSize ?? 28) * 1.14), lineHeight: Math.round((t.typography.title.fontSize ?? 28) * 1.42) },
  subtitle: { color: t.colors.onLobbyDim, maxWidth: 300 },
});

/** The sign over a game's menu: its artwork with the game's name in its own typeface. Outside a game look it is a plain title block. */
export function LookBanner({ title, subtitle }: { title: string; subtitle?: string }) {
  const styles = useStyles(createStyles);
  const look = useGameLook();
  return (
    <View style={styles.banner}>
      {/* A long name runs over the picture: the picture steps back. */}
      {look ? <View style={[StyleSheet.absoluteFill, { opacity: title.length > 11 ? 0.42 : 1 }]}><LookArt /></View> : null}
      <View style={styles.words}>
        <Text variant="title" accessibilityRole="header" style={styles.title}>{title}</Text>
        {subtitle ? <Text variant="caption" style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

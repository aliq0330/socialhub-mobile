import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useLanguage } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

import { TEMPLATES } from '../engine/templates';
import { templateName, templateNote } from '../names';
import { Thumb } from './Thumb';

const createStyles = (t: Theme) => ({
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 12 },
  card: { borderRadius: 24, overflow: 'hidden' as const, backgroundColor: t.colors.surface },
  text: { padding: 12, gap: 2 },
  pressed: { opacity: 0.75 },
});

/** The designs a home can start from, each with a picture of the real thing. */
export function TemplateGrid({ onPick }: { onPick: (id: string) => void }) {
  useLanguage();
  const styles = useStyles(createStyles);
  const [width, setWidth] = useState(0);
  const columns = width > 640 ? 3 : 2;
  const w = Math.floor((width - 12 * (columns - 1)) / columns);
  return (
    <View style={styles.grid} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 &&
        TEMPLATES.map((d) => (
          <Pressable key={d.id} accessibilityRole="button" accessibilityLabel={templateName(d.id)} onPress={() => onPick(d.id)} style={({ pressed }) => [styles.card, { width: w }, pressed && styles.pressed]}>
            <Thumb id={`t-${d.id}`} size={w} height={Math.round(w * 0.78)} />
            <View style={styles.text}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {templateName(d.id)}
              </Text>
              <Text variant="caption" tone="secondary" numberOfLines={2}>
                {templateNote(d.id)}
              </Text>
            </View>
          </Pressable>
        ))}
    </View>
  );
}

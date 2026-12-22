import { Pressable, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

import { EMOTES } from '../engine/interactions';

import { Sheet } from './Sheet';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.md, justifyContent: 'center' as const },
  item: { width: 76, minHeight: 76, borderRadius: t.radius.lg, backgroundColor: t.colors.surfaceSecondary, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 2 },
  pressed: { opacity: 0.7 },
  icon: { fontSize: 28 },
});

interface Props {
  visible: boolean;
  onClose: () => void;
  onPick: (emoteId: string) => void;
}

/** Interaction menu: wave, clap, dance, salute, laugh, cry, heart, confetti. Rate limits apply in the engine. */
export function EmoteMenu({ visible, onClose, onPick }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <Sheet scroll visible={visible} title={t('multiplayer.emoteMenu.interact')} onClose={onClose}>
      <View style={styles.grid}>
        {EMOTES.map((e) => (
          <Pressable
            key={e.id}
            accessibilityRole="button"
            accessibilityLabel={e.label}
            onPress={() => {
              onPick(e.id);
              onClose();
            }}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            <Text style={styles.icon}>{e.icon}</Text>
            <Text variant="caption" tone="secondary">
              {e.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

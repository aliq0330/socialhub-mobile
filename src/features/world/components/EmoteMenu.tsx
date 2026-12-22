import { Pressable, ScrollView, View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useT } from '@/core/i18n';
import { Icon, Text, type IconName } from '@/shared/components';

import { EMOTES } from '../engine/interactions';

import { Sheet } from './Sheet';

const ICONS: Record<string, IconName> = {
  heart: 'heart', laugh: 'smile', clap: 'people', dance: 'play', magic: 'target', confetti: 'gift',
  wave: 'walk', salute: 'shield', cry: 'chatbubble-outline', handOnHip: 'profile',
};

const createStyles = (t: Theme) => ({
  // two rows of three show at once; the rest scroll
  scroll: { maxHeight: 194, flexGrow: 0 },
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, columnGap: '2.5%' as const, rowGap: 10 },
  item: { width: '31.6%' as const, height: 92, borderRadius: 20, backgroundColor: t.colors.surface, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8 },
  pressed: { opacity: 0.7 },
});

interface Props {
  visible: boolean;
  onClose: () => void;
  onPick: (emoteId: string) => void;
}

/** The emotes of the 3D room. Rate limits apply in the engine. */
export function EmoteMenu({ visible, onClose, onPick }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <Sheet visible={visible} title={t('multiplayer.emoteMenu.title')} onClose={onClose} minHeight={320}>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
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
              <Icon name={ICONS[e.id] ?? 'smile'} size={24} color={colors.text} />
              <Text variant="captionStrong" numberOfLines={1}>
                {e.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </Sheet>
  );
}

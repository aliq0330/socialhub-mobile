import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { worldKit } from '@/features/world';
import { Text } from '@/shared/components';

const { ReactionArt } = worldKit;

export interface PersonTag {
  id: string;
  x: number;
  y: number;
  name: string;
  self: boolean;
  far: number;
  reaction: string | null;
}

const createStyles = (t: Theme) => ({
  tag: { position: 'absolute' as const, width: 120, alignItems: 'center' as const, borderRadius: 10, paddingVertical: 2, paddingHorizontal: 6, backgroundColor: t.colors.hud },
  text: { color: t.colors.onHud },
  reaction: { position: 'absolute' as const, width: 46, height: 46, borderRadius: 23, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.onPhoto },
});

/** Names and reactions over the people in a home. They take no touches: the view underneath finds the tag under a tap. */
export function PeopleTags({ tags }: { tags: readonly PersonTag[] }) {
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <>
      {tags.map((l) => (
        <View key={l.id} pointerEvents="none" style={[styles.tag, { left: l.x - 60, top: l.y - 22 }]}>
          <Text variant="caption" numberOfLines={1} style={styles.text}>
            {l.self ? t('common.shared.you') : l.name}
          </Text>
        </View>
      ))}
      {tags.map((l) =>
        l.reaction ? (
          <View key={`${l.id}-r`} pointerEvents="none" style={[styles.reaction, { left: l.x - 23, top: l.y - 72 }]}>
            <ReactionArt id={l.reaction} size={36} />
          </View>
        ) : null,
      )}
    </>
  );
}

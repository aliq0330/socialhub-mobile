import { useState } from 'react';
import { View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Chip, Notice, Text } from '@/shared/components';

import { StepScreen } from '../components/StepScreen';
import { Group } from '../components/Controls';
import { ANIMATIONS, ANIMATION_IDS } from '../domain/animation';
import { useAvatarEditor } from '../hooks/AvatarEditorContext';
import { AvatarView } from '../rendering/AvatarView';
import { getActiveRenderer, getRendererStatus } from '../rendering/registry';
import type { AvatarFraming } from '../rendering/types';

const createStyles = (t: Theme) => ({
  stage: { alignItems: 'center' as const, padding: t.spacing.lg, borderRadius: t.radius.lg, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
});

/** Screen 7 of 10: preview before saving. Says plainly which renderer is active and what it cannot do. */
export function AvatarPreviewScreen() {
  const styles = useStyles(createStyles);
  const { config } = useAvatarEditor();
  const [framing, setFraming] = useState<AvatarFraming>('full');
  const status = getRendererStatus();
  const renderer = getActiveRenderer();

  return (
    <StepScreen title="Preview" hint="Check your avatar from head to toe before saving." next="/avatar/save" nextLabel="Continue to save" noStage>
      <View style={styles.stage}>
        <AvatarView config={config} size={framing === 'full' ? 340 : 260} framing={framing} />
      </View>
      <View style={styles.chips}>
        <Chip label="Full body" selected={framing === 'full'} onPress={() => setFraming('full')} />
        <Chip label="Portrait" selected={framing === 'bust'} onPress={() => setFraming('bust')} />
      </View>
      <Notice
        tone={status.threeAvailable ? 'success' : 'info'}
        title={status.threeAvailable ? '3D preview' : `Showing the ${status.activeLabel} preview`}
        message={
          status.threeAvailable
            ? 'The 3D renderer is active.'
            : `3D is not available yet. ${status.threeReason ?? ''} Your avatar is stored in a renderer-independent format, so it will show in 3D once that is ready.`
        }
      />
      <Group label="Animations">
        <View style={styles.chips}>
          {ANIMATION_IDS.map((id) => {
            const supported = renderer.supportedAnimations.includes(id);
            return <Chip key={id} label={ANIMATIONS[id].label} selected={supported && id === 'idle'} />;
          })}
        </View>
        <Text variant="caption" tone="secondary">
          Only “Idle” is available in the current preview. The other animations need the 3D renderer.
        </Text>
      </Group>
    </StepScreen>
  );
}

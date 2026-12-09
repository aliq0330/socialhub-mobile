import { useState } from 'react';
import { View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Chip, Notice, Text } from '@/shared/components';

import { StepScreen } from '../components/StepScreen';
import { Group } from '../components/Controls';
import { ANIMATION_IDS, animationLabel } from '../domain/animation';
import { useAvatarEditor } from '../hooks/AvatarEditorContext';
import { AvatarView } from '../rendering/AvatarView';
import { getActiveRenderer, getRendererStatus } from '../rendering/registry';
import type { AvatarFraming } from '../rendering/types';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  stage: { alignItems: 'center' as const, padding: t.spacing.lg, borderRadius: t.radius.lg, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
});

/** Screen 7 of 10: preview before saving. Says plainly which renderer is active and what it cannot do. */
export function AvatarPreviewScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { config } = useAvatarEditor();
  const [framing, setFraming] = useState<AvatarFraming>('full');
  const status = getRendererStatus();
  const renderer = getActiveRenderer();

  return (
    <StepScreen title={t('common.shared.preview')} hint={t('avatar.avatarPreviewScreen.checkAvatarHeadToeBefore')} next="/avatar/save" nextLabel={t('avatar.avatarPreviewScreen.continueSave')} noStage>
      <View style={styles.stage}>
        <AvatarView config={config} size={framing === 'full' ? 340 : 260} framing={framing} />
      </View>
      <View style={styles.chips}>
        <Chip label={t('avatar.avatarPreviewScreen.fullBody')} selected={framing === 'full'} onPress={() => setFraming('full')} />
        <Chip label={t('avatar.avatarPreviewScreen.portrait')} selected={framing === 'bust'} onPress={() => setFraming('bust')} />
      </View>
      <Notice
        tone={status.threeAvailable ? 'success' : 'info'}
        title={status.threeAvailable ? t('avatar.avatarPreviewScreen.text3DPreview') : t('avatar.avatarPreviewScreen.showingPreview', { activeLabel: status.activeLabel })}
        message={
          status.threeAvailable
            ? t('avatar.avatarPreviewScreen.text3DRendererActive')
            : t('avatar.avatarPreviewScreen.threeUnavailable', { reason: status.threeReason ?? '' })
        }
      />
      <Group label={t('avatar.avatarPreviewScreen.animations')}>
        <View style={styles.chips}>
          {ANIMATION_IDS.map((id) => {
            const supported = renderer.supportedAnimations.includes(id);
            return <Chip key={id} label={animationLabel(id)} selected={supported && id === 'idle'} />;
          })}
        </View>
        <Text variant="caption" tone="secondary">
          {t('avatar.avatarPreviewScreen.onlyIdleAvailableCurrentPreview')}</Text>
      </Group>
    </StepScreen>
  );
}

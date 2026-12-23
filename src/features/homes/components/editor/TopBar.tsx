import { memo } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

import type { SaveStatus } from '../../services';
import { GlassBar, GlassButton } from './ui';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'flex-start' as const, gap: 8 },
  state: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5, alignSelf: 'center' as const, height: 26, borderRadius: 13, paddingHorizontal: 10, marginTop: 8, backgroundColor: t.colors.hud },
  text: { color: t.colors.onHud, fontSize: 11, lineHeight: 14 },
});

/** Close, one step back and forward, walk through it, and everything else. */
function TopBarBase({ canUndo, canRedo, onUndo, onRedo, onClose, onWalk, onMenu }: { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void; onClose: () => void; onWalk: () => void; onMenu: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <View style={styles.row} pointerEvents="box-none">
      <GlassBar>
        <GlassButton icon="close" label={t('common.shared.close')} onPress={onClose} />
      </GlassBar>
      <GlassBar>
        <GlassButton icon="undo" label={t('homes.editor.undo')} disabled={!canUndo} onPress={onUndo} />
        <GlassButton icon="redo" label={t('homes.editor.redo')} disabled={!canRedo} onPress={onRedo} />
      </GlassBar>
      <GlassBar>
        <GlassButton icon="walk" label={t('homes.editor.walk')} onPress={onWalk} />
        <GlassButton icon="more" label={t('homes.editor.more')} onPress={onMenu} />
      </GlassBar>
    </View>
  );
}

/** Whether the last change is safe. */
function SaveStateBase({ status, phone }: { status: SaveStatus; phone: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const text: Record<SaveStatus, string> = {
    none: '',
    saved: phone ? t('homes.save.phone') : t('homes.save.saved'),
    dirty: t('homes.save.dirty'),
    saving: t('homes.save.saving'),
    offline: t('homes.save.offline'),
    failed: t('homes.save.failed'),
    conflict: t('homes.save.conflict'),
  };
  if (status === 'none') return null;
  return (
    <View style={styles.state} pointerEvents="none" accessibilityLiveRegion="polite">
      <Icon name={status === 'saved' ? 'check' : status === 'dirty' || status === 'saving' ? 'refresh' : 'cloud-off'} size={12} color={colors.onHud} />
      <Text style={styles.text}>{text[status]}</Text>
    </View>
  );
}
export const TopBar = memo(TopBarBase);
export const SaveState = memo(SaveStateBase);

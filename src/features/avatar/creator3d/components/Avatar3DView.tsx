import { useIsFocused } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

import { avatarClip } from '../engine/animations';
import type { AvatarCreatorConfig } from '../engine/types';

import { CreatorViewport, type Figure, type ViewportStatus } from './CreatorViewport';

const createStyles = (t: Theme) => ({
  stage: { overflow: 'hidden' as const, borderRadius: t.radius.lg, backgroundColor: t.colors.surfaceSecondary },
  bare: { borderRadius: 0, backgroundColor: 'transparent' as const },
  centre: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, gap: t.spacing.sm, padding: t.spacing.lg },
  hint: { position: 'absolute' as const, left: 0, right: 0, bottom: t.spacing.sm, textAlign: 'center' as const },
});

interface Props {
  config: AvatarCreatorConfig;
  /** Two who stand together, instead of `config` alone. */
  pair?: readonly [Figure, Figure];
  height: number;
  /** Spoken name of the view, e.g. "3D avatar of ayse". */
  label: string;
  /** No rounded well and no turn hint: the view sits on a stage drawn by the screen (profile). */
  bare?: boolean;
  /** See-through, head and chest only: the opening of a profile page, which draws the wall and the name behind. */
  portrait?: boolean;
}

/**
 * A saved 3D avatar shown live (idle animation, sideways swipe turns it). The 3D scene only exists while the screen is in front:
 * another tab or a screen pushed on top unmounts it, which frees the GPU memory.
 */
export function Avatar3DView({ config, pair, height, label, bare, portrait }: Props) {
  const t = useT();
  const theme = useTheme();
  const styles = useStyles(createStyles);
  const focused = useIsFocused();
  const [status, setStatus] = useState<ViewportStatus>('loading');
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const onStatus = useCallback((s: ViewportStatus, _stats: unknown, e: string | null) => {
    setStatus(s);
    setError(e);
  }, []);

  return (
    <View style={[styles.stage, (bare || portrait) && styles.bare, { height }]} accessible accessibilityRole="image" accessibilityLabel={label}>
      {focused ? (
        <CreatorViewport
          key={`${pair ? 'two' : 'one'}:${attempt}`}
          figures={pair ?? [{ config, clip: avatarClip(config) }]}
          background={portrait ? null : bare ? theme.colors.stage[1] : theme.colors.surfaceSecondary}
          frame={portrait ? 'bust' : 'full'}
          onStatus={onStatus}
        />
      ) : null}
      {status !== 'ready' ? (
        <View style={styles.centre} pointerEvents={status === 'error' ? 'auto' : 'none'}>
          {status === 'loading' ? <ActivityIndicator color={theme.colors.primary} /> : null}
          <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
            {status === 'error' ? t('avatarCreator.ui.loadFailed') : t('avatarCreator.ui.loading')}
          </Text>
          {status === 'error' && error ? (
            <Text variant="caption" tone="muted" style={{ textAlign: 'center' }} numberOfLines={4}>
              {error}
            </Text>
          ) : null}
          {status === 'error' ? (
            <Button
              label={t('avatarCreator.ui.retry')}
              compact
              variant="secondary"
              onPress={() => {
                setStatus('loading');
                setAttempt((a) => a + 1);
              }}
            />
          ) : null}
        </View>
      ) : bare || portrait ? null : (
        <Text variant="caption" tone="muted" style={styles.hint} pointerEvents="none">
          {t('avatarCreator.profile.turnHint')}
        </Text>
      )}
    </View>
  );
}

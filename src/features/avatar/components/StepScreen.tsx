import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStyles, type Theme } from '@/core/theme';
import { Button, Notice, Text } from '@/shared/components';

import { useAvatarEditor } from '../hooks/AvatarEditorContext';
import { AvatarView } from '../rendering/AvatarView';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  stage: {
    alignItems: 'center' as const,
    paddingVertical: t.spacing.sm,
    backgroundColor: t.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.border,
  },
  body: { padding: t.layout.screenPadding, gap: t.spacing.xl },
  footer: {
    flexDirection: 'row' as const,
    gap: t.spacing.md,
    paddingHorizontal: t.layout.screenPadding,
    paddingTop: t.spacing.md,
    borderTopWidth: 1,
    borderTopColor: t.colors.border,
    backgroundColor: t.colors.background,
  },
  grow: { flex: 1 },
});

interface StepScreenProps {
  title: string;
  hint?: string;
  children: ReactNode;
  /** Route of the next step. Omit on the last step. */
  next?: Href;
  nextLabel?: string;
  /** Hide the live preview (the preview screen draws its own). */
  noStage?: boolean;
  stageSize?: number;
  /** Replaces the default Back/Next footer. */
  footer?: ReactNode;
}

/** Shared frame of the creator steps: live preview on top, options in the middle, Back/Next below. */
export function StepScreen({ title, hint, children, next, nextLabel, noStage, stageSize = 210, footer }: StepScreenProps) {
  const t = useT();
  const nextText = nextLabel ?? t('avatar.stepScreen.next');
  const styles = useStyles(createStyles);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const editor = useAvatarEditor();
  const { clearNotes } = editor;
  // A "hair style was reset" note belongs to the step where it happened, not to every later one.
  useFocusEffect(useCallback(() => clearNotes, [clearNotes]));

  return (
    <View style={styles.root}>
      {noStage ? null : (
        <View style={styles.stage}>
          <AvatarView config={editor.config} size={stageSize} />
        </View>
      )}
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={{ gap: 4 }}>
          <Text variant="heading" accessibilityRole="header">
            {title}
          </Text>
          {hint ? (
            <Text variant="body" tone="secondary">
              {hint}
            </Text>
          ) : null}
        </View>
        {editor.notes.map((note) => (
          <Notice key={note} tone="info" message={note} />
        ))}
        {children}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {footer ?? (
          <>
            <View style={styles.grow}>
              <Button label={t('common.shared.back')} variant="secondary" icon="chevron-back" fullWidth onPress={() => (router.canGoBack() ? router.back() : router.replace('/avatar'))} />
            </View>
            {next ? (
              <View style={styles.grow}>
                <Button label={nextText} fullWidth onPress={() => router.push(next)} />
              </View>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}

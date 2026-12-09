import { View } from 'react-native';

import { isSupabaseConfigured } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Card, DemoDataNotice, Icon, Screen, Text, type IconName } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';
import { withAlpha } from '@/shared/utils';

import type { CreateOption } from '../types';
import { translate, useT } from '@/core/i18n';

const OPTIONS: CreateOption[] = [
  { id: 'post', get title() { return translate('create.createScreen.textPost'); }, get description() { return translate('create.createScreen.shareThoughtFollowers'); }, icon: 'create-outline' },
  { id: 'photo', get title() { return translate('create.createScreen.photo'); }, get description() { return translate('create.createScreen.uploadPhotosLibrary'); }, icon: 'image-outline' },
  { id: 'video', get title() { return translate('common.shared.video'); }, get description() { return translate('create.createScreen.recordUploadShortClip'); }, icon: 'videocam-outline' },
  { id: 'room', get title() { return translate('create.createScreen.voiceRoom'); }, get description() { return translate('create.createScreen.goLiveTalkCrowd'); }, icon: 'mic-outline' },
  { id: 'event', get title() { return translate('common.shared.event'); }, get description() { return translate('create.createScreen.scheduleGameNightMeetup'); }, icon: 'calendar-outline' },
];

const createStyles = (t: Theme) => ({
  option: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: t.radius.md,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  text: { flex: 1, gap: 2 },
  list: { gap: t.spacing.md },
});

function OptionRow({ option, index }: { option: CreateOption; index: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const accent = useAccentColor(index);
  return (
    <Card>
      <View style={styles.option} accessibilityState={{ disabled: true }}>
        <View style={[styles.iconBox, { backgroundColor: withAlpha(accent, 0.15) }]}>
          <Icon name={option.icon as IconName} size={24} color={accent} />
        </View>
        <View style={styles.text}>
          <Text variant="subheading">{option.title}</Text>
          <Text variant="caption" tone="secondary">
            {option.description}
          </Text>
        </View>
        <Badge label={t('create.optionRow.soon')} />
      </View>
    </Card>
  );
}

export function CreateScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <Screen title={t('common.shared.create')} subtitle={t('create.createScreen.shareSomethingCommunity')} safeTop>
      <DemoDataNotice
        message={
          isSupabaseConfigured
            ? t('create.createScreen.supabaseConfiguredButPublishingFlows')
            : t('create.createScreen.publishingNeedsBackendConnectSupabase')
        }
      />
      <View style={styles.list}>
        {OPTIONS.map((option, index) => (
          <OptionRow key={option.id} option={option} index={index} />
        ))}
      </View>
    </Screen>
  );
}

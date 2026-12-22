import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { Button, Chip, Notice, Text } from '@/shared/components';

import { useIsMuted, useModerationUser, useSetMuted } from '../hooks/useModeration';
import { ReportSheet } from './ReportSheet';

/** How long a mute lasts, in days; null = until lifted. */
const DURATIONS = [1, 7, 30, null] as const;

/**
 * On someone else's profile: report them, or mute them for a while (their messages stop notifying me; they are not told and
 * nothing else changes). Blocking stays in the friends section next to it.
 */
export function ProfileSafetySection({ userId, username, isMine }: { userId: string; username: string; isMine: boolean }) {
  const t = useT();
  const { live } = useModerationUser();
  const muted = useIsMuted(userId);
  const setMuted = useSetMuted();
  const [reporting, setReporting] = useState(false);
  const [choosing, setChoosing] = useState(false);
  if (isMine || !live) return null;
  const isMuted = muted.data === true;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button
            label={isMuted ? t('moderation.mute.unmute') : t('moderation.mute.mute')}
            icon={isMuted ? 'bell' : 'bell-off'}
            variant="secondary"
            fullWidth
            disabled={muted.isPending}
            loading={setMuted.isPending}
            onPress={() => (isMuted ? setMuted.mutate({ userId, muted: false }) : setChoosing((v) => !v))}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={t('moderation.report.button')} icon="flag" variant="secondary" fullWidth onPress={() => setReporting(true)} />
        </View>
      </View>
      {choosing && !isMuted ? (
        <View style={{ gap: 8 }}>
          <Text variant="caption" tone="secondary">{t('moderation.mute.howLong')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {DURATIONS.map((days) => (
              <Chip
                key={String(days)}
                label={days === null ? t('moderation.mute.forever') : t('moderation.mute.days', { count: days })}
                onPress={() => {
                  setChoosing(false);
                  setMuted.mutate({ userId, muted: true, days });
                }}
              />
            ))}
          </View>
        </View>
      ) : null}
      {setMuted.isError ? <Notice tone="error" message={setMuted.error.message} /> : null}
      <ReportSheet visible={reporting} onClose={() => setReporting(false)} targetKind="user" targetId={userId} targetName={username} />
    </View>
  );
}

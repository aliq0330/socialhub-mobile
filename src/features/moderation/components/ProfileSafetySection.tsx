import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { Button, Notice } from '@/shared/components';

import { useIsMuted, useModerationUser, useSetMuted } from '../hooks/useModeration';
import { ReportSheet } from './ReportSheet';

/**
 * On someone else's profile: report them, or mute them (their messages stop notifying me; they are not told and nothing else changes).
 * Blocking stays in the friends section next to it.
 */
export function ProfileSafetySection({ userId, username, isMine }: { userId: string; username: string; isMine: boolean }) {
  const t = useT();
  const { live } = useModerationUser();
  const muted = useIsMuted(userId);
  const setMuted = useSetMuted();
  const [reporting, setReporting] = useState(false);
  if (isMine || !live) return null;
  const isMuted = muted.data === true;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button
            label={isMuted ? t('moderation.mute.unmute') : t('moderation.mute.mute')}
            icon={isMuted ? 'notifications-outline' : 'notifications-off-outline'}
            variant="secondary"
            fullWidth
            disabled={muted.isPending}
            loading={setMuted.isPending}
            onPress={() => setMuted.mutate({ userId, muted: !isMuted })}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={t('moderation.report.button')} icon="flag-outline" variant="secondary" fullWidth onPress={() => setReporting(true)} />
        </View>
      </View>
      {setMuted.isError ? <Notice tone="error" message={setMuted.error.message} /> : null}
      <ReportSheet visible={reporting} onClose={() => setReporting(false)} targetKind="user" targetId={userId} targetName={username} />
    </View>
  );
}

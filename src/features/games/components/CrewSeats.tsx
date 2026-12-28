import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Icon, Text } from '@/shared/components';

import { CREW_MOST, type Crew, type CrewMember } from '../engine/crews';
import { personName } from '../labels';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: 8 },
  seat: { flex: 1, minWidth: 0, minHeight: 44, alignItems: 'center' as const, gap: 6 },
  empty: { alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 2, borderStyle: 'dashed' as const, borderColor: t.colors.border, backgroundColor: t.colors.surfaceSecondary },
  mark: { position: 'absolute' as const, bottom: -4, right: -4, width: 22, height: 22, borderRadius: 11, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.success, borderWidth: 2, borderColor: t.colors.surface },
  lead: { position: 'absolute' as const, top: -6, left: -6, width: 22, height: 22, borderRadius: 11, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary, borderWidth: 2, borderColor: t.colors.surface },
});

/** The four places of a group: who is in, who leads, who is ready, and a "+" where somebody is missing. */
export function CrewSeats({ crew, me, size = 56, onInvite, onPerson }: { /** null = nobody yet. */ crew: Crew | null; me: string | null; size?: number; onInvite?: () => void; onPerson?: (m: CrewMember) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const members = crew?.members ?? [];
  return (
    <View style={styles.row}>
      {members.map((m) => {
        const leads = m.userId === crew!.leaderId;
        const name = m.userId === me ? t('games.results.you') : personName(m.user);
        const says = [name, leads ? t('games.group.leader') : m.ready ? t('games.group.ready') : t('games.group.notReady')].join(', ');
        return (
          <Pressable key={m.userId} accessibilityRole={onPerson ? 'button' : undefined} accessibilityLabel={says} disabled={!onPerson} onPress={() => onPerson?.(m)} style={[styles.seat, { opacity: m.here || m.userId === me ? 1 : 0.55 }]}>
            <View>
              <Avatar name={personName(m.user)} uri={m.user?.avatarUrl ?? null} userId={m.userId} size={size} />
              {leads ? <View style={styles.lead}><Icon name="star" size={12} color={colors.onPrimary} /></View> : null}
              {m.ready && !leads ? <View style={styles.mark}><Icon name="check" size={12} color={colors.surface} /></View> : null}
            </View>
            <Text variant="captionStrong" numberOfLines={1}>{name}</Text>
          </Pressable>
        );
      })}
      {Array.from({ length: CREW_MOST - members.length }, (_, i) => (
        <Pressable key={i} accessibilityRole="button" accessibilityLabel={t('games.group.invite')} disabled={!onInvite} onPress={onInvite} style={({ pressed }) => [styles.seat, pressed && { opacity: 0.7 }]}>
          <View style={[styles.empty, { width: size, height: size, borderRadius: size / 2 }]}><Icon name="plus" size={20} color={colors.textSecondary} /></View>
          <Text variant="caption" tone="secondary" numberOfLines={1}>{t('games.group.empty')}</Text>
        </Pressable>
      ))}
    </View>
  );
}

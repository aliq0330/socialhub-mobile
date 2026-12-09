import type { ReactNode } from 'react';
import { Image, View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Badge, Card, GradientCover, Text } from '@/shared/components';

import type { Profile } from '../types';
import { formatDate, useT, type TFunction } from '@/core/i18n';

const COVER_HEIGHT = 120;
const AVATAR_SIZE = 84;

const createStyles = (t: Theme) => ({
  body: { paddingHorizontal: t.spacing.lg, paddingBottom: t.spacing.lg, gap: t.spacing.sm },
  avatarRow: { marginTop: -(AVATAR_SIZE / 2), flexDirection: 'row' as const, alignItems: 'flex-end' as const, justifyContent: 'space-between' as const },
  avatarRing: { borderRadius: AVATAR_SIZE, borderWidth: 4, padding: 0 },
  names: { gap: t.spacing.xxs },
  badges: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.xs },
});

function joined(iso: string, t: TFunction): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : t('profile.profileCard.joined', { value: formatDate(date, 'monthYear') });
}

interface ProfileCardProps {
  profile: Profile;
  /** Badges such as "Demo profile". */
  badges?: ReactNode;
  /** Actions under the bio (buttons). */
  actions?: ReactNode;
  /** Local previews that replace the saved images until they are uploaded. */
  avatarPreviewUri?: string | null;
  coverPreviewUri?: string | null;
}

/** Cover, avatar, name, username and bio. Used for your own profile and for public profiles. */
export function ProfileCard({ profile, badges, actions, avatarPreviewUri, coverPreviewUri }: ProfileCardProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const name = profile.displayName ?? profile.username;
  const coverUri = coverPreviewUri ?? profile.coverUrl;
  const avatarUri = avatarPreviewUri ?? profile.avatarUrl;

  return (
    <Card padded={false}>
      {coverUri ? (
        <Image source={{ uri: coverUri }} accessibilityLabel={t('profile.profileCard.coverPhoto', { name })} style={{ height: COVER_HEIGHT, width: '100%' }} resizeMode="cover" />
      ) : (
        <GradientCover color={colors.accents[1]} icon="sparkles" height={COVER_HEIGHT} />
      )}
      <View style={styles.body}>
        <View style={styles.avatarRow}>
          <View style={[styles.avatarRing, { borderColor: colors.surface }]}>
            <Avatar name={name} size={AVATAR_SIZE} uri={avatarUri} />
          </View>
        </View>
        <View style={styles.names}>
          <Text variant="title" accessibilityRole="header">
            {name}
          </Text>
          <Text variant="body" tone="secondary">
            @{profile.username}
          </Text>
        </View>
        {profile.bio ? <Text variant="body">{profile.bio}</Text> : null}
        <View style={styles.badges}>
          {joined(profile.createdAt, t) ? <Badge label={joined(profile.createdAt, t)} icon="calendar-outline" /> : null}
          {badges}
        </View>
        {actions}
      </View>
    </Card>
  );
}

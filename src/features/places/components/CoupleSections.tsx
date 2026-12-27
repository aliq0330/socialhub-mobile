import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useCurrentUserId, type PublicProfileSectionProps } from '@/features/account/public';
import { Avatar, Badge, Icon, ListGroup, ListRow, Text } from '@/shared/components';

import { useCoupleOf, useWeddingHome } from '../hooks/useWeddingHome';

import { RingArt } from './WeddingArt';

const createStyles = (t: Theme) => ({
  card: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, padding: 14, borderRadius: 24, backgroundColor: t.colors.surface },
  grow: { flex: 1, minWidth: 0, gap: 1 },
});

/** "Married to ..." on a profile: the ring, the other one, since when. Nothing for everybody else. */
export function CoupleCard({ userId }: { userId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const me = useCurrentUserId();
  const { data } = useCoupleOf(userId);
  if (!data) return null;
  const days = data.since ? Math.floor((Date.now() - data.since) / 86_400_000) : 0;
  const married = data.status === 'married';
  const text = t(married ? 'places.wedding.marriedWith' : 'places.wedding.engagedWith', { name: data.partner.name });
  return (
    <Pressable style={styles.card} accessibilityRole="button" accessibilityLabel={text} onPress={() => (userId === me ? router.push(ROUTES.wedding) : router.push(ROUTES.user(data.username)))}>
      <RingArt id={data.ring} size={46} />
      <View style={styles.grow}>
        <Text variant="bodyStrong" numberOfLines={1}>{text}</Text>
        <Text variant="caption" tone="secondary">{days > 0 ? t('places.wedding.days', { count: days }) : t(married ? 'places.wedding.todayMarried' : 'places.wedding.todayEngaged')}</Text>
      </View>
      <Avatar name={data.partner.name} uri={data.partner.avatarUrl} userId={data.partner.id} size={46} />
    </Pressable>
  );
}
export const PublicCoupleSection = ({ userId }: PublicProfileSectionProps) => <CoupleCard userId={userId} />;
export function MyCoupleSection() {
  const me = useCurrentUserId();
  return me ? <CoupleCard userId={me} /> : null;
}

/** On the page of the wedding hall: the way to one's own marriage and to the invitations. */
export function WeddingHallCard() {
  const t = useT();
  const { colors } = useTheme();
  const { data } = useWeddingHome();
  if (!data) return null;
  const waiting = data.askedMe.length + data.invitations.filter((w) => w.open).length;
  return (
    <ListGroup>
      <ListRow
        leading={<Icon name="heart" size={26} color={colors.accents[2]} />}
        title={t('places.wedding.openPage')}
        subtitle={data.couple ? t(data.couple.status === 'married' ? 'places.wedding.marriedWith' : 'places.wedding.engagedWith', { name: data.couple.partner.name }) : t('places.wedding.openHint')}
        onPress={() => router.push(ROUTES.wedding)}
        trailing={waiting ? <Badge label={String(waiting)} /> : undefined}
      />
    </ListGroup>
  );
}

import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isDemoId } from '@/core/demo';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Badge, Button, EmptyState, ErrorState, IconButton, LoadingState, NavBar, ProfileHero, Screen, Sheet, StatCell, Text } from '@/shared/components';

import { useMyProfile, useProfileByUsername, useProfileStats } from '../hooks/useAccountData';
import { usePublicProfileSections } from '../publicProfileSections';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * Another person's public profile. A profile that does not exist and one that its owner keeps
 * private look the same on purpose, so privacy settings cannot be probed.
 */
export function PublicProfileScreen({ username }: { username: string }) {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const query = useProfileByUsername(username);
  const mine = useMyProfile().data;
  const stats = useProfileStats(query.data?.id ?? null).data;
  const sections = usePublicProfileSections();
  const [menu, setMenu] = useState(false);

  if (!query.data) {
    return (
      <Screen safeTop scroll={false}>
        <NavBar />
        {query.isPending ? <LoadingState layout="list" count={1} /> : null}
        {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}
        {query.isSuccess ? (
          <EmptyState
            icon="lock-closed-outline"
            title={t('profile.publicProfileScreen.profileUnavailable')}
            description={t('profile.publicProfileScreen.profileDoesExistItsOwner')}
            actionLabel={t('profile.publicProfileScreen.goBack')}
            onAction={goBack}
          />
        ) : null}
      </Screen>
    );
  }
  const profile = query.data;
  const isMine = mine?.id === profile.id;
  const name = profile.displayName ?? profile.username;
  const props = { userId: profile.id, username: profile.username, isMine };
  const inArea = (area: 'hero' | 'actions' | 'menu' | undefined) =>
    sections.filter((s) => s.area === area).map(({ id, component: Section }) => <Section key={id} {...props} />);
  const number = (value: number | undefined) => (value === undefined ? '–' : formatNumber(value));

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentInsetAdjustmentBehavior="never" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <ProfileHero
          name={name}
          left={<IconButton icon="chevron-left" variant="glass" label={t('common.shared.back')} onPress={goBack} />}
          right={isMine ? null : <IconButton icon="more" variant="glass" label={t('profile.publicProfileScreen.options')} onPress={() => setMenu(true)} />}
        >
          {inArea('hero')}
        </ProfileHero>
        <View style={{ paddingHorizontal: 16, marginTop: -18, gap: 12 }}>
          <View style={{ gap: 4 }}>
            <Text variant="title" accessibilityRole="header" numberOfLines={2} style={{ letterSpacing: -1.4 }}>
              {name}
            </Text>
            <Text variant="caption" tone="secondary" style={{ fontSize: 13, lineHeight: 18 }} numberOfLines={4}>
              {profile.bio || `@${profile.username}`}
            </Text>
            {isDemoId(profile.id) ? <Badge icon="flask-outline" label={t('common.demo.account')} /> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <StatCell value={number(stats?.friends)} label={t('profile.stats.friends')} />
            <StatCell value={number(stats?.level)} label={t('profile.stats.levelLabel')} />
            {isMine ? <StatCell value={number(stats?.events)} label={t('profile.stats.events')} /> : <StatCell value={number(stats?.mutual)} label={t('profile.stats.mutual')} />}
          </View>
          {isMine ? (
            <Button label={t('common.shared.editProfile')} icon="pen" variant="secondary" fullWidth onPress={() => router.push('/edit-profile')} />
          ) : (
            <View style={{ flexDirection: 'row', gap: 10 }}>{inArea('actions')}</View>
          )}
          {inArea(undefined)}
        </View>
      </ScrollView>
      <Sheet scroll visible={menu} title={t('profile.publicProfileScreen.options')} onClose={() => setMenu(false)}>
        <View style={{ gap: 10 }}>{inArea('menu')}</View>
      </Sheet>
    </View>
  );
}

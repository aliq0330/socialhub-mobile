import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isDemoId } from '@/core/demo';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Badge, Button, EmptyState, ErrorState, IconButton, LoadingState, NavBar, Notice, ProfileHead, ProfileHero, Screen, Sheet, StatCell, StatStrip } from '@/shared/components';

import { useMyProfile, useProfileByUsername, useProfileCard, useProfileStats } from '../hooks/useAccountData';
import { usePublicProfileSections } from '../publicProfileSections';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * Another person's public profile. A profile that does not exist and one that its owner keeps
 * private look the same on purpose, so privacy settings cannot be probed. One that is open to friends
 * only shows what the search shows of it anyway (name and picture) and the way to become a friend.
 */
export function PublicProfileScreen({ username }: { username: string }) {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const query = useProfileByUsername(username);
  const card = useProfileCard(username, query.isSuccess && !query.data);
  const mine = useMyProfile().data;
  const stats = useProfileStats(query.data?.id ?? null).data;
  const sections = usePublicProfileSections();
  const [menu, setMenu] = useState(false);

  const number = (value: number | undefined) => (value === undefined ? '–' : formatNumber(value));
  const at = (props: { userId: string; username: string; isMine: boolean }) => (area: 'hero' | 'badge' | 'actions' | 'menu' | undefined) =>
    sections.filter((s) => s.area === area).map(({ id, component: Section }) => <Section key={id} {...props} />);
  const options = (content: ReactNode) => (
    <Sheet scroll visible={menu} title={t('profile.publicProfileScreen.options')} onClose={() => setMenu(false)}>
      <View style={{ gap: 10 }}>{content}</View>
    </Sheet>
  );

  if (!query.data && card.data) {
    const who = card.data;
    const inArea = at({ userId: who.id, username: who.username, isMine: false });
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScrollView contentInsetAdjustmentBehavior="never" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
          <ProfileHero
            name={who.displayName ?? who.username}
            photo={who.avatarUrl}
            left={<IconButton icon="chevron-left" variant="glass" label={t('common.shared.back')} onPress={goBack} />}
            right={<IconButton icon="more" variant="glass" label={t('profile.publicProfileScreen.options')} onPress={() => setMenu(true)} />}
          />
          <View style={{ paddingHorizontal: 16, marginTop: -18, gap: 12 }}>
            <ProfileHead userId={who.id} name={who.displayName ?? who.username} photo={who.avatarUrl} line={`@${who.username}`} />
            {who.mutual > 0 ? <StatStrip><StatCell value={number(who.mutual)} label={t('profile.stats.mutual')} /></StatStrip> : null}
            <View style={{ flexDirection: 'row', gap: 10 }}>{inArea('actions')}</View>
            <Notice icon="lock-closed-outline" message={t('profile.publicProfileScreen.friendsOnly')} />
          </View>
        </ScrollView>
        {options(inArea('menu'))}
      </View>
    );
  }

  if (!query.data) {
    return (
      <Screen safeTop scroll={false}>
        <NavBar />
        {query.isPending || card.isLoading ? <LoadingState layout="list" count={1} /> : null}
        {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}
        {query.isSuccess && !card.isLoading ? (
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
  const inArea = at({ userId: profile.id, username: profile.username, isMine });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentInsetAdjustmentBehavior="never" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <ProfileHero
          name={name}
          photo={profile.avatarUrl}
          left={<IconButton icon="chevron-left" variant="glass" label={t('common.shared.back')} onPress={goBack} />}
          right={isMine ? null : <IconButton icon="more" variant="glass" label={t('profile.publicProfileScreen.options')} onPress={() => setMenu(true)} />}
        >
          {inArea('hero')}
        </ProfileHero>
        <View style={{ paddingHorizontal: 16, marginTop: -18, gap: 12 }}>
          <ProfileHead userId={profile.id} name={name} photo={profile.avatarUrl} line={profile.bio || `@${profile.username}`}>
            {isDemoId(profile.id) ? <Badge icon="flask-outline" label={t('common.demo.account')} /> : null}
            {inArea('badge')}
          </ProfileHead>
          <StatStrip>
            <StatCell value={number(stats?.friends)} label={t('profile.stats.friends')} />
            <StatCell value={number(stats?.level)} label={t('profile.stats.levelLabel')} />
            {isMine ? <StatCell value={number(stats?.events)} label={t('profile.stats.events')} /> : <StatCell value={number(stats?.mutual)} label={t('profile.stats.mutual')} />}
          </StatStrip>
          {isMine ? (
            <Button label={t('common.shared.editProfile')} icon="pen" variant="secondary" fullWidth onPress={() => router.push('/edit-profile')} />
          ) : (
            <View style={{ flexDirection: 'row', gap: 10 }}>{inArea('actions')}</View>
          )}
          {inArea(undefined)}
        </View>
      </ScrollView>
      {options(inArea('menu'))}
    </View>
  );
}

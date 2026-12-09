import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { useT, useTDynamic } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Chip, DemoDataNotice, ListItem, Notice, QueryBoundary, Screen, Text, TextField } from '@/shared/components';

import { CommunityCard } from '../components/CommunityCard';
import { communityKeys, useDiscoverCommunities, useMyCommunities, useMyCommunityInvites } from '../hooks/communityQueries';
import { communityService, isDemoCommunities } from '../services';
import { CATEGORIES, type CommunityCategory, type DiscoverSort } from '../types';

type Tab = 'discover' | 'mine' | 'invites';

const createStyles = (t: Theme) => ({
  list: { gap: t.spacing.md },
  chips: { flexDirection: 'row' as const, gap: t.spacing.sm },
  row: { flexDirection: 'row' as const, gap: t.spacing.sm, alignItems: 'center' as const },
  buttons: { flexDirection: 'row' as const, gap: t.spacing.sm },
});

/** Discover, my communities and my invitations. Joining and creating go through the server; the demo list is read-only. */
export function CommunitiesScreen() {
  const t = useT();
  const td = useTDynamic();
  const router = useRouter();
  const styles = useStyles(createStyles);
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('discover');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CommunityCategory | null>(null);
  const [sort, setSort] = useState<DiscoverSort>('popular');
  const [error, setError] = useState<string | null>(null);

  const discover = useDiscoverCommunities(search.trim(), category, sort);
  const mine = useMyCommunities();
  const invites = useMyCommunityInvites();
  const active = tab === 'discover' ? discover : tab === 'mine' ? mine : invites;

  const respond = async (inviteId: string, accept: boolean) => {
    setError(null);
    const result = await communityService.respondToInvite(inviteId, accept);
    if (!result.ok) setError(result.error.message);
    else void queryClient.invalidateQueries({ queryKey: communityKeys.all });
  };

  return (
    <Screen refreshing={active.isRefetching} onRefresh={() => void active.refetch()}>
      {isDemoCommunities ? <DemoDataNotice message={t('communities.communitiesScreen.demoCommunitiesJoiningCreatingChannel')} /> : null}
      <View style={styles.row}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip label={t('communities.list.tabDiscover')} selected={tab === 'discover'} onPress={() => setTab('discover')} />
          <Chip label={t('communities.list.tabMine')} selected={tab === 'mine'} onPress={() => setTab('mine')} />
          <Chip label={t('communities.list.tabInvites')} selected={tab === 'invites'} onPress={() => setTab('invites')} />
        </ScrollView>
      </View>
      <Button label={t('communities.list.create')} icon="add" onPress={() => router.push(ROUTES.communityNew)} />
      {error ? <Notice tone="error" message={error} /> : null}

      {tab === 'discover' ? (
        <View style={styles.list}>
          <TextField label={t('communities.list.searchPlaceholder')} value={search} onChangeText={setSearch} autoCapitalize="none" returnKeyType="search" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip label={t('communities.list.allCategories')} selected={category === null} onPress={() => setCategory(null)} />
            {CATEGORIES.map((c) => (
              <Chip key={c} label={td(`communities.categories.${c}`, c)} selected={category === c} onPress={() => setCategory(c)} />
            ))}
          </ScrollView>
          <View style={styles.chips}>
            <Chip label={t('communities.list.sortPopular')} selected={sort === 'popular'} onPress={() => setSort('popular')} />
            <Chip label={t('communities.list.sortNew')} selected={sort === 'new'} onPress={() => setSort('new')} />
          </View>
          <QueryBoundary query={discover} loadingLayout="list" emptyTitle={t('communities.list.noResults')} emptyDescription={t('communities.list.noResultsText')} emptyIcon="people-circle-outline">
            {(items) => (
              <View style={styles.list}>
                {items.map((c) => <CommunityCard key={c.id} community={c} fullWidth onPress={() => router.push(ROUTES.community(c.id))} />)}
              </View>
            )}
          </QueryBoundary>
        </View>
      ) : null}

      {tab === 'mine' ? (
        <QueryBoundary query={mine} loadingLayout="list" emptyTitle={t('communities.list.mineEmpty')} emptyDescription={t('communities.list.mineEmptyText')} emptyIcon="people-circle-outline">
          {(items) => (
            <View style={styles.list}>
              {items.map((c) => <CommunityCard key={c.id} community={c} fullWidth onPress={() => router.push(ROUTES.community(c.id))} />)}
            </View>
          )}
        </QueryBoundary>
      ) : null}

      {tab === 'invites' ? (
        <QueryBoundary query={invites} loadingLayout="list" emptyTitle={t('communities.list.invitesEmpty')} emptyDescription={t('communities.list.invitesEmptyText')} emptyIcon="mail-outline">
          {(items) => (
            <View style={styles.list}>
              {items.map((i) => (
                <View key={i.id} style={styles.list}>
                  <ListItem title={t('communities.list.invitedTo', { name: i.community.name })} subtitle={td(`communities.categories.${i.community.category}`, i.community.category)} onPress={() => router.push(ROUTES.community(i.community.id))} />
                  <View style={styles.buttons}>
                    <Button label={t('communities.list.accept')} compact onPress={() => void respond(i.id, true)} />
                    <Button label={t('communities.list.decline')} compact variant="secondary" onPress={() => void respond(i.id, false)} />
                  </View>
                </View>
              ))}
            </View>
          )}
        </QueryBoundary>
      ) : null}
      <Text variant="caption" tone="secondary">{t('communities.list.notificationsPush')}</Text>
    </Screen>
  );
}

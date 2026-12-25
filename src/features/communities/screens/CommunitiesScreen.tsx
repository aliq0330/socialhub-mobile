import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { useT, useTDynamic } from '@/core/i18n';
import { Button, Chip, DemoDataNotice, IconButton, ListGroup, ListRow, LoadMore, Notice, QueryBoundary, Screen, SearchField, SectionHeader, Sheet, Text } from '@/shared/components';
import { useSettled } from '@/shared/paging';

import { CommunityCard } from '../components/CommunityCard';
import { communityKeys, useCommunityImages, useDiscoverCommunities, useMyCommunities, useMyCommunityInvites } from '../hooks/communityQueries';
import { communityService, isDemoCommunities } from '../services';
import { CATEGORIES, type Community, type CommunityCategory, type DiscoverSort } from '../types';

type Tab = 'discover' | 'mine';

const chips = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };

/** Discover and my communities (with my invitations). Joining goes through the server; the demo list is read-only. */
export function CommunitiesScreen() {
  const t = useT();
  const td = useTDynamic();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('discover');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CommunityCategory | null>(null);
  const [sort, setSort] = useState<DiscoverSort>('popular');
  const [filters, setFilters] = useState(false);
  const [joining, setJoining] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const discover = useDiscoverCommunities(useSettled(search).trim(), category, sort);
  const mine = useMyCommunities();
  const invites = useMyCommunityInvites();
  const active = tab === 'discover' ? discover : mine;
  const covers = useCommunityImages((active.data ?? []).map((c) => c.coverPath));
  const term = search.trim().toLowerCase();

  const refresh = () => void queryClient.invalidateQueries({ queryKey: communityKeys.all });
  const respond = async (inviteId: string, accept: boolean) => {
    setError(null);
    const result = await communityService.respondToInvite(inviteId, accept);
    if (!result.ok) setError(result.error.message);
    else refresh();
  };
  const join = async (community: Community) => {
    // Only a public community can be joined in one tap; the others have their own page for it.
    if (community.visibility !== 'public') return router.push(ROUTES.community(community.id));
    setError(null);
    setJoining(community.id);
    const result = await communityService.join(community.id);
    setJoining(null);
    if (!result.ok) setError(result.error.message);
    else refresh();
  };
  const cards = (items: Community[]) => (
    <View style={{ gap: 12 }}>
      {items.map((c) => (
        <CommunityCard
          key={c.id}
          community={c}
          coverUrl={c.coverPath ? covers[c.coverPath] : undefined}
          busy={joining === c.id}
          onPress={() => router.push(ROUTES.community(c.id))}
          onJoin={() => void join(c)}
        />
      ))}
    </View>
  );

  return (
    <Screen
      safeTop
      back
      title={t('common.shared.communities')}
      headerRight={<IconButton icon="plus" variant="solid" label={t('communities.list.create')} onPress={() => router.push(ROUTES.communityNew)} />}
      refreshing={active.isRefetching}
      onRefresh={() => void active.refetch()}
    >
      {isDemoCommunities ? <DemoDataNotice message={t('communities.communitiesScreen.demoCommunitiesJoiningCreatingChannel')} /> : null}
      <SearchField value={search} onChangeText={setSearch} placeholder={t('communities.list.searchPlaceholder')} />
      <View style={chips}>
        <Chip label={t('communities.list.tabDiscover')} selected={tab === 'discover'} onPress={() => setTab('discover')} />
        <Chip label={t('communities.list.tabMine')} selected={tab === 'mine'} onPress={() => setTab('mine')} />
      </View>
      {error ? <Notice tone="error" message={error} /> : null}

      {tab === 'discover' ? (
        <>
          <QueryBoundary query={discover} loadingLayout="list" emptyTitle={t('communities.list.noResults')} emptyDescription={t('communities.list.noResultsText')} emptyIcon="people-circle-outline">
            {cards}
          </QueryBoundary>
          <LoadMore query={discover} />
          <Pressable accessibilityRole="button" onPress={() => setFilters(true)} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="bodyStrong" tone="accent">{t('communities.list.filters')}</Text>
          </Pressable>
        </>
      ) : (
        <>
          {invites.data && invites.data.length > 0 ? (
            <ListGroup title={t('communities.list.tabInvites')}>
              {invites.data.map((i) => (
                <View key={i.id} style={{ paddingBottom: 12 }}>
                  <ListRow icon="mail" title={i.community.name} subtitle={t('communities.list.invitedTo', { name: i.community.name })} onPress={() => router.push(ROUTES.community(i.community.id))} chevron={false} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button label={t('communities.list.accept')} compact flex onPress={() => void respond(i.id, true)} />
                    <Button label={t('communities.list.decline')} compact flex variant="secondary" onPress={() => void respond(i.id, false)} />
                  </View>
                </View>
              ))}
            </ListGroup>
          ) : null}
          <QueryBoundary query={mine} loadingLayout="list" emptyTitle={t('communities.list.mineEmpty')} emptyDescription={t('communities.list.mineEmptyText')} emptyIcon="people-circle-outline">
            {(items) => cards(term ? items.filter((c) => c.name.toLowerCase().includes(term)) : items)}
          </QueryBoundary>
        </>
      )}

      <Sheet scroll visible={filters} title={t('communities.list.filters')} onClose={() => setFilters(false)}>
        <View style={{ gap: 16, paddingBottom: 8 }}>
          <View style={chips}>
            <Chip label={t('communities.list.sortPopular')} selected={sort === 'popular'} onPress={() => setSort('popular')} />
            <Chip label={t('communities.list.sortNew')} selected={sort === 'new'} onPress={() => setSort('new')} />
          </View>
          <SectionHeader flush title={t('communities.create.category')} />
          <View style={chips}>
            <Chip label={t('communities.list.allCategories')} selected={category === null} onPress={() => setCategory(null)} />
            {CATEGORIES.map((c) => (
              <Chip key={c} label={td(`communities.categories.${c}`, c)} selected={category === c} onPress={() => setCategory(c)} />
            ))}
          </View>
        </View>
      </Sheet>
    </Screen>
  );
}

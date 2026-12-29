import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image } from 'react-native';

import { ROUTES } from '@/core/config';
import { isDemoId } from '@/core/demo';
import { formatDate, useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { useTheme } from '@/core/theme';
import { venueCardArt } from '@/core/venueArt';
import { useDiscoverCommunities } from '@/features/communities';
import { useDiscoverEvents } from '@/features/events';
import { AddFriendAction, useUserSearch } from '@/features/friends';
import { normalizeTag, TrendingTags } from '@/features/social/public';
import { useOpenVenueTypes } from '@/features/venues';
import { useLiveVenues } from '@/features/world/public';
import { Avatar, EmptyState, IconButton, ListGroup, ListRow, Screen, Segmented, TextField } from '@/shared/components';

type Scope = 'all' | 'venues' | 'people' | 'events';

const picture = (source: number) => <Image source={source} resizeMode="cover" accessibilityIgnoresInvertColors style={{ width: 52, height: 52, borderRadius: 16 }} />;

/** One search box over venues, events, people and communities. A leading # opens a hashtag. */
export function SearchScreen() {
  const t = useT();
  const { colors } = useTheme();
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [text, setText] = useState(q ?? '');
  const [term, setTerm] = useState(text);
  const [scope, setScope] = useState<Scope>('all');
  useEffect(() => {
    const handle = setTimeout(() => setTerm(text), 350);
    return () => clearTimeout(handle);
  }, [text]);

  const needle = term.trim().toLocaleLowerCase();
  const active = needle.length >= 2;
  const venuesOn = useIsModuleAvailable('world');
  const eventsOn = useIsModuleAvailable('events');
  const friendsOn = useIsModuleAvailable('friends');
  const communitiesOn = useIsModuleAvailable('communities');
  const types = useOpenVenueTypes();
  const live = useLiveVenues();
  const events = useDiscoverEvents('upcoming', null, active ? term.trim() : '');
  const users = useUserSearch(text);
  const communities = useDiscoverCommunities(active ? term.trim() : '', null, 'popular');

  const wants = (s: Scope) => scope === 'all' || scope === s;
  const venueHits = active && venuesOn && wants('venues') ? types.filter((v) => v.definition.name.toLocaleLowerCase().includes(needle)) : [];
  const eventHits = active && eventsOn && wants('events') ? (events.data ?? []) : [];
  const userHits = active && wants('people') ? (users.query.data ?? []) : [];
  const communityHits = active && communitiesOn && scope === 'all' ? (communities.data ?? []).slice(0, 5) : [];
  const tag = needle.startsWith('#') ? normalizeTag(needle) : null;
  const searching = active && (events.isFetching || users.query.isFetching || users.typing || communities.isFetching);
  const nothing = active && !searching && !tag && venueHits.length + eventHits.length + userHits.length + communityHits.length === 0;

  return (
    <Screen gap={12}>
      <TextField
        label={t('explore.search.label')}
        value={text}
        onChangeText={setText}
        placeholder={t('explore.screen.searchPlaceholder')}
        icon="search"
        boxHeight={72}
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        maxLength={40}
        trailing={text !== '' ? <IconButton icon="close" label={t('explore.search.clear')} onPress={() => setText('')} /> : undefined}
      />
      <Segmented<Scope>
        value={scope}
        onChange={setScope}
        options={[
          { value: 'all', label: t('explore.search.all') },
          ...(venuesOn ? [{ value: 'venues' as const, label: t('explore.search.venue') }] : []),
          { value: 'people', label: t('explore.search.person') },
          ...(eventsOn ? [{ value: 'events' as const, label: t('explore.search.event') }] : []),
        ]}
      />

      {!active ? <TrendingTags /> : null}
      {nothing ? <EmptyState icon="search" title={t('explore.search.noneTitle')} description={t('explore.search.noneText', { query: term.trim() })} /> : null}

      {venueHits.length + eventHits.length + userHits.length + communityHits.length > 0 || tag ? (
        <ListGroup>
          {tag ? <ListRow icon="pen" title={t('explore.search.openTag', { tag })} onPress={() => router.push(ROUTES.tag(tag))} /> : null}
          {venueHits.map((v) => {
            const count = live[v.definition.id]?.people ?? 0;
            return (
              <ListRow
                key={v.definition.id}
                leading={picture(venueCardArt(v.definition.id))}
                title={v.definition.name}
                subtitle={count > 0 ? t('explore.search.venueLine', { count }) : t('explore.search.venue')}
                onPress={() => router.push(ROUTES.worldVenue(v.definition.id))}
              />
            );
          })}
          {eventHits.map((e) => (
            <ListRow key={e.id} leading={picture(venueCardArt(e.venueId))} title={e.title} subtitle={t('explore.search.eventLine', { day: formatDate(e.startsAt, 'weekdayLong') })} onPress={() => router.push(ROUTES.event(e.id))} />
          ))}
          {userHits.map((u) => (
            <ListRow
              key={u.userId}
              leading={<Avatar name={u.displayName ?? u.username} uri={u.avatarUrl} userId={u.userId} size={52} />}
              title={u.displayName ?? u.username}
              subtitle={isDemoId(u.userId) ? `@${u.username} · ${t('common.demo.account')}` : u.mutual ? t('explore.search.personLine', { username: u.username, count: u.mutual }) : `@${u.username}`}
              actions={friendsOn ? <AddFriendAction result={u} /> : undefined}
              onPress={() => router.push(ROUTES.user(u.username))}
            />
          ))}
          {communityHits.map((c) => (
            <ListRow key={c.id} leading={undefined} icon="people" iconColor={colors.accents[1]} title={c.name} subtitle={t('explore.search.communityLine', { count: c.memberCount })} onPress={() => router.push(ROUTES.community(c.id))} />
          ))}
        </ListGroup>
      ) : null}
    </Screen>
  );
}

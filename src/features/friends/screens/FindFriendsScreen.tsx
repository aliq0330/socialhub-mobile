import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { Badge, Button, Card, DemoDataNotice, EmptyState, ErrorState, LoadingState, Notice, Screen, TextField } from '@/shared/components';

import { PersonRow } from '../components/PersonRow';
import { errorMessageOf, useSendFriendRequest, useUserSearch } from '../hooks/friendQueries';
import { isDemoSocial } from '../services';
import type { SearchResult } from '../types';
import { useT } from '@/core/i18n';

function ResultAction({ result }: { result: SearchResult }) {
  const t = useT();
  const send = useSendFriendRequest();
  if (result.relation === 'friends') return <Badge label={t('common.shared.friends')} tone="primary" />;
  if (result.relation === 'outgoing' || send.data === 'pending') return <Badge label={t('friends.resultAction.requested')} />;
  if (result.relation === 'incoming') return <Badge label={t('friends.resultAction.wantsAdd')} tone="warning" />;
  if (send.data === 'accepted') return <Badge label={t('common.shared.friends')} tone="primary" />;
  return <Button label={t('friends.resultAction.add')} icon="person-add-outline" compact loading={send.isPending} onPress={() => send.mutate(result.userId)} />;
}

/** Search by username or display name. Results are minimal cards; the profile itself obeys its privacy settings. */
export function FindFriendsScreen() {
  const t = useT();
  const router = useRouter();
  const [text, setText] = useState('');
  const { query, term, typing } = useUserSearch(text);
  const send = useSendFriendRequest();

  return (
    <Screen>
      {isDemoSocial ? <DemoDataNotice message={t('friends.findFriendsScreen.demoPeopleSearchFindsSample')} /> : null}
      <TextField
        label={t('friends.findFriendsScreen.searchPeople')}
        value={text}
        onChangeText={setText}
        placeholder={t('friends.findFriendsScreen.usernameName')}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        maxLength={40}
      />
      {send.isError ? <Notice tone="error" message={errorMessageOf(send.error)} /> : null}
      {term === null ? (
        <EmptyState icon="search-outline" title={t('common.shared.findPeople')} description={t('friends.findFriendsScreen.typeLeast2CharactersUsername')} />
      ) : typing || query.isPending ? (
        <LoadingState layout="list" count={3} />
      ) : query.isError ? (
        <ErrorState title={t('friends.findFriendsScreen.searchFailed')} message={t('common.shared.checkConnectionTryAgain')} onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState icon="person-outline" title={t('friends.findFriendsScreen.oneFound')} description={t('friends.findFriendsScreen.nobodyMatchesCheckSpelling', { term })} />
      ) : (
        <View style={{ gap: 8 }}>
          {query.data.map((r) => (
            <Card key={r.userId} padded={false}>
              <PersonRow person={r} onPress={() => router.push(ROUTES.user(r.username))} trailing={<ResultAction result={r} />} />
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { Badge, Button, Card, DemoDataNotice, EmptyState, ErrorState, LoadingState, Notice, Screen, TextField } from '@/shared/components';

import { PersonRow } from '../components/PersonRow';
import { errorMessageOf, useSendFriendRequest, useUserSearch } from '../hooks/friendQueries';
import { isDemoSocial } from '../services';
import type { SearchResult } from '../types';

function ResultAction({ result }: { result: SearchResult }) {
  const send = useSendFriendRequest();
  if (result.relation === 'friends') return <Badge label="Friends" tone="primary" />;
  if (result.relation === 'outgoing' || send.data === 'pending') return <Badge label="Requested" />;
  if (result.relation === 'incoming') return <Badge label="Wants to add you" tone="warning" />;
  if (send.data === 'accepted') return <Badge label="Friends" tone="primary" />;
  return <Button label="Add" icon="person-add-outline" compact loading={send.isPending} onPress={() => send.mutate(result.userId)} />;
}

/** Search by username or display name. Results are minimal cards; the profile itself obeys its privacy settings. */
export function FindFriendsScreen() {
  const router = useRouter();
  const [text, setText] = useState('');
  const { query, term, typing } = useUserSearch(text);
  const send = useSendFriendRequest();

  return (
    <Screen>
      {isDemoSocial ? <DemoDataNotice message="Demo people. Search finds sample names only." /> : null}
      <TextField
        label="Search people"
        value={text}
        onChangeText={setText}
        placeholder="Username or name"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        maxLength={40}
      />
      {send.isError ? <Notice tone="error" message={errorMessageOf(send.error)} /> : null}
      {term === null ? (
        <EmptyState icon="search-outline" title="Find people" description="Type at least 2 characters of a username or name." />
      ) : typing || query.isPending ? (
        <LoadingState layout="list" count={3} />
      ) : query.isError ? (
        <ErrorState title="Search failed" message="Check your connection and try again." onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState icon="person-outline" title="No one found" description={`Nobody matches “${term}”. Check the spelling.`} />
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

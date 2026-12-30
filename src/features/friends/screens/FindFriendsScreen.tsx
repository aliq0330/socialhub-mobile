import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { isDemoId } from '@/core/demo';
import { translate, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useMyProfile } from '@/features/account/public';
import { useVenueTypes } from '@/features/venues';
import { Avatar, Button, Card, DemoDataNotice, EmptyState, ErrorState, IconBox, ListGroup, ListRow, LoadingState, Notice, Screen, SearchField, SectionHeader, Text } from '@/shared/components';

import { AddFriendAction } from '../components/AddFriendAction';
import { errorMessageOf, useFriendSuggestions, useSendFriendRequest, useUserSearch } from '../hooks/friendQueries';
import { isDemoSocial } from '../services';
import { displayNameOf, type FriendSuggestion } from '../types';

/** The app's name and my handle: not a sentence, so it is not translated. */
const handle = (username: string) => [translate('auth.welcomeScreen.brand'), `@${username}`].join(' · ');

/** Search by username or display name, pass my own link on, or pick from people I may know. */
export function FindFriendsScreen() {
  const t = useT();
  const router = useRouter();
  const { colors } = useTheme();
  const venues = useVenueTypes();
  const [text, setText] = useState('');
  const { query, term, typing } = useUserSearch(text);
  const send = useSendFriendRequest();
  const profile = useMyProfile();
  const suggestions = useFriendSuggestions();
  const [copied, setCopied] = useState(false);
  const username = profile.data?.username;

  const copy = async () => {
    if (!username) return;
    await Clipboard.setStringAsync(Linking.createURL(ROUTES.user(username)));
    setCopied(true);
  };
  const reason = (p: FriendSuggestion) => {
    if (p.mutual > 0) return t('friends.findFriendsScreen.mutual', { count: p.mutual });
    if (p.metVenue) return t('friends.findFriendsScreen.metIn', { venue: venues.find((v) => v.definition.id === p.metVenue)?.definition.name ?? p.metVenue });
    return t('friends.findFriendsScreen.sameCommunity');
  };

  return (
    <Screen gap={12}>
      {isDemoSocial ? <DemoDataNotice message={t('friends.findFriendsScreen.demoPeopleSearchFindsSample')} /> : null}
      <SearchField value={text} onChangeText={setText} placeholder={t('friends.findFriendsScreen.usernameName')} />
      {send.isError ? <Notice tone="error" message={errorMessageOf(send.error)} /> : null}
      {term !== null ? (
        typing || query.isPending ? (
          <LoadingState layout="list" count={3} />
        ) : query.isError ? (
          <ErrorState title={t('friends.findFriendsScreen.searchFailed')} message={t('common.shared.checkConnectionTryAgain')} onRetry={() => void query.refetch()} />
        ) : query.data.length === 0 ? (
          <EmptyState icon="person-outline" title={t('friends.findFriendsScreen.oneFound')} description={t('friends.findFriendsScreen.nobodyMatchesCheckSpelling', { term })} />
        ) : (
          <ListGroup>
            {query.data.map((r) => (
              <ListRow
                key={r.userId}
                leading={<Avatar name={displayNameOf(r)} userId={r.userId} uri={r.avatarUrl} size={44} />}
                title={displayNameOf(r)}
                subtitle={isDemoId(r.userId) ? `@${r.username} · ${t('common.demo.account')}` : r.mutual ? t('friends.requestsTab.handleMutual', { username: r.username, count: r.mutual }) : `@${r.username}`}
                chevron={false}
                actions={<AddFriendAction result={r} />}
                onPress={() => router.push(ROUTES.user(r.username))}
              />
            ))}
          </ListGroup>
        )
      ) : (
        <>
          {username ? (
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <IconBox icon="send" color={colors.accents[0]} size={48} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {t('friends.findFriendsScreen.shareLink')}
                  </Text>
                  <Text variant="caption" tone="secondary" numberOfLines={1}>
                    {handle(username)}
                  </Text>
                </View>
                <Button label={copied ? t('friends.findFriendsScreen.copied') : t('friends.findFriendsScreen.copy')} compact onPress={() => void copy()} />
              </View>
            </Card>
          ) : null}
          {suggestions.data && suggestions.data.length > 0 ? (
            <>
              <SectionHeader flush title={t('friends.findFriendsScreen.mayKnow')} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {suggestions.data.map((p) => (
                  <View key={p.userId} style={{ flexBasis: '47%', flexGrow: 1, paddingVertical: 16, paddingHorizontal: 12, borderRadius: 24, backgroundColor: colors.surface, alignItems: 'center', gap: 8 }}>
                    <Pressable accessibilityRole="button" accessibilityLabel={displayNameOf(p)} onPress={() => router.push(ROUTES.user(p.username))} style={{ alignItems: 'center', gap: 8 }}>
                      <Avatar name={displayNameOf(p)} userId={p.userId} uri={p.avatarUrl} size={64} />
                      <Text variant="bodyStrong" numberOfLines={1}>
                        {displayNameOf(p)}
                      </Text>
                      <Text variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 11 }}>
                        {reason(p)}
                      </Text>
                    </Pressable>
                    <AddFriendAction result={{ userId: p.userId, username: p.username, displayName: p.displayName, avatarUrl: p.avatarUrl, relation: 'none' }} />
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

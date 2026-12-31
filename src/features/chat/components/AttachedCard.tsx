import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Linking, Platform, Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme, withAlpha } from '@/core/theme';
import { useProfileByUsername } from '@/features/account/public';
import { Avatar, Button, Icon, Text } from '@/shared/components';
import { tapFeedback } from '@/shared/utils/haptics';

import { mapLink, tapVote, withVote, type Poll } from '../domain/attached';
import { chatKeys, unwrap } from '../hooks/chatQueries';
import { chatServices } from '../services';
import type { ChatMessage } from '../types';
import { SHARE_CARD_WIDTH, ShareCard } from './ShareCard';

/** What was made in the chat: a place, a person, a poll (docs/CHAT-ARCHITECTURE.md). */
export function AttachedCard({ message }: { message: ChatMessage }) {
  const it = message.attached;
  if (it?.kind === 'place') return <PlaceCard lat={it.lat} lng={it.lng} />;
  if (it?.kind === 'contact') return <ContactCard username={it.username} />;
  return it?.kind === 'poll' ? <PollCard message={message} version={it.version} /> : null;
}

/** No map picture: that would tell a map service who looks at which place. */
function PlaceCard({ lat, lng }: { lat: number; lng: number }) {
  const t = useT();
  const { colors } = useTheme();
  const open = () => void Linking.openURL(mapLink(Platform.OS, lat, lng)).catch(() => Linking.openURL(mapLink('web', lat, lng)));
  return (
    <ShareCard
      picture={<View style={{ alignSelf: 'stretch', flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.primary, 0.14) }}><Icon name="pin" size={44} color={colors.primaryInk} /></View>}
      title={t('messages.place.title')}
      lines={[`${formatNumber(lat, { maximumFractionDigits: 4 })} / ${formatNumber(lng, { maximumFractionDigits: 4 })}`]}
      action={{ label: t('messages.place.open'), onPress: open, main: true }}
    />
  );
}

/** The server decides whether the one who looks may see this person; if not, the name is all there is. */
function ContactCard({ username }: { username: string }) {
  const t = useT();
  const { colors } = useTheme();
  const profile = useProfileByUsername(username).data;
  const name = profile?.displayName ?? username;
  return (
    <View style={{ width: SHARE_CARD_WIDTH, borderRadius: 24, padding: 12, gap: 12, backgroundColor: colors.surface }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Avatar name={name} userId={profile?.id} uri={profile?.avatarUrl ?? null} size={48} />
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" numberOfLines={1}>{name}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>{`@${username}`}</Text>
        </View>
      </View>
      <Button compact variant="secondary" label={t('messages.contact.open')} onPress={() => router.push(ROUTES.user(username))} />
    </View>
  );
}

function PollCard({ message, version }: { message: ChatMessage; version: number }) {
  const t = useT();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const key = chatKeys.poll(message.id);
  // A vote of anybody raises the version, and the numbers are asked again; the old ones stay on the screen meanwhile.
  const q = useQuery({ queryKey: [...key, version], queryFn: async () => unwrap(await chatServices.chat.poll(message.id)), enabled: message.seq !== null, placeholderData: (before: Poll | undefined) => before, staleTime: 60_000 });
  const keep = (poll: Poll) => queryClient.setQueriesData<Poll>({ queryKey: key }, poll);
  const vote = useMutation({
    mutationFn: async (choices: number[]) => unwrap(await chatServices.chat.votePoll(message.id, choices)),
    onMutate: async (choices) => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = q.data;
      if (before) keep(withVote(before, choices));
      return before;
    },
    onSuccess: keep,
    onError: (_e, _c, before) => {
      if (before) keep(before);
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
  const close = useMutation({ mutationFn: async () => unwrap(await chatServices.chat.closePoll(message.id)), onSuccess: keep });
  const poll = q.data;
  const frame = { width: SHARE_CARD_WIDTH, borderRadius: 24, padding: 12, gap: 10, backgroundColor: colors.surface } as const;
  // Still loading, or it cannot be read: the words of the message say the same.
  if (!poll) return <View style={frame}><Text variant="body">{message.content}</Text></View>;
  const problem = vote.error ?? close.error;
  return (
    <View style={frame}>
      <View style={{ gap: 2 }}>
        <Text variant="bodyStrong">{poll.question}</Text>
        <Text variant="caption" tone="secondary">{poll.closed ? t('messages.poll.closed') : poll.multiple ? t('messages.poll.many') : t('messages.poll.one')}</Text>
      </View>
      {poll.options.map((o, i) => {
        const part = poll.voters > 0 ? o.votes / poll.voters : 0;
        return (
          <Pressable
            key={i}
            accessibilityRole={poll.multiple ? 'checkbox' : 'radio'}
            accessibilityLabel={t('messages.poll.optionLabel', { option: o.text, count: o.votes })}
            accessibilityState={{ checked: o.mine, disabled: poll.closed }}
            disabled={poll.closed || vote.isPending}
            onPress={() => { tapFeedback(); vote.mutate(tapVote(poll, i)); }}
            style={({ pressed }) => ({ minHeight: 44, borderRadius: 14, overflow: 'hidden', justifyContent: 'center', backgroundColor: colors.surfaceSecondary, opacity: pressed ? 0.75 : 1 })}
          >
            <View style={{ position: 'absolute', start: 0, top: 0, bottom: 0, width: `${Math.round(part * 100)}%`, backgroundColor: withAlpha(colors.primary, o.mine ? 0.32 : 0.16) }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 }}>
              {o.mine ? <Icon name="check" size={16} color={colors.primaryInk} /> : null}
              <Text variant={o.mine ? 'bodyStrong' : 'body'} style={{ flex: 1 }}>{o.text}</Text>
              <Text variant="captionStrong" tone="secondary">{formatNumber(o.votes)}</Text>
            </View>
          </Pressable>
        );
      })}
      {problem ? <Text variant="caption" tone="danger">{problem.message}</Text> : null}
      <Text variant="caption" tone="secondary">{t('messages.poll.voters', { count: poll.voters })}</Text>
      {poll.canClose ? <Button compact variant="ghost" label={t('messages.poll.close')} loading={close.isPending} onPress={() => close.mutate()} /> : null}
    </View>
  );
}

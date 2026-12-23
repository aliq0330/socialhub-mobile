import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { Avatar, Button, Chip, EmptyState, ErrorState, IconButton, ListGroup, ListRow, LoadingState, Screen, Sheet, Text, TextField } from '@/shared/components';

import { shortWhen } from '../components/ConversationRow';
import { useConversationDetail } from '../hooks/chatQueries';
import { chatServices } from '../services';
import type { ChatMessage } from '../types';

type Range = 'any' | 'day' | 'week' | 'month';
const DAYS: Record<Exclude<Range, 'any'>, number> = { day: 1, week: 7, month: 30 };

/** Search inside one conversation: text first; sender, dates and media-only are filters. The server limits it to conversations I can read. */
export function ChatSearchScreen({ conversationId }: { conversationId: string }) {
  const t = useT();
  const router = useRouter();
  const detail = useConversationDetail(conversationId);
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [sender, setSender] = useState<string | null>(null);
  const [range, setRange] = useState<Range>('any');
  const [mediaOnly, setMediaOnly] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [results, setResults] = useState<ChatMessage[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const handle = setTimeout(() => setDebounced(term.trim()), 350);
    return () => clearTimeout(handle);
  }, [term]);

  const active = debounced.length > 0 || sender !== null || range !== 'any' || mediaOnly;
  useEffect(() => {
    if (!active) {
      setResults(null);
      return undefined;
    }
    let live = true;
    setBusy(true);
    setFailed(null);
    const since = range === 'any' ? null : new Date(Date.now() - DAYS[range] * 86_400_000).toISOString();
    void chatServices.chat.search(conversationId, { term: debounced, fromUser: sender, since, mediaOnly }).then((r) => {
      if (!live) return;
      setBusy(false);
      if (r.ok) setResults(r.value);
      else setFailed(r.error.message);
    });
    return () => {
      live = false;
    };
  }, [conversationId, debounced, sender, range, mediaOnly, active]);

  const kind = (m: ChatMessage) => (m.type === 'image' ? t('messages.list.previewPhoto') : m.type === 'video' ? t('messages.list.previewVideo') : m.type === 'audio' ? t('messages.list.previewVoice') : m.type === 'file' ? t('messages.list.previewFile') : (m.content ?? ''));
  const ranges: Array<[Range, string]> = [['any', t('messages.search.anyTime')], ['day', t('messages.search.lastDay')], ['week', t('messages.search.lastWeek')], ['month', t('messages.search.lastMonth')]];

  return (
    <Screen gap={12}>
      <TextField label={t('messages.search.label')} placeholder={t('messages.room.searchPlaceholder')} icon="search" value={term} onChangeText={setTerm} autoCapitalize="none" autoCorrect={false} autoFocus trailing={term ? <IconButton icon="close" label={t('messages.search.clear')} onPress={() => setTerm('')} /> : undefined} />
      {!active ? <Text variant="caption" tone="secondary">{t('messages.search.hint')}</Text> : null}
      {!busy && results ? <Text variant="caption" tone="secondary">{t('messages.search.count', { count: results.length })}</Text> : null}
      {busy ? <LoadingState layout="list" count={3} /> : null}
      {failed ? <ErrorState message={failed} /> : null}
      {!busy && results && results.length === 0 ? <EmptyState icon="search-outline" title={t('messages.room.noResults')} /> : null}
      {!busy && results && results.length > 0 ? (
        <ListGroup>
          {results.map((m) => {
            const who = m.sender?.displayName ?? m.sender?.username ?? t('messages.room.senderUnknown');
            return (
              <ListRow
                key={m.id}
                leading={<Avatar name={who} userId={m.sender?.id} uri={m.sender?.avatarUrl} size={40} />}
                title={who}
                subtitle={kind(m)}
                trailing={<Text variant="caption" tone="secondary" style={{ fontSize: 11 }}>{shortWhen(m.createdAt, t('messages.list.yesterday'))}</Text>}
                onPress={() => router.back()}
              />
            );
          })}
        </ListGroup>
      ) : null}
      <Button label={t('messages.search.filters')} variant="ghost" compact onPress={() => setFiltering(true)} />
      <Sheet scroll visible={filtering} title={t('messages.search.filters')} onClose={() => setFiltering(false)}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label={t('messages.search.mediaOnly')} icon="images-outline" selected={mediaOnly} onPress={() => setMediaOnly((v) => !v)} />
          {ranges.map(([key, label]) => <Chip key={key} label={label} selected={range === key} onPress={() => setRange(key)} />)}
        </View>
        {detail.data && detail.data.members.length > 2 ? (
          <View style={{ gap: 8 }}>
            <Text variant="captionStrong" tone="secondary">{t('messages.search.fromUser')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label={t('messages.search.anyone')} selected={sender === null} onPress={() => setSender(null)} />
              {detail.data.members.map((m) => <Chip key={m.userId} label={m.displayName ?? m.username} selected={sender === m.userId} onPress={() => setSender(m.userId)} />)}
            </View>
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

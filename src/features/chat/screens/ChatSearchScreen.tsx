import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { formatDateTime, useT } from '@/core/i18n';
import { Chip, EmptyState, ErrorState, ListItem, LoadingState, Screen, Text, TextField } from '@/shared/components';

import { useConversationDetail } from '../hooks/chatQueries';
import { chatServices } from '../services';
import type { ChatMessage } from '../types';

type Range = 'any' | 'day' | 'week' | 'month';
const DAYS: Record<Exclude<Range, 'any'>, number> = { day: 1, week: 7, month: 30 };

/** Search inside one conversation: text, sender, date range, media only. The server limits it to conversations I can read. */
export function ChatSearchScreen({ conversationId }: { conversationId: string }) {
  const t = useT();
  const detail = useConversationDetail(conversationId);
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [sender, setSender] = useState<string | null>(null);
  const [range, setRange] = useState<Range>('any');
  const [mediaOnly, setMediaOnly] = useState(false);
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
    <Screen>
      <TextField label={t('messages.room.searchInChat')} placeholder={t('messages.room.searchPlaceholder')} value={term} onChangeText={setTerm} autoCapitalize="none" autoCorrect={false} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label={t('messages.search.mediaOnly')} icon="images-outline" selected={mediaOnly} onPress={() => setMediaOnly((v) => !v)} />
        {ranges.map(([key, label]) => <Chip key={key} label={label} selected={range === key} onPress={() => setRange(key)} />)}
      </View>
      {detail.data && detail.data.members.length > 2 ? (
        <View style={{ gap: 6 }}>
          <Text variant="captionStrong" tone="secondary">{t('messages.search.fromUser')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label={t('messages.search.anyone')} selected={sender === null} onPress={() => setSender(null)} />
            {detail.data.members.map((m) => <Chip key={m.userId} label={m.displayName ?? m.username} selected={sender === m.userId} onPress={() => setSender(m.userId)} />)}
          </View>
        </View>
      ) : null}
      {!active ? <Text tone="muted">{t('messages.search.hint')}</Text> : null}
      {busy ? <LoadingState layout="list" count={3} /> : null}
      {failed ? <ErrorState message={failed} /> : null}
      {!busy && results && results.length === 0 ? <EmptyState icon="search-outline" title={t('messages.room.noResults')} /> : null}
      {!busy ? results?.map((m) => (
        <ListItem key={m.id} title={m.sender?.displayName ?? m.sender?.username ?? t('messages.room.senderUnknown')} subtitle={`${kind(m)} · ${formatDateTime(m.createdAt)}`} />
      )) : null}
    </Screen>
  );
}

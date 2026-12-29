import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useFriends } from '@/features/friends';
import { Avatar, Button, IconButton, ListRow, LoadingState, Notice, SearchField, Sheet, Text, TextField, Toggle } from '@/shared/components';
import { useSettled } from '@/shared/paging';

import { contactMessage, placeMessage, POLL, pollReady, type AttachedMessage } from '../domain/attached';
import { newMessageId } from '../services';

export type AttachSheet = 'place' | 'contact' | 'poll';
type Sent = { ok: true } | { ok: false; error: { message: string } };

interface Props {
  open: AttachSheet | null;
  onClose(): void;
  onSend(message: AttachedMessage): void;
  onPoll(clientId: string, poll: { question: string; options: string[]; multiple: boolean }): Promise<Sent>;
}

/** The sheets behind "Location", "Person" and "Poll" of the attachment panel. Each starts empty every time. */
export function AttachSheets({ open, onClose, onSend, onPoll }: Props) {
  const t = useT();
  const send = (message: AttachedMessage) => {
    onClose();
    onSend(message);
  };
  return (
    <>
      <Sheet visible={open === 'place'} title={t('messages.place.sheet')} onClose={onClose}>{open === 'place' ? <PlaceForm onSend={send} /> : null}</Sheet>
      <Sheet scroll visible={open === 'contact'} title={t('messages.contact.sheet')} onClose={onClose}>{open === 'contact' ? <ContactForm onSend={send} /> : null}</Sheet>
      <Sheet scroll visible={open === 'poll'} title={t('messages.poll.sheet')} onClose={onClose}>{open === 'poll' ? <PollForm onPoll={onPoll} onDone={onClose} /> : null}</Sheet>
    </>
  );
}

/** Where I am now, once. Nothing is asked of the phone before the button is pressed. */
function PlaceForm({ onSend }: { onSend(message: AttachedMessage): void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const find = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const Location = await import('expo-location');
      const allowed = await Location.requestForegroundPermissionsAsync();
      if (!allowed.granted) setProblem(t('messages.place.notAllowed'));
      else {
        const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        onSend(placeMessage(coords.latitude, coords.longitude));
      }
    } catch {
      setProblem(t('messages.place.notFound'));
    }
    setBusy(false);
  };
  return (
    <View style={{ gap: 14 }}>
      <Text tone="secondary">{t('messages.place.text')}</Text>
      {problem ? <Notice tone="error" message={problem} /> : null}
      <Button fullWidth icon="pin" label={t('messages.place.send')} loading={busy} onPress={() => void find()} />
    </View>
  );
}

function ContactForm({ onSend }: { onSend(message: AttachedMessage): void }) {
  const t = useT();
  const [search, setSearch] = useState('');
  const friends = useFriends(useSettled(search).trim());
  const people = friends.data ?? [];
  return (
    <View style={{ gap: 10 }}>
      <SearchField value={search} onChangeText={setSearch} placeholder={t('messages.contact.search')} />
      {friends.isPending ? <LoadingState layout="list" count={3} /> : friends.isError ? <Notice tone="error" message={friends.error.message} /> : people.length === 0 ? <Text tone="secondary">{t('messages.contact.nobody')}</Text> : null}
      {people.slice(0, 30).map((f) => (
        <ListRow key={f.userId} leading={<Avatar name={f.displayName ?? f.username} userId={f.userId} uri={f.avatarUrl} size={40} />} title={f.displayName ?? f.username} subtitle={`@${f.username}`} onPress={() => onSend(contactMessage(f))} />
      ))}
    </View>
  );
}

function PollForm({ onPoll, onDone }: { onPoll: Props['onPoll']; onDone(): void }) {
  const t = useT();
  // One id for every try: a lost answer never makes a second poll.
  const [clientId] = useState(newMessageId);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<readonly string[]>(['', '']);
  const [multiple, setMultiple] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = pollReady(question, options);
  const send = async () => {
    if (!ready) return;
    setBusy(true);
    setProblem(null);
    const result = await onPoll(clientId, { ...ready, multiple });
    setBusy(false);
    if (result.ok) onDone();
    else setProblem(result.error.message);
  };
  return (
    <View style={{ gap: 12 }}>
      <TextField label={t('messages.poll.question')} value={question} maxLength={POLL.question} onChangeText={setQuestion} />
      {options.map((o, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <TextField label={t('messages.poll.option', { number: i + 1 })} value={o} maxLength={POLL.option} onChangeText={(v) => setOptions(options.map((x, j) => (j === i ? v : x)))} />
          </View>
          {options.length > POLL.least ? <IconButton icon="close" variant="ghost" label={t('messages.poll.removeOption', { number: i + 1 })} onPress={() => setOptions(options.filter((_, j) => j !== i))} /> : null}
        </View>
      ))}
      {options.length < POLL.most ? <Button compact variant="ghost" icon="plus" label={t('messages.poll.addOption')} onPress={() => setOptions([...options, ''])} /> : null}
      <ListRow title={t('messages.poll.allowMany')} chevron={false} trailing={<Toggle accessibilityLabel={t('messages.poll.allowMany')} value={multiple} onValueChange={setMultiple} />} />
      <Text variant="caption" tone="secondary">{t('messages.poll.secret')}</Text>
      {problem ? <Notice tone="error" message={problem} /> : null}
      <Button fullWidth icon="send" label={t('messages.poll.send')} disabled={!ready} loading={busy} onPress={() => void send()} />
    </View>
  );
}

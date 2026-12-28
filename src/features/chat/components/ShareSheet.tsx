import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, Share, View, type ImageSourcePropType } from 'react-native';

import { useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useFriends } from '@/features/friends';
import { Avatar, Button, Icon, LoadingState, Notice, SearchField, Sheet, Text, TextField } from '@/shared/components';
import { useSettled } from '@/shared/paging';
import { tapFeedback } from '@/shared/utils/haptics';

import { MAX_SHARE_TARGETS, shareLink, shareTargets, type ChatShare, type ShareTarget } from '../domain/share';
import { useConversations } from '../hooks/chatQueries';
import { syncConversations } from '../hooks/conversationSync';
import { chatServices, newMessageId } from '../services';

const FACE = 60;
/** How long "Sent" stays before the sheet closes by itself. */
const DONE_MS = 900;

const createStyles = (t: Theme) => ({
  preview: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 },
  picture: { width: 44, height: 44, borderRadius: 14, backgroundColor: t.colors.surfaceSecondary },
  faces: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, rowGap: 14 },
  face: { width: '25%' as const, alignItems: 'center' as const, gap: 6, paddingTop: 5, paddingHorizontal: 3 },
  ring: { padding: 3, borderWidth: 3, borderRadius: FACE, borderColor: 'transparent' },
  ringOn: { borderColor: t.colors.primaryInk },
  tick: { position: 'absolute' as const, right: -2, bottom: -2, width: 24, height: 24, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary },
  name: { fontSize: 12, textAlign: 'center' as const, alignSelf: 'stretch' as const },
});

export interface ShareSheetProps {
  visible: boolean;
  onClose(): void;
  /** What the chat shows as a card. */
  share: ChatShare;
  /** The sentence that stands behind the link: what a chat without the card shows. */
  text: string;
  preview: { title: string; text?: string; image?: ImageSourcePropType | null };
  /** For other apps: the whole message, and the address alone. */
  outside: { message: string; link: string };
}

/**
 * The one way to share something of the app: choose people and groups, add a note, send. The phone's own share screen and the link are at
 * the bottom of it. Every module that shares opens this sheet (RULES.md I.16).
 */
export function ShareSheet({ visible, onClose, ...rest }: ShareSheetProps) {
  const t = useT();
  return (
    <Sheet scroll visible={visible} title={t('messages.share.title')} onClose={onClose}>
      <ShareBody {...rest} onClose={onClose} />
    </Sheet>
  );
}

function ShareBody({ share, text, preview, outside, onClose }: Omit<ShareSheetProps, 'visible'>) {
  const styles = useStyles(createStyles);
  // The chat can be switched off (Settings > Features): then only the ways out of the app are left.
  const chat = useIsModuleAvailable('chat');
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.preview}>
        {preview.image ? <Image source={preview.image} style={styles.picture} accessibilityIgnoresInvertColors /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="bodyStrong" numberOfLines={1}>{preview.title}</Text>
          {preview.text ? <Text variant="caption" tone="secondary" numberOfLines={1}>{preview.text}</Text> : null}
        </View>
      </View>
      {chat ? <SendToChats share={share} text={text} onClose={onClose} /> : null}
      <Outside outside={outside} onClose={onClose} />
    </View>
  );
}

function SendToChats({ share, text, onClose }: Pick<ShareSheetProps, 'share' | 'text' | 'onClose'>) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const client = useQueryClient();
  const [term, setTerm] = useState('');
  const needle = useSettled(term).trim();
  const chats = useConversations('all', needle);
  const friends = useFriends(needle);
  const [chosen, setChosen] = useState<ShareTarget[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(0);
  const [error, setError] = useState<string | null>(null);
  /** The message ids of each person, kept while the sheet is open: sending again after a lost answer makes no second message. */
  const ids = useRef(new Map<string, { card: string; note: string }>());
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (sent === 0 || chosen.length > 0) return undefined;
    const timer = setTimeout(() => close.current(), DONE_MS);
    return () => clearTimeout(timer);
  }, [chosen.length, sent]);

  const targets = useMemo(() => shareTargets(chats.data ?? [], friends.data ?? [], needle ? [] : chosen), [chats.data, friends.data, chosen, needle]);
  const loading = (chats.isPending || friends.isPending) && targets.length === 0;
  const done = sent > 0 && chosen.length === 0;
  const full = chosen.length >= MAX_SHARE_TARGETS;

  const pick = (target: ShareTarget) => {
    tapFeedback();
    setError(null);
    if (chosen.some((c) => c.key === target.key)) setChosen(chosen.filter((c) => c.key !== target.key));
    else if (full) setError(t('messages.share.atMost', { count: MAX_SHARE_TARGETS }));
    else setChosen([...chosen, target]);
  };

  const sendTo = async (target: ShareTarget, words: string): Promise<{ chat: string } | { problem: string }> => {
    let conversationId = target.conversationId;
    if (!conversationId) {
      const opened = await chatServices.chat.startDirect(target.userId!);
      if (!opened.ok) return { problem: opened.error.message };
      conversationId = opened.value;
    }
    const id = ids.current.get(target.key) ?? { card: newMessageId(), note: newMessageId() };
    ids.current.set(target.key, id);
    const card = await chatServices.chat.send({ conversationId, type: 'text', content: `${shareLink(share)} ${text}`, clientId: id.card });
    if (!card.ok) return { problem: card.error.message };
    if (words) {
      const said = await chatServices.chat.send({ conversationId, type: 'text', content: words, clientId: id.note });
      if (!said.ok) return { problem: said.error.message };
    }
    return { chat: conversationId };
  };

  const send = async () => {
    if (busy || chosen.length === 0) return;
    setBusy(true);
    setError(null);
    const words = note.trim();
    const results = await Promise.all(chosen.map(async (target) => ({ target, result: await sendTo(target, words) })));
    const reached = results.flatMap(({ result }) => ('chat' in result ? [result.chat] : []));
    const missed = results.flatMap(({ target, result }) => ('problem' in result ? [{ target, problem: result.problem }] : []));
    setBusy(false);
    setSent((n) => n + reached.length);
    // Who was reached is let go, so a second press only tries the others.
    setChosen(missed.map((m) => m.target));
    if (missed.length > 0) setError(t('messages.share.missed', { names: missed.map((m) => m.target.name).join(', '), reason: missed[0]!.problem }));
    if (reached.length > 0) void syncConversations(client, reached);
  };

  return (
    <>
      <SearchField value={term} onChangeText={setTerm} placeholder={t('messages.share.search')} />
      {loading ? (
        <LoadingState layout="list" count={2} />
      ) : targets.length === 0 ? (
        <Text variant="caption" tone="secondary" style={{ textAlign: 'center', paddingVertical: 20 }}>
          {chats.isError ? chats.error.message : needle ? t('messages.newChat.noMatch') : t('messages.share.nobody')}
        </Text>
      ) : (
        <View style={styles.faces}>
          {targets.map((target) => {
            const on = chosen.some((c) => c.key === target.key);
            return (
              <Pressable
                key={target.key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on, disabled: busy || done }}
                accessibilityLabel={target.name}
                disabled={busy || done}
                onPress={() => pick(target)}
                style={({ pressed }) => [styles.face, pressed && { opacity: 0.7 }]}
              >
                <View style={[styles.ring, on && styles.ringOn]}>
                  <Avatar name={target.name} userId={target.userId} uri={target.avatarUrl} size={FACE} frame={null} />
                  {on ? <View style={styles.tick}><Icon name="check" size={15} color={colors.onPrimary} /></View> : null}
                </View>
                <Text variant="caption" numberOfLines={1} style={styles.name}>{target.name}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <TextField label={t('messages.share.note')} icon="pen" value={note} onChangeText={setNote} maxLength={500} editable={!busy && !done} />
      {error ? <Notice tone="error" message={error} /> : null}
      <View accessibilityLiveRegion="polite">
        <Button
          label={done ? t('messages.share.sent', { count: sent }) : chosen.length > 1 ? t('messages.share.sendMany', { count: chosen.length }) : chosen.length === 1 ? t('messages.room.send') : t('messages.share.choose')}
          icon={done ? 'check' : 'send'}
          loading={busy}
          disabled={!done && chosen.length === 0}
          onPress={done ? onClose : () => void send()}
        />
      </View>
    </>
  );
}

function Outside({ outside, onClose }: Pick<ShareSheetProps, 'outside' | 'onClose'>) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await Clipboard.setStringAsync(outside.link);
    setCopied(true);
  };
  // The phone's screen opens over this sheet; closing the sheet first would take it away again on iOS.
  const others = async () => {
    try {
      const result = await Share.share({ message: outside.message });
      if (result.action === Share.sharedAction) onClose();
    } catch {
      // The person closed the share screen.
    }
  };
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Button flex compact variant="secondary" icon={copied ? 'check' : 'copy'} label={copied ? t('messages.share.copied') : t('messages.share.copy')} onPress={() => void copy()} />
      {Platform.OS === 'web' ? null : <Button flex compact variant="secondary" icon="share" label={t('messages.share.others')} onPress={() => void others()} />}
    </View>
  );
}

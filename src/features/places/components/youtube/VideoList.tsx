import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Icon, Notice, Photo, Text, TextField } from '@/shared/components';

import type { CinemaNow, QueuedVideo } from '../../engine/films';
import { positionAt } from '../../engine/follow';
import { clockOf, GOOGLE_PRIVACY, LIST_MAX, thumbOf, videoOfText, YOUTUBE_HOME, YOUTUBE_TERMS, type VideoCard } from '../../engine/youtube';
import type { VideoAct } from '../../services/placesService';
import { lookUp } from '../../services/youtube';

import { canBrowse } from './YoutubeBrowser';

const createStyles = (t: Theme) => ({
  card: { padding: 8, borderRadius: t.radius.xl, backgroundColor: t.colors.surface, gap: 10 },
  row: { flexDirection: 'row' as const, gap: 12, alignItems: 'center' as const },
  cover: { width: 112, height: 63, borderRadius: 12, backgroundColor: t.colors.surfaceSecondary },
  grow: { flex: 1, minWidth: 0, gap: 3 },
  buttons: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  links: { flexDirection: 'row' as const, justifyContent: 'center' as const, gap: 20 },
  link: { minHeight: 44, justifyContent: 'center' as const },
});

function VideoRow({ v, line, open, onPress, children }: { v: QueuedVideo; line?: string; open?: boolean; onPress?: () => void; children?: React.ReactNode }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.card}>
      <Pressable style={styles.row} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : 'text'} accessibilityState={onPress ? { expanded: !!open } : undefined} accessibilityLabel={[v.title, v.channel, line].filter(Boolean).join(', ')}>
        <Photo source={{ uri: thumbOf(v.video) }} style={styles.cover} />
        <View style={styles.grow}>
          <Text variant="bodyStrong" numberOfLines={2}>{v.title}</Text>
          {v.channel ? <Text variant="caption" tone="secondary" numberOfLines={1}>{v.channel}</Text> : null}
          {line ? <Text variant="captionStrong" tone="accent">{line}</Text> : null}
        </View>
        {onPress ? <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} tone="muted" /> : null}
      </Pressable>
      {open ? <View style={styles.buttons}>{children}</View> : null}
    </View>
  );
}

/** What runs, what waits, and (the host) how something gets on the list. */
export function VideoList({ cinema, host, busy, error, onDo, onAdd, onBrowse }: { cinema: CinemaNow | null; host: boolean; busy: boolean; error: string | null; onDo: (act: VideoAct, value?: Record<string, unknown>) => void; onAdd: (card: VideoCard) => Promise<string | null>; onBrowse: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [open, setOpen] = useState<string | null>(null);
  const [pasting, setPasting] = useState(!canBrowse);
  const [text, setText] = useState('');
  const [wait, setWait] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const video = cinema?.video ?? null;
  const list = cinema?.list ?? [];
  const full = list.length >= LIST_MAX;

  const take = async (value: string) => {
    const id = videoOfText(value);
    if (!id) return setNote({ ok: false, text: t('places.youtube.errors.noLink') });
    setWait(true);
    const r = await lookUp(id);
    const problem = r.ok ? await onAdd(r.card) : t(`places.youtube.errors.${r.why}`);
    setWait(false);
    setNote({ ok: !problem, text: problem ?? t('places.youtube.added') });
    if (!problem) setText('');
    return undefined;
  };
  const paste = async () => {
    setPasting(true);
    const value = await Clipboard.getStringAsync().catch(() => '');
    if (!videoOfText(value)) return;
    setText(value);
    await take(value);
  };
  return (
    <>
      {video ? <VideoRow v={video} line={`${t(video.playing ? 'places.cinema.onNow' : 'places.youtube.paused')} · ${clockOf(Math.min(positionAt(video, Date.now()), video.seconds ?? Infinity))}${video.seconds ? ` / ${clockOf(video.seconds)}` : ''}`} /> : null}
      {host ? (
        <>
          <Button label={t(canBrowse ? 'places.youtube.browse' : 'places.youtube.openTab')} icon="search" disabled={full} onPress={canBrowse ? onBrowse : () => void Linking.openURL(YOUTUBE_HOME)} />
          {pasting ? (
            <>
              <TextField label={t('places.youtube.link')} placeholder="https://youtu.be/…" value={text} onChangeText={(v) => { setText(v); setNote(null); }} autoCapitalize="none" autoCorrect={false} keyboardType="url" returnKeyType="done" onSubmitEditing={() => void take(text)} helper={canBrowse ? undefined : t('places.youtube.webHint')} />
              <Button label={t('places.youtube.add')} icon="plus" variant="secondary" loading={wait} disabled={full || text.trim() === ''} onPress={() => void take(text)} />
            </>
          ) : <Button label={t('places.youtube.paste')} icon="copy" variant="secondary" loading={wait} disabled={full} onPress={() => void paste()} />}
          {note ? <Notice tone={note.ok ? 'success' : 'error'} message={note.text} /> : null}
          {error ? <Notice tone="error" message={error} /> : null}
        </>
      ) : null}
      <Text variant="captionStrong" tone="secondary">{list.length ? t('places.youtube.upNext', { count: list.length, all: LIST_MAX }) : t(host ? 'places.youtube.emptyHost' : 'places.youtube.empty')}</Text>
      {list.map((v) => (
        <VideoRow key={v.item} v={v} open={host && open === v.item} onPress={host ? () => setOpen((o) => (o === v.item ? null : v.item)) : undefined}>
          <Button compact label={t('places.youtube.playNow')} icon="play" disabled={busy} onPress={() => { setOpen(null); onDo('play', { item: v.item }); }} />
          {list[0]?.item !== v.item ? <Button compact variant="secondary" label={t('places.youtube.first')} icon="skip-next" disabled={busy} onPress={() => { setOpen(null); onDo('first', { item: v.item }); }} /> : null}
          <Button compact variant="ghost" label={t('places.youtube.remove')} icon="trash" disabled={busy} onPress={() => { setOpen(null); onDo('remove', { item: v.item }); }} />
        </VideoRow>
      ))}
      <Text variant="caption" tone="secondary">{t('places.youtube.about')}</Text>
      <View style={styles.links}>
        <Pressable style={styles.link} onPress={() => void Linking.openURL(YOUTUBE_TERMS)} accessibilityRole="link"><Text variant="captionStrong" tone="accent">{t('places.youtube.terms')}</Text></Pressable>
        <Pressable style={styles.link} onPress={() => void Linking.openURL(GOOGLE_PRIVACY)} accessibilityRole="link"><Text variant="captionStrong" tone="accent">{t('places.youtube.privacy')}</Text></Pressable>
      </View>
    </>
  );
}

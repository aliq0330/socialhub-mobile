import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Button, Check, Icon, ListGroup, ListRow, Notice, ProgressBar, SectionHeader, Sheet, Text, Toggle } from '@/shared/components';

import { djTitle, LIGHTS, type ClubNow } from '../engine/club';
import { ARTIST, TRACKS, trackOf } from '../engine/tracks';

const createStyles = (t: Theme) => ({
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, padding: 14, borderRadius: t.radius.xl, backgroundColor: t.colors.surface },
  grow: { flex: 1, minWidth: 0, gap: 2 },
  lights: { flexDirection: 'row' as const, justifyContent: 'space-between' as const },
  light: { width: 46, height: 46, borderRadius: 23, overflow: 'hidden' as const, borderWidth: 3, borderColor: 'transparent' },
  on: { borderColor: t.colors.text },
  row: { flexDirection: 'row' as const, gap: 10, alignItems: 'center' as const },
  number: { width: 28, height: 28, borderRadius: 14, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary },
  empty: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: t.colors.border },
});

/** The DJ's desk: what plays, who is next, my three tracks, and (for the one who plays) light, fog and "hands up". */
export function DeskSheet({ club, meId, visible, busy, error, onDo, onClose }: { club: ClubNow | null; meId: string; visible: boolean; busy: boolean; error: string | null; onDo: (act: string, value?: unknown) => void; onClose: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const mine = club?.queue.find((q) => q.id === meId) ?? null;
  const [picks, setPicks] = useState<string[] | null>(null);
  const list = picks ?? mine?.picks ?? [];
  const playing = club?.dj?.id === meId;
  const toggle = (id: string) => setPicks(list.includes(id) ? list.filter((x) => x !== id) : list.length < 3 ? [...list, id] : list);
  const track = trackOf(club?.track ?? null);
  const rank = djTitle(club?.myLikes ?? 0);
  return (
    <Sheet scroll visible={visible} title={t('places.club.desk')} onClose={onClose} dim={false}>
      {club && track ? (
        <View style={styles.head}>
          {club.dj ? <Avatar name={club.dj.name} uri={club.dj.avatarUrl} userId={club.dj.id} size={52} ring /> : <Icon name="music" size={34} color={colors.primaryInk} />}
          <View style={styles.grow}>
            <Text variant="bodyStrong" numberOfLines={1}>{track.title}</Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>{club.dj ? `${club.dj.name} · ${t(`places.club.titles.${djTitle(club.djLikes).id}`)}` : t('places.club.radio')}</Text>
            <ProgressBar value={(Date.now() - club.startedAt) / Math.max(1, club.endsAt - club.startedAt)} height={5} />
          </View>
        </View>
      ) : null}
      {playing && club ? (
        <>
          <SectionHeader flush title={t('places.club.light')} />
          <View style={styles.lights} accessibilityRole="radiogroup">
            {LIGHTS.map((cs, i) => (
              <Pressable key={i} style={[styles.light, i === club.light && styles.on]} onPress={() => onDo('light', i)} accessibilityRole="radio" accessibilityState={{ checked: i === club.light }} accessibilityLabel={t('places.club.lightNumber', { number: i + 1 })}>
                {cs.map((x) => <View key={x} style={{ flex: 1, backgroundColor: x }} />)}
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            <Text variant="bodyStrong" style={{ flex: 1 }}>{t('places.club.fog')}</Text>
            <Toggle value={club.fog} onValueChange={(v) => onDo('fog', v)} accessibilityLabel={t('places.club.fog')} />
          </View>
          <View style={styles.row}>
            <Button label={t('places.club.hands')} icon="bolt" flex compact onPress={() => onDo('hands')} />
            <Button label={t('places.club.skip')} variant="secondary" flex compact onPress={() => onDo('skip')} />
          </View>
        </>
      ) : null}
      {club && club.queue.length > 0 ? (
        <ListGroup title={t('places.club.queue')}>
          {club.queue.map((q, i) => (
            <ListRow key={q.id} leading={<Avatar name={q.name} uri={q.avatarUrl} userId={q.id} size={40} ring={q.id === club.dj?.id} />} title={q.id === meId ? t('common.shared.you') : q.name} subtitle={q.id === club.dj?.id ? t('places.club.playing', { count: club.setLeft }) : t('places.club.place', { number: club.dj ? i : i + 1 })} chevron={false} />
          ))}
        </ListGroup>
      ) : null}
      <SectionHeader flush title={t('places.club.pick', { count: list.length })} />
      <ListGroup>
        {TRACKS.map((x) => {
          const n = list.indexOf(x.id);
          return (
            <ListRow
              key={x.id}
              leading={n >= 0 ? <View style={styles.number}><Text variant="captionStrong" style={{ color: colors.onPrimary }}>{n + 1}</Text></View> : <View style={styles.empty} />}
              title={x.title}
              subtitle={`${t(`places.club.genres.${x.genre}`)} · ${t('places.club.bpm', { bpm: x.bpm })}`}
              onPress={playing ? undefined : () => toggle(x.id)}
              chevron={false}
              accessibilityLabel={`${x.title}, ${t(`places.club.genres.${x.genre}`)}`}
              trailing={n >= 0 ? <Check checked /> : undefined}
            />
          );
        })}
      </ListGroup>
      {error ? <Notice tone="error" message={error} /> : null}
      {playing ? null : (
        <Button label={mine ? t('places.club.change') : t('places.club.join')} icon="music" loading={busy} disabled={list.length === 0} onPress={() => { onDo(mine ? 'pick' : 'join', list); setPicks(null); }} />
      )}
      {mine ? <Button label={playing ? t('places.club.stop') : t('places.club.leave')} variant="secondary" onPress={() => onDo('leave')} /> : null}
      <Text variant="caption" tone="secondary">
        {rank.next === null ? t('places.club.myTitleTop', { title: t(`places.club.titles.${rank.id}`), count: club?.myLikes ?? 0 }) : t('places.club.myTitle', { title: t(`places.club.titles.${rank.id}`), count: club?.myLikes ?? 0, next: rank.next })}
      </Text>
      <Text variant="caption" tone="secondary">{t('places.club.credit', { artist: ARTIST })}</Text>
    </Sheet>
  );
}

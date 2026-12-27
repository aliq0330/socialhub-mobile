import { useState, type ReactNode } from 'react';
import { Image, Pressable, View } from 'react-native';

import { formatNumber, formatTime, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Icon, Notice, Segmented, Sheet, Text } from '@/shared/components';

import { FILMS, filmOf, type CinemaNow, type Film } from '../engine/films';

import { POSTERS } from './posters';

const createStyles = (t: Theme) => ({
  film: { flexDirection: 'row' as const, gap: 12, alignItems: 'center' as const, padding: 8, borderRadius: t.radius.xl, borderWidth: 2, borderColor: t.colors.surface, backgroundColor: t.colors.surface },
  chosen: { borderColor: t.colors.primaryInk },
  poster: { width: 128, height: 72, borderRadius: 14 },
  grow: { flex: 1, minWidth: 0, gap: 3 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5 },
  stars: { flexDirection: 'row' as const, gap: 6, justifyContent: 'center' as const },
  star: { width: 48, height: 48, alignItems: 'center' as const, justifyContent: 'center' as const },
  big: { width: '100%' as const, aspectRatio: 16 / 9, borderRadius: 22 },
});

function FilmRow({ film, cinema, line, chosen, onPress }: { film: Film; cinema: CinemaNow | null; line: string; chosen?: boolean; onPress?: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const stars = cinema?.stars[film.id];
  const ticket = cinema?.tickets[film.id];
  const minutes = t('places.cinema.minutes', { count: Math.max(1, Math.round(film.seconds / 60)) });
  return (
    <Pressable style={[styles.film, chosen && styles.chosen]} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'radio' : 'text'} accessibilityState={onPress ? { checked: !!chosen } : undefined} accessibilityLabel={`${film.title}, ${minutes}, ${line}`}>
      <Image source={POSTERS[film.id]!} style={styles.poster} resizeMode="cover" accessibilityIgnoresInvertColors />
      <View style={styles.grow}>
        <Text variant="bodyStrong" numberOfLines={2}>{film.title}</Text>
        <Text variant="caption" tone="secondary">{`${film.year} · ${minutes}`}</Text>
        <View style={styles.row}>
          <Text variant="captionStrong" style={{ color: colors.primaryInk }}>{line}</Text>
          {stars ? <Icon name="star" size={13} color={colors.warning} /> : null}
          {stars ? <Text variant="caption">{formatNumber(stars.mean)}</Text> : null}
          {ticket ? <Icon name="check" size={14} color={colors.success} /> : null}
        </View>
      </View>
    </Pressable>
  );
}

/** The programme of an open hall; in a private one YouTube (`videos`), and for the host the films with their time. */
export function ProgrammeSheet({ cinema, visible, canChoose, busy, error, videos, onChoose, onClose }: { cinema: CinemaNow | null; visible: boolean; canChoose: boolean; busy: boolean; error: string | null; videos: ReactNode; onChoose: (film: string | null, minutes: number) => void; onClose: () => void }) {
  const t = useT();
  const [film, setFilm] = useState<string>(FILMS[0]!.id);
  const [tab, setTab] = useState<'youtube' | 'films'>('youtube');
  const [wait, setWait] = useState<'0' | '2' | '5' | '15'>('2');
  const seen = Object.keys(cinema?.tickets ?? {}).length;
  const now = Date.now();
  const on = cinema?.show && cinema.show.startsAt <= now && now < cinema.show.endsAt ? cinema.show.startsAt : null;
  const shows = cinema?.open ? cinema.next.filter((s) => s.startsAt > now || s.startsAt === on) : [];
  const youtube = !!videos && (!canChoose || tab === 'youtube');
  return (
    <Sheet scroll visible={visible} title={t(videos ? 'places.youtube.title' : 'places.cinema.programme')} onClose={onClose} dim={false}>
      {videos && canChoose ? <Segmented value={tab} onChange={setTab} options={[{ value: 'youtube', label: t('places.youtube.name') }, { value: 'films', label: t('places.youtube.films') }]} /> : null}
      {youtube ? videos : null}
      {youtube ? null : canChoose
        ? FILMS.map((f) => <FilmRow key={f.id} film={f} cinema={cinema} line={cinema?.show?.film === f.id ? t('places.cinema.onNow') : f.licence} chosen={film === f.id} onPress={() => setFilm(f.id)} />)
        : shows.map((s) => <FilmRow key={s.startsAt} film={filmOf(s.film)!} cinema={cinema} line={s.startsAt === on ? t('places.cinema.onNow') : formatTime(new Date(s.startsAt))} />)}
      {canChoose && !youtube ? (
        <>
          <Text variant="captionStrong" tone="secondary">{t('places.cinema.when')}</Text>
          <Segmented value={wait} onChange={setWait} options={[{ value: '0', label: t('places.cinema.now') }, { value: '2', label: t('places.cinema.inMinutes', { count: 2 }) }, { value: '5', label: t('places.cinema.inMinutes', { count: 5 }) }, { value: '15', label: t('places.cinema.inMinutes', { count: 15 }) }]} />
          {error ? <Notice tone="error" message={error} /> : null}
          <Button label={t('places.cinema.set')} icon="play" loading={busy} onPress={() => onChoose(film, Number(wait))} />
          {cinema?.show ? <Button label={t('places.cinema.takeOff')} variant="secondary" onPress={() => onChoose(null, 0)} /> : null}
        </>
      ) : null}
      {youtube ? null : <Text variant="caption" tone="secondary">{t('places.cinema.album', { count: seen, all: FILMS.length })}</Text>}
      {youtube ? null : <Text variant="caption" tone="secondary">{t('places.cinema.credit')}</Text>}
    </Sheet>
  );
}

/** After the film: the stub for the album, and how it was. */
export function RateSheet({ film, visible, onRate, onClose }: { film: Film | null; visible: boolean; onRate: (stars: number) => void; onClose: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [stars, setStars] = useState(0);
  if (!film) return null;
  return (
    <Sheet scroll visible={visible} title={t('places.cinema.stub')} onClose={onClose} dim={false}>
      <Image source={POSTERS[film.id]!} style={styles.big} resizeMode="cover" accessibilityIgnoresInvertColors />
      <Text variant="subheading" style={{ textAlign: 'center' }}>{film.title}</Text>
      <Text tone="secondary" style={{ textAlign: 'center' }}>{t('places.cinema.howWasIt')}</Text>
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} style={styles.star} onPress={() => setStars(n)} accessibilityRole="button" accessibilityState={{ selected: n <= stars }} accessibilityLabel={t('places.cinema.giveStars', { count: n })}>
            <Icon name="star" size={34} color={n <= stars ? colors.warning : colors.border} />
          </Pressable>
        ))}
      </View>
      <Button label={t('places.cinema.rate')} disabled={stars === 0} onPress={() => onRate(stars)} />
    </Sheet>
  );
}

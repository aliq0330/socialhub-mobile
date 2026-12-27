import { useCallback, useRef, useState } from 'react';
import { Pressable } from 'react-native';

import { formatTime, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { countdown, WORLD_PLACE_NOTHING, type PlaceContext, type PlaceView, type ScreenRect } from '@/features/world';
import { Icon, Text } from '@/shared/components';
import { ThumbButton } from '@/shared/venue/ThumbButton';

import { bestSeat, filmOf, SCREEN, showNow, showPhase, type Film } from '../engine/films';
import { useOnce } from '../hooks/useOnce';
import { usePlaceState } from '../hooks/usePlaceState';
import { places } from '../services/placesService';

import { ProgrammeSheet, RateSheet } from './CinemaSheets';
import { FilmLayer } from './FilmLayer';
import { TreatSheet, useTreats } from './Treats';

const SNACKS = { x: 7.4, z: -10.6, reach: 2.8 };
/** Rows and sofas look at the screen; nothing else in the hall can be sat on. */
const isPlace = (seat: string | null): boolean => !!seat && (seat.startsWith('row-') || seat.startsWith('couple-'));

const createStyles = (t: Theme) => ({
  bar: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, alignSelf: 'center' as const, maxWidth: '100%' as const, minHeight: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: t.colors.hud },
  text: { color: t.colors.onHud, flexShrink: 1 },
  time: { color: t.colors.onHud, fontVariant: ['tabular-nums' as const] },
});

/** The cinema (docs/PLACES.md §6): a programme by the clock, one film at the same second for everybody, a ticket for the album. */
export function useCinemaPlace(c: PlaceContext): PlaceView {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [sheet, setSheet] = useState<'none' | 'programme' | 'treat'>('none');
  const [rect, setRect] = useState<ScreenRect | null>(null);
  /** I looked away from the film: until I sit down again. */
  const [away, setAway] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rating, setRating] = useState<Film | null>(null);
  const state = usePlaceState(c, 'cinema', places.cinema, 60_000, ['cinema']);
  const treat = useTreats(c);
  const cinema = state.data ?? null;
  const now = Date.now();
  const show = showNow(cinema, now);
  const film = filmOf(show?.film);
  const phase = show ? showPhase(show, now) : null;
  const seat = c.frame?.self.movement === 'sit' ? c.frame.self.seatId : null;
  const sitting = isPlace(seat);
  const watching = sitting && !away && phase === 'on' && !!film;
  useOnce(!sitting, () => setAway(false));
  const sitAndWatch = () => {
    const taken = new Set((c.frame?.seats ?? []).filter((x) => x.status !== 'free').map((x) => x.id));
    const place = bestSeat((c.engine?.layout.seats ?? []).filter((x) => isPlace(x.id)), taken);
    seeking.current = place && c.engine?.goToSeat(place) ? place : null;
  };
  /** The seat I was led to. Somebody who sat down there first sends me on to the next best one. */
  const seeking = useRef<string | null>(null);
  const lost = seat === null && !c.engine?.walkingToSeat && !!c.frame?.seats.some((x) => x.id === seeking.current && x.status !== 'free');
  useOnce(lost, sitAndWatch);
  useOnce(seat !== null, () => {
    seeking.current = null;
  });
  useOnce(!!show && phase === 'on', () => c.toast(t(sitting ? 'places.cinema.lightsOut' : 'places.cinema.started')));

  // The stub: asked for once near the end, and again when the light goes on if that was too early.
  const late = !!show && now > show.startsAt + (show.endsAt - show.startsAt) * 0.8;
  const room = c.room.room.id;
  const again = state.again;
  const ask = useCallback(async (f: Film | null) => {
    const r = await places.stub(room);
    if (r.ok && r.value) {
      again();
      if (f) setRating(f);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `again` is new on every render
  }, [room]);
  const [due, setDue] = useState<Film | null>(null);
  useOnce(late && watching, () => setDue(film));
  useOnce(phase === 'after' && due !== null, () => {
    void ask(due);
    setDue(null);
  });
  // The break between two films: the next show is asked for when it is over.
  const stale = !!cinema?.open && !!show && now > show.endsAt + 240_000;
  useOnce(stale, again);

  if (!c.live || !c.frame) return WORLD_PLACE_NOTHING;
  const self = c.frame.self;
  const next = cinema?.open ? cinema.next.find((s) => s.startsAt > now) : phase === 'before' ? show : undefined;
  const nextFilm = filmOf(next?.film);
  const canChoose = !!cinema && !cinema.open && c.isHost;
  const choose = async (id: string | null, minutes: number) => {
    setBusy(true);
    setError(null);
    const r = await places.choose(room, id, minutes);
    setBusy(false);
    if (!r.ok) return setError(r.message);
    if (r.value) state.put(r.value);
    setSheet('none');
  };
  const wait = next ? next.startsAt - now : 0;
  const line = phase === 'on' && film ? t('places.cinema.running', { title: film.title }) : nextFilm && next ? (wait < 600_000 ? t('places.cinema.soon', { title: nextFilm.title, time: countdown(wait) }) : t('places.cinema.next', { title: nextFilm.title, time: formatTime(new Date(next.startsAt)) })) : canChoose ? t('places.cinema.empty') : t('places.cinema.hostChooses');
  return {
    quiet: watching,
    scene: {
      film: watching ? { screen: SCREEN, onScreen: setRect } : null,
      boards: watching ? [] : [{ id: 'screen', x: 0, y: 7.5, z: 11, title: phase === 'on' && film ? film.title : (nextFilm?.title ?? t('places.cinema.programme')), note: phase === 'on' ? t('places.cinema.sitDown') : next ? formatTime(new Date(next.startsAt)) : undefined, tone: phase === 'on' ? 'live' : 'wait' }],
      onSelectBoard: () => setSheet('programme'),
    },
    banner: watching || !cinema ? null : (
      <Pressable style={styles.bar} onPress={() => setSheet('programme')} accessibilityRole="button" accessibilityLabel={line}>
        <Icon name="video" size={17} color={phase === 'on' ? colors.success : colors.onHud} />
        <Text variant="captionStrong" style={styles.text} numberOfLines={1}>{line}</Text>
        {phase === 'on' && show ? <Text variant="caption" style={styles.time}>{countdown(show.endsAt - now)}</Text> : null}
      </Pressable>
    ),
    actions: (
      <>
        {Math.hypot(self.x - SNACKS.x, self.z - SNACKS.z) < SNACKS.reach ? <ThumbButton icon="cafe" label={t('places.treat.snacks')} onPress={() => setSheet('treat')} /> : null}
        {canChoose && phase !== 'on' ? <ThumbButton icon="video" label={t('places.cinema.choose')} onPress={() => setSheet('programme')} /> : null}
        {!sitting && phase === 'on' && !c.engine?.walkingToSeat ? <ThumbButton main icon="video" label={t('places.cinema.sitAndWatch')} onPress={sitAndWatch} /> : null}
        {sitting && away && phase === 'on' ? <ThumbButton main icon="eye" label={t('places.cinema.watch')} onPress={() => setAway(false)} /> : null}
      </>
    ),
    picture: watching && film && show ? <FilmLayer key={`${film.id}:${show.startsAt}`} film={film} startsAt={show.startsAt} endsAt={show.endsAt} rect={rect} paused={c.covered} onReact={(id) => c.engine?.emote(id)} onLeave={() => setAway(true)} /> : null,
    overlay: (
      <>
        {treat}
        <ProgrammeSheet cinema={cinema} visible={sheet === 'programme'} canChoose={canChoose} busy={busy} error={error} onChoose={(f, m) => void choose(f, m)} onClose={() => { setError(null); setSheet('none'); }} />
        <TreatSheet c={c} venue="cinema-hall" visible={sheet === 'treat'} onClose={() => setSheet('none')} />
        <RateSheet
          film={rating}
          visible={rating !== null}
          onClose={() => setRating(null)}
          onRate={(stars) => {
            const id = rating!.id;
            setRating(null);
            void places.rate(id, stars).then((r) => {
              c.toast(r.ok ? t('places.cinema.thanks') : r.message);
              again();
            });
          }}
        />
      </>
    ),
    menu: [
      { key: 'programme', icon: 'video', label: t(canChoose ? 'places.cinema.choose' : 'places.cinema.programme'), onPress: () => setSheet('programme') },
      { key: 'treat', icon: 'cafe', label: t('places.treat.snacks'), onPress: () => setSheet('treat') },
    ],
  };
}

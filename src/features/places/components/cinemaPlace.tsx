import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatTime, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { normalizeCreatorConfig } from '@/features/avatar/public';
import { countdown, WORLD_PLACE_NOTHING, type PlaceContext, type PlaceView, type ScreenRect } from '@/features/world';
import { Button, Icon, Sheet, Text } from '@/shared/components';

import { bestSeat, filmOf, SCREEN, showNow, showPhase, type Film } from '../engine/films';
import { isOver, positionAt, type Tell } from '../engine/follow';
import { clockOf, DESK, hasCard, LIST_MAX, playerBox, type VideoCard } from '../engine/youtube';
import { TICKETS_AT } from '../engine/venueStaff';
import { useFoyerSound } from '../hooks/useFoyerSound';
import { useOnce } from '../hooks/useOnce';
import { usePlaceState } from '../hooks/usePlaceState';
import { places, type VideoAct } from '../services/placesService';

import { ProgrammeSheet, RateSheet } from './CinemaSheets';
import { FilmLayer } from './FilmLayer';
import { TreatSheet, useTreats } from './Treats';
import { CINEMA_JOB, useBarista } from './useBarista';
import { useGreeter } from './useGreeter';
import { VideoLayer } from './youtube/VideoLayer';
import { VideoList } from './youtube/VideoList';
import { YoutubeBrowser } from './youtube/YoutubeBrowser';

const SNACKS = { x: 7.4, z: -10.6, reach: 2.8 };
/** The foyer ends at the wall with the two curtains. */
const FOYER_END = -7.6;
const TICKETS_LOOK = normalizeCreatorConfig({ sex: 'male', top: 'male_top_black_tuxedo', bottom: 'male_bottom_black_dress_trousers', shoes: 'male_shoes_black_oxfords', hair: 'male_hair_slicked' });
/** Rows and sofas look at the screen; nothing else in the hall can be sat on. */
const isPlace = (seat: string | null): boolean => !!seat && (seat.startsWith('row-') || seat.startsWith('couple-'));

const createStyles = (t: Theme) => ({
  bar: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, maxWidth: '100%' as const, minHeight: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: t.colors.hud },
  text: { color: t.colors.onHud, flexShrink: 1 },
  time: { color: t.colors.onHud, fontVariant: ['tabular-nums' as const] },
});

/** The cinema (docs/PLACES.md §6): a programme by the clock, one film at the same second for everybody, a ticket for the album. */
export function useCinemaPlace(c: PlaceContext): PlaceView {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [sheet, setSheet] = useState<'none' | 'programme' | 'treat' | 'browser' | 'time'>('none');
  const insets = useSafeAreaInsets();
  const [rect, setRect] = useState<ScreenRect | null>(null);
  /** I looked away from the film: until I sit down again. */
  const [away, setAway] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rating, setRating] = useState<Film | null>(null);
  const state = usePlaceState(c, 'cinema', places.cinema, 60_000, ['cinema']);
  const cinema = state.data ?? null;
  const now = Date.now();
  const show = showNow(cinema, now);
  const film = filmOf(show?.film);
  const phase = show ? showPhase(show, now) : null;
  const seat = c.frame?.self.movement === 'sit' ? c.frame.self.seatId : null;
  const sitting = isPlace(seat);
  /** What the host of a private hall has put on the screen from YouTube. */
  const video = cinema?.video ?? null;
  const on = !!video || (phase === 'on' && !!film);
  const watching = sitting && !away && on;
  // The foyer lies at -z behind the wall: there is music there as long as no film runs, and the snack bar is heard.
  const spotNow = c.frame?.self ?? null;
  const inFoyer = !!spotNow && spotNow.z < FOYER_END;
  const [music, setMusic] = useState(true);
  const sound = useFoyerSound(inFoyer && !c.covered, inFoyer && music && !on && !c.covered);
  const bar = useBarista(c, true, (s) => {
    const share = spotNow ? Math.max(0, 1 - Math.hypot(spotNow.x - SNACKS.x, spotNow.z - SNACKS.z) / 12) : 0;
    if (share > 0 && (s === 'cup' || s === 'pour' || s === 'steam' || s === 'pop')) sound(s, share);
  }, CINEMA_JOB);
  const treat = useTreats(c, bar);
  const playing = video ? video.title : phase === 'on' ? film?.title : undefined;
  const tickets = useGreeter(c, true, { id: 'tickets', look: TICKETS_LOOK, post: TICKETS_AT, reach: 3.6, title: t('places.tickets.title'), hello: (name) => (playing ? t('places.tickets.running', { name, title: playing }) : t('places.tickets.hello', { name })) });
  const crew = useMemo(() => [...bar.crew, ...tickets], [bar.crew, tickets]);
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
  useOnce(on, () => c.toast(t(sitting ? 'places.cinema.lightsOut' : 'places.cinema.started')));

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
  useOnce(late && watching && !video, () => setDue(film));
  useOnce(phase === 'after' && due !== null, () => {
    void ask(due);
    setDue(null);
  });
  // The break between two films: the next show is asked for when it is over.
  const stale = !!cinema?.open && !!show && now > show.endsAt + 240_000;
  useOnce(stale, again);

  // Its end has passed, or the time of the room: the server is asked until it has moved on.
  const over = !!video && isOver(video, now);
  const ask2 = useRef(again);
  ask2.current = again;
  useEffect(() => {
    if (!over) return undefined;
    ask2.current();
    const id = setInterval(() => ask2.current(), 3000);
    return () => clearInterval(id);
  }, [over]);
  // Longer than the room is open: said once, to the one who can buy more time.
  const long = !!video?.seconds && c.extend !== null && c.clock?.expiresAt != null && c.clock.closingAt === null && now + (video.seconds - positionAt(video, now)) * 1000 > c.clock.expiresAt;
  const warned = useRef('');
  useOnce(long && watching && c.focused && sheet === 'none' && warned.current !== video?.item, () => {
    warned.current = video!.item;
    setSheet('time');
  });
  const { width, height, topEdge, chat } = c;
  const { top, bottom, left, right } = insets;
  const chatOpen = chat !== null;
  const box = useMemo(
    () => playerBox({ width, height, insets: { top, bottom, left, right }, topEdge, chat: chatOpen ? { width: chat?.width ?? null, height: chat?.height ?? 0 } : null }),
    [width, height, top, bottom, left, right, topEdge, chatOpen, chat?.width, chat?.height],
  );

  if (!c.frame) return WORLD_PLACE_NOTHING;
  if (!c.live) return { scene: { crew } };
  const self = c.frame.self;
  const next = cinema?.open ? cinema.next.find((s) => s.startsAt > now) : phase === 'before' ? show : undefined;
  const nextFilm = filmOf(next?.film);
  const canChoose = !!cinema && !cinema.open && c.isHost;
  const act = async (what: VideoAct, value: Record<string, unknown> = {}): Promise<string | null> => {
    const r = await places.video(room, what, value);
    if (!r.ok) return r.message;
    if (r.value) state.put(r.value);
    return null;
  };
  const press = async (what: VideoAct, value?: Record<string, unknown>) => {
    setBusy(true);
    const problem = await act(what, value);
    setBusy(false);
    setError(problem);
    if (problem && sheet === 'none') c.toast(problem);
  };
  const add = async (card: VideoCard) => {
    const first = !on;
    const problem = await act('add', { ...card });
    // the first one begins at once: the host is led to a seat, as everybody else is with one tap
    if (!problem && first && !sitting) sitAndWatch();
    return problem;
  };
  const tell = (x: Tell) => {
    const value = x.act === 'length' ? { item: x.item, seconds: x.value } : x.value < 0 ? { item: x.item } : { item: x.item, at: x.value };
    // the one who presses sees it at once; the server's answer follows
    if (x.act !== 'length' && cinema?.video?.item === x.item) {
      const v = cinema.video;
      const at = Date.now();
      state.put({ ...cinema, video: { ...v, playing: x.act === 'pause' ? false : x.act === 'resume' ? true : v.playing, at: x.value < 0 ? positionAt(v, at) : x.value, since: at } });
    }
    void act(x.act, value).then((problem) => {
      if (!problem) return;
      c.toast(problem);
      again();
    });
  };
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
  const line = video ? video.title : phase === 'on' && film ? t('places.cinema.running', { title: film.title }) : nextFilm && next ? (wait < 600_000 ? t('places.cinema.soon', { title: nextFilm.title, time: countdown(wait) }) : t('places.cinema.next', { title: nextFilm.title, time: formatTime(new Date(next.startsAt)) })) : canChoose ? t('places.youtube.invite') : t('places.cinema.hostChooses');
  return {
    quiet: watching,
    showing: on,
    clear: watching && video ? { ...box, height: box.height + (chatOpen ? DESK + 6 : 0) } : null,
    scene: {
      // nobody is drawn behind the wall while the film fills the picture
      crew: watching ? [] : crew,
      film: watching ? { screen: SCREEN, onScreen: setRect, fit: video ? box : null } : null,
      boards: watching ? [] : [{ id: 'screen', x: 0, y: 7.5, z: 11, title: video ? video.title : phase === 'on' && film ? film.title : (nextFilm?.title ?? t(cinema && !cinema.open ? 'places.youtube.title' : 'places.cinema.programme')), note: on ? t('places.cinema.sitDown') : next ? formatTime(new Date(next.startsAt)) : undefined, tone: on ? 'live' : 'wait' }],
      onSelectBoard: (id) => (id === CINEMA_JOB.id ? (c.ghost ? undefined : setSheet('treat')) : setSheet('programme')),
    },
    banner: watching || !cinema ? null : (
      <Pressable style={styles.bar} onPress={() => setSheet('programme')} accessibilityRole="button" accessibilityLabel={line}>
        <Icon name="video" size={17} color={on ? colors.success : colors.onHud} />
        <Text variant="captionStrong" style={styles.text} numberOfLines={1}>{line}</Text>
        {!video && phase === 'on' && show ? <Text variant="caption" style={styles.time}>{countdown(show.endsAt - now)}</Text> : null}
      </Pressable>
    ),
    actions: [
      ...(canChoose && !on ? [{ key: 'choose', main: true, icon: 'video' as const, label: t('places.youtube.choose'), onPress: () => setSheet('programme') }] : []),
      ...(!sitting && on && !c.engine?.walkingToSeat ? [{ key: 'sit', main: true, icon: 'video' as const, label: t('places.cinema.sitAndWatch'), onPress: sitAndWatch }] : []),
      ...(sitting && away && on ? [{ key: 'watch', main: true, icon: 'eye' as const, label: t('places.cinema.watch'), onPress: () => setAway(false) }] : []),
      ...(!c.ghost && Math.hypot(self.x - SNACKS.x, self.z - SNACKS.z) < SNACKS.reach ? [{ key: 'treat', icon: 'cup' as const, label: t('places.treat.snacks'), onPress: () => setSheet('treat') }] : []),
    ],
    picture: watching && video ? (
      <VideoLayer
        video={video} box={box} card={hasCard({ width, height, insets, chat }, box)} wall={rect} wide={c.wide} chatOpen={chatOpen} host={canChoose} hidden={c.covered || sheet === 'browser'} waiting={cinema?.list.length ?? 0}
        onTell={tell}
        onBroken={(item) => {
          c.toast(t('places.youtube.skipped'));
          void act('broken', { item });
        }}
        onNext={() => void press('next')}
        onList={() => setSheet('programme')}
        onReact={(id) => c.engine?.emote(id)}
        onLeave={() => setAway(true)}
      />
    ) : watching && film && show ? <FilmLayer key={`${film.id}:${show.startsAt}`} film={film} startsAt={show.startsAt} endsAt={show.endsAt} rect={rect} paused={c.covered} onReact={(id) => c.engine?.emote(id)} onLeave={() => setAway(true)} /> : null,
    overlay: (
      <>
        {treat}
        <ProgrammeSheet cinema={cinema} visible={sheet === 'programme'} canChoose={canChoose} busy={busy} error={error} videos={cinema && !cinema.open ? <VideoList cinema={cinema} host={canChoose} busy={busy} error={error} onDo={(what, value) => void press(what, value)} onAdd={add} onBrowse={() => { setError(null); setSheet('browser'); }} /> : null} onChoose={(f, m) => void choose(f, m)} onClose={() => { setError(null); setSheet('none'); }} />
        {sheet === 'browser' && cinema ? <YoutubeBrowser count={cinema.list.length} full={cinema.list.length >= LIST_MAX} inList={(id) => cinema.video?.video === id || cinema.list.some((v) => v.video === id)} onAdd={add} onClose={() => setSheet('none')} /> : null}
        <Sheet visible={sheet === 'time' && long} title={t('places.youtube.longTitle')} onClose={() => setSheet('none')} dim={false}>
          <Text>{long ? t('places.youtube.long', { video: clockOf(video!.seconds! - positionAt(video!, now)), room: countdown(c.clock!.expiresAt! - now) }) : ''}</Text>
          <Button label={t('multiplayer.roomTime.extend')} icon="clock" onPress={() => { setSheet('none'); c.extend?.(); }} />
          <Button label={t('places.youtube.leaveIt')} variant="secondary" onPress={() => setSheet('none')} />
        </Sheet>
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
      { key: 'music', icon: music ? 'volume-off' : 'music', label: t(music ? 'places.barista.mute' : 'places.barista.unmute'), onPress: () => setMusic((m) => !m) },
      { key: 'programme', icon: 'video', label: t(cinema && !cinema.open ? 'places.youtube.title' : 'places.cinema.programme'), onPress: () => setSheet('programme') },
      ...(c.ghost ? [] : [{ key: 'treat', icon: 'cafe' as const, label: t('places.treat.snacks'), onPress: () => setSheet('treat') }]),
    ],
  };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { useT, useTDynamic } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { useOwnedRewardItems } from '@/features/rewards';
import { paintUnlocked, usableVehicle, vehicleUnlocked } from '@/features/rewards/public';
import { Chip, ListGroup, ListRow, Notice, Sheet, Text } from '@/shared/components';

import { racingCars, type RacingCarChoice } from './room';
import type { RoomSnapshot } from '../../engine/types';
import { gamesService } from '../../services';
import { VEHICLES, getVehicle, paintOf } from './engine/vehicles';
import { CarPicture } from './components/CarPicture';
import { PaintPicker } from './components/PaintPicker';
import { paintCss } from './components/paint';
import { DEFAULT_RACING_PREFS, sanitizeRacingPrefs, useRacingPrefs } from './store';

const createStyles = (t: Theme) => ({
  picture: { alignSelf: 'center' as const },
  inner: { gap: t.spacing.md },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  tag: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.xs },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: t.colors.border },
});

const same = (a: RacingCarChoice | undefined, b: RacingCarChoice | undefined) => !!a && !!b && a.vehicleId === b.vehicleId && a.paint === b.paint;

/**
 * The car and paint I drive in this room (phase 4). Every choice goes to the server at once (racing_set_car): the others see it in
 * the player list, the race uses it, and the server replays my race with it. Taps in a row send only the newest choice once the
 * previous request is answered. The choice is also kept as the phone's preference (practice opens with it). Without a choice on the
 * server yet, the phone's preference is sent when the lobby opens.
 */
export function RacingLobby({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const roomId = snapshot.room.id;
  const cars = racingCars(snapshot.lobby.raw.cars);
  const server = me ? cars[me] : undefined;
  const driving = snapshot.me?.status === 'joined' && snapshot.me.role === 'player' && snapshot.room.status === 'waiting';

  const [rawPrefs, setPrefs, prefsLoaded] = useRacingPrefs(DEFAULT_RACING_PREFS);
  const prefs = sanitizeRacingPrefs(rawPrefs);
  const { owned, ready: rewardsKnown } = useOwnedRewardItems();
  const [choice, setChoice] = useState<RacingCarChoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [lockedCar, setLockedCar] = useState<string | null>(null);
  const wanted = useRef<RacingCarChoice | null>(null);
  const sending = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const flush = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      while (wanted.current) {
        const car = wanted.current;
        wanted.current = null;
        const r = await gamesService.racingSetCar(roomId, car);
        if (alive.current) setError(r.ok ? null : r.error.message);
      }
    } finally {
      sending.current = false;
    }
  }, [roomId]);

  const choose = useCallback(
    (car: RacingCarChoice, remember: boolean) => {
      setChoice(car);
      if (remember) setPrefs(car);
      wanted.current = car;
      void flush();
    },
    [flush, setPrefs],
  );

  // First visit of this room: the server has no car of mine yet, send the phone's preference.
  const offered = useRef(false);
  const serverMissing = server === undefined;
  // A stored reward paint is only offered once the rewards were asked for and it is unlocked (else the car's own colour;
  // a failed request, e.g. a server without the rewards migration, counts as "nothing unlocked").
  useEffect(() => {
    if (!driving || !prefsLoaded || !rewardsKnown || !serverMissing || offered.current) return;
    offered.current = true;
    choose({ vehicleId: usableVehicle(prefs.vehicleId, owned), paint: paintUnlocked(prefs.paint, owned) ? prefs.paint : 0 }, false);
  }, [driving, prefsLoaded, rewardsKnown, serverMissing, prefs.vehicleId, prefs.paint, owned, choose]);

  // Once the server has my latest choice, show what it has (e.g. a change made on another phone).
  useEffect(() => {
    if (server && !sending.current && !wanted.current && !same(server, choice ?? undefined)) setChoice(server);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [server?.vehicleId, server?.paint]);

  if (!driving) return null;
  const shown = choice ?? server ?? { vehicleId: usableVehicle(prefs.vehicleId, owned), paint: prefs.paint };
  const spec = getVehicle(shown.vehicleId);

  return (
    <>
      <ListGroup>
        <ListRow leading={<CarPicture vehicleId={spec.id} width={72} />} title={td(`games.racing.cars.${spec.id}.name`)} subtitle={error ?? t('games.racingRoom.lobby.yourCar')} onPress={() => setOpen(true)} />
      </ListGroup>
      <Sheet scroll visible={open} title={t('games.racingRoom.lobby.yourCar')} onClose={() => setOpen(false)}>
      <View style={styles.inner}>
        <CarPicture vehicleId={spec.id} width={260} style={styles.picture} />
        <View style={styles.chips}>
          {VEHICLES.map((v) => (
            <Chip
              key={v.id}
              label={td(`games.racing.cars.${v.id}.name`)}
              icon={vehicleUnlocked(v.id, owned) ? undefined : 'lock-closed'}
              selected={spec.id === v.id}
              onPress={() => {
                if (vehicleUnlocked(v.id, owned)) {
                  setLockedCar(null);
                  choose({ vehicleId: v.id, paint: shown.paint }, true);
                } else setLockedCar(v.id);
              }}
            />
          ))}
        </View>
        <Text variant="caption" tone="secondary">{td(`games.racing.cars.${spec.id}.tagline`)}</Text>
        {lockedCar ? <Text variant="caption" tone="secondary">{t('games.racing.carLocked', { car: td(`games.racing.cars.${lockedCar}.name`) })}</Text> : null}
        <Text variant="captionStrong" tone="secondary">{t('games.racing.paint')}</Text>
        <PaintPicker spec={spec} selected={shown.paint} owned={owned} onSelect={(i) => choose({ vehicleId: spec.id, paint: i }, true)} />
        <Text variant="caption" tone="muted">{t('games.racingRoom.lobby.carHint')}</Text>
        {error ? <Notice tone="error" message={error} /> : null}
      </View>
      </Sheet>
    </>
  );
}

/** Under a driver's name in the lobby: the car and paint the server has for them. */
export function RacingPlayerCar({ snapshot, userId }: { snapshot: RoomSnapshot; userId: string }) {
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  if (snapshot.room.status !== 'waiting') return null;
  const car = racingCars(snapshot.lobby.raw.cars)[userId];
  if (!car) return null;
  const spec = getVehicle(car.vehicleId);
  return (
    <View style={styles.tag}>
      <View style={[styles.dot, { backgroundColor: paintCss(paintOf(spec, car.paint)) }]} />
      <Text variant="caption" tone="secondary" numberOfLines={1}>{td(`games.racing.cars.${spec.id}.name`)}</Text>
    </View>
  );
}

import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { useAuthState } from '@/features/account/public';
import { Button, EmptyState, LoadingState, Notice, Screen, Text, TextField } from '@/shared/components';

import { JOIN_MAX_WAIT_MS, joinReady } from '../engine/joinReadiness';

import { useWorldContext } from '../hooks';
import { afterGoodbye, useWorldSessionStore } from '../store/worldSessionStore';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.lg } });

/**
 * Join step. Tries to join immediately; asks for a password when the room needs one. When it is full one may watch,
 * or be told as soon as somebody leaves. A failed join keeps your current room (the backend joins atomically), and the reason is shown instead of a blank screen.
 */
export function JoinRoomScreen({ roomId, watch: watchFirst = false, venueId }: { roomId: string; /** As a spectator. */ watch?: boolean; /** Where the room is, for rooms like it. */ venueId?: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { services, live } = useWorldContext();
  const { status: authStatus } = useAuthState();
  const [waitedMs, setWaitedMs] = useState(0);
  const setJoined = useWorldSessionStore((s) => s.setJoined);
  const [state, setState] = useState<'joining' | 'password' | 'full' | 'failed'>('joining');
  const [watch, setWatch] = useState(watchFirst);
  /** Not even a spectator fits in. */
  const [packed, setPacked] = useState(false);
  const [told, setTold] = useState(false);
  const [notAllowed, setNotAllowed] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const started = useRef(false);

  const attempt = useCallback(
    async (pw?: string, watching = watch) => {
      setWatch(watching);
      setState('joining');
      setMessage(null);
      await afterGoodbye();
      const r = await services.rooms.joinRoom(roomId, pw, watching);
      if (r.ok) {
        setJoined(r.value, pw ?? null);
        router.replace(ROUTES.worldRoom(roomId));
        return;
      }
      setMessage(r.message);
      setNotAllowed(r.code === 'not_allowed');
      setWrong(r.code === 'wrong_password');
      if (r.code === 'room_full' || r.code === 'watch_full') {
        setMessage(null);
        setPacked(r.code === 'watch_full');
        return setState('full');
      }
      setState(r.code === 'password_required' || r.code === 'wrong_password' ? 'password' : 'failed');
    },
    [roomId, services, setJoined, watch],
  );

  // A room link opened cold: the account is not known yet, so the world would still use the demo backend. Wait for it (bounded).
  useEffect(() => {
    if (joinReady(authStatus, live, waitedMs)) return;
    const id = setTimeout(() => setWaitedMs(JOIN_MAX_WAIT_MS), JOIN_MAX_WAIT_MS);
    return () => clearTimeout(id);
  }, [authStatus, live, waitedMs]);

  useEffect(() => {
    if (started.current || !joinReady(authStatus, live, waitedMs)) return;
    started.current = true;
    void attempt();
  }, [attempt, authStatus, live, waitedMs]);

  const tell = async (on: boolean) => {
    const r = await services.seats?.wait(roomId, on);
    if (r && !r.ok) return setMessage(r.message);
    setMessage(null);
    setTold(on);
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace(ROUTES.world));

  return (
    <Screen>
      <View style={styles.gap}>
        {state === 'joining' ? <LoadingState /> : null}
        {state === 'joining' ? <Text tone="muted" style={{ textAlign: 'center' }}>{t('multiplayer.joinRoomScreen.joiningRoom')}</Text> : null}
        {state === 'full' ? (
          <>
            <EmptyState icon="people" title={t('multiplayer.joinRoomScreen.full')} description={told ? t('multiplayer.joinRoomScreen.told') : t(packed ? 'multiplayer.joinRoomScreen.allFullHint' : 'multiplayer.joinRoomScreen.fullHint')} />
            {message ? <Notice tone="error" message={message} /> : null}
            {packed ? null : <Button label={t('multiplayer.watch.asWatcher')} icon="eye" onPress={() => void attempt(password || undefined, true)} />}
            {services.seats ? <Button label={t(told ? 'multiplayer.joinRoomScreen.stopTelling' : 'multiplayer.joinRoomScreen.tellMe')} icon="bell" variant={packed && !told ? 'primary' : 'secondary'} onPress={() => void tell(!told)} /> : null}
            <Button label={t('multiplayer.joinRoomScreen.similar')} variant="secondary" onPress={() => router.replace(venueId ? ROUTES.worldRooms(venueId) : ROUTES.world)} />
            <Button label={t('common.shared.back')} variant="ghost" onPress={back} />
          </>
        ) : null}
        {state === 'password' ? (
          <>
            <Text variant="subheading">{t('multiplayer.joinRoomScreen.roomNeedsPassword')}</Text>
            <TextField label={t('common.shared.password')} value={password} onChangeText={setPassword} secure />
            {message && wrong ? <Notice tone="error" title={t('multiplayer.joinRoomScreen.wrongPassword')} message={message} /> : null}
            <Button label={t('common.shared.join')} onPress={() => void attempt(password)} disabled={password.length === 0} />
          </>
        ) : null}
        {state === 'failed' ? (
          <>
            <Notice tone="error" title={t('common.shared.couldJoin')} message={message ?? t('multiplayer.joinRoomScreen.somethingWentWrong')} />
            {notAllowed ? <Button label={t('common.shared.joinWithCode')} icon="lock" onPress={() => router.replace(ROUTES.worldCode)} /> : null}
            <Button label={t('common.shared.tryAgain')} variant="secondary" onPress={() => void attempt()} />
            <Button label={t('common.shared.back')} variant="ghost" onPress={back} />
          </>
        ) : null}
      </View>
    </Screen>
  );
}

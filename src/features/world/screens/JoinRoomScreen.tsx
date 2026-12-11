import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { useAuthState } from '@/features/account/public';
import { Button, LoadingState, Notice, Screen, Text, TextField } from '@/shared/components';

import { JOIN_MAX_WAIT_MS, joinReady } from '../engine/joinReadiness';

import { useWorldContext } from '../hooks';
import { useWorldSessionStore } from '../store/worldSessionStore';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.lg } });

/**
 * Join step. Tries to join immediately; asks for a password when the room needs one. A failed join keeps your
 * current room (the backend joins atomically), and the reason is shown instead of a blank screen.
 */
export function JoinRoomScreen({ roomId }: { roomId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { services, live } = useWorldContext();
  const { status: authStatus } = useAuthState();
  const [waitedMs, setWaitedMs] = useState(0);
  const setJoined = useWorldSessionStore((s) => s.setJoined);
  const [state, setState] = useState<'joining' | 'password' | 'failed'>('joining');
  const [message, setMessage] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const started = useRef(false);

  const attempt = useCallback(
    async (pw?: string) => {
      setState('joining');
      setMessage(null);
      const r = await services.rooms.joinRoom(roomId, pw);
      if (r.ok) {
        setJoined(r.value, pw ?? null);
        router.replace(ROUTES.worldRoom(roomId));
        return;
      }
      setMessage(r.message);
      setState(r.code === 'password_required' || r.code === 'wrong_password' ? 'password' : 'failed');
    },
    [roomId, services, setJoined],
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

  return (
    <Screen>
      <View style={styles.gap}>
        {state === 'joining' ? <LoadingState /> : null}
        {state === 'joining' ? <Text tone="muted" style={{ textAlign: 'center' }}>{t('multiplayer.joinRoomScreen.joiningRoom')}</Text> : null}
        {state === 'password' ? (
          <>
            <Text variant="subheading">{t('multiplayer.joinRoomScreen.roomNeedsPassword')}</Text>
            <TextField label={t('common.shared.password')} value={password} onChangeText={setPassword} secure />
            {message && message !== 'This room needs a password.' ? <Notice tone="error" title={t('multiplayer.joinRoomScreen.wrongPassword')} message={message} /> : null}
            <Button label={t('common.shared.join')} onPress={() => void attempt(password)} disabled={password.length === 0} />
          </>
        ) : null}
        {state === 'failed' ? (
          <>
            <Notice tone="error" title={t('common.shared.couldJoin')} message={message ?? t('multiplayer.joinRoomScreen.somethingWentWrong')} />
            <Button label={t('common.shared.tryAgain')} variant="secondary" onPress={() => void attempt()} />
            <Button label={t('common.shared.back')} variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace(ROUTES.world))} />
          </>
        ) : null}
      </View>
    </Screen>
  );
}

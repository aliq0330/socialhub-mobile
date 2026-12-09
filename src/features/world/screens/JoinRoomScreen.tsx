import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { Button, LoadingState, Notice, Screen, Text, TextField } from '@/shared/components';

import { useWorldContext } from '../hooks';
import { useWorldSessionStore } from '../store/worldSessionStore';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.lg } });

/**
 * Join step. Tries to join immediately; asks for a password when the room needs one. A failed join keeps your
 * current room (the backend joins atomically), and the reason is shown instead of a blank screen.
 */
export function JoinRoomScreen({ roomId }: { roomId: string }) {
  const styles = useStyles(createStyles);
  const { services } = useWorldContext();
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

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void attempt();
  }, [attempt]);

  return (
    <Screen>
      <View style={styles.gap}>
        {state === 'joining' ? <LoadingState /> : null}
        {state === 'joining' ? <Text tone="muted" style={{ textAlign: 'center' }}>Joining the room…</Text> : null}
        {state === 'password' ? (
          <>
            <Text variant="subheading">This room needs a password</Text>
            <TextField label="Password" value={password} onChangeText={setPassword} secure />
            {message && message !== 'This room needs a password.' ? <Notice tone="error" title="Wrong password" message={message} /> : null}
            <Button label="Join" onPress={() => void attempt(password)} disabled={password.length === 0} />
          </>
        ) : null}
        {state === 'failed' ? (
          <>
            <Notice tone="error" title="Could not join" message={message ?? 'Something went wrong.'} />
            <Button label="Try again" variant="secondary" onPress={() => void attempt()} />
            <Button label="Back" variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace(ROUTES.world))} />
          </>
        ) : null}
      </View>
    </Screen>
  );
}

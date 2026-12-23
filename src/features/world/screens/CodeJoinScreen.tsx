import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, IconBox, Notice, Screen, Text, withFont } from '@/shared/components';

import { ROOM_CODE_LENGTH, roomCodeIn, typedRoomCode } from '../engine/roomCode';
import { useWorldContext } from '../hooks';

const createStyles = (t: Theme) => ({
  head: { paddingTop: 24, paddingBottom: 8, alignItems: 'center' as const, gap: 12 },
  title: { textAlign: 'center' as const, marginTop: 16, marginBottom: 6, fontSize: 26, lineHeight: 32, letterSpacing: -1 },
  boxes: { flexDirection: 'row' as const, gap: 8 },
  box: { flex: 1, height: 64, borderRadius: 18, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border },
  next: { borderWidth: 2, borderColor: t.colors.primaryInk },
  input: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, opacity: 0.02, color: 'transparent', outlineWidth: 0, outlineStyle: 'solid' as const },
});

/** Join a room with the six characters someone sent you. */
export function CodeJoinScreen({ code: initial }: { code: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { services } = useWorldContext();
  const [code, setCode] = useState(typedRoomCode(initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = (value: string) => {
    setError(null);
    setCode(typedRoomCode(value));
  };

  const join = async () => {
    if (code.length < ROOM_CODE_LENGTH) return setError(t('multiplayer.codeScreen.short'));
    setBusy(true);
    setError(null);
    const r = await services.extras.redeemCode(code);
    setBusy(false);
    if (!r.ok) return setError(r.message);
    if (!r.value) return setError(t('multiplayer.codeScreen.wrong'));
    router.replace(ROUTES.worldJoin(r.value));
  };

  const paste = async () => {
    const found = roomCodeIn(await Clipboard.getStringAsync());
    if (!found) return setError(t('multiplayer.codeScreen.nothingToPaste'));
    change(found);
  };

  return (
    <Screen gap={16}>
      <View style={styles.head}>
        <IconBox icon="lock" size={72} />
        <Text variant="title" accessibilityRole="header" style={styles.title}>
          {t('multiplayer.codeScreen.title')}
        </Text>
        <Text variant="body" tone="secondary" style={{ textAlign: 'center', fontSize: 13 }}>
          {t('multiplayer.codeScreen.hint')}
        </Text>
      </View>
      <View>
        <View style={styles.boxes} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {Array.from({ length: ROOM_CODE_LENGTH }, (_, i) => (
            <View key={i} style={[styles.box, i === code.length && styles.next]}>
              <Text variant="title" style={{ fontSize: 24, lineHeight: 30, fontWeight: '800' }}>
                {code[i] ?? ''}
              </Text>
            </View>
          ))}
        </View>
        <TextInput
          value={code}
          onChangeText={change}
          autoCapitalize="characters"
          autoCorrect={false}
          autoFocus={!initial}
          caretHidden
          returnKeyType="join"
          onSubmitEditing={() => void join()}
          accessibilityLabel={t('multiplayer.codeScreen.title')}
          style={withFont(styles.input)}
        />
      </View>
      {error ? <Notice tone="error" title={t('common.shared.couldJoin')} message={error} /> : null}
      <Button label={t('multiplayer.codeScreen.join')} loading={busy} onPress={() => void join()} />
      <Button label={t('multiplayer.codeScreen.paste')} icon="copy" variant="secondary" onPress={() => void paste()} />
    </Screen>
  );
}

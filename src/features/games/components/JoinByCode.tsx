import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles } from '@/core/theme';
import { Button, Text, TextField } from '@/shared/components';

const LENGTH = 6;

const createStyles = () => ({
  wrap: { gap: 8 },
  row: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  error: { marginStart: 4 },
});

/** The box for the code of a room or a group. What went wrong stands right over it (under it the keyboard or the floating bar would
 * hide it), until another code is written. */
export function JoinByCode({ label, busy, error, onJoin }: { label: string; busy: boolean; error: string | null; onJoin: (code: string) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [code, setCode] = useState('');
  const [tried, setTried] = useState<string | null>(null);
  const ready = code.length === LENGTH && !busy;
  const join = () => { if (ready) { setTried(code); onJoin(code); } };
  return (
    <View style={styles.wrap}>
      {error && code === tried && !busy ? <View accessibilityRole="alert" accessibilityLiveRegion="polite"><Text variant="caption" tone="danger" style={styles.error}>{error}</Text></View> : null}
      <View style={styles.row}>
        <View style={styles.grow}>
          <TextField label={label} placeholder={t('games.home.codePlaceholder')} value={code} onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LENGTH))} autoCapitalize="characters" autoCorrect={false} returnKeyType="go" onSubmitEditing={join} />
        </View>
        <Button label={t('games.home.join')} variant="secondary" disabled={code.length !== LENGTH} loading={busy} onPress={join} />
      </View>
    </View>
  );
}

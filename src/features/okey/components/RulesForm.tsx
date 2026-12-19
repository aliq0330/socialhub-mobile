import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Segmented, Text, Toggle } from '@/shared/components';

import { makeConfig } from '../engine/config.ts';
import type { GameConfig, Mode } from '../engine/types.ts';

const createStyles = (t: Theme) => ({
  col: { gap: t.spacing.md },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 12 },
  grow: { flex: 1, minWidth: 0 },
});

/**
 * The table options. Only the 12 allowed combinations can be built: "katlamalı" exists in 101 only, so the switch is not offered
 * (and is cleared) when Classic is chosen.
 */
export function RulesForm({ value, onChange }: { value: GameConfig; onChange: (c: GameConfig) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const set = (patch: Partial<Omit<GameConfig, 'mode'>>) => onChange(makeConfig(value.mode, { ...value, ...patch }));
  const setMode = (mode: Mode) => onChange(makeConfig(mode, value));
  return (
    <View style={styles.col}>
      <Segmented<Mode> accessibilityLabel={t('okey.form.mode')} value={value.mode} onChange={setMode}
        options={[{ value: 'classic', label: t('okey.mode.classic') }, { value: 'e101', label: t('okey.mode.e101') }]} />
      <Segmented<'single' | 'team'> accessibilityLabel={t('okey.form.team')} value={value.team ? 'team' : 'single'} onChange={(v) => set({ team: v === 'team' })}
        options={[{ value: 'single', label: t('okey.badge.single') }, { value: 'team', label: t('okey.badge.team') }]} />
      <View style={styles.row}>
        <View style={styles.grow}>
          <Text variant="body">{t('okey.badge.assisted')}</Text>
          <Text variant="caption" tone="secondary">{t('okey.form.assistedHint')}</Text>
        </View>
        <Toggle value={value.assisted} onValueChange={(v) => set({ assisted: v })} accessibilityLabel={t('okey.badge.assisted')} />
      </View>
      {value.mode === 'e101' ? (
        <View style={styles.row}>
          <View style={styles.grow}>
            <Text variant="body">{t('okey.badge.fold')}</Text>
            <Text variant="caption" tone="secondary">{t('okey.form.foldHint')}</Text>
          </View>
          <Toggle value={value.fold} onValueChange={(v) => set({ fold: v })} accessibilityLabel={t('okey.badge.fold')} />
        </View>
      ) : null}
      <Segmented<'1' | '3' | '5'> accessibilityLabel={t('okey.form.hands')} value={String(value.hands) as '1' | '3' | '5'} onChange={(v) => set({ hands: Number(v) })}
        options={[{ value: '1', label: t('okey.form.handsN', { count: 1 }) }, { value: '3', label: t('okey.form.handsN', { count: 3 }) }, { value: '5', label: t('okey.form.handsN', { count: 5 }) }]} />
    </View>
  );
}

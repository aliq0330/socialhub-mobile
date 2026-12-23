import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLanguage, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Joystick } from '@/features/world';
import { Icon, IconButton, Text } from '@/shared/components';

import type { Reach } from '../../engine/live';
import { actName } from '../../names';
import type { Eyes } from '../../rendering/walkCamera';

export interface WalkHud {
  near: Reach | null;
  seat: { id: string; lie: boolean } | null;
  sitting: boolean;
}

const createStyles = (t: Theme) => ({
  top: { position: 'absolute' as const, flexDirection: 'row' as const, justifyContent: 'space-between' as const },
  stick: { position: 'absolute' as const },
  thumb: { position: 'absolute' as const, gap: 10, alignItems: 'flex-end' as const },
  pill: { height: 50, maxWidth: 230, borderRadius: 25, paddingHorizontal: 20, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, backgroundColor: t.colors.hud },
  text: { color: t.colors.onHud, flexShrink: 1 },
});

/** Walking through the plan without leaving the editor. */
export function WalkControls({ hud, onStick, onRun, onEyes, onSeat, onUse, onClose }: { hud: WalkHud; onStick: (x: number, y: number) => void; onRun: (run: boolean) => void; onEyes: (e: Eyes) => void; onSeat: (id: string | null) => void; onUse: (id: string, on: boolean) => void; onClose: () => void }) {
  const t = useT();
  useLanguage();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [eyes, setEyes] = useState<Eyes>('behind');
  const [sprint, setSprint] = useState(false);
  const side = Math.max(16, insets.left, insets.right);
  const run = (on: boolean) => {
    setSprint(on);
    onRun(on);
  };
  const near = hud.near;
  return (
    <>
      <View style={[styles.top, { top: insets.top + 10, left: side, right: side }]} pointerEvents="box-none">
        <IconButton icon="close" variant="hud" label={t('homes.walk.back')} onPress={onClose} />
        <IconButton
          icon={eyes === 'own' ? 'profile' : 'eye'}
          variant="hud"
          label={eyes === 'own' ? t('homes.visit.behind') : t('homes.visit.ownEyes')}
          onPress={() => {
            const next = eyes === 'own' ? 'behind' : 'own';
            setEyes(next);
            onEyes(next);
          }}
        />
      </View>
      <View style={[styles.stick, { left: side + 4, bottom: insets.bottom + 26 }]} pointerEvents="box-none">
        <Joystick onChange={onStick} sprint={sprint} onSprintLock={() => run(true)} onSprintTrial={(on) => onRun(on || sprint)} onSprintStop={() => run(false)} />
      </View>
      <View style={[styles.thumb, { right: side, bottom: insets.bottom + 40 }]} pointerEvents="box-none">
        {near ? (
          <Pressable accessibilityRole="button" style={styles.pill} onPress={() => onUse(near.id, !near.on)}>
            <Icon name={near.act === 'light' ? 'bulb' : 'power'} size={20} color={colors.onHud} />
            <Text variant="bodyStrong" numberOfLines={1} style={styles.text}>
              {actName(near.act, !near.on)}
            </Text>
          </Pressable>
        ) : null}
        {hud.sitting || hud.seat ? (
          <Pressable accessibilityRole="button" style={styles.pill} onPress={() => onSeat(hud.sitting ? null : hud.seat!.id)}>
            <Icon name={hud.seat?.lie && !hud.sitting ? 'bed' : 'chair'} size={20} color={colors.onHud} />
            <Text variant="bodyStrong" numberOfLines={1} style={styles.text}>
              {hud.sitting ? t('homes.walk.stand') : hud.seat?.lie ? t('homes.walk.lie') : t('homes.walk.sit')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </>
  );
}

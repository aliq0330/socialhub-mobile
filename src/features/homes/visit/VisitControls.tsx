import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import type { StageControls } from '@/features/world';
import { Text } from '@/shared/components';
import { PadBar, PadButton } from '@/shared/venue/Pad';

import { withinReach } from '../engine/live';
import { actName, pieceName } from '../names';
import { useVisitStore } from './visitStore';

const createStyles = (t: Theme) => ({
  note: { maxWidth: '100%' as const, paddingHorizontal: 14, paddingVertical: 6, borderRadius: t.radius.pill, backgroundColor: t.colors.hud },
});

/** What can be used where one stands: "Light on", "TV off" ... */
export function VisitControls({ engine, frame }: StageControls) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { doc, state, info, notice, turnOn } = useVisitStore();
  useEffect(() => {
    useVisitStore.setState({ engine });
  }, [engine]);
  const me = frame.self;
  const near = doc && info?.canUse ? withinReach(doc, state, me.level ?? 0, me.x, -me.z, me.movement === 'sit') : null;
  const what = near ? (near.kind === 'item' ? pieceName(near.k) : t('homes.visit.window')) : '';
  return (
    <>
      {notice ? (
        <View style={styles.note}>
          <Text variant="caption" style={{ color: colors.onHud }}>
            {notice}
          </Text>
        </View>
      ) : null}
      {near ? (
        <PadBar step={{ icon: near.act === 'light' ? 'bulb' : near.act === 'music' ? 'music' : near.act === 'fire' || near.act === 'stove' ? 'flame' : 'power', label: actName(near.act, !near.on), spoken: `${what}: ${actName(near.act, !near.on)}`, onPress: () => void turnOn(near.id, !near.on) }} />
      ) : null}
    </>
  );
}

/** With the room's own buttons: through one's own eyes or from behind, and for the owner the way into the editor. */
export function VisitTools() {
  const t = useT();
  const eyes = useVisitStore((s) => s.eyes);
  const setEyes = useVisitStore((s) => s.setEyes);
  const mine = useVisitStore((s) => s.info?.canEdit ?? false);
  return (
    <>
      <PadButton icon={eyes === 'own' ? 'profile' : 'eye'} label={eyes === 'own' ? t('homes.visit.behind') : t('homes.visit.ownEyes')} onPress={() => setEyes(eyes === 'own' ? 'behind' : 'own')} />
      {mine ? <PadButton icon="pen" label={t('homes.hub.edit')} onPress={() => router.push(ROUTES.homeEditor)} /> : null}
    </>
  );
}

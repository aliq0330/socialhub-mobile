import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import type { StageControls } from '@/features/world';
import { Icon, IconButton, Text } from '@/shared/components';

import { withinReach } from '../engine/live';
import { actName, pieceName } from '../names';
import { useVisitStore } from './visitStore';

const createStyles = (t: Theme) => ({
  pill: { height: 48, maxWidth: '100%' as const, borderRadius: 24, paddingHorizontal: 18, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, backgroundColor: t.colors.hud },
  text: { color: t.colors.onHud, fontWeight: '700' as const, fontSize: 15, flexShrink: 1 },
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
        <Pressable style={styles.pill} onPress={() => void turnOn(near.id, !near.on)} accessibilityRole="button" accessibilityLabel={`${what}: ${actName(near.act, !near.on)}`}>
          <Icon name={near.act === 'light' ? 'bulb' : near.act === 'music' ? 'music' : near.act === 'fire' || near.act === 'stove' ? 'flame' : 'power'} size={20} color={colors.onHud} />
          <Text variant="bodyStrong" numberOfLines={1} style={styles.text}>
            {actName(near.act, !near.on)}
          </Text>
        </Pressable>
      ) : null}
    </>
  );
}

/** Beside the gear: through one's own eyes or from behind, and for the owner the way into the editor. */
export function VisitTools() {
  const t = useT();
  const eyes = useVisitStore((s) => s.eyes);
  const setEyes = useVisitStore((s) => s.setEyes);
  const mine = useVisitStore((s) => s.info?.canEdit ?? false);
  return (
    <>
      <IconButton icon={eyes === 'own' ? 'profile' : 'eye'} variant="hud" label={eyes === 'own' ? t('homes.visit.behind') : t('homes.visit.ownEyes')} onPress={() => setEyes(eyes === 'own' ? 'behind' : 'own')} />
      {mine ? <IconButton icon="pen" variant="hud" label={t('homes.hub.edit')} onPress={() => router.push(ROUTES.homeEditor)} /> : null}
    </>
  );
}

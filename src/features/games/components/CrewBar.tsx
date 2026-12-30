import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Card, Text } from '@/shared/components';

import { CrewStage } from '../crew/CrewStage';
import { CREW_MOST } from '../engine/crews';
import { useCrew } from '../hooks/useCrew';
import { gameName, personName } from '../labels';

const STAGE_HEIGHT = 262;
/** Of the stage, for the two lines above the heads. */
const HEAD = 58;

const createStyles = (t: Theme) => ({
  head: { position: 'absolute' as const, left: 16, right: 16, top: 12, flexDirection: 'row' as const, alignItems: 'flex-start' as const, gap: 10 },
  grow: { flex: 1, minWidth: 0 },
  white: { color: t.colors.onPhoto },
  foot: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14 },
  row: { flexDirection: 'row' as const, gap: 8 },
});

/**
 * The group on the Games page: everybody as their own avatar, what the group is doing, and the way to its page. `waiting` is a group I am in or was invited to (above the games),
 * `start` the card that makes one (below them). Nothing where the server has no groups.
 */
export function CrewBar({ part }: { part: 'waiting' | 'start' }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { state, me, act, busy } = useCrew();
  const [width, setWidth] = useState(0);
  const { crew, invites } = state;
  if (!state.available) return null;
  const open = () => router.push(ROUTES.gameGroup());
  const start = async () => { if (await act({ type: 'create' })) open(); };
  const invite = invites[0];
  if ((part === 'waiting') !== !!(crew || invite)) return null;
  if (crew) {
    const line = crew.searching ? t('games.group.searching') : crew.gameId ? gameName(crew.gameId) : t('games.group.noGame');
    return (
      <Card padded={false}>
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`${t('games.group.title')}, ${line}, ${t('games.group.people', { count: crew.members.length })}`} style={{ height: STAGE_HEIGHT, backgroundColor: colors.neutralAccent }}>
            {width > 0 ? <CrewStage crew={crew} me={me} width={width} height={STAGE_HEIGHT} top={HEAD} still base={colors.surface} onInvite={open} onPerson={open} /> : null}
            <View style={styles.head} pointerEvents="none">
              <View style={styles.grow}>
                <Text variant="heading" style={styles.white} accessibilityRole="header">{t('games.group.title')}</Text>
                <Text variant="caption" numberOfLines={1} style={[styles.white, { opacity: 0.85 }]}>{line}</Text>
              </View>
              <Text variant="captionStrong" style={styles.white}>{t('games.group.countOf', { count: crew.members.length, most: CREW_MOST })}</Text>
            </View>
          </Pressable>
          <View style={styles.foot}><Button label={t('games.group.open')} variant="secondary" onPress={open} /></View>
        </View>
      </Card>
    );
  }
  return (
    <Card>
      <View style={{ gap: 12 }}>
        <View>
          <Text variant="heading" accessibilityRole="header">{t('games.group.title')}</Text>
          <Text variant="caption" tone="secondary" style={{ marginTop: 2 }}>{invite ? t('games.group.invitedBy', { name: personName(invite.sender) }) : t('games.group.barHint')}</Text>
        </View>
        {invite ? (
          <View style={styles.row}>
            <Button label={t('games.home.accept')} flex loading={busy === 'respond'} onPress={() => void act({ type: 'respond', invite: invite.id, accept: true }).then((ok) => { if (ok) open(); })} />
            <Button label={t('games.home.decline')} flex variant="secondary" disabled={busy !== null} onPress={() => void act({ type: 'respond', invite: invite.id, accept: false })} />
          </View>
        ) : (
          <View style={styles.row}>
            <Button label={t('games.group.create')} flex loading={busy === 'create'} onPress={() => void start()} />
            <Button label={t('games.group.haveCode')} flex variant="secondary" onPress={open} />
          </View>
        )}
      </View>
    </Card>
  );
}

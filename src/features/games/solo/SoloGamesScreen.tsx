import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Badge, Card, Icon, IconButton, Screen, Text } from '@/shared/components';

import { gameCover } from '../components/Covers';
import { DEFAULT_TEAM_SIZE, RACING_TRACKS, useSubwayBest } from '../games/clients';
import { GAME_MANIFESTS } from '../engine/catalog';
import { formatClock } from '../engine/sync';
import { gameTexts } from '../labels';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14 },
  art: { width: 72, height: 72, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const },
  body: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: 16, lineHeight: 21 },
  pill: { marginTop: 6 },
  note: { flexDirection: 'row' as const, alignItems: 'flex-start' as const, gap: 12, padding: 14, borderRadius: 24, backgroundColor: t.colors.surface },
});

/**
 * "Play on your phone": the games that run without a room (Subway, Racing, Nightfall against bots, Okey against bots). Their
 * times never leave the phone and never count for a ranking (RULES.md J.1); the note at the bottom points to the server race.
 */
export function SoloGamesScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { best } = useSubwayBest();

  const cards = [
    { id: 'subway', name: t('games.home.tileSubway'), text: t('games.local.subwayText'), pill: best === null ? t('games.home.noTime') : t('games.home.bestTime', { time: formatClock(best).padStart(5, '0') }), open: () => router.push(ROUTES.gameSolo('subway')) },
    { id: 'racing', name: t('games.racing.name'), text: t('games.local.racingText'), pill: t('games.home.tracks', { count: RACING_TRACKS.length }), open: () => router.push(ROUTES.gameSolo('racing')) },
    { id: 'nightfall', name: t('games.home.tileNightfall'), text: t('games.local.nightfallText'), pill: t('games.home.teams', { size: DEFAULT_TEAM_SIZE }), open: () => router.push(ROUTES.gameSolo('nightfall')) },
    { id: 'okey', name: t('okey.title'), text: t('games.local.okeyText'), pill: t('games.local.okeyModes'), open: () => router.push(ROUTES.okey) },
    ...GAME_MANIFESTS.filter((m) => m.referee).map((m) => {
      const x = gameTexts(m.id);
      const range = m.minPlayers === m.maxPlayers ? String(m.minPlayers) : `${m.minPlayers}–${m.maxPlayers}`;
      return { id: m.id, name: x.name, text: x.tagline, pill: t('arcade.kit.soloPill', { range }), open: () => router.push(ROUTES.gameSolo(m.id)) };
    }),
  ];

  return (
    <Screen gap={12}>
      {cards.map((c) => {
        const cover = gameCover(c.id, colors);
        return (
          <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={c.name} onPress={c.open}>
            <Card>
              <View style={styles.row}>
                <View style={[styles.art, { backgroundColor: cover.color }]}>
                  <Icon name={cover.icon} size={30} color={colors.onAccent} />
                </View>
                <View style={styles.body}>
                  <Text variant="subheading" numberOfLines={1} style={styles.name}>{c.name}</Text>
                  <Text variant="caption" tone="secondary" numberOfLines={2}>{c.text}</Text>
                  <View style={styles.pill}>
                    <Badge label={c.pill} />
                  </View>
                </View>
                <IconButton icon="play" variant="solid" label={t('games.local.openGame', { name: c.name })} onPress={c.open} />
              </View>
            </Card>
          </Pressable>
        );
      })}
      <Pressable accessibilityRole="button" accessibilityLabel={t('games.local.noRanking')} onPress={() => router.push(ROUTES.gameNew('subway'))} style={styles.note}>
        <Icon name="people" size={22} color={colors.info} />
        <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{t('games.local.noRanking')}</Text>
      </Pressable>
    </Screen>
  );
}

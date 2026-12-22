import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Badge, Button, Card, EmptyState, GradientCover, Icon, LookArt, Notice, Screen, Text, type IconName } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';

import { defaultSettings } from '../engine/catalog';
import { GAME_CATEGORIES } from '../engine/types';
import { gameLook } from '../games/looks';
import { gameRegistry } from '../games/registry';
import { useGameAction, useGameCatalog, useLeaderboard } from '../hooks/gameQueries';
import { CATEGORY_LABEL, gameTexts, personName } from '../labels';
import { gamesService } from '../services';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  cover: { height: 150, padding: t.spacing.md, alignItems: 'flex-start' as const, justifyContent: 'flex-end' as const },
  inner: { gap: t.spacing.md, padding: t.spacing.lg },
  meta: { flexDirection: 'row' as const, gap: t.spacing.sm, alignItems: 'center' as const },
  rule: { flexDirection: 'row' as const, gap: t.spacing.sm, alignItems: 'flex-start' as const },
  ruleText: { flex: 1 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, minHeight: 40 },
  name: { flex: 1 },
  section: { gap: t.spacing.sm },
});

export function GameDetailScreen({ gameId }: { gameId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const catalog = useGameCatalog();
  const top = useLeaderboard(gameId, 'week', 'global');
  const action = useGameAction();
  const [error, setError] = useState<string | null>(null);
  const game = catalog.data?.find((g) => g.id === gameId);
  const accent = useAccentColor(game ? GAME_CATEGORIES.indexOf(game.category) : 0);

  if (catalog.isPending) return <Screen><Text variant="body" tone="secondary">{t('games.play.updating')}</Text></Screen>;
  if (!game || !gameRegistry.has(gameId)) {
    return <Screen><EmptyState icon="game-controller-outline" title={t('games.detail.notFound')} actionLabel={t('games.results.backToGames')} onAction={() => router.replace(ROUTES.games)} /></Screen>;
  }
  const look = gameLook(game.id);
  const texts = gameTexts(game.id);
  const range = game.minPlayers === game.maxPlayers ? String(game.minPlayers) : `${game.minPlayers}–${game.maxPlayers}`;

  const playSolo = async () => {
    setError(null);
    try {
      const roomId = await action.run(() =>
        gamesService.createRoom({ gameId, name: t('games.create.defaultName', { name: texts.name }), visibility: 'private', maxPlayers: 1, minPlayers: 1, settings: defaultSettings(gameId), allowSpectators: false }),
      );
      await action.run(() => gamesService.start(roomId));
      router.push(ROUTES.gameRoom(roomId));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('games.errors.unknown'));
    }
  };

  return (
    <Screen refreshing={catalog.isRefetching} onRefresh={() => void catalog.refetch()}>
      <View style={styles.gap}>
        <Card padded={false}>
          {look ? (
            <View style={styles.cover}>
              <LookArt look={look} />
              <Badge label={CATEGORY_LABEL[game.category]} />
            </View>
          ) : (
            <GradientCover color={accent} icon={game.icon as IconName} height={110}>
              <Badge label={CATEGORY_LABEL[game.category]} />
            </GradientCover>
          )}
          <View style={styles.inner}>
            <Text variant="title">{texts.name}</Text>
            <Text variant="body" tone="secondary">{texts.description}</Text>
            <View style={styles.meta}>
              <Icon name="people-outline" tone="secondary" />
              <Text variant="body">{`${t('games.detail.players')}: ${t('games.card.players', { count: game.maxPlayers, range })}`}</Text>
            </View>
            <View style={styles.meta}>
              <Icon name="time-outline" tone="secondary" />
              <Text variant="body">{`${t('games.detail.duration')}: ${t('games.card.minutes', { count: game.estimatedMinutes })}`}</Text>
            </View>
            <View style={styles.meta}>
              <Icon name="pricetag-outline" tone="secondary" />
              <Text variant="body">{`${t('games.detail.category')}: ${CATEGORY_LABEL[game.category]}`}</Text>
            </View>
          </View>
        </Card>

        {error ? <Notice tone="error" message={error} /> : null}
        {game.maxPlayers > 1 ? <Button label={t('games.detail.quickMatch')} icon="flash" onPress={() => router.push(ROUTES.gameMatch(gameId))} /> : null}
        <Button label={t('games.detail.createRoom')} icon="add-circle-outline" variant="secondary" onPress={() => router.push(ROUTES.gameNew(gameId))} />
        {game.maxPlayers > 1 ? (
          <View style={styles.section}>
            <Button label={t('games.detail.playWithFriends')} icon="people-outline" variant="secondary" onPress={() => router.push(ROUTES.gameNew(gameId, 'private'))} />
            <Text variant="caption" tone="secondary">{t('games.detail.playWithFriendsHint')}</Text>
          </View>
        ) : null}
        {game.minPlayers === 1 ? <Button label={t('games.detail.playSolo')} icon="person-outline" variant="secondary" loading={action.isPending} onPress={() => void playSolo()} /> : null}
        {gameId === 'subway' ? (
          // The race also has a solo time trial (no room) and its own time-based leaderboards.
          <>
            <Button label={t('games.subway.detail.solo')} icon="person-outline" variant="secondary" onPress={() => router.push(ROUTES.gameSolo('subway'))} />
            <Button label={t('games.subway.board.open')} icon="trophy-outline" variant="secondary" onPress={() => router.push(ROUTES.subwayLeaderboard())} />
          </>
        ) : null}
        {gameId === 'racing' ? (
          // Racing also has a practice mode on the phone alone (no room, no ranking).
          <>
            <Button label={t('games.racingRoom.detail.practice')} icon="person-outline" variant="secondary" onPress={() => router.push(ROUTES.gameSolo('racing'))} />
            <Button label={t('games.racingRoom.detail.board')} icon="trophy-outline" variant="secondary" onPress={() => router.push(ROUTES.racingLeaderboard())} />
          </>
        ) : null}

        <Card>
          <View style={styles.section}>
            <Text variant="subheading">{t('games.detail.rules')}</Text>
            {texts.rules.map((r, i) => (
              <View key={i} style={styles.rule}>
                <Icon name="checkmark-circle-outline" tone="accent" size={18} />
                <Text variant="body" style={styles.ruleText}>{r}</Text>
              </View>
            ))}
          </View>
        </Card>

        <Card>
          <View style={styles.section}>
            <Text variant="subheading">{t('games.detail.topPlayers')}</Text>
            {top.isSuccess && top.data.length === 0 ? <Text variant="body" tone="secondary">{t('games.detail.noScores')}</Text> : null}
            {(top.data ?? []).slice(0, 5).map((r) => (
              <View key={r.userId} style={styles.row}>
                <Text variant="bodyStrong">{t('games.results.rank', { rank: r.rank })}</Text>
                <Avatar name={personName(r.user)} uri={r.user?.avatarUrl ?? null} size={28} />
                <Text variant={r.isMe ? 'bodyStrong' : 'body'} numberOfLines={1} style={styles.name}>{personName(r.user)}</Text>
                <Text variant="bodyStrong">{t('games.results.points', { count: r.totalScore })}</Text>
              </View>
            ))}
            <Button label={t('games.detail.seeLeaderboard')} variant="ghost" compact onPress={() => router.push(ROUTES.gameLeaderboard)} />
          </View>
        </Card>
      </View>
    </Screen>
  );
}

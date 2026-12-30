import { useFonts } from 'expo-font';
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { GAME_FONTS } from '@/core/theme/gameFonts';
import { Button, Icon, Lettering, Notice, Text } from '@/shared/components';

import { gameTone } from '../../components/Covers';
import { gameLook } from '../../games/looks';
import { gameName, personName } from '../../labels';
import type { ChatCard } from '../engine/wire';
import { CardCover } from './CardCover';

const createStyles = (t: Theme) => ({
  cover: { borderRadius: 26, overflow: 'hidden' as const },
  sign: { position: 'absolute' as const, left: 12, right: 12, bottom: 10 },
  fact: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 },
  dot: { width: 38, height: 38, borderRadius: 19, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceSecondary },
});

const SOLO = ['hoops', 'golf', 'bowling', 'trivia', 'categories', 'memory'] as const;

/** Before my only round: what to do, that it counts, and who has played. The clock starts with the button. */
export function StartPanel({ card, me, busy, error, onStart }: { card: ChatCard; me: string | null; busy: boolean; error: string | null; onStart(): void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const font = gameLook(card.gameId)?.font;
  const [loaded] = useFonts(font ? { [font]: GAME_FONTS[font] } : {});
  const id = SOLO.find((x) => x === card.gameId);
  const done = card.seats.filter((s) => s.id !== me && s.status === 'done');
  const facts = [
    ...(id ? [{ icon: 'gamepad' as const, text: t(`games.inChat.how.${id}`) }, { icon: 'trophy' as const, text: t(`games.inChat.goal.${id}`) }] : []),
    { icon: 'clock' as const, text: t('games.inChat.oneRound') },
    ...(done.length > 0 ? [{ icon: 'eye-off' as const, text: done.length === 1 ? t('games.inChat.playedBefore', { name: personName(done[0]!.person) }) : t('games.inChat.playedBeforeMany', { count: done.length }) }] : []),
  ];
  return (
    <View style={{ flex: 1, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 8, gap: 16 }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 18, flexGrow: 1 }}>
        <View style={styles.cover}>
          <CardCover gameId={card.gameId} height={250}>
            <View style={styles.sign}><Lettering size={44} color={colors.onAccent} edge={gameTone(card.gameId, colors).edge} font={font && loaded ? font : undefined}>{gameName(card.gameId)}</Lettering></View>
          </CardCover>
        </View>
        {facts.map((f) => (
          <View key={f.text} style={styles.fact}>
            <View style={styles.dot}><Icon name={f.icon} size={19} color={colors.primaryInk} /></View>
            <Text variant="body" style={{ flex: 1 }}>{f.text}</Text>
          </View>
        ))}
      </ScrollView>
      {error ? <Notice tone="error" message={error} /> : null}
      <View style={{ gap: 6 }}>
        <Button label={t('games.inChat.start')} icon="play" height={60} loading={busy} onPress={onStart} />
        <Button compact variant="ghost" label={t('gameShop.title')} onPress={() => router.push(ROUTES.gameShop(card.gameId))} />
      </View>
    </View>
  );
}

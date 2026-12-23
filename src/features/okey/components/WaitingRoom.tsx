import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { ChipPile, chipPrizes, useStakeRank } from '@/features/games';
import { Avatar, Badge, Button, Text } from '@/shared/components';

import type { OkeySession, SessionState } from '../client/session.ts';
import type { Seat } from '../engine/types.ts';
import { botLevelLabel, configBadges } from './labels.ts';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background, flexDirection: 'row' as const, gap: 16, padding: 16 },
  side: { width: 220, gap: 12 },
  code: { padding: 14, borderRadius: t.radius.lg, backgroundColor: t.colors.lobby, gap: 4 },
  codeText: { color: t.colors.onLobby, fontSize: 30, fontWeight: '800' as const, letterSpacing: 4 },
  main: { flex: 1 },
  seats: { gap: 8, paddingBottom: 16 },
  seat: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, padding: 10, borderRadius: t.radius.lg, backgroundColor: t.colors.surfaceSecondary },
  grow: { flex: 1, minWidth: 0 },
  badges: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 6 },
});

/** The table before the game starts: code, who sits where, host controls (start, kick, fill with computer players), leave. */
export function WaitingRoom({ session, state, onLeave }: { session: OkeySession; state: SessionState; onLeave: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const room = state.room;
  const stake = room?.settings.stake ?? 0;
  const rank = useStakeRank('okey', stake);
  if (!room) return null;
  const isHost = room.hostSeat !== null && room.hostSeat === room.you;
  const seated = room.seats.filter((s) => s.occupied).length;
  const canStart = isHost && (seated === 4 || room.settings.botFill !== null) && seated >= 1;
  const badges = configBadges(t, room.settings.game);
  return (
    <View style={[styles.root, { paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right, paddingTop: 16 + insets.top, paddingBottom: 16 + insets.bottom }]}>
      <View style={styles.side}>
        <View style={styles.code}>
          <Text variant="caption" style={{ color: colors.onLobbyDim }}>{t('okey.wait.code')}</Text>
          <Text style={styles.codeText}>{room.code}</Text>
          <Text variant="caption" style={{ color: colors.onLobbyDim }}>{room.settings.visibility === 'public' ? t('okey.wait.public') : t('okey.wait.private')}</Text>
        </View>
        {stake > 0 ? (
          <View accessible style={[styles.code, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
            <ChipPile gameId="okey" size={38} rank={rank} count={Math.min(4, Math.max(1, seated))} />
            <View style={styles.grow}>
              <Text variant="bodyStrong" style={{ color: colors.onLobby }}>{t('chips.lobby.pot', { n: formatNumber(stake * seated) })}</Text>
              <Text variant="caption" style={{ color: colors.onLobbyDim, fontSize: 11 }}>
                {room.settings.game.team ? t('chips.lobby.pairs', { stake: formatNumber(stake), prize: formatNumber(stake * 4) }) : t('chips.lobby.many', { stake: formatNumber(stake), first: formatNumber(chipPrizes(stake, 4).first), second: formatNumber(chipPrizes(stake, 4).second) })}
              </Text>
            </View>
          </View>
        ) : null}
        <View style={styles.badges}>{badges.map((b) => (<Badge key={b.key} label={b.label} />))}</View>
        {room.settings.botFill ? <Text variant="caption" tone="secondary">{t('okey.wait.botFill', { level: botLevelLabel(t, room.settings.botFill) })}</Text> : null}
        {isHost ? <Button label={t('okey.wait.start')} onPress={() => session.start()} disabled={!canStart} /> : <Text variant="caption" tone="secondary">{t('okey.wait.hostStarts')}</Text>}
        {isHost && !canStart ? <Text variant="caption" tone="secondary">{stake > 0 ? t('chips.tables.seats', { n: formatNumber(4) }) : t('okey.wait.needPlayers')}</Text> : null}
        <Button label={t('okey.wait.leave')} variant="ghost" onPress={onLeave} />
      </View>
      <ScrollView style={styles.main} contentContainerStyle={styles.seats}>
        {room.seats.map((s) => {
          const mine = s.seat === room.you;
          const partner = room.settings.game.team && room.you !== null && s.seat === (((room.you + 2) % 4) as Seat);
          return (
            <View key={s.seat} style={styles.seat}>
              <Avatar name={s.occupied ? s.name : '?'} size={36} uri={s.avatar} online={s.presence === 'online'} />
              <View style={styles.grow}>
                <Text variant="bodyStrong" numberOfLines={1}>{s.occupied ? s.name : t('okey.table.emptySeat')}</Text>
                <Text variant="caption" tone="secondary" numberOfLines={1}>
                  {[
                    t('okey.wait.seatNo', { no: s.seat + 1 }),
                    mine ? t('okey.wait.you') : null,
                    s.seat === room.hostSeat ? t('okey.wait.host') : null,
                    partner ? t('okey.wait.partner') : null,
                    s.isBot ? t('okey.seat.bot') : null,
                  ].filter(Boolean).join(' · ')}
                </Text>
              </View>
              {!s.occupied && room.you !== null && !mine ? <Button label={t('okey.wait.sit')} compact variant="secondary" onPress={() => session.sit(s.seat)} /> : null}
              {isHost && s.occupied && !mine ? <Button label={t('okey.wait.kick')} compact variant="ghost" onPress={() => session.kick(s.seat)} /> : null}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

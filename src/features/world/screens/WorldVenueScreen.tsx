import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT, useTDynamic } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useVenueTypes } from '@/features/venues';
import { Button, EmptyState, ErrorState, Icon, IconButton, LoadingState, Notice, Text, type IconName } from '@/shared/components';
import { withAlpha } from '@/shared/utils';

import { RoomListItem } from '../components/RoomListItem';
import { worldLayouts } from '../layouts';
import { useRooms, useWorldContext } from '../hooks';
import { useWorldSessionStore } from '../store/worldSessionStore';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  hero: { height: 290, overflow: 'hidden' as const },
  body: { paddingHorizontal: t.layout.screenPadding, marginTop: -28, gap: 18 },
  well: { flexDirection: 'row' as const, alignItems: 'center' as const, paddingVertical: 12, paddingHorizontal: 4, borderRadius: t.radius.lg, backgroundColor: t.colors.surfaceSecondary },
  stat: { flex: 1, alignItems: 'center' as const },
  divider: { width: 1, height: 30, backgroundColor: t.colors.border },
  bar: { flexDirection: 'row' as const, gap: 10, paddingHorizontal: t.layout.screenPadding, paddingTop: 12, backgroundColor: t.colors.background, borderTopWidth: 1, borderTopColor: t.colors.border },
});

/** Venue detail: hero, what it is, the numbers, open rooms, and the two ways in (join any room, open a new one). */
export function WorldVenueScreen({ venueId }: { venueId: string }) {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { services, me } = useWorldContext();
  const types = useVenueTypes();
  const def = types.find((x) => x.definition.id === venueId)?.definition;
  const layout = worldLayouts.get(venueId);
  const rooms = useRooms(venueId);
  const setJoined = useWorldSessionStore((s) => s.setJoined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!def || !layout) return <ErrorState message={t('multiplayer.worldVenueScreen.placeDoesExist')} />;

  const quickJoin = async () => {
    setBusy(true);
    setError(null);
    const r = await services.rooms.quickJoin(venueId, layout.capacity.default, `${me.displayName}'s ${def.name}`);
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setJoined(r.value);
    router.push(ROUTES.worldRoom(r.value.room.id));
  };

  const tone = colors.accents[def.visual.accent % colors.accents.length] ?? colors.primary;
  const inside = rooms.data?.reduce((n, r) => n + r.members, 0) ?? 0;

  return (
    <View style={styles.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={rooms.isRefetching} onRefresh={() => void rooms.refetch()} tintColor={colors.primary} progressViewOffset={insets.top} />}
      >
        <View style={[styles.hero, { backgroundColor: tone }]}>
          <View style={{ position: 'absolute', right: -14, top: insets.top + 30, opacity: 0.2 }}>
            <Icon name={def.visual.icon as IconName} size={230} color={colors.onAccent} />
          </View>
          <LinearGradient colors={[withAlpha(colors.background, 0), withAlpha(colors.background, 1)]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 130 }} />
          <View style={{ position: 'absolute', left: 12, right: 12, top: insets.top + 8, flexDirection: 'row' }}>
            <IconButton icon="chevron-left" variant="hud" label={t('common.shared.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace(ROUTES.world))} />
          </View>
        </View>

        <View style={styles.body}>
          <View style={{ gap: 6 }}>
            <Text variant="overline">{td(`venues.category.${def.category}`, def.category)}</Text>
            <Text variant="title" accessibilityRole="header">
              {def.name}
            </Text>
            <Text variant="body" tone="secondary">
              {def.description}
            </Text>
          </View>

          <View style={styles.well}>
            <View style={styles.stat}>
              <Text variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>{rooms.data ? rooms.data.length : '–'}</Text>
              <Text variant="caption" tone="secondary">{t('multiplayer.worldVenueScreen.openRooms')}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.stat}>
              <Text variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>{rooms.data ? inside : '–'}</Text>
              <Text variant="caption" tone="secondary">{t('multiplayer.worldVenueScreen.inside')}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.stat}>
              <Text variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>{layout.capacity.default}</Text>
              <Text variant="caption" tone="secondary">{t('multiplayer.worldVenueScreen.perRoom')}</Text>
            </View>
          </View>

          {error ? <Notice tone="error" title={t('common.shared.couldJoin')} message={error} /> : null}

          <View>
            <Text variant="subheading" style={{ paddingBottom: 4 }} accessibilityRole="header">
              {t('common.shared.activeRooms')}
            </Text>
            {rooms.isPending ? <LoadingState layout="list" count={2} /> : null}
            {rooms.isError ? <ErrorState message={rooms.error.message} onRetry={() => void rooms.refetch()} /> : null}
            {rooms.isSuccess && rooms.data.length === 0 ? <EmptyState title={t('common.shared.roomsYet')} description={t('multiplayer.worldVenueScreen.firstCreateRoomJoinAny')} /> : null}
            {rooms.isSuccess ? rooms.data.slice(0, 5).map((r) => <RoomListItem key={r.id} room={r} onPress={() => router.push(ROUTES.worldJoin(r.id))} />) : null}
            {rooms.isSuccess && rooms.data.length > 5 ? (
              <View style={{ paddingTop: 12 }}>
                <Button label={t('multiplayer.worldVenueScreen.all')} variant="ghost" compact onPress={() => router.push(ROUTES.worldRooms(venueId))} />
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={{ flex: 1 }}>
          <Button label={t('multiplayer.worldVenueScreen.joinAnyRoom')} variant="secondary" fullWidth loading={busy} onPress={() => void quickJoin()} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={t('multiplayer.worldVenueScreen.newRoom')} icon="plus" fullWidth onPress={() => router.push(ROUTES.worldCreate(venueId))} />
        </View>
      </View>
    </View>
  );
}

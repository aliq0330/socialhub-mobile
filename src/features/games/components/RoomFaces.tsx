import { useState, type ComponentType } from 'react';
import { Pressable, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Avatar, Icon, Text, type IconName } from '@/shared/components';

import { faceRows, faceSize, sideOf, stripSize, TEAM_PAD } from '../engine/roomFaces';
import type { Participant, RoomSides, RoomSnapshot } from '../engine/types';
import type { GameClientModule } from '../games/types';
import { personName } from '../labels';

const createStyles = (t: Theme) => ({
  all: { gap: 10 },
  row: { flexDirection: 'row' as const, justifyContent: 'center' as const, alignItems: 'flex-start' as const },
  team: { borderRadius: 22, paddingHorizontal: TEAM_PAD, paddingTop: 8, paddingBottom: 10, gap: 8 },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  cell: { alignItems: 'center' as const, gap: 4 },
  name: { fontSize: 12, lineHeight: 16, fontWeight: '600' as const, textAlign: 'center' as const, flexShrink: 1 },
  label: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 3, alignSelf: 'stretch' as const },
  free: { borderWidth: 1.5, borderStyle: 'dashed' as const, borderColor: t.colors.borderStrong, alignItems: 'center' as const, justifyContent: 'center' as const },
  badge: { position: 'absolute' as const, end: -3, bottom: -3, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: t.colors.background, alignItems: 'center' as const, justifyContent: 'center' as const },
  strip: { flexDirection: 'row' as const, justifyContent: 'center' as const, gap: 6 },
  small: { flexDirection: 'row' as const, gap: 5, paddingHorizontal: 6, paddingVertical: 4, borderRadius: 99 },
});

interface Props {
  people: readonly Participant[];
  places: number;
  sides: RoomSides | null;
  /** What the sides are called here and their colours. */
  look?: GameClientModule['sides'];
  /** Null: the room belongs to nobody. */
  hostId: string | null;
  me: string | null;
  /** Who talks in the voice chat. */
  speaking?: readonly string[];
  /** Who cannot pay the entry of the table. */
  short?: ReadonlySet<string>;
  /** No marks for ready or waiting (the match is beginning, or still being looked for). */
  quiet?: boolean;
  /** Only one line of small faces (somebody is writing). */
  strip?: boolean;
  /** Nothing when the face cannot be touched. */
  onPerson?: (p: Participant) => void;
  /** A free place: on my side, or of a game without sides, somebody is invited; on the other side I go there. */
  onFree?: (team: 0 | 1 | null) => void;
  Tag?: ComponentType<{ snapshot: RoomSnapshot; userId: string }>;
  snapshot?: RoomSnapshot;
}

/** The people of a room by their faces, the same way in every game (RULES.md J.29): two rows in team games, otherwise one or two; free places are dashed. */
export function RoomFaces({ people, places, sides, look, hostId, me, speaking = [], short, quiet, strip, onPerson, onFree, Tag, snapshot }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const ids = people.map((p) => p.userId);
  const rows = faceRows(ids, places, sides);
  const size = faceSize(rows, width);
  const mySide = sides && me ? sideOf(ids, sides)[me] : undefined;
  const of = (id: string) => people.find((p) => p.userId === id)!;
  const color = (team: 0 | 1 | null) => (team === null ? colors.primary : (look?.colors[team] ?? colors.accents[team]!));
  const measured = (e: { nativeEvent: { layout: { width: number } } }) => setWidth(Math.round(e.nativeEvent.layout.width));

  if (strip) {
    const groups = sides ? rows : [{ team: null, seats: ids }];
    const s = stripSize(people.length, width);
    return (
      <View onLayout={measured} style={styles.strip}>
        {width === 0 ? null : groups.map((g) => {
          const here = g.seats.filter((x) => x !== null);
          return here.length === 0 ? null : (
            <View key={g.team ?? 'all'} style={[styles.small, g.team === null ? null : { backgroundColor: withAlpha(color(g.team), 0.3) }]}>
              {here.map((id) => <Avatar key={id} name={personName(of(id).user)} uri={of(id).user?.avatarUrl ?? null} userId={id} size={s} snug />)}
            </View>
          );
        })}
      </View>
    );
  }

  const face = (id: string) => {
    const p = of(id);
    const name = personName(p.user);
    const owner = id === hostId;
    const ready = p.isReady || owner;
    const poor = short?.has(id) === true;
    const [icon, tone, state]: [IconName, string, string] = !p.online && id !== me ? ['cloud-offline-outline', colors.danger, t('games.lobby.offline')]
      : poor ? ['alert-circle-outline', colors.danger, t('chips.lobby.shortSeat')]
        : ready ? ['check', colors.success, t('games.lobby.ready')] : ['time-outline', colors.warning, t('games.lobby.notReady')];
    return (
      <Pressable
        key={id} accessibilityRole={onPerson ? 'button' : undefined} accessibilityLabel={[name, owner ? t('games.lobby.host') : '', quiet ? '' : state].filter(Boolean).join(', ')}
        disabled={!onPerson} onPress={() => onPerson?.(p)} style={[styles.cell, { width: size.cell }]}
      >
        <View style={{ width: size.face, height: size.face, opacity: p.online || id === me ? 1 : 0.5 }}>
          <Avatar name={name} uri={p.user?.avatarUrl ?? null} userId={id} size={size.face} ring={speaking.includes(id)} snug />
          {quiet ? null : <View style={[styles.badge, { backgroundColor: tone }]}><Icon name={icon} size={13} color={colors.background} /></View>}
        </View>
        <View style={styles.label}>
          {owner ? <Icon name="star" size={11} color={colors.primaryInk} /> : null}
          <Text variant="caption" numberOfLines={1} style={[styles.name, { color: id === me ? colors.primaryInk : colors.text }]}>{name}</Text>
        </View>
        {Tag && snapshot ? <Tag snapshot={snapshot} userId={id} /> : null}
      </Pressable>
    );
  };
  const free = (team: 0 | 1 | null, key: string) => {
    const go = team !== null && mySide !== undefined && team !== mySide && sides?.choose === true;
    return (
      <Pressable
        key={key} accessibilityRole={onFree ? 'button' : undefined} accessibilityLabel={go ? t('games.room.goThere') : t('games.lobby.inviteShort')}
        disabled={!onFree} onPress={() => onFree?.(go ? team : null)} style={[styles.cell, { width: size.cell }]}
      >
        <View style={[styles.free, { width: size.face, height: size.face, borderRadius: size.face / 2 }]}>
          {onFree ? <Icon name={go ? 'arrow-forward' : 'plus'} size={Math.round(size.face * 0.36)} color={colors.textSecondary} /> : null}
        </View>
        <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.name}>{go ? t('games.room.go') : t('games.room.free')}</Text>
      </Pressable>
    );
  };

  return (
    <View onLayout={measured} style={styles.all}>
      {width === 0 ? null : rows.map((r, i) => {
        const line = <View style={[styles.row, { gap: size.gap }]}>{r.seats.map((id, j) => (id === null ? free(r.team, `f${i}-${j}`) : face(id)))}</View>;
        if (r.team === null) return <View key={i}>{line}</View>;
        const c = color(r.team);
        return (
          <View key={i} style={[styles.team, { backgroundColor: withAlpha(c, 0.2) }]}>
            <View style={styles.head}>
              <View style={[styles.dot, { backgroundColor: c }]} />
              <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{look ? t(look.names[r.team]) : ''}</Text>
              <Text variant="bodyStrong" tone="secondary">{`${formatNumber(r.seats.filter((x) => x !== null).length)}/${formatNumber(sides?.places[r.team] ?? r.seats.length)}`}</Text>
            </View>
            {line}
          </View>
        );
      })}
    </View>
  );
}

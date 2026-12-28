import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Icon, IconButton, Text, type IconName } from '@/shared/components';

import type { EmoteWheelState } from './EmoteWheel';
import { EDGE, FACE_STEP, HUD, RUN_ABOVE, THUMB, facesThatFit, type HudLayout, type Insets } from './hudLayout';

/** The parts of the screen of a room one walks in; both kinds of room are put together from them (RULES.md C.9, `hudLayout.ts` says where they stand). */

const createStyles = (t: Theme) => ({
  top: { position: 'absolute' as const, left: 0, right: 0, gap: 8 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  card: { height: HUD, borderRadius: HUD / 2, paddingHorizontal: 16, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, backgroundColor: t.colors.hud },
  grow: { flex: 1, minWidth: 0 },
  cardWide: { flexShrink: 1, minWidth: 96, maxWidth: 210 },
  name: { color: t.colors.onHud, fontSize: 13, lineHeight: 17 },
  info: { color: t.colors.onHud, opacity: 0.75, fontSize: 11, lineHeight: 14 },
  people: { flex: 1, minWidth: 84, height: HUD, borderRadius: HUD / 2, paddingLeft: 9, paddingRight: 14, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 8, backgroundColor: t.colors.hud },
  faces: { flexDirection: 'row' as const, flexShrink: 1 },
  face: { width: FACE_STEP },
  away: { opacity: 0.45 },
  tick: { position: 'absolute' as const, left: 17, bottom: -4, width: 16, height: 16, borderRadius: 8, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.success },
  number: { color: t.colors.onHud, fontSize: 14 },
  counts: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4 },
  thumbs: { position: 'absolute' as const, gap: 12 },
  flow: { position: 'absolute' as const, gap: 5, alignItems: 'flex-start' as const },
  line: { maxWidth: '100%' as const, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, backgroundColor: t.colors.hud },
  lineText: { color: t.colors.onHud, fontSize: 13, lineHeight: 18 },
  menu: { position: 'absolute' as const, width: 260, borderRadius: 22, backgroundColor: t.colors.background, borderWidth: 1, borderColor: t.colors.border, overflow: 'hidden' as const },
  menuRow: { minHeight: 46, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14, paddingHorizontal: 16 },
  pressed: { backgroundColor: t.colors.surfaceSecondary },
});

export interface HudPerson { id: string; name: string; uri?: string | null; ready?: boolean; away?: boolean }

/** Android's back button closes what is open before it leaves the room. */
export function useBackCloses(open: boolean, close: () => void): void {
  useEffect(() => {
    if (!open) return undefined;
    const s = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => s.remove();
  }, [open, close]);
}

function People({ people, number, watching, spoken, onPress }: { people: readonly HudPerson[]; number: string; watching: number; spoken: string; onPress: () => void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const shown = width === 0 ? [] : people.slice(0, facesThatFit(width, number.length * 9 + (watching > 0 ? 34 + String(watching).length * 9 : 0)));
  return (
    <Pressable style={styles.people} onPress={onPress} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityRole="button" accessibilityLabel={spoken}>
      <View style={styles.faces} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {shown.map((p) => (
          <View key={p.id} style={[styles.face, p.away && styles.away]}>
            <Avatar name={p.name} userId={p.id} uri={p.uri} size={30} />
            {p.ready && !p.away ? <View style={styles.tick}><Icon name="check" size={11} color={colors.background} /></View> : null}
          </View>
        ))}
      </View>
      <View style={styles.counts}>
        <Text variant="captionStrong" numberOfLines={1} style={styles.number}>{number}</Text>
        {watching > 0 ? <Icon name="eye" size={15} color={colors.onHud} /> : null}
        {watching > 0 ? <Text variant="captionStrong" numberOfLines={1} style={styles.number}>{watching}</Text> : null}
      </View>
    </Pressable>
  );
}

interface TopProps {
  layout: HudLayout;
  insets: Insets;
  wide: boolean;
  /** The chat stands open at the left (landscape): the row moves beside it, without the room's name. */
  beside?: boolean;
  title: string;
  info: string;
  /** The room's code can be copied with a tap. */
  copy?: { label: string; onPress: () => void };
  people: readonly HudPerson[];
  number: string;
  /** Spectators, shown beside the number of people. */
  watching?: number;
  spoken: string;
  onPeople: () => void;
  onLeave: () => void;
  onMenu: () => void;
  /** Ready / start. */
  action?: ReactNode;
  /** Buttons of the place itself (a home). */
  tools?: ReactNode;
  /** Messages under the bars. */
  children?: ReactNode;
  onLayout?: (e: LayoutChangeEvent) => void;
}

/** Way out, room, people, the one main step, and the menu: two rows in portrait, one in landscape. */
export function RoomTop({ layout, insets, wide, beside = false, title, info, copy, people, number, watching = 0, spoken, onPeople, onLeave, onMenu, action, tools, children, onLayout }: TopProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const words = (
    <View style={styles.grow}>
      <Text variant="captionStrong" numberOfLines={1} style={styles.name}>{title}</Text>
      <Text variant="caption" numberOfLines={1} style={styles.info}>{info}</Text>
    </View>
  );
  const card = [styles.card, wide ? styles.cardWide : styles.grow];
  const crowd = <People people={people} number={number} watching={watching} spoken={spoken} onPress={onPeople} />;
  return (
    <View style={[styles.top, { top: layout.top, paddingLeft: beside && layout.chatWidth ? layout.chatWidth + EDGE : insets.left + EDGE, paddingRight: insets.right + EDGE }]} pointerEvents="box-none" onLayout={onLayout}>
      <View style={styles.row} pointerEvents="box-none">
        <IconButton icon="close" variant="hud" label={t('common.shared.leaveRoom')} onPress={onLeave} />
        {wide && beside ? null : copy ? (
          <Pressable style={card} onPress={copy.onPress} accessibilityRole="button" accessibilityLabel={`${title}, ${info}. ${copy.label}`}>
            {words}
            <Icon name="copy" size={17} color={colors.onHud} />
          </Pressable>
        ) : <View style={card}>{words}</View>}
        {wide ? crowd : null}
        {wide ? tools : null}
        {wide ? action : null}
        <IconButton icon="more" variant="hud" label={t('multiplayer.roomHud.more')} onPress={onMenu} />
      </View>
      {wide ? null : <View style={styles.row} pointerEvents="box-none">{crowd}{tools}{action}</View>}
      {children}
    </View>
  );
}

/** Emotes and chat, beside the joystick. */
export function RoomThumbs({ layout, wheel, unread, onChat }: { layout: HudLayout; wheel: EmoteWheelState | null; unread: number; onChat: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <View style={[styles.thumbs, { left: layout.thumbsLeft, bottom: layout.bottom + 4 }]} pointerEvents="box-none">
      {wheel ? (
        <GestureDetector gesture={wheel.drag}>
          <View collapsable={false}><IconButton icon={wheel.open ? 'close' : 'smile'} size={THUMB} variant="hud" label={wheel.open ? t('multiplayer.emoteWheel.closeWheel') : t('multiplayer.worldScreen.emotes')} onPress={wheel.toggle} /></View>
        </GestureDetector>
      ) : null}
      <IconButton icon="chatbubble-outline" size={THUMB} variant="hud" count={unread} label={t('common.shared.roomChat')} onPress={onChat} />
    </View>
  );
}

export interface FlowLine { id: string; name: string; body: string; color?: string }

/** The last lines of the chat stay on the screen; a tap opens it. In portrait they stand where the run button appears: gone while one walks (`walking`), above it while running is locked (`run`). In landscape only fainter while walking. */
export function ChatFlow({ layout, lines, walking, run, onPress }: { layout: HudLayout; lines: readonly FlowLine[]; walking: boolean; run: boolean; onPress: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { left, bottom, width, lines: most } = layout.flow;
  const last = lines.slice(-most);
  const upright = layout.chatWidth === null;
  if (last.length === 0 || (upright && walking)) return null;
  return (
    <Pressable style={[styles.flow, { left, bottom: bottom + (upright && run ? RUN_ABOVE - 10 : 0), maxWidth: width }, walking && { opacity: 0.4 }]} onPress={onPress} accessibilityRole="button" accessibilityLabel={t('common.shared.roomChat')} accessibilityLiveRegion="polite">
      {last.map((l, i) => (
        <View key={l.id} style={[styles.line, { opacity: 1 - (last.length - 1 - i) * 0.15 }]}>
          <Text variant="caption" numberOfLines={i === last.length - 1 ? 2 : 1} style={styles.lineText}>
            <Text variant="captionStrong" style={[styles.lineText, { color: l.color ?? colors.onHud }]}>{l.name}{'  '}</Text>
            {l.body}
          </Text>
        </View>
      ))}
    </Pressable>
  );
}

export interface HudAction { key: string; icon: IconName; label: string; onPress: () => void }

/** What is needed rarely. Drawn in the room itself: no window of its own, so the phone does not turn and a sheet may open right after it. */
export function RoomMenu({ open, layout, insets, items, onClose }: { open: boolean; layout: HudLayout; insets: Insets; items: readonly HudAction[]; onClose: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  useBackCloses(open, onClose);
  if (!open) return null;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.shared.close')} />
      <View style={[styles.menu, { top: layout.top + HUD + 8, right: insets.right + EDGE }]}>
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingVertical: 6 }} bounces={false}>
          {items.map((a) => (
            <Pressable key={a.key} style={({ pressed }) => [styles.menuRow, pressed && styles.pressed]} onPress={() => { onClose(); a.onPress(); }} accessibilityRole="button" accessibilityLabel={a.label}>
              <Icon name={a.icon} size={20} color={colors.text} />
              <Text variant="bodyStrong" style={styles.grow}>{a.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}
